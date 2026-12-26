/** Use a recording instead of a generated voice: upload a file or record here, with speaker permission confirmed. */
import type { Consent, Scene } from '@openheygen/contracts';
import { decodeAudio, encodeWav, hasValidConsent } from '@openheygen/studio-core';
import { Button, Field, IconButton, Modal, Notice } from '@openheygen/ui-theme';
import { AudioLines, Mic, Pause, Play, Square, Trash2, TriangleAlert, Upload } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { consentFrom, NO_CONSENT, type ConsentDraft } from '../pages/avatars/consent.tsx';
import { messageOf } from '../pages/common/use-task.ts';
import { useApp, useCollection } from '../services.tsx';
import { useEditor } from './context.tsx';
import { clock } from './geometry.ts';
import { MenuItem, Popover } from './menu.tsx';
import { playSound, stopSound, usePlaying } from './sound.ts';

const MAX_MB = 100;
export async function checkAudio(file: File): Promise<void> {
  if (file.size > MAX_MB * 1024 * 1024) throw new Error(`${file.name} is over ${MAX_MB} MB. Choose a shorter or smaller file.`);
  const ok = await decodeAudio(file).then((a) => a.durationSec > 0, () => false);
  if (!ok) throw new Error(`${file.name} could not be read as audio. Use an MP3, WAV or M4A file.`);
}

type Basis = Consent['basis'];
export const AUDIO_BASIS: Record<Basis, { label: string; attest: string }> = {
  self: { label: 'This is my voice', attest: 'I confirm this recording is my own voice, and I agree to it being used in this video.' },
  permission: { label: 'I have the speaker\'s permission', attest: 'I confirm the speaker knows their voice recording will be used in this video, and has agreed to it.' },
  synthetic: { label: 'AI-generated, not a real person', attest: 'I confirm this audio was made by AI and does not imitate a real person without permission.' },
};

export function AudioConsentFields({ value, onChange }: { value: ConsentDraft; onChange: (d: ConsentDraft) => void }) {
  const group = useId();
  return <fieldset className="pg-set"><legend>Whose voice is in this recording?</legend>
    <div className="pg-choices">{(Object.keys(AUDIO_BASIS) as Basis[]).map((b) =>
      <label key={b} className="pg-choice"><input type="radio" name={group} checked={value.basis === b} onChange={() => onChange({ ...value, basis: b, ticked: false })} />{AUDIO_BASIS[b].label}</label>)}</div>
    {value.basis === 'permission' ? <Field label="Who gave permission, and when? (optional)"><input className="input" maxLength={300} value={value.note} onChange={(e) => onChange({ ...value, note: e.target.value })} /></Field> : null}
    {value.basis ? <label className="pg-choice pg-attest"><input type="checkbox" checked={value.ticked} onChange={(e) => onChange({ ...value, ticked: e.target.checked })} />{AUDIO_BASIS[value.basis].attest}</label> : null}
  </fieldset>;
}

