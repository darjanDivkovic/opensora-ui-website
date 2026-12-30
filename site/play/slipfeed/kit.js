/* Shared page code: helpers, icons, light/dark switch, menus, messages, and the plans sheet. Load it before the app's own script. */
/* global ICONS */
const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter(k => k != null)); return n; };
const count = (n, one, many = one + 's') => `${n.toLocaleString('en')} ${n === 1 ? one : many}`;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
function icon(name) { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 256 256'); s.setAttribute('class', 'i'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = ICONS[name]; return s; }
const fillIcons = (root = document) => root.querySelectorAll('[data-i]').forEach(n => { n.prepend(icon(n.dataset.i)); n.removeAttribute('data-i'); });
fillIcons();

// ---------- messages
document.body.append(el('div', { id: 'toast', role: 'status', ariaLive: 'polite' }), el('div', { id: 'pop', hidden: true }));
let toastTimer;
function toast(text, action, ms) { // action: { label, run }
  const t = $('toast'); t.replaceChildren(el('span', { textContent: text }));
  if (action) t.append(el('button', { className: 'link', textContent: action.label, onclick: () => { t.classList.remove('on'); action.run(); } }));
  t.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), ms || (action ? 8000 : 3500));
}

// ---------- menus. They open towards the side with more room
let popFor = null;
function pop(anchor, nodes) {
  if (popFor === anchor) return closePop();
  const p = $('pop'), r = anchor.getBoundingClientRect(); popFor = anchor; p.replaceChildren(...nodes); p.hidden = false; p.style.maxHeight = '';
  const up = r.top > innerHeight / 2, room = (up ? r.top : innerHeight - r.bottom) - 20; p.style.maxHeight = room + 'px';
  p.style.left = Math.max(10, Math.min(innerWidth - p.offsetWidth - 10, r.left + r.width / 2 - p.offsetWidth / 2)) + 'px'; p.style.top = (up ? r.top - p.offsetHeight - 8 : r.bottom + 8) + 'px';
  if (!calm.matches) p.animate([{ opacity: 0, transform: `translateY(${up ? 6 : -6}px) scale(.98)` }, { opacity: 1, transform: 'none' }], { duration: 160, easing: 'cubic-bezier(.2,.9,.3,1)' });
}
function closePop() { $('pop').hidden = true; popFor = null; }
document.addEventListener('pointerdown', e => { if (!$('pop').contains(e.target) && !(popFor && popFor.contains(e.target))) closePop(); }, true);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('pop').hidden) { closePop(); e.stopImmediatePropagation(); } }, true);
const opt = (text, run, more = {}) => { const b = el('button', { className: 'opt', onclick: () => { closePop(); run(); } }, more.icon ? icon(more.icon) : null, el('span', { textContent: text })); if (more.selected) { b.setAttribute('aria-selected', true); b.append(icon('check')); } return b; };

// ---------- light and dark: the new look grows out of the switch
const themeListeners = [];
function showTheme(t) { document.documentElement.dataset.theme = t; document.querySelectorAll('.theme').forEach(b => b.setAttribute('aria-checked', t === 'dark')); themeListeners.forEach(f => f(t)); }
document.querySelectorAll('.theme').forEach(b => {
  b.innerHTML = '<i class="stars"></i><i class="clouds"></i><i class="orb"><i class="moon"></i></i>'; b.setAttribute('role', 'switch'); b.setAttribute('aria-label', 'Dark mode'); b.title = 'Switch between light and dark';
  b.onclick = () => {
    const root = document.documentElement, theme = root.dataset.theme === 'dark' ? 'light' : 'dark', r = b.getBoundingClientRect(); kit.call('kit:theme', theme);
    if (calm.matches) return showTheme(theme);
    const x = r.left + r.width / 2, y = r.top + r.height / 2, far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)); root.classList.add('switching');
    const vt = document.startViewTransition(() => showTheme(theme)); vt.finished.finally(() => root.classList.remove('switching'));
    vt.ready.then(() => root.animate({ clipPath: getComputedStyle(root).getPropertyValue('--reveal').trim() === 'down' ? ['inset(0 0 100% 0)', 'inset(0)'] : [`circle(0 at ${x}px ${y}px)`, `circle(${far}px at ${x}px ${y}px)`] }, { duration: 650, easing: 'cubic-bezier(.45,0,.2,1)', pseudoElement: '::view-transition-new(root)' })).catch(() => {});
  };
});
kit.on('theme', showTheme);

// ---------- plans
document.body.insertAdjacentHTML('beforeend', `<dialog id="plans" aria-labelledby="planTitle">
  <button id="planClose" class="icon" aria-label="Close" title="Close" data-i="x"></button>
  <h2 id="planTitle"></h2><p id="planLead"></p><div id="offers"></div><div id="account"><span></span><button type="button" id="signOut" class="link">Sign out</button></div>
  <form id="keyForm"><div class="top"><label for="key">Licence key</label><span id="using"></span><button type="button" id="forget" class="link">Remove from this PC</button></div>
  <div><input id="key" spellcheck="false" autocomplete="off" placeholder="XXXXXXXX-XXXXXXXX-XXXXXXXX-XXXXXXXX" aria-describedby="keyNote"><button id="activate" class="soft">Activate</button></div>
  <p id="keyNote" role="status" aria-live="polite"></p></form></dialog>`);
