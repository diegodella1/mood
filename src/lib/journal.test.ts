import { describe, it, expect } from 'vitest';
import { entrySchema, localDate, weekSummary, type JournalEntry } from './journal';

const entry = (id: string, date: string, mood = 'calm'): JournalEntry => ({ id, created_at: date, mood, note: '', share_token: null });

describe('private journal', () => {
  it('rejects identity and visibility supplied by the client', () => {
    const valid = { id: '11111111-1111-4111-8111-111111111111', mood: 'calm', note: '  Un descanso  ' };
    expect(entrySchema.parse(valid).note).toBe('Un descanso');
    expect(entrySchema.safeParse({ ...valid, user_id: valid.id }).success).toBe(false);
    expect(entrySchema.safeParse({ ...valid, share_token: 'public' }).success).toBe(false);
    expect(entrySchema.safeParse({ ...valid, note: 'a'.repeat(1001) }).success).toBe(false);
    expect(entrySchema.safeParse({ ...valid, mood: 'unknown' }).success).toBe(false);
  });
  it('uses the user day, including midnight and month boundaries', () => {
    expect(localDate('2026-03-01T01:00:00Z', 'America/Argentina/Buenos_Aires')).toBe('2026-02-28');
    const summary = weekSummary([
      entry('a', '2026-02-23T01:00:00Z'), // Feb 22, outside week
      entry('b', '2026-02-23T14:00:00Z'),
      entry('c', '2026-03-01T01:00:00Z', 'happy'),
      entry('d', '2026-03-01T16:00:00Z', 'happy'),
    ], 'America/Argentina/Buenos_Aires', new Date('2026-03-01T19:00:00Z'));
    expect(summary.days).toHaveLength(7);
    expect(summary.days[0]).toBe('2026-02-23');
    expect(summary.activeDays).toBe(3);
    expect(summary.entries).toHaveLength(3);
    expect(summary.frequent.map((m) => m.id)).toEqual(['happy']);
  });
  it('handles empty weeks and ties without inventing a dominant mood', () => {
    expect(weekSummary([], 'UTC').frequent).toEqual([]);
    const now = new Date('2026-01-02T12:00:00Z');
    const summary = weekSummary([entry('a', now.toISOString()), entry('b', now.toISOString(), 'happy')], 'UTC', now);
    expect(summary.frequent).toHaveLength(2);
    expect(summary.activeDays).toBe(1);
  });
});
