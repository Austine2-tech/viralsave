import express from "express";
import dotenv from "dotenv";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { resolveDownload, streamDownload } from "../lib/download.js";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3001;
const DIST_DIR = fileURLToPath(new URL("../dist", import.meta.url));

// Hosts such as Render put a proxy in front of the app. Without this,
// every visitor would share one rate limit.
if (process.env.RENDER) {
  app.set("trust proxy", 1);
}

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        // Preview thumbnails are served by TikTok/TikWM CDNs.
        imgSrc: ["'self'", "data:", "https:"],
        mediaSrc: ["'self'", "blob:"],
      },
    },
  }),
);
app.use(express.json({ limit: "10kb" }));

app.use(
  "/api/",
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    // Render polls /api/health; it must never be rate-limited or the
    // service looks dead. File downloads are GETs and a photo post can
    // legitimately need several of them.
    skip: (req) => req.path === "/health" || req.method === "GET",
  }),
);

app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    message: "ViralSave backend is running!",
    timestamp: new Date().toISOString(),
  });
});

app.post("/api/download", async (req, res) => {
  try {
    const { status, body } = await resolveDownload(req.body?.url);
    return res.status(status).json(body);
  } catch (error) {
    console.error("Download error:", error.message);
    return res.status(502).json({
      success: false,
      error:
        error.name === "TimeoutError"
          ? "TikWM took too long to respond. Try again."
          : "Could not get this TikTok post. It may be private, deleted or region-locked.",
    });
  }
});

// Same-origin file download (Content-Disposition: attachment), so phones
// save the file instead of just playing it in a new tab.
app.get("/api/download", async (req, res) => {
  try {
    return await streamDownload(req, res);
  } catch (error) {
    console.error("Media stream error:", error.message);
    if (!res.headersSent) {
      return res.status(502).json({
        success: false,
        error: "The media file could not be fetched. Resolve the link again and retry.",
      });
    }
    return res.end();
  }
});

if (existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
} else {
  app.get("/", (req, res) => {
    res.send(
      "ViralSave backend is running. For development open http://localhost:5173. " +
        "To serve the site from here, run: npm run build, then restart the server.",
    );
  });
}

app.listen(PORT, () => {
  console.log(`ViralSave backend running on http://localhost:${PORT}`);
});
