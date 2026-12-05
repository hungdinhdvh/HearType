import { defineContentScript } from '#imports';
import { startMainBridge } from '../src/youtube/bridge-main';

/** Page-world script: must start at document_start so captions the player loads on page open are captured. */
export default defineContentScript({
  matches: ['*://www.youtube.com/*'],
  world: 'MAIN',
  runAt: 'document_start',
  main() {
    startMainBridge(window);
  },
});
