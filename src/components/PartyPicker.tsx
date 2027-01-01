import { useState } from 'react';
import { copy } from '../copy';
import { designCopy } from '../designCopy';
import { isLargeParty, QUICK_SIZES } from '../party';
import type { Locale } from '../types';
import { MinusIcon, PlusIcon } from './Icons';

type PartyPickerProps = {
  index: number;
  locale: Locale;
  value: string;
  confirmed: boolean;
  onChange: (value: string) => void;
  onConfirm: (confirmed: boolean) => void;
  /** Ids of any visible error messages for this question. */
  errorId?: string;
  invalid: boolean;
  checkInvalid: boolean;
  checkErrorId?: string;
};

/**
 * How many are coming, in one tap. Nothing is chosen in advance: a silent "1"
 * from a family of five would be worse for the headcount than being asked.
 * For the same reason 7+ opens an empty box rather than answering 7.
 */
export function PartyPicker({ index, locale, value, confirmed, onChange, onConfirm, errorId, invalid, checkInvalid, checkErrorId }: PartyPickerProps) {
  const t = copy[locale];
  const design = designCopy[locale];
  const [more, setMore] = useState(() => value !== '' && !(QUICK_SIZES as readonly string[]).includes(value));
  const number = /^\d+$/.test(value) ? Number(value) : 0;
  const questionId = `party-question-${index}`;

  return (
    <div className="party-picker" role="radiogroup" aria-labelledby={questionId} aria-describedby={errorId} aria-invalid={invalid || undefined}>
      <p id={questionId} className="party-question">{t.partyQuestion}</p>
      <div className="party-chips">
        {QUICK_SIZES.map((size) => (
          <label key={size} className="party-chip">
            <input id={`party-${index}-${size}`} type="radio" name={`party-${index}`} value={size} checked={!more && value === size}
              onChange={() => { setMore(false); onChange(size); }} />
            <span>{size}</span>
          </label>
        ))}
        <label className="party-chip">
          <input id={`party-${index}-more`} type="radio" name={`party-${index}`} value="more" checked={more} aria-label={t.partyMore}
            onChange={() => { setMore(true); onChange(''); }} />
          <span aria-hidden="true">7+</span>
        </label>
      </div>
      {more ? (
        <div className="party-exact">
          <label htmlFor={`party-size-${index}`}>{t.partyExact}</label>
          <div className="party-stepper">
            <button type="button" aria-label={design.decreaseParty} disabled={number <= 1} onClick={() => onChange(String(Math.max(1, number - 1)))}><MinusIcon /></button>
            <input id={`party-size-${index}`} type="number" inputMode="numeric" min="1" step="1" value={value}
              aria-invalid={invalid} aria-describedby={errorId} onChange={(event) => onChange(event.target.value)} />
            <button type="button" aria-label={design.increaseParty} onClick={() => onChange(String(number ? number + 1 : 7))}><PlusIcon /></button>
          </div>
        </div>
      ) : null}
      {isLargeParty(value) ? (
        <label className="party-check">
          <input id={`party-check-${index}`} type="checkbox" checked={confirmed} aria-invalid={checkInvalid} aria-describedby={checkErrorId}
            onChange={(event) => onConfirm(event.target.checked)} />
          <span>{t.partyCheck.replace('{count}', String(number))}</span>
        </label>
      ) : null}
    </div>
  );
}
