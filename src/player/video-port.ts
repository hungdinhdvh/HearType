/** The few video controls the session needs; an interface so playback logic is testable. */
export interface PlayerPort {
  currentTimeMs(): number;
  /** 1 when there is no video. */
  playbackRate(): number;
  /** True when there is no video too. */
  isPaused(): boolean;
  seekMs(ms: number): void;
  setPlaybackRate(rate: number): void;
  play(): void;
  pause(): void;
  isAdShowing(): boolean;
  /** Calls `cb` on every animation frame until the returned function is called. */
  onFrame(cb: () => void): () => void;
}

/** Port over YouTube's main <video>. Looked up on every call, since YouTube may swap the element. */
export function createVideoPort(doc: Document, win: Window): PlayerPort {
  const video = () => doc.querySelector<HTMLVideoElement>('#movie_player video.html5-main-video');
  return {
    currentTimeMs: () => (video()?.currentTime ?? 0) * 1000,
    playbackRate: () => video()?.playbackRate ?? 1,
    isPaused: () => video()?.paused ?? true,
    seekMs(ms) {
      const v = video();
      if (v) v.currentTime = ms / 1000;
    },
    setPlaybackRate(rate) {
      const v = video();
      if (v) v.playbackRate = rate;
    },
    play() {
      void video()
        ?.play()
        ?.catch(() => {});
    },
    pause() {
      video()?.pause();
    },
    isAdShowing: () => doc.querySelector('#movie_player')?.classList.contains('ad-showing') ?? false,
    onFrame(cb) {
      let id = 0;
      let running = true;
      const loop = () => {
        if (!running) return;
        cb();
        if (running) id = win.requestAnimationFrame(loop);
      };
      id = win.requestAnimationFrame(loop);
      return () => {
        running = false;
        win.cancelAnimationFrame(id);
      };
    },
  };
}

export const AD_POLL_MS = 250;

/** Resolves once no ad is showing, or on abort. Polls with timers, which keep running in background tabs. */
export function waitWhileAd(port: PlayerPort, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const done = () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', done);
      resolve();
    };
    const check = () => {
      if (signal?.aborted || !port.isAdShowing()) done();
      else timer = setTimeout(check, AD_POLL_MS);
    };
    signal?.addEventListener('abort', done);
    check();
  });
}
