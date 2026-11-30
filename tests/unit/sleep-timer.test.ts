import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SleepTimer } from '../../src/domain/media/sleep-timer';
import type { SleepScheduler, SleepTimerState } from '../../src/domain/media/sleep-timer';
import { errorCode } from './db-helper';

const MIN = 60_000;

/** Manual clock + scheduler: time only moves when the test says so. */
function setup(): {
  timer: SleepTimer;
  expired: Array<{ finishCurrentTrack: boolean }>;
  states: SleepTimerState[];
  advance: (ms: number) => void;
  pending: () => number;
} {
  let now = 1_000;
  let nextId = 0;
  const tasks = new Map<number, { at: number; task: () => void }>();
  const schedule: SleepScheduler = (task, delayMs) => {
    nextId += 1;
    const id = nextId;
    tasks.set(id, { at: now + delayMs, task });
    return () => {
      tasks.delete(id);
    };
  };
  const expired: Array<{ finishCurrentTrack: boolean }> = [];
  const timer = new SleepTimer({
    nowMs: () => now,
    schedule,
    onExpire: (info) => expired.push(info),
  });
  const states: SleepTimerState[] = [];
  timer.subscribe((s) => states.push(s));
  return {
    timer,
    expired,
    states,
    advance: (ms) => {
      now += ms;
      for (const [id, entry] of [...tasks]) {
        if (entry.at <= now) {
          tasks.delete(id);
          entry.task();
        }
      }
    },
    pending: () => tasks.size,
  };
}

let t: ReturnType<typeof setup>;
beforeEach(() => {
  t = setup();
});

describe('SleepTimer', () => {
  it('starts idle with nothing remaining', () => {
    expect(t.timer.state()).toEqual({ status: 'idle' });
    expect(t.timer.remainingMs()).toBe(0);
  });

  it('counts down and reports the remaining time from the clock', () => {
    t.timer.start(30, false);
    expect(t.timer.state()).toMatchObject({
      status: 'running',
      durationMs: 30 * MIN,
      finishCurrentTrack: false,
    });
    expect(t.timer.remainingMs()).toBe(30 * MIN);
    t.advance(10 * MIN);
    expect(t.timer.remainingMs()).toBe(20 * MIN);
  });

  it('stops immediately when time is up (finishCurrentTrack = false)', () => {
    t.timer.start(1, false);
    t.advance(MIN);
    expect(t.expired).toEqual([{ finishCurrentTrack: false }]);
    expect(t.timer.state()).toEqual({ status: 'idle' });
  });

  it('lets the current track finish first (finishCurrentTrack = true) until complete() is called', () => {
    t.timer.start(1, true);
    t.advance(MIN);
    expect(t.expired).toEqual([{ finishCurrentTrack: true }]);
    expect(t.timer.state()).toEqual({ status: 'finishing' });
    expect(t.timer.remainingMs()).toBe(0);
    t.timer.complete();
    expect(t.timer.state()).toEqual({ status: 'idle' });
  });

  it('complete() outside the finishing state does nothing', () => {
    const before = t.states.length;
    t.timer.complete();
    t.timer.start(5, false);
    t.timer.complete();
    expect(t.timer.state().status).toBe('running');
    expect(t.states.length).toBe(before + 1);
  });

  it('cancel() stops a running timer without firing', () => {
    t.timer.start(5, false);
    t.timer.cancel();
    expect(t.timer.state()).toEqual({ status: 'idle' });
    expect(t.pending()).toBe(0);
    t.advance(10 * MIN);
    expect(t.expired).toEqual([]);
  });

  it('cancel() also ends the finishing state and is a quiet no-op when idle', () => {
    t.timer.cancel();
    expect(t.states).toEqual([]);
    t.timer.start(1, true);
    t.advance(MIN);
    t.timer.cancel();
    expect(t.timer.state()).toEqual({ status: 'idle' });
  });

  it('restarting replaces the running timer', () => {
    t.timer.start(10, false);
    t.advance(5 * MIN);
    t.timer.start(20, true);
    expect(t.pending()).toBe(1);
    t.advance(15 * MIN);
    expect(t.expired).toEqual([]);
    t.advance(5 * MIN);
    expect(t.expired).toEqual([{ finishCurrentTrack: true }]);
  });

  it('rejects durations outside 1-1440 minutes and non-integers', () => {
    for (const minutes of [0, -5, 1441, 1.5, Number.NaN]) {
      expect(errorCode(t.timer.start(minutes, false)), String(minutes)).toBe(
        'ERR_CONFIG_VALUE_OUT_OF_RANGE',
      );
    }
    expect(t.timer.state().status).toBe('idle');
    expect(t.timer.start(1440, false).ok).toBe(true);
  });

  it('notifies subscribers and supports unsubscribe', () => {
    const seen = vi.fn();
    const off = t.timer.subscribe(seen);
    t.timer.start(5, false);
    off();
    t.timer.cancel();
    expect(seen).toHaveBeenCalledTimes(1);
    expect(t.states.map((s) => s.status)).toEqual(['running', 'idle']);
  });
});
