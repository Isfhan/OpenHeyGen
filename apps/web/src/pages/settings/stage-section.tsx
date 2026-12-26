import type { ProviderAdapter, Stage } from '@openheygen/contracts';
import { Chip, Notice } from '@openheygen/ui-theme';
import { useApp } from '../../services.tsx';
import { STAGE_NAMES } from '../common/sources.tsx';
import { Connection } from './connection.tsx';
import { costNote } from './cost.ts';

const ABOUT: Record<Stage, string> = {
  voice: 'Reads your script aloud.', 'talking-photo': 'Moves the face in the photo to match the voice.', script: 'Writes scenes from a short description.',
  translate: 'Translates your scripts.', image: 'Creates pictures of people who do not exist.',
};
export function StageSection({ stage, keysShownIn }: { stage: Stage; keysShownIn: Stage }) {
  const { providers, settings, updateSettings, isReady } = useApp();
  const options = providers.filter((p) => p.manifest.stages.includes(stage));
  const chosen = options.find((p) => p.manifest.id === settings.sources[stage]);
  const choose = (id: string | undefined) => updateSettings({ sources: { ...settings.sources, [stage]: id } });
  const groups: Array<[string, ProviderAdapter[]]> = [['On this computer', options.filter((p) => p.manifest.location !== 'remote')], ['Your own API key', options.filter((p) => p.manifest.location === 'remote')]];
  const card = (id: string | undefined, name: string, text: string, tag?: string) => <label key={id ?? 'none'} className="pg-source"><input type="radio" name={`source-${stage}`} checked={chosen?.manifest.id === id} onChange={() => choose(id)} />
    <span><b>{name}{tag ? <Chip tone="warn">{tag}</Chip> : null}</b><small>{text}</small></span></label>;
  return <section className="card pg-panel" id={`stage-${stage}`} aria-labelledby={`stage-${stage}-title`}>
    <div className="pg-row pg-between"><h2 id={`stage-${stage}-title`}>{STAGE_NAMES[stage]}</h2>{!chosen ? <Chip>Not set up</Chip> : isReady(chosen) ? <Chip tone="ok">{chosen.manifest.name}</Chip> : <Chip tone="warn">Key missing</Chip>}</div>
    <p className="muted">{ABOUT[stage]}</p>
    {groups.map(([title, list]) => list.length ? <fieldset key={title} className="pg-set"><legend>{title}</legend><div className="pg-sources">{list.map((p) => card(p.manifest.id, p.manifest.name, p.manifest.tagline, p.manifest.worksInBrowser ? undefined : 'Needs the local runner'))}</div></fieldset> : null)}
    {/* The still photo choice already covers "no animation". */}
    {stage !== 'talking-photo' ? <div className="pg-sources">{card(undefined, 'None', options.length ? 'Leave this off.' : 'No source for this job is available yet.')}</div> : null}
    {chosen ? <div className="pg-stack">
      {!chosen.manifest.worksInBrowser ? <Notice tone="warn">{chosen.manifest.name} does not accept requests from web pages, so this page cannot use it directly. Run the app with the local runner on your own computer to use it.</Notice> : null}
      <dl className="pg-facts"><dt>What is sent</dt><dd>{chosen.manifest.dataSent}</dd><dt>Estimated cost</dt><dd>{costNote(chosen, stage, settings.resolution)}</dd></dl>
      {keysShownIn === stage ? <Connection key={chosen.manifest.id} provider={chosen} /> : <p className="small">Uses the same connection as <a href={`#/settings?stage=${keysShownIn}`}>{STAGE_NAMES[keysShownIn]}</a>.</p>}
    </div> : null}
  </section>;
}
