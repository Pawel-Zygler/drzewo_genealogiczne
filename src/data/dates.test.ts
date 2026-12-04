import { describe, expect, it } from 'vitest';
import { formatDate, parseDate } from './dates';

describe('parseDate', () => {
  it('reads a year alone', () => expect(parseDate('1936')).toEqual({ kind: 'year', value: '1936' }));
  it('reads ISO, Polish numeric and written dates', () => {
    expect(parseDate('1936-05-12')).toEqual({ kind: 'date', value: '1936-05-12' });
    expect(parseDate('12.05.1936')).toEqual({ kind: 'date', value: '1936-05-12' });
    expect(parseDate('10 lipiec 2024')).toEqual({ kind: 'date', value: '2024-07-10' });
    expect(parseDate('3 października 1950 r.')).toEqual({ kind: 'date', value: '1950-10-03' });
  });
  it('rejects free text and impossible days', () => {
    expect(parseDate('około 1900')).toBeNull();
    expect(parseDate('31.02.1950')).toBeNull();
    expect(parseDate('')).toBeNull();
  });
});

describe('formatDate', () => {
  it('writes full dates out in Polish and keeps other text', () => {
    expect(formatDate('1936-05-12')).toBe('12 maja 1936');
    expect(formatDate('1936')).toBe('1936');
    expect(formatDate('około 1900')).toBe('około 1900');
  });
});
