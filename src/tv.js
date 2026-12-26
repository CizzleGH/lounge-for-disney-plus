if (location.protocol !== 'https:') return;
if (self !== top) {
  connectPlayerFrame();
  return;
}
let player;
const disney = site === 'DisneyPlus';
const primary = new URL(home).hostname;
const brand = disney ? 'Disney+' : 'Crunchyroll';
const official = location.hostname === primary;
// Hide the marketing layout only while the first complete TV row is being prepared.
const entry =
  official &&
  (disney ? /^\/(home\/?)?$/.test(location.pathname) : location.pathname.includes('/videos/'));
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
let launch;
function reveal() {
  if (launch) {
    const splash = launch;
    launch = null;
    const remove = () => {
      document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== splash);
    };
    if (reduceMotion.matches) return remove();
    splash.insertRule('html::after {opacity:0;transition:opacity 250ms ease-out}', 1);
    setTimeout(remove, 280);
  }
}
if (entry && !sessionStorage.getItem('lounge-site')) {
  launch = new CSSStyleSheet();
  const splash = disney ? 'radial-gradient(at 50% 0,#17697a,#070e1b 75%)' : '#101114';
  launch.replaceSync(
    'html::after{content:"' +
      brand +
      '";display:grid;place-items:center;background:' +
      splash +
      ';color:' +
      (disney ? 'white' : '#ff812d') +
      ';position:fixed;inset:0;z-index:2147483646;font:700 5vw "Segoe UI",sans-serif;pointer-events:none}',
  );
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, launch];
  setTimeout(reveal, 4100);
}
const post = (action) => window.ipc?.postMessage(action);
// Only a stationary TV catalogue opts in. A new document (including a
// sign-in or player page) must clear any hint left by the previous page.
post('memory:active');
const quietPeriod = 10000;
let quietUntil = 0, idleTimer = 0, idle = false;
function checkIdle() {
  idleTimer = 0;
  const remaining = quietUntil - performance.now();
  if (remaining > 0) {
    idleTimer = setTimeout(checkIdle, remaining);
  } else if (mode && !view && !document.hidden && !player?.active() &&
      !/\/(watch|play)\//.test(location.pathname) &&
      !all('video').some(v => !v.paused && !v.ended)) {
    idle = true;
    post('memory:idle');
  }
}
function activity() {
  if (idle) {
    idle = false;
    post('memory:active');
  }
  if (!mode) return;
  quietUntil = performance.now() + quietPeriod;
  if (!idleTimer) idleTimer = setTimeout(checkIdle, quietPeriod);
}
const all = (q, el = document) => Array.from(el.querySelectorAll(q));
const shown = (e) =>
  e &&
  e.offsetWidth > 1 &&
  e.offsetHeight > 1 &&
  getComputedStyle(e).visibility !== 'hidden' &&
  !e.closest('[hidden],[inert],[aria-hidden=true]');
const safeLink = (a) => a?.origin === location.origin && a.protocol === 'https:';
const paths = {
  menu: 'M3 6h18M3 12h18M3 18h18',
  home: 'M3 11 12 3l9 8v10h-6v-7H9v7H3Z',
  search: 'M17 17l5 5 M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0',
  watchlist: 'M12 4v16 M4 12h16',
  star: 'm12 2 3 6.4 7 .8-5.1 5 1.3 7L12 18l-6.2 3.2 1.3-7-5.1-5 7-.8Z',
  new: 'M14 2 4 14h7l-1 8 10-13h-7Z',
  list: 'M3 6h14M3 12h18M3 18h10',
  series: 'M2 7h20v14H2zM8 2l4 5 4-5',
  movies: 'M2 8h20v13H2zM2 8l-1-3 19-3 1 3ZM6 5l2 2m4-3 2 2',
  gear: 'M12 16a4 4 0 1 1 0-8 4 4 0 0 1 0 8M9 4l1-2h4l1 2 2 1 2-.4 2 3.4-1.5 2v4l1.5 2-2 3.4-2-.4-2 1-1 2h-4l-1-2-2-1-2 .4L3 16l1.5-2v-4L3 8l2-3.4L7 5Z',
  user: 'M4 21a8 7 0 0 1 16 0M17 8a5 5 0 1 1-10 0 5 5 0 1 1 10 0',
  right: 'M9 5l7 7-7 7',
  left: 'M15 5l-7 7 7 7',
  play: 'M6 3v18l15-9Z',
  back: 'M10 5l-7 7 7 7M3 12h18',
};
function node(tag, cls = '', txt = '') {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (txt) el.textContent = txt;
  return el;
}
function icon(name) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  el.setAttribute('viewBox', '0 0 24 24');
  const p = document.createElementNS(el.namespaceURI, 'path');
  p.setAttribute('d', paths[name]);
  el.append(p);
  el.ariaHidden = 'true';
  return el;
}
// Decode about a screen ahead, including sideways in nested Disney rows.
// Keep the image once visited so reversing direction is immediate.
const pendingArt = new WeakMap();
function loadArt(img) {
  const url = pendingArt.get(img);
  if (!url) return;
  nearby.unobserve(img);
  pendingArt.delete(img);
  img.src = url;
}
const nearby = new IntersectionObserver(entries => {
  for (const e of entries) if (e.isIntersecting) loadArt(e.target);
}, { rootMargin: '60% 65%', scrollMargin: '60% 65%' });
function pic(src, label, cls = '', defer = false) {
  const i = node('img', cls);
  i.alt = label || '';
  i.decoding = 'async';
  if (defer && 'scrollMargin' in nearby) {
    pendingArt.set(i, src);
    nearby.observe(i);
  } else {
    if (defer) i.loading = 'lazy';
    i.src = src;
  }
  return i;
}
function btn(label, action, cls = '', glyph) {
  const b = node('button', cls);
  b.type = 'button';
  b.ariaLabel = label;
  if (glyph) b.append(icon(glyph));
  b.append(node('span', '', label));
  b.onclick = action;
  b.onpointermove = (e) => {
    if ((e.movementX || e.movementY) && target !== b && (!view || panel.contains(b)))
      focus(b, false);
  };
  return b;
}
function style(root, text) {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(text);
  root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
}
let host,
  root,
  screen,
  panel,
  target,
  prior,
  mode = '',
  view = '',
  page = '',
  siteTarget,
  ready = false;
