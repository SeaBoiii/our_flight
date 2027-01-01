import type { InvitationEvent, LocalizedText } from './types';

export type Hosts = { day: InvitationEvent['id']; role: LocalizedText; names: readonly string[] };

const families = [
  { key: 'bride', day: 'day21', role: { en: "Bride's parents", ms: 'Ibu bapa pengantin perempuan' } },
  { key: 'groom', day: 'day22', role: { en: "Groom's parents", ms: 'Ibu bapa pengantin lelaki' } },
] as const;

/**
 * The parents named on the formal invitation, from the VITE_HOSTS build setting
 * (or the given raw string, for tests). The names never belong in this public
 * repository. Each side is a list of one or two full names, shown exactly as
 * typed. Never throws: unless both families are named, returns nothing, and the
 * card says "together with our families" instead of naming only one side.
 */
export function hostsFor(events: readonly { id: InvitationEvent['id'] }[], raw: unknown = import.meta.env.VITE_HOSTS): readonly Hosts[] {
  if (typeof raw !== 'string') return [];
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { return []; }
  if (typeof parsed !== 'object' || parsed === null) return [];
  const source = parsed as Record<string, unknown>;
  const hosts = families.flatMap(({ key, day, role }) => {
    const value = source[key];
    const names = Array.isArray(value) ? value.filter((name): name is string => typeof name === 'string').map((name) => name.trim()).filter(Boolean).slice(0, 2) : [];
    return names.length ? [{ day, role, names }] : [];
  });
  if (hosts.length < families.length) return [];
  // The family hosting the guest's first day is named first.
  return events[0]?.id === 'day22' ? hosts.reverse() : hosts;
}
