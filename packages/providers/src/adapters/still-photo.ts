import { ProviderError, type ProviderAdapter } from '@openheygen/contracts';

export const STILL_PHOTO_ID = 'still-photo';

/** The free choice. The page draws the photo itself, so there is no video to make. */
export const stillPhoto: ProviderAdapter = {
  manifest: {
    id: STILL_PHOTO_ID, name: 'Still photo', location: 'browser', stages: ['talking-photo'], credentials: [], worksInBrowser: true,
    tagline: 'Free. No AI: the photo stays still while the voice plays. The face and lips do not move.',
    dataSent: 'Nothing. The photo stays in this browser.',
  },
  check: async () => ({ ok: true, message: 'Ready. The photo will not move.' }),
  talkingPhoto: {
    minSeconds: 0, maxSeconds: Infinity, resolutions: ['480p', '720p'],
    animate: async () => { throw new ProviderError(STILL_PHOTO_ID, 'unsupported', 'Still photo does not make a video. To make the face move, choose a talking photo source in AI sources.'); },
    estimate: () => ({ usd: 0, note: 'Free. The photo does not move.' }),
  },
};
