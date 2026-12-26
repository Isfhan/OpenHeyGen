import type { Consent } from '@openheygen/contracts';
import { Field } from '@openheygen/ui-theme';
import { useId } from 'react';

type Basis = Consent['basis'];
export interface ConsentDraft { basis: Basis | null; ticked: boolean; note: string }
export const NO_CONSENT: ConsentDraft = { basis: null, ticked: false, note: '' };
export function consentFrom(d: ConsentDraft): Consent | null {
  if (!d.basis || !d.ticked) return null;
  return { basis: d.basis, attestedAt: Date.now(), ...(d.note.trim() ? { note: d.note.trim() } : {}) };
}
export const BASIS: Record<Basis, { label: string; attest: string }> = {
  self: { label: 'This is me', attest: 'I confirm this photo shows me, and I agree to it being animated to speak.' },
  permission: { label: 'I have this person\'s permission', attest: 'I confirm this person knows their photo will be animated to speak, and has agreed to it.' },
  synthetic: { label: 'AI-generated, not a real person', attest: 'I confirm this picture was made by AI and does not show or imitate a real person.' },
};
/** Changing the answer clears the tick, so nobody confirms a statement they have not read. */
export function ConsentFields({ value, onChange, only }: { value: ConsentDraft; onChange: (d: ConsentDraft) => void; only?: Basis }) {
  const group = useId();
  const choices = only ? [only] : (Object.keys(BASIS) as Basis[]);
  return <fieldset className="pg-set"><legend>Who is in the photo?</legend>
    <div className="pg-choices">{choices.map((b) => <label key={b} className="pg-choice"><input type="radio" name={group} checked={value.basis === b} onChange={() => onChange({ ...value, basis: b, ticked: false })} />{BASIS[b].label}</label>)}</div>
    {value.basis === 'permission' ? <Field label="Who gave permission, and when? (optional)"><input className="input" maxLength={300} value={value.note} onChange={(e) => onChange({ ...value, note: e.target.value })} /></Field> : null}
    {value.basis ? <label className="pg-choice pg-attest"><input type="checkbox" checked={value.ticked} onChange={(e) => onChange({ ...value, ticked: e.target.checked })} />{BASIS[value.basis].attest}</label> : null}
  </fieldset>;
}
