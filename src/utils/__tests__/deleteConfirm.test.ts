import { isDeleteConfirmed, canConfirmDelete } from '../deleteConfirm';

describe('delete confirmation', () => {
  it('needs the word DELETE exactly', () => {
    expect(isDeleteConfirmed('DELETE')).toBe(true);
    expect(isDeleteConfirmed('  DELETE ')).toBe(true);
    expect(isDeleteConfirmed('delete')).toBe(false);
    expect(isDeleteConfirmed('DELET')).toBe(false);
    expect(isDeleteConfirmed('')).toBe(false);
  });
  it('also needs a PIN and no request in progress', () => {
    expect(canConfirmDelete('DELETE', '1234', false)).toBe(true);
    expect(canConfirmDelete('DELETE', '12', false)).toBe(false);
    expect(canConfirmDelete('DELETE', '1234', true)).toBe(false);
    expect(canConfirmDelete('nope', '1234', false)).toBe(false);
  });
});
