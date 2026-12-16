"use client";
import { useRef, useState } from 'react';
import type { Motion, MotionIndex } from '@/lib/motion';
import { ClaudeCommand } from './ClaudeCommand';
import { ExploreHeader } from './ExploreHeader';

function MotionPreview({ item, org, canCreate }: { item: Motion; org: string; canCreate: boolean }) {
  const [failed, setFailed] = useState(false);
  const hoverPlayback = useRef(false);
  return <>
    {item.preview && !failed ? <video className="reference-player" src={`/${org}/explore/motion/${item.id}?v=${item.preview}`} aria-label={`${item.title} preview`} controls playsInline muted loop preload="metadata"
      onPointerEnter={({ currentTarget, pointerType }) => {
        if (pointerType !== 'mouse' || !currentTarget.paused || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        hoverPlayback.current = true;
        void currentTarget.play().catch(() => { hoverPlayback.current = false; });
      }}
      onPointerDown={() => { hoverPlayback.current = false; }}
      onPointerLeave={({ currentTarget }) => {
        if (hoverPlayback.current) currentTarget.pause();
        hoverPlayback.current = false;
      }}
      onError={() => setFailed(true)} />
      : <p className="motion-empty" role="status">{failed ? 'Could not load this preview.' : 'No preview available.'}</p>}
    <h2>{item.title}</h2>
    <p className="muted">{item.category} · {item.usage ? 'Native in Nanoframes' : 'Reference only'}
      {item.previewKind === 'illustration' && ' · Illustrative preview'}
      {item.previewKind === 'native' && ' · Rendered with Nanoframes'}
      {item.previewKind === 'original' && ' · Original Hyperframes preview'}
    </p>
    <p>{item.description}</p>
    {item.usage && <p><code>data-nf="{item.id}"</code> {item.usage}</p>}
    {item.note && <p><strong>Original preview:</strong> {item.note}</p>}
    {item.packs.length > 0 && <p className="motion-packs">{item.packs.join(' · ')}</p>}
    {canCreate && <div className="actions"><ClaudeCommand label="Copy reference for Claude" request={() =>
      `Make a video about the current product in workspace ${org}. ${item.usage ? `Use the native Nanoframes component data-nf="${item.id}". ${item.usage}` : `Study ${item.title} (${item.id}) in the motion catalog as a design reference only. ${item.description} This is not a native component.`} Use our own brand and footage.`}/></div>}
    <p className="muted"><a href={item.source} target="_blank" rel="noreferrer">Original Hyperframes reference</a> · HeyGen, Apache 2.0</p>
  </>;
}

export function MotionLibrary({ index, org, canCreate }: { index: MotionIndex | null; org: string; canCreate: boolean }) {
  const [query, setQuery] = useState('');
  const [pack, setPack] = useState('');
  const [category, setCategory] = useState('');
  const [native, setNative] = useState(false);
  const [selected, setSelected] = useState('');
  const player = useRef<HTMLElement>(null);
  const items = index?.entries ?? [];
  const terms = query.toLowerCase().trim().split(/\s+/);
  const results = items.filter(item => {
    if ((pack && !item.packs.includes(pack)) || (category && item.category !== category) || (native && !item.usage)) return false;
    const text = [item.title, item.id, item.category, item.description, item.note, item.usage, ...item.tags, ...item.packs].join(' ').toLowerCase();
    return terms.every(term => text.includes(term));
  });
  const exact = query.trim().toLowerCase().replace(/\s+/g, '-');
  const current = results.find(item => item.id === selected) ?? results.find(item => item.id === exact) ?? results[0];
  return <main className="workpage">
    <ExploreHeader org={org} motion><input type="search" aria-label="Search motion" placeholder="Try cursor or reveal" value={query} onChange={event => { setSelected(''); setQuery(event.target.value); }} /></ExploreHeader>
    {!index ? <p role="status">The motion library is not available yet.</p> : <>
      <div className="actions motion-filters">
        <select aria-label="Motion pack" value={pack} onChange={event => setPack(event.target.value)}>
          <option value="">All packs</option>
          {Object.keys(index.directions).map(name => <option key={name} value={name}>{name[0].toUpperCase() + name.slice(1)}</option>)}
        </select>
        <select aria-label="Category" value={category} onChange={event => setCategory(event.target.value)}>
          <option value="">All categories</option>
          {[...new Set(items.map(item => item.category))].sort().map(name => <option key={name}>{name}</option>)}
        </select>
        <button aria-pressed={native} onClick={() => setNative(!native)}>Native only</button>
      </div>
      {pack && <p>{index.directions[pack]}</p>}
      {!current ? <p role="status">No matches. Try fewer words or change the filters.</p> : <div className="editor-grid">
        <section ref={player}><MotionPreview item={current} key={current.id} org={org} canCreate={canCreate}/></section>
        <aside className="panel inset library">
          <h2 aria-live="polite">{results.length} {results.length === 1 ? 'component' : 'components'}</h2>
          {results.map(item => <button key={item.id} className="frame-note" aria-pressed={item === current} onClick={() => { setSelected(item.id); player.current?.scrollIntoView({ block: 'nearest' }); }}>
            <small>{item.category}{item.usage && ' · Native'}</small>{item.title}
          </button>)}
        </aside>
      </div>}
    </>}
  </main>;
}
