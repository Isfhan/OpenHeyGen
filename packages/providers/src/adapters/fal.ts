/**
 * Docs, read 2026-12-25: https://fal.ai/docs/api-reference/inference-api/queue/submit, https://fal.ai/models/veed/fabric-1.0/llms.txt,
 * https://fal.ai/docs/documentation/model-apis/fal-cdn. The model caps addresses at 2,083 characters, so data URIs cannot work and
 * files go through storage the way fal's own client does it (github.com/fal-ai/fal-js, libs/client/src/storage.ts).
 * The one-minute limit is from https://support.veed.io/en/articles/15230480-veed-fabric-1-0-api. No minimum is documented.
 */
import { ProviderError, type ProviderAdapter, type RunContext, type TalkingPhotoStage } from '@openheygen/contracts';
import { checked, createClient, mimeOf, poll, roundUsd, secretFrom, setting, textAt, type Client } from '../http.ts';

const ID = 'fal'; const NAME = 'fal';
const ENDPOINT = 'veed/fabric-1.0';
const QUEUE = 'https://queue.fal.run';
const USD_PER_SECOND = { '480p': 0.08, '720p': 0.15 };
/** Uploads are readable by anyone with the link, so ask fal to delete them after a day. */
const EXPIRES = JSON.stringify({ expiration_duration_seconds: 86_400 });

function connect(ctx: RunContext, base = QUEUE): Client {
  const key = secretFrom(ctx, 'apiKey', ID, NAME);
  return createClient({
    id: ID, name: NAME, ctx, base, headers: { Authorization: `Key ${key}` }, secret: key,
    detail: (b) => textAt(b, 'detail.0.msg') ?? textAt(b, 'detail') ?? textAt(b, 'error.message'),
    explain: (status, b) => {
      const said = textAt(b, 'detail') ?? '';
      if (status === 403 && /balance|spend|billing|locked/i.test(said)) return { code: 'balance', message: `Your ${NAME} balance or spending limit does not cover this. Add funds or raise the limit, then try again.` };
      if (textAt(b, 'detail.0.type') === 'content_policy_violation') return { code: 'rejected', message: `${NAME} declined the photo or voice under its content rules. Use different ones.` };
      if (status === 404) return { code: 'invalid-input', message: `${NAME} does not have this model. Check the model ID in AI sources.` };
      return undefined;
    },
  });
}

function endpointOf(ctx: RunContext): string {
  const id = setting(ctx, 'endpoint', ENDPOINT).replace(/^\/+|\/+$/g, '');
  if (!/^[\w-][\w.-]*(\/[\w-][\w.-]*)+$/.test(id)) throw new ProviderError(ID, 'invalid-input', `That model ID does not work. Use one like ${ENDPOINT}.`);
  return id;
}

async function upload(ctx: RunContext, file: Blob, fallbackType: string, name: string): Promise<string> {
  const c = connect(ctx, 'https://rest.fal.ai'); const type = mimeOf(file, fallbackType);
  const made = await c.post('/storage/upload/initiate?storage_type=fal-cdn-v3', { content_type: type, file_name: `${name}.${type.split('/')[1]?.replace(/\W.*/, '') || 'bin'}` }, { 'X-Fal-Object-Lifecycle': EXPIRES });
  await c.putFile(c.need(made, 'upload_url'), file, type);
  return c.need(made, 'file_url');
}

/** Follows the links fal returns, but only on fal's own queue, because the key goes with them. */
function pathOf(c: Client, reply: unknown, field: string): string {
  const url = c.need(reply, field);
  if (!url.startsWith(`${QUEUE}/`)) throw c.fail('unknown', `${NAME} pointed to an address this app does not trust. Nothing was sent there.`);
  return url.slice(QUEUE.length);
}

