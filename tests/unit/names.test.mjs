import { test } from 'node:test';
import assert from 'node:assert/strict';
import { title, downloadLine, fileName } from '../../src/lib/names.js';

test('title', () => {
  assert.equal(title('texas.svg'), 'Texas');
  assert.equal(title('new_mexico.svg'), 'New Mexico');
  assert.equal(title('puerto_rico'), 'Puerto Rico');
  assert.equal(title('my-logo FINAL.SVG'), 'My Logo FINAL');
  assert.equal(title('__a--b__.svg'), 'A B');
  assert.equal(title('.svg'), '');
});

test('downloadLine', () => {
  assert.equal(downloadLine('Texas', 'flag', 'waving'), 'Texas flag, waving');
  assert.equal(downloadLine('Texas', 'flag', 'straight'), 'Texas flag, straight');
  assert.equal(downloadLine('Texas', 'balloon', 'shiny'), 'Texas 3D balloon, shiny');
  assert.equal(downloadLine('Texas', 'balloon', 'matte'), 'Texas 3D balloon, matte');
  assert.equal(downloadLine('Texas', 'heart', 'cut'), 'Texas 3D heart, cut to heart');
  assert.equal(downloadLine('Texas', 'heart', 'heart'), 'Texas 3D heart, cut to heart');
  assert.equal(downloadLine('Texas', 'heart', 'fit'), 'Texas 3D heart, fit inside');
  assert.equal(downloadLine('', 'heart', 'fit'), '3D heart, fit inside');
});

test('fileName', () => {
  assert.equal(fileName('texas', 'heart', 'svg'), 'texas-heart.svg');
  assert.equal(fileName('texas', 'balloon', 'glb'), 'texas-balloon.glb');
  assert.equal(fileName('texas', 'flag', 'svg'), 'texas-flag.svg');
  assert.equal(fileName('texas_flag', 'flag', 'glb'), 'texas_flag.glb');
  assert.equal(fileName('MyFLAG', 'flag', 'svg'), 'MyFLAG.svg');
});
