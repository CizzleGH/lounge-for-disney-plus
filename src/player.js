// Runs beside the service's media element. Only normalized transport actions and
// public playback state cross the boundary of Crunchyroll's player frame.
function mediaEndpoint() {
  let video, nativeFocus, strip;
  const visible = (e) =>
    e &&
    e.getClientRects().length &&
    getComputedStyle(e).visibility !== 'hidden' &&
    !e.closest('[hidden],[inert],[aria-hidden=true]');
  const find = (selector) => Array.from(document.querySelectorAll(selector)).find(visible);
  const actions = {
    settings:
      /audio.{0,10}subtitles|subtitle.{0,10}audio|settings|audio-subtitles|subtitle.selector|language.selector/i,
    skip: /skip.{0,4}(?:intro|recap|opening)/i,
    next: /next.{0,4}episode/i,
  };
  function control(which) {
    return Array.from(document.querySelectorAll('button,[role=button],a[aria-label]')).find(
      (b) =>
        !b.disabled &&
        visible(b) &&
        actions[which].test(
          [
            b.ariaLabel,
            b.title,
            b.dataset.testid,
            b.dataset.testId,
            b.dataset.uia,
            b.id,
            b.textContent?.trim().slice(0, 45),
          ].join(' '),
        ),
    );
  }
  function state() {
    video = Array.from(document.querySelectorAll('video'))
      .filter(
        (v) =>
          visible(v) &&
          v.clientWidth >= innerWidth * 0.4 &&
          v.readyState >= 1 &&
          !v.error &&
          !v.ended,
      )
      .sort((a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight)[0];
    if (
      !video ||
      find(
        '.ad-showing,[data-ad-playing="true"],.vjs-ad-playing,.ima-ad-container:not(:empty) video',
      )
    )
      return null;
    if (strip && strip.video !== video) {
      clear();
      return null;
    }
    const skip = control('skip');
    return {
      time: video.currentTime,
      duration: Number.isFinite(video.duration) ? video.duration : 0,
      paused: video.paused,
      muted: video.muted,
      skip: skip
        ? /recap/i.test(skip.textContent + skip.ariaLabel)
          ? 'Skip Recap'
          : 'Skip Intro'
        : '',
      next: !!control('next'),
      settings: !!control('settings'),
      tracks: Array.from(video.textTracks)
        .map((t, i) => ({
          id: i,
          name: t.label || t.language,
          active: t.mode === 'showing',
          kind: t.kind,
        }))
        .filter((t) => t.name && ['subtitles', 'captions'].includes(t.kind)),
    };
  }
  function clear() {
    strip?.finish(false);
    strip = null;
    nativeFocus?.removeAttribute('data-lounge-option');
    nativeFocus = null;
    delete document.documentElement.dataset.loungeTransport;
  }
  function nativeKey(key) {
    const menu =
      find('[role=dialog],[role=menu],[role=listbox],[class*="settings-menu"]') || document;
    const items = Array.from(
      menu.querySelectorAll(
        'button,[role=menuitem],[role=menuitemradio],[role=option],[role=radio],[role=button],input[type=radio],[tabindex="0"]',
      ),
    ).filter((b) => visible(b) && !b.disabled);
    let i = items.indexOf(nativeFocus);
    if (key === 'ok' && i >= 0) {
      nativeFocus.click();
      return;
    }
    i =
      i < 0
        ? 0
        : Math.max(0, Math.min(items.length - 1, i + (['up', 'left'].includes(key) ? -1 : 1)));
    nativeFocus?.removeAttribute('data-lounge-option');
    nativeFocus = items[i];
    if (nativeFocus) {
      nativeFocus.dataset.loungeOption = '';
      nativeFocus.focus({ preventScroll: true });
      nativeFocus.scrollIntoView({ block: 'nearest' });
    }
  }
  function send(key, value) {
    if (key === 'release') {
      clear();
      return;
    }
    if (key === 'finishPreview') {
      strip?.finish(value === true);
      strip = null;
      return;
    }
    if (!video?.isConnected) return;
    if (key === 'preview') {
      if (
        !Number.isFinite(value) ||
        !Number.isFinite(video.duration) ||
        value < 0 ||
        value > video.duration
      )
        return;
      if (!strip) strip = startFilmstrip(video);
      strip.move(value);
      return;
    }
    if (key === 'overlay') {
      document.documentElement.dataset.loungeTransport = '';
      return;
    }
    if (key === 'native') {
      nativeKey(value);
      return;
    }
    if (key === 'toggle') {
      if (video.paused) video.play().catch(() => {});
      else video.pause();
    } else if (key === 'seek' && Number.isFinite(value) && Number.isFinite(video.duration)) {
      video.currentTime = Math.max(0, Math.min(value, video.duration));
    } else if (key === 'mute') video.muted = !video.muted;
    else if (key === 'captions' && Number.isInteger(value)) {
      Array.from(video.textTracks).forEach((track, i) => {
        if (['subtitles', 'captions'].includes(track.kind))
          track.mode = value === i ? 'showing' : 'disabled';
      });
    } else if (key === 'settings' || key === 'service') {
      clear();
      video.dispatchEvent(new MouseEvent('mousemove', { bubbles: true }));
      if (key === 'settings') control('settings')?.click();
    } else if (key === 'skip' || key === 'next') control(key)?.click();
  }
  // Do not hide subtitles, ad controls, dialogs or end-of-episode prompts.
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(
    '[data-lounge-option]{outline:3px solid white!important;outline-offset:-3px!important} html[data-lounge-transport],html[data-lounge-transport] body{scrollbar-width:none!important} html[data-lounge-transport] :is(.vjs-control-bar,.vjs-big-play-button,.shaka-bottom-controls,.shaka-play-button-container,.btm-media-player .controls__container,[data-testid="player-controls"],[data-testid="player-controls-container"],[data-testid="control-bar"],[data-testid="controls"],[data-testid="velocity-controls"]){opacity:0!important;pointer-events:none!important} html[data-lounge-transport] video::-webkit-media-controls{display:none!important}',
  );
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  return { state, send };
}

const playerOrigin = 'https://static.crunchyroll.com';
const parentOrigin = 'https://www.crunchyroll.com';
function connectPlayerFrame() {
  if (site !== 'Crunchyroll' || location.origin !== playerOrigin) return;
  const media = mediaEndpoint();
  let active = false,
    timer;
  addEventListener('message', (e) => {
    if (e.origin !== parentOrigin || e.source !== top || e.data?.type !== 'lounge-command') return;
    const { key, value } = e.data;
    if (key === 'disconnect') {
      clearTimeout(timer);
      media.send('release');
      active = false;
      return;
    }
    if (key !== 'read') media.send(key, value);
    if (key === 'read' || !['overlay', 'native', 'release', 'preview'].includes(key)) {
      const state = media.state();
      active = !!state;
      if (!active) media.send('release');
      top.postMessage({ type: 'lounge-state', state }, parentOrigin);
      clearTimeout(timer);
      timer = setTimeout(() => {
        active = false;
        media.send('release');
      }, 2500);
    }
  });
  addEventListener(
    'keydown',
    (e) => {
      if (
        !active ||
        e.ctrlKey ||
        e.altKey ||
        e.metaKey ||
        e.target.closest('input,textarea,select,[contenteditable=true]')
      )
        return;
      if (
        ![
          'ArrowLeft',
          'ArrowRight',
          'ArrowUp',
          'ArrowDown',
          'Escape',
          'Enter',
          ' ',
          'F10',
          'F11',
        ].includes(e.key)
      )
        return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!e.repeat || e.key.startsWith('Arrow'))
        top.postMessage({ type: 'lounge-key', key: e.key }, parentOrigin);
    },
    true,
  );
}

