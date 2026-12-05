import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LEAD_IN_MS, SentencePlayer, TAIL_MS } from './sentence-player';
import { AD_POLL_MS, createVideoPort, waitWhileAd, type PlayerPort } from './video-port';

class FakePort implements PlayerPort {
  t = 0;
  ad = false;
  paused = true;
  rate = 1;
  frames = new Set<() => void>();
  seekMs = vi.fn((ms: number) => {
    this.t = ms;
  });
  setPlaybackRate = vi.fn((r: number) => {
    this.rate = r;
  });
  play = vi.fn(() => {
    this.paused = false;
  });
  pause = vi.fn(() => {
    this.paused = true;
  });
  currentTimeMs = () => this.t;
  playbackRate = () => this.rate;
  isPaused = () => this.paused;
  isAdShowing = () => this.ad;
  onFrame(cb: () => void) {
    this.frames.add(cb);
    return () => this.frames.delete(cb);
  }
  frameAt(t: number) {
    this.t = t;
    [...this.frames].forEach((cb) => cb());
  }
}

let port: FakePort;
let player: SentencePlayer;
beforeEach(() => {
  port = new FakePort();
  player = new SentencePlayer(port);
});

describe('SentencePlayer', () => {
  it('seeks a little before the sentence and plays', () => {
    player.play({ startMs: 5000, endMs: 8000 });
    expect(port.seekMs).toHaveBeenCalledWith(5000 - LEAD_IN_MS);
    expect(port.play).toHaveBeenCalled();
    expect(port.seekMs.mock.invocationCallOrder[0]!).toBeLessThan(port.play.mock.invocationCallOrder[0]!);
    expect(player.active).toBe(true);
  });

  it('pauses just after the end of the sentence', () => {
    player.play({ startMs: 5000, endMs: 8000 });
    port.frameAt(8000 + TAIL_MS - 1);
    expect(port.pause).not.toHaveBeenCalled();
    port.frameAt(8000 + TAIL_MS);
    expect(port.pause).toHaveBeenCalledTimes(1);
    expect(player.active).toBe(false);
    expect(port.frames.size).toBe(0);
  });

  it('waits out ads', () => {
    player.play({ startMs: 5000, endMs: 8000 });
    port.ad = true;
    port.frameAt(9000);
    expect(port.pause).not.toHaveBeenCalled();
    expect(player.active).toBe(true);
    port.ad = false;
    port.frameAt(8300);
    expect(port.pause).toHaveBeenCalledTimes(1);
  });

  it('does not touch the video while an ad plays; starts the sentence once it ends (spec 5.6)', () => {
    port.ad = true;
    player.play({ startMs: 5000, endMs: 8000 });
    port.frameAt(3000);
    expect(port.seekMs).not.toHaveBeenCalled();
    expect(port.play).not.toHaveBeenCalled();
    port.ad = false;
    port.frameAt(0);
    expect(port.seekMs).toHaveBeenCalledWith(5000 - LEAD_IN_MS);
    expect(port.play).toHaveBeenCalledTimes(1);
    port.frameAt(8000 + TAIL_MS);
    expect(port.pause).toHaveBeenCalledTimes(1);
  });

  it('cue seeks to just before the sentence and pauses, without watching frames', () => {
    player.cue({ startMs: 5000 });
    expect(port.seekMs).toHaveBeenCalledWith(5000 - LEAD_IN_MS);
    expect(port.pause).toHaveBeenCalledTimes(1);
    expect(port.play).not.toHaveBeenCalled();
    expect(player.active).toBe(false);
    expect(port.frames.size).toBe(0);
  });

  it('cue waits for an ad to end before seeking and pausing', () => {
    port.ad = true;
    player.cue({ startMs: 5000 });
    port.frameAt(2000);
    expect(port.seekMs).not.toHaveBeenCalled();
    expect(port.pause).not.toHaveBeenCalled();
    port.ad = false;
    port.frameAt(0);
    expect(port.seekMs).toHaveBeenCalledWith(5000 - LEAD_IN_MS);
    expect(port.pause).toHaveBeenCalledTimes(1);
    expect(port.frames.size).toBe(0);
  });

  it('cancel drops a start that was waiting for an ad', () => {
    port.ad = true;
    player.play({ startMs: 5000, endMs: 8000 });
    player.cancel();
    port.ad = false;
    port.frameAt(0);
    expect(port.seekMs).not.toHaveBeenCalled();
    expect(port.frames.size).toBe(0);
  });

  it('lets the learner seek away without pausing', () => {
    player.play({ startMs: 5000, endMs: 8000 });
    port.frameAt(60000);
    expect(port.pause).not.toHaveBeenCalled();
    expect(player.active).toBe(false);
  });

  it('treats a jump back before the sentence as a user seek', () => {
    player.play({ startMs: 5000, endMs: 8000 });
    port.frameAt(1000);
    expect(player.active).toBe(false);
    expect(port.pause).not.toHaveBeenCalled();
  });

  it('replaces the sentence being played', () => {
    player.play({ startMs: 5000, endMs: 8000 });
    player.play({ startMs: 20000, endMs: 22000 });
    expect(port.seekMs).toHaveBeenLastCalledWith(20000 - LEAD_IN_MS);
    expect(port.frames.size).toBe(1);
    port.frameAt(21000);
    expect(port.pause).not.toHaveBeenCalled();
    port.frameAt(22000 + TAIL_MS);
    expect(port.pause).toHaveBeenCalledTimes(1);
  });

  it('cancel stops watching without pausing', () => {
    player.play({ startMs: 5000, endMs: 8000 });
    player.cancel();
    expect(player.active).toBe(false);
    expect(port.frames.size).toBe(0);
    expect(port.pause).not.toHaveBeenCalled();
  });

  it('never seeks before zero', () => {
    player.play({ startMs: 50, endMs: 900 });
    expect(port.seekMs).toHaveBeenCalledWith(0);
  });
});

