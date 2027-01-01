import { useEffect, useRef, useState, type FormEvent, type MouseEvent } from 'react';
import { ApiFailure, submitRsvp } from '../api';
import { createUuid } from '../browser';
import { focusInView } from '../focusInView';
import { copy } from '../copy';
import { clearDraft, clearRsvpReceipt, readRsvpDraftState, readRsvpReceiptState, saveDraft, saveRsvpReceipt, type SavedRsvpDraft, type SavedRsvpReceipt } from '../storage';
import { isLargeParty, partyTarget } from '../party';
import { rsvpExperienceCopy } from '../rsvpExperienceCopy';
import type { AccessCredential, Invitation, Locale, RsvpDraft } from '../types';
import { localized } from '../types';
import { PartyPicker } from './PartyPicker';
import { RsvpConfirmation } from './RsvpConfirmation';

type RsvpFormProps = {
  invitation: Invitation;
  accessCredential: AccessCredential;
  fingerprint: string;
  locale: Locale;
  onReceiptChange?: (receipt: SavedRsvpReceipt | null) => void;
};

type ErrorMessage = 'nameError' | 'messageError' | 'attendanceError' | 'partyError' | 'partyNumberError' | 'partyCheckError';
type Errors = Record<string, ErrorMessage>;
type SubmitState = 'idle' | 'sending' | 'offline' | 'success' | 'duplicate' | 'failed' | 'unconfirmed' | 'conflict' | 'closed' | 'preview' | 'unavailable';

type Confirmation = {
  receipt: SavedRsvpReceipt;
  response: Pick<RsvpDraft, 'responses'> & { inviteeName?: string };
  duplicate: boolean;
  restored: boolean;
  saved: boolean;
};

function freshDraft(invitation: Invitation, saved: SavedRsvpDraft | null): SavedRsvpDraft {
  const savedAnswers = new Map(saved?.responses.map((answer) => [answer.eventId, answer]));
  const savedResponseId = saved?.responseId && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(saved.responseId)
    ? saved.responseId
    : createUuid();
  return {
    responseId: savedResponseId,
    inviteeName: saved?.inviteeName ?? '',
    message: saved?.message ?? '',
    ...(saved?.submissionLocale ? { submissionLocale: saved.submissionLocale } : {}),
    // Older drafts stored the submission language but not its delivery state.
    // Treat them as uncertain until the unchanged response is acknowledged.
    ...(saved?.submissionState || saved?.submissionLocale ? { submissionState: saved.submissionState ?? 'unconfirmed' } : {}),
    responses: invitation.events.map((event) => {
      const answer = savedAnswers.get(event.id);
      return {
        eventId: event.id,
        attendance: answer?.attendance ?? '',
        partySize: answer?.partySize ?? '',
      };
    }),
  };
}

