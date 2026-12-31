import assert from "node:assert/strict";
import test from "node:test";

import {
  buildDownloadResponse,
  extractTikTokUrl,
  resolveDownload,
  streamDownload,
  validateMediaUrl,
  validateTikTokUrl,
} from "../lib/download.js";

test("extracts a TikTok link from share text", () => {
  assert.equal(
    extractTikTokUrl("Check out this video https://vt.tiktok.com/ZSabc123/ now"),
    "https://vt.tiktok.com/ZSabc123/",
  );
  assert.equal(
    extractTikTokUrl("www.tiktok.com/@a/video/123"),
    "www.tiktok.com/@a/video/123",
  );
});

test("validates TikTok and media hosts", () => {
  assert.equal(validateTikTokUrl("https://www.tiktok.com/@a/video/123"), true);
  assert.equal(validateTikTokUrl("https://vt.tiktok.com/ZSabc123/"), true);
  assert.equal(validateTikTokUrl("https://example.com/@a/video/123"), false);
  assert.equal(validateTikTokUrl("https://www.tiktok.com/"), false);
  assert.equal(validateMediaUrl("https://www.tikwm.com/video/media/play/1.mp4"), true);
  assert.equal(validateMediaUrl("https://v16m.tiktokcdn.com/abc.mp4"), true);
  assert.equal(validateMediaUrl("https://evil.example/abc.mp4"), false);
  assert.equal(validateMediaUrl("https://www.tikwm.com.evil.example/abc.mp4"), false);
});

test("builds same-origin download links with preview metadata", () => {
  const body = buildDownloadResponse({
    id: "123",
    title: "A title",
    author: { nickname: "Austine", unique_id: "gaza51" },
    cover: "/video/cover/123.jpg",
    play: "/video/media/play/123.mp4",
    hdplay: "https://v16m.tiktokcdn.com/hd.mp4",
    music: "/video/music/123.mp3",
    duration: 42,
  });

  assert.equal(body.success, true);
  assert.equal(body.title, "A title");
  assert.equal(body.author, "Austine");
  assert.match(body.thumbnail, /^https:\/\/www\.tikwm\.com\//);
  assert.match(body.downloadUrl, /^\/api\/download\?media=/);
  assert.deepEqual(
    body.media.map((item) => item.label),
    ["Save video", "Save HD video", "Save audio"],
  );
});

test("photo posts return every photo instead of failing", () => {
  const body = buildDownloadResponse({
    id: "9",
    images: ["/video/photo/1.jpg", "/video/photo/2.jpg"],
  });
  assert.equal(body.success, true);
  assert.deepEqual(
    body.media.map((item) => item.filename),
    ["viralsave-9-photo-1.jpg", "viralsave-9-photo-2.jpg"],
  );
});

test("resolveDownload accepts share text and returns media", async () => {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push([String(url), options?.method || "GET"]);
    return Response.json({
      code: 0,
      data: { id: "7", play: "/video/media/play/7.mp4", cover: "/c.jpg" },
    });
  };

  const result = await resolveDownload(
    "watch this https://www.tiktok.com/@a/video/7 please",
    fetchImpl,
  );
  assert.equal(result.status, 200);
  assert.equal(result.body.success, true);
  assert.equal(calls[0][1], "POST");
});

test("streamDownload sends attachment headers and bytes", async () => {
  const headers = {};
  const chunks = [];
  const res = {
    statusCode: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    setHeader(name, value) {
      headers[name.toLowerCase()] = value;
    },
    write(chunk) {
      chunks.push(Buffer.from(chunk));
    },
    end() {
      this.ended = true;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
  const fetchImpl = async () =>
    new Response("video-bytes", {
      status: 200,
      headers: { "content-type": "video/mp4", "content-length": "11" },
    });

  await streamDownload(
    {
      query: {
        media: "https://www.tikwm.com/video/media/play/7.mp4",
        name: "viralsave-7.mp4",
      },
      headers: {},
    },
    res,
    fetchImpl,
  );

  assert.equal(res.statusCode, 200);
  assert.match(headers["content-disposition"], /^attachment;/);
  assert.equal(Buffer.concat(chunks).toString(), "video-bytes");
  assert.equal(res.ended, true);
});

test("streamDownload refuses non-media hosts", async () => {
  let status;
  const res = {
    status(code) {
      status = code;
      return this;
    },
    json() {
      return this;
    },
  };
  await streamDownload(
    { query: { media: "https://example.com/secret" }, headers: {} },
    res,
    async () => {
      throw new Error("must not fetch");
    },
  );
  assert.equal(status, 400);
});
