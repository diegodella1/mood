import { z } from 'zod';

export const MOODS = [
  { id: 'happy', emoji: '☀️', label: 'Bien', color: '#f6c65b' },
  { id: 'calm', emoji: '🌿', label: 'En calma', color: '#a5bea5' },
  { id: 'focused', emoji: '🎯', label: 'Con foco', color: '#b3c4dc' },
  { id: 'tired', emoji: '🌙', label: 'Sin energía', color: '#c3b9d6' },
  { id: 'overwhelmed', emoji: '🌊', label: 'Con mucho encima', color: '#93b8c4' },
  { id: 'low', emoji: '🌧️', label: 'De bajón', color: '#b3b6c0' },
] as const;

export const entrySchema = z.object({
  id: z.string().uuid(),
  mood: z.enum(['happy', 'calm', 'focused', 'tired', 'overwhelmed', 'low']),
  note: z.string().trim().max(1000).default(''),
}).strict();

export interface JournalEntry {
  id: string;
  mood: string;
  note: string;
  created_at: string;
  share_token: string | null;
}

export interface WeekGroup { day: string; mood: string; count: number; last_at: string }

export function summarizeGroups(groups: WeekGroup[], timezone: string, now = new Date()) {
  const days = weekSummary([], timezone, now).days;
  const current = groups.filter((group) => days.includes(group.day));
  const counts = MOODS.map((mood) => ({ ...mood, count: current.filter((g) => g.mood === mood.id).reduce((sum, g) => sum + Number(g.count), 0) }));
  const max = Math.max(0, ...counts.map((m) => m.count));
  const latestByDay: Record<string, string> = {};
  for (const day of days) {
    const latest = current.filter((g) => g.day === day).sort((a, b) => b.last_at.localeCompare(a.last_at))[0];
    if (latest) latestByDay[day] = latest.mood;
  }
  return { days, counts, latestByDay, total: counts.reduce((sum, m) => sum + m.count, 0),
    activeDays: new Set(current.map((g) => g.day)).size,
    frequent: counts.filter((m) => m.count === max && max > 0) };
}

export function moodFor(id: string) {
  return MOODS.find((mood) => mood.id === id) ?? MOODS[0];
}

export function localDate(value: string | Date, timezone: string) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date(value));
}

export function weekSummary(entries: JournalEntry[], timezone: string, now = new Date()) {
  const today = localDate(now, timezone);
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = new Date(`${today}T12:00:00Z`);
    date.setUTCDate(date.getUTCDate() - 6 + i);
    return date.toISOString().slice(0, 10);
  });
  const week = entries.filter((entry) => days.includes(localDate(entry.created_at, timezone)));
  const counts = MOODS.map((mood) => ({ ...mood, count: week.filter((e) => e.mood === mood.id).length }));
  const max = Math.max(0, ...counts.map((m) => m.count));
  return { days, entries: week, counts, frequent: counts.filter((m) => m.count === max && max > 0),
    activeDays: new Set(week.map((e) => localDate(e.created_at, timezone))).size };
}
