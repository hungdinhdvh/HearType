import { beforeEach, describe, expect, it, vi } from 'vitest';
import { audibleEnd, END_GUARD_MS, LEAD_IN_MS, rangeAmong, SentencePlayer, TAIL_MS } from './sentence-player';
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

describe('SentencePlayer: neighbouring sentences', () => {
  // Close neighbours: the sentence before ends at 4950, the one after starts at 8050.
  const S = { startMs: 5000, endMs: 8000, notBeforeMs: 4950, notAfterMs: 8050 };
  /** Plays `range` from its cue point and returns the playhead where the player paused. */
  const stopOf = (range: typeof S) => {
    player.play(range);
    for (let t = port.t; t < 20000 && !port.pause.mock.calls.length; t++) port.frameAt(t);
    return port.t;
  };

  it('stops END_GUARD_MS before the next sentence starts, so none of its first sound plays', () => {
    expect(stopOf(S)).toBe(8050 - END_GUARD_MS);
  });

  it('stops END_GUARD_MS before the next sentence for back-to-back captions, where the sentence ends as the next starts', () => {
    expect(stopOf({ startMs: 840, endMs: 1640, notBeforeMs: 840, notAfterMs: 1640 })).toBe(1640 - END_GUARD_MS);
  });

  it('starts where the previous sentence ends when that comes after the lead-in, for play and cue', () => {
    player.play(S);
    expect(port.seekMs).toHaveBeenLastCalledWith(4950);
    player.cue(S);
    expect(port.seekMs).toHaveBeenLastCalledWith(4950);
  });

  it('keeps the full lead-in and tail when the neighbours are farther away', () => {
    const far = { startMs: 5000, endMs: 8000, notBeforeMs: 3000, notAfterMs: 9000 };
    expect(stopOf(far)).toBe(8000 + TAIL_MS);
    expect(port.seekMs).toHaveBeenCalledWith(5000 - LEAD_IN_MS);
  });

  it('cuts at most END_GUARD_MS off the sentence when a neighbour overlaps it, and never starts after it', () => {
    expect(stopOf({ startMs: 5000, endMs: 8000, notBeforeMs: 5300, notAfterMs: 7700 })).toBe(8000 - END_GUARD_MS);
    expect(port.seekMs).toHaveBeenCalledWith(5000);
  });

  it('still stops before the next sentence after a seek or a resume', () => {
    player.play(S);
    player.seek(S, 6000);
    port.frameAt(8050 - END_GUARD_MS);
    expect(port.pause).toHaveBeenCalledTimes(1);

    port.t = 6000;
    player.resume(S);
    port.frameAt(8050 - END_GUARD_MS);
    expect(port.pause).toHaveBeenCalledTimes(2);
  });

  it('replays the sentence from its start when ▶ is pressed after it stopped before the next one', () => {
    stopOf(S);
    port.seekMs.mockClear();
    player.resume(S);
    expect(port.seekMs).toHaveBeenCalledWith(4950);
    expect(port.play).toHaveBeenCalledTimes(2);
  });
});

describe('audibleEnd', () => {
  it('is where playback stops when that comes before the sentence end (back-to-back captions)', () => {
    expect(audibleEnd({ startMs: 840, endMs: 1640, notBeforeMs: 840, notAfterMs: 1640 })).toBe(1640 - END_GUARD_MS);
  });

  it('is the sentence end when playback runs on past it into a gap, or there is no next sentence', () => {
    expect(audibleEnd({ startMs: 5000, endMs: 8000, notAfterMs: 9000 })).toBe(8000);
    expect(audibleEnd({ startMs: 5000, endMs: 8000 })).toBe(8000);
  });
});

describe('rangeAmong', () => {
  const sentence = (startMs: number, endMs: number) => ({ id: startMs, startMs, endMs, text: 'x', words: [] });
  const all = [sentence(0, 840), sentence(840, 1640), sentence(1640, 4160)];

  it('bounds a sentence by the end of the one before and the start of the one after', () => {
    expect(rangeAmong(all, all[1]!)).toEqual({ startMs: 840, endMs: 1640, notBeforeMs: 840, notAfterMs: 1640 });
  });

  it('leaves the first sentence unbounded before and the last unbounded after', () => {
    expect(rangeAmong(all, all[0]!)).toEqual({ startMs: 0, endMs: 840, notAfterMs: 840 });
    expect(rangeAmong(all, all[2]!)).toEqual({ startMs: 1640, endMs: 4160, notBeforeMs: 1640 });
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

describe('SentencePlayer: stepSeek', () => {
  const S = { startMs: 1000, endMs: 5000 };

  it('rewinds 2s from audibleEnd and plays to stopPoint when paused after finishing the sentence (Review Focus #2)', () => {
    port.t = 5000 + TAIL_MS;
    port.paused = true;
    player.setRate(0.8);
    port.setPlaybackRate.mockClear();

    player.stepSeek(S, -2000);
    expect(port.seekMs).toHaveBeenCalledWith(3000);
    expect(port.setPlaybackRate).toHaveBeenCalledWith(0.8);
    expect(port.play).toHaveBeenCalledTimes(1);
    expect(player.active).toBe(true);

    port.frameAt(5000 + TAIL_MS - 1);
    expect(port.pause).not.toHaveBeenCalled();
    port.frameAt(5000 + TAIL_MS);
    expect(port.pause).toHaveBeenCalledTimes(1);
    expect(player.active).toBe(false);
  });

  it('steps forward mid-sentence and still stops before a back-to-back neighbour', () => {
    const B = { startMs: 1000, endMs: 6000, notAfterMs: 6000 };
    port.t = 1500;
    player.stepSeek(B, 2000);
    expect(port.seekMs).toHaveBeenCalledWith(3500);
    expect(port.play).toHaveBeenCalledTimes(1);

    port.frameAt(6000 - END_GUARD_MS);
    expect(port.pause).toHaveBeenCalledTimes(1);
  });

  it('replays from cuePoint when rewinding reaches or passes startMs', () => {
    port.t = 2200;
    player.stepSeek(S, -2000);
    expect(port.seekMs).toHaveBeenCalledWith(1000 - LEAD_IN_MS);
    expect(port.play).toHaveBeenCalledTimes(1);
  });

  it('seeks to audibleEnd and pauses without watching frames when stepping forward reaches the end', () => {
    port.t = 4000;
    player.stepSeek(S, 2000);
    expect(port.seekMs).toHaveBeenCalledWith(5000);
    expect(port.pause).toHaveBeenCalledTimes(1);
    expect(port.play).not.toHaveBeenCalled();
    expect(player.active).toBe(false);
    expect(port.frames.size).toBe(0);
  });

  it('replays from cuePoint when resume is called after stepSeek reached audibleEnd', () => {
    port.t = 4000;
    player.stepSeek(S, 2000);
    port.seekMs.mockClear();
    port.play.mockClear();

    player.resume(S);
    expect(port.seekMs).toHaveBeenCalledWith(1000 - LEAD_IN_MS);
    expect(port.play).toHaveBeenCalledTimes(1);
  });

  it('does nothing while an ad is showing', () => {
    port.ad = true;
    port.t = 4000;
    player.stepSeek(S, -2000);
    expect(port.seekMs).not.toHaveBeenCalled();
    expect(port.play).not.toHaveBeenCalled();
    expect(port.pause).not.toHaveBeenCalled();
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
