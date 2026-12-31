const ALLOWED_HOSTS = [
  "tiktok.com",
  "www.tiktok.com",
  "m.tiktok.com",
  "vt.tiktok.com",
  "vm.tiktok.com",
];

const SHORT_HOSTS = new Set(["vt.tiktok.com", "vm.tiktok.com"]);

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

async function resolveTikTokUrl(rawUrl) {
  const parsed = new URL(rawUrl);
  if (!SHORT_HOSTS.has(parsed.hostname.toLowerCase())) {
    return rawUrl;
  }

  const headers = {
    "User-Agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  };

  try {
    const headRes = await fetch(rawUrl, {
      method: "HEAD",
      redirect: "follow",
      headers,
      signal: AbortSignal.timeout(10000),
    });
    if (headRes.url && validateMediaUrl(headRes.url) && !SHORT_HOSTS.has(new URL(headRes.url).hostname.toLowerCase())) {
      return headRes.url;
    }
  } catch {
    // Fall through to GET redirect resolution
  }

  try {
    const getRes = await fetch(rawUrl, {
      method: "GET",
      redirect: "follow",
      headers,
      signal: AbortSignal.timeout(12000),
    });
    if (getRes.url && validateMediaUrl(getRes.url)) {
      return getRes.url;
    }
  } catch {
    // Fall back to original URL
  }

  return rawUrl;
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ success: false, error: "Method not allowed." });
  }

  try {
    const { url } = req.body || {};

    if (!validateMediaUrl(url)) {
      return res.status(400).json({
        success: false,
        error: "Please provide a valid TikTok video link.",
      });
    }

    const resolvedUrl = await resolveTikTokUrl(url);
    const params = new URLSearchParams({ url: resolvedUrl, hd: "1" });
    const response = await fetch(`https://www.tikwm.com/api/?${params}`, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        Accept: "application/json, text/plain, */*",
      },
      signal: AbortSignal.timeout(25000),
    });

    const body = await response.json().catch(() => null);
    const play = body?.data?.play;

    if (!response.ok || body?.code !== 0 || !play) {
      console.error("TikWM error:", response.status, body?.msg, { resolvedUrl });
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
    };

    return res.status(200).json({
      success: true,
      downloadUrl: video.downloadUrl,
      audioUrl: body.data.music ? absolute(body.data.music) : null,
      hdUrl: body.data.hdplay ? absolute(body.data.hdplay) : null,
      videos: [video],
      message: "Media is ready.",
    });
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
}