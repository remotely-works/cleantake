"use client";
import Link from "next/link";
import { useState } from "react";
import content from "@/lib/product/marketing-content.json";
import { Icon, Pill } from "./ui";

export const marketingPaths = Object.keys(content);
const titles: Record<string, string> = {
  "frame-io-alternative": "Frame.io Alternatives",
  "flask-vs-frame-io": "Flask vs Frame.io",
  "frame-io-vs-dropbox-replay": "Frame.io vs Dropbox Replay",
  "best-video-review-software": "Best Video Review Software",
  "video-collaboration": "Video Collaboration",
  "ai-video-feedback": "Video Feedback for AI",
  "video-review-for-ai-agents": "Video Review for AI Agents",
  "remotion-hyperframes-video-review": "Remotion & HyperFrames",
  "timestamped-video-feedback": "Timestamped Feedback",
  "privacy-policy": "Privacy Policy",
  "terms-of-service": "Terms of Service",
  security: "Security",
  about: "About",
  pricing: "Pricing",
};
export function Marketing({ page = "home" }: { page?: string }) {
  const [copied, setCopied] = useState(false);
  const [annual, setAnnual] = useState(true);
  const copy = async () => {
    await navigator.clipboard.writeText(
      `Connect to ${location.origin}/mcp, call get_guide, then upload your video for review.`,
    );
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };
  const blocks =
    (
      content as Record<
        string,
        { type: string; text: string; level?: number }[]
      >
    )[page] || [];
  return (
    <div className={`marketing ${page === "home" ? "marketing-home" : ""}`}>
      <header className="marketing-nav">
        <Link className="wordmark" href="/">
          flask
        </Link>
        <nav>
          <Link href="/pricing">Pricing</Link>
          <Link href="/#features">Features</Link>
          <Link className="marketing-signin" href="/home">
            Open Flask
          </Link>
        </nav>
      </header>
      {page === "home" ? (
        <>
          <section className="marketing-hero">
            <h1>
              The world’s fastest way
              <br />
              to review video.
            </h1>
            <p>
              <strong>Talk</strong> and <strong>draw</strong> to get complex
              creative feedback across to your team.
            </p>
            <p>
              Agents <strong>understand</strong> it, <strong>iterate</strong>{" "}
              and <strong>upload autonomously</strong>,<br />
              with code and context saved alongside video.
            </p>
            <div className="hero-cta">
              <Link className="pill primary" href="/home">
                Open Flask
                <Icon name="ChevronRight" size={15} />
              </Link>
              <Pill onClick={() => void copy()}>
                {copied ? "Copied" : "Copy Prompt"}
                <Icon name={copied ? "Check" : "Copy"} size={14} />
              </Pill>
            </div>
            <div className="testimonial">
              <q>The moment our team tried it, we canceled Frame.io</q>
              <div>
                <img
                  src="/images/testimonials/simone.webp"
                  alt="Simone Ferretti"
                />
                <strong>@sferro21</strong>
                <span className="verified">✦</span>
                <span>Producer, Creator (1.6M followers)</span>
              </div>
            </div>
          </section>
          <section className="hero-demo">
            <div className="demo-chrome">
              <span className="wordmark">flask</span>
              <span>›</span>
              <span>☎ ACME Studios</span>
              <span>›</span>
              <span>🚀 October Launches</span>
              <span>›</span>
              <span>Launch Video</span>
              <Icon name="Ellipsis" size={12} />
              <Link href="/a/rEBLB">
                Open Demo
                <Icon name="ExternalLink" size={12} />
              </Link>
            </div>
            <div className="demo-app">
              <div className="demo-video">
                <div>
                  <span>v2</span> Context
                </div>
                <video
                  controls
                  poster="/images/demo/hero-asset-poster.jpg"
                  src="/demo/review.mp4"
                  playsInline
                  preload="none"
                />
                <div className="demo-composer">
                  <Icon name="Mic" size={21} />
                  <span>Leave Feedback...</span>
                  <Icon name="ArrowUp" size={19} />
                </div>
              </div>
              <aside>
                <small>Feedback</small>
                <div>
                  <img src="/images/demo/marty.jpg" alt="Marty" />
                  <span>
                    Marty <small>2h ago</small>
                  </span>
                  <span>0:12</span>
                </div>
                <p>
                  I love the new opening! Could we hold on this shot a little
                  longer?
                </p>
                <span className="demo-tag">✓ Done</span>
                <div>
                  <span className="demo-avatar">J</span>
                  <span>
                    Jess <small>1h ago</small>
                  </span>
                  <span>0:26</span>
                </div>
                <p>Let’s make the movement feel a little softer here.</p>
                <img
                  className="demo-ref"
                  src="/images/demo/reference.jpg"
                  alt="Visual reference"
                />
              </aside>
            </div>
          </section>
          <section id="features" className="marketing-features">
            <h2>Talk, Draw, Show</h2>
            <p>
              Feedback the way you think. Talk through the cut, point at the
              frame, and show exactly what you mean.
            </p>
            <div className="feature-grid">
              <article>
                <div className="feature-visual">
                  <Icon name="Mic" size={48} />
                  <span className="voice-bars">▂ ▄ ▆ █ ▆ ▃ ▅ █ ▄ ▂ ▆ ▃ ▄</span>
                </div>
                <h3>Say it. Don’t type it.</h3>
                <p>
                  Record your voice and get timestamped, organized feedback
                  automatically.
                </p>
              </article>
              <article>
                <img
                  src="/images/girl-running-home-poster.jpg"
                  alt="Video review"
                />
                <h3>Draw on the moment.</h3>
                <p>
                  Point out exactly what needs to change, right on the frame.
                </p>
              </article>
              <article>
                <img
                  src="/images/demo-screen-share.jpg"
                  alt="Screen reference"
                />
                <h3>Show your references.</h3>
                <p>Record your screen or camera alongside your feedback.</p>
              </article>
            </div>
          </section>
          <section className="marketing-agents">
            <span className="eyebrow">FOR PEOPLE AND AGENTS</span>
            <h2>
              Your taste.
              <br />
              Your agent’s execution.
            </h2>
            <p>
              Upload, review, iterate. One link holds every version, every note,
              and the source files to keep the work moving.
            </p>
            <div>
              <Link className="pill primary" href="/mcp">
                Connect Your Agent
                <Icon name="ArrowRight" size={14} />
              </Link>
              <Link className="pill" href="/assets">
                Open Workspace
              </Link>
            </div>
            <div className="agent-badges">
              <span>✳ Claude</span>
              <span>◉ ChatGPT</span>
              <span>◈ Cursor</span>
              <span>⌘ Codex</span>
            </div>
          </section>
          <section className="marketing-cta">
            <h2>Make your next video better.</h2>
            <Link className="pill primary" href="/home">
              Open Flask
              <Icon name="ArrowRight" size={15} />
            </Link>
          </section>
        </>
      ) : page === "pricing" ? (
        <section className="pricing-page">
          <h1>Pricing</h1>
          <p>Video review for your team and your agents.</p>
          <div className="billing-toggle">
            <button
              className={annual ? "active" : ""}
              onClick={() => setAnnual(true)}
            >
              Yearly
            </button>
            <button
              className={!annual ? "active" : ""}
              onClick={() => setAnnual(false)}
            >
              Monthly
            </button>
          </div>
          <div className="pricing-grid">
            {[
              [
                "Free",
                "Get started free, no card required",
                "$0",
                [
                  "Every review feature",
                  "Unlimited versions",
                  "Voice, camera and screen feedback",
                  "Free reviewers",
                ],
              ],
              [
                "Pro",
                "Video review and collaboration for teams and their agents",
                annual ? "$15" : "$19",
                [
                  "Unlimited assets",
                  "Unlimited reviewers",
                  "Code and context",
                  "Agent integration",
                ],
              ],
              [
                "Business",
                "Tailored to how your team works",
                "Custom",
                [
                  "Everything in Pro",
                  "Advanced permissions",
                  "Priority support",
                  "Onboarding",
                ],
              ],
            ].map(([name, description, price, features]) => (
              <article key={String(name)}>
                <h2>{name}</h2>
                <p>{description}</p>
                <div className="price">
                  {price}
                  {name === "Pro" && <small>/ member / month</small>}
                </div>
                <Link
                  className={`pill ${name === "Pro" ? "primary" : ""}`}
                  href="/home"
                >
                  Open Flask
                  <Icon name="ArrowRight" size={14} />
                </Link>
                <ul>
                  {(features as string[]).map((feature) => (
                    <li key={feature}>
                      <Icon name="Check" size={14} />
                      {feature}
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </section>
      ) : (
        <article
          className={`marketing-article ${page === "about" ? "about-article" : ""}`}
        >
          <div className="article-kicker">
            {page === "about" ? (
              <img src="/images/enri-pfp.jpg" alt="Enrico Tartarotti" />
            ) : (
              <span>FLASK · {titles[page] || page}</span>
            )}
          </div>
          {blocks.map((block, index) =>
            block.type === "heading" ? (
              block.level === 1 ? (
                <h1 key={index}>{block.text}</h1>
              ) : block.level === 2 ? (
                <h2 key={index}>{block.text}</h2>
              ) : (
                <h3 key={index}>{block.text}</h3>
              )
            ) : block.type === "item" ? (
              <div className="article-item" key={index}>
                <Icon name="Check" size={13} />
                <p>{block.text}</p>
              </div>
            ) : (
              <p key={index}>{block.text}</p>
            ),
          )}
          <div className="article-bottom-cta">
            <h2>Review your next video on Flask.</h2>
            <Link className="pill primary" href="/home">
              Open Flask
              <Icon name="ArrowRight" size={15} />
            </Link>
          </div>
        </article>
      )}
      <footer className="marketing-footer">
        <div>
          <Link className="wordmark" href="/">
            flask
          </Link>
          <p>Video review for teams and agents.</p>
          <span>© {new Date().getFullYear()} Flask</span>
        </div>
        <div>
          <h3>Product</h3>
          <Link href="/pricing">Pricing</Link>
          <Link href="/mcp">MCP & Agents</Link>
          <Link href="/about">About</Link>
          <Link href="/security">Security</Link>
        </div>
        <div>
          <h3>Resources</h3>
          {Object.entries(titles)
            .filter(
              ([key]) =>
                ![
                  "about",
                  "pricing",
                  "privacy-policy",
                  "terms-of-service",
                  "security",
                ].includes(key),
            )
            .slice(0, 7)
            .map(([path, title]) => (
              <Link key={path} href={`/${path}`}>
                {title}
              </Link>
            ))}
        </div>
        <div>
          <h3>Legal</h3>
          <Link href="/privacy-policy">Privacy Policy</Link>
          <Link href="/terms-of-service">Terms of Service</Link>
          <Link href="/llms.txt">For Agents</Link>
        </div>
      </footer>
    </div>
  );
}
