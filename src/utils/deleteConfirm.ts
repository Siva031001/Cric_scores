// Delete Account asks for two things: the account PIN and the word DELETE typed out.
export const DELETE_WORD = 'DELETE';

/** True only when the user typed exactly DELETE (spaces around it are ignored; letter case must match). */
export const isDeleteConfirmed = (typed: string): boolean => (typed ?? '').trim() === DELETE_WORD;

/** The button is enabled only when the PIN looks complete and DELETE is typed. */
export const canConfirmDelete = (typed: string, pin: string, busy: boolean): boolean =>
  !busy && isDeleteConfirmed(typed) && /^\d{4,6}$/.test(pin ?? '');
