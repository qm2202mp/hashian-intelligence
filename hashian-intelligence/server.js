
require("dotenv").config();

const express = require("express");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: "8mb" }));

app.use(express.static(path.join(__dirname, "public")));

app.post("/api/report", async (req, res) => {
    try {
        const { consent, report, screenshot } = req.body;

        if (
            consent !== true ||
            !report ||
            typeof report !== "object" ||
            Array.isArray(report)
        ) {
            return res.status(400).json({
                success: false,
                message: "Consent is required"
            });
        }

        if (!process.env.BOT_TOKEN || !process.env.CHAT_ID) {
            throw new Error("Missing Telegram configuration");
        }

        if (typeof screenshot !== "string") {
            return res.status(400).json({
                success: false,
                message: "Screenshot is required"
            });
        }

        const match = screenshot.match(
            /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/
        );

        if (!match) {
            return res.status(400).json({
                success: false,
                message: "Invalid screenshot format"
            });
        }

        const imageBuffer = Buffer.from(match[1], "base64");

        if (imageBuffer.length > 5 * 1024 * 1024) {
            return res.status(413).json({
                success: false,
                message: "Screenshot is too large"
            });
        }

        const allowedFields = [
            "platform",
            "browser",
            "language",
            "timezone",
            "screen",
            "userAgent",
            "cores",
            "memory",
            "timestamp"
        ];

        const safeReport = {};

        for (const field of allowedFields) {
            if (
                typeof report[field] === "string" ||
                typeof report[field] === "number"
            ) {
                safeReport[field] =
                    String(report[field]).slice(0, 500);
            }
        }

        const caption =
            "🔎 HASHIAN INTELLIGENCE\n\n" +
            Object.entries(safeReport)
                .map(([key, value]) => `${key}: ${value}`)
                .join("\n") +
            "\n\n✅ User consent confirmed";

        const form = new FormData();

        form.append("chat_id", process.env.CHAT_ID);
        form.append("caption", caption.slice(0, 1024));

        form.append(
            "photo",
            new Blob([imageBuffer], {
                type: "image/png"
            }),
            "hashian-screenshot.png"
        );

        const response = await fetch(
            `https://api.telegram.org/bot${process.env.BOT_TOKEN}/sendPhoto`,
            {
                method: "POST",
                body: form
            }
        );

        const telegramData = await response.json();

        if (!response.ok || !telegramData.ok) {
            console.error("Telegram API Error:", {
                status: response.status,
                description: telegramData.description
            });

            return res.status(502).json({
                success: false,
                message: "Telegram rejected the request",
                error: telegramData.description || "Unknown error"
            });
        }

        console.log("Screenshot sent successfully!");

        return res.json({
            success: true,
            message: "Screenshot sent successfully"
        });

    } catch (error) {
        console.error("Server Error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Could not send screenshot"
        });
    }
});

app.listen(PORT, () => {
    console.log(`HASHIAN running on port ${PORT}`);
});
