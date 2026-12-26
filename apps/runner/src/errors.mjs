/** An error with a message that is safe and useful to show to the person using the page. */
export class RunnerError extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code; }
}