function createPlayer() {
  const media = mediaEndpoint();
  let state,
    frame,
    lastReport = 0,
    route = '',
    active = false,
    native = false,
    selection = 'toggle',
    seek = null,
    menu = false,
    timer,
    hideTimer;
  const shell = node('section', 'transport ' + (disney ? 'plus' : 'roll'));
  shell.ariaLabel = 'Playback controls';
  const topRow = node('div', 'transport-head'),
    heading = node('div', 'now-playing'),
    title = node('h2'),
    subtitle = node('p');
  const lower = node('div', 'transport-base'),
    row = node('div', 'transport-row'),
    time = node('div', 'transport-time');
  const current = node('span'),
    end = node('span'),
    progress = node('button', 'scrub'),
    bar = node('div'),
    fill = node('i'),
    knob = node('b');
  const options = node('section', 'transport-options'),
    prompt = node('div', 'transport-prompt');
  const buttons = {};
  Object.assign(paths, {
    pause: 'M5 4h5v16H5zm9 0h5v16h-5z',
    captions: 'M2 4h20v14h-4v3l-5-3H2zM5 9h5m3 0h6M5 13h9m3 0h2',
    rewind: 'M4 9a9 9 0 1 1 .2 7M4 3v6h6',
    next: 'M4 4v16l12-8zM20 4v16',
  });
  function button(id, label, glyph) {
    const b = node('button', 'action ' + (id === 'next' ? 'advance' : id));
    b.ariaLabel = label;
    b.title = label;
    if (glyph) b.append(icon(glyph));
    if (id === 'rewind' || id === 'forward') b.append(node('small', '', '10'));
    if (id === 'skip' || id === 'next') b.append(node('span', '', label));
    b.onpointermove = (e) => {
      if (e.movementX || e.movementY) select(id);
    };
    b.onclick = () => {
      select(id);
      activate();
    };
    buttons[id] = b;
    return b;
  }
  heading.append(title, subtitle);
  topRow.append(button('back', 'Back', 'back'), heading);
  const setting = button(
    'settings',
    disney ? 'Audio & Subtitles' : 'Settings',
    disney ? 'captions' : 'gear',
  );
  if (!disney) topRow.append(setting);
  row.append(
    button('rewind', 'Rewind 10 seconds', 'rewind'),
    button('toggle', 'Play', 'play'),
    button('forward', 'Forward 10 seconds', 'rewind'),
  );
  if (disney) row.append(setting);
  bar.append(fill, knob);
  progress.append(bar);
  buttons.track = progress;
  progress.ariaLabel = 'Seek';
  progress.setAttribute('role', 'slider');
  progress.setAttribute('aria-valuemin', '0');
  time.append(current, progress, end);
  lower.append(time);
  if (disney) lower.append(row);
  else shell.append(row);
  prompt.append(button('skip', 'Skip Intro'), button('next', 'Next Episode', 'next'));
  shell.append(topRow, lower, prompt, options);
  root.append(shell);
  const clock = (n) => {
    const s = Math.floor(n || 0),
      p = (v) => String(v).padStart(2, '0');
    return (
      (s >= 3600 ? Math.floor(s / 3600) + ':' : '') + p(Math.floor(s / 60) % 60) + ':' + p(s % 60)
    );
  };
  const send = (key, value) => {
    if (frame)
      frame.contentWindow?.postMessage({ type: 'lounge-command', key, value }, playerOrigin);
    else {
      media.send(key, value);
      if (
        active &&
        state &&
        key !== 'preview' &&
        key !== 'release' &&
        key !== 'overlay' &&
        key !== 'native'
      )
        report(media.state());
    }
  };
  function paint() {
    if (!state) return;
    const t = seek ?? state.time,
      dur = state.duration;
    current.textContent = clock(t);
    end.textContent = dur ? clock(dur) : 'LIVE';
    bar.style.setProperty('--played', (dur ? Math.min(100, (t / dur) * 100) : 100) + '%');
    progress.setAttribute('aria-valuenow', Math.round(t));
    progress.setAttribute('aria-valuemax', Math.round(dur || t));
    progress.setAttribute('aria-valuetext', clock(t));
    shell.classList.toggle('seeking', seek !== null);
    // Fading controls stay in the layout. Keep them out of keyboard focus
    // until the filmstrip or the settings drawer has been dismissed.
    for (const group of [row, topRow, prompt]) group.toggleAttribute('inert', seek !== null || menu);
    const label = state.paused ? 'Play' : 'Pause';
    if (buttons.toggle.title !== label || !buttons.toggle.dataset.painted) {
      buttons.toggle.title = buttons.toggle.ariaLabel = label;
      buttons.toggle.dataset.painted = '1';
      buttons.toggle.replaceChildren(icon(state.paused ? 'play' : 'pause'));
    }
    buttons.skip.hidden = !state.skip;
    buttons.next.hidden = !state.next;
    if (state.skip) {
      buttons.skip.title = buttons.skip.ariaLabel = buttons.skip.textContent = state.skip;
    }
    buttons.rewind.hidden = buttons.forward.hidden = !dur;
    progress.disabled = !dur;
    if (buttons[selection]?.hidden || buttons[selection]?.disabled) select('toggle');
  }
  function labels() {
    const info = navigator.mediaSession?.metadata;
    const season = document
      .querySelector('[data-testid="episode-title"],.current-media-body__title,h1')
      ?.textContent?.trim();
    const series = document
      .querySelector(
        '[data-testid="series-title"],.current-media-parent-ref a,a[href*="/series/"][class*="show-title"]',
      )
      ?.textContent?.trim();
    const doc = document.title
      .replace(/^(Watch |Stream )|(\s*[-–|:]\s*(Disney\+|Crunchyroll).*)$/gi, '')
      .trim();
    title.textContent = series || info?.album || info?.title || doc || brand;
    const sub = season || info?.title;
    subtitle.textContent = sub && sub !== title.textContent ? sub : '';
  }
  function select(id) {
    if (seek !== null && id !== 'track') {
      finishPreview(false);
      shell.classList.remove('seeking');
    }
    if (!state || !buttons[id] || buttons[id].hidden || buttons[id].disabled) return;
    buttons[selection]?.classList.remove('chosen');
    selection = id;
    buttons[id].classList.add('chosen');
    arm();
  }
  function arm() {
    clearTimeout(hideTimer);
    if (!state?.paused && !menu && seek === null) hideTimer = setTimeout(hide, 4200);
  }
  function show(id = 'toggle') {
    if (!state || native || view) return;
    labels();
    clearSite();
    shell.classList.add('visible');
    send('overlay');
    select(id);
    paint();
  }
  function hide() {
    clearTimeout(hideTimer);
    finishPreview(false);
    menu = false;
    lower.inert = false;
    stopPan(options);
    shell.classList.remove('visible', 'seeking', 'menu-open');
    options.replaceChildren();
    if (root.activeElement && shell.contains(root.activeElement)) root.activeElement.blur();
  }
  function reset() {
    hide();
    send(frame ? 'disconnect' : 'release');
    frame?.removeAttribute('data-lounge-cinema');
    frame = null;
    state = null;
    native = false;
    active = false;
    lastReport = 0;
    shell.classList.remove('running');
    document.documentElement.removeAttribute('data-lounge-cinema');
    if (host.parentNode !== document.body && document.body) document.body.append(host);
  }
  function report(next) {
    if (!next) {
      if (active) {
        active = false;
        reset();
      }
      return;
    }
    if (
      !Number.isFinite(next.time) ||
      !Number.isFinite(next.duration) ||
      !Array.isArray(next.tracks)
    )
      return;
    const first = !active,
      change = state?.paused !== next.paused;
    state = next;
    active = true;
    if (first) {
      shell.classList.add('running');
      if (frame) {
        frame.dataset.loungeCinema = '';
        document.documentElement.dataset.loungeCinema = '';
      }
      if (!native && !view) show();
    }
    if (native || view) return;

    if (change && !first) {
      if (next.paused && !shell.classList.contains('visible')) show();
      else arm();
    }
    if (shell.classList.contains('visible')) paint();
  }
  const watch = () => official && /\/(play|watch|video)\//.test(location.pathname) && !website();
  function sync() {
    clearTimeout(timer);
    if (route !== location.href) {
      if (active || frame) reset();
      route = location.href;
    }
    if (!watch()) {
      if (active || frame) reset();
      return;
    }
    const source = !disney && all('iframe[src^="https://static.crunchyroll.com/"]').find(shown);
    if (frame && (!frame.isConnected || frame !== source || performance.now() - lastReport > 2300))
      reset();
    if (source) {
      if (!frame) {
        if (active) reset();
        frame = source;
        lastReport = performance.now();
      }
      send('read');
    } else report(media.state());
    const fs = document.fullscreenElement;
    if (active && fs && !fs.matches('video,iframe') && host.parentNode !== fs) fs.append(host);
    if (!fs && host.parentNode !== document.body && document.body) document.body.append(host);
    timer = setTimeout(
      sync,
      document.hidden ? 1200 : active && shell.classList.contains('visible') ? 240 : 540,
    );
  }
  addEventListener('message', (e) => {
    if (!frame || e.origin !== playerOrigin || e.source !== frame.contentWindow || !watch()) return;
    if (e.data?.type === 'lounge-state') {
      lastReport = performance.now();
      report(e.data.state);
    } else if (e.data?.type === 'lounge-key') {
      const key = e.data.key === ' ' ? 'ok' : keys[e.data.key];
      if (key) input(key);
    }
  });

  function nativeMode(action) {
    hide();
    native = true;
    send(action);
  }
  function closeOptions() {
    menu = false;
    // Keep the labels in place for the exit transition, but return control
    // to the player immediately, even if the menu is reopened mid-slide.
    options.inert = true;
    lower.inert = false;
    for (const group of [row, topRow, prompt]) group.inert = false;
    stopPan(options);
    shell.classList.remove('menu-open');
    select('settings');
  }
  function openOptions() {
    menu = true;
    lower.inert = true;
    for (const group of [row, topRow, prompt]) group.inert = true;
    options.inert = false;
    options.scrollTop = 0;
    clearTimeout(hideTimer);
    shell.classList.add('menu-open');
    options.replaceChildren(node('h2', '', disney ? 'Playback options' : 'Settings'));
    function option(label, fn) {
      const b = node('button', '', label);
      b.onpointermove = () => b.focus({ preventScroll: true });
      b.onclick = () => {
        closeOptions();
        fn();
      };
      options.append(b);
    }
    if (state.settings)
      option(disney ? 'Audio & Subtitles' : 'Audio, subtitles & quality', () =>
        nativeMode('settings'),
      );
    else if (state.tracks.length) {
      option('Subtitles off', () => send('captions', -1));
      for (const track of state.tracks)
        option((track.active ? '✓ ' : '') + track.name, () => send('captions', track.id));
    }
    option(state.muted ? 'Unmute' : 'Mute', () => send('mute'));
    if (state.duration)
      option('Play from beginning', () => {
        send('seek', 0);
        if (state?.paused) send('toggle');
        select('toggle');
      });
    option(brand + ' controls', () => nativeMode('service'));
    option('Back', () => {});
    options.querySelector('button').focus({ preventScroll: true });
  }
  function activate() {
    if (!state) return;
    switch (selection) {
      case 'toggle':
        send('toggle');
        break;
      case 'back':
        hide();
        back();
        break;
      case 'settings':
        openOptions();
        break;
      case 'track':
        if (seek !== null) {
          finishPreview(true);
          select('toggle');
        } else select('toggle');
        break;
      case 'rewind':
      case 'forward':
        send('seek', state.time + (selection === 'rewind' ? -10 : 10));
        break;
      case 'skip':
      case 'next':
        send(selection);
        hide();
        break;
    }
    arm();
  }
  function finishPreview(commit) {
    if (seek === null) return;
    seek = null;
    shell.classList.remove('seeking');
    send('finishPreview', commit);
  }
  function preview(t) {
    if (!state?.duration) return;
    const to = Math.max(0, Math.min(state.duration, t));
    if (to === seek) return;
    seek = to;
    send('preview', seek);
    select('track');
    paint();
  }
  const fromPointer = (e) => {
    const rect = progress.getBoundingClientRect();
    preview(((e.clientX - rect.left) / rect.width) * state.duration);
  };
  progress.onpointerdown = (e) => {
    if (!state) return;
    progress.setPointerCapture(e.pointerId);
    fromPointer(e);
  };
  progress.onpointermove = (e) => {
    if (state && progress.hasPointerCapture(e.pointerId)) fromPointer(e);
  };
  progress.onpointerup = (e) => {
    if (state && progress.hasPointerCapture(e.pointerId)) {
      fromPointer(e);
      activate();
    }
  };
  progress.onpointercancel = () => {
    finishPreview(false);
    paint();
    arm();
  };
  function rows() {
    const extra = ['skip', 'next'].filter((id) => !buttons[id].hidden);
    const main = ['rewind', 'toggle', 'forward'].filter((id) => !buttons[id].hidden);
    const list = disney
      ? [['back'], extra, ['track'], [...main, 'settings']]
      : [['back', 'settings'], main, extra, ['track']];
    return list.map((r) => r.filter((id) => !buttons[id].disabled)).filter((r) => r.length);
  }
  function handle(key) {
    if (!active || !watch() || view || !state || key === 'search') return false;
    if (native) {
      if (key === 'back') {
        native = false;
        send('release');
        show();
        return true;
      }
      send('native', key);
      return true;
    }
    const visible = shell.classList.contains('visible');
    if (menu) {
      if (key === 'back') closeOptions();
      else {
        const list = all('button', options);
        const i = Math.max(0, list.indexOf(root.activeElement));
        if (key === 'ok') list[i]?.click();
        else {
          const next = list[i + (key === 'up' ? -1 : key === 'down' ? 1 : 0)];
          if (next) {
            next.focus({ preventScroll: true });
            revealFocus(next);
          }
        }
      }
      return true;
    }
    if (key === 'back') {
      if (seek !== null) {
        finishPreview(false);
        select('toggle');
        paint();
        return true;
      }
      if (visible) {
        hide();
        return true;
      }
      return false;
    }
    const jump = key === 'jumpBack' || key === 'jumpForward';
    if (!visible) show();
    if (key === 'ok') {
      if (visible) activate();
      return true;
    }
    if (jump || ((key === 'left' || key === 'right') && (!visible || selection === 'track'))) {
      preview((seek ?? state.time) + (['left', 'jumpBack'].includes(key) ? -10 : 10));
      return true;
    }
    if (seek !== null) {
      finishPreview(false);
      paint();
    }
    const groups = rows(),
      index = groups.findIndex((r) => r.includes(selection)),
      g = groups[index];
    if (!g) {
      select('toggle');
      return true;
    }
    if (key === 'left' || key === 'right')
      select(g[g.indexOf(selection) + (key === 'left' ? -1 : 1)]);
    else {
      const group = groups[index + (key === 'up' ? -1 : 1)];
      if (group)
        select(
          group.includes('toggle')
            ? 'toggle'
            : group.includes('settings') && selection === 'forward'
              ? 'settings'
              : group[0],
        );
    }
    return true;
  }
  addEventListener(
    'pointermove',
    (e) => {
      if (active && !native && !view && !menu && !dialog() && (e.movementX || e.movementY)) {
        if (!shell.classList.contains('visible')) show();
        else arm();
      }
    },
    true,
  );
  addEventListener('fullscreenchange', sync);
  addEventListener('pagehide', () => {
    clearTimeout(timer);
    if (active || frame) reset();
  });
  addEventListener('pageshow', sync);
  // SPA navigation can happen without replacing document.body.
  window.navigation?.addEventListener('navigatesuccess', sync);
  style(
    document,
    'html[data-lounge-cinema]{overflow:hidden!important;scrollbar-width:none!important} iframe[data-lounge-cinema]{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;max-width:none!important;max-height:none!important;z-index:9990!important;background:black!important;border:none!important;padding:0!important;margin:0!important} body *:has(iframe[data-lounge-cinema]){transform:none!important;contain:none!important;filter:none!important;overflow:visible!important;isolation:auto!important}',
  );
  return {
    handle,
    hide,
    sync,
    active: () => active && watch(),
    routeChanged: () => route !== location.href,
  };
}
