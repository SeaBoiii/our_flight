import { dockCopy } from '../dockCopy';
import type { SavedRsvpReceipt } from '../storage';
import type { Invitation, Locale } from '../types';
import { localized } from '../types';
import { copy } from '../copy';

/**
 * The facts a returning guest came back for: day, time, place and their own
 * answer. Without a receipt it says only what this device knows: someone else in
 * the family may already have replied, and a second RSVP would be counted twice.
 */
export function ReturningSummary({ invitation, receipt, pending, locale }: {
  invitation: Invitation;
  receipt: SavedRsvpReceipt | null;
  /** An RSVP left this device but was never confirmed. */
  pending: boolean;
  locale: Locale;
}) {
  const d = dockCopy[locale];
  const t = copy[locale];
  const answers = new Map(receipt?.responses.map((answer) => [answer.eventId, answer]));
  return (
    <section id="returning-summary" className="returning-summary" aria-label={d.yourDays}>
      <ul>
        {invitation.events.map((event) => {
          const answer = answers.get(event.id);
          const tone = answer?.attendance === 'attending' ? 'yes' : answer ? 'no' : 'none';
          return (
            <li key={event.id}>
              <p className="returning-summary-date"><time dateTime={event.dateIso}>{localized(event.dateLabel, locale)}</time></p>
              <p className="returning-summary-event">{localized(event.title, locale)} <span>{event.time}</span></p>
              <p className={`returning-summary-answer returning-summary-answer--${tone}`}>
                {tone === 'yes' ? d.answerComing(Number(answer?.partySize) || 1) : tone === 'no' ? d.answerNotComing : pending ? d.answerPending : d.answerNone}
              </p>
            </li>
          );
        })}
      </ul>
      <p className="returning-summary-place">{locale === 'ms' ? `${t.ballroom} ${invitation.ballroom}` : `${invitation.ballroom} ${t.ballroom}`}, {invitation.hotel}, {t.terminal} {invitation.terminal}</p>
    </section>
  );
}
