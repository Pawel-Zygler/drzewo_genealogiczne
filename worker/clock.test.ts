import { describe, it, expect } from 'vitest';
import { warsawClock } from './index';

describe('warsawClock (daily copy at Polish midnight)', () => {
  it('23:00 UTC is midnight in winter, 22:00 UTC is not', () => {
    expect(warsawClock(Date.parse('2026-12-04T23:00:00Z'))).toEqual({ day: '2026-12-05', hour: 0 });
    expect(warsawClock(Date.parse('2026-12-04T22:00:00Z')).hour).toBe(23);
  });
  it('22:00 UTC is midnight in summer', () => {
    expect(warsawClock(Date.parse('2026-07-01T22:00:00Z'))).toEqual({ day: '2026-07-02', hour: 0 });
    expect(warsawClock(Date.parse('2026-07-01T23:00:00Z')).hour).toBe(1);
  });
});
