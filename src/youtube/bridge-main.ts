import { BRIDGE_CHANNEL, isEnvelope, type CapturedTimedtext, type Envelope, type FromMain, type ToMain } from './bridge-protocol';
import { installTimedtextInterceptor } from './interceptor';
import { enableCaptionTrack, getPlayer as defaultGetPlayer, readPlayerInfo, restoreCaptions, type YtPlayer } from './player-api';

export const CAPTURE_BUFFER_SIZE = 10;

/**
 * MAIN-world side, started at document_start. Buffers the last captures from the start; answers only the
 * first client that says hello (its nonce), and only messages posted by this window.
 */
export function startMainBridge(
  win: Window & typeof globalThis,
  opts: { getPlayer?: (doc: Document) => YtPlayer | null } = {},
): () => void {
  const getPlayer = opts.getPlayer ?? defaultGetPlayer;
  const buffer: CapturedTimedtext[] = [];
  let nonce: string | null = null;

  const send = (msg: FromMain) => {
    if (nonce === null) return;
    const env: Envelope<FromMain> = { channel: BRIDGE_CHANNEL, nonce, dir: 'fromMain', msg };
    win.postMessage(env, '*');
  };

  const uninstall = installTimedtextInterceptor(win, (c) => {
    buffer.push(c);
    if (buffer.length > CAPTURE_BUFFER_SIZE) buffer.shift();
    send({ kind: 'timedtext', capture: c });
  });

  const handle = (msg: ToMain): unknown => {
    const p = getPlayer(win.document);
    switch (msg.kind) {
      case 'getPlayerResponse':
        return p ? readPlayerInfo(p) : null;
      case 'getCaptured':
        return buffer.slice();
      case 'enableCaptions':
        return p ? enableCaptionTrack(p, win.document, msg.track) : false;
      case 'restoreCaptions':
        if (p) restoreCaptions(p, win.document);
        return null;
      case 'setRate': {
        p?.setPlaybackRate?.(msg.rate);
        const playerEl = win.document.querySelector('#movie_player');
        const video = playerEl?.querySelector<HTMLVideoElement>('video.html5-main-video');
        if (video && !playerEl?.classList.contains('ad-showing')) video.playbackRate = msg.rate;
        return null;
      }
      default:
        return null;
    }
  };

  const onMessage = (e: MessageEvent) => {
    try {
      if (e.source !== win || !isEnvelope(e.data, 'toMain')) return;
      const msg = e.data.msg as ToMain;
      if (msg.kind === 'hello') {
        if (nonce === null) nonce = e.data.nonce;
        return;
      }
      if (nonce === null || e.data.nonce !== nonce || typeof (msg as { reqId?: unknown }).reqId !== 'string') return;
      const reqId = (msg as { reqId: string }).reqId;
      try {
        send({ kind: 'reply', reqId, ok: true, data: handle(msg) });
      } catch (err) {
        send({ kind: 'reply', reqId, ok: false, error: String(err) });
      }
    } catch {
      // never throw into the page
    }
  };
  win.addEventListener('message', onMessage);

  return () => {
    win.removeEventListener('message', onMessage);
    uninstall();
  };
}
