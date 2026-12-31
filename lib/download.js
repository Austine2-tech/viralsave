const TIKTOK_HOSTS = new Set([
  "tiktok.com",
  "www.tiktok.com",
  "m.tiktok.com",
  "vt.tiktok.com",
  "vm.tiktok.com",
]);

const SHORT_HOSTS = new Set(["vt.tiktok.com", "vm.tiktok.com"]);

// Only media hosts TikWM/TikTok actually serve from may be proxied. This is
// what stops /api/download?media=... becoming an open SSRF proxy.
const MEDIA_HOST_SUFFIXES = [
  ".tikwm.com",
  ".tiktokcdn.com",
  ".tiktokcdn-us.com",
  ".tiktokv.com",
  ".tiktokv-us.com",
  ".byteoversea.com",
  ".ibytedtos.com",
  ".akamaized.net",
];

const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 " +
  "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

export function extractTikTokUrl(value) {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  // TikTok's share sheet pastes words around the link, e.g.
  // "Check out this video https://vt.tiktok.com/ZSxxxx/".
  const match = trimmed.match(/https?:\/\/[^\s"'<>]+/i);
  const candidate = (match ? match[0] : trimmed).replace(/[).,!?]+$/, "");
  return candidate.replace(/^http:\/\//i, "https://");
}

export function validateTikTokUrl(value) {
  try {
    if (typeof value !== "string" || value.length > 2048) return false;
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      !url.port &&
      !url.hash &&
      TIKTOK_HOSTS.has(url.hostname.toLowerCase()) &&
      url.pathname.length > 1
    );
  } catch {
    return false;
  }
}

export function validateMediaUrl(value) {
  try {
    if (typeof value !== "string" || value.length > 4096) return false;
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    return (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      !url.port &&
      (host === "tikwm.com" ||
        MEDIA_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix)))
    );
  } catch {
    return false;
  }
}

