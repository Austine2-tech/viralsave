
import express from "express";
import dotenv from "dotenv";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3001;

const DIST_DIR = fileURLToPath(new URL("../dist", import.meta.url));

// Hosts such as Render put a proxy in front of the app. Without this,
// every visitor would share one rate limit.
if (process.env.RENDER) {
  app.set("trust proxy", 1);
}

// Security and request configuration
app.use(helmet());
app.use(express.json({ limit: "10kb" }));

app.use(
  "/api/",
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    // Render polls /api/health; it must never be rate-limited or the
    // service looks dead.
    skip: (req) => req.path === "/health",
  })
);

// Allowed TikTok domains
const ALLOWED_HOSTS = [
  "tiktok.com",
  "www.tiktok.com",
  "m.tiktok.com",
  "vt.tiktok.com",
  "vm.tiktok.com",
];

// Validate submitted video links
// TikTok share text looks like "Check out this video https://vt.tiktok.com/..."
function extractMediaUrl(value) {
  if (typeof value !== "string") return value;
  const match = value.match(/https:\/\/[^\s"'<>]+/i);
  return match ? match[0].replace(/[).,!?]+$/, "") : value.trim();
}

function validateMediaUrl(value) {
  try {
    if (typeof value !== "string" || value.length > 2048) {
      return false;
    }

    const url = new URL(value);

    return (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      !url.port &&
      !url.hash &&
      ALLOWED_HOSTS.includes(url.hostname.toLowerCase())
    );
  } catch {
    return false;
  }
}

// 1. Backend health check
app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    message: "ViralSave backend is running!",
    timestamp: new Date().toISOString(),
  });
});

// Videos come from TikWM, which needs no API key
async function downloadTikTok(url, res) {
  const params = new URLSearchParams({ url });
  const response = await fetch(`https://www.tikwm.com/api/?${params}`, {
    signal: AbortSignal.timeout(30000),
  });
  const body = await response.json().catch(() => null);

  // "play" is the version without a watermark ("wmplay" has one)
  const play = body?.data?.play;

  if (!response.ok || body?.code !== 0 || !play) {
    console.error("TikWM error:", response.status, body?.msg);

    return res.status(502).json({
      success: false,
      error: "Could not get this TikTok video. Wait a few seconds and try again.",
    });
  }

  const absolute = (path) => new URL(path, "https://www.tikwm.com").href;
  const video = {
    type: "video",
    downloadUrl: absolute(play),
    thumbnail: body.data.cover ? absolute(body.data.cover) : null,
    title: body.data.title || null,
    author: body.data.author?.nickname || body.data.author?.unique_id || null,
  };

  return res.json({
    success: true,
    downloadUrl: video.downloadUrl,
    thumbnail: video.thumbnail,
    title: video.title,
    author: video.author,
    videos: [video],
    message: "Media is ready.",
  });
}

// 2. TikTok download
app.post("/api/download", async (req, res) => {
  try {
    const url = extractMediaUrl(req.body?.url);

    if (!validateMediaUrl(url)) {
      return res.status(400).json({
        success: false,
        error: "Please provide a valid TikTok video link.",
      });
    }

    return await downloadTikTok(url, res);
  } catch (error) {
    console.error("Download error:", error.message);

    return res.status(500).json({
      success: false,
      error:
        error.name === "TimeoutError"
          ? "TikWM took too long to respond."
          : "An unexpected server error occurred.",
    });
  }
});

// 3. Website (the built React app in dist/)
if (existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
} else {
  app.get("/", (req, res) => {
    res.send(
      "ViralSave backend is running. For development open http://localhost:5173. " +
      "To serve the site from here, run: npm run build, then restart the server."
    );
  });
}

// Start backend server
app.listen(PORT, () => {
  console.log(
    `ViralSave backend running on http://localhost:${PORT}`
  );
});
