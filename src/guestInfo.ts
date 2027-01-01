import type { InvitationEvent, Locale, LocalizedText } from './types';

/**
 * EDIT WHAT GUESTS SHOULD KNOW BEFORE THEY COME HERE: attire, prayer, children.
 * `avoid` notes belong to one day and are shown only to guests invited that day.
 * Never say why a colour is avoided: what the couple will wear is a surprise,
 * and this file is public.
 */
export const guestInfoCopy: Record<Locale, { title: string; intro: string; attire: string; attireBody: string; prayer: string; prayerBody: string; children: string; childrenBody: string }> = {
  en: {
    title: 'Before you fly',
    intro: 'A few things to know before the day.',
    attire: 'What to wear',
    attireBody: 'Smart traditional or formal, in any colour you love. Baju kurung, baju Melayu or smart formal wear are all perfect.',
    prayer: 'Prayers',
    prayerBody: 'There is a dedicated prayer room at the venue. Please ask any of the staff and they will show you the way.',
    children: 'Children',
    childrenBody: 'Bring them all, they are very welcome. Please count them in your RSVP.',
  },
  ms: {
    title: 'Sebelum berlepas',
    intro: 'Beberapa perkara untuk makluman anda.',
    attire: 'Pakaian',
    attireBody: 'Pakaian tradisional atau formal yang kemas, dalam apa jua warna. Baju kurung, baju Melayu atau pakaian formal semuanya sesuai.',
    prayer: 'Solat',
    prayerBody: 'Ada bilik solat khas di tempat majlis. Sila tanya petugas dan mereka akan menunjukkan arahnya.',
    children: 'Anak-anak',
    childrenBody: 'Silakan bawa anak-anak, semuanya amat dialu-alukan. Mohon sertakan mereka dalam bilangan tetamu RSVP anda.',
  },
};

type Avoid = { day: InvitationEvent['id']; label: LocalizedText; note: LocalizedText; swatches: readonly string[] };

export const attireAvoid: readonly Avoid[] = [
  {
    day: 'day21',
    label: { en: 'Saturday, 21 August', ms: 'Sabtu, 21 Ogos' },
    note: { en: 'Please avoid white, ivory and gold.', ms: 'Mohon elakkan warna putih, gading dan emas.' },
    swatches: ['#ffffff', '#f8f3ea', '#d9b472'],
  },
  {
    day: 'day22',
    label: { en: 'Sunday, 22 August', ms: 'Ahad, 22 Ogos' },
    note: { en: 'Please avoid all black or all white. A touch of either is fine.', ms: 'Mohon elakkan pakaian serba hitam atau serba putih. Sedikit sahaja tidak mengapa.' },
    swatches: ['#111315', '#ffffff'],
  },
];
