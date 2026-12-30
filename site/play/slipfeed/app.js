/* global $, el, icon, count, kit, booted, openPlans, pop, closePop, opt, toast */
let S = null, boot = true, only = 'all', chosen = null, view = 'list'; const pics = new Map(), known = new Set(); // only: 'all', 'held' or a printer's id. chosen: the file you clicked, otherwise the newest
const MARKS = { down: '<path d="m4.5 6.5 3.5 3.5 3.5-3.5"/>', plus: '<path d="M8 3v10M3 8h10"/>', dots: '<path d="M3.500 8h.01M8 8h.01M12.500 8h.01" stroke-width="2.200"/>', files: '<path d="M4 2.500h5l3 3v8H4zM9 2.500v3h3"/>', warn: '<path d="M8 2.500 14 13H2zM8 6.500v3M8 11.300v.01"/>', folder: '<path d="M2 4h4l1.400 1.600H14V12.500H2z"/>', list: '<path d="M2.500 4.500h11M2.500 8h11M2.500 11.500h11"/>', pages: '<path d="M2.500 3.500h4.500v9H2.500zM9.500 3.500H14v9H9.500z"/>', printer: '<path d="M4.500 6V2.500h7V6M4.500 11.500h-2V6h11v5.500h-2M4.500 9.500h7v4h-7z"/>', right: '<path d="m6.500 4.500 3.500 3.500-3.500 3.500"/>' };
function mark(name) { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 16 16'); s.setAttribute('class', 'm'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = MARKS[name]; return s; }
const day = t => { const d = new Date(t), now = new Date(), back = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5); return back === 0 ? 'Today' : back === 1 ? 'Yesterday' : d.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' }); };
const hour = t => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }), when = t => day(t) === 'Today' ? hour(t) : `${day(t)}, ${hour(t)}`;
const inCm = n => (n / 10).toLocaleString('en', { maximumFractionDigits: 1 }), sizeOf = j => j.pages.length ? `${inCm(j.w)} × ${inCm(j.h)} cm` : '';
const partOf = j => j.total > 1 && j.pages.length ? (j.pages.length === j.total ? count(j.total, 'page') : `page ${j.pages[0] + 1}${j.pages.length > 1 ? ' to ' + (j.pages[j.pages.length - 1] + 1) : ''} of ${j.total}`) : '';
const again = (j, slot) => kit.call('again', { id: j.id, slot }), printerOf = j => { const s = S.slots.find(s => s.id === j.slot); return s ? s.printer : j.printer || ''; }, short = n => n.split(' ')[0] === 'Microsoft' ? n : n.split(' ')[0];
const pick = (text, fn, more = {}) => el('button', { className: 'pick', title: more.title || '', ariaLabel: more.label || text, onclick: e => fn(e.currentTarget) }, more.mark ? mark(more.mark) : null, el('span', { textContent: text }), mark('down'));
const field = (label, value, hint, save) => { const i = el('input', { className: 'value', value, spellcheck: false, placeholder: 'Any name' }), done = () => { if (i.value !== value) save(i.value.trim()); }; i.onkeydown = e => { if (e.key === 'Enter') { done(); value = i.value; closePop(); } }; i.onblur = done; setTimeout(() => i.focus(), 30); return el('div', { className: 'field' }, el('label', { textContent: label }), i, el('p', { textContent: hint })); };

// ---------- pictures of pages, read from disk once they come into view
const seen = new IntersectionObserver(list => { for (const { isIntersecting, target } of list) if (isIntersecting) { seen.unobserve(target); load(target); } }, { rootMargin: '300px' });
async function load(img) { const id = img.dataset.pic; if (!pics.has(id)) pics.set(id, await kit.call('thumb', id)); if (pics.get(id)) img.src = pics.get(id); }
function paper(j, tag = 'span', props = {}) {
  const n = el(tag, { className: 'paper', ...props }); n.style.setProperty('--r', j.w / j.h); if (!j.pages.length) { n.classList.add('nofile'); n.append(mark('files')); return n; }
  const img = el('img', { alt: '' }); img.dataset.pic = j.id; if (pics.get(j.id)) img.src = pics.get(j.id); else seen.observe(img); n.append(img); return n;
}
const thumb = j => { const p = paper(j), k = Math.min(32 / j.w, 42 / j.h); p.style.width = j.w * k + 'px'; p.style.height = j.h * k + 'px'; return el('span', { className: 'thumb' }, p); };