export function safeFilename(value, fallback = "viralsave-media") {
  const cleaned = String(value || "")
    .normalize("NFKD")
    .replace(/[^\w.-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^[.-]+|[.-]+$/g, "")
    .slice(0, 120);
  return cleaned || fallback;
}

function absoluteMediaUrl(path) {
  if (typeof path !== "string" || !path) return null;
  try {
    const url = new URL(path, "https://www.tikwm.com");
    return validateMediaUrl(url.href) ? url.href : null;
  } catch {
    return null;
  }
}

function proxyUrl(mediaUrl, filename) {
  const params = new URLSearchParams({ media: mediaUrl, name: filename });
  return `/api/download?${params}`;
}

function mediaItem(type, label, source, filename) {
  const url = absoluteMediaUrl(source);
  if (!url) return null;
  return { type, label, filename, downloadUrl: proxyUrl(url, filename) };
}

/** Turn a TikWM `data` object into the response the website consumes. */
export function buildDownloadResponse(data) {
  const id = safeFilename(data?.id || "media", "media");
  const media = [];

  const video = mediaItem("video", "Save video", data?.play, `viralsave-${id}.mp4`);
  if (video) media.push(video);

  if (data?.hdplay && data.hdplay !== data.play) {
    const hd = mediaItem("video", "Save HD video", data.hdplay, `viralsave-${id}-hd.mp4`);
    if (hd) media.push(hd);
  }

  const images = Array.isArray(data?.images) ? data.images : [];
  images.forEach((image, index) => {
    const item = mediaItem(
      "image",
      images.length > 1 ? `Save photo ${index + 1}` : "Save photo",
      image,
      `viralsave-${id}-photo-${index + 1}.jpg`,
    );
    if (item) media.push(item);
  });

  const audio = mediaItem("audio", "Save audio", data?.music, `viralsave-${id}.mp3`);
  if (audio) media.push(audio);

  const author =
    typeof data?.author === "string"
      ? data.author
      : data?.author?.nickname || data?.author?.unique_id || null;
  const thumbnail = absoluteMediaUrl(data?.cover || data?.origin_cover);
  const first = media[0] || null;

  return {
    success: Boolean(first),
    downloadUrl: first?.downloadUrl || null,
    filename: first?.filename || null,
    thumbnail,
    title: data?.title || null,
    author,
    duration: Number.isFinite(data?.duration) ? data.duration : null,
    media,
    // Backwards-compatible shape for older clients.
    videos: media
      .filter((item) => item.type === "video")
      .map((item) => ({ ...item, thumbnail })),
    message: first ? "Media is ready." : "No downloadable media was returned.",
  };
}

async function resolveShortUrl(rawUrl, fetchImpl) {
  const parsed = new URL(rawUrl);
  if (!SHORT_HOSTS.has(parsed.hostname.toLowerCase())) return rawUrl;

  for (const method of ["HEAD", "GET"]) {
    try {
      const response = await fetchImpl(rawUrl, {
        method,
        redirect: "follow",
        headers: { "User-Agent": USER_AGENT },
        signal: AbortSignal.timeout(method === "HEAD" ? 10000 : 12000),
      });
      // Drain/cancel so the socket is released promptly.
      await response.body?.cancel?.().catch(() => {});
      if (
        response.url &&
        validateTikTokUrl(response.url) &&
        !SHORT_HOSTS.has(new URL(response.url).hostname.toLowerCase())
      ) {
        return response.url;
      }
    } catch {
      // Try the next method, then fall back to the original short link.
    }
  }
  return rawUrl;
}

async function fetchTikWm(url, fetchImpl) {
  const attempts = [
    () =>
      fetchImpl("https://www.tikwm.com/api/", {
        method: "POST",
        headers: {
          "User-Agent": USER_AGENT,
          Accept: "application/json, text/plain, */*",
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({ url, hd: "1" }),
        signal: AbortSignal.timeout(25000),
      }),
    () =>
      fetchImpl(
        `https://www.tikwm.com/api/?${new URLSearchParams({ url, hd: "1" })}`,
        {
          headers: {
            "User-Agent": USER_AGENT,
            Accept: "application/json, text/plain, */*",
          },
          signal: AbortSignal.timeout(25000),
        },
      ),
  ];

  let lastError = null;
  for (const attempt of attempts) {
    try {
      const response = await attempt();
      const body = await response.json().catch(() => null);
      if (response.ok && body?.code === 0 && body?.data) return body.data;
      lastError = new Error(body?.msg || `TikWM answered ${response.status}`);
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError || new Error("TikWM did not answer");
}

/** POST /api/download — resolve a TikTok link to downloadable media. */
export async function resolveDownload(input, fetchImpl = fetch) {
  const url = extractTikTokUrl(input);
  if (!validateTikTokUrl(url)) {
    return {
      status: 400,
      body: { success: false, error: "Please provide a valid TikTok video link." },
    };
  }

  const resolvedUrl = await resolveShortUrl(url, fetchImpl);
  const data = await fetchTikWm(resolvedUrl, fetchImpl);
  const body = buildDownloadResponse(data);
  if (!body.success) {
    return {
      status: 502,
      body: {
        success: false,
        error: "This post has no downloadable video, photo or audio.",
      },
    };
  }
  return { status: 200, body };
}

async function fetchMedia(mediaUrl, range, fetchImpl) {
  const referers = ["https://www.tiktok.com/", "https://www.tikwm.com/", null];
  let lastResponse = null;

  for (const referer of referers) {
    let current = mediaUrl;
    for (let hop = 0; hop <= 3; hop += 1) {
      const headers = { "User-Agent": USER_AGENT, Accept: "*/*" };
      if (referer) headers.Referer = referer;
      if (range) headers.Range = range;
      const response = await fetchImpl(current, {
        headers,
        redirect: "manual",
        signal: AbortSignal.timeout(30000),
      });

      if ([301, 302, 303, 307, 308].includes(response.status)) {
        const location = response.headers.get("location");
        await response.body?.cancel?.().catch(() => {});
        if (!location) return response;
        const next = new URL(location, current).href;
        if (!validateMediaUrl(next)) {
          throw new Error("Media host redirected somewhere unexpected.");
        }
        current = next;
        continue;
      }

      lastResponse = response;
      break;
    }
    if (lastResponse && ![401, 403, 404].includes(lastResponse.status)) {
      return lastResponse;
    }
    await lastResponse?.body?.cancel?.().catch(() => {});
  }
  return lastResponse;
}

/**
 * GET /api/download?media=...&name=... — stream the file from this origin
 * with Content-Disposition: attachment. A cross-origin "Save" link only
 * plays the video in a new tab on most phones; this actually downloads it.
 */
export async function streamDownload(req, res, fetchImpl = fetch) {
  const query = req.query || {};
  const mediaUrl = Array.isArray(query.media) ? query.media[0] : query.media;
  const filename = safeFilename(
    Array.isArray(query.name) ? query.name[0] : query.name,
    "viralsave-media.mp4",
  );

  if (!validateMediaUrl(mediaUrl)) {
    return res.status(400).json({ success: false, error: "Invalid media link." });
  }

  const upstream = await fetchMedia(mediaUrl, req.headers?.range, fetchImpl);
  if (!upstream || (!upstream.ok && upstream.status !== 206)) {
    return res.status(502).json({
      success: false,
      error: "The media file could not be fetched. Resolve the link again and retry.",
    });
  }

  res.status(upstream.status === 206 ? 206 : 200);
  res.setHeader(
    "Content-Type",
    upstream.headers.get("content-type") || "application/octet-stream",
  );
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="${filename}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
  );
  res.setHeader("Cache-Control", "private, no-store");
  for (const header of ["content-length", "content-range", "accept-ranges"]) {
    const value = upstream.headers.get(header);
    if (value) res.setHeader(header, value);
  }

  if (!upstream.body) return res.end();
  for await (const chunk of upstream.body) {
    res.write(Buffer.from(chunk));
  }
  return res.end();
}
