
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
  const [videoLink, setVideoLink] = useState("");
  const [hdLink, setHdLink] = useState("");
  const [audioLink, setAudioLink] = useState("");

  const handleDownload = async () => {
    setMessage("");
    setVideoLink("");
    setHdLink("");
    setAudioLink("");

    if (!url.trim()) {
      setMessage("Please paste a video link first.");
      return;
    }

    if (!/^(https?:\/\/)?([a-z0-9-]+\.)*tiktok\.com(\/|$)/i.test(url.trim())) {
      setMessage("Please enter a valid TikTok link.");
      return;
    }

    // The server only accepts https links
    const link = `https://${url.trim().replace(/^(https?:\/\/)?/i, "").split("#")[0]}`;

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

      if (!data.downloadUrl) {
        throw new Error("No downloadable file was returned.");
      }

      setVideoLink(data.downloadUrl);
      setHdLink(data.hdUrl || "");
      setAudioLink(data.audioUrl || "");
      setMessage("Your video is ready.");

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
          <div className="download-card">

            <label htmlFor="video-url">
              Paste your video link
            </label>

            <div className="input-wrap">
              <Link size={19} />

              <input
                id="video-url"
                type="url"
                placeholder="https://vt.tiktok.com/..."
                value={url}
                onChange={(event) => {
                  setUrl(event.target.value);
                  setMessage("");
                  setVideoLink("");
                  setHdLink("");
                  setAudioLink("");
                }}
              />
            </div>

            <button
              type="button"
              className="download-btn"
              onClick={handleDownload}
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
                : "Download Video"}
            </button>

            {message && (
              <p className="message" role="status">
                {message}
              </p>
            )}

            {videoLink && (
              <a
                className="download-btn save-link"
                href={videoLink}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Download size={20} />
                Save Standard quality
              </a>
            )}

            {hdLink && (
              <a
                className="download-btn save-link"
                href={hdLink}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Download size={20} />
                Save HD quality
              </a>
            )}

            {audioLink && (
              <a
                className="download-btn save-link"
                href={audioLink}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Download size={20} />
                Save audio
              </a>
            )}

            <p className="disclaimer">
              Only download content you own or have
              permission to use.
            </p>

          </div>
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

            <h3>No Sign-up</h3>

            <p>
              No account or sign-up needed.
            </p>
          </div>

        </section>

        <section className="info">
          <h2>How to download a TikTok video without a watermark</h2>
          <ol>
            <li>In TikTok, open the video, tap Share, then Copy link.</li>
            <li>Paste the link into the box above and tap Download Video.</li>
            <li>Tap Save Standard quality, or Save HD quality if it is shown. If it opens in a player, use the menu to download it.</li>
          </ol>

          <h2>Questions</h2>
          <h3>Is ViralSave free?</h3>
          <p>Yes. You do not need an account or an app.</p>
          <h3>Can I download private videos?</h3>
          <p>No. Only public videos are supported.</p>
          <h3>Can I reuse a video I download?</h3>
          <p>Only if it is yours or the creator has given you permission.</p>

          <h2>Privacy</h2>
          <p>
            The link you paste is sent to our server and to TikWM, a third-party
            service, to find the video. The video file loads from a third-party
            server, and our hosting provider may keep technical logs.
          </p>
        </section>

      </main>

      {/* Footer */}
      <footer>
        <p>
          &copy; 2026 ViralSave. All rights reserved.
        </p>

        <p>
          Not affiliated with TikTok.
        </p>
      </footer>

    </div>
  );
}

export default App;