describe('SentencePlayer: play bar controls', () => {
  const S = { startMs: 5000, endMs: 8000 };

  it('resume continues mid-sentence without seeking, and stops at the end', () => {
    port.t = 6500;
    player.resume(S);
    expect(port.seekMs).not.toHaveBeenCalled();
    expect(port.play).toHaveBeenCalledTimes(1);
    port.frameAt(8000 + TAIL_MS);
    expect(port.pause).toHaveBeenCalledTimes(1);
    expect(port.frames.size).toBe(0);
  });

  it('resume from the cue point (just before the sentence) does not seek', () => {
    port.t = 5000 - LEAD_IN_MS;
    player.resume(S);
    expect(port.seekMs).not.toHaveBeenCalled();
    expect(port.play).toHaveBeenCalled();
  });

  it('resume after the end of the sentence replays it from the start', () => {
    port.t = 8000 + TAIL_MS;
    player.resume(S);
    expect(port.seekMs).toHaveBeenCalledWith(5000 - LEAD_IN_MS);
    expect(port.play).toHaveBeenCalled();
  });

  it('resume from outside the sentence starts it', () => {
    port.t = 60000;
    player.resume(S);
    expect(port.seekMs).toHaveBeenCalledWith(5000 - LEAD_IN_MS);
    expect(player.active).toBe(true);
  });

  it('resume waits out an ad like play', () => {
    port.ad = true;
    port.t = 6500;
    player.resume(S);
    expect(port.play).not.toHaveBeenCalled();
    port.ad = false;
    port.frameAt(1000);
    expect(port.seekMs).toHaveBeenCalledWith(5000 - LEAD_IN_MS);
    expect(port.play).toHaveBeenCalledTimes(1);
  });

  it('pause pauses the video and stops watching', () => {
    player.play(S);
    player.pause();
    expect(port.pause).toHaveBeenCalledTimes(1);
    expect(player.active).toBe(false);
    expect(port.frames.size).toBe(0);
  });

  it('seek while playing clamps to the sentence and still stops at its end', () => {
    player.play(S);
    player.seek(S, 99999);
    expect(port.seekMs).toHaveBeenLastCalledWith(8000);
    player.seek(S, 6000);
    expect(port.seekMs).toHaveBeenLastCalledWith(6000);
    port.frameAt(7000);
    expect(port.pause).not.toHaveBeenCalled();
    port.frameAt(8000 + TAIL_MS);
    expect(port.pause).toHaveBeenCalledTimes(1);
  });

  it('seek while the learner plays with YouTube controls takes over the end-of-sentence stop', () => {
    port.paused = false;
    player.seek(S, 7000);
    expect(player.active).toBe(true);
    port.frameAt(8000 + TAIL_MS);
    expect(port.pause).toHaveBeenCalledTimes(1);
  });

  it('seek while paused only moves the playhead', () => {
    player.seek(S, 1000);
    expect(port.seekMs).toHaveBeenCalledWith(5000);
    expect(port.play).not.toHaveBeenCalled();
    expect(player.active).toBe(false);
    expect(port.frames.size).toBe(0);
  });

  it('seek is ignored while an ad shows', () => {
    port.ad = true;
    player.seek(S, 6000);
    expect(port.seekMs).not.toHaveBeenCalled();
  });

  it('applies arbitrary playback rates on the video and waits out ads before changing rate', () => {
    player.setRate(0.6);
    expect(port.setPlaybackRate).toHaveBeenCalledWith(0.6);

    port.setPlaybackRate.mockClear();
    port.ad = true;
    player.setRate(1.3);
    expect(port.setPlaybackRate).not.toHaveBeenCalled();

    player.play(S);
    port.ad = false;
    port.frameAt(0);
    expect(port.setPlaybackRate).toHaveBeenCalledWith(1.3);
  });
});

