import { isDeleteConfirmed, DELETE_WORD } from '../accountDeletion';

describe('Delete Account confirmation', () => {
  it('needs the exact word DELETE (spaces around it are fine)', () => {
    expect(DELETE_WORD).toBe('DELETE');
    expect(isDeleteConfirmed('DELETE')).toBe(true);
    expect(isDeleteConfirmed('  DELETE  ')).toBe(true);
  });
  it('anything else keeps it locked', () => {
    for (const t of ['', 'delete', 'Delete', 'DELET', 'DELETE ME', 'DEL ETE', 'yes']) expect(isDeleteConfirmed(t)).toBe(false);
  });
});
