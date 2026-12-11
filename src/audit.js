'use strict';

const LayoutAudit = (() => {
  const titles = Object.freeze({
    overlap: 'Kotak bertumpuk',
    crossing: 'Segmen menembus kotak',
    endpoint: 'Ujung tanpa acuan',
  });
  const exactSize = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 });
  const measure = x => x < 0.01 ? '< 0,01' : exactSize.format(x);

  function overlap(a, b) {
    const x = Math.max(a.x, b.x), y = Math.max(a.y, b.y);
    const w = Math.min(a.x + a.w, b.x + b.w) - x;
    const h = Math.min(a.y + a.h, b.y + b.h) - y;
    return w > 0 && h > 0 ? { x, y, w, h } : null;
  }

  function hitsInterior(a, b, box) {
    if (a.x === b.x && a.y === b.y) return false;
    let enter = 0, exit = 1;
    for (const [axis, size] of [['x', 'w'], ['y', 'h']]) {
      const min = box[axis], max = min + box[size];
      const velocity = b[axis] - a[axis];
      if (!velocity) {
        if (a[axis] <= min || a[axis] >= max) return false;
        continue;
      }
      const t1 = (min - a[axis]) / velocity, t2 = (max - a[axis]) / velocity;
      enter = Math.max(enter, Math.min(t1, t2));
      exit = Math.min(exit, Math.max(t1, t2));
      if (enter >= exit) return false;
    }
    return true;
  }

  function analyze({ boxes, edges }) {
    const findings = [];
    function add(entry) {
      if (findings.length === 2500) throw new Error('Lebih dari 2.500 temuan. Periksa halaman dengan ukuran lebih kecil.');
      findings.push({ ...entry, key: findings.length });
    }
    for (let i = 0; i < boxes.length; i++) {
      const a = boxes[i];
      for (const b of boxes.slice(i + 1)) {
        if (a.ancestors.includes(b.id) || b.ancestors.includes(a.id)) continue;
        const rect = overlap(a, b);
        if (rect) add({ kind: 'overlap', first: a, second: b, rect,
          detail: 'Irisan ' + measure(rect.w) + ' × ' + measure(rect.h) + ' satuan diagram.' });
      }
    }
    for (const edge of edges) {
      if (edge.saved.length < 2) continue;
      const avoid = new Set(edge.ignored);
      for (const box of boxes) {
        if (avoid.has(box.id) || box.ancestors.includes(edge.source) || box.ancestors.includes(edge.target)) continue;
        const segment = edge.saved.findIndex((point, index) => index && hitsInterior(edge.saved[index - 1], point, box));
        if (segment >= 1) add({ kind: 'crossing', first: edge, second: box, rect: box,
          segment: [edge.saved[segment - 1], edge.saved[segment]],
          detail: 'Bagian dalam kotak dilalui segmen rute tersimpan ke-' + segment + '.' });
      }
    }
    for (const edge of edges) {
      if (edge.invalid.length) add({ kind: 'endpoint', first: edge, detail: edge.invalid.join('. ') + '.' });
    }
    return findings;
  }

  function csv(pageName, findings) {
    function cell(raw = '') {
      const clean = String(raw).replace(/[\r\n\t]/g, ' ');
      const guarded = /^[\s\uFEFF]*[=+\-@]/u.test(clean) ? "'" + clean : clean;
      return '"' + guarded.replaceAll('"', '""') + '"';
    }
    const lines = [['halaman', 'jenis', 'id_pertama', 'label_pertama', 'id_kedua', 'label_kedua', 'detail'],
      ...findings.map(f => [pageName, titles[f.kind], f.first.id, f.first.label, f.second?.id, f.second?.label, f.detail])];
    return '\uFEFF' + lines.map(line => line.map(cell).join(',')).join('\r\n') + '\r\n';
  }

  return Object.freeze({ titles, overlap, hitsInterior, analyze, csv });
})();

if (typeof module === 'object') module.exports = LayoutAudit;
