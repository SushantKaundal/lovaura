/** Injectable time source, so expiry and lifetime rules can be tested with a fake clock. */
export type Clock = { now(): Date };

export const systemClock: Clock = { now: () => new Date() };

/** A controllable clock for tests. */
export function fakeClock(start: Date | string = '2026-12-14T10:00:00.000Z') {
  let current = new Date(start).getTime();
  return {
    now: () => new Date(current),
    advance(ms: number) {
      current += ms;
    },
    set(date: Date | string) {
      current = new Date(date).getTime();
    },
  };
}
