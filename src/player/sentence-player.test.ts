import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LEAD_IN_MS, SentencePlayer, TAIL_MS } from './sentence-player';
import { createVideoPort, type PlayerPort } from './video-port';

class FakePort implements PlayerPort {
  t = 0;
  ad = false;
  frames = new Set<() => void>();
  seekMs = vi.fn((ms: number) => {
    this.t = ms;
  });
  play = vi.fn();
  pause = vi.fn();
  currentTimeMs = () => this.t;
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

describe('createVideoPort', () => {
  it('drives the main video element of the player', () => {
    document.body.innerHTML = '<div id="movie_player" class="ad-showing"><video class="html5-main-video"></video></div>';
    const video = document.querySelector('video')!;
    const play = vi.spyOn(video, 'play').mockResolvedValue(undefined);
    const pause = vi.spyOn(video, 'pause').mockImplementation(() => {});
    const port = createVideoPort(document, window);
    port.seekMs(4900);
    expect(video.currentTime).toBeCloseTo(4.9);
    expect(port.currentTimeMs()).toBeCloseTo(4900);
    port.play();
    port.pause();
    expect(play).toHaveBeenCalled();
    expect(pause).toHaveBeenCalled();
    expect(port.isAdShowing()).toBe(true);
  });
  it('is inert when there is no video', () => {
    document.body.innerHTML = '';
    const port = createVideoPort(document, window);
    expect(port.currentTimeMs()).toBe(0);
    expect(() => {
      port.seekMs(1);
      port.play();
      port.pause();
    }).not.toThrow();
    expect(port.isAdShowing()).toBe(false);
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
