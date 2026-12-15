"use client";
import { useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, MapPin, Columns2 } from 'lucide-react';
import { ClaudeCommand } from './ClaudeCommand';
import { FeedRefresh } from './FeedRefresh';

type Note = { id: string; author_name: string; timestamp_seconds: number; body: string };
type Cut = { id: string; title: string; version: number };
type Props = {
  orgSlug: string;
  job: { id: string; title: string; number?: number; status: string; error?: string; thumbnail: boolean; posted: boolean };
  initialComments: Note[];
  versions: Cut[];
  canEdit: boolean;
};

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${(seconds % 60).toFixed(2).padStart(5, '0')}`;
const media = (id: string) => `/v1/renders/${id}/video`;

export function CloudReview({ orgSlug, job, initialComments, versions, canEdit }: Props) {
  const router = useRouter();
  const player = useRef<HTMLVideoElement>(null);
  const comparison = useRef<HTMLVideoElement>(null);
  const [comments, setComments] = useState(initialComments);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [marking, setMarking] = useState(false);
  const [pin, setPin] = useState('');
  const [at, setAt] = useState(0);
  const [other, setOther] = useState('');
  const [status, setStatus] = useState('');
  const latest = versions[0];
  const selected = versions.find(cut => cut.id === job.id);
  const older = selected && selected.id !== latest.id;
  const alternatives = versions.filter(cut => cut !== selected);
  const point = /^\[Frame (\d{1,3})%, (\d{1,3})%\]/.exec(pin);
  const endpoint = `/api/projects?id=${job.id}`;

  function pause() {
    player.current?.pause();
    setAt(player.current?.currentTime || 0);
  }

  function sync() {
    const video = player.current, second = comparison.current;
    if (!video || !second || !Number.isFinite(second.duration)) return;
    if (Math.abs(video.currentTime - second.currentTime) > 0.1) second.currentTime = Math.min(second.duration, video.currentTime);
    if (video.paused || second.currentTime >= second.duration) second.pause();
    else if (second.paused) void second.play().catch(() => setStatus('Press play to resume the comparison.'));
  }

  async function submit(restore: boolean) {
    if (busy) return;
    setBusy(true);
    setStatus('');
    try {
      const target = restore ? '/api/projects' : `/v1/renders/${job.id}/comments`;
      const data = restore ? { restore: job.id, parent: latest.id } : { body: [pin, draft.trim()].filter(Boolean).join(' '), timestamp_seconds: Number(at.toFixed(2)) };
      const response = await fetch(target, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-cleantake-org': orgSlug }, body: JSON.stringify(data) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not save your change.');
      if (restore) {
        router.replace(result.review);
        router.refresh();
      } else {
        setComments(current => [...current, result.comment].sort((a, b) => a.timestamp_seconds - b.timestamp_seconds));
        setDraft('');
        setPin('');
        setMarking(false);
      }
    } catch (error) { setStatus(error instanceof Error ? error.message : 'Try again.'); }
    finally { setBusy(false); }
  }

  if (job.status !== 'completed') {
    const active = job.status === 'queued' || job.status === 'running';
    return <main className="workpage">
      {active && <FeedRefresh />}
      <Link href={`/${orgSlug}`}>← Videos</Link>
      <header className="page-head"><h1>{job.title}</h1></header>
      <section className="panel inset"><h2>{job.status === 'queued' ? 'Queued' : active ? 'Generating video' : 'Render failed'}</h2>
        <p>{active ? 'This page updates when the video is ready.' : job.error || 'The renderer did not produce a video.'}</p>
      </section>
    </main>;
  }
  return <main className="workpage film-editor">
    <Link className="back" href={`/${orgSlug}`}><ArrowLeft size={16}/>Videos</Link>
    <header className="page-head"><h1>{selected?.title || `${job.number ? `#${job.number} · ` : ''}${job.title}`}</h1>
      {selected && <div className="actions">
        <select aria-label="Version" value={job.id} onChange={event => router.push(`?cut=${event.target.value}`)}>
          {versions.map(c => <option key={c.id} value={c.id}>Version {c.version}{c === latest ? ' · Latest' : ''}</option>)}
        </select>
        {alternatives.length > 0 && <button aria-pressed={!!other} onClick={() => { pause(); setOther(other ? '' : alternatives[0].id); }}><Columns2 size={16}/>{other ? 'Close comparison' : 'Compare'}</button>}
      </div>}
    </header>
    <div className="editor-grid">
      <section>
        <div className={other ? 'cuts comparing' : 'cuts'}>
          <div>
            {other && <div className="cut-label">Version {selected?.version}</div>}
            <div className="picture">
              <video controls playsInline ref={player} src={media(job.id)} poster={job.thumbnail ? `/v1/renders/${job.id}/thumbnail` : undefined}
                onTimeUpdate={sync} onSeeked={e => { if (!draft && !pin) setAt(e.currentTarget.currentTime); sync(); }} onPlay={() => { setPin(''); setMarking(false); sync(); }} onPause={e => { if (!draft && !pin) setAt(e.currentTarget.currentTime); sync(); }}/>
              {marking && <button className="pin-layer" aria-label="Select a point on the frame" onClick={e => {
                const rect = e.currentTarget.getBoundingClientRect();
                const x = e.detail ? Math.round((e.clientX - rect.left) / rect.width * 100) : 50;
                const y = e.detail ? Math.round((e.clientY - rect.top) / rect.height * 100) : 50;
                setPin(`[Frame ${x}%, ${y}%]`); setMarking(false);
              }}/>}
              {point && <span className="frame-pin" style={{ left: `${point[1]}%`, top: `${point[2]}%` }}/>}
            </div>
          </div>
          {other && <div><div className="cut-label"><select aria-label="Compare with" value={other} onChange={e => setOther(e.target.value)}>
            {alternatives.map(c => <option key={c.id} value={c.id}>Version {c.version}</option>)}</select></div>
            <video ref={comparison} muted playsInline src={media(other)} onLoadedMetadata={sync}/></div>}
        </div>
        <div className="actions">
          <a className="button" href={media(job.id)} download={`${job.id}.mp4`}>Download MP4</a>
          {job.thumbnail && <a className="button" href={`/v1/renders/${job.id}/thumbnail`} download>Thumbnail</a>}
          {selected && canEdit && <a className="button" href={`${endpoint}&download=1`} download>Source ZIP</a>}
          {selected && canEdit && (older ? <button disabled={busy} onClick={() => submit(true)}>Restore as V{latest.version + 1}</button> :
            <ClaudeCommand label="Copy edit command for Claude" request={() => `Open cut ${job.id} in workspace ${orgSlug}. Apply the review feedback and show me the revised video. Keep the same editor link when I approve the new version.`}/>)}
        </div>
        {job.posted && <p className="muted">Shared in Slack</p>}
        <p role="status">{status}</p>
      </section>
      <aside className="panel inset"><h2>Feedback</h2>
        <form onSubmit={e => { e.preventDefault(); void submit(false); }}>
          <textarea aria-label="Feedback at playhead" placeholder="What should change?" rows={3} value={draft} disabled={busy} onFocus={() => { if (!draft && !pin) pause(); }} onChange={e => setDraft(e.target.value)}/>
          <div className="actions"><button type="button" disabled={busy} aria-pressed={marking || !!pin} onClick={() => { pause(); setPin(''); setMarking(!marking && !pin); }}><MapPin size={14}/>{pin ? 'Clear pin' : marking ? 'Cancel' : 'Pin'}</button>
            <button type="submit" className="primary" disabled={busy || !draft.trim() || marking}>Post at {clock(at)}</button></div>
          {marking && <small>Click the spot you mean on the video.</small>}
        </form>
        {comments.map(note => <button className="frame-note" key={note.id} onClick={() => {
          pause(); if (player.current) player.current.currentTime = note.timestamp_seconds;
          setAt(note.timestamp_seconds); setMarking(false); setPin(pointFor(note.body));
        }}><small>{clock(note.timestamp_seconds)} · {note.author_name}</small>{note.body.slice(pointFor(note.body).length).trim()}</button>)}
      </aside>
    </div>
  </main>;
}

function pointFor(body: string) {
  return /^\[Frame \d{1,3}%, \d{1,3}%\]/.exec(body)?.[0] ?? '';
}
