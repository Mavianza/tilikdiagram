'use strict';

const DiagramFormat = (() => {
  const fileLimit = 4 * 1024 * 1024;
  const expandedLimit = 2 * 1024 * 1024;
  const limitCells = 1500;
  const coordinateLimit = 1e7;

  function child(parent, tag, role) {
    return [...(parent?.children ?? [])].find(el => el.localName === tag &&
      (role === undefined || el.getAttribute('as') === role));
  }

  function xml(source) {
    if (/<!\s*(?:DOCTYPE|ENTITY)\b/i.test(source)) throw new Error('Deklarasi DTD dan entitas XML tidak didukung.');
    const doc = new DOMParser().parseFromString(source, 'application/xml');
    if (doc.querySelector('parsererror')) throw new Error('XML rusak atau belum lengkap.');
    return doc.documentElement;
  }

  function documentPages(source) {
    if (source.length > fileLimit) throw new Error('Berkas melebihi 4 MiB.');
    const root = xml(source);
    if (root.localName === 'mxGraphModel') return [{ name: 'Diagram', node: root }];
    if (root.localName !== 'mxfile') throw new Error('Pilih berkas .drawio atau XML Draw.io.');
    const diagrams = [...root.children].filter(node => node.localName === 'diagram');
    if (!diagrams.length || diagrams.length > 20) throw new Error('Gunakan berkas dengan 1–20 halaman.');
    return diagrams.map((el, i) => ({
      name: (el.getAttribute('name') || 'Halaman ' + (i + 1)).slice(0, 120),
      node: child(el, 'mxGraphModel'),
      encoded: el.textContent.trim(),
    }));
  }

  async function modelFor(page) {
    if (page.node) return page.node;
    if (typeof DecompressionStream !== 'function') {
      throw new Error('Gunakan browser modern untuk halaman terkompresi, atau ekspor ulang sebagai XML biasa.');
    }
    try {
      const coded = page.encoded.replace(/\s/g, '');
      if (!coded || !/^[0-9A-Za-z+/]*={0,2}$/.test(coded)) throw new Error();
      const packed = Uint8Array.from(atob(coded), char => char.charCodeAt(0));
      const reader = new Blob([packed]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
      const decoder = new TextDecoder('utf-8', { fatal: true });
      let size = 0;
      let decoded = '';
      try {
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          size += value.length;
          if (size > expandedLimit) throw new Error();
          decoded += decoder.decode(value, { stream: true });
        }
        decoded += decoder.decode();
      } finally {
        await reader.cancel().catch(() => {});
      }
      const doc = xml(decodeURIComponent(decoded));
      if (doc.localName !== 'mxGraphModel') throw new Error();
      return doc;
    } catch {
      throw new Error('Halaman terkompresi rusak, tidak didukung browser, atau melebihi batas hasil dekompresi 2 MiB.');
    }
  }

  function number(el, name) {
    const value = el.getAttribute(name) ?? '0';
    if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value)) throw new Error('Koordinat diagram tidak valid.');
    const n = Number(value);
    if (!Number.isFinite(n) || Math.abs(n) > coordinateLimit) throw new Error('Koordinat diagram di luar batas.');
    return n;
  }

  function label(raw, id) {
    return raw.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]*>/g, '').replace(/&nbsp;/gi, ' ')
      .replace(/\s+/g, ' ').trim().slice(0, 160) || id;
  }

  function parseStyle(raw) {
    const tokens = raw.split(';');
    const flags = new Set();
    const args = new Map();
    for (const token of tokens) {
      const index = token.indexOf('=');
      if (index === -1) flags.add(token);
      else args.set(token.slice(0, index), token.slice(index + 1));
    }
    return { flags, args };
  }

  function readCells(model) {
    const root = child(model, 'root');
    if (!root) throw new Error('Model diagram tidak memiliki bagian root.');
    const result = new Map();
    for (const outer of root.children) {
      const cell = outer.localName === 'mxCell' ? outer : child(outer, 'mxCell');
      if (!cell) continue;
      const id = outer.getAttribute('id') || cell.getAttribute('id');
      if (!id || id.length > 120 || result.has(id)) throw new Error('ID elemen kosong, terlalu panjang, atau ganda.');
      if (result.size >= limitCells) throw new Error('Gunakan halaman dengan maksimal 1.500 elemen XML.');
      const edge = cell.getAttribute('edge') === '1';
      const vertex = cell.getAttribute('vertex') === '1' && !edge;
      const style = parseStyle(cell.getAttribute('style') ?? '');
      result.set(id, { id, cell, edge, vertex, style, geometry: child(cell, 'mxGeometry'),
        label: label(outer.getAttribute('label') ?? cell.getAttribute('value') ?? '', id) });
    }
    return result;
  }

  function placementFor(cells) {
    const cache = new Map();
    const pending = new Set();
    function place(entry) {
      if (cache.has(entry.id)) return cache.get(entry.id);
      if (pending.has(entry.id) || pending.size >= 64) throw new Error('Hierarki parent berputar atau terlalu dalam.');
      pending.add(entry.id);
      const parentId = entry.cell.getAttribute('parent');
      if (parentId && !cells.has(parentId)) throw new Error('Model memuat parent yang tidak ditemukan.');
      const parent = parentId ? place(cells.get(parentId)) : null;
      const ancestors = parent ? [parentId, ...parent.ancestors] : [];
      const origin = { x: parent?.x ?? 0, y: parent?.y ?? 0 };
      const shown = entry.cell.getAttribute('visible') !== '0' && (!parent || (parent.shown && !parent.collapsed));
      const collapsed = entry.cell.getAttribute('collapsed') === '1';
      const geometry = entry.geometry;
      const rotated = Number(entry.style.args.get('rotation') ?? '0') % 360 !== 0;
      const relative = geometry?.getAttribute('relative') === '1';
      const reliable = (!parent || (parent.reliable && !parent.edge)) &&
        (!entry.vertex || Boolean(geometry && !relative && !rotated));
      const dimensions = entry.vertex && shown && reliable
        ? { x: origin.x + number(geometry, 'x'), y: origin.y + number(geometry, 'y'),
            w: number(geometry, 'width'), h: number(geometry, 'height') }
        : { ...origin, w: 0, h: 0 };
      if (dimensions.w < 0 || dimensions.h < 0) throw new Error('Kotak diagram memiliki ukuran negatif.');
      const state = { ...entry, ...dimensions, shown, collapsed, reliable, ancestors };
      cache.set(entry.id, state);
      pending.delete(entry.id);
      return state;
    }
    return [...cells.values()].map(place);
  }

  const compare = (a, b) => a.id < b.id ? -1 : Number(a.id > b.id);
  const structural = e => ['group', 'text', 'edgeLabel'].some(name =>
    e.style.flags.has(name) || e.style.args.get('shape') === name);
  const center = box => ({ x: box.x + box.w / 2, y: box.y + box.h / 2 });

  function parseModel(model) {
    const states = placementFor(readCells(model)).sort(compare);
    const byId = new Map(states.map(cell => [cell.id, cell]));
    const boxes = states.filter(e => e.vertex && e.shown && e.reliable && e.w > 0 && e.h > 0 && !structural(e))
      .map(({ id, label, x, y, w, h, ancestors }) => ({ id, label, x, y, w, h, ancestors }));
    if (boxes.length > 450) throw new Error('Gunakan halaman dengan maksimal 450 kotak yang dapat diperiksa.');
    let checkedPoints = 0;
    const edges = states.filter(e => e.edge && e.shown).map(edge => {
      function point(el) {
        return el ? { x: edge.x + number(el, 'x'), y: edge.y + number(el, 'y') } : null;
      }
      const source = edge.cell.getAttribute('source') || '';
      const target = edge.cell.getAttribute('target') || '';
      const start = point(child(edge.geometry, 'mxPoint', 'sourcePoint'));
      const end = point(child(edge.geometry, 'mxPoint', 'targetPoint'));
      const invalid = [];
      for (const [side, id, loose] of [['Sumber', source, start], ['Tujuan', target, end]]) {
        if (id && !byId.has(id)) invalid.push(side + ' merujuk ID ' + id + ' yang tidak ditemukan');
        else if (!id && !loose) invalid.push(side + ' tanpa ID atau titik bebas');
      }
      const points = [...(child(edge.geometry, 'Array', 'points')?.children ?? [])]
        .filter(el => el.localName === 'mxPoint').map(point);
      checkedPoints += points.length;
      if (checkedPoints > 3600) throw new Error('Halaman memiliki terlalu banyak titik rute.');
      const include = (id, loose) => {
        if (!id) return loose;
        const e = byId.get(id);
        return e?.shown && e.reliable && e.vertex ? center(e) : null;
      };
      const saved = edge.reliable ? [source ? null : start, ...points, target ? null : end].filter(Boolean) : [];
      const preview = edge.reliable ? [include(source, start), ...points, include(target, end)].filter(Boolean) : [];
      const ignored = [...edge.ancestors, source, target, ...(byId.get(source)?.ancestors ?? []),
        ...(byId.get(target)?.ancestors ?? [])];
      return { id: edge.id, label: edge.label, source, target, invalid, saved, preview, ignored };
    });
    const unsupported = states.filter(e => e.vertex && e.shown && !e.reliable).length;
    return { boxes, edges, unsupported };
  }

  return Object.freeze({ fileLimit, documentPages, modelFor, parseModel });
})();