describe('createVideoPort', () => {
  it('drives the main video element of the player', () => {
    document.body.innerHTML = '<div id="movie_player" class="ad-showing"><video class="html5-main-video"></video></div>';
    const video = document.querySelector('video')!;
    const play = vi.spyOn(video, 'play').mockResolvedValue(undefined);
    const pause = vi.spyOn(video, 'pause').mockImplementation(() => {});
    const port = createVideoPort(document, window);
    port.seekMs(4900);
    port.setPlaybackRate(0.8);
    expect(video.currentTime).toBeCloseTo(4.9);
    expect(video.playbackRate).toBeCloseTo(0.8);
    expect(port.playbackRate()).toBeCloseTo(0.8);
    expect(port.currentTimeMs()).toBeCloseTo(4900);
    port.play();
    port.pause();
    expect(play).toHaveBeenCalled();
    expect(pause).toHaveBeenCalled();
    expect(port.isAdShowing()).toBe(true);
    expect(port.isPaused()).toBe(video.paused);
  });
  it('is inert when there is no video', () => {
    document.body.innerHTML = '';
    const port = createVideoPort(document, window);
    expect(port.currentTimeMs()).toBe(0);
    expect(port.playbackRate()).toBe(1);
    expect(() => {
      port.seekMs(1);
      port.setPlaybackRate(1.2);
      port.play();
      port.pause();
    }).not.toThrow();
    expect(port.isAdShowing()).toBe(false);
    expect(port.isPaused()).toBe(true);
  });
  it('calls frame callbacks until unsubscribed', async () => {
    const port = createVideoPort(document, window);
    const cb = vi.fn();
    const stop = port.onFrame(cb);
    await vi.waitFor(() => expect(cb.mock.calls.length).toBeGreaterThan(1));
    stop();
    const n = cb.mock.calls.length;
    await new Promise((r) => setTimeout(r, 60));
    expect(cb.mock.calls.length).toBe(n);
  });
});

describe('waitWhileAd', () => {
  it('resolves at once without an ad, and once the ad ends otherwise', async () => {
    vi.useFakeTimers();
    try {
      const port = new FakePort();
      await expect(waitWhileAd(port)).resolves.toBeUndefined();
      port.ad = true;
      let done = false;
      void waitWhileAd(port).then(() => (done = true));
      await vi.advanceTimersByTimeAsync(AD_POLL_MS * 3);
      expect(done).toBe(false);
      port.ad = false;
      await vi.advanceTimersByTimeAsync(AD_POLL_MS);
      expect(done).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
  it('resolves on abort', async () => {
    const port = new FakePort();
    port.ad = true;
    const abort = new AbortController();
    const p = waitWhileAd(port, abort.signal);
    abort.abort();
    await expect(p).resolves.toBeUndefined();
  });
});
