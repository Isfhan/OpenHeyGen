/** Public landing page at #/ matching the bright aurora + electric cyan studio front door. */
import type { Aspect } from '@openheygen/contracts';
import { BRAND, BrandMark, Notice } from '@openheygen/ui-theme';
import {
  ArrowLeft, ArrowRight, AudioLines, Captions, Check, Clapperboard, Cpu, EyeOff, FileCheck2,
  ImagePlus, Languages, Palette, Plus, ShieldCheck, Sparkles, Terminal, UserRound,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { go } from '../router.ts';
import { useApp, useCollection } from '../services.tsx';
import { ImportScript } from '../shell/import-script.tsx';
import { draftProject, openNew } from './common/projects.ts';
import { SceneThumb } from './common/scene-thumb.tsx';
import { parseScript, titleFrom } from './common/script-text.ts';
import { progressText, useTask } from './common/use-task.ts';
import { templates } from './templates-data.ts';
import { projectFromTemplate } from './templates/build.ts';
import './landing.css';

const LENGTHS = [[15, '15s'], [30, '30s'], [60, '1m'], [120, '2m']] as const;

const WORKFLOWS = [
  {
    num: '01', label: 'AI Studio', title: 'Direct every scene on a live canvas',
    desc: 'Write scripts scene by scene, drag and snap overlays, add lower-third speaker cards, duck background music, and preview in real time.',
    bullets: ['8 studio tool panels (Avatar, AI, Media, Elements, Music, Captions, Templates, Layers)', 'Shared canvas renderer keeps preview, thumbnails, and export identical', 'Per-scene take caching so editing one word never rebills untouched scenes', 'Full undo/redo history that never discards paid takes'],
    href: '#/home', cta: 'Open AI Studio',
  },
  {
    num: '02', label: 'Video Agent', title: 'Turn a rough brief into a multi-scene storyboard',
    desc: 'Pick a style preset, target runtime, aspect ratio, and presenter. Review and tweak every scene before opening AI Studio.',
    bullets: ['Explainer, product launch, training, and social short presets', 'Works with your connected script AI source or local sentence splitter', 'Edit, reorder, or expand scenes before generating any media', 'Launches straight into AI Studio with one click'],
    href: '#/agent', cta: 'Try Video Agent',
  },
  {
    num: '03', label: 'Photo Avatars', title: 'Animate any consented portrait photo',
    desc: 'Add one clear photo of yourself, a consenting teammate, or a synthetic character and turn it into a reusable presenter.',
    bullets: ['EXIF GPS and camera metadata stripped automatically in-browser', 'Explicit permission attestation required before any face animation', 'Full-frame, close-up, and circular cut-out framing controls', 'Works with still-photo offline mode, hosted APIs, or local runner plugins'],
    href: '#/avatars', cta: 'Create an avatar',
  },
  {
    num: '04', label: 'Voices & Audio', title: 'Generate speech or record your own voice',
    desc: 'Browse your voice provider catalog with cached sample previews, or upload and record voice tracks directly inside the studio.',
    bullets: ['Built-in browser WAV microphone recorder with teleprompter script view', 'Speaker permission confirmation required for uploaded and recorded audio', 'Automatic silent-point audio splitting for long clips', 'Background music loops with automatic speech ducking'],
    href: '#/voices', cta: 'Browse voices',
  },
  {
    num: '05', label: 'Video Translate', title: 'Translate projects with side-by-side proofreading',
    desc: 'Duplicate any project into another language, proofread every scene side by side, and re-voice cleanly without losing your layout.',
    bullets: ['Side-by-side original and translated script editor', 'Preserves avatars, elements, brand kits, and caption styling', 'Clears stale takes automatically so nothing exports out of sync', 'Export synchronized SRT subtitles in any language'],
    href: '#/translate', cta: 'Open Translate',
  },
] as const;

const CREATOR_TOOLS = [
  { icon: Sparkles, title: 'Text to Video', desc: 'Draft scenes from an idea or paste a full script and open directly in the studio.', href: '#/agent' },
  { icon: ImagePlus, title: 'Photo to Video', desc: 'Turn a single portrait into a speaking presenter with framing and motion controls.', href: '#/avatars?new=video' },
  { icon: AudioLines, title: 'Audio to Video', desc: 'Upload MP3/WAV tracks or record your microphone right in the browser.', href: '#/home' },
  { icon: Captions, title: 'Word-Synced Captions', desc: '7 live caption styles with highlighted words and one-click SRT export.', href: '#/templates' },
  { icon: Palette, title: 'Brand Kits', desc: 'Save your brand palette and logo once and apply them across every scene.', href: '#/brand' },
  { icon: Languages, title: 'Video Translation', desc: 'Translate project scripts cleanly with human proofreading before rendering.', href: '#/translate' },
] as const;

export default function Landing() {
  const app = useApp();
  const { store, providers, toast } = app;
  const avatars = useCollection('avatars') ?? [];
  const [prompt, setPrompt] = useState('');
  const [avatarId, setAvatarId] = useState('');
  const [aspect, setAspect] = useState<Aspect>('16:9');
  const [seconds, setSeconds] = useState(30);
  const [importing, setImporting] = useState(false);
  const [slide, setSlide] = useState(0);
  const [way, setWay] = useState(0);
  const task = useTask();

  useEffect(() => { document.title = `${BRAND.name}: Open-Source AI Video Studio`; }, []);

  const slides = useMemo(() => templates.slice(0, 6).map((t) => ({ template: t, preview: projectFromTemplate(t) })), []);
  const prevIdx = (slide - 1 + slides.length) % slides.length;
  const nextIdx = (slide + 1) % slides.length;
  const activeSlide = slides[slide]!;
  const activeWay = WORKFLOWS[way]!;

  const submitPrompt = async () => {
    const clean = prompt.trim();
    if (!clean) { go('home'); return; }
    await task.run(async (ctx) => {
      const writer = app.bound('script');
      if (writer?.adapter.script) {
        const res = await writer.adapter.script.write({ instruction: clean, targetSeconds: seconds }, { credentials: writer.credentials, ...ctx });
        const scripts = res.scenes.map((s) => s.trim()).filter(Boolean);
        if (!ctx.signal.aborted) await openNew(store, draftProject({ title: titleFrom(clean), aspect, avatarId: avatarId || null, scripts: scripts.length ? scripts : parseScript(clean) }));
        return;
      }
      await openNew(store, draftProject({ title: titleFrom(clean), aspect, avatarId: avatarId || null, scripts: parseScript(clean) }));
    });
  };

  const openSlide = (index: number) => {
    const picked = slides[index];
    if (!picked) return;
    openNew(store, projectFromTemplate(picked.template, avatarId || null)).catch((e: unknown) => toast(String(e)));
  };

  const scrollToSection = (id: string) => { document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' }); };

  return <div className="hg-page">
    <div className="hg-hero-bg">
      <div className="hg-nav-wrap">
        <header className="hg-nav">
          <a className="hg-logo" href="#/"><BrandMark size={26} /><span>{BRAND.name}</span></a>
          <i className="hg-nav-div" aria-hidden="true" />
          <nav className="hg-nav-links" aria-label="Primary">
            <a href="#hg-engine" onClick={(e) => { e.preventDefault(); scrollToSection('hg-engine'); }}>Platform</a>
            <a href="#/home">AI Studio</a>
            <a href="#/agent">Video Agent</a>
            <a href="#/avatars">Avatars</a>
            <a href="#/voices">Voices</a>
            <a href="#/templates">Templates</a>
            <a href="#/settings">AI Sources</a>
          </nav>
          <div className="hg-nav-actions">
            {BRAND.repoUrl ? <a className="hg-btn-soft" href={BRAND.repoUrl} target="_blank" rel="noreferrer">GitHub</a> : null}
            <a className="hg-btn-cyan" href="#/home">Open Studio <ArrowRight size={15} /></a>
          </div>
        </header>
      </div>

      <div className="hg-banner">
        Introducing {BRAND.name} Studio.
        <a href="#/settings">Bring your own API keys or run local plugins on your own machine with zero markup.</a>
      </div>

      <section className="hg-hero">
        <h1>If you can script it, you can make it</h1>
        <p className="hg-hero-sub">Create presenter videos using any voice or talking-photo provider, live scene editing, captions, and local runner plugins. Open source and ready in your browser.</p>

        <form className="hg-composer" onSubmit={(e) => { e.preventDefault(); if (!task.busy) void submitPrompt(); }}>
          <label className="sr-only" htmlFor="hg-hero-prompt">Describe your video or paste a script</label>
          <textarea id="hg-hero-prompt" rows={3} maxLength={20_000} value={prompt} onChange={(e) => setPrompt(e.target.value)}
            placeholder="Product update: introduce our open-source presenter video studio in 30 seconds..."
            onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }} />

          <div className="hg-composer-bar">
            <button type="button" className="hg-pill-btn hg-pill-circle" aria-label="Import script file" title="Import script (.txt, .md, .srt, .vtt)" onClick={() => setImporting(true)}>
              <Plus size={16} />
            </button>
            <label className="hg-pill-select">
              <UserRound size={14} aria-hidden="true" />
              <span className="sr-only">Avatar</span>
              <select value={avatarId} onChange={(e) => setAvatarId(e.target.value)}>
                <option value="">Avatar</option>
                {avatars.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </label>
            <label className="hg-pill-select">
              <Clapperboard size={14} aria-hidden="true" />
              <span className="sr-only">Aspect ratio</span>
              <select value={aspect} onChange={(e) => setAspect(e.target.value as Aspect)}>
                <option value="16:9">16:9</option>
                <option value="9:16">9:16</option>
                <option value="1:1">1:1</option>
              </select>
            </label>
            <label className="hg-pill-select">
              <Sparkles size={14} aria-hidden="true" />
              <span className="sr-only">Duration</span>
              <select value={seconds} onChange={(e) => setSeconds(Number(e.target.value))}>
                {LENGTHS.map(([val, lbl]) => <option key={val} value={val}>{lbl}</option>)}
              </select>
            </label>

            <div className="hg-composer-right">
              <a className="hg-connect-pill" href="#/settings">
                <span className="hg-dots" aria-hidden="true">
                  <i style={{ background: '#00c3ff' }} />
                  <i style={{ background: '#6d4aff' }} />
                  <i style={{ background: '#10b981' }} />
                </span>
                Connect AI sources
              </a>
              <button type="submit" className="hg-btn-cyan" disabled={task.busy}>
                {task.busy ? 'Opening...' : <>Generate <ArrowRight size={15} /></>}
              </button>
            </div>
          </div>
          {task.busy ? <p className="small muted" role="status">{progressText(task.progress, 'Preparing your project...')}</p> : null}
          {task.error ? <Notice tone="danger">{task.error}</Notice> : null}
        </form>
      </section>

      <div className="hg-carousel-wrap" aria-label="Interactive template showcase">
        <div className="hg-carousel-track">
          <button type="button" className="hg-slide side" aria-label={`Preview ${slides[prevIdx]!.template.name}`} onClick={() => setSlide(prevIdx)}>
            <div className="hg-slide-canvas"><SceneThumb project={slides[prevIdx]!.preview} placeholder /></div>
            <span className="hg-slide-aspect">{slides[prevIdx]!.template.aspect}</span>
          </button>

          <button type="button" className="hg-slide main" onClick={() => openSlide(slide)}>
            <div className="hg-slide-canvas"><SceneThumb project={activeSlide.preview} placeholder /></div>
            <span className="hg-slide-aspect">{activeSlide.template.aspect}</span>
            <div className="hg-slide-foot">
              <span className="hg-slide-meta"><i aria-hidden="true" />{activeSlide.template.name} · {activeSlide.template.summary}</span>
              <span className="hg-slide-cta">Use in Studio <ArrowRight size={13} /></span>
            </div>
          </button>

          <button type="button" className="hg-slide side" aria-label={`Preview ${slides[nextIdx]!.template.name}`} onClick={() => setSlide(nextIdx)}>
            <div className="hg-slide-canvas"><SceneThumb project={slides[nextIdx]!.preview} placeholder /></div>
            <span className="hg-slide-aspect">{slides[nextIdx]!.template.aspect}</span>
          </button>
        </div>

        <div className="hg-carousel-nav">
          <button type="button" className="hg-arrow-btn" aria-label="Previous template" onClick={() => setSlide(prevIdx)}><ArrowLeft size={16} /></button>
          <div className="hg-pager" role="tablist" aria-label="Showcase slides">
            {slides.map((s, i) => (
              <button key={s.template.id} type="button" aria-label={s.template.name} aria-current={i === slide ? 'true' : undefined} onClick={() => setSlide(i)} />
            ))}
          </div>
          <button type="button" className="hg-arrow-btn" aria-label="Next template" onClick={() => setSlide(nextIdx)}><ArrowRight size={16} /></button>
        </div>
      </div>
    </div>

    <section className="hg-proof" aria-label="Platform highlights">
      <div className="hg-proof-stats">
        <span className="hg-proof-stat"><Check size={16} />Apache-2.0 Open Source</span>
        <i className="hg-proof-sep" aria-hidden="true" />
        <span className="hg-proof-stat"><Cpu size={16} />Browser + Local Node Runner</span>
        <i className="hg-proof-sep" aria-hidden="true" />
        <span className="hg-proof-stat"><ShieldCheck size={16} />Zero Markup · Bring Your Own Keys</span>
      </div>
      <div className="hg-adapters" aria-label="Supported adapters">
        {providers.map((p) => <span key={p.manifest.id}>{p.manifest.name}</span>)}
      </div>
    </section>

    <section id="hg-engine" className="hg-dark-outer">
      <div className="hg-dark">
        <h2>Give your workflow a studio custom-built for open video</h2>
        <p className="hg-dark-sub">Swap any voice, talking-photo, script, or image provider per stage without touching product code. Run straight on GitHub Pages or through the private local runner.</p>
        <a className="hg-btn-white" href="#/home">Launch {BRAND.name} Studio <ArrowRight size={16} /></a>
        <p className="hg-dark-note">Bring your own API keys or local model plugins. Zero markup, zero silent fallbacks.</p>

        <div className="hg-circuit">
          <div className="hg-hub">
            {BRAND.name} Engine
            <span>Modular Contracts · L0 to L4</span>
          </div>
          <div className="hg-wires" aria-hidden="true" />

          <div className="hg-bento-3">
            <div className="hg-dark-box">
              <h3><i>01</i> Bring any model</h3>
              <p>Pick a different provider for voice, talking photo, script, translation, and backgrounds.</p>
              <ul className="hg-mini-list">
                {providers.slice(0, 5).map((p, i) => (
                  <li key={p.manifest.id} className={i === 1 ? 'hi' : undefined}>
                    <span>{p.manifest.name}</span>
                    <small>{p.manifest.location}</small>
                  </li>
                ))}
              </ul>
            </div>

            <div className="hg-dark-box">
              <h3><i>02</i> Your local workspace</h3>
              <p>Projects, avatars, brand kits, and cached takes stay in your browser IndexedDB with portable JSON backups.</p>
              <ul className="hg-mini-list">
                <li><span>projects / scenes</span><small>Autosaved + undo</small></li>
                <li><span>avatars / consent</span><small>Attested locally</small></li>
                <li><span>brand-kits</span><small>Colours &amp; logos</small></li>
                <li><span>voice &amp; face cache</span><small>SHA-256 keyed</small></li>
              </ul>
            </div>

            <div className="hg-dark-box">
              <h3><i>03</i> Local runner plugins</h3>
              <p>Drop a folder with <code>plugin.json</code> into <code>apps/runner/plugins.local</code> for private CLI or HTTP models.</p>
              <div className="hg-code-box">
                <div><b>$</b> npm run local</div>
                <div>Loopback: http://127.0.0.1:7717</div>
                <div>Auth: Bearer 0600 token</div>
                <div>GPU queue: serial per job</div>
                <div>Stages: voice, talking-photo</div>
              </div>
              <a className="hg-btn-soft" style={{ marginTop: 4 }} href="#/settings">Configure AI sources <ArrowRight size={14} /></a>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section className="hg-aurora-sec">
      <div className="hg-sec-in">
        <span className="hg-tag-cyan"><Sparkles size={13} />Every way to create</span>
        <h2>Every way to make a video, in one open studio</h2>
        <p className="hg-sec-sub">Start from a prompt, a template, a portrait photo, or a voice recording. Everything opens in the same browser studio with live frame preview and MP4/WebM export.</p>
        <div className="hg-sec-actions">
          <a className="hg-btn-cyan hg-lg" href="#/avatars?new=video">Create your free avatar <ArrowRight size={16} /></a>
          <a className="hg-text-link" href="#/home">Explore AI Studio <ArrowRight size={16} /></a>
        </div>

        <div className="hg-ways">
          <div className="hg-ways-tabs" role="tablist" aria-label="Creation workflows">
            {WORKFLOWS.map((w, i) => (
              <button key={w.num} type="button" className="hg-way-tab" aria-pressed={way === i} onClick={() => setWay(i)}>
                <i>{w.num}</i><span>{w.label}</span>
              </button>
            ))}
          </div>

          <div className="hg-way-view">
            <div className="ed-stack">
              <h3>{activeWay.title}</h3>
              <p className="muted" style={{ fontSize: 15.5 }}>{activeWay.desc}</p>
            </div>
            <ul className="hg-way-bullets">
              {activeWay.bullets.map((b) => <li key={b}><Check size={16} /><span>{b}</span></li>)}
            </ul>
            <div>
              <a className="hg-btn-cyan" href={activeWay.href}>{activeWay.cta} <ArrowRight size={15} /></a>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section className="hg-plain-sec">
      <div className="hg-sec-in">
        <h2>Powerful AI tools for any creator</h2>
        <p className="hg-sec-sub">Every workflow in the sidebar is real, wired to your browser store, and ready without creating an account.</p>
        <div className="hg-tools-grid">
          {CREATOR_TOOLS.map(({ icon: Icon, title, desc, href }) => (
            <a key={title} className="hg-tool-card" href={href}>
              <span className="hg-tool-ico" aria-hidden="true"><Icon size={20} /></span>
              <h3>{title}</h3>
              <p>{desc}</p>
            </a>
          ))}
        </div>
      </div>
    </section>

    <section className="hg-aurora-sec">
      <div className="hg-sec-in">
        <span className="hg-tag-cyan"><ShieldCheck size={13} />Safety by design</span>
        <h2>Your likeness, protected</h2>
        <p className="hg-sec-sub">Built-in consent checks, visible AI disclosure, metadata hygiene, and billing safeguards ship on by default.</p>
        <div className="hg-trust-grid">
          <div className="hg-trust-card">
            <span className="hg-tool-ico"><FileCheck2 size={20} /></span>
            <h3>Photo &amp; voice consent</h3>
            <p>Both avatar photos and uploaded or recorded voice clips require explicit permission attestation, and consent never travels in exported backup files.</p>
          </div>
          <div className="hg-trust-card">
            <span className="hg-tool-ico"><ShieldCheck size={20} /></span>
            <h3>AI-generated label</h3>
            <p>Every project draws a clear &ldquo;AI-generated&rdquo; badge onto previewed and exported frames by default to support transparent synthetic media disclosure.</p>
          </div>
          <div className="hg-trust-card">
            <span className="hg-tool-ico"><EyeOff size={20} /></span>
            <h3>EXIF stripped locally</h3>
            <p>Uploaded pictures are redrawn on a local canvas before saving, stripping camera identifiers and GPS coordinates before anything leaves your browser.</p>
          </div>
          <div className="hg-trust-card">
            <span className="hg-tool-ico"><Terminal size={20} /></span>
            <h3>Reload billing guard</h3>
            <p>In-flight paid requests are tracked across reloads and per-scene locks so the app asks before re-sending anything you may already have been billed for.</p>
          </div>
        </div>
      </div>
    </section>

    <section className="hg-closing">
      <h2>Create a video, right in your browser</h2>
      <div className="hg-sec-actions">
        <a className="hg-btn-cyan hg-lg" href="#/home">Open {BRAND.name} Studio <ArrowRight size={17} /></a>
        {BRAND.repoUrl ? <a className="hg-btn-soft" style={{ height: 48, borderRadius: 999, padding: '0 24px' }} href={BRAND.repoUrl} target="_blank" rel="noreferrer">View on GitHub</a> : null}
      </div>
    </section>

    <footer className="hg-footer">
      <div className="hg-footer-in">
        <div className="hg-footer-cols">
          <div>
            <h3>Studio</h3>
            <ul>
              <li><a href="#/home">Workspace Home</a></li>
              <li><a href="#/projects">Projects</a></li>
              <li><a href="#/agent">Video Agent</a></li>
              <li><a href="#/apps">Apps Hub</a></li>
            </ul>
          </div>
          <div>
            <h3>Assets</h3>
            <ul>
              <li><a href="#/avatars">Photo Avatars</a></li>
              <li><a href="#/voices">Voices</a></li>
              <li><a href="#/templates">Templates</a></li>
              <li><a href="#/brand">Brand Kits</a></li>
            </ul>
          </div>
          <div>
            <h3>Tools</h3>
            <ul>
              <li><a href="#/translate">Video Translate</a></li>
              <li><a href="#/videos">Exported Videos</a></li>
              <li><a href="#/settings">AI Sources</a></li>
              <li><a href="#/avatars?new=video">Photo to Video</a></li>
            </ul>
          </div>
          <div>
            <h3>Developers</h3>
            <ul>
              <li><a href={BRAND.repoUrl || '#/settings'} target={BRAND.repoUrl ? '_blank' : undefined} rel="noreferrer">GitHub Repository</a></li>
              <li><a href={BRAND.repoUrl ? `${BRAND.repoUrl}/blob/main/ARCHITECTURE.md` : '#/settings'} target={BRAND.repoUrl ? '_blank' : undefined} rel="noreferrer">Architecture Spec</a></li>
              <li><a href={BRAND.repoUrl ? `${BRAND.repoUrl}/blob/main/apps/runner/README.md` : '#/settings'} target={BRAND.repoUrl ? '_blank' : undefined} rel="noreferrer">Local Runner Guide</a></li>
              <li><a href={BRAND.repoUrl ? `${BRAND.repoUrl}/blob/main/docs/architecture/safety-and-licences.md` : '#/settings'} target={BRAND.repoUrl ? '_blank' : undefined} rel="noreferrer">Model Licences</a></li>
            </ul>
          </div>
          <div>
            <h3>Open Source</h3>
            <ul>
              <li><a href={BRAND.repoUrl ? `${BRAND.repoUrl}/blob/main/LICENSE` : '#/settings'} target={BRAND.repoUrl ? '_blank' : undefined} rel="noreferrer">Apache-2.0 License</a></li>
              <li><a href="#/settings">Session Key Storage</a></li>
              <li><a href="#/avatars">Consent Policy</a></li>
            </ul>
          </div>
        </div>
        <div className="hg-footer-bot">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 9, color: '#ffffff', fontWeight: 700 }}><BrandMark size={22} /> {BRAND.name}</span>
          <span>Independent open-source project (Apache-2.0). Not affiliated with any commercial vendor.</span>
        </div>
      </div>
    </footer>

    <ImportScript open={importing} onClose={() => setImporting(false)} />
  </div>;
}
