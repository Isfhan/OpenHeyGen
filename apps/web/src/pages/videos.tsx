import type { ExportedVideo } from '@openheygen/contracts';
import { EmptyState, IconButton, Modal, Notice } from '@openheygen/ui-theme';
import { Download, Film, Play, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useApp, useAssetUrl, useCollection } from '../services.tsx';
import { clock, download, fileName, relativeTime } from './common/format.ts';
import { removeUnusedAssets } from './common/projects.ts';
import { Loading, Page, SearchBox } from './common/ui.tsx';
import { useUndo } from './common/undo.tsx';
import { useTask } from './common/use-task.ts';

const extension = (mime: string) => (mime.includes('mp4') ? 'mp4' : mime.includes('webm') ? 'webm' : 'video');
export default function Videos() {
  const { store } = useApp();
  const videos = useCollection('exports');
  const [query, setQuery] = useState(''); const [playing, setPlaying] = useState<ExportedVideo | null>(null);
  const task = useTask(); const undo = useUndo();
  const save = (v: ExportedVideo) => task.run(async () => {
    const asset = await store.assets.get(v.assetId);
    if (!asset) throw new Error('This video file is no longer in the browser. Open its project and export it again.');
    download(asset.blob, fileName(v.title, extension(v.mimeType)));
  });
  const remove = (v: ExportedVideo) => task.run(async () => {
    await store.exports.remove(v.id);
    undo.offer({ label: `Deleted "${v.title}"`, undo: () => store.exports.put(v), finish: () => removeUnusedAssets(store, [v.assetId]) });
  });
  const shown = videos?.filter((v) => v.title.toLowerCase().includes(query.trim().toLowerCase())).sort((a, b) => b.createdAt - a.createdAt);
  return <Page title="Videos" intro="Finished videos you exported. They are kept in this browser only, so download the ones you need.">
    {task.error ? <Notice tone="danger">{task.error}</Notice> : null}
    {!videos || !shown ? <Loading /> : !videos.length ? <EmptyState icon={<Film />} title="No videos yet" action={<a className="btn" href="#/projects">Go to projects</a>}>Open a project and export it. The finished video appears here.</EmptyState> : <>
      <div className="pg-bar"><SearchBox label="Search videos" value={query} onChange={setQuery} /></div>
      {shown.length ? <ul className="pg-grid">{shown.map((v) => <li key={v.id} className="pg-card">
        <button type="button" className="pg-thumb" aria-label={`Play ${v.title}`} onClick={() => setPlaying(v)}><Poster assetId={v.assetId} /><i className="pg-play"><Play size={18} /></i></button>
        <span className="pg-card-title" title={v.title}>{v.title}</span>
        <div className="pg-card-meta"><span className="small muted">{clock(v.durationSec)}, {extension(v.mimeType).toUpperCase()}, {relativeTime(v.createdAt)}</span></div>
        <div className="pg-tools"><IconButton label={`Download ${v.title}`} onClick={() => void save(v)}><Download size={16} /></IconButton><IconButton label={`Delete ${v.title}`} onClick={() => void remove(v)}><Trash2 size={16} /></IconButton></div>
      </li>)}</ul> : <EmptyState title="No videos match">Try a different name.</EmptyState>}</>}
    <Modal title={playing?.title ?? 'Video'} open={playing !== null} onClose={() => setPlaying(null)} width={860}>{playing ? <Player video={playing} /> : null}</Modal>
    {undo.bar}
  </Page>;
}
function Poster({ assetId }: { assetId: string }) {
  const url = useAssetUrl(assetId);
  return url ? <video src={url} muted playsInline preload="metadata" tabIndex={-1} /> : null;
}
function Player({ video }: { video: ExportedVideo }) {
  const url = useAssetUrl(video.assetId); const [failed, setFailed] = useState(false);
  if (failed) return <Notice tone="danger">This browser could not play the file. Download it and open it in a video player.</Notice>;
  return url ? <video className="pg-player" src={url} controls autoPlay playsInline aria-label={video.title} onError={() => setFailed(true)} /> : <Loading label="Opening the video" />;
}
