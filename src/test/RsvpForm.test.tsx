import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import * as api from '../api';
import { RsvpForm } from '../components/RsvpForm';
import { invitationForClass } from '../invitations';
import { clearSavedGuestData, readDraft, readRsvpDraftState, readRsvpReceipt, readRsvpReceiptState, saveDraft, saveRsvpReceipt, type SavedRsvpReceipt } from '../storage';
import type { Invitation, Locale } from '../types';
import { invitationWith } from './fixtures';

describe('RSVP preview mode', () => {
  it('shows the complete form while preventing a fake submission', () => {
    render(
      <RsvpForm
        invitation={invitationWith()}
        accessCredential={{ kind: 'class-code', value: 'ALPHA123' }}
        fingerprint="preview-fingerprint"
        locale="en"
      />,
    );
    expect(screen.getByText('RSVP preview')).toBeTruthy();
    expect(screen.getByText('Will you attend this celebration?')).toBeTruthy();
    expect(screen.getByLabelText('Your name').closest('fieldset')?.disabled).toBe(true);
    expect((screen.getByRole('button', { name: 'Send RSVP' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('asks the attendance question separately for each invited celebration', () => {
    render(
      <RsvpForm
        invitation={invitationWith(2)}
        accessCredential={{ kind: 'class-code', value: 'ALPHA123' }}
        fingerprint="both-days-fingerprint"
        locale="en"
      />,
    );
    expect(screen.getAllByText('Will you attend this celebration?')).toHaveLength(2);
    expect(screen.getByText('Saturday, 21 August 2027')).toBeTruthy();
    expect(screen.getByText('Sunday, 22 August 2027')).toBeTruthy();
  });

  it('describes a reception-only response without mentioning Nikah', () => {
    const { container } = render(
      <RsvpForm
        invitation={invitationForClass('economy', 'bride')}
        accessCredential={{ kind: 'class-code', value: 'ECHO1234' }}
        fingerprint="bride-reception-fingerprint"
        locale="en"
      />,
    );

    expect(screen.getByText('Wedding Reception')).toBeTruthy();
    expect(container.textContent).not.toMatch(/nikah/i);
  });

  it('shows linked validation errors before any open RSVP request is sent', () => {
    const invitation = invitationWith(1, 'open');
    render(
      <RsvpForm
        invitation={invitation}
        accessCredential={{ kind: 'class-code', value: 'ALPHA123' }}
        fingerprint="open-fingerprint"
        locale="en"
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Send RSVP' }));
    expect(screen.getByRole('alert').textContent).toContain('Enter your name.');
    expect(screen.getByRole('link', { name: 'Enter your name.' }).getAttribute('href')).toBe('#invitee-name');
    expect(screen.getByRole('link', { name: 'Please choose yes or no.' }).getAttribute('href')).toBe('#attendance-0-yes');
  });
});

function openForm(invitation = invitationWith(1, 'open'), locale: Locale = 'en') {
  return render(
    <RsvpForm
      invitation={invitation}
      accessCredential={{ kind: 'class-code', value: 'ALPHA123' }}
      fingerprint="confirmation-fingerprint"
      locale={locale}
    />,
  );
}

function completeResponse(attendance: Array<'attending' | 'not-attending'>, locale: Locale = 'en') {
  fireEvent.change(screen.getByLabelText(locale === 'en' ? 'Your name' : 'Nama anda'), { target: { value: 'Aminah Rahman' } });
  attendance.forEach((value, index) => {
    fireEvent.click(document.getElementById(`attendance-${index}-${value === 'attending' ? 'yes' : 'no'}`)!);
    if (value === 'attending') {
      fireEvent.click(document.getElementById(`party-${index}-${index + 2}`)!);
    }
  });
}

describe('RSVP flight confirmation', () => {
  it('replaces an attending form with submitted guest, event and venue details after a verified receipt', async () => {
    const submit = vi.spyOn(api, 'submitRsvp').mockResolvedValue({ ok: true, duplicate: false });
    const invitation = invitationWith(1, 'open');
    openForm(invitation);
    completeResponse(['attending']);
    fireEvent.click(screen.getByRole('button', { name: 'Send RSVP' }));

    const heading = await screen.findByRole('heading', { name: 'Your seat is confirmed' });
    expect(document.activeElement).toBe(heading);
    expect(screen.getByRole('status').textContent).toContain('We look forward to having you on board');
    expect(screen.queryByLabelText('Your name')).toBeNull();
    expect(screen.getByText('Aminah Rahman')).toBeTruthy();
    expect(screen.getByText('AN2208')).toBeTruthy();
    expect(screen.queryByText('AN2108')).toBeNull();
    expect(screen.getByText('Sunday, 22 August 2027')).toBeTruthy();
    expect(screen.getByText('12:00-16:00')).toBeTruthy();
    expect(screen.getByText('Economy')).toBeTruthy();
    expect(screen.getByText('Crowne Plaza at Changi Airport')).toBeTruthy();
    expect(screen.getByText('Chengal Ballroom · Terminal 3')).toBeTruthy();
    expect(screen.getByText('Number attending, including you:').textContent).toContain('2');
    expect(readDraft('confirmation-fingerprint')).toBeNull();
    expect(submit.mock.calls[0][2].responseId).toMatch(/^[0-9a-f-]{36}$/i);
    expect(screen.getByRole('link', { name: 'Add to calendar' }).getAttribute('href'))
      .toBe('/calendar/aleem-nurulain-day22-en.ics');
  });

  it('confirms both invited events and keeps their party sizes distinct', async () => {
    vi.spyOn(api, 'submitRsvp').mockResolvedValue({ ok: true, duplicate: false });
    openForm(invitationWith(2, 'open'));
    completeResponse(['attending', 'attending']);
    fireEvent.click(screen.getByRole('button', { name: 'Send RSVP' }));

    await screen.findByRole('heading', { name: 'Your seat is confirmed' });
    const events = screen.getAllByRole('article');
    expect(events).toHaveLength(2);
    expect(within(events[0]).getByText('Number attending, including you:').textContent).toContain('2');
    expect(within(events[1]).getByText('Number attending, including you:').textContent).toContain('3');
    expect(screen.getAllByRole('link', { name: 'Add to calendar' }).map((link) => link.getAttribute('href')))
      .toEqual(['/calendar/aleem-nurulain-day21-full-en.ics', '/calendar/aleem-nurulain-day22-en.ics']);
  });

  it('shows a warm successful decline with no calendar actions or party size', async () => {
    vi.spyOn(api, 'submitRsvp').mockResolvedValue({ ok: true, duplicate: false });
    const { container } = openForm(invitationWith(2, 'open'));
    completeResponse(['not-attending', 'not-attending']);
    fireEvent.click(screen.getByRole('button', { name: 'Send RSVP' }));

    await screen.findByRole('heading', { name: "We'll miss having you on board" });
    expect(screen.getByRole('status').textContent).toContain('Thank you for responding');
    expect(screen.getAllByText('Unable to attend')).toHaveLength(2);
    expect(screen.queryByRole('link', { name: 'Add to calendar' })).toBeNull();
    expect(screen.queryByText('Number attending, including you:')).toBeNull();
    expect(container.querySelector('.submission-status--failed')).toBeNull();
    expect(readDraft('confirmation-fingerprint')).toBeNull();
  });

  it('shows mixed attendance by event and adds only the attended event to the calendar', async () => {
    vi.spyOn(api, 'submitRsvp').mockResolvedValue({ ok: true, duplicate: true });
    const invitation = invitationWith(2, 'open');
    openForm(invitation);
    completeResponse(['attending', 'not-attending']);
    fireEvent.click(screen.getByRole('button', { name: 'Send RSVP' }));

    await screen.findByRole('heading', { name: 'Your itinerary is confirmed' });
    const events = screen.getAllByRole('article');
    expect(within(events[0]).getByText('Attending')).toBeTruthy();
    expect(within(events[1]).getByText('Unable to attend')).toBeTruthy();
    expect(within(events[1]).queryByRole('link', { name: 'Add to calendar' })).toBeNull();
    expect(screen.getByText('This RSVP was already received. No duplicate response was created.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Add to calendar' }).getAttribute('href'))
      .toBe('/calendar/aleem-nurulain-day21-full-en.ics');
    expect(readDraft('confirmation-fingerprint')).toBeNull();
  });

  it('retains bride reception scope and translates a duplicate-confirmed response into Malay', async () => {
    vi.spyOn(api, 'submitRsvp').mockResolvedValue({ ok: true, duplicate: true });
    const invitation: Invitation = { ...invitationForClass('economy', 'bride'), rsvpStatus: 'open' };
    const { container } = openForm(invitation, 'ms');
    completeResponse(['attending'], 'ms');
    fireEvent.click(screen.getByRole('button', { name: 'Hantar RSVP' }));

    await screen.findByRole('heading', { name: 'Tempat anda telah disahkan' });
    expect(screen.getByText('Resepsi Perkahwinan')).toBeTruthy();
    expect(screen.getByText('AN2108')).toBeTruthy();
    expect(screen.queryByText('AN2208')).toBeNull();
    expect(container.textContent).not.toMatch(/nikah/i);
    expect(screen.getByText('Kelas Pertama')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Tambah ke kalendar' }).getAttribute('href'))
      .toBe('/calendar/aleem-nurulain-day21-reception-single-day-ms.ics');
    expect(screen.getByText('RSVP ini telah diterima sebelum ini. Tiada jawapan pendua direkodkan.')).toBeTruthy();
  });

  it('waits for receipt, blocks parallel submits and confirms the submitted snapshot when locale changes', async () => {
    let receive!: (receipt: Awaited<ReturnType<typeof api.submitRsvp>>) => void;
    const submit = vi.spyOn(api, 'submitRsvp').mockImplementation(() => new Promise((resolve) => { receive = resolve; }));
    const invitation = invitationWith(1, 'open');
    const { container, rerender } = openForm(invitation);
    completeResponse(['attending']);
    const originalId = readDraft('confirmation-fingerprint')?.responseId;
    fireEvent.submit(container.querySelector('form')!);
    fireEvent.submit(container.querySelector('form')!);
    expect(submit).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('heading', { name: 'Your seat is confirmed' })).toBeNull();
    expect(readRsvpReceipt('confirmation-fingerprint')).toBeNull();
    expect(readDraft('confirmation-fingerprint')?.responseId).toBe(originalId);
    rerender(<RsvpForm invitation={invitation} accessCredential={{ kind: 'class-code', value: 'ALPHA123' }} fingerprint="confirmation-fingerprint" locale="ms" />);
    await act(async () => receive({ ok: true, duplicate: false }));

    expect(screen.getByRole('heading', { name: 'Tempat anda telah disahkan' })).toBeTruthy();
    expect(screen.getByText('Aminah Rahman')).toBeTruthy();
    expect(submit.mock.calls[0][1]).toBe('en');
    expect(submit.mock.calls[0][2].responseId).toBe(originalId);
    expect(readDraft('confirmation-fingerprint')).toBeNull();
  });

  it('preserves answers and response ID after an unconfirmed attempt and accepts a duplicate on retry', async () => {
    const submit = vi.spyOn(api, 'submitRsvp')
      .mockRejectedValueOnce(new api.ApiFailure(0, 'unconfirmed'))
      .mockResolvedValueOnce({ ok: true, duplicate: true });
    openForm();
    completeResponse(['attending']);
    const saved = readDraft('confirmation-fingerprint');
    fireEvent.click(screen.getByRole('button', { name: 'Send RSVP' }));

    await screen.findByText(/We could not confirm whether your RSVP reached us/);
    expect(screen.queryByRole('heading', { name: 'Your seat is confirmed' })).toBeNull();
    expect(readDraft('confirmation-fingerprint')).toEqual({ ...saved, submissionLocale: 'en', submissionState: 'unconfirmed' });
    expect(screen.getByLabelText('Your name').closest('fieldset')?.disabled).toBe(true);
    expect(screen.queryByRole('button', { name: 'Clear my answers' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Send RSVP' }));
    await screen.findByRole('heading', { name: 'Your seat is confirmed' });
    expect(submit.mock.calls[1][2]).toEqual(submit.mock.calls[0][2]);
    expect(screen.getByText('This RSVP was already received. No duplicate response was created.')).toBeTruthy();
  });

  it('preserves a conflicting response and directs amendments through the original invitation without creating a new submission', async () => {
    const submit = vi.spyOn(api, 'submitRsvp').mockRejectedValue(new api.ApiFailure(422, 'idempotency_conflict'));
    const { unmount } = openForm();
    completeResponse(['attending']);
    const saved = readDraft('confirmation-fingerprint');
    fireEvent.click(screen.getByRole('button', { name: 'Send RSVP' }));

    await screen.findByText(/An earlier RSVP was received with different answers/);
    expect(readDraft('confirmation-fingerprint')).toEqual({ ...saved, submissionLocale: 'en', submissionState: 'conflict' });
    expect(screen.queryByRole('heading', { name: 'Your seat is confirmed' })).toBeNull();
    expect(screen.getByLabelText('Your name').closest('fieldset')?.disabled).toBe(true);
    expect((screen.getByRole('button', { name: 'Send RSVP' }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByRole('button', { name: 'Clear my answers' })).toBeNull();
    fireEvent.change(screen.getByLabelText('Your name'), { target: { value: 'Aminah' } });
    expect(readDraft('confirmation-fingerprint')?.responseId).toBe(saved?.responseId);
    expect(readDraft('confirmation-fingerprint')?.inviteeName).toBe(saved?.inviteeName);
    unmount();
    openForm();
    expect(screen.getByText(/An earlier RSVP was received with different answers/)).toBeTruthy();
    fireEvent.submit(document.querySelector('form')!);
    expect(submit).toHaveBeenCalledTimes(1);
    expect(readRsvpReceipt('confirmation-fingerprint')).toBeNull();
  });

  it('continues showing server field errors without clearing the submitted draft', async () => {
    vi.spyOn(api, 'submitRsvp').mockRejectedValue(new api.ApiFailure(422, 'invalid_fields', ['responses.day22.partySize']));
    openForm();
    completeResponse(['attending']);
    const saved = readDraft('confirmation-fingerprint');
    fireEvent.click(screen.getByRole('button', { name: 'Send RSVP' }));

    const error = await screen.findByRole('alert');
    expect(within(error).getByRole('link', { name: 'Please tell us how many are coming.' }).getAttribute('href')).toBe('#party-0-1');
    expect(readDraft('confirmation-fingerprint')).toEqual(saved);
    expect(screen.getByLabelText('Your name').closest('fieldset')?.disabled).toBe(false);
    expect(screen.queryByRole('heading', { name: 'Your seat is confirmed' })).toBeNull();
  });
});

describe('RSVP recovery and validation', () => {
  it.each([false, true])('preserves the original submission language on retry after switching locale (reopen: %s)', async (reopen) => {
    const submit = vi.spyOn(api, 'submitRsvp')
      .mockRejectedValueOnce(new api.ApiFailure(0, 'unconfirmed'))
      .mockResolvedValueOnce({ ok: true, duplicate: true });
    const invitation = invitationWith(1, 'open');
    const { rerender, unmount } = openForm(invitation);
    completeResponse(['attending']);
    fireEvent.click(screen.getByRole('button', { name: 'Send RSVP' }));
    await screen.findByText(/We could not confirm whether your RSVP reached us/);
    if (reopen) {
      unmount();
      openForm(invitation, 'ms');
    } else {
      rerender(<RsvpForm invitation={invitation} accessCredential={{ kind: 'class-code', value: 'ALPHA123' }} fingerprint="confirmation-fingerprint" locale="ms" />);
    }
    expect(screen.getByLabelText('Nama anda').closest('fieldset')?.disabled).toBe(true);
    expect(screen.queryByRole('button', { name: 'Padam jawapan saya' })).toBeNull();
    fireEvent.change(screen.getByLabelText('Nama anda'), { target: { value: 'Changed answer' } });
    fireEvent.click(screen.getByRole('button', { name: 'Hantar RSVP' }));
    await screen.findByRole('heading', { name: 'Tempat anda telah disahkan' });
    expect(submit.mock.calls.map((call) => call[1])).toEqual(['en', 'en']);
    expect(submit.mock.calls[1][2]).toEqual(submit.mock.calls[0][2]);
  });

  it('ignores corrupt stored answers and allows a fresh response', () => {
    window.localStorage.setItem('our-flight:rsvp:confirmation-fingerprint', JSON.stringify({
      responseId: '123e4567-e89b-42d3-a456-426614174000', inviteeName: 'Guest', message: '', responses: [null],
    }));
    openForm();
    expect((screen.getByLabelText('Your name') as HTMLInputElement).value).toBe('');
    completeResponse(['attending']);
    expect(readDraft('confirmation-fingerprint')?.responses[0].attendance).toBe('attending');
  });

  it('restores answers and the same response ID after leaving and reopening the form', () => {
    const { unmount } = openForm();
    completeResponse(['attending']);
    fireEvent.change(screen.getByLabelText('Message for Aleem & Nurulain (optional)'), { target: { value: 'See you soon!' } });
    const saved = readDraft('confirmation-fingerprint');
    unmount();
    openForm();
    expect((screen.getByLabelText('Your name') as HTMLInputElement).value).toBe('Aminah Rahman');
    expect((document.getElementById('party-0-2') as HTMLInputElement).checked).toBe(true);
    expect(readDraft('confirmation-fingerprint')).toEqual(saved);
  });

  it('clears corrected field errors and removes party errors when declining', () => {
    openForm();
    fireEvent.click(screen.getByRole('button', { name: 'Send RSVP' }));
    fireEvent.change(screen.getByLabelText('Your name'), { target: { value: 'Guest' } });
    expect(screen.queryByRole('link', { name: 'Enter your name.' })).toBeNull();
    fireEvent.click(document.getElementById('attendance-0-yes')!);
    expect(screen.queryByRole('link', { name: 'Please choose yes or no.' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Send RSVP' }));
    expect(screen.getByRole('link', { name: 'Please tell us how many are coming.' })).toBeTruthy();
    fireEvent.click(document.getElementById('attendance-0-no')!);
    // The list stays where it is and ticks the item off, so the page never moves under a finger.
    expect(screen.getByRole('alert').querySelectorAll('li.is-solved')).toHaveLength(1);
    expect(within(screen.getByRole('alert')).queryByRole('link')).toBeNull();
    expect(document.querySelector('.field-error')).toBeNull();
    expect(document.getElementById('party-0-1')).toBeNull();
  });

  it('translates existing errors when the language changes', () => {
    const invitation = invitationWith(1, 'open');
    const { rerender } = openForm(invitation);
    fireEvent.click(screen.getByRole('button', { name: 'Send RSVP' }));
    rerender(<RsvpForm invitation={invitation} accessCredential={{ kind: 'class-code', value: 'ALPHA123' }} fingerprint="confirmation-fingerprint" locale="ms" />);
    expect(screen.queryByText('Enter your name.')).toBeNull();
    expect(screen.getByRole('link', { name: 'Masukkan nama anda.' })).toBeTruthy();
  });

  it('keeps submission usable and explains when browser storage is blocked', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('Full', 'QuotaExceededError'); });
    const submit = vi.spyOn(api, 'submitRsvp').mockResolvedValue({ ok: true, duplicate: false });
    openForm();
    completeResponse(['attending']);
    expect(screen.getByText(/this browser could not save them/)).toBeTruthy();
    expect(screen.queryByText(/unfinished response is saved on this device/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Send RSVP' }));
    await screen.findByRole('heading', { name: 'Your seat is confirmed' });
    expect(submit.mock.calls[0][2].inviteeName).toBe('Aminah Rahman');
    expect(screen.getByText(/could not save the confirmation for your next visit/)).toBeTruthy();
    expect(readRsvpReceiptState('confirmation-fingerprint')?.persisted).toBe(false);
  });

  it('aborts a departed form and prevents its late receipt from erasing a newer draft', async () => {
    let receive!: (receipt: Awaited<ReturnType<typeof api.submitRsvp>>) => void;
    const submit = vi.spyOn(api, 'submitRsvp').mockImplementation(() => new Promise((resolve) => { receive = resolve; }));
    const { unmount } = openForm();
    completeResponse(['attending']);
    fireEvent.click(screen.getByRole('button', { name: 'Send RSVP' }));
    const oldDraft = readDraft('confirmation-fingerprint')!;
    unmount();
    expect(submit.mock.calls[0][3]?.aborted).toBe(true);
    const newerDraft = { ...oldDraft, inviteeName: 'Newer answer' };
    saveDraft('confirmation-fingerprint', newerDraft);
    await act(async () => receive({ ok: true, duplicate: false }));
    expect(readDraft('confirmation-fingerprint')).toEqual(newerDraft);
  });
});

describe('RSVP return visits', () => {
  const savedReceipt: SavedRsvpReceipt = {
    version: 1,
    responseId: '123e4567-e89b-42d3-a456-426614174000',
    confirmedAt: '2026-09-27T00:00:00.000Z',
    responses: [{ eventId: 'day22', attendance: 'attending', partySize: '2' }],
  };

  it('retains uncertain answers and retry identity through remount with blocked storage', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new DOMException('Blocked', 'SecurityError'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('Blocked', 'SecurityError'); });
    const submit = vi.spyOn(api, 'submitRsvp')
      .mockRejectedValueOnce(new api.ApiFailure(0, 'unconfirmed'))
      .mockResolvedValueOnce({ ok: true, duplicate: true });
    const { unmount } = openForm();
    completeResponse(['attending']);
    fireEvent.click(screen.getByRole('button', { name: 'Send RSVP' }));
    await screen.findByText(/We could not confirm whether your RSVP reached us/);
    const firstAttempt = readRsvpDraftState('confirmation-fingerprint');
    expect(firstAttempt?.persisted).toBe(false);
    unmount();
    openForm(invitationWith(1, 'open'), 'ms');
    expect((screen.getByLabelText('Nama anda') as HTMLInputElement).value).toBe('Aminah Rahman');
    expect(screen.getByLabelText('Nama anda').closest('fieldset')?.disabled).toBe(true);
    expect(screen.getByText(/Pelayar ini tidak dapat menyimpan jawapan yang cuba dihantar/)).toBeTruthy();
    expect(screen.queryByText(/Jawapan yang cuba dihantar disimpan pada peranti ini/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Hantar RSVP' }));
    await screen.findByRole('heading', { name: 'Tempat anda telah disahkan' });
    expect(submit.mock.calls[1][2]).toEqual(submit.mock.calls[0][2]);
    expect(submit.mock.calls.map((call) => call[1])).toEqual(['en', 'en']);
    expect(readDraft('confirmation-fingerprint')).toBeNull();
  });

  it('restores a volatile verified receipt on the same visit without promising future persistence, and forgets it explicitly', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new DOMException('Blocked', 'SecurityError'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('Blocked', 'SecurityError'); });
    const submit = vi.spyOn(api, 'submitRsvp').mockResolvedValue({ ok: true, duplicate: false });
    const first = openForm();
    completeResponse(['attending']);
    fireEvent.click(screen.getByRole('button', { name: 'Send RSVP' }));
    await screen.findByRole('heading', { name: 'Your seat is confirmed' });
    first.unmount();
    const second = openForm();
    expect(screen.getByRole('heading', { name: /your RSVP is in/i })).toBeTruthy();
    expect(screen.getByText(/could not save the confirmation for your next visit/)).toBeTruthy();
    expect(screen.queryByText(/A confirmation is saved on this device/)).toBeNull();
    expect(screen.queryByText(/Your name and confirmation are saved/)).toBeNull();
    expect(screen.queryByLabelText('Your name')).toBeNull();
    expect(screen.getByText('Aminah Rahman')).toBeTruthy();
    expect(readRsvpReceipt('confirmation-fingerprint')?.guestName).toBe('Aminah Rahman');
    expect(submit).toHaveBeenCalledTimes(1);
    second.unmount();
    clearSavedGuestData();
    openForm();
    expect(screen.queryByRole('heading', { name: /your RSVP is in/i })).toBeNull();
    expect((screen.getByLabelText('Your name') as HTMLInputElement).value).toBe('');
  });

  it('remembers the verified guest name after remount without saving the message or moving focus away from the return overview', async () => {
    const submit = vi.spyOn(api, 'submitRsvp').mockResolvedValue({ ok: true, duplicate: false });
    const onReceiptChange = vi.fn();
    const invitation = invitationWith(1, 'open');
    const props = { invitation, accessCredential: { kind: 'class-code' as const, value: 'ALPHA123' }, fingerprint: 'confirmation-fingerprint', locale: 'en' as const, onReceiptChange };
    const { unmount } = render(<RsvpForm {...props} />);
    completeResponse(['attending']);
    fireEvent.change(screen.getByLabelText('Your name'), { target: { value: '  Aminah Rahman  ' } });
    expect(readRsvpReceipt('confirmation-fingerprint')).toBeNull();
    expect(onReceiptChange).toHaveBeenLastCalledWith(null);
    fireEvent.change(screen.getByLabelText('Message for Aleem & Nurulain (optional)'), { target: { value: 'Private personal message' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send RSVP' }));
    await screen.findByRole('heading', { name: 'Your seat is confirmed' });
    const receipt = readRsvpReceipt('confirmation-fingerprint', ['day22']);
    expect(receipt?.responses).toEqual(savedReceipt.responses);
    expect(receipt?.confirmedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(receipt?.version).toBe(2);
    expect(receipt?.guestName).toBe('Aminah Rahman');
    expect(JSON.stringify(receipt)).not.toMatch(/Private personal message|inviteeName|message/);
    expect(readDraft('confirmation-fingerprint')).toBeNull();
    expect(onReceiptChange).toHaveBeenLastCalledWith(receipt);
    unmount();
    render(<RsvpForm {...props} />);
    const heading = screen.getByRole('heading', { name: /your RSVP is in/i });
    expect(document.activeElement).not.toBe(heading);
    expect(screen.getByText(/Not you\? This device was used for an earlier RSVP/)).toBeTruthy();
    expect(screen.queryByLabelText('Your name')).toBeNull();
    expect(screen.getByText('Aminah Rahman')).toBeTruthy();
    expect(screen.getByText(/Your name and confirmation are saved on this device/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Send RSVP' })).toBeNull();
    expect(screen.getByText('Number attending, including you:').textContent).toContain('2');
    expect(submit).toHaveBeenCalledTimes(1);
  });

  it.each([
    new api.ApiFailure(410, 'closed'),
    new api.ApiFailure(409, 'preview'),
    new api.ApiFailure(0, 'submission_failed'),
    new api.ApiFailure(422, 'invalid_fields', ['responses.day22.partySize']),
  ])('preserves an earlier uncertain attempt even if a later retry is rejected: %j', async (retryError) => {
    const submit = vi.spyOn(api, 'submitRsvp')
      .mockRejectedValueOnce(new api.ApiFailure(0, 'unconfirmed'))
      .mockRejectedValueOnce(retryError);
    const { unmount } = openForm();
    completeResponse(['attending']);
    fireEvent.click(screen.getByRole('button', { name: 'Send RSVP' }));
    await screen.findByText(/We could not confirm whether your RSVP reached us/);
    const uncertain = readDraft('confirmation-fingerprint');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Send RSVP' })); });
    expect(submit).toHaveBeenCalledTimes(2);
    expect(readDraft('confirmation-fingerprint')).toEqual(uncertain);
    expect(screen.getByLabelText('Your name').closest('fieldset')?.disabled).toBe(true);
    expect(screen.queryByRole('button', { name: 'Clear my answers' })).toBeNull();
    unmount();
    openForm();
    expect(screen.getByText(/We could not confirm whether your RSVP reached us/)).toBeTruthy();
    expect(readDraft('confirmation-fingerprint')).toEqual(uncertain);
  });

  it('requires an explicit separate-guest action to replace a device confirmation with a fresh form', () => {
    const namedReceipt: SavedRsvpReceipt = { ...savedReceipt, version: 2, guestName: 'Aminah Rahman' };
    saveRsvpReceipt('confirmation-fingerprint', namedReceipt);
    const onReceiptChange = vi.fn();
    render(<RsvpForm invitation={invitationWith(1, 'open')} accessCredential={{ kind: 'class-code', value: 'ALPHA123' }} fingerprint="confirmation-fingerprint" locale="en" onReceiptChange={onReceiptChange} />);
    expect(onReceiptChange).toHaveBeenLastCalledWith(namedReceipt);
    expect(screen.getByText('Aminah Rahman')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'RSVP for someone else' }));
    expect(screen.queryByLabelText('Your name')).toBeNull();
    expect(screen.getByText(/It does not change the answer above/)).toBeTruthy();
    expect(readRsvpReceipt('confirmation-fingerprint')).toEqual(namedReceipt);
    fireEvent.click(screen.getByRole('button', { name: 'Keep this confirmation' }));
    expect(readRsvpReceipt('confirmation-fingerprint')).toEqual(namedReceipt);
    fireEvent.click(screen.getByRole('button', { name: 'RSVP for someone else' }));
    fireEvent.click(screen.getByRole('button', { name: 'Start a separate RSVP' }));
    expect((screen.getByLabelText('Your name') as HTMLInputElement).value).toBe('');
    expect(readRsvpReceipt('confirmation-fingerprint')).toBeNull();
    expect(screen.queryByText('Aminah Rahman')).toBeNull();
    expect(onReceiptChange).toHaveBeenLastCalledWith(null);
    fireEvent.change(screen.getByLabelText('Your name'), { target: { value: 'Another guest' } });
    expect(readDraft('confirmation-fingerprint')?.responseId).not.toBe(savedReceipt.responseId);
  });

  it('keeps a stored receipt useful when RSVP has closed, with no option to start another response', () => {
    saveRsvpReceipt('confirmation-fingerprint', savedReceipt);
    openForm(invitationWith(1, 'closed'), 'ms');
    expect(screen.getByRole('heading', { name: 'RSVP anda telah diterima' })).toBeTruthy();
    expect(screen.getByText(/Balas sahaja mesej jemputan kami/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'RSVP untuk orang lain' })).toBeNull();
    expect(screen.queryByText('Nama anda')).toBeNull();
    expect(screen.getByText(/Pengesahan disimpan pada peranti ini/)).toBeTruthy();
  });

  it('restores a named disk receipt with bilingual privacy copy and passes the verified name to its parent', () => {
    window.localStorage.setItem('our-flight:receipt:confirmation-fingerprint', JSON.stringify({ ...savedReceipt, version: 2, guestName: '  Nur Aisyah  ' }));
    const onReceiptChange = vi.fn();
    const props = {
      invitation: invitationWith(1, 'open'),
      accessCredential: { kind: 'class-code' as const, value: 'ALPHA123' },
      fingerprint: 'confirmation-fingerprint',
      onReceiptChange,
    };
    const { rerender } = render(<RsvpForm {...props} locale="en" />);
    expect(screen.getByText('Nur Aisyah')).toBeTruthy();
    expect(onReceiptChange).toHaveBeenLastCalledWith({ ...savedReceipt, version: 2, guestName: 'Nur Aisyah' });
    rerender(<RsvpForm {...props} locale="ms" />);
    expect(screen.getByText('Nur Aisyah')).toBeTruthy();
    expect(screen.getByText(/Nama dan pengesahan anda disimpan/)).toBeTruthy();
    expect(screen.queryByLabelText('Nama anda')).toBeNull();
  });

  it('keeps an old v1 receipt confirmed without assigning a name from an unrelated draft', () => {
    window.localStorage.setItem('our-flight:receipt:confirmation-fingerprint', JSON.stringify(savedReceipt));
    saveDraft('different-fingerprint', { responseId: savedReceipt.responseId, inviteeName: 'Unrelated guest', message: '', responses: savedReceipt.responses });
    const onReceiptChange = vi.fn();
    render(<RsvpForm invitation={invitationWith(1, 'open')} accessCredential={{ kind: 'class-code', value: 'ALPHA123' }} fingerprint="confirmation-fingerprint" locale="en" onReceiptChange={onReceiptChange} />);
    expect(screen.getByRole('heading', { name: /your RSVP is in/i })).toBeTruthy();
    expect(screen.queryByText('Unrelated guest')).toBeNull();
    expect(screen.queryByText('Your name')).toBeNull();
    expect(onReceiptChange).toHaveBeenLastCalledWith(savedReceipt);
  });

  it('does not treat a receipt for a different event set as this invitation’s confirmation', () => {
    saveRsvpReceipt('confirmation-fingerprint', savedReceipt);
    openForm(invitationWith(2, 'open'));
    expect(screen.queryByRole('heading', { name: /your RSVP is in/i })).toBeNull();
    expect(screen.getByLabelText('Your name')).toBeTruthy();
  });

  it.each([
    { code: 'closed', status: 410, message: /Online RSVP has closed/, disabled: true },
    { code: 'preview', status: 409, message: /RSVP is not open yet/, disabled: true },
    { code: 'not_configured', status: 503, message: /Online RSVP is temporarily unavailable/, disabled: false },
  ])('explains a $code response instead of suggesting a connection problem', async ({ code, status, message, disabled }) => {
    vi.spyOn(api, 'submitRsvp').mockRejectedValue(new api.ApiFailure(status, code));
    openForm();
    completeResponse(['attending']);
    fireEvent.click(screen.getByRole('button', { name: 'Send RSVP' }));
    await screen.findByText(message);
    expect(screen.queryByText(/Check your connection/)).toBeNull();
    expect((screen.getByRole('button', { name: 'Send RSVP' }) as HTMLButtonElement).disabled).toBe(disabled);
    expect((screen.getByLabelText('Your name') as HTMLInputElement).value).toBe('Aminah Rahman');
    expect(readRsvpReceipt('confirmation-fingerprint')).toBeNull();
    expect(readDraft('confirmation-fingerprint')?.submissionState).toBeUndefined();
  });
});

describe('RSVP headcount', () => {
  it('chooses nothing in advance and asks plainly when the number is missing', () => {
    const submit = vi.spyOn(api, 'submitRsvp');
    openForm();
    fireEvent.change(screen.getByLabelText('Your name'), { target: { value: 'Farid' } });
    fireEvent.click(document.getElementById('attendance-0-yes')!);
    const group = screen.getByRole('radiogroup', { name: 'How many of you are coming, including children?' });
    expect(within(group).getAllByRole('radio').map((radio) => (radio as HTMLInputElement).checked)).toEqual(Array(7).fill(false));
    fireEvent.click(screen.getByRole('button', { name: 'Send RSVP' }));
    expect(submit).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toContain('Not sent yet');
    expect(screen.getByRole('link', { name: 'Please tell us how many are coming.' }).getAttribute('href')).toBe('#party-0-1');
  });

  it('opens an exact count for seven or more and reopens it from a saved draft', () => {
    const { unmount } = openForm();
    fireEvent.click(document.getElementById('attendance-0-yes')!);
    expect(document.getElementById('party-size-0')).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: '7 or more' }));
    // Seven is not assumed: a family of nine must say nine.
    const exact = () => screen.getByLabelText('How many altogether?') as HTMLInputElement;
    expect(exact().value).toBe('');
    fireEvent.click(screen.getByRole('button', { name: 'Send RSVP' }));
    fireEvent.click(screen.getByRole('link', { name: 'Please tell us how many are coming.' }));
    expect(document.activeElement).toBe(exact());
    fireEvent.change(exact(), { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send RSVP' }));
    expect(screen.getByRole('link', { name: 'Please enter a whole number, 1 or more.' })).toBeTruthy();
    fireEvent.change(exact(), { target: { value: '' } });
    const increase = screen.getByRole('button', { name: 'Increase number attending' });
    fireEvent.click(increase);
    expect(exact().value).toBe('7');
    fireEvent.click(increase);
    expect(readDraft('confirmation-fingerprint')?.responses[0].partySize).toBe('8');
    unmount();
    openForm();
    expect((screen.getByLabelText('How many altogether?') as HTMLInputElement).value).toBe('8');
    fireEvent.click(document.getElementById('party-0-3')!);
    expect(document.getElementById('party-size-0')).toBeNull();
    expect(readDraft('confirmation-fingerprint')?.responses[0].partySize).toBe('3');
  });

  it('asks the guest to confirm a large number, and asks again when it changes', async () => {
    const submit = vi.spyOn(api, 'submitRsvp').mockResolvedValue({ ok: true, duplicate: false });
    openForm();
    fireEvent.change(screen.getByLabelText('Your name'), { target: { value: 'Farid' } });
    fireEvent.click(document.getElementById('attendance-0-yes')!);
    fireEvent.click(screen.getByRole('radio', { name: '7 or more' }));
    const exact = screen.getByLabelText('How many altogether?');
    fireEvent.change(exact, { target: { value: '10' } });
    expect(screen.queryByRole('checkbox')).toBeNull();
    fireEvent.change(exact, { target: { value: '22' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send RSVP' }));
    expect(submit).not.toHaveBeenCalled();
    expect(screen.getByRole('link', { name: 'Please confirm the number of people.' }).getAttribute('href')).toBe('#party-check-0');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Yes, 22 people is right.' }));
    fireEvent.change(exact, { target: { value: '220' } });
    expect((screen.getByRole('checkbox', { name: 'Yes, 220 people is right.' }) as HTMLInputElement).checked).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Send RSVP' }));
    expect(submit).not.toHaveBeenCalled();
    // Going back to the number already confirmed does not ask twice.
    fireEvent.change(exact, { target: { value: '22' } });
    expect((screen.getByRole('checkbox') as HTMLInputElement).checked).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Send RSVP' }));
    await screen.findByRole('heading', { name: 'Your seat is confirmed' });
    expect(submit.mock.calls[0][2].responses).toEqual([{ eventId: 'day22', attendance: 'attending', partySize: '22' }]);
  });

  it('lets a large family resend an unconfirmed RSVP after coming back, without asking again', async () => {
    const submit = vi.spyOn(api, 'submitRsvp')
      .mockRejectedValueOnce(new api.ApiFailure(0, 'unconfirmed'))
      .mockResolvedValueOnce({ ok: true, duplicate: true });
    const first = openForm();
    fireEvent.change(screen.getByLabelText('Your name'), { target: { value: 'Farid' } });
    fireEvent.click(document.getElementById('attendance-0-yes')!);
    fireEvent.click(screen.getByRole('radio', { name: '7 or more' }));
    fireEvent.change(screen.getByLabelText('How many altogether?'), { target: { value: '12' } });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'Send RSVP' }));
    await screen.findByText(/We could not confirm whether your RSVP reached us/);
    first.unmount();
    openForm();
    expect((screen.getByRole('checkbox') as HTMLInputElement).checked).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Send RSVP' }));
    await screen.findByRole('heading', { name: 'Your seat is confirmed' });
    expect(submit.mock.calls[1][2]).toEqual(submit.mock.calls[0][2]);
  });

  it('names the day in each message when the guest is invited to both', () => {
    openForm(invitationWith(2, 'open'));
    fireEvent.click(document.getElementById('attendance-0-yes')!);
    fireEvent.click(screen.getByRole('button', { name: 'Send RSVP' }));
    const links = within(screen.getByRole('alert')).getAllByRole('link').map((link) => link.textContent);
    expect(links).toEqual(['Enter your name.', 'Saturday, 21 August 2027: Please tell us how many are coming.', 'Sunday, 22 August 2027: Please choose yes or no.']);
  });
});

describe('RSVP care', () => {
  it('says at once that nothing was sent when the phone is offline, and keeps the form open', async () => {
    const online = vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(false);
    const submit = vi.spyOn(api, 'submitRsvp').mockResolvedValue({ ok: true, duplicate: false });
    openForm();
    completeResponse(['attending']);
    fireEvent.click(screen.getByRole('button', { name: 'Send RSVP' }));
    expect(screen.getByText(/You seem to be offline, so nothing has been sent/)).toBeTruthy();
    expect(submit).not.toHaveBeenCalled();
    expect(readDraft('confirmation-fingerprint')?.submissionState).toBeUndefined();
    expect(screen.getByLabelText('Your name').closest('fieldset')?.disabled).toBe(false);
    online.mockReturnValue(true);
    fireEvent.click(screen.getByRole('button', { name: 'Send RSVP' }));
    await screen.findByRole('heading', { name: 'Your seat is confirmed' });
    expect(submit).toHaveBeenCalledTimes(1);
  });

  it('does not claim nothing was sent when an earlier attempt may have arrived', async () => {
    vi.spyOn(api, 'submitRsvp').mockRejectedValue(new api.ApiFailure(0, 'unconfirmed'));
    openForm();
    completeResponse(['attending']);
    fireEvent.click(screen.getByRole('button', { name: 'Send RSVP' }));
    await screen.findByText(/We could not confirm whether your RSVP reached us/);
    vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(false);
    fireEvent.click(screen.getByRole('button', { name: 'Send RSVP' }));
    expect(screen.getByText(/We still cannot confirm your earlier RSVP/)).toBeTruthy();
    expect(screen.queryByText(/nothing has been sent/)).toBeNull();
  });

  it('tells the guest it is still sending on a weak signal', () => {
    vi.useFakeTimers();
    try {
      vi.spyOn(api, 'submitRsvp').mockImplementation(() => new Promise(() => undefined));
      openForm();
      completeResponse(['attending']);
      fireEvent.click(screen.getByRole('button', { name: 'Send RSVP' }));
      expect(screen.getByRole('button', { name: 'Sending...' })).toBeTruthy();
      act(() => { vi.advanceTimersByTime(6_100); });
      expect(screen.getByRole('button', { name: /Still sending, please keep this page open/ })).toBeTruthy();
    } finally { vi.useRealTimers(); }
  });

  it('offers to clear only when there is something to clear, and asks first', () => {
    openForm();
    expect(screen.queryByRole('button', { name: 'Clear my answers' })).toBeNull();
    completeResponse(['attending']);
    fireEvent.click(screen.getByRole('button', { name: 'Clear my answers' }));
    expect((screen.getByLabelText('Your name') as HTMLInputElement).value).toBe('Aminah Rahman');
    fireEvent.click(screen.getByRole('button', { name: 'Keep my answers' }));
    fireEvent.click(screen.getByRole('button', { name: 'Clear my answers' }));
    fireEvent.click(screen.getByRole('button', { name: 'Yes, clear it' }));
    expect((screen.getByLabelText('Your name') as HTMLInputElement).value).toBe('');
    expect(screen.queryByRole('button', { name: 'Clear my answers' })).toBeNull();
  });

  it.each([['groom', 'Groom side'], ['bride', 'Bride side']] as const)('points a %s-side guest to their own family to change an answer', (side, name) => {
    vi.stubEnv('VITE_FAMILY_CONTACTS', JSON.stringify({ day21: [{ name: 'Bride side', phone: '+6590000001' }], day22: [{ name: 'Groom side', phone: '+6580000002' }] }));
    saveRsvpReceipt('confirmation-fingerprint', {
      version: 2, guestName: 'Farid', responseId: '123e4567-e89b-42d3-a456-426614174000', confirmedAt: '2026-09-27T00:00:00.000Z',
      responses: [{ eventId: 'day21', attendance: 'attending', partySize: '2' }, { eventId: 'day22', attendance: 'not-attending', partySize: '' }],
    });
    openForm({ ...invitationWith(2, 'open'), side });
    expect(screen.getByRole('link', { name: `Message ${name} on WhatsApp` })).toBeTruthy();
    vi.unstubAllEnvs();
  });

  it('does not tell a guest who declines that they are confirmed', async () => {
    vi.spyOn(api, 'submitRsvp').mockResolvedValue({ ok: true, duplicate: false });
    openForm(invitationWith(2, 'open'));
    completeResponse(['not-attending', 'not-attending']);
    fireEvent.click(screen.getByRole('button', { name: 'Send RSVP' }));
    await screen.findByRole('heading', { name: "We'll miss having you on board" });
    expect(screen.getByText('RECEIVED')).toBeTruthy();
    expect(screen.queryByText('CONFIRMED')).toBeNull();
    expect(screen.queryByText('Your destination')).toBeNull();
  });

  it('shows how to change an answer, with a ready-made WhatsApp message when a family contact exists', () => {
    vi.stubEnv('VITE_FAMILY_CONTACTS', JSON.stringify({ day22: [{ name: 'Test family', phone: '+6590000001' }] }));
    saveRsvpReceipt('confirmation-fingerprint', {
      version: 2, guestName: 'Farid', responseId: '123e4567-e89b-42d3-a456-426614174000', confirmedAt: '2026-09-27T00:00:00.000Z',
      responses: [{ eventId: 'day22', attendance: 'attending', partySize: '5' }],
    });
    openForm();
    expect(screen.getByRole('heading', { name: 'Farid, your RSVP is in' })).toBeTruthy();
    const change = screen.getByRole('complementary', { name: 'Need to change your answer?' });
    expect(change.textContent).toContain('do not send a second RSVP');
    expect(change.textContent).toContain('or message Test family below');
    const link = new URL(within(change).getByRole('link', { name: 'Message Test family on WhatsApp' }).getAttribute('href')!);
    expect(`${link.origin}${link.pathname}`).toBe('https://wa.me/6590000001');
    expect(link.searchParams.get('text')).toBe("Assalamualaikum, this is Farid. I would like to change my RSVP for Aleem & Nurulain's wedding.");
    vi.unstubAllEnvs();
  });
});
