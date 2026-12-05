import { defineContentScript } from '#imports';

export default defineContentScript({
  matches: ['*://www.youtube.com/*'],
  main() {
    console.debug('[dp] content script loaded');
  },
});