fillIcons($('plans'));
let P = { on: false, limit: null };
function showPlan(p) {
  P = p;
  document.querySelectorAll('.plan').forEach(b => { b.hidden = !p.on; b.onclick = () => openPlans(); b.textContent = p.tier === 'pro' ? 'Pro' : 'Upgrade'; b.title = p.limit === null ? 'No limits' : 'Free for up to ' + count(p.limit, p.thing, p.things); });
  if ($('plans').open) fillPlans();
}
const note = (text, bad) => { $('keyNote').textContent = text; $('keyNote').classList.toggle('wrong', !!bad); };
// Registering: the browser opens, and the app hears back by itself.
function googleButton() {
  const b = el('button', { type: 'button', className: 'google', onclick: async () => {
    note('Finish in your browser. This updates by itself.');
    const r = await kit.call('kit:register').catch(err => ({ ok: false, why: err.message }));
    if (!r.ok) return r.why && note(r.why, true); // no reason: they simply clicked again
    $('key').value = ''; $('plans').close(); toast('You’re registered.');
  } });
  b.innerHTML = '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>'; b.append('Continue with Google');
  return b;
}
function offer(title, lines, button, id, main) {
  return el('div', { className: 'offer' }, el('h3', { textContent: title }), ...lines.filter(Boolean).map(t => el('p', { textContent: t })),
    id === 'register' ? googleButton() : el('button', { type: 'button', className: main ? 'primary' : 'soft', textContent: button, onclick: async () => {
      if (!await kit.call('kit:link', id)) return note('That page isn’t set up yet.', true);
      if (id !== 'manage') { note('Finish in your browser, then paste the key from your receipt here.'); $('key').focus(); }
    } }));
}
function fillPlans(why) {
  const pro = P.tier === 'pro', cards = [];
  $('planTitle').textContent = pro ? 'You’re on Pro' : why || 'Do more with ' + document.title;
  $('planLead').textContent = P.offline ? 'Your plan couldn’t be confirmed for a while. Connect to the internet and it comes back by itself.'
    : pro ? `Use as many ${P.things} as you like.` : `The free version covers ${count(P.limit, P.thing, P.things)}.`;
  if (P.tier === 'guest' && P.registered) cards.push(offer('Register', [`Up to ${count(P.registered, P.thing, P.things)}`, 'Costs nothing'], '', 'register'));
  cards.push(pro ? offer('Your plan', ['Change or cancel it on Gumroad'], 'Manage plan', 'manage') : offer(P.once ? 'Monthly' : 'Pro', [P.price, `Unlimited ${P.things}`], P.once ? 'Subscribe' : 'Get Pro', 'pro', true)); if (!pro && P.once) cards.push(offer('Once', [P.once, `Unlimited ${P.things}`], 'Buy once', 'once', true));
  $('offers').replaceChildren(...cards);
  $('account').hidden = !P.email; $('account').firstElementChild.textContent = 'Registered as ' + P.email;
  $('using').textContent = P.key ? 'Using ' + P.key : ''; $('forget').hidden = !P.key;
}
function openPlans(why) { kit.call('kit:saw-plans', !!why); closePop(); note(''); fillPlans(why); if (!$('plans').open) $('plans').showModal(); }
$('planClose').onclick = () => $('plans').close();
$('plans').addEventListener('pointerdown', e => { if (e.target === $('plans')) $('plans').close(); }); // a click outside the sheet
$('plans').addEventListener('keydown', e => e.stopPropagation());
$('signOut').onclick = async () => { await kit.call('kit:sign-out'); note('Signed out.'); };
$('forget').onclick = async () => { await kit.call('kit:forget'); note('Removed. Your key still works if you enter it again.'); };
$('keyForm').onsubmit = async e => {
  e.preventDefault(); $('activate').disabled = true; note('Checking your key');
  const r = await kit.call('kit:activate', $('key').value).catch(err => ({ ok: false, why: err.message }));
  $('activate').disabled = false;
  if (!r.ok) return note(r.why, true);
  $('key').value = ''; $('plans').close(); toast('You’re on Pro. Thank you!');
};
kit.on('plans', showPlan);
// ---------- about: version, update, usage counts. Sits next to the light and dark switch in every app
let A = {};
const update = el('button', { className: 'update', hidden: true, onclick: () => { kit.call('kit:page', 'update'); toast(`Downloading in your browser. Then close ${document.title}, unzip the new one and open it. Your settings stay.`, null, 12000); } });
const aboutButton = el('button', { className: 'icon about', title: 'About', ariaLabel: 'About', onclick: e => pop(e.currentTarget, [
  el('p', { className: 'none', textContent: `${document.title} ${A.version}` }), ...(A.home ? [opt('Website', () => kit.call('kit:page', 'home'), { icon: 'arrow-square-out' }), opt('Privacy', () => kit.call('kit:page', 'privacy'), { icon: 'arrow-square-out' })] : []),
  ...(A.usage.on ? [el('hr'), el('p', { className: 'none', textContent: `Counts how often things are used, never what is in your files. ${A.usage.share === true ? 'It’s on.' : 'It’s off, and what was sent is deleted.'}` }), opt(A.usage.share === true ? 'Turn off usage counts' : 'Turn on usage counts', async () => showAbout(await kit.call('kit:share', A.usage.share !== true)), { icon: A.usage.share === true ? 'x' : 'check' })] : [])]) }, icon('info'));
document.querySelector('.theme')?.after(aboutButton, update);
function showAbout(a) { A = a; update.hidden = !a.newest; update.textContent = 'Get version ' + a.newest; }
kit.on('about', showAbout);
const booted = kit.call('kit:boot').then(b => { document.title = b.name; showTheme(b.theme); showPlan(b.plans); showAbout(b.about); });
