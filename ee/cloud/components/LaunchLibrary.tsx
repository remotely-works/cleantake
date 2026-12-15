"use client";
import { useEffect, useRef, useState } from 'react';
import { ClaudeCommand } from './ClaudeCommand';
import { ExploreHeader } from './ExploreHeader';

type Study = { sha256: string; frames: number[]; observation: string; principle: string };
type Film = { slug: string; path: string; title: string; publisher: string; seconds: number; tags: string[]; sha256: string; study?: Study };
const library = 'https://videos.cleantake.dev';
const url = (film: Film) => `${library}/${film.path}/video.mp4`;

async function load(name: string, signal: AbortSignal) {
  const response = await fetch(`${library}/${name}.json`, { signal, credentials: 'omit' });
  if (!response.ok) throw new Error('Catalog unavailable');
  return response.json();
}

export function LaunchLibrary({ org, canCreate }: { org: string; canCreate: boolean }) {
  const player = useRef<HTMLVideoElement>(null);
  const [films, setFilms] = useState<Film[]>([]);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState('');
  const [slug, setSlug] = useState('');
  const [count, setCount] = useState(20);
  useEffect(() => {
    const controller = new AbortController();
    Promise.all([load('catalog', controller.signal), load('observations', controller.signal)])
      .then(([catalog, notes]: [Film[], Record<string, Study>]) => {
        setFilms(catalog.map(film => ({ ...film, study: notes[film.slug]?.sha256 === film.sha256 ? notes[film.slug] : undefined })));
      }).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, []);
  const terms = query.toLowerCase().trim().split(/\s+/);
  const results = films.filter(film => {
    const text = [film.publisher, film.title, film.slug, ...film.tags, film.study?.observation, film.study?.principle].join(' ').toLowerCase();
    return terms.every(term => text.includes(term));
  });
  const film = results.find(item => item.slug === slug) ?? results[0];
  return <main className="workpage">
    <ExploreHeader org={org}><input type="search" aria-label="Search launch videos" placeholder="Try split screen or Linear" value={query} onChange={e => { setQuery(e.target.value); setSlug(''); setCount(20); }}/></ExploreHeader>
    {!film ? <p role="status">{failed ? 'Could not load the catalog. Reload to try again.' : films.length ? 'No matching films. Try fewer words.' : 'Loading launch videos…'}</p> :
      <div className="editor-grid">
        <section>
          <video className="reference-player" ref={player} key={film.slug} src={url(film)} controls playsInline preload="metadata"/>
          <h2>{film.title}</h2><p className="muted">{film.publisher} · {film.seconds}s</p>
          {film.study && <><div className="actions">{film.study.frames.map((time,i) => <button key={i} onClick={() => { if (player.current) { player.current.pause(); player.current.currentTime = time; } }}>{time}s</button>)}</div>
            <p>{film.study.observation}</p><p><strong>Try:</strong> {film.study.principle}</p></>}
          {canCreate && <div className="actions"><ClaudeCommand key={film.slug} label="Copy reference for Claude" request={() =>
            `Make a video about the current product in workspace ${org}. Study ${url(film)}#t=${(player.current?.currentTime || 0).toFixed(2)} (catalog slug ${film.slug}) for technique only. Use our own brand and footage.`}/></div>}
        </section>
        <aside className="panel inset library"><h2>{results.length} launch {results.length === 1 ? 'film' : 'films'}</h2>
          {results.slice(0,count).map(item => <button className="frame-note" aria-pressed={item.slug === film.slug} key={item.slug} onClick={() => { setSlug(item.slug); player.current?.scrollIntoView({ block: 'nearest' }); }}><small>{item.publisher} · {item.seconds}s</small>{item.title}</button>)}
          {count < results.length && <button onClick={() => setCount(count + 20)}>Show more</button>}
        </aside>
      </div>}
  </main>;
}
