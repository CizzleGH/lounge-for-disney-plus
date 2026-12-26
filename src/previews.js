// Previews stay in the document that owns the video. No frame pixels or
// subscription URLs are posted across the Crunchyroll iframe boundary.
function startFilmstrip(video) {
  const origin = video.currentTime,
    resume = !video.paused,
    source = video.currentSrc;
  const cache = new Map(),
    tracks = [],
    lifecycle = new AbortController();
  const host = document.createElement('lounge-filmstrip');
  const root = host.attachShadow({ mode: 'open' });
  const styles = new CSSStyleSheet();
  const accent = site === 'DisneyPlus' ? '#49dded' : '#ff761f';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  styles.replaceSync(`
    :host{all:initial;position:fixed;z-index:9997;inset:18vh 0 0;pointer-events:none;display:flex;align-items:center;justify-content:center;gap:.65vw;overflow:hidden;animation:rise .21s ease-out;direction:ltr}
    div{position:relative;flex:0 0 min(24vw,38vh);aspect-ratio:16/9;overflow:hidden;background:#0b0e16de;box-shadow:0 .4vw 1.4vw #0006;opacity:.76}
    div[hidden]{display:block;visibility:hidden}
    div:nth-child(3){opacity:1}
    :host::after{content:"";position:absolute;inset:0;margin:auto;width:min(24vw,38vh);height:min(13.5vw,21.375vh);outline:max(2px,.18vw) solid ${accent};z-index:1}
    div.live{background:transparent}
    div.empty{opacity:0}
    img,canvas,i{position:absolute;inset:0;display:block;width:100%;height:100%;object-fit:cover;transform-origin:0 0}
    span{position:absolute;right:.54vw;bottom:.5vw;border-radius:.18vw;padding:.16vw .46vw;background:#04060ad9;font:600 min(1.11vw,2vh)/1.3 "Segoe UI",sans-serif;color:#fff;font-variant-numeric:tabular-nums}
    @keyframes rise{from{opacity:0;transform:translateY(3vh)}}
    @media(prefers-reduced-motion:no-preference){
      :host{animation:rise 270ms cubic-bezier(.18,.72,.22,1)}
      div{transition:opacity 140ms ease-out}
    }
    @media(prefers-reduced-motion:reduce){:host{animation:none}}
  `);
  root.adoptedStyleSheets = [styles];
  const cells = Array.from({ length: 5 }, () => root.appendChild(document.createElement('div')));
  let trailing;
  // Rotate one slot for a ten-second step. Four decoded images stay in
  // their original nodes and the outgoing edge covers the viewport until
  // the incoming row settles. Never slide a live video or a large seek.
  function slideTo(center) {
    const delta = center - cells[2].time;
    const anchor = cells.find((c) => c.time === center);
    const before = anchor?.getBoundingClientRect().left;
    trailing?.remove();
    trailing = null;
    for (const cell of cells) cell.motion?.cancel();
    if (!anchor || Math.abs(delta) !== 10 || reduced.matches || !cache.has(center)) return;
    const forward = delta > 0;
    const edge = document.createElement('div');
    trailing = forward ? cells.shift() : cells.pop();
    if (forward) cells.push(edge);
    else cells.unshift(edge);
    trailing.style.position = 'absolute';
    trailing.style.width = 'min(24vw,38vh)';
    root.append(trailing);
    if (forward) trailing.before(edge);
    else root.prepend(edge);
    const dx = before - anchor.getBoundingClientRect().left;
    const first = cells[0].getBoundingClientRect().left;
    const step = cells[1].getBoundingClientRect().left - first;
    trailing.style.left = first + (forward ? -1 : 5) * step + 'px';
    const outgoing = trailing;
    for (const cell of [...cells, outgoing]) {
      cell.motion = cell.animate([{ translate: dx + 'px 0' }, { translate: '0 0' }], {
        duration: 155,
        easing: 'cubic-bezier(.17,.72,.2,1)',
      });
    }
    outgoing.motion.onfinish = () => {
      outgoing.remove();
      if (trailing === outgoing) trailing = null;
    };
  }
  const fs = document.fullscreenElement;
  (fs && !fs.matches('video,iframe') ? fs : document.body).append(host);
  const pause = () => {
    if (video.currentSrc === source && !video.paused) video.pause();
  };
  video.addEventListener('play', pause, { signal: lifecycle.signal });
  pause();

  let generation = 0,
    timer,
    timeline,
    live = false,
    moved = false,
    target,
    lastSignature = '';
  const current = (token) =>
    token === generation &&
    !lifecycle.signal.aborted &&
    video.isConnected &&
    video.currentSrc === source;
  const clock = (t) =>
    [Math.floor(t / 3600), Math.floor(t / 60) % 60, Math.floor(t % 60)]
      .slice(t >= 3600 ? 0 : 1)
      .map((n) => String(n).padStart(2, '0'))
      .join(':');
  function paint(t, picture) {
    if (!picture || !host.isConnected) return;
    const cell = cells.find((c) => c.time === t);
    if (!cell) return;
    cache.set(t, picture);
    cell.className = '';
    cell.prepend(picture);
  }
  // Metadata cues may point to individual stills or rectangular WebVTT sprites.
  for (const track of video.textTracks) {
    if (track.kind !== 'metadata') continue;
    const tag = Array.from(video.querySelectorAll('track')).find((el) => el.track === track);
    const enable =
      track.mode === 'disabled' &&
      /thumb|preview|trickplay|storyboard/i.test(track.label + ' ' + tag?.src);
    if (enable) track.mode = 'hidden';
    if (track.mode !== 'disabled') tracks.push({ track, base: tag?.src || location.href, enable });
  }
  function pictureAt(t) {
    for (const { track, base } of tracks) {
      const cues = track.cues;
      if (!cues?.length) continue;
      let lo = 0,
        hi = cues.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (cues[mid].startTime <= t) lo = mid + 1;
        else hi = mid;
      }
      const cue = cues[lo - 1];
      if (!cue || t > cue.endTime || typeof cue.text !== 'string') continue;
      const match =
        /^([^\s#]+\.(?:png|webp|jpe?g|avif)(?:\?[^#\s]*)?)(?:#xywh=(?:pixel:)?(\d+),(\d+),(\d+),(\d+))?$/i.exec(
          cue.text.trim(),
        );
      if (!match) continue;
      let url;
      try {
        url = new URL(match[1], base);
      } catch {
        continue;
      }
      if (url.protocol !== 'https:') continue;
      const image = new Image();
      image.alt = '';
      if (match[2]) {
        const [x, y, w, h] = match.slice(2).map(Number);
        if (!w || !h) continue;
        image.onload = () => {
          image.style.width = (image.naturalWidth / w) * 100 + '%';
          image.style.height = (image.naturalHeight / h) * 100 + '%';
          image.style.left = (-x / w) * 100 + '%';
          image.style.top = (-y / h) * 100 + '%';
        };
      }
      image.src = url.href;
      return image;
    }
  }
  // Move only the native hover target. Never send a click or drag to the site.
  function findTimeline() {
    const candidates = document.querySelectorAll(
      '[role=slider],input[type=range],[role=progressbar],.vjs-progress-holder,[data-testid*="progress" i],[data-testid*="timeline" i],[data-testid*="scrub" i],[class*="progress" i],[class*="seek" i],[class*="timeline" i],[class*="scrub" i]',
    );
    return Array.from(candidates)
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return (
          r.width > innerWidth * 0.29 &&
          r.height > 0 &&
          r.height < innerHeight * 0.17 &&
          !/volume|brightness/i.test(el.ariaLabel || '')
        );
      })
      .sort(
        (a, b) =>
          Number(b.matches('[role=slider],input')) - Number(a.matches('[role=slider],input')),
      )[0];
  }
  function hover(t) {
    const rect = timeline.getBoundingClientRect();
    const pos = {
      clientX:
        rect.left +
        Math.min(
          rect.width - 0.5,
          (rect.width * (t + Math.min(1, video.duration / rect.width))) / video.duration,
        ),
      clientY: rect.top + rect.height / 2,
      bubbles: true,
      view: window,
    };
    for (const type of [
      'pointerover',
      'mouseover',
      'pointerenter',
      'mouseenter',
      'pointermove',
      'mousemove',
    ]) {
      const event = type.startsWith('pointer')
        ? new PointerEvent(type, { ...pos, pointerType: 'mouse', isPrimary: true })
        : new MouseEvent(type, pos);
      timeline.dispatchEvent(event);
    }
  }
  function still() {
    const targets = document.querySelectorAll(
      '[data-testid="trickplay-container"],[data-testid*="thumbnail" i],[data-testid*="preview" i],[class*="trickplay" i],[class*="thumbnail" i],[class*="scrub-preview" i],[class*="seek-preview" i],[class*="time-preview" i],[class*="preview-thumbnail" i],[role=tooltip]',
    );
    for (const container of targets) {
      if (!container.getClientRects().length || container.closest('a,nav,aside,footer')) continue;
      for (const el of [container, ...container.querySelectorAll('img,canvas,div,span')]) {
        if (!el.clientWidth || !el.clientHeight) continue;
        if (el instanceof HTMLCanvasElement && el.width && el.height) {
          const copy = document.createElement('canvas');
          copy.width = 352;
          copy.height = 198;
          copy.getContext('2d').drawImage(el, 0, 0, 352, 198);
          return { node: copy, key: copy.toDataURL('image/jpeg', 0.32) };
        }
        const css = getComputedStyle(el);
        if (el instanceof HTMLImageElement && el.complete && el.naturalWidth) {
          const src = el.currentSrc || el.src;
          const img = new Image();
          img.alt = '';
          img.src = src;
          const box = el.parentElement?.getBoundingClientRect(),
            r = el.getBoundingClientRect();
          if (
            box?.width &&
            box.height &&
            (r.width > box.width * 1.1 || r.height > box.height * 1.1)
          ) {
            img.style.width = (r.width / box.width) * 100 + '%';
            img.style.height = (r.height / box.height) * 100 + '%';
            img.style.left = ((r.x - box.x) / box.width) * 100 + '%';
            img.style.top = ((r.y - box.y) / box.height) * 100 + '%';
          }
          img.style.objectPosition = css.objectPosition;
          return { node: img, key: src + img.style.cssText };
        }
        if (!css.backgroundImage.startsWith('url(')) continue;
        const item = document.createElement('i');
        item.style.background = css.background;
        item.style.width = el.clientWidth + 'px';
        item.style.height = el.clientHeight + 'px';
        item.style.transform =
          'scale(' +
          cells[2].clientWidth / el.clientWidth +
          ',' +
          cells[2].clientHeight / el.clientHeight +
          ')';
        return {
          node: item,
          key: css.backgroundImage + css.backgroundPosition + css.backgroundSize,
        };
      }
    }
  }

  // When no preview artwork is available, show the service's paused player
  // itself inside the selected cell. Don't copy or export streamed video.
  const inset = new CSSStyleSheet();
  function single(t) {
    live = true;
    for (const c of cells) if (c !== cells[2]) c.className = 'empty';
    const center = cells[2];
    if (!video.seekable.length || !video.isConnected || video.currentSrc !== source) return;
    center.className = 'live';
    center.querySelector('span').textContent = clock(t);
    if (!moved) {
      const box = video.getBoundingClientRect();
      if (!box.width || !box.height) return;
      const x = innerWidth / 2 - box.left - box.width / 2,
        y = innerHeight * 0.59 - box.top - box.height / 2;
      const scale = Math.min(center.clientWidth / box.width, center.clientHeight / box.height);
      inset.replaceSync(
        'video[data-lounge-inset]{transform-origin:center!important;translate:' +
          x +
          'px ' +
          y +
          'px!important;scale:' +
          scale +
          '!important;transition:none!important;object-fit:contain!important}',
      );
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, inset];
      video.dataset.loungeInset = '';
      moved = true;
    }
    video.currentTime = Math.max(0, Math.min(t, video.duration - 0.08));
  }
  function readStill() {
    try {
      return still();
    } catch {
      return null;
    }
  }
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  async function populate(token) {
    for (const i of [2, 3, 1, 4, 0]) {
      const t = cells[i].time;
      if (!current(token)) return;
      if (t == null || cache.has(t)) continue;
      if (live) {
        single(target);
        return;
      }
      const picture = pictureAt(t);
      if (picture) {
        try {
          await Promise.race([picture.decode(), wait(550)]);
          if (!current(token)) return;
          if (picture.naturalWidth) {
            paint(t, picture);
            continue;
          }
        } catch {}
      }
      if (!current(token)) return;
      if (!timeline?.isConnected) {
        video.dispatchEvent(
          new MouseEvent('mousemove', {
            bubbles: true,
            clientX: innerWidth / 2,
            clientY: innerHeight * 0.88,
          }),
        );
        await wait(30);
        if (!current(token)) return;
        timeline = findTimeline();
      }
      if (timeline) {
        const prior = readStill()?.key;
        hover(t);
        for (const ms of [36, 48, 85, 145, 225]) {
          await wait(ms);
          if (!current(token)) return;
          const result = readStill();
          if (result && result.key !== prior && result.key !== lastSignature) {
            paint(t, result.node);
            lastSignature = result.key;
            break;
          }
        }
      }
      if (!cache.has(t) && i === 2) {
        single(target);
        return;
      }
    }
  }
  function move(t) {
    target = t;
    // Align stills to ten-second slots while retaining the exact commit time.
    const center = Math.floor(Math.min(t, Math.max(0, video.duration - 0.001)) / 10) * 10;
    if (live) {
      if (!timer)
        timer = setTimeout(() => {
          timer = 0;
          if (current(generation)) single(target);
        }, 90);
      return;
    }
    if (cells[2].time === center) return;
    const token = ++generation;
    clearTimeout(timer);
    slideTo(center);
    for (let i = 0; i < cells.length; i++) {
      const cell = cells[i],
        time = center + (i - 2) * 10;
      if (cell.time === time) continue;
      cell.hidden = time < 0 || time >= video.duration;
      cell.time = cell.hidden ? null : time;
      cell.replaceChildren();
      if (cell.hidden) continue;
      const cached = cache.get(time);
      cell.className = cached ? '' : i === 2 ? (moved ? 'live' : '') : 'empty';
      if (cached) cell.append(cached);
      const stamp = document.createElement('span');
      stamp.textContent = clock(time);
      cell.append(stamp);
    }
    for (const key of cache.keys()) if (Math.abs(key - t) > 40 || cache.size > 9) cache.delete(key);
    timer = setTimeout(() => {
      timer = 0;
      populate(token);
    }, 16);
  }
  function finish(commit) {
    lifecycle.abort();
    clearTimeout(timer);
    host.remove();
    if (moved) {
      delete video.dataset.loungeInset;
      document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== inset);
    }
    if (timeline?.isConnected)
      for (const type of ['pointerout', 'mouseout', 'pointerleave', 'mouseleave'])
        timeline.dispatchEvent(new MouseEvent(type, { bubbles: true }));
    for (const item of tracks)
      if (item.enable && item.track.mode === 'hidden') item.track.mode = 'disabled';
    if (!video.isConnected || video.currentSrc !== source) return;
    if (commit || moved) video.currentTime = commit ? target : origin;
    if (resume) video.play().catch(() => {});
  }
  return { video, move, finish };
}
