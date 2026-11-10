import { mcpTools } from "./mcp";
const escape = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
export function mcpDocument(origin: string) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>clean_video MCP Server</title><link rel="stylesheet" href="/marketing.css"></head><body class="mcp-document"><header class="marketing-nav"><a class="wordmark clean-video-wordmark" href="/">clean_video</a><nav><a href="/features">Features</a><a href="/about">About</a><a class="marketing-signin" href="/projects">Open clean_video</a></nav></header><main class="marketing-article"><div class="article-kicker">CLEAN_VIDEO FOR AGENTS</div><h1>clean_video MCP Server</h1><p>Let your agent upload, read feedback and iterate autonomously.</p><h2>Quick start</h2><p>Connect Claude Code, Cursor, ChatGPT, Codex or any MCP client. Start with get_guide to learn the review workflow.</p><pre>claude mcp add --transport http clean_video ${escape(origin)}/mcp</pre><h2>One review loop.</h2><p>Upload the render, share its review link, read timestamped feedback and upload the next version to the same asset. Context and source files stay with the work.</p><a class="pill" href="/projects">Open clean_video →</a><h2>Tools</h2><div class="mcp-tools">${mcpTools.map((tool) => `<div><code>${escape(tool.name)}</code><p>${escape(tool.description)}</p></div>`).join("")}</div></main></body></html>`;
}
