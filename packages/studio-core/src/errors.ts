import { ProviderError } from '@openheygen/contracts';
import type { SceneProblem } from './api.ts';

/** Thrown whenever the user cancels. Matches both the DOM convention (name) and adapter errors (code). */
export class CancelledError extends ProviderError {
  constructor() { super('studio', 'cancelled', 'Cancelled.'); this.name = 'AbortError'; }
}
export const isCancelled = (error: unknown): boolean =>
  (error instanceof ProviderError && error.code === 'cancelled') || (error instanceof Error && error.name === 'AbortError');

/** The scene was refused before any provider was called. */
export class SceneProblemError extends Error {
  readonly problems: SceneProblem[];
  constructor(problems: SceneProblem[]) { super(problems.map((p) => p.message).join(' ')); this.name = 'SceneProblemError'; this.problems = problems; }
}

export function throwIfCancelled(signal: AbortSignal): void { if (signal.aborted) throw new CancelledError(); }

/** Stops waiting as soon as the user cancels, even when the work itself ignores the signal. */
export function cancellable<T>(signal: AbortSignal, work: Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(new CancelledError());
    if (signal.aborted) onAbort(); else signal.addEventListener('abort', onAbort, { once: true });
    work.then(resolve, (e: unknown) => reject(signal.aborted || isCancelled(e) ? new CancelledError() : e))
      .finally(() => signal.removeEventListener('abort', onAbort));
  });
}
