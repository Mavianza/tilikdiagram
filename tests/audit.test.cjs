'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { overlap, hitsInterior, analyze, csv } = require('../src/audit.js');
const box = (id, x = 10, y = 10, w = 20, h = 20, ancestors = []) => ({ id, label: id, x, y, w, h, ancestors });
const edge = (id, saved = [], ignored = [], invalid = []) => ({ id, label: id, saved, ignored, invalid });
const p = (x, y) => ({ x, y });

test('irisan positif ditemukan, pertemuan sisi atau sudut dikecualikan', () => {
  assert.deepEqual(overlap(box('a'), box('b', 25, 24)), { x: 25, y: 24, w: 5, h: 6 });
  assert.equal(overlap(box('a'), box('b', 30, 24)), null);
  assert.equal(overlap(box('a'), box('b', 30, 30)), null);
});

test('relasi parent-child dikecualikan tanpa menghapus irisan dua sibling', () => {
  const parent = box('p', 0, 0, 100, 100), a = box('a', 15, 15, 20, 20, ['p']), b = box('b', 30, 30, 12, 12, ['p']);
  const issues = analyze({ boxes: [parent, a, b], edges: [] });
  assert.deepEqual(issues.map(f => [f.kind, f.first.id, f.second.id]), [['overlap', 'a', 'b']]);
});

test('segmen horizontal, vertikal, dan diagonal terdeteksi jika masuk bagian dalam', () => {
  const rect = box('r');
  assert.equal(hitsInterior(p(0, 20), p(40, 20), rect), true);
  assert.equal(hitsInterior(p(20, 0), p(20, 40), rect), true);
  assert.equal(hitsInterior(p(0, 0), p(40, 40), rect), true);
  assert.equal(hitsInterior(p(15, 15), p(25, 25), rect), true);
});

test('garis di sisi, menyentuh sudut, pendek di luar, dan segmen nol dikecualikan', () => {
  const rect = box('r');
  assert.equal(hitsInterior(p(5, 10), p(40, 10), rect), false);
  assert.equal(hitsInterior(p(10, 0), p(10, 40), rect), false);
  assert.equal(hitsInterior(p(0, 20), p(20, 0), rect), false);
  assert.equal(hitsInterior(p(0, 20), p(10, 20), rect), false);
  assert.equal(hitsInterior(p(20, 20), p(20, 20), rect), false);
});

test('audit memakai segmen tersimpan dan melewati kotak terminal', () => {
  const previewOnly = { ...edge('automatic'), preview: [p(3, 20), p(45, 20)] };
  const route = edge('saved', [p(3, 20), p(75, 20)], ['terminal']);
  const issues = analyze({ boxes: [box('obstacle'), box('terminal', 40, 10)], edges: [previewOnly, route] });
  assert.deepEqual(issues.map(f => [f.kind, f.first.id, f.second.id]), [['crossing', 'saved', 'obstacle']]);
  assert.deepEqual(issues[0].segment, [p(3, 20), p(75, 20)]);
});

test('dua ujung hilang menjadi satu temuan dengan dua alasan', () => {
  const issues = analyze({ boxes: [], edges: [edge('e', [], [], ['Sumber hilang', 'Tujuan hilang'])] });
  assert.equal(issues.length, 1);
  assert.equal(issues[0].kind, 'endpoint');
  assert.equal(issues[0].detail, 'Sumber hilang. Tujuan hilang.');
});

test('kutip dan formula dari label XML masuk CSV sebagai data', () => {
  const result = csv('=Sheet', [{ kind: 'endpoint', first: { id: '-1', label: 'Kutip "contoh"\r\nbaru' }, detail: 'Hilang.' }]);
  assert.ok(result.startsWith('\uFEFF"halaman"'));
  assert.match(result, /"'=Sheet","Ujung tanpa acuan","'-1","Kutip ""contoh""  baru"/);
  assert.ok(result.endsWith('\r\n'));
});

test('halaman sangat padat meminta pemisahan alih-alih memberi temuan parsial', () => {
  const stacked = Array.from({ length: 80 }, (_, i) => box(String(i)));
  assert.throws(() => analyze({ boxes: stacked, edges: [] }), /2.500 temuan/);
});