export function RsvpForm({
  invitation,
  accessCredential,
  fingerprint,
  locale,
  onReceiptChange,
}: RsvpFormProps) {
  const t = copy[locale];
  const experience = rsvpExperienceCopy[locale];
  const [{ draft, draftSaved }, setDraftState] = useState<{ draft: SavedRsvpDraft; draftSaved: boolean | null }>(() => {
    const saved = readRsvpDraftState(fingerprint);
    return { draft: freshDraft(invitation, saved?.draft ?? null), draftSaved: saved?.persisted ?? null };
  });
  const [errors, setErrors] = useState<Errors>({});
  // The list at the top is fixed at Send and ticks items off. Removing lines as they are
  // fixed would pull the page up under the guest's finger, so a second tap could hit "No".
  const [checklist, setChecklist] = useState<Errors>({});
  const [submitState, setSubmitState] = useState<SubmitState>(draft.submissionState ?? 'idle');
  const [confirmedResponse, setConfirmedResponse] = useState<Confirmation | null>(() => {
    const saved = readRsvpReceiptState(fingerprint, invitation.events.map((event) => event.id));
    return saved ? {
      receipt: saved.receipt,
      response: { responses: saved.receipt.responses, inviteeName: saved.receipt.guestName },
      duplicate: false,
      restored: true,
      saved: saved.persisted,
    } : null;
  });
  const [startingAnotherGuest, setStartingAnotherGuest] = useState(false);
  const [confirmingClear, setConfirmingClear] = useState(false);
  const [slowSending, setSlowSending] = useState(false);
  // Large numbers are confirmed per value, so changing the number asks again.
  const [confirmedParties, setConfirmedParties] = useState<Record<string, string>>({});
  const sendingRef = useRef(false);
  const submissionRef = useRef<AbortController | null>(null);
  const summaryRef = useRef<HTMLDivElement>(null);
  const anotherGuestRef = useRef<HTMLButtonElement>(null);
  const pendingResponse = draft.submissionState !== undefined;
  const submitDisabled = invitation.rsvpStatus !== 'open'
    || ['sending', 'success', 'duplicate', 'conflict', 'closed', 'preview'].includes(submitState);
  const formDisabled = submitDisabled || pendingResponse;

  useEffect(() => () => submissionRef.current?.abort(), []);
  useEffect(() => { onReceiptChange?.(confirmedResponse?.receipt ?? null); }, [confirmedResponse, onReceiptChange]);

  // On a weak signal, say so after a few seconds instead of leaving the guest guessing.
  useEffect(() => {
    if (submitState !== 'sending') return undefined;
    const timer = window.setTimeout(() => setSlowSending(true), 6_000);
    return () => window.clearTimeout(timer);
  }, [submitState]);

  const updateDraft = (next: SavedRsvpDraft) => {
    if (formDisabled) return;
    setDraftState({ draft: next, draftSaved: saveDraft(fingerprint, next) });
    setSubmitState('idle');
  };

  const clearErrors = (...fields: string[]) => {
    setErrors((current) => Object.fromEntries(Object.entries(current).filter(([field]) => !fields.includes(field))));
  };

  const updateAnswer = (eventId: string, field: 'attendance' | 'partySize', value: string) => {
    updateDraft({
      ...draft,
      responses: draft.responses.map((answer) => {
        if (answer.eventId !== eventId) return answer;
        if (field === 'attendance') {
          return {
            ...answer,
            attendance: value === 'attending' || value === 'not-attending' ? value : '',
            partySize: value === 'attending' ? answer.partySize : '',
          };
        }
        return { ...answer, partySize: value };
      }),
    });
    const index = invitation.events.findIndex((event) => event.id === eventId);
    clearErrors(...(field === 'attendance' ? [`attendance-${index}`] : []), `party-${index}`, `party-check-${index}`);
  };

  const validate = (): Errors => {
    const next: Errors = {};
    if (!draft.inviteeName.trim() || draft.inviteeName.trim().length > 100) next.inviteeName = 'nameError';
    if (draft.message.length > 500) next.message = 'messageError';
    draft.responses.forEach((answer, index) => {
      if (!answer.attendance) next[`attendance-${index}`] = 'attendanceError';
      if (answer.attendance === 'attending') {
        const partySize = Number(answer.partySize);
        if (!/^\d+$/.test(answer.partySize) || !Number.isSafeInteger(partySize) || partySize < 1) {
          next[`party-${index}`] = answer.partySize === '' ? 'partyError' : 'partyNumberError';
        // A pending response already passed this check when it was first sent, and its
        // form is locked, so asking again would leave no way to finish.
        } else if (!pendingResponse && isLargeParty(answer.partySize) && confirmedParties[answer.eventId] !== answer.partySize) {
          next[`party-check-${index}`] = 'partyCheckError';
        }
      }
    });
    return next;
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitDisabled || sendingRef.current || confirmedResponse) return;
    const nextErrors = validate();
    setErrors(nextErrors);
    setChecklist(nextErrors);
    setConfirmingClear(false);
    if (Object.keys(nextErrors).length) {
      window.requestAnimationFrame(() => focusInView(summaryRef.current));
      return;
    }

    // Nothing can leave a phone that knows it is offline: say so at once and keep the form open.
    if (navigator.onLine === false) {
      setSubmitState('offline');
      return;
    }

    // Keep the confirmation tied to the exact answers sent, including retries.
    const submissionLocale = draft.submissionLocale ?? locale;
    const submittedResponse: SavedRsvpDraft = {
      ...draft,
      // Locale is part of the server's idempotency digest, even when answers
      // are unchanged. Preserve the first submission's locale across retries.
      submissionLocale,
      submissionState: 'unconfirmed',
      responses: draft.responses.map((answer) => ({ ...answer })),
    };
    setDraftState({ draft: submittedResponse, draftSaved: saveDraft(fingerprint, submittedResponse) });
    sendingRef.current = true;
    const controller = new AbortController();
    submissionRef.current = controller;
    setSlowSending(false);
    setSubmitState('sending');
    try {
      const result = await submitRsvp(accessCredential, submissionLocale, submittedResponse, controller.signal);
      if (controller.signal.aborted) return;
      const receipt: SavedRsvpReceipt = {
        version: 2,
        guestName: submittedResponse.inviteeName.trim(),
        responseId: submittedResponse.responseId,
        confirmedAt: new Date().toISOString(),
        responses: submittedResponse.responses.map((answer) => ({ ...answer })),
      };
      const receiptSaved = saveRsvpReceipt(fingerprint, receipt);
      clearDraft(fingerprint);
      setConfirmedResponse({ receipt, response: submittedResponse, duplicate: Boolean(result.duplicate), restored: false, saved: receiptSaved });
      setSubmitState(result.duplicate ? 'duplicate' : 'success');
    } catch (error) {
      if (controller.signal.aborted) return;
      let handledValidation = false;
      if (error instanceof ApiFailure && error.status === 422) {
        const serverErrors: Errors = {};
        for (const field of error.fields) {
          if (field === 'inviteeName') serverErrors.inviteeName = 'nameError';
          if (field === 'message') serverErrors.message = 'messageError';
          invitation.events.forEach((inviteEvent, index) => {
            if (!field.includes(inviteEvent.id)) return;
            if (field.endsWith('.partySize')) serverErrors[`party-${index}`] = 'partyError';
            else serverErrors[`attendance-${index}`] = 'attendanceError';
          });
        }
        if (Object.keys(serverErrors).length && !draft.submissionState) {
          handledValidation = true;
          setErrors(serverErrors);
          setChecklist(serverErrors);
          window.requestAnimationFrame(() => focusInView(summaryRef.current));
        }
      }
      let nextState: SubmitState;
      if (error instanceof ApiFailure && error.code === 'idempotency_conflict') nextState = 'conflict';
      else if (error instanceof ApiFailure && error.code === 'closed') nextState = 'closed';
      else if (error instanceof ApiFailure && error.code === 'preview') nextState = 'preview';
      else if (error instanceof ApiFailure && error.code === 'not_configured') nextState = 'unavailable';
      else if (handledValidation) nextState = 'idle';
      else if (error instanceof ApiFailure && error.code === 'submission_failed') nextState = 'failed';
      else nextState = 'unconfirmed';
      // A definite rejection of this retry cannot tell us whether an earlier
      // uncertain attempt arrived. Keep that earlier response intact.
      const nextSubmissionState = nextState === 'unconfirmed' || nextState === 'conflict'
        ? nextState
        : draft.submissionState;
      const recoveredDraft: SavedRsvpDraft = {
        responseId: submittedResponse.responseId,
        inviteeName: submittedResponse.inviteeName,
        message: submittedResponse.message,
        responses: submittedResponse.responses,
        ...(nextSubmissionState
          ? { submissionLocale, submissionState: nextSubmissionState }
          : {}),
      };
      setDraftState({ draft: recoveredDraft, draftSaved: saveDraft(fingerprint, recoveredDraft) });
      setSubmitState(nextState);
    } finally {
      if (submissionRef.current === controller) submissionRef.current = null;
      sendingRef.current = false;
    }
  };

  // When 7+ is open but empty, its message leads to the box rather than to the first number.
  const focusOpenCount = (event: MouseEvent<HTMLAnchorElement>, field: string) => {
    const box = field.startsWith('party-') ? document.getElementById(`party-size-${field.slice('party-'.length)}`) : null;
    if (!box) return;
    event.preventDefault();
    box.focus();
  };

  // Each step of clearing replaces the button that was pressed, so hand focus on.
  const askToClear = (asking: boolean) => {
    setConfirmingClear(asking);
    window.requestAnimationFrame(() => document.getElementById(asking ? 'rsvp-clear-keep' : 'rsvp-clear')?.focus({ preventScroll: true }));
  };

  const handleClear = () => {
    if (pendingResponse || submitState === 'sending') return;
    clearDraft(fingerprint);
    setDraftState({ draft: freshDraft(invitation, null), draftSaved: null });
    setErrors({});
    setChecklist({});
    setConfirmingClear(false);
    setConfirmedParties({});
    window.requestAnimationFrame(() => focusInView(document.getElementById('invitee-name')));
    setSubmitState((current) => current === 'closed' || current === 'preview' ? current : 'idle');
  };

  const handleAnotherGuest = () => {
    clearRsvpReceipt(fingerprint);
    clearDraft(fingerprint);
    setConfirmedResponse(null);
    setStartingAnotherGuest(false);
    setConfirmedParties({});
    setChecklist({});
    setConfirmingClear(false);
    setDraftState({ draft: freshDraft(invitation, null), draftSaved: null });
    setErrors({});
    setSubmitState('idle');
    window.requestAnimationFrame(() => focusInView(document.getElementById('invitee-name')));
  };

  const statusMessage = submitState === 'success'
    ? t.success
    : submitState === 'duplicate'
      ? t.duplicate
      : submitState === 'failed'
        ? t.failed
        : submitState === 'offline'
          ? pendingResponse ? t.offlinePending : t.offline
          : submitState === 'unconfirmed'
          ? experience.unconfirmed
          : submitState === 'conflict'
            ? experience.conflict
            : submitState === 'closed' || submitState === 'preview' || submitState === 'unavailable'
              ? experience[submitState]
              : '';

  const errorTarget = (field: string): string => {
    if (field === 'inviteeName') return 'invitee-name';
    if (field === 'message') return 'guest-message';
    if (field.startsWith('attendance-')) return `${field}-yes`;
    if (field.startsWith('party-check-')) return field;
    if (field.startsWith('party-')) {
      const index = Number(field.slice('party-'.length));
      return partyTarget(index, draft.responses[index]?.partySize ?? '');
    }
    return 'rsvp-title';
  };

  // With two days on the form, each message says which day it is about.
  const errorDay = (field: string): string => {
    const inviteEvent = invitation.events.length > 1 ? invitation.events[Number(field.slice(field.lastIndexOf('-') + 1))] : undefined;
    return inviteEvent ? `${localized(inviteEvent.dateLabel, locale)}: ` : '';
  };
  const hasAnswers = Boolean(draft.inviteeName || draft.message || draft.responses.some((answer) => answer.attendance));

  if (confirmedResponse) {
    return (
      <section id="rsvp" className="rsvp-section" aria-labelledby="rsvp-title">
        <RsvpConfirmation
          invitation={invitation}
          locale={locale}
          response={confirmedResponse.response}
          duplicate={confirmedResponse.duplicate}
          restored={confirmedResponse.restored}
          receiptSaved={confirmedResponse.saved}
        />
        {invitation.rsvpStatus === 'open' ? (
          <div className="rsvp-new-guest">
            <button ref={anotherGuestRef} className="button button-text" type="button" onClick={() => setStartingAnotherGuest(!startingAnotherGuest)} aria-expanded={startingAnotherGuest} aria-controls="another-guest-details">{experience.anotherGuest}</button>
              <div id="another-guest-details" role="group" aria-label={experience.anotherGuest} hidden={!startingAnotherGuest}>
                <p>{experience.anotherGuestBody}</p>
                <div className="form-actions">
                  <button className="button button-secondary" type="button" onClick={handleAnotherGuest}>{experience.startAnotherGuest}</button>
                  <button className="button button-text" type="button" onClick={() => { setStartingAnotherGuest(false); anotherGuestRef.current?.focus(); }}>{experience.cancel}</button>
                </div>
              </div>
          </div>
        ) : null}
      </section>
    );
  }

  return (
    <section id="rsvp" className="rsvp-section" aria-labelledby="rsvp-title">
      <div className="section-heading">
        <h2 id="rsvp-title" tabIndex={-1}>{t.rsvpTitle}</h2>
        <p>{localized(invitation.rsvpDeadline, locale)}</p>
      </div>
      {invitation.rsvpStatus !== 'closed' ? <p className="rsvp-family-note">{t.onePerFamily}</p> : null}

      {invitation.rsvpStatus === 'preview' ? (
        <div className="status-callout status-callout--preview" role="status">
          <span aria-hidden="true">i</span>
          <div><strong>{t.previewTitle}</strong><p>{t.previewBody}</p></div>
        </div>
      ) : null}
      {invitation.rsvpStatus === 'closed' ? (
        <div className="status-callout" role="status">
          <span aria-hidden="true">i</span>
          <div><strong>{t.closedTitle}</strong><p>{t.closedBody}</p></div>
        </div>
      ) : null}

      <form className="rsvp-form" onSubmit={handleSubmit} noValidate>
        {Object.keys(checklist).length ? (
          <div ref={summaryRef} className="error-summary" role="alert" tabIndex={-1}>
            <strong>{t.review}</strong>
            <ul>
              {Object.entries(checklist).map(([field, message]) => errors[field] ? (
                <li key={field}><a href={`#${errorTarget(field)}`} onClick={(event) => focusOpenCount(event, field)}>{errorDay(field)}{t[errors[field]]}</a></li>
              ) : (
                <li key={field} className="is-solved"><span className="visually-hidden">{t.solved} </span>{errorDay(field)}{t[message]}</li>
              ))}
            </ul>
          </div>
        ) : null}

        <fieldset disabled={formDisabled}>
          <div className="form-field">
            <label htmlFor="invitee-name">{t.name}</label>
            <span id="invitee-name-help" className="field-help">{t.nameHelp}</span>
            <input
              id="invitee-name"
              name="inviteeName"
              value={draft.inviteeName}
              maxLength={100}
              autoComplete="name"
              aria-invalid={Boolean(errors.inviteeName)}
              aria-describedby={`invitee-name-help${errors.inviteeName ? ' invitee-name-error' : ''}`}
              onChange={(event) => {
                updateDraft({ ...draft, inviteeName: event.target.value });
                clearErrors('inviteeName');
              }}
            />
            {errors.inviteeName ? <span id="invitee-name-error" className="field-error">{t[errors.inviteeName]}</span> : null}
          </div>

          {invitation.events.map((inviteEvent, index) => {
            const answer = draft.responses[index];
            const attendanceError = errors[`attendance-${index}`];
            const partyError = errors[`party-${index}`];
            const partyCheckError = errors[`party-check-${index}`];
            return (
              <fieldset className="attendance-card" key={inviteEvent.id}>
                <legend>
                  <span>{localized(inviteEvent.dateLabel, locale)}</span>
                  <span>{localized(inviteEvent.title, locale)}</span>
                  {t.attendanceQuestion}
                </legend>
                {inviteEvent.segments.length > 1 ? <p className="field-help">{t.oneAnswer}</p> : null}
                <div className="attendance-choices">
                <label className="radio-option">
                  <input
                    id={`attendance-${index}-yes`}
                    type="radio"
                    name={`attendance-${index}`}
                    value="attending"
                    checked={answer?.attendance === 'attending'}
                    aria-invalid={Boolean(attendanceError)}
                    aria-describedby={attendanceError ? `attendance-error-${index}` : undefined}
                    onChange={(event) => updateAnswer(inviteEvent.id, 'attendance', event.target.value)}
                  />
                  <span>{t.attending}</span>
                </label>
                <label className="radio-option">
                  <input
                    id={`attendance-${index}-no`}
                    type="radio"
                    name={`attendance-${index}`}
                    value="not-attending"
                    checked={answer?.attendance === 'not-attending'}
                    aria-invalid={Boolean(attendanceError)}
                    aria-describedby={attendanceError ? `attendance-error-${index}` : undefined}
                    onChange={(event) => updateAnswer(inviteEvent.id, 'attendance', event.target.value)}
                  />
                  <span>{t.declining}</span>
                </label>
                </div>
                {attendanceError ? <span id={`attendance-error-${index}`} className="field-error">{t[attendanceError]}</span> : null}
                {answer?.attendance === 'attending' ? (
                  <div className="form-field form-field--party">
                    <PartyPicker
                      index={index}
                      locale={locale}
                      value={answer.partySize}
                      confirmed={pendingResponse || confirmedParties[inviteEvent.id] === answer.partySize}
                      invalid={Boolean(partyError)}
                      errorId={partyError ? `party-error-${index}` : undefined}
                      checkInvalid={Boolean(partyCheckError)}
                      checkErrorId={partyCheckError ? `party-check-error-${index}` : undefined}
                      onChange={(value) => updateAnswer(inviteEvent.id, 'partySize', value)}
                      onConfirm={(confirmed) => {
                        setConfirmedParties((current) => ({ ...current, [inviteEvent.id]: confirmed ? answer.partySize : '' }));
                        clearErrors(`party-check-${index}`);
                      }}
                    />
                    {partyError ? <span id={`party-error-${index}`} className="field-error">{t[partyError]}</span> : null}
                    {partyCheckError ? <span id={`party-check-error-${index}`} className="field-error">{t[partyCheckError]}</span> : null}
                  </div>
                ) : null}
              </fieldset>
            );
          })}

          <div className="form-field">
            <label htmlFor="guest-message">{t.message}</label>
            <textarea
              id="guest-message"
              name="message"
              rows={5}
              maxLength={500}
              value={draft.message}
              aria-invalid={Boolean(errors.message)}
              aria-describedby={errors.message ? 'guest-message-error' : undefined}
              onChange={(event) => {
                updateDraft({ ...draft, message: event.target.value });
                clearErrors('message');
              }}
            />
            <span className="character-count">{draft.message.length}/500 &middot; {t.characters}</span>
            {errors.message ? <span id="guest-message-error" className="field-error">{t[errors.message]}</span> : null}
          </div>
        </fieldset>

        <p className="visually-hidden" role="status">{submitState === 'sending' ? slowSending ? t.stillSending : t.sending : ''}</p>
        {statusMessage ? (
          <div className={`submission-status submission-status--${submitState}`} role="status" aria-live="polite">
            {statusMessage}
          </div>
        ) : null}

        <div className="form-actions">
          <button className="button button-primary" type="submit" disabled={submitDisabled}>
            {submitState === 'sending' ? slowSending ? t.stillSending : t.sending : t.send}
          </button>
        </div>
        {draftSaved !== null ? <p className="form-note" role={draftSaved ? undefined : 'status'}>{pendingResponse
          ? draftSaved ? experience.pendingSaved : experience.pendingNotSaved
          : draftSaved ? t.saved : t.draftNotSaved}</p> : null}
        <p className="form-note">{t.privacy}</p>
        {/* Well away from Send, and it asks first: one slip should not empty the form. */}
        {hasAnswers && !pendingResponse && submitState !== 'sending' ? (
          <div className="rsvp-clear" role="group" aria-label={t.clear}>
            {confirmingClear ? <>
              <p>{t.clearConfirm}</p>
              <button className="button button-secondary" type="button" onClick={handleClear}>{t.clearYes}</button>
              <button className="button button-text" type="button" id="rsvp-clear-keep" onClick={() => askToClear(false)}>{t.clearNo}</button>
            </> : <button className="button button-text" type="button" id="rsvp-clear" onClick={() => askToClear(true)}>{t.clear}</button>}
          </div>
        ) : null}
      </form>
    </section>
  );
}
