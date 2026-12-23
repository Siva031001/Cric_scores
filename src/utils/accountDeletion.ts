// Delete Account confirmation. The user must type DELETE. Deletion never depends on an
// advertisement: nothing here (or in the delete flow) requests, waits for or shows an ad.
export const DELETE_WORD = 'DELETE';
export const isDeleteConfirmed = (typed: string): boolean => typed.trim() === DELETE_WORD;
