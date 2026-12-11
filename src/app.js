'use strict';

const el = id => document.getElementById(id);
const canvas = el('canvas');
const state = {
  filename: '', pages: [], index: 0, model: null, issues: [], selected: null, centered: false, zoom: 0, busy: false,
};

function node(tag, text = '', className = '') {
  const item = document.createElement(tag);
  item.textContent = text;
  if (className) item.className = className;
  return item;
}

function status(text, type = 'neutral') {
  el('status').textContent = text;
  el('status').dataset.kind = type;
  el('status').hidden = !text;
}

function filtered() {
  const kind = el('kind').value;
  return kind === 'all' ? state.issues : state.issues.filter(item => item.kind === kind);
}

function controls() {
  el('open-file').disabled = el('example').disabled = state.busy;
  el('page').disabled = state.busy || state.pages.length < 2;
  el('kind').disabled = state.busy || !state.model;
  el('download').disabled = state.busy || !filtered().length;
  el('out').disabled = state.busy || !state.model || state.zoom <= -3;
  el('in').disabled = state.busy || !state.model || state.zoom >= 4;
  el('fit').disabled = state.busy || !state.model;
}

function redraw() {
  if (!state.model) return;
  DiagramPreview.draw(canvas, state.model, state.selected, state.centered, state.zoom);
  const focus = state.selected ? '. Sorotan ' + LayoutAudit.titles[state.selected.kind] + ' pada ' + state.selected.first.label : '';
  canvas.setAttribute('aria-label', 'Pratinjau berisi ' + state.model.boxes.length + ' kotak' + focus + '.');
}

function select(issue) {
  state.selected = issue;
  state.centered = Boolean(issue);
  state.zoom = 0;
  el('issues').querySelectorAll('button').forEach(button => {
    button.setAttribute('aria-pressed', String(button.dataset.key === String(issue?.key)));
  });
  redraw();
  controls();
}

function describe(issue) {
  return issue.second ? issue.first.label + ' · ' + issue.second.label : issue.first.label;
}

function renderIssues() {
  const items = filtered();
  const empty = el('list-empty');
  el('count').hidden = !state.model;
  el('count').textContent = items.length === state.issues.length ? String(items.length) : items.length + '/' + state.issues.length;
  empty.hidden = Boolean(items.length);
  empty.textContent = state.issues.length ? 'Tidak ada temuan untuk jenis ini.' : 'Tidak ada temuan pada pemeriksaan yang didukung.';
  const list = items.map(issue => {
    const item = node('li');
    const button = node('button', '', 'finding');
    button.type = 'button';
    button.dataset.key = issue.key;
    button.dataset.kind = issue.kind;
    button.setAttribute('aria-pressed', String(issue === state.selected));
    button.append(
      node('span', LayoutAudit.titles[issue.kind], 'kind'),
      node('strong', describe(issue), 'item-label'),
      node('small', issue.detail, 'detail'),
    );
    button.addEventListener('click', () => select(issue));
    item.append(button);
    return item;
  });
  el('issues').replaceChildren(...list);
  controls();
}

function render() {
  el('filename').textContent = state.filename;
  el('file-detail').textContent = state.model.boxes.length + ' kotak · ' + state.model.edges.length + ' konektor';
  const pages = state.pages.map(({ name }, i) => {
    const option = node('option', name);
    option.value = String(i);
    return option;
  });
  el('page').replaceChildren(...pages);
  el('page').value = String(state.index);
  el('kind').value = 'all';
  el('empty').hidden = true;
  el('legend').hidden = false;
  const skipped = state.model.unsupported;
  el('unsupported').hidden = !skipped;
  el('unsupported').textContent = skipped + ' elemen dengan rotasi, posisi relatif, atau geometri tidak lengkap dilewati.';
  canvas.hidden = false;
  renderIssues();
  redraw();
}

async function run(action) {
  if (state.busy) return;
  state.busy = true;
  controls();
  status('Memeriksa halaman…');
  try {
    await action();
    render();
    status('Pemeriksaan selesai. ' + state.issues.length + ' temuan.');
  } catch (error) {
    if (state.model) el('page').value = String(state.index);
    status(error.message + (state.model ? ' Tampilan saat ini ' + state.pages[state.index].name + '.' : ''), 'error');
  } finally {
    state.busy = false;
    controls();
  }
}

async function loadPage(pages, index, filename) {
  const model = DiagramFormat.parseModel(await DiagramFormat.modelFor(pages[index]));
  const issues = LayoutAudit.analyze(model);
  Object.assign(state, { filename, pages, index, model, issues, selected: null, centered: false, zoom: 0 });
}

function openDiagram() {
  const file = el('file').files[0];
  el('file').value = '';
  if (!file) return;
  run(async () => {
    if (file.size > DiagramFormat.fileLimit) throw new Error('Berkas melebihi 4 MiB.');
    const data = await file.arrayBuffer();
    let source;
    try {
      source = new TextDecoder('utf-8', { fatal: true }).decode(data);
    } catch {
      throw new Error('Berkas harus berupa XML Draw.io berformat UTF-8.');
    }
    const pages = DiagramFormat.documentPages(source);
    await loadPage(pages, 0, file.name);
  });
}

function download() {
  const blob = new Blob([LayoutAudit.csv(state.pages[state.index].name, filtered())], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = node('a');
  link.href = url;
  link.download = 'temuan-tilikdiagram.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

el('open-file').addEventListener('click', () => el('file').click());
el('file').addEventListener('change', openDiagram);
el('example').addEventListener('click', () => run(() => loadPage(DiagramFormat.documentPages(Demo), 0, 'Contoh sintetis.drawio')));
el('page').addEventListener('change', event => {
  const index = Number(event.target.value);
  run(() => loadPage(state.pages, index, state.filename));
});
el('kind').addEventListener('change', () => {
  if (!filtered().includes(state.selected)) select(null);
  renderIssues();
});
el('download').addEventListener('click', download);
el('out').addEventListener('click', () => { state.zoom--; redraw(); controls(); });
el('in').addEventListener('click', () => { state.zoom++; redraw(); controls(); });
el('fit').addEventListener('click', () => { state.zoom = 0; state.centered = false; redraw(); controls(); });
new ResizeObserver(redraw).observe(canvas);
controls();
