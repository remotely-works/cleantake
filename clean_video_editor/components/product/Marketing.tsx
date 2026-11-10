import Link from "next/link";
import content from "@/lib/product/marketing-content.json";

type Page = { title: string; intro: string; sections: { title: string; text: string }[] };
export function Marketing({ page }: { page: string }) {
  const article = (content as Record<string, Page>)[page];
  return <div className="marketing">
    <header className="marketing-nav">
      <Link className="wordmark clean-video-wordmark" href="/projects">clean_video</Link>
      <nav aria-label="Product pages">
        <Link href="/features">Features</Link>
        <Link href="/about">About</Link>
        <Link className="marketing-signin" href="/projects">Open editor</Link>
      </nav>
    </header>
    <main className="marketing-article">
      <p className="article-kicker">CLEAN_VIDEO / CLIPPY</p>
      <h1>{article.title}</h1>
      <p className="marketing-intro">{article.intro}</p>
      <div className="marketing-sections">{article.sections.map((section) => <section key={section.title}>
        <h2>{section.title}</h2><p>{section.text}</p>
      </section>)}</div>
      <Link className="marketing-cta" href="/projects">Open clean_video <span aria-hidden="true">↗</span></Link>
    </main>
    <footer className="marketing-footer"><span>clean_video</span><nav aria-label="Resources">
      <Link href="/mcp">Agent tools</Link><Link href="/security">Security</Link><Link href="/privacy-policy">Data & privacy</Link>
    </nav></footer>
  </div>;
}
