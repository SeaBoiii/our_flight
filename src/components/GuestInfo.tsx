import type { ReactNode } from 'react';
import { attireAvoid, guestInfoCopy } from '../guestInfo';
import type { InvitationEvent, Locale } from '../types';
import { localized } from '../types';

// Same drawn family as Icons.tsx: 1.6px round strokes on a 24px grid.
const InfoIcon = ({ children }: { children: ReactNode }) => (
  <svg className="icon guest-info-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">{children}</svg>
);

/** What to wear, where to pray, and children: the questions guests ask first. */
export function GuestInfo({ events, locale }: { events: readonly InvitationEvent[]; locale: Locale }) {
  const g = guestInfoCopy[locale];
  const notes = attireAvoid.filter((note) => events.some((event) => event.id === note.day));
  return (
    <section className="guest-info" aria-labelledby="guest-info-title">
      <h3 id="guest-info-title">{g.title}</h3>
      <p className="guest-info-intro">{g.intro}</p>
      <dl>
        <div>
          <dt><InfoIcon><path d="M12 8.5V7.2c1.3-.3 2-1.1 2-2.2a2 2 0 0 0-4 0M12 8.5 3.5 15.200c-1 .8-.4 2.3.8 2.300h15.400c1.2 0 1.8-1.5.8-2.300L12 8.500Z" /></InfoIcon>{g.attire}</dt>
          <dd>{g.attireBody}</dd>
          {notes.map((note) => (
            <dd className="guest-info-avoid" key={note.day}>
              {notes.length > 1 ? <strong>{localized(note.label, locale)}</strong> : null}
              <span>{localized(note.note, locale)}</span>
              <span className="guest-info-swatches" aria-hidden="true">{note.swatches.map((colour) => <i key={colour} style={{ backgroundColor: colour }} />)}</span>
            </dd>
          ))}
        </div>
        <div>
          <dt><InfoIcon><path d="M4 20V11c0-3.5 4-5 8-8 4 3 8 4.5 8 8v9M4 20h16M9.5 20v-4.500a2.5 2.5 0 0 1 5 0V20" /></InfoIcon>{g.prayer}</dt>
          <dd>{g.prayerBody}</dd>
        </div>
        <div>
          <dt><InfoIcon><circle cx="8.5" cy="7" r="2.8" /><circle cx="16.8" cy="11" r="2" /><path d="M3.5 20v-3.500a5 5 0 0 1 9.6-2M13 20v-1.600a3.8 3.8 0 0 1 7.5 0V20" /></InfoIcon>{g.children}</dt>
          <dd>{g.childrenBody}</dd>
        </div>
      </dl>
    </section>
  );
}
