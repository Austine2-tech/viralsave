
import { useState } from "react";
import {
  Download,
  Link,
  ShieldCheck,
  Zap,
  Video,
  LoaderCircle
} from "lucide-react";

import "./App.css";

function App() {
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [media, setMedia] = useState([]);
  const [preview, setPreview] = useState(null);

  const handleDownload = async (event) => {
    event?.preventDefault();
    setMessage("");
    setMedia([]);
    setPreview(null);

    if (!url.trim()) {
      setMessage("Please paste a video link first.");
      return;
    }

    // Accept TikTok share text: pull the link out of the pasted words.
    const shared = url.match(/https:\/\/[^\s"'<>]+/i)?.[0]?.replace(/[).,!?]+$/, "");
    const candidate = shared || url.trim();

    if (!/^(https?:\/\/)?([a-z0-9-]+\.)*tiktok\.com(\/|$)/i.test(candidate)) {
      setMessage("Please enter a valid TikTok link.");
      return;
    }

    // The server only accepts https links
    const link = `https://${candidate.replace(/^(https?:\/\/)?/i, "").split("#")[0]}`;

    setLoading(true);

    try {
      const response = await fetch("/api/download", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          url: link
        })
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          data.error || "Unable to process this video."
        );
      }

      const items = Array.isArray(data.media) && data.media.length
        ? data.media
        : data.downloadUrl
          ? [{ type: "video", label: "Save video", downloadUrl: data.downloadUrl, filename: data.filename }]
          : [];
      if (!items.length) {
        throw new Error("No downloadable file was returned.");
      }

      setMedia(items);
      setPreview({
        thumbnail: data.thumbnail || data.videos?.[0]?.thumbnail,
        title: data.title,
        author: data.author,
      });
      setMessage("Your media is ready. Tap Save to download it.");

    } catch (error) {
      setMessage(error.message || "Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="app">

      {/* Navigation */}
      <nav className="navbar">
        <a href="/" className="brand">
          <span className="brand-icon">
            <Download size={22} />
          </span>
          Viral<span>Save</span>
        </a>

        <span className="nav-label">
          VIDEO DOWNLOADER
        </span>
      </nav>

      <main>

        {/* Hero Section */}
        <section className="hero">

          <div className="tag">
            <Zap size={14} />
            YOUR MEDIA, YOUR WAY
          </div>

          <h1>
            Save your favorite
            <br />
            <span>TikTok videos.</span>
          </h1>

          <p>
            Download TikTok videos without a watermark
            in a few simple steps.
          </p>

          {/* Download Card */}
          <form className="download-card" onSubmit={handleDownload}>

            <label htmlFor="video-url">
              Paste your video link
            </label>

            <div className="input-wrap">
              <Link size={19} />

              <input
                id="video-url"
                type="text"
                inputMode="url"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck="false"
                placeholder="https://vt.tiktok.com/..."
                value={url}
                onChange={(event) => {
                  setUrl(event.target.value);
                  setMessage("");
                  setMedia([]);
                  setPreview(null);
                }}
              />
            </div>

            <button
              type="submit"
              className="download-btn"
              disabled={loading}
            >
              {loading ? (
                <LoaderCircle
                  className="spin"
                  size={20}
                />
              ) : (
                <Download size={20} />
              )}

              {loading
                ? "Processing..."
                : "Get download links"}
            </button>

            {message && (
              <p className="message" role="status">
                {message}
              </p>
            )}

            {preview?.thumbnail && (
              <div className="preview">
                <img src={preview.thumbnail} alt="" />
                {preview.title && <p className="preview-title">{preview.title}</p>}
                {preview.author && <p className="preview-author">by {preview.author}</p>}
              </div>
            )}

            {media.map((item) => (
              <a
                key={`${item.label}-${item.downloadUrl}`}
                className="download-btn save-link"
                href={item.downloadUrl}
                download={item.filename || true}
              >
                <Download size={20} />
                {item.label || "Save"}
              </a>
            ))}

            <p className="disclaimer">
              Only download content you own or have
              permission to use.
            </p>

          </form>
        </section>

        {/* Features */}
        <section className="features">

          <div>
            <Video size={24} />

            <h3>Video Downloads</h3>

            <p>
              Save TikTok videos to your device.
            </p>
          </div>

          <div>
            <Zap size={24} />

            <h3>Simple & Fast</h3>

            <p>
              A straightforward download experience.
            </p>
          </div>

          <div>
            <ShieldCheck size={24} />

            <h3>Privacy Focused</h3>

            <p>
              No account needed for basic downloads.
            </p>
          </div>

        </section>

      </main>

      {/* Footer */}
      <footer>
        <p>
          © 2026 ViralSave. All rights reserved.
        </p>

        <p>
          Not affiliated with TikTok.
        </p>
      </footer>

    </div>
  );
}

export default App;