// ---------- printers
async function choosePrinter(b) {
  if (S.full) return openPlans('You’ve used all your printers');
  await kit.call('printers').catch(() => {}); const free = S.printers.filter(p => !S.slots.some(s => s.printer === p.name));
  pop(b, free.length ? free.map(p => opt(p.name, () => add(p.name), { icon: 'printer' })) : [el('p', { className: 'none', textContent: S.printers.length ? 'All printers on this PC are already here.' : NONE })]);
}
const NONE = 'Windows has no printers yet. Add one in Settings, Bluetooth & devices, Printers.';
async function add(name) { const r = await kit.call('add-slot', name); if (r === 'full') openPlans('You’ve used all your printers'); else if (r === 'ok' && S.slots.length < 2) toast('Ready. Put a file in the “To print” folder, or drop one here.', { label: 'Open folder', run: () => kit.call('open-folder') }); }
const TAKES = { all: 'Everything', labels: 'Labels', pages: 'Full pages' }, copies = s => s.copies === 1 ? 'one copy' : s.copies + ' copies';
function stateOf(s) {
  const i = S.slots.indexOf(s), n = S.jobs.filter(j => j.slot === s.id && day(j.at) === 'Today').length;
  if (i >= S.usable) return { cls: 'off', word: 'Paused', long: 'Paused. Your plan covers fewer printers.' }; if (S.printers.length && !S.printers.some(p => p.name === s.printer)) return { cls: 'lost', word: 'Not found', long: 'Windows can’t find it. Turn it on or plug it in.' };
  if (S.busy === s.id) return { cls: 'busy', word: 'Printing', long: 'Printing' }; if (!S.on) return { cls: 'off', word: 'Paused', long: 'Paused' }; return { cls: '', word: 'Ready', long: n ? `Ready, ${count(n, 'file')} today` : 'Ready' };
}
function setup(s) {
  const save = change => kit.call('save-slot', { ...s, ...change }), row = (label, p) => el('div', {}, el('span', { textContent: label }), p);
  return el('div', { className: 'setup' }, row('Prints', pick(TAKES[s.takes], b => pop(b, [['all', 'Everything'], ['labels', 'Labels, up to 4 × 8 in or A6'], ['pages', 'Full pages, A5 and bigger']].map(([k, t]) => opt(t, () => save({ takes: k }), { selected: k === s.takes }))), { label: 'Prints ' + TAKES[s.takes] })),
    row('Named', pick(s.words || 'Anything', b => pop(b, [field('Only when the name contains', s.words, 'Separate several words with commas. This printer then goes first for those files.', words => save({ words }))]), { label: 'Named ' + (s.words || 'anything') })),
    row('Copies', pick(String(s.copies), b => pop(b, [1, 2, 3, 4, 5].map(n => opt(count(n, 'copy', 'copies'), () => save({ copies: n }), { selected: n === s.copies }))), { label: count(s.copies, 'copy', 'copies') })));
}
const printerMenu = s => el('button', { className: 'icon', title: 'More', ariaLabel: 'More for ' + s.printer, onclick: e => pop(e.currentTarget, [opt('Remove this printer', () => kit.call('remove-slot', s.id), { icon: 'x' })]) }, mark('dots'));

