import type { ProgrammeItem } from './types';

/**
 * EDIT YOUR GUEST-FACING PROGRAMME HERE.
 *
 * - Replace `--:--` with a display time such as `12:30` when confirmed.
 * - Edit both the English (`en`) and Malay (`ms`) descriptions.
 * - Keep `kind: 'reception'` on reception entries so single-day invitations
 *   use the neutral Wedding Reception label in either language.
 * - These entries appear only in the itinerary. Ticket and calendar times are
 *   kept separately in `invitationEvents.ts`, so programme edits cannot change them.
 */

// 21 August, after the nikah: one march-in (the groom, with kompang, to meet the
// bride), the bersanding, and the cake later on.
const day21Celebration = [
  { kind: 'reception', time: '12:00', title: { en: "Bride's reception", ms: 'Resepsi pengantin perempuan' } },
  { time: '12:30', title: { en: "Groom's march-in with kompang, then the bersanding", ms: 'Perarakan masuk pengantin lelaki dengan kompang, diikuti bersanding' } },
  { time: '14:30', title: { en: 'Cake cutting', ms: 'Acara memotong kek' } },
] satisfies ProgrammeItem[];

export const day21BrideReception = [...day21Celebration] satisfies ProgrammeItem[];

export const day21NikahAndReception = [
  { time: '10:00', title: { en: 'Guest arrival', ms: 'Ketibaan tetamu' } },
  { time: '10:45', title: { en: 'Nikah ceremony', ms: 'Majlis nikah' } },
  ...day21Celebration,
] satisfies ProgrammeItem[];

// 22 August has two march-ins: the couple with kompang, then again in formal wear
// for the cake. The day itself is the sanding, so no row names it.
export const day22GroomReception = [
  { time: '12:00', title: { en: 'Guest arrival', ms: 'Ketibaan tetamu' } },
  { time: '12:30', title: { en: "Couple's march-in with kompang", ms: 'Perarakan masuk pasangan pengantin dengan kompang' } },
  { time: '14:30', title: { en: 'Second march-in, in formal wear', ms: 'Perarakan masuk kedua, dalam pakaian formal' } },
  { time: '15:00', title: { en: 'Cake cutting', ms: 'Acara memotong kek' } },
] satisfies ProgrammeItem[];
