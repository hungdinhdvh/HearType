import { defineContentScript } from '#imports';
import { connectMainBridge } from '../../src/youtube/bridge-client';

// Temporary until Task 14: with localStorage.dpDebug = '1', log captured timedtext responses.
export default defineContentScript({
  matches: ['*://www.youtube.com/*'],
  main() {
    if (localStorage.getItem('dpDebug') !== '1') return;
    const bridge = connectMainBridge(window);
    bridge.onTimedtext((c) => console.debug('[dp] timedtext', c.url.length, c.body.length));
    void bridge.getCaptured().then((list) => console.debug('[dp] buffered', list.length));
  },
});