// ---------- what you can do with one file
function jobMenu(b, j) {
  const held = j.state === 'held'; pop(b, [...(j.pages.length ? S.slots.map(s => opt(S.slots.length === 1 ? (held ? 'Print it anyway' : 'Print again') : (held ? 'Print on ' : 'Print again on ') + s.printer, () => again(j, s.id), { icon: 'printer' })) : []), ...(j.pages.length ? [el('hr')] : []),
    ...(view === 'pages' ? [opt('Look at it larger', () => { only = held ? 'held' : 'all'; chosen = j.id; setView('list'); }, { icon: 'arrow-square-out' })] : []), opt('Open file', () => kit.call('open-file', j.id), { icon: 'arrow-square-out' }), opt('Show in folder', () => kit.call('show-file', j.id), { icon: 'folder-open' }), opt(held ? 'Don’t print it' : 'Remove from this list', () => kit.call('dismiss', j.id), { icon: 'x' })]);
}
function actions(j) {
  const b = (text, run, cls = 'soft') => el('button', { className: cls, textContent: text, onclick: e => run(e.currentTarget) }), menu = el('button', { className: 'icon', title: 'More', ariaLabel: 'More for ' + j.name, onclick: e => jobMenu(e.currentTarget, j) }, mark('dots')), open = b('Open file', () => kit.call('open-file', j.id));
  if (j.state !== 'held') return el('div', { className: 'do' }, b('Print again', () => again(j), 'primary'), open, menu);
  if (!j.pages.length) return el('div', { className: 'do' }, open, b('Skip', () => kit.call('dismiss', j.id)));
  const own = j.printer && S.slots.find(s => s.printer === j.printer), rest = S.slots.filter(s => s !== own), first = own ? b('Try again', () => again(j, own.id), 'primary') : null;
  const others = rest.length > 2 ? [b('Print on…', x => pop(x, rest.map(s => opt(s.printer, () => again(j, s.id), { icon: 'printer' }))), own ? 'soft' : 'primary')] : rest.map((s, i) => b(S.slots.length === 1 ? 'Print it anyway' : 'Print on ' + short(s.printer), () => again(j, s.id), own || i ? 'soft' : 'primary'));
  return el('div', { className: 'do' }, first, ...others, b('Skip', () => kit.call('dismiss', j.id)));
}

// ---------- list view
const filesOf = f => S.jobs.filter(j => f === 'all' || (f === 'held' ? j.state === 'held' : j.slot === f));
const choose = f => { only = f; chosen = null; draw(S); };
function drawSide(held) {
  const filter = (id, m, text, n, cls = '') => { const b = el('button', { className: 'filter ' + cls, onclick: () => choose(id) }, mark(m), el('span', { textContent: text }), el('em', { textContent: n || '' })); b.setAttribute('aria-pressed', only === id); return b; };
  $('filters').replaceChildren(filter('all', 'files', 'All files', S.jobs.length), ...(held.length ? [filter('held', 'warn', 'Not printed', held.length, 'bad')] : []));
  $('printers').replaceChildren(...S.slots.map(s => { const st = stateOf(s), b = el('button', { className: 'filter ' + st.cls, title: s.printer, onclick: () => choose(s.id) }, el('i', { className: 'dot' }), el('span', {}, el('b', { textContent: s.printer }), el('small', { textContent: `${TAKES[s.takes]}, ${copies(s)}` }), st.word === 'Ready' ? null : el('small', { className: st.cls === 'lost' ? 'warn' : '', textContent: st.word }))); b.setAttribute('aria-pressed', only === s.id); return b; }));
}
function drawList() {
  const jobs = filesOf(only), s = S.slots.find(s => s.id === only), box = $('list'), top = box.scrollTop, focus = box.contains(document.activeElement) && document.activeElement.dataset.id;
  const cur = jobs.find(j => j.id === chosen) || jobs[0], head = s ? s.printer : only === 'held' ? 'Not printed' : jobs.length ? day(jobs[0].at) : 'Files', out = []; let last = s || only === 'held' ? '' : head;
  for (const j of jobs) {
    if (day(j.at) !== last && only !== 'held') out.push(el('h3', { textContent: last = day(j.at) }));
    const held = j.state === 'held', b = el('button', { className: 'entry' + (!boot && !known.has(j.id) ? ' new' : ''), title: j.name, onclick: () => { chosen = j.id; draw(S); $('list').querySelector('[aria-current=true]')?.focus(); }, ondblclick: () => kit.call('open-file', j.id) }, thumb(j), el('span', {}, el('b', { textContent: j.name }), el('small', { className: held ? 'warn' : '', textContent: held ? j.why : [printerOf(j), partOf(j)].filter(Boolean).join(', ') })), el('time', { textContent: hour(j.at) }));
    b.dataset.id = j.id; b.setAttribute('aria-current', j === cur); out.push(b);
  }
  box.replaceChildren(el('div', { className: 'title' }, el('h2', { textContent: head, title: head }), s ? printerMenu(s) : only === 'held' ? (jobs.length > 1 ? el('button', { className: 'quiet go', textContent: 'Print all', onclick: () => kit.call('print-held') }) : null) : jobs.length ? el('button', { className: 'quiet', textContent: 'Clear list', onclick: () => kit.call('clear') }) : null),
    ...(s ? [setup(s), ...(stateOf(s).word === 'Ready' || stateOf(s).word === 'Printing' ? [] : [el('h3', { textContent: stateOf(s).long })])] : []), ...out); box.scrollTop = top;
  if (focus) [...box.querySelectorAll('.entry')].find(n => n.dataset.id === focus)?.focus(); drawFile(cur);
}
let shownFile = '';
function drawFile(j) {
  const key = JSON.stringify([j, S.slots.map(s => s.printer)]); if (key === shownFile) return; shownFile = key;
  if (!j) return $('file').replaceChildren(el('div', { className: 'empty' }, el('b', { textContent: 'Drop a file here' }), el('span', { textContent: `PDF, PNG or JPG. It prints as soon as you let go, like every new file in “${S.folderName}”.` })));
  const held = j.state === 'held'; $('file').replaceChildren(el('div', {}, el('h2', { textContent: j.name }), el('p', { className: held ? 'warn' : '', textContent: held ? j.why : `Sent to ${printerOf(j)}, ${when(j.at)}` }), held && !j.pages.length ? null : el('p', { textContent: [partOf(j), sizeOf(j)].filter(Boolean).join(', ').replace(/^p/, 'P') })), actions(j), el('div', { className: 'stage' }, paper(j)));
}
$('list').addEventListener('keydown', e => { const d = { ArrowDown: 1, ArrowUp: -1 }[e.key], all = [...$('list').querySelectorAll('.entry')], i = all.indexOf(document.activeElement); if (d && i >= 0 && all[i + d]) { e.preventDefault(); all[i + d].click(); } });