const talkingPhoto: TalkingPhotoStage = {
  minSeconds: 0, maxSeconds: 60, resolutions: ['480p', '720p'],
  async animate(req, ctx) {
    const c = connect(ctx); const endpoint = endpointOf(ctx);
    const isFabric = endpoint === ENDPOINT || endpoint.startsWith(`${ENDPOINT}/`);
    const prompt = req.motionPrompt?.trim();
    if (isFabric && req.durationSec > 60) throw c.fail('invalid-input', 'This model makes up to 60 seconds at a time. Shorten the scene.');
    if (!req.photo.size || !req.audio.size) throw c.fail('invalid-input', 'The photo or voice file is empty. Choose another one.');
    ctx.onProgress?.({ phase: 'uploading', ...(isFabric && prompt ? { note: 'This model does not take a motion description, so yours is not used.' } : {}) });
    const image_url = await upload(ctx, req.photo, 'image/jpeg', 'photo');
    const audio_url = await upload(ctx, req.audio, 'audio/mpeg', 'voice');
    const job = await c.post(`/${endpoint}`, { image_url, audio_url, ...(isFabric ? { resolution: req.resolution } : prompt ? { prompt } : {}) }, { 'X-Fal-Object-Lifecycle-Preference': EXPIRES });
    const statusPath = pathOf(c, job, 'status_url'); const resultPath = pathOf(c, job, 'response_url'); const cancelPath = pathOf(c, job, 'cancel_url');
    ctx.onProgress?.({ phase: 'queued' });
    try {
      await poll(c, {
        everyMs: 3000, timeoutMs: 3_600_000, timeoutMessage: `${NAME} did not finish within an hour, so the job was stopped. Try a shorter scene or 480p.`,
        step: async () => {
          const reply = await c.get(statusPath); const status = textAt(reply, 'status');
          // A failed or cancelled job also reports COMPLETED. Only "error" tells them apart.
          const error = textAt(reply, 'error') ?? textAt(reply, 'error_type');
          if (error) throw c.fail('unknown', `${NAME} could not make this video. Check that the photo shows one clear face, then try again. ${NAME} said: ${c.clean(error)}`);
          if (status === 'COMPLETED') return true;
          ctx.onProgress?.({ phase: status === 'IN_PROGRESS' ? 'running' : 'queued' });
          return undefined;
        },
      });
    } catch (e) {
      if (ctx.signal.aborted || (e instanceof ProviderError && e.code === 'timeout')) c.tellToStop(cancelPath, 'PUT');
      if (ctx.signal.aborted) throw c.fail('cancelled', `Cancelled. If the video had already started, ${NAME} may still charge you.`);
      throw e;
    }
    ctx.onProgress?.({ phase: 'downloading' });
    return { video: await c.download(c.need(await c.get(resultPath), 'video.url'), 'video/mp4') };
  },
  estimate: ({ durationSec, resolution }) => ({
    usd: roundUsd(durationSec * USD_PER_SECOND[resolution]),
    note: `Approximate: $${USD_PER_SECOND[resolution]} per second at ${resolution} with the default model. Another model has its own price.`,
  }),
};

export const fal: ProviderAdapter = {
  manifest: {
    id: ID, name: NAME, location: 'remote', stages: ['talking-photo'], worksInBrowser: true,
    tagline: 'Makes a photo talk, with a choice of hosted models.',
    credentials: [
      { key: 'apiKey', label: 'API key', secret: true, required: true, help: 'Use a separate key with a spending limit. fal advises keeping keys out of browsers, so do not save it on a shared computer.' },
      { key: 'endpoint', label: 'Model ID', secret: false, required: false, defaultValue: ENDPOINT, placeholder: ENDPOINT, help: 'Another model must take image_url and audio_url and return video. The resolution choice, 60 second limit and price shown are for the default model.' },
    ],
    dataSent: 'Your photo and the voice audio go to fal and the company behind the model. fal keeps the files at links that are hard to guess but open to anyone who has them. This app asks fal to delete them after one day.',
    keyUrl: 'https://fal.ai/dashboard/keys', docsUrl: 'https://fal.ai/models/veed/fabric-1.0/api',
  },
  // Pricing needs a valid key and starts no work: https://fal.ai/docs/platform-apis/v1/models/pricing
  check: (ctx) => checked(async () => {
    const endpoint = endpointOf(ctx);
    await connect(ctx, 'https://api.fal.ai/v1').get(`/models/pricing?endpoint_id=${encodeURIComponent(endpoint)}`);
    return `The key works and ${endpoint} is available. This does not check your balance.`;
  }),
  talkingPhoto,
};
