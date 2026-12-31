import { resolveDownload, streamDownload } from "../lib/download.js";

function parseBody(req) {
  if (!req.body) return {};
  if (typeof req.body === "string") {
    try {
      return JSON.parse(req.body);
    } catch {
      return { url: req.body };
    }
  }
  return req.body;
}

export default async function handler(req, res) {
  try {
    if (req.method === "GET" || req.method === "HEAD") {
      return await streamDownload(req, res);
    }
    if (req.method !== "POST") {
      return res
        .status(405)
        .json({ success: false, error: "Method not allowed." });
    }

    const { status, body } = await resolveDownload(parseBody(req).url);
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
}
