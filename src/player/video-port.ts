/** The few video controls the session needs; an interface so playback logic is testable. */
export interface PlayerPort {
  currentTimeMs(): number;
  seekMs(ms: number): void;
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
    seekMs(ms) {
      const v = video();
      if (v) v.currentTime = ms / 1000;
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
