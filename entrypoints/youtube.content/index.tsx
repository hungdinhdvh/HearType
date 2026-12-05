import { defineContentScript } from '#imports';
import { DictationApp } from '../../src/app/dictation-app';
import { createVideoPort } from '../../src/player/video-port';
import { connectMainBridge } from '../../src/youtube/bridge-client';

/** ISOLATED world: "Dictation" button, panel UI in shadow roots, and the practice session. */
export default defineContentScript({
  matches: ['*://www.youtube.com/*'],
  cssInjectionMode: 'ui',
  async main(ctx) {
    const bridge = connectMainBridge(window);
    const app = new DictationApp({ ctx, bridge, port: createVideoPort(document, window), now: () => Date.now() });

    ctx.addEventListener(document, 'yt-navigate-finish', () => void app.onNavigate(location.href));
    ctx.onInvalidated(() => {
      void app.stop();
      bridge.dispose();
    });
    await app.onNavigate(location.href);
  },
});
