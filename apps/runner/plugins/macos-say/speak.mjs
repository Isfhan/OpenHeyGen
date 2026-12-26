/** Speaks a text file to a WAV with the voice engine built into macOS. */
import { spawnSync } from 'node:child_process';

const [voice, speed, textFile, output] = process.argv.slice(2);
const NORMAL_WORDS_PER_MINUTE = 175;
const { status } = spawnSync('/usr/bin/say', [
  '-v', voice, '-r', String(Math.round(NORMAL_WORDS_PER_MINUTE * Number(speed))),
  '-f', textFile, '-o', output, '--file-format=WAVE', '--data-format=LEI16@22050',
], { stdio: 'ignore' });
process.exit(status ?? 1);
