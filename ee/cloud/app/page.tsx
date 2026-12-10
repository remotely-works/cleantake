import { Wordmark } from "@/components/Wordmark";
import Link from "next/link";

import { redirect } from "next/navigation";
import { workspaceSession } from "@/lib/workspace";

export default async function HomePage() {
  const session = await workspaceSession();
  if (session) redirect(`/${session.org_slug}`);
  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 32 }}>
      <section style={{ maxWidth: 560, width: "100%", background: "#ffffff", borderRadius: 20, border: "1px solid rgba(25,25,24,0.1)", padding: "36px 40px", display: "flex", flexDirection: "column", gap: 18 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 11, fontSize: 24, fontWeight: 600, letterSpacing: "-0.04em" }}><Wordmark /></div>
        <h1 style={{ fontSize: 34, lineHeight: 1.08, margin: 0, letterSpacing: "-0.03em" }}>
          One team login for <span style={{ boxShadow: "inset 0 -8px 0 #E4F222" }}>product videos.</span>
        </h1>
        <p style={{ color: "#656461", fontSize: 15, lineHeight: 1.5, margin: 0 }}>
          Use your team’s brand and narration account to make videos. Connect a repository to share PR videos in Slack.
        </p>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 6 }}>
          <a href="/api/auth/github" style={{ padding: "10px 18px", borderRadius: 999, background: "#191918", color: "#ffffff", textDecoration: "none", fontSize: 14, fontWeight: 500 }}>Sign in with GitHub</a>
          <a href="/api/auth/google" style={{ padding: "10px 18px", borderRadius: 999, background: "#eeeeea", color: "#191918", textDecoration: "none", fontSize: 14, fontWeight: 500 }}>Sign in with Google</a>
          <Link href="/remotely-works" style={{ padding: "10px 18px", borderRadius: 999, border: "1px solid rgba(25,25,24,0.14)", color: "#191918", textDecoration: "none", fontSize: 14, fontWeight: 500 }}>Open remotely-works</Link>
        </div>
      </section>
    </main>
  );
}