export function AudioButton({ scene }: { scene: Scene }) {
  const { store, toast } = useApp(); const { state } = useEditor();
  const [recording, setRecording] = useState(false);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [draft, setDraft] = useState<ConsentDraft>(NO_CONSENT);
  const [saving, setSaving] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const attach = async (name: string, blob: Blob, audioConsent: Consent) => {
    const asset = await store.addAsset({ kind: 'audio', name, blob });
    state.updateScene(scene.id, { audioAssetId: asset.id, audioConsent });
  };
  const closePending = () => { setPendingFile(null); setDraft(NO_CONSENT); setSaving(false); };
  const confirmUpload = async () => {
    const consent = consentFrom(draft);
    if (!pendingFile || !consent || saving) return;
    setSaving(true);
    try { await attach(pendingFile.name, pendingFile, consent); closePending(); }
    catch (e) { toast(messageOf(e)); setSaving(false); }
  };

  return <>
    <Popover menu label="Add audio to this scene" title="Use your own recording instead of a generated voice" className="ed-faint" trigger={<><Mic size={13} />Audio</>}>{(close) => <>
      <MenuItem icon={<Upload size={15} />} onClick={() => { close(); input.current?.click(); }}>Upload audio</MenuItem>
      <MenuItem icon={<Mic size={15} />} onClick={() => { close(); setRecording(true); }}>Record your voice</MenuItem>
    </>}</Popover>
    <input ref={input} type="file" accept="audio/*" hidden aria-label="Upload audio" onChange={(e) => {
      const file = e.target.files?.[0]; e.target.value = '';
      if (file) checkAudio(file).then(() => { setDraft(NO_CONSENT); setPendingFile(file); }).catch((x: unknown) => toast(messageOf(x)));
    }} />
    <Modal title="Confirm permission for recording" open={pendingFile !== null} onClose={closePending}>
      {pendingFile ? <div className="ed-stack">
        <p className="muted">Before attaching <b>{pendingFile.name}</b>, confirm that you may use the voice in this recording.</p>
        <AudioConsentFields value={draft} onChange={setDraft} />
        <div className="ed-row ed-end">
          <Button onClick={closePending}>Cancel</Button>
          <Button variant="primary" disabled={!consentFrom(draft) || saving} onClick={() => void confirmUpload()}>Attach recording</Button>
        </div>
      </div> : null}
    </Modal>
    <Modal title="Record your voice" open={recording} onClose={() => setRecording(false)}>
      <Recorder script={scene.script} onUse={async (blob, consent) => { await attach('Recording', blob, consent); setRecording(false); }} />
    </Modal>
  </>;
}

/** Shown in place of the voice when a scene uses a recording. */
export function RecordingPill({ scene }: { scene: Scene }) {
  const { state } = useEditor(); const { toast } = useApp(); const asset = useCollection('assets')?.find((a) => a.id === scene.audioAssetId);
  const key = `recording:${scene.id}`; const playing = usePlaying(key); const name = asset?.name ?? 'Recording';
  const confirmed = hasValidConsent(scene.audioConsent);
  const [confirming, setConfirming] = useState(false);
  const [draft, setDraft] = useState<ConsentDraft>(NO_CONSENT);
  const openConfirm = () => { setDraft(NO_CONSENT); setConfirming(true); };

  return <>
    <span className="ed-pill">
      <button type="button" className="ed-mini" disabled={!asset} aria-label={playing ? 'Stop the recording' : 'Play the recording'} onClick={() => (playing ? stopSound() : asset && void playSound(key, asset.blob).catch((e: unknown) => toast(messageOf(e))))}>{playing ? <Pause size={13} /> : <Play size={13} />}</button>
      {confirmed
        ? <span className="ed-pill-name" title={`${name}. The script is used only for captions.`}><AudioLines size={12} aria-hidden="true" /> {name}</span>
        : <button id={`ed-audio-fix-${scene.id}`} type="button" className="ed-pill-name" title="Confirm permission to use this recording" onClick={openConfirm}><TriangleAlert size={12} aria-hidden="true" /> {name}</button>}
      <button type="button" className="ed-mini" aria-label="Remove the recording" title="Remove the recording and use a generated voice" onClick={() => { stopSound(); state.updateScene(scene.id, { audioAssetId: null, audioConsent: null }); }}><Trash2 size={12} /></button>
    </span>
    <Modal title="Confirm permission for recording" open={confirming} onClose={() => setConfirming(false)}>
      <div className="ed-stack">
        <p className="muted">This recording needs permission confirmation before the scene can be generated or exported.</p>
        <AudioConsentFields value={draft} onChange={setDraft} />
        <div className="ed-row ed-end">
          <Button onClick={() => setConfirming(false)}>Cancel</Button>
          <Button variant="primary" disabled={!consentFrom(draft)} onClick={() => {
            const consent = consentFrom(draft);
            if (consent) { state.updateScene(scene.id, { audioConsent: consent }); setConfirming(false); }
          }}>Confirm</Button>
        </div>
      </div>
    </Modal>
  </>;
}

