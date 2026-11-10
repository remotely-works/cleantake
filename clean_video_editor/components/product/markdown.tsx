"use client";
import { Fragment, type ReactNode } from "react";
export function Markdown({
  text,
  onTime,
  onRecordingTime,
}: {
  text: string;
  onTime?: (time: number) => void;
  onRecordingTime?: (time: number) => void;
}) {
  function inline(value: string): ReactNode[] {
    const tokens = value.split(
      /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[[^\]]+\]\([^)]+\)|@[\w.-]+)/g,
    );
    return tokens.map((token, i) => {
      if (token.startsWith("**"))
        return <strong key={i}>{token.slice(2, -2)}</strong>;
      if (token.startsWith("*")) return <em key={i}>{token.slice(1, -1)}</em>;
      if (token.startsWith("`"))
        return <code key={i}>{token.slice(1, -1)}</code>;
      if (token.startsWith("@"))
        return (
          <span className="mention" key={i}>
            {token}
          </span>
        );
      const link = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (link) {
        const time = link[2].match(/^#(?:t|rt)=(\d+(?:\.\d+)?)/);
        if (time)
          return (
            <button
              key={i}
              className="inline-time"
              onClick={() =>
                (link[2].startsWith("#rt=") ? onRecordingTime : onTime)?.(
                  Number(time[1]),
                )
              }
            >
              {link[1]}
            </button>
          );
        if (/^(https?:\/\/|\/)/.test(link[2]))
          return (
            <a key={i} href={link[2]} target="_blank" rel="noreferrer">
              {link[1]}
            </a>
          );
        return link[1];
      }
      return <Fragment key={i}>{token}</Fragment>;
    });
  }
  const blocks = text.split(/(```[\s\S]*?```)/g);
  return (
    <div className="markdown">
      {blocks.map((block, bi) =>
        block.startsWith("```") ? (
          <pre key={bi}>
            <code>{block.replace(/^```\w*\n?/, "").replace(/```$/, "")}</code>
          </pre>
        ) : (
          block.split("\n").map((line, i) =>
            /^#{1,3} /.test(line) ? (
              <h4 key={`${bi}-${i}`}>{inline(line.replace(/^#{1,3} /, ""))}</h4>
            ) : /^\s*[-*] /.test(line) ? (
              <div className="markdown-list" key={`${bi}-${i}`}>
                <span>•</span>
                <span>{inline(line.replace(/^\s*[-*] /, ""))}</span>
              </div>
            ) : /^\s*\d+\. /.test(line) ? (
              <div className="markdown-list" key={`${bi}-${i}`}>
                <span>{line.match(/^\s*\d+/)?.[0]}.</span>
                <span>{inline(line.replace(/^\s*\d+\. /, ""))}</span>
              </div>
            ) : (
              <p key={`${bi}-${i}`}>{inline(line) || "\u00a0"}</p>
            ),
          )
        ),
      )}
    </div>
  );
}
