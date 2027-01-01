import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { GuestInfo } from '../components/GuestInfo';
import { hostsFor } from '../hosts';
import { invitationForClass } from '../invitations';
import type { CabinClass, InvitationSide } from '../types';

describe('hosts on the formal invitation', () => {
  const raw = JSON.stringify({ bride: [' Siti Binte Contoh ', 'Ahmad Bin Contoh'], groom: ['Aminah Binte Sampel', 'Hassan Bin Sampel'] });

  it('names both families as typed, with the one hosting the guest first', () => {
    expect(hostsFor([{ id: 'day21' }, { id: 'day22' }], raw).map((host) => host.names)).toEqual([
      ['Siti Binte Contoh', 'Ahmad Bin Contoh'], ['Aminah Binte Sampel', 'Hassan Bin Sampel'],
    ]);
    expect(hostsFor([{ id: 'day22' }], raw).map((host) => host.day)).toEqual(['day22', 'day21']);
  });

  it.each([
    ['missing', undefined], ['empty', ''], ['not JSON', '{bride'], ['not an object', 'null'],
    ['only one family', '{"bride":["Siti Binte Contoh"]}'], ['blank names', '{"bride":[" "],"groom":["Aminah Binte Sampel"]}'],
  ])('names nobody rather than half the hosts when the setting is %s', (_case, value) => {
    vi.stubEnv('VITE_HOSTS', '');
    expect(hostsFor([{ id: 'day21' }], value)).toEqual([]);
    vi.unstubAllEnvs();
  });
});

describe('one cabin for everyone', () => {
  it('shows every guest the same class label, whatever their code opens', () => {
    for (const side of ['bride', 'groom'] as InvitationSide[]) {
      for (const cabinClass of ['economy', 'premium-economy', 'business', 'first'] as CabinClass[]) {
        expect(invitationForClass(cabinClass, side).cabinLabel).toEqual({ en: 'First Class', ms: 'Kelas Pertama' });
      }
    }
  });
});

describe('Before you fly', () => {
  it('shows only the attire note for the day the guest is invited to', () => {
    render(<GuestInfo events={invitationForClass('economy', 'groom').events} locale="en" />);
    const section = screen.getByRole('region', { name: 'Before you fly' });
    expect(within(section).getByText(/avoid all black or all white/)).toBeTruthy();
    expect(within(section).queryByText(/white, ivory and gold/)).toBeNull();
    expect(within(section).getByText(/dedicated prayer room/)).toBeTruthy();
    expect(within(section).getByText(/Bring them all/)).toBeTruthy();
  });

  it('names each day when the guest is invited to both, in Malay too', () => {
    render(<GuestInfo events={invitationForClass('first', 'bride').events} locale="ms" />);
    const section = screen.getByRole('region', { name: 'Sebelum berlepas' });
    expect(within(section).getByText('Sabtu, 21 Ogos')).toBeTruthy();
    expect(within(section).getByText('Ahad, 22 Ogos')).toBeTruthy();
  });

  it('says which colours to avoid, never why', () => {
    for (const locale of ['en', 'ms'] as const) {
      const { container, unmount } = render(<GuestInfo events={invitationForClass('first', 'bride').events} locale={locale} />);
      expect(container.textContent).not.toMatch(/couple|bride|groom|pengantin/i);
      unmount();
    }
  });
});
