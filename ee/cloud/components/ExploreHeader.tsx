import Link from 'next/link';
import type { ReactNode } from 'react';

export function ExploreHeader({ org, motion = false, children }: { org: string; motion?: boolean; children: ReactNode }) {
  const base = `/${org}/explore`;
  return <>
    <header className="page-head"><h1>Explore</h1>{children}</header>
    <nav className="explore-nav" aria-label="Reference libraries">
      <Link href={base} aria-current={!motion ? 'page' : undefined}>Launch videos</Link>
      <Link href={`${base}/motion`} aria-current={motion ? 'page' : undefined}>Motion components</Link>
    </nav>
  </>;
}
