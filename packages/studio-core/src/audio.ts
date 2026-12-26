/** Reading, cutting and padding audio. Everything works on mono samples and is written back as 16-bit WAV. */
export interface DecodedAudio { samples: Float32Array; sampleRate: number; durationSec: number }
export type DecodeAudio = (blob: Blob) => Promise<DecodedAudio>;

/** An offline context needs no click from the user and plays nothing. */
export const decodeAudio: DecodeAudio = async (blob) => {
  const buffer = await new OfflineAudioContext(1, 1, 44_100).decodeAudioData(await blob.arrayBuffer());
  const samples = new Float32Array(buffer.length);
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const data = buffer.getChannelData(c);
    for (let i = 0; i < samples.length; i++) samples[i]! += data[i]! / buffer.numberOfChannels;
  }
  return { samples, sampleRate: buffer.sampleRate, durationSec: buffer.duration };
};

const fromSamples = (samples: Float32Array, sampleRate: number): DecodedAudio => ({ samples, sampleRate, durationSec: samples.length / sampleRate });

export function encodeWav({ samples, sampleRate }: DecodedAudio): Blob {
  const view = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const tag = (at: number, s: string) => { for (let i = 0; i < s.length; i++) view.setUint8(at + i, s.charCodeAt(i)); };
  tag(0, 'RIFF'); view.setUint32(4, 36 + samples.length * 2, true); tag(8, 'WAVEfmt '); view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); view.setUint16(22, 1, true); view.setUint32(24, sampleRate, true); view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true); view.setUint16(34, 16, true); tag(36, 'data'); view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, samples[i]!)) * 32767, true);
  return new Blob([view.buffer], { type: 'audio/wav' });
}

export function padAudio(audio: DecodedAudio, minSeconds: number): DecodedAudio {
  const samples = new Float32Array(Math.max(audio.samples.length, Math.ceil(minSeconds * audio.sampleRate)));
  samples.set(audio.samples);
  return fromSamples(samples, audio.sampleRate);
}

/** Cuts long audio at the quietest moment near each limit, leaving a last part of at least minSeconds when possible. */
export function splitAudio(audio: DecodedAudio, maxSeconds: number, minSeconds = 0): DecodedAudio[] {
  const { samples, sampleRate } = audio;
  const max = Math.max(1, Math.floor(maxSeconds * sampleRate));
  const min = Math.min(Math.ceil(minSeconds * sampleRate), Math.floor(max / 2));
  const parts: DecodedAudio[] = [];
  let start = 0;
  while (samples.length - start > max) {
    const latest = Math.max(1, Math.min(max, samples.length - start - min));
    const earliest = Math.max(min, Math.floor(latest * 0.6));
    const cut = quietest(samples, start + earliest, start + latest, Math.max(1, Math.round(sampleRate * 0.06)));
    parts.push(fromSamples(samples.slice(start, cut), sampleRate));
    start = cut;
  }
  parts.push(fromSamples(samples.slice(start), sampleRate));
  return parts;
}

function quietest(samples: Float32Array, from: number, to: number, window: number): number {
  let best = to; let bestLevel = Infinity;
  for (let at = from; at + window <= to; at += Math.max(1, window >> 1)) {
    let level = 0;
    for (let i = at; i < at + window; i++) level += samples[i]! * samples[i]!;
    // On a tie the later spot wins, so fewer parts are needed.
    if (level <= bestLevel) { bestLevel = level; best = at + (window >> 1); }
  }
  return best;
}