type Phase = { kind: 'idle' } | { kind: 'recording'; since: number } | { kind: 'done'; blob: Blob; seconds: number };
function micError(e: unknown): string {
  const name = e instanceof DOMException ? e.name : '';
  if (name === 'NotAllowedError') return 'The microphone is blocked. Allow it in your browser settings for this site, then try again.';
  if (name === 'NotFoundError') return 'No microphone was found. Connect one, then try again.';
  if (name === 'NotReadableError') return 'Another app is using the microphone. Close it, then try again.';
  return messageOf(e);
}
function Recorder({ script, onUse }: { script: string; onUse: (blob: Blob, consent: Consent) => Promise<void> }) {
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' }); const [error, setError] = useState<string | null>(null); const [busy, setBusy] = useState(false); const [now, setNow] = useState(0);
  const [attested, setAttested] = useState(false);
  const recorder = useRef<MediaRecorder | null>(null); const open = useRef(true); const playing = usePlaying('recorder');
  const release = () => { recorder.current?.stream.getTracks().forEach((t) => t.stop()); recorder.current = null; };
  useEffect(() => { open.current = true; return () => { open.current = false; release(); stopSound(); }; }, []);
  useEffect(() => { if (phase.kind !== 'recording') return; const t = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(t); }, [phase.kind]);

  const start = async () => {
    setError(null); stopSound(); setBusy(true);
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') throw new Error('This browser cannot record audio. Upload a file instead.');
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!open.current) { stream.getTracks().forEach((t) => t.stop()); return; }
      const r = recorder.current = new MediaRecorder(stream); const parts: Blob[] = [];
      r.ondataavailable = (e) => parts.push(e.data);
      r.onstop = async () => {
        release(); if (!open.current) return;
        // WAV is read by every AI source and has a known length. Browser recordings have neither.
        try { const audio = await decodeAudio(new Blob(parts, { type: r.mimeType })); setPhase({ kind: 'done', blob: encodeWav(audio), seconds: audio.durationSec }); }
        catch { setPhase({ kind: 'idle' }); setError('The recording was empty or could not be read. Check your microphone, then record again.'); }
      };
      r.start(); const since = Date.now(); setNow(since); setPhase({ kind: 'recording', since });
    } catch (e) { release(); setError(micError(e)); } finally { setBusy(false); }
  };
  return <>
    {script.trim() ? <blockquote className="ed-read">{script}</blockquote> : <p className="muted">Tip: write your script first, so you can read it here while you record.</p>}
    {error ? <Notice tone="danger">{error}</Notice> : null}
    <p className="ed-clock" role="timer">{clock(phase.kind === 'recording' ? (now - phase.since) / 1000 : phase.kind === 'done' ? phase.seconds : 0)}</p>
    {phase.kind === 'done' ? <label className="ed-check">
      <input type="checkbox" checked={attested} onChange={(e) => setAttested(e.target.checked)} />
      <span>I confirm this is my voice (or I have the speaker&apos;s permission) and agree to it being used in this video.</span>
    </label> : null}
    <div className="ed-row">
      {phase.kind === 'recording' ? <Button variant="primary" onClick={() => recorder.current?.stop()}><Square size={15} />Stop</Button>
        : <Button variant={phase.kind === 'idle' ? 'primary' : 'default'} disabled={busy} onClick={() => void start()}><Mic size={15} />{phase.kind === 'done' ? 'Record again' : 'Start recording'}</Button>}
      {phase.kind === 'done' ? <>
        <IconButton outlined label={playing ? 'Stop' : 'Play the recording'} onClick={() => (playing ? stopSound() : void playSound('recorder', phase.blob).catch((e: unknown) => setError(messageOf(e))))}>{playing ? <Pause size={16} /> : <Play size={16} />}</IconButton>
        <Button variant="primary" disabled={busy || !attested} onClick={() => {
          setBusy(true);
          onUse(phase.blob, { basis: 'self', attestedAt: Date.now() }).catch((e: unknown) => { setError(messageOf(e)); setBusy(false); });
        }}>Use recording</Button>
      </> : null}
    </div>
    <p className="small muted">The recording stays in this browser until you generate. It is then sent to the AI source that animates the photo, if you chose one.</p>
  </>;
}
