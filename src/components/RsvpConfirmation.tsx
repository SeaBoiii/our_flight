import { useEffect, useRef } from 'react';
import { copy } from '../copy';
import { designCopy } from '../designCopy';
import { contactsForEvents, familyContacts, whatsAppUrl } from '../familyContacts';
import { focusInView } from '../focusInView';
import { hapticTap } from '../haptics';
import { Celebration } from './Celebration';
import { rsvpConfirmationCopy } from '../rsvpConfirmationCopy';
import { rsvpExperienceCopy } from '../rsvpExperienceCopy';
import type { Invitation, Locale, RsvpDraft } from '../types';
import { localized } from '../types';
import { dockCopy } from '../dockCopy';
import { EventActions } from './EventActions';
import '../rsvp-confirmation.css';

type RsvpConfirmationProps = {
  invitation: Invitation;
  locale: Locale;
  response: Pick<RsvpDraft, 'responses'> & { inviteeName?: string };
  duplicate: boolean;
  restored?: boolean;
  receiptSaved?: boolean;
};

export function RsvpConfirmation({ invitation, locale, response, duplicate, restored = false, receiptSaved = true }: RsvpConfirmationProps) {
  const t = copy[locale];
  const confirmation = rsvpConfirmationCopy[locale];
  const experience = rsvpExperienceCopy[locale];
  const cardRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const answers = new Map(response.responses.map((answer) => [answer.eventId, answer]));
  const attendingCount = invitation.events.filter((event) => answers.get(event.id)?.attendance === 'attending').length;
  const tone = attendingCount === invitation.events.length ? 'attending' : attendingCount === 0 ? 'declining' : 'mixed';

  useEffect(() => {
    if (restored) return;
    focusInView(headingRef.current, cardRef.current);
    hapticTap(14);
  }, [restored]);
  const celebrate = !restored && tone !== 'declining';
  const declining = tone === 'declining';
  const name = response.inviteeName?.trim() ?? '';
  // The family that sent this invitation, not simply the first day's host.
  const contacts = contactsForEvents(familyContacts(), invitation.events);
  const contact = contacts.find((candidate) => candidate.day === (invitation.side === 'groom' ? 'day22' : 'day21')) ?? contacts[0];
  const restoredBody = tone === 'attending' ? experience.restoredAttending : declining ? experience.restoredDeclining : experience.restoredMixed;
  // The one right way to change an answer: a second RSVP would be counted twice.
  const change = (
    <aside className="rsvp-confirmation__change" aria-labelledby="rsvp-change-title">
      <h3 id="rsvp-change-title">{experience.changeTitle}</h3>
      <p>{experience.changeBody(contact?.name ?? '')}</p>
      {contact ? <a className="button button-secondary" href={whatsAppUrl(contact, experience.changeMessage(name))} target="_blank" rel="noreferrer">{dockCopy[locale].messageLabel(contact.name)}</a> : null}
    </aside>
  );

  return (
    <div ref={cardRef} className={`rsvp-confirmation rsvp-confirmation--${tone}${restored ? ' rsvp-confirmation--restored' : ''}`}>
      {celebrate ? <Celebration /> : null}
      <header className="rsvp-confirmation__header">
        <div className="rsvp-confirmation__stamp" aria-hidden="true">
          {declining ? null : <svg viewBox="0 0 32 32" fill="none"><path d="m7 16 6 6L25 10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>}
          <span>{declining ? designCopy[locale].receivedStamp : designCopy[locale].confirmedStamp}</span>
        </div>
        <div role="status" aria-live="polite" aria-atomic="true">
          <p className="eyebrow">{confirmation.received}</p>
          <h2 id="rsvp-title" ref={headingRef} tabIndex={-1}>{restored ? name ? experience.restoredTitleName(name) : experience.restoredTitle : confirmation[`${tone}Title`]}</h2>
          <p className="rsvp-confirmation__message">{restored ? restoredBody : confirmation[`${tone}Body`]}</p>
        </div>
      </header>

      {restored ? change : null}

      {response.inviteeName ? <dl className="rsvp-confirmation__passenger">
        <div><dt>{t.name}</dt><dd>{response.inviteeName.trim()}</dd></div>
        {declining ? null : <div><dt>{confirmation.cabinClass}</dt><dd>{localized(invitation.cabinLabel, locale)}</dd></div>}
      </dl> : null}

      <div className="rsvp-confirmation__events">
        {invitation.events.map((event) => {
          const answer = answers.get(event.id);
          const attending = answer?.attendance === 'attending';
          return (
            <article className="rsvp-confirmation__event" key={event.id} aria-labelledby={`confirmed-${event.id}`}>
              <div className="rsvp-confirmation__flight">
                <span className="rsvp-confirmation__flight-code"><span className="visually-hidden">{t.flight} </span>{event.flightCode}</span>
                <span className={`rsvp-confirmation__attendance${attending ? ' rsvp-confirmation__attendance--attending' : ''}`}>
                  <span aria-hidden="true">{attending ? '\u2713' : '\u2014'}</span> {attending ? confirmation.attending : confirmation.declining}
                </span>
              </div>
              <p className="rsvp-confirmation__date"><time dateTime={event.dateIso}>{localized(event.dateLabel, locale)}</time></p>
              <h3 id={`confirmed-${event.id}`}>{localized(event.title, locale)}</h3>
              <p className="rsvp-confirmation__time">{event.time} <span>SGT</span></p>
              {attending ? (
                <>
                  <p className="rsvp-confirmation__party">{t.partySize}: <strong>{Number(answer.partySize)}</strong></p>
                  <EventActions event={event} locale={locale} directions={false} />
                </>
              ) : null}
            </article>
          );
        })}
      </div>

      {declining ? null : <div className="rsvp-confirmation__venue">
        <p className="eyebrow">{t.venue}</p>
        <strong>{invitation.hotel}</strong>
        <p>{locale === 'ms' ? `${t.ballroom} ${invitation.ballroom}` : `${invitation.ballroom} ${t.ballroom}`} &middot; {t.terminal} {invitation.terminal}</p>
        <p>{t.singaporeTime}</p>
      </div>}
      {!restored ? <p className="rsvp-confirmation__receipt">{duplicate ? t.duplicate : t.success}</p> : null}
      <p className="rsvp-confirmation__receipt">{receiptSaved
        ? response.inviteeName ? experience.storedWithName : experience.stored
        : experience.notStored}</p>
      {!restored ? change : invitation.rsvpStatus === 'open' ? <p className="rsvp-confirmation__receipt">{experience.restoredNotYou}</p> : null}
    </div>
  );
}