// ---------- pages view
function shot(j) {
  const held = j.state === 'held', p = paper(j, 'button', { title: j.name, ariaLabel: j.name, onclick: e => jobMenu(e.currentTarget, j) }), n = el('div', { className: 'shot' }, p, el('b', { textContent: j.name.replace(/\.[^.]+$/, ''), title: j.name }), el('small', { className: held ? 'warn' : '', textContent: held ? j.why : when(j.at) }));
  n.append(el('div', { className: 'do' }, ...(held ? [el('button', { className: 'soft', textContent: j.pages.length ? 'Print' : 'Open', onclick: e => !j.pages.length ? kit.call('open-file', j.id) : S.slots.length === 1 ? again(j, S.slots[0].id) : jobMenu(e.currentTarget, j) }), el('button', { className: 'soft', textContent: 'Skip', onclick: () => kit.call('dismiss', j.id) })] : [el('button', { className: 'soft', textContent: 'Print again', onclick: () => again(j) })]))); return n;
}
function lane(id, head, cls, jobs, wait) {
  const old = [...$('lanes').children].find(n => n.dataset.id === id), left = old ? old.querySelector('.reel').scrollLeft : 0, reel = el('div', { className: 'reel' }, ...(jobs.length ? jobs.slice(0, 60).map(shot) : [wait])), n = el('section', { className: 'lane ' + cls }, el('div', { className: 'about-lane' }, ...head), reel); n.dataset.id = id;
  reel.onwheel = e => { if (!e.shiftKey && $('lanes').scrollHeight <= $('lanes').clientHeight) reel.scrollLeft += e.deltaY; }; return [n, () => { reel.scrollLeft = left; }];
}
function drawLanes(held) {
  const top = $('lanes').scrollTop, all = [...(held.length ? [lane('held', [el('div', { className: 'title' }, el('h2', { textContent: count(held.length, 'file') + ' not printed' })), el('p', { className: 'state', textContent: 'They stay here until you print or skip them.' }), ...(held.length > 1 ? [el('div', { className: 'do' }, el('button', { className: 'primary', textContent: 'Print all', onclick: () => kit.call('print-held') }))] : [])], 'held', held)] : []),
    ...S.slots.map(s => { const st = stateOf(s); return lane(s.id, [el('div', { className: 'title' }, el('h2', { textContent: s.printer, title: s.printer }), printerMenu(s)), el('div', { className: 'state' }, el('i', { className: 'dot' }), el('span', { textContent: st.long })), setup(s)], st.cls, filesOf(s.id).filter(j => j.state !== 'held'), el('p', { className: 'wait' }, el('b', { textContent: 'Nothing printed yet' }), 'Drop a file here to try it')); })];
  all[all.length - 1][0].firstChild.append(el('button', { className: 'add', onclick: e => choosePrinter(e.currentTarget) }, mark('plus'), 'Add a printer')); $('lanes').replaceChildren(...all.map(a => a[0])); all.forEach(a => a[1]()); $('lanes').scrollTop = top;
}