let updateGraphics,
  nav = [],
  heroTimer,
  rotate = () => {},
  generation = 0,
  graphics = gpu;
const controls =
  'a[href],button,input,textarea,select,[tabindex],[role="button"],[role="link"],[role="tab"],[role="option"]';
const ignoreFields = (e) =>
  e?.matches(
    'input:not([type=button],[type=submit],[type=checkbox],[type=radio]),textarea,[contenteditable=true],select',
  );
const rememberKey = 'lounge-return:' + location.pathname;
const website = () => sessionStorage.getItem('lounge-site') === 'yes';
const rail = () => root?.querySelector('.rail');
// Focus changes immediately. Move only the TV viewport that needs to catch
// up, so crossing a shelf doesn't restart an in-flight vertical scroll.
const pans = new Map();
function stopPan(box) {
  cancelAnimationFrame(pans.get(box)?.frame);
  pans.delete(box);
}
function panTo(box, end, horizontal = false) {
  const axis = horizontal ? 'scrollLeft' : 'scrollTop';
  const max = horizontal ? box.scrollWidth - box.clientWidth : box.scrollHeight - box.clientHeight;
  end = Math.max(0, Math.min(max, Math.round(end)));
  const active = pans.get(box);
  if (active?.end === end) return;
  stopPan(box);
  const start = box[axis];
  if (reduceMotion.matches || Math.abs(start - end) < 2) {
    box[axis] = end;
    return;
  }
  const duration = active ? 175 : horizontal ? 240 : 295;
  const begin = performance.now();
  const pan = { end };
  function step(now) {
    if (!box.isConnected) return stopPan(box);
    const t = Math.min(1, Math.max(0, now - begin) / duration);
    box[axis] = end + (start - end) * (1 - t) ** 3;
    if (t < 1) pan.frame = requestAnimationFrame(step);
    else pans.delete(box);
  }
  pans.set(box, pan);
  pan.frame = requestAnimationFrame(step);
}
reduceMotion.addEventListener('change', () => {
  if (!reduceMotion.matches) return;
  for (const [box, pan] of pans) {
    stopPan(box);
    box[box.matches('.track') ? 'scrollLeft' : 'scrollTop'] = pan.end;
  }
});
function revealFocus(button) {
  const rect = button.getBoundingClientRect();
  const track = button.closest('.track');
  if (track) {
    const bounds = track.getBoundingClientRect();
    const pad = innerWidth * .0075;
    const left = track.scrollLeft + rect.left - bounds.left - pad;
    const right = track.scrollLeft + rect.right - bounds.right + pad;
    const goal = pans.get(track)?.end ?? track.scrollLeft;
    panTo(track, Math.min(left, Math.max(right, goal)), true);
  }
  const box = button.closest('main,.grid,.categories,.drawer,.matches,.transport-options');
  if (!box) return;
  if (button.matches('.login,.feature')) return panTo(box, 0);
  const bounds = box.getBoundingClientRect();
  const top = box.scrollTop + rect.top - bounds.top - innerHeight * (track ? .085 : .025);
  const bottom = box.scrollTop + rect.bottom - bounds.bottom + innerHeight * .055;
  const goal = pans.get(box)?.end ?? box.scrollTop;
  panTo(box, Math.min(top, Math.max(bottom, goal)));
}
function focus(b, reveal = true) {
  if (!b || !b.isConnected || b.disabled) return;
  clearSite();
  target?.classList.remove('hot');
  target = b;
  loadArt(b.querySelector('img'));
  b.classList.add('hot');
  b.focus({ preventScroll: true });
  rail()?.classList.toggle('wide', b.closest('.rail') != null);
  if (reveal) revealFocus(b);
  if (b.dataset.return) sessionStorage.setItem(rememberKey, b.dataset.return);
}
function clearSite() {
  siteTarget?.removeAttribute('data-lounge-focus');
  siteTarget = null;
}
function selectSite(el) {
  if (!el) return;
  clearSite();
  siteTarget = el;
  el.dataset.loungeFocus = '';
  el.focus({ preventScroll: true });
  el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}
