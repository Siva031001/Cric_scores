const test = require('node:test');
const assert = require('node:assert');
const { staleImage } = require('./newsImages');

const url = (p) => `https://firebasestorage.googleapis.com/v0/b/x/o/${encodeURIComponent(p)}?alt=media&token=t`;
const post = (p) => ({ imageUrl: url(p) });

test('a deleted or replaced poster image is removed', () => {
  assert.strictEqual(staleImage(post('news_posters/n1-1.jpg'), null, 'n1'), 'news_posters/n1-1.jpg');
  assert.strictEqual(staleImage(post('news_posters/n1-1.jpg'), post('news_posters/n1-2.jpg'), 'n1'), 'news_posters/n1-1.jpg');
});

test('unchanged images and other people\'s files are left alone', () => {
  assert.strictEqual(staleImage(post('news_posters/n1-1.jpg'), post('news_posters/n1-1.jpg'), 'n1'), null);
  assert.strictEqual(staleImage(null, post('news_posters/n1-1.jpg'), 'n1'), null);
  assert.strictEqual(staleImage(post('news_posters/n2-1.jpg'), null, 'n1'), null);
  assert.strictEqual(staleImage(post('profile_photos/u.jpg'), null, 'n1'), null);
  assert.strictEqual(staleImage({ imageUrl: 'https://x/i.jpg' }, null, 'n1'), null);
});
