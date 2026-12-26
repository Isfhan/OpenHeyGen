/** Prints the voices installed on this Mac as JSON. */
import { execFileSync } from 'node:child_process';

const voices = new Map();
for (const line of execFileSync('/usr/bin/say', ['-v', '?'], { encoding: 'utf8' }).split('\n')) {
  const m = /^(.+?)\s+([a-z]{2,3}_[A-Za-z0-9_]+)\s+#/.exec(line);
  if (m) voices.set(m[1], { id: m[1], name: m[1], language: m[2].replaceAll('_', '-') });
}
console.log(JSON.stringify([...voices.values()]));