function nextIn(list, current, dir) {
  const horizontal = dir === 'left' || dir === 'right',
    sign = dir === 'right' || dir === 'down' ? 1 : -1;
  if (!current || !list.includes(current)) return list[0];
  const pos = (e) => {
    const r = e.getBoundingClientRect();
    return horizontal
      ? [r.x + r.width / 2, r.y + r.height / 2, r.height]
      : [r.y + r.height / 2, r.x + r.width / 2, r.width];
  };
  const [x, y, h] = pos(current);
  let best,
    score = Infinity;
  for (const el of list) {
    if (el === current) continue;
    const [a, b, k] = pos(el),
      delta = (a - x) * sign,
      off = Math.abs(b - y);
    if (delta < 4) continue;
    const weight = delta + off * 1.6 + Math.max(0, off - (h + k) * 0.48) * 6;
    if (weight < score) {
      score = weight;
      best = el;
    }
  }
  return best;
}
function dialog() {
  for (const q of [
    '#onetrust-pc-sdk',
    '#onetrust-banner-sdk',
    '[aria-modal=true]',
    '.erc-anonymous-consent',
    '[role=dialog]:not(.onboarding-popover)',
  ]) {
    const el = all(q).find(
      (item) =>
        shown(item) &&
        !(player?.active() && item.querySelector('video,iframe[data-lounge-cinema]')),
    );
    if (el) return el;
  }
}
function refreshPage() {
  activity();
  nearby.disconnect();
  rotate = () => {};
  for (const box of pans.keys()) stopPan(box);
  clearInterval(heroTimer);
  generation++;
  screen.replaceChildren();
  mode = '';
  nav = [];
  view = '';
  document.documentElement.removeAttribute('data-lounge-tv');
  if (target && !target.isConnected) target = null;
}
function mount(kind) {
  refreshPage();
  mode = kind;
  activity();
  screen.className = kind;
  document.documentElement.dataset.loungeTv = kind;
  requestAnimationFrame(reveal);
}
let dismissal;
function openPanel(title, subtitle = '') {
  activity();
  player?.hide();
  if (!view) prior = target;
  reveal();
  view = title;
  dismissal?.cancel();
  dismissal = null;
  panel.inert = false;
  panel.replaceChildren();
  panel.className = 'visible';
  const drawer = node('section', 'drawer');
  drawer.setAttribute('role', 'dialog');
  drawer.ariaLabel = title;
  drawer.append(node('small', '', brand), node('h1', '', title));
  if (subtitle) drawer.append(node('p', '', subtitle));
  panel.append(drawer);
  panel.onclick = (e) => {
    if (e.target === panel) closePanel();
  };
  return drawer;
}
function closePanel() {
  activity();
  if (!view) return;
  view = '';
  panel.inert = true;
  const clear = () => {
    panel.className = '';
    panel.replaceChildren();
    dismissal = null;
  };
  if (reduceMotion.matches) clear();
  else {
    const fade = panel.animate([{ opacity: getComputedStyle(panel).opacity }, { opacity: 0 }],
      { duration: 160, easing: 'ease-out' });
    dismissal = fade;
    fade.onfinish = () => { if (dismissal === fade) clear(); };
    if (panel.firstChild?.matches('.drawer'))
      panel.firstChild.animate({ translate: ['0', '-1.6vw'] }, { duration: 165, easing: 'ease-in' });
  }
  if (prior?.isConnected) focus(prior, false);
  else target = null;
  prior = null;
}
function officialLink(pattern, fallback) {
  const a = all('a[href]').find((a) => safeLink(a) && pattern.test(a.pathname));
  if (a) location.assign(a.href);
  else if (fallback) location.assign(fallback);
  else signIn();
}
function signIn() {
  const login = all('a[href]').find(
    (a) =>
      (safeLink(a) && /\/(identity\/login|login)(\/|$)/.test(a.pathname)) ||
      (a.hostname === 'sso.crunchyroll.com' &&
        a.protocol === 'https:' &&
        a.pathname === '/authorize' &&
        /log in|sign in/i.test(a.textContent)),
  );
  if (login) login.click();
  else location.assign(disney ? '/identity/login' : '/login');
}
function settings() {
  const drawer = openPanel('Lounge', 'Controller and display');
  const visit = btn(website() ? 'Return to TV view' : 'Use standard website', () => {
    if (website()) {
      sessionStorage.removeItem('lounge-site');
      post('home');
    } else {
      sessionStorage.setItem('lounge-site', 'yes');
      player?.sync();
      closePanel();
      refreshPage();
      window.scrollTo(0, 0);
    }
  });
  const toggle = btn('Hardware acceleration', () => post('graphics'));
  const label = () => {
    toggle.textContent =
      'Hardware acceleration  ·  ' +
      (graphics ? 'On' : 'Off') +
      (graphics !== gpu ? '  (restart)' : '');
  };
  label();
  updateGraphics = (e) => {
    if (e.detail.ok) {
      graphics = e.detail.on;
      label();
    } else toggle.textContent = 'Could not save setting';
  };
  drawer.append(
    btn('Resume', closePanel),
    btn(
      'Home',
      () => {
        sessionStorage.removeItem('lounge-site');
        post('home');
      },
      '',
      'home',
    ),
    btn('Search', search, '', 'search'),
    btn('Full screen / window', () => post('fullscreen')),
    toggle,
    visit,
    btn('Open in Microsoft Edge', () => post('open')),
    btn('Quit Lounge', () => post('close')),
    node('p', 'foot', 'D-pad or left stick to move   ·   A to select   ·   B to go back'),
  );
  focus(drawer.querySelector('button'));
}
function search() {
  if (!disney) {
    keyboard();
    return;
  }
  if (!mode || !document.querySelector('a[href*="/identity/login"]')) {
    officialLink(/\/search\/?$/, '/search');
    return;
  }
  keyboard(true);
}
function keyboard(local = false) {
  const drawer = openPanel(
    'Search',
    local ? 'Search the titles on this page' : 'Search Crunchyroll',
  );
  drawer.classList.add('keyboard');
  if (!local) drawer.classList.add('compact');
  const readout = node('output'),
    keys = node('div', 'keys'),
    results = node('div', 'matches');
  let value = '';
  const change = (t) => {
    value = t.slice(0, 90);
    readout.textContent = value || 'Type a title';
    if (local) {
      const seen = new Set();
      results.replaceChildren();
      for (const a of all('a[href*="/browse/"]')) {
        const name = a.ariaLabel;
        if (
          !safeLink(a) ||
          !name ||
          seen.has(name) ||
          !name.toLowerCase().includes(value.toLowerCase())
        )
          continue;
        seen.add(name);
        results.append(btn(name, () => location.assign(a.href)));
        if (seen.size === 12) break;
      }
      if (!seen.size) results.append(node('p', '', 'No matches on this page.'));
    }
  };
  for (const letter of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890')
    keys.append(btn(letter, () => change(value + letter)));
  keys.append(
    btn('Space', () => change(value + ' '), 'double'),
    btn('Delete', () => change(value.slice(0, -1)), 'double'),
    btn('Clear', () => change(''), 'double'),
  );
  const submit = () => {
    if (!local && value.trim()) location.assign('/search?q=' + encodeURIComponent(value.trim()));
    else focus(results.querySelector('button'));
  };
  drawer.append(readout, keys, btn(local ? 'View matches' : 'Search', submit, 'submit'), results);
  drawer.typeKey = (k) => {
    if (k === 'Backspace') change(value.slice(0, -1));
    else change(value + k);
  };
  change('');
  focus(keys.firstChild);
}
function back() {
  if (view) {
    closePanel();
    return;
  }
  if (document.fullscreenElement) {
    document.exitFullscreen().catch(() => {});
    return;
  }
  if (!mode && location.pathname !== '/' && history.length < 2) {
    post('home');
    return;
  }
  if (mode === 'disney' && !target?.closest('.rail')) {
    focus(rail().querySelector('button'));
    return;
  }
  if (mode === 'crunchy' && target?.closest('.grid')) {
    focus(screen.querySelector('.active'));
    return;
  }
  if (location.href === home || history.length < 2) settings();
  else history.back();
}

function crunchyMenu() {
  const el = openPanel('Menu');
  el.append(
    btn('Browse', () => post('home'), '', 'list'),
    btn('Search', () => keyboard(), '', 'search'),
    btn('Watchlist', () => officialLink(/\/watchlist$/, '/watchlist'), '', 'watchlist'),
    btn('History', () => officialLink(/\/history$/, '/history')),
    btn('Simulcast', () => officialLink(/\/simulcast$/, '/simulcast')),
    btn(
      'Account',
      () => {
        if (document.querySelector('header a[href*="sso.crunchyroll.com"]')) signIn();
        else location.assign('/account/preferences');
      },
      '',
      'user',
    ),
    btn('Lounge', settings, '', 'gear'),
  );
  focus(el.querySelector('button'));
}
function details(a, img, title) {
  const source = a.parentElement;
  const text = source.innerText
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
  const summary = text.find((t) => t.length > 65 && t !== title) || '';
  const metadata = text.filter((t) => /^\d[\d,]* (Season|Episode)/i.test(t)).join('  •  ');
  const drawer = openPanel(title);
  drawer.className = 'detail';
  drawer.prepend(pic(img, '', 'wash'));
  drawer.append(pic(img, title, 'cover'));
  if (metadata) drawer.append(node('p', 'meta', metadata));
  drawer.append(node('p', 'synopsis', summary));
  const open = btn('Episodes & details', () => location.assign(a.href), '', 'play');
  drawer.append(open, btn('Back to browse', closePanel, '', 'back'));
  focus(open);
}
function crunch() {
  const cards = all('.browse-card a[class*="browse-card__poster-wrapper"]');
  if (!cards.length) return;
  if (mode !== 'crunchy') {
    mount('crunchy');
    const head = node('header'),
      side = node('nav', 'categories'),
      grid = node('section', 'grid');
    head.append(
      btn('Menu', crunchyMenu, '', 'menu'),
      node('h1', '', 'Browse'),
      btn('Search', () => keyboard(), '', 'search'),
    );
    const cats = all('header a[href*="/videos/"]').filter((a) => safeLink(a));
    const links = new Map();
    for (const a of cats) if (a.textContent.trim()) links.set(a.pathname, a);
    for (const [slug, name] of [
      ['popular', 'Popular'],
      ['new', 'Newly Added'],
      ['alphabetical', 'A - Z'],
    ]) {
      const a = cats.find((a) => a.pathname.endsWith('/' + slug));
      const path = a?.pathname || '/videos/' + slug;
      side.append(
        btn(
          name,
          () => location.assign(path),
          path === location.pathname ? 'active' : '',
          { popular: 'star', new: 'new', alphabetical: 'list' }[slug],
        ),
      );
      links.delete(path);
    }
    for (const [path, a] of links)
      side.append(
        btn(
          a.textContent.trim(),
          () => location.assign(path),
          path === location.pathname ? 'active' : '',
        ),
      );
    if (!side.querySelector('.active')) side.firstChild.classList.add('active');
    screen.append(head, side, grid);
    grid.addEventListener(
      'scroll',
      () => {
        if (grid.scrollTop + grid.clientHeight > grid.scrollHeight - 600) {
          const last = all('.browse-card').at(-1);
          last?.scrollIntoView({ block: 'end' });
        }
      },
      { passive: true },
    );
    focus(side.querySelector('.active'));
  }
  const grid = screen.querySelector('.grid');
  if (cards.length === grid.children.length) return;
  for (const a of cards.slice(grid.children.length)) {
    if (!safeLink(a)) continue;
    const i = a.querySelector('img[alt]:not([alt=""])') || all('img', a).at(-1);
    const title = i?.alt || a.parentElement.querySelector('h3,h2')?.textContent;
    const url = i?.src || i?.currentSrc;
    if (!title || !url) break;
    const tile = btn(title, () => details(a, url, title), 'poster');
    const art = pic(url, '', '', true);
    tile.prepend(art);
    tile.dataset.return = a.pathname;
    grid.append(tile);
    if (a.pathname === sessionStorage.getItem(rememberKey)) focus(tile);
  }
}
function disneyRows() {
  const rows = [];
  let row;
  for (const a of all(
    'h2,h3,[role=heading],a[href*="/browse/"],a[href*="/movies/"],a[href*="/series/"],a[href*="/play/"]',
  )) {
    if (a.tagName !== 'A') {
      const heading = a.textContent.split('\n')[0].trim();
      if (heading && heading.length < 80) row = { name: heading, items: [] };
      continue;
    }
    if (!safeLink(a) || a.closest('nav,header,footer')) continue;
    const i = a.querySelector('img'),
      title = a.ariaLabel || i?.alt?.replace(/^thumbnail - /i, '');
    const src = i?.src || i?.currentSrc;
    if (!src || !title || !src.startsWith('https:')) continue;
    const hub = a.pathname.includes('/browse/page-');
    if (!row || (row.hub !== undefined && row.hub !== hub))
      row = { name: hub ? 'Brands' : 'Featured', items: [] };
    if (!row.items.length) {
      row.hub = hub;
      rows.push(row);
    }
    if (row.items.some((t) => t.href === a.href)) continue;
    const portrait = (i.height > i.width && i.width > 0) || i.src.includes('top_ranked');
    row.items.push({ title, src, href: a.href, portrait });
  }
  return rows.filter((r) => r.items.length >= 2);
}
async function featureInfo(item) {
  // Only request public title pages. Account and playback data stay in Disney's own UI.
  if (
    !item.href.includes('/browse/entity-') ||
    !document.querySelector('a[href*="/identity/login"]')
  )
    return {};
  try {
    const response = await fetch(item.href, {
      credentials: 'omit',
      redirect: 'error',
      signal: AbortSignal.timeout(4500),
    });
    if (!response.ok) return {};
    const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
    const art = all('img', doc).filter(
      (i) => i.src.startsWith('https://disney.images.edge.bamgrid.com/') && i.alt === item.title,
    );
    const bg = art.find((i) => i.src.includes('/compose?'))?.src;
    const logo = art.find((i) => i.src.includes('/trim?'))?.src;
    return { bg, logo, desc: doc.querySelector('meta[name="description"]')?.content || '' };
  } catch {
    return {};
  }
}
function disneyHome(rows) {
  mount('disney');
  const token = generation;
  const rail = node('nav', 'rail'),
    shelves = node('main'),
    hero = node('section', 'hero'),
    dots = node('div', 'dots');
  const logo = document.querySelector('img[alt="Disney+ Logo"]');
  const header = node('header');
  header.append(logo ? pic(logo.src, 'Disney+') : node('strong', '', 'Disney+'));
  const guest = !!document.querySelector('a[href*="/identity/login"]');
  if (guest) header.append(btn('Log In', signIn, 'login'));
  else
    header.append(
      btn('Profile', () => officialLink(/\/profiles/, '/select-profile'), 'login', 'user'),
    );
  const links = [
    [
      'Home',
      'home',
      () => {
        focus(hero.querySelector('.feature'));
      },
    ],
    ['Search', 'search', search],
    ['Watchlist', 'watchlist', () => officialLink(/\/watchlist\/?$/)],
    ['Movies', 'movies', () => goRow(/movies/i, '/movies')],
    ['Series', 'series', () => goRow(/series/i, '/series')],
    ['Lounge', 'gear', settings],
  ];
  for (const [name, glyph, fn] of links) rail.append(btn(name, fn, '', glyph));
  const goRow = (pattern, path) => {
    const row = all('.shelf', screen).find((s) => pattern.test(s.ariaLabel));
    if (row) focus(row.querySelector('button'));
    else officialLink(pattern, guest ? '/identity/login' : path);
  };
  screen.append(rail, shelves);
  shelves.append(header, hero);
  const feature = btn('Featured', () => location.assign(picks[displayed].href), 'feature');
  const choices = rows.filter((r) => !r.hub && !/live and upcoming/i.test(r.name));
  const picks = choices
    .filter((r) => !r.items[0].portrait)
    .flatMap((r) => r.items)
    .slice(0, 6);
  if (!picks.length) picks.push(...(choices[0] || rows.find((r) => !r.hub)).items.slice(0, 5));
  // Lead with a feature-length title when a matching movie row is present.
  const movies = rows.find((r) => /movies/i.test(r.name));
  const featured = picks.findIndex((m) => movies?.items.some((t) => t.href === m.href));
  if (featured > 0) picks.unshift(...picks.splice(featured, 1));
  let index = 0,
    displayed = 0,
    sequence = 0;
  const previous = btn('Previous', () => rotate(-1), 'arrow prev', 'left');
  const next = btn('Next', () => rotate(1), 'arrow next', 'right');
  hero.append(feature, previous, next, dots);
  for (const [n, item] of picks.entries()) dots.append(btn(item.title, () => rotate(n - index)));
  rotate = async (step) => {
    const seq = ++sequence;
    index = (index + step + picks.length) % picks.length;
    const item = picks[index];
    const imageSrc = item.src.replace(/width=\d+/, 'width=1280');
    const make = (url, logo, desc) => {
      const slide = node('div', 'slide'),
        art = pic(url, '', 'scene'),
        copy = node('div', 'copy');
      if (logo) {
        const mark = pic(logo, item.title, 'mark');
        mark.onerror = () => mark.replaceWith(node('h1', '', item.title));
        copy.append(mark);
      } else if (url !== imageSrc) copy.append(node('h1', '', item.title));
      if (desc && url !== imageSrc) copy.append(node('p', '', desc));
      slide.append(art, copy);
      return slide;
    };
    if (!feature.querySelector('.slide')) {
      feature.append(make(imageSrc));
      feature.ariaLabel = item.title;
      dots.children[index].classList.add('on');
    }
    const info = await (item.info ??= featureInfo(item));
    if (generation !== token || seq !== sequence) return;
    const slide = make(info.bg || imageSrc, info.logo, info.desc);
    try {
      await slide.querySelector('img').decode();
    } catch {
      const art = slide.querySelector('.scene');
      art.src = item.src;
      try { await art.decode(); } catch { return; }
    }
    if (generation !== token || seq !== sequence) return;
    // A burst of presses can overlap the dissolve. Keep only the most
    // recent outgoing scene, with its pan running until the fade finishes.
    const old = feature.lastElementChild;
    for (const prior of all('.slide', feature)) if (prior !== old) prior.remove();
    displayed = index;
    feature.ariaLabel = item.title;
    all('button', dots).forEach((b, i) => b.classList.toggle('on', i === index));
    feature.append(slide);
    const dissolve = slide.getAnimations()[0];
    if (dissolve) dissolve.finished.then(() => old.remove(), () => old.remove());
    else old.remove();
  };
  rotate(0);
  heroTimer = setInterval(() => {
    if (!document.hidden && !view && shelves.scrollTop < 50 && !hero.matches(':hover') && !dialog())
      rotate(1);
  }, 11000);
  for (const row of rows) {
    const shelf = node('section', 'shelf' + (row.hub ? ' hubs' : ''));
    shelf.ariaLabel = row.name;
    const track = node('div', 'track');
    if (!row.hub) shelf.append(node('h2', '', row.name));
    shelf.append(track);
    shelves.append(shelf);
    for (const item of row.items) {
      const tile = btn(
        item.title,
        () => location.assign(item.href),
        'tile' + (item.portrait ? ' tall' : ''),
      );
      const art = pic(item.src, '', '', true);
      art.onerror = () => tile.classList.add('failed');
      tile.dataset.return = item.href;
      tile.prepend(art);
      track.append(tile);
    }
  }
  const last = sessionStorage.getItem(rememberKey);
  focus(all('.tile', shelves).find((e) => e.dataset.return === last) || feature);
}

function move(dir) {
  if (view) {
    const buttons = all('button', panel);
    focus(nextIn(buttons, target, dir));
    return;
  }
  if (mode === 'disney') {
    const feature = screen.querySelector('.feature'),
      login = screen.querySelector('.login');
    const list = all('button', rail()),
      tracks = all('.track', screen);
    if (list.includes(target)) {
      if (dir === 'right') focus(nav[0] || feature);
      else if (dir !== 'left') focus(list[list.indexOf(target) + (dir === 'down' ? 1 : -1)]);
      return;
    }
    const side = () => {
      nav[0] = target;
      focus(list[0], false);
    };
    if (target === login) {
      if (dir === 'down') focus(feature);
      else if (dir === 'left') side();
      return;
    }
    const track = target?.closest('.track');
    if (!track) {
      if (dir === 'up') focus(login);
      if (dir === 'down') focus(tracks[0].firstChild);
      if (dir === 'left') side();
      if (dir === 'right') rotate(1);
      return;
    }
    const index = Array.from(track.children).indexOf(target);
    if (dir === 'left' && index === 0) {
      side();
      return;
    }
    if (dir === 'up' || dir === 'down') {
      const i = tracks.indexOf(track) + (dir === 'up' ? -1 : 1);
      if (i < 0) {
        focus(feature);
        return;
      }
      const row = tracks[i];
      if (row) focus(row.children[Math.min(index, row.children.length - 1)]);
    } else focus(track.children[index + (dir === 'right' ? 1 : -1)]);
    return;
  }
  if (mode === 'crunchy') {
    const side = screen.querySelector('.categories'),
      grid = screen.querySelector('.grid');
    const isCard = target?.parentElement === grid;
    const header = screen.querySelector('header');
    if (target?.parentElement === header) {
      if (dir === 'down')
        focus(target === header.firstChild ? side.querySelector('.active') : grid.firstChild);
      else if (dir === 'right' || dir === 'left')
        focus(dir === 'left' ? header.firstChild : header.lastChild);
      return;
    }
    const el = isCard ? grid : side;
    const i = Array.from(el.children).indexOf(target);
    if (dir === 'left' && (!isCard || i % 5 === 0)) {
      if (isCard) {
        nav[0] = target;
        focus(side.querySelector('.active'));
      } else crunchyMenu();
    } else if (dir === 'right' && !isCard) focus(nav[0] || grid.firstChild);
    else if (dir === 'up' && i < (isCard ? 5 : 1))
      focus(isCard ? header.lastChild : header.firstChild);
    else if (!(dir === 'right' && i % 5 === 4))
      focus(
        el.children[i + { up: isCard ? -5 : -1, down: isCard ? 5 : 1, left: -1, right: 1 }[dir]],
      );
  }
}
function nativeControls(dir, area) {
  const list = all(controls, area || document).filter(
    (e) => shown(e) && !e.disabled && e.tabIndex >= 0 && !e.closest('footer'),
  );
  const here = list.includes(siteTarget) ? siteTarget : document.activeElement;
  if (dir === 'ok') {
    if (!list.includes(here) || (!siteTarget && area)) {
      selectSite(list[0]);
      return;
    }
    if (ignoreFields(here)) here.focus();
    else here.click();
    return;
  }
  const el = nextIn(list, here, dir);
  if (el) selectSite(el);
  else if (!area)
    window.scrollBy({
      top: innerHeight * (dir === 'down' ? 0.65 : dir === 'up' ? -0.65 : 0),
      behavior: reduceMotion.matches ? 'instant' : 'smooth',
    });
}
function input(key) {
  if (!ready) return;
  activity();
  if (key === 'full') {
    post('fullscreen');
    return;
  }
  if (key === 'menu') {
    if (view) closePanel();
    else settings();
    return;
  }
  const modal = dialog();
  if (!view && modal) {
    if (key === 'back') {
      if (siteTarget) {
        siteTarget.blur();
        clearSite();
      } else settings();
      return;
    }
    nativeControls(key, modal);
    return;
  }
  if (!view && !mode && player?.handle(key)) return;
  if (key === 'back') {
    if (!mode && siteTarget) {
      siteTarget.blur();
      clearSite();
      return;
    }
    back();
    return;
  }
  if (key === 'search' && !view) {
    if (disney) search();
    else keyboard();
    return;
  }

  if (key === 'jumpBack' || key === 'jumpForward') {
    if (mode === 'disney' && !view) rotate(key === 'jumpBack' ? -1 : 1);
    return;
  }
  if (mode || view) {
    if (key === 'ok') target?.click();
    else move(key);
  } else nativeControls(key);
}
const keys = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  Enter: 'ok',
  Escape: 'back',
  F10: 'menu',
  F11: 'full',
  '/': 'search',
};
function onKey(e) {
  if (!ready || e.altKey || e.metaKey || e.ctrlKey || e.isComposing) return;
  if (view === 'Search' && (e.key.length === 1 || e.key === 'Backspace')) {
    e.preventDefault();
    e.stopImmediatePropagation();
    panel.querySelector('.keyboard')?.typeKey(e.key);
    return;
  }
  const key = e.key === ' ' && player?.active() ? 'ok' : keys[e.key];
  if (!key) return;
  if (
    !view &&
    player?.active() &&
    (ignoreFields(e.target) || dialog()) &&
    !['menu', 'full'].includes(key)
  )
    return;
  if (!view && !player?.active() && key !== 'menu' && key !== 'full') {
    if (
      ignoreFields(e.target) ||
      dialog() ||
      (!mode && !siteTarget && key !== 'search' && !key.match(/up|left|right|down/))
    )
      return;
    if (!mode && /\/(watch|play)\//.test(location.pathname)) return;
  }
  e.preventDefault();
  e.stopImmediatePropagation();
  if (!e.repeat || ['left', 'right', 'up', 'down'].includes(key)) input(key);
}
const map = {
  0: 'ok',
  1: 'back',
  3: 'search',
  4: 'jumpBack',
  5: 'jumpForward',
  8: 'menu',
  9: 'full',
  12: 'up',
  13: 'down',
  14: 'left',
  15: 'right',
};
const held = new Map();
function poll() {
  if (!document.hidden && document.hasFocus()) {
    const pad = Array.from(navigator.getGamepads?.() || []).find((p) => p?.mapping === 'standard');
    if (pad) {
      const [x, y] = pad.axes;
      const stick =
        Math.max(Math.abs(x), Math.abs(y)) < 0.55
          ? ''
          : Math.abs(x) > Math.abs(y)
            ? x > 0
              ? 'right'
              : 'left'
            : y > 0
              ? 'down'
              : 'up';
      const now = performance.now();
      for (const [i, key] of Object.entries(map)) {
        if (!pad.buttons[i]?.pressed && key !== stick) {
          held.delete(key);
          continue;
        }
        if ((held.get(key) || 0) > now) continue;
        const repeat = /^(left|right|up|down|jumpBack|jumpForward)$/.test(key);
        held.set(key, repeat ? now + (held.has(key) ? 138 : 360) : Infinity);
        input(key);
      }
    } else held.clear();
  }
  if (
    document.hidden ||
    !document.hasFocus() ||
    !Array.from(navigator.getGamepads?.() || []).some(Boolean)
  )
    setTimeout(poll, 300);
  else requestAnimationFrame(poll);
}
function update() {
  if (!disney) {
    const banner = document.querySelector('#onetrust-banner-sdk');
    host.toggleAttribute('data-terms', shown(document.querySelector('.erc-anonymous-consent')));
    document.documentElement.style.setProperty(
      '--lounge-notice',
      (shown(banner) ? banner.offsetHeight : 0) + 'px',
    );
  }
  if (page !== location.href) {
    page = location.href;
    closePanel();
    refreshPage();
    clearSite();
  }
  if (player?.routeChanged()) player.sync();
  if (website() || !official || view) return;
  const path = location.pathname;
  if (disney) {
    if (!/^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(?:home|browse)?\/?$/i.test(path)) return;
    if (mode) return;
    const rows = disneyRows();
    if (rows.some((r) => !r.hub && r.items.length >= 3)) disneyHome(rows);
  } else if (/\/videos\/[^/]+\/?$/.test(path)) crunch();
}
function init() {
  host = node('lounge-tv');
  if (!disney) host.dataset.cr = '';
  root = host.attachShadow({ mode: 'open' });
  style(root, css);
  style(
    document,
    '[data-lounge-focus]{outline:3px solid white!important;outline-offset:3px!important;scroll-margin:12vh 3vw} html[data-lounge-tv]{scrollbar-width:none} html[data-lounge-tv]::-webkit-scrollbar{display:none} html[data-lounge-tv] .erc-anonymous-consent{position:fixed!important;top:auto!important;bottom:var(--lounge-notice,0px);inset-inline:0;z-index:10001!important;background:#1e2229!important;color:white!important;padding:.8vw 2.5vw!important;box-shadow:0 -2px 18px #0006} html[data-lounge-tv] .erc-anonymous-consent [role=dialog]{display:flex!important;align-items:center;gap:2vw;padding:0!important;text-align:left!important;max-width:none!important;color:white!important} html[data-lounge-tv] .erc-anonymous-consent :is(h2,p){color:white!important;font-size:max(14px,1.1vw)!important;margin:0!important} html[data-lounge-tv] .erc-anonymous-consent a{color:#ffad64!important} html[data-lounge-tv] .erc-anonymous-consent button{flex:none;margin:0!important}',
  );
  screen = node('div');
  panel = node('div');
  panel.id = 'panel';
  root.append(screen, panel);
  document.body.append(host);
  screen.addEventListener(
    'wheel',
    (e) => {
      if (!mode) return;
      const track = e.target.closest('.track');
      stopPan(e.target.closest('main,.grid,.categories'));
      if (track) stopPan(track);
      if (track && (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY))) {
        track.scrollBy({ left: e.deltaX || e.deltaY });
        e.preventDefault();
      }
    },
    { passive: false },
  );
  if (official) player = createPlayer();
  for (const type of ['pointermove','pointerdown','wheel','keydown','playing','pause','ended','visibilitychange','pageshow'])
    addEventListener(type, activity, { capture: true, passive: true });
  screen.addEventListener('scroll', activity, {capture: true, passive: true});
  ready = true;
  update();
  let timer;
  const schedule = () => {
    if (!timer)
      timer = setTimeout(() => {
        timer = 0;
        update();
      }, 260);
  };
  new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
  addEventListener('popstate', schedule);
  addEventListener('resize', schedule);
  addEventListener('lounge-gpu', (e) => updateGraphics?.(e));
  addEventListener(
    'pointerdown',
    (e) => {
      if (e.target !== host) clearSite();
    },
    true,
  );
  addEventListener('keydown', onKey, true);
  requestAnimationFrame(poll);
}
if (document.readyState === 'loading') addEventListener('DOMContentLoaded', init, { once: true });
else init();