function drawBar() {
  const s = S, folder = pick(s.folderName || 'a folder', b => pop(b, [opt('Open it', () => kit.call('open-folder'), { icon: 'folder-open' }), opt('Choose another folder', async () => { const r = await kit.call('pick-folder'); if (r === 'downloads' && !S.words) toast('Everything you download will print. Add a word to narrow it down.'); else if (r) toast('Files that are already in there won’t print.'); }, { icon: 'folder' })]), { mark: 'folder', title: s.folder });
  const name = pick(s.words || 'anything', b => pop(b, [field('Only print files whose name contains', s.words, 'For example: label, invoice. Leave it empty to print everything.', w => kit.call('words', w))])), t = (textContent, className = '') => el('span', { textContent, className });
  $('says').replaceChildren(...(s.lost ? [t('This folder is missing:', 'warn'), ' ', folder] : s.on ? [t('Printing new files from'), ' ', folder, ' ', t('named', 'dim'), ' ', name] : [t('Paused. Not printing from'), ' ', folder])); $('on').checked = s.on;
}
function draw(s) {
  S = s; const any = s.slots.length > 0; $('first').hidden = any; $('files').hidden = !any || view !== 'list'; $('lanes').hidden = !any || view !== 'pages';
  if (!any) { $('choices').replaceChildren(...(s.printers.length ? s.printers.map(p => el('button', { className: 'choice', onclick: () => add(p.name) }, mark('printer'), el('span', { textContent: p.name }), mark('right'))) : [el('p', { textContent: NONE })])); boot = false; return; }
  const held = s.jobs.filter(j => j.state === 'held'); if ((only === 'held' && !held.length) || (!['all', 'held'].includes(only) && !s.slots.some(x => x.id === only))) only = 'all';
  document.querySelectorAll('#view button').forEach(b => b.setAttribute('aria-pressed', b.dataset.view === view)); drawBar(); $('atLogin').checked = s.atLogin; $('login').hidden = !s.on;
  if (view === 'list') { drawSide(held); drawList(); } else drawLanes(held); s.jobs.forEach(j => known.add(j.id)); boot = false;
}
function setView(v) { view = v; kit.call('view', v); draw(S); }
document.querySelectorAll('#view button').forEach(b => { b.prepend(mark(b.dataset.view)); b.onclick = () => setView(b.dataset.view); }); $('more').append(mark('plus')); $('more').onclick = e => choosePrinter(e.currentTarget);
$('on').onchange = () => kit.call('turn', $('on').checked); $('atLogin').onchange = () => kit.call('at-login', $('atLogin').checked);

// ---------- dropping files on the window
let deep = 0; const dragged = e => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
addEventListener('dragenter', e => { if (dragged(e) && S && S.slots.length) { deep++; $('over').hidden = false; } }); addEventListener('dragleave', () => { if (deep && !--deep) $('over').hidden = true; }); addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', async e => { e.preventDefault(); deep = 0; $('over').hidden = true; if (!S || !S.slots.length || !dragged(e)) return; const r = await kit.call('drop', [...e.dataTransfer.files].map(f => kit.path(f))); if (r.no) toast(`${count(r.no, 'file')} skipped. Slipfeed prints PDF, PNG and JPG.`); });

kit.on('state', draw); booted.then(async () => { const s = await kit.call('state'); view = s.view; draw(s); });
