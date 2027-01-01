// Removes a poster's image from storage when the post is deleted or its image replaced,
// whoever did it (owner, admin or cleanup). Without this the files pile up.

/**
 * Storage path of a poster image, or null. Only this post's own files qualify: imageUrl is
 * written by users, so it must never be able to point the deletion at someone else's file.
 */
const posterImagePath = (url, postId) => {
  const m = /\/o\/([^?]+)/.exec(String(url || ''));
  if (!m) return null;
  let path;
  try { path = decodeURIComponent(m[1]); } catch { return null; }
  return path.startsWith(`news_posters/${postId}-`) ? path : null;
};

const staleImage = (before, after, postId) =>
  before && before.imageUrl && before.imageUrl !== (after && after.imageUrl) ? posterImagePath(before.imageUrl, postId) : null;

module.exports = { posterImagePath, staleImage };
