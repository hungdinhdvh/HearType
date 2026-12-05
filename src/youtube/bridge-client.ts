import type { TrackRef } from '../captions/types';
import {
  BRIDGE_CHANNEL,
  isEnvelope,
  type CapturedTimedtext,
  type Envelope,
  type FromMain,
  type PlayerInfo,
  type ToMain,
} from './bridge-protocol';

export const BRIDGE_TIMEOUT_MS = 3000;

export interface MainBridge {
  getPlayerInfo(): Promise<PlayerInfo | null>;
  getCaptured(): Promise<CapturedTimedtext[]>;
  enableCaptions(track: TrackRef): Promise<boolean>;
  restoreCaptions(): Promise<void>;
  setRate(rate: number): Promise<void>;
  onTimedtext(cb: (c: CapturedTimedtext) => void): () => void;
  dispose(): void;
}

type Request = ToMain extends infer T ? (T extends { reqId: string } ? Omit<T, 'reqId'> : never) : never;

/** ISOLATED-world side. Sends hello with a fresh nonce and only trusts replies carrying it. */
export function connectMainBridge(win: Window, nonce: string = crypto.randomUUID()): MainBridge {
  const pending = new Map<string, { resolve: (v: unknown) => void; reject: (e: Error) => void; timer: ReturnType<typeof setTimeout> }>();
  const listeners = new Set<(c: CapturedTimedtext) => void>();
  let seq = 0;

  const post = (msg: ToMain) => {
    const env: Envelope<ToMain> = { channel: BRIDGE_CHANNEL, nonce, dir: 'toMain', msg };
    win.postMessage(env, '*');
  };

  const onMessage = (e: MessageEvent) => {
    if (e.source !== win || !isEnvelope(e.data, 'fromMain') || e.data.nonce !== nonce) return;
    const msg = e.data.msg as FromMain;
    if (msg.kind === 'timedtext') {
      listeners.forEach((cb) => cb(msg.capture));
      return;
    }
    const p = pending.get(msg.reqId);
    if (!p) return;
    pending.delete(msg.reqId);
    clearTimeout(p.timer);
    if (msg.ok) p.resolve(msg.data);
    else p.reject(new Error(msg.error ?? 'bridge error'));
  };
  win.addEventListener('message', onMessage);
  post({ kind: 'hello' });

  const request = <T>(req: Request): Promise<T> =>
    new Promise<T>((resolve, reject) => {
      const reqId = `${nonce}:${++seq}`;
      const timer = setTimeout(() => {
        pending.delete(reqId);
        reject(new Error(`bridge timeout: ${req.kind}`));
      }, BRIDGE_TIMEOUT_MS);
      pending.set(reqId, { resolve: resolve as (v: unknown) => void, reject, timer });
      post({ ...req, reqId } as ToMain);
    });

  return {
    getPlayerInfo: () => request<PlayerInfo | null>({ kind: 'getPlayerResponse' }),
    getCaptured: () => request<CapturedTimedtext[]>({ kind: 'getCaptured' }),
    enableCaptions: (track) =>
      request<boolean>({ kind: 'enableCaptions', track: { languageCode: track.languageCode, kind: track.kind, vssId: track.vssId } }),
    restoreCaptions: () => request<void>({ kind: 'restoreCaptions' }),
    setRate: (rate) => request<void>({ kind: 'setRate', rate }),
    onTimedtext(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    dispose() {
      win.removeEventListener('message', onMessage);
      pending.forEach((p) => {
        clearTimeout(p.timer);
        p.reject(new Error('bridge disposed'));
      });
      pending.clear();
      listeners.clear();
    },
  };
}
