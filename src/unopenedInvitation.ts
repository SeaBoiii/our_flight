// Remembers that someone checked in on this device but has not read the formal
// invitation yet. A guest who types the code, gets interrupted and reopens the
// link later then starts from the boarding pass instead of "Welcome back".
// Without storage, or for guests from before this existed, nothing changes.
const KEY = 'our-flight:unopened';

export function markUnopened(fingerprint: string): void {
  try { window.localStorage.setItem(KEY, fingerprint); } catch { /* This visit still works. */ }
}

export function isUnopened(fingerprint: string): boolean {
  try { return window.localStorage.getItem(KEY) === fingerprint; } catch { return false; }
}

/** The guest has reached the invitation, or chose to go past it. */
export function markOpened(): void {
  try { window.localStorage.removeItem(KEY); } catch { /* Nothing else to clear. */ }
}
