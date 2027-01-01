/** One-tap answers; anything larger opens the exact-number stepper. */
export const QUICK_SIZES = ['1', '2', '3', '4', '5', '6'] as const;

/** Above this, the guest is asked to confirm the number, in case of a slip. */
export const LARGE_PARTY = 10;

export function isLargeParty(partySize: string): boolean {
  return /^\d+$/.test(partySize) && Number.isSafeInteger(Number(partySize)) && Number(partySize) > LARGE_PARTY;
}

/** The id of the control an error message should lead to. */
export function partyTarget(index: number, partySize: string): string {
  return partySize === '' || (QUICK_SIZES as readonly string[]).includes(partySize) ? `party-${index}-1` : `party-size-${index}`;
}
