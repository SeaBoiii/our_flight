import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readLocale, saveLocale } from '../storage';

function visit(search: string, phone = 'en-SG') {
  window.history.replaceState(null, '', `/${search}`);
  vi.spyOn(window.navigator, 'language', 'get').mockReturnValue(phone);
  return readLocale();
}

describe('the language an invitation opens in', () => {
  beforeEach(() => window.localStorage.clear());
  afterEach(() => { vi.restoreAllMocks(); window.history.replaceState(null, '', '/'); });

  it.each([
    ['', 'en-SG', 'en'], ['?lang=ms', 'en-SG', 'ms'], ['?lang=BM', 'en-SG', 'ms'],
    ['', 'ms-MY', 'ms'], ['', 'ms', 'ms'], ['?lang=en', 'ms-SG', 'en'],
    ['?lang=fr', 'en-GB', 'en'], ['', 'mst', 'en'],
  ])('opens "%s" on a phone set to %s in %s', (search, phone, expected) => {
    expect(visit(search, phone)).toBe(expected);
  });

  it('lets the guest’s own choice win over the link and the phone from then on', () => {
    saveLocale('en', true);
    expect(visit('?lang=ms', 'ms-SG')).toBe('en');
    saveLocale('ms', true);
    expect(visit('?lang=en')).toBe('ms');
  });

  it('does not mistake the old saved default for a choice', () => {
    saveLocale('en');
    expect(visit('')).toBe('en');
    expect(visit('?lang=ms')).toBe('ms');
  });

  it('stays Malay when the guest later opens the plain address', () => {
    saveLocale(visit('?lang=ms'));
    expect(visit('')).toBe('ms');
  });

  it('still follows the link when storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new DOMException('Blocked', 'SecurityError'); });
    expect(visit('?lang=ms')).toBe('ms');
  });
});
