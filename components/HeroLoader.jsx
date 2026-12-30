'use client'

import { useLayoutEffect, useRef } from 'react'
import styles from './HeroLoader.module.css'
import { HERO_TIMELINE } from '@/lib/heroIntro'

function bootHeroLoader(el, T) {
  if (!el || el.__heroLoader) return;
  el.__heroLoader = true;

  var html = document.documentElement;
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  var progress = el.querySelector('[data-loader-progress]');
  var startedAt = typeof window.__heroLoaderFallbackAt === 'number' ? window.__heroLoaderFallbackAt : performance.now();
  delete window.__heroLoaderFallbackAt;
  var loaded = false;
  var exited = false;
  var sequenceStarted = false;
  var tracked = false;
  var destroyed = false;
  var count = 0;
  var total = 0;
  var timers = [];
  var animations = [];
  var minTimer = 0;
  var observer = null;
  var poll = 0;
  var locked = false;
  var bodyPadding = null;

  function later(fn, delay) {
    var id = setTimeout(function () {
      if (!destroyed) fn();
    }, Math.max(0, delay));
    timers.push(id);
    return id;
  }

  function container() {
    return document.querySelector('[data-testid="homepage-container"]');
  }
  function hero() {
    var c = container();
    return c && c.querySelector('[data-testid="hero-section"]');
  }

  function stopLenis() {
    if (locked && window.lenis && !window.lenis.isStopped) window.lenis.stop();
  }
  function block(e) {
    if (e.cancelable) e.preventDefault();
  }
  function blockKeys(e) {
    if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'Home', 'End'].indexOf(e.key) !== -1) {
      e.preventDefault();
    }
  }
  function keepTop() {
    if (locked && (window.scrollY !== 0 || window.scrollX !== 0)) {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    }
  }
  function lock() {
    if (locked) return;
    locked = true;
    var scrollbar = Math.max(0, window.innerWidth - html.clientWidth);
    // Set compensation only on the body; changing an inherited root variable recalculates the whole page.
    if (document.body) {
      bodyPadding = [document.body.style.getPropertyValue('padding-right'), document.body.style.getPropertyPriority('padding-right')];
      document.body.style.setProperty('padding-right', scrollbar + 'px', 'important');
    }
    html.setAttribute('data-hero-intro-lock', '');
    html.setAttribute('data-hero-consent-lock', '');
    stopLenis();
    keepTop();
    window.addEventListener('wheel', block, { passive: false });
    window.addEventListener('touchmove', block, { passive: false });
    window.addEventListener('keydown', blockKeys);
    window.addEventListener('scroll', keepTop, { passive: true });
    poll = setInterval(stopLenis, 50);
  }
  function unlock() {
    if (!locked) return;
    locked = false;
    clearInterval(poll);
    html.removeAttribute('data-hero-intro-lock');
    if (bodyPadding && document.body) {
      if (bodyPadding[0]) document.body.style.setProperty('padding-right', bodyPadding[0], bodyPadding[1]);
      else document.body.style.removeProperty('padding-right');
      bodyPadding = null;
    }
    window.removeEventListener('wheel', block);
    window.removeEventListener('touchmove', block);
    window.removeEventListener('keydown', blockKeys);
    window.removeEventListener('scroll', keepTop);
    if (window.lenis && !html.hasAttribute('data-hero-video-scroll-lock')) window.lenis.start();
  }

  el.dataset.state = 'loading';
  lock();

  function select(group) {
    var c = container();
    var h = hero();
    if (!c || !h) return [];
    var list = [];
    function add(nodes) {
      Array.prototype.forEach.call(nodes, function (n) { list.push(n); });
    }
    if (group === 'subtitle') add(h.querySelectorAll('[data-testid="hero-support"]'));
    if (group === 'buttons') {
      var cta = h.querySelector('[data-testid="hero-cta"]');
      if (cta && cta.parentElement) list.push(cta.parentElement);
    }
    if (group === 'nav') add(h.querySelectorAll(':scope > div > header'));
    if (group === 'video') add(h.querySelectorAll('[data-testid="hero-video-hover-zone"], [data-testid="hero-video-entry"]'));
    return list;
  }

  function reveal(group, fadeOnly) {
    var c = container();
    if (c) c.setAttribute('data-hero-show-' + group, '');
    // The desktop card keeps its own slide-up; the other groups rise gently into place.
    select(group).forEach(function (node) {
      if (!node.animate) return;
      var slideCard = group === 'video' && node.getAttribute('data-testid') === 'hero-video-hover-zone' && window.matchMedia('(min-width: 1024px)').matches;
      var frames;
      if (fadeOnly || group === 'nav' || slideCard) {
        if (slideCard && !fadeOnly) return;
        frames = [{ opacity: 0 }, { opacity: 1 }];
      } else {
        frames = [
          { opacity: 0, transform: 'translate3d(0, 16px, 0)' },
          { opacity: 1, transform: 'translate3d(0, 0, 0)' }
        ];
      }
      node.setAttribute('data-hero-animating', '');
      var animation = node.animate(frames, {
        duration: fadeOnly ? T.reducedFade : T.contentDuration,
        easing: T.easing,
        fill: 'backwards'
      });
      var release = function () { node.removeAttribute('data-hero-animating'); };
      animation.addEventListener('finish', release, { once: true });
      animation.addEventListener('cancel', release, { once: true });
      animations.push(animation);
    });
  }

  function others() {
    var c = container();
    if (c) c.setAttribute('data-hero-show-rest', '');
    html.removeAttribute('data-hero-consent-lock');
  }

  function allImmediately(animate) {
    ['headline', 'subtitle', 'buttons', 'nav', 'video'].forEach(function (group) {
      if (animate) reveal(group, true);
      else {
        var c = container();
        if (c) c.setAttribute('data-hero-show-' + group, '');
      }
    });
    if (animate) {
      var h = hero();
      if (h) {
        var title = h.querySelector('[data-testid="hero-title-intro"]') || h.querySelector('[data-testid="hero-title"]');
        // The hidden original title delegates its visible animation to the persistent mobile copy.
        if (title && title.animate) {
          title.animate([{ opacity: 0 }, { opacity: 1 }], { duration: T.reducedFade, easing: 'ease-out', fill: 'backwards' });
        }
      }
    }
    others();
    unlock();
    complete();
  }

  function complete() {
    var c = container();
    if (c) {
      c.setAttribute('data-hero-sequence', 'complete');
      c.querySelectorAll('[data-hero-animating]').forEach(function (node) {
        node.removeAttribute('data-hero-animating');
      });
    }
    controller.complete = true;
    window.dispatchEvent(new Event('hero-intro-complete'));
  }

  function runSequence() {
    if (sequenceStarted || destroyed) return;
    sequenceStarted = true;
    var c = container();
    if (c) c.setAttribute('data-hero-sequence', 'running');
    controller.started = true;
    window.dispatchEvent(new Event('hero-loader-exited'));
  }

  function onIntro() {
    if (!sequenceStarted || destroyed || controller.scheduled) return;
    controller.scheduled = true;
    if (controller.reduced) {
      allImmediately(true);
      return;
    }
    later(function () {
      var c = container();
      if (c) c.setAttribute('data-hero-show-headline', '');
    }, T.headline);
    later(function () { reveal('subtitle', false); }, T.subtitle);
    later(function () { reveal('nav', false); }, T.nav);
    later(function () { reveal('buttons', false); }, T.buttons);
    later(function () {
      unlock();
      others();
    }, T.unlock);
    later(function () { reveal('video', false); }, T.video);
    later(complete, T.video + T.contentDuration);
  }
  window.addEventListener('hero-parallax-intro', onIntro);

  function updateProgress() {
    var value = total ? Math.round(count / total * 100) : 0;
    if (progress) progress.style.transform = 'scaleX(' + (value / 100) + ')';
    el.querySelector('[role="progressbar"]').setAttribute('aria-valuenow', String(value));
  }

  function finish(reason) {
    if (loaded || destroyed) return;
    loaded = true;
    clearTimeout(deadline);
    clearTimeout(minTimer);
    if (observer) observer.disconnect();
    if (reason === 'ready') {
      count = total;
      updateProgress();
    }
    controller.reduced = reduced.matches;
    var root = document.querySelector('[data-testid="hero-parallax"]');
    if (root && !reduced.matches && root.dataset.intro === 'pending') {
      root.setAttribute('data-loader-ready', 'true');
    }
    if (root && (reason === 'timeout' || reduced.matches)) {
      root.setAttribute('data-loader-timeout', 'true');
    }
    var duration = reduced.matches ? T.reducedExit : T.loaderExit;
    el.style.setProperty('--loader-exit', duration + 'ms');
    el.dataset.reason = reason;
    // Build the hidden headline before the loader begins to fade, while it is fully opaque.
    if (!reduced.matches && controller.hydrated && reason === 'ready') {
      window.dispatchEvent(new Event('hero-loader-prepare'));
    }
    el.dataset.state = 'leaving';
    later(function () {
      el.dataset.state = 'done';
      exited = true;
      controller.exited = true;
      runSequence();
      if (!controller.hydrated) {
        // If the application bundle is late, keep waiting for it to start the sequence.
        window.addEventListener('hero-loader-hydrated', runSequence, { once: true });
      }
    }, duration);

    // Never leave the page permanently hidden or locked if hydration fails.
    later(function () {
      if (!controller.scheduled) {
        controller.scheduled = true;
        allImmediately(false);
      }
    }, duration + 5000);
  }

  var deadline = setTimeout(function () { finish('timeout'); }, Math.max(0, T.loaderMax - (performance.now() - startedAt)));

  function settled() {
    if (loaded || destroyed) return;
    count += 1;
    updateProgress();
    if (count >= total) {
      var wait = Math.max(0, T.loaderMin - (performance.now() - startedAt));
      clearTimeout(minTimer);
      minTimer = setTimeout(function () { finish('ready'); }, wait);
    }
  }

  function trackImage(img) {
    var done = false;
    total += 1;
    function end() {
      if (done) return;
      done = true;
      img.removeEventListener('load', decode);
      img.removeEventListener('error', end);
      settled();
    }
    function decode() {
      if (img.decode) img.decode().then(end, end);
      else end();
    }
    if (img.complete && img.getAttribute('src')) decode();
    else {
      img.addEventListener('load', decode);
      img.addEventListener('error', end);
    }
  }

  function trackUrl(url) {
    var img = new Image();
    img.src = url;
    total += 1;
    var done = false;
    function end() {
      if (done) return;
      done = true;
      settled();
    }
    if (img.decode) img.decode().then(end, end);
    else {
      img.onload = end;
      img.onerror = end;
    }
  }

  function trackPromise(promise) {
    total += 1;
    Promise.resolve(promise).then(settled, settled);
  }

  function find() {
    if (tracked || loaded || destroyed) return;
    stopLenis();
    var h = hero();
    if (!h || !controller.hydrated) return;
    var root = h.querySelector('[data-testid="hero-parallax"]');
    var header = h.querySelector(':scope > div > header');
    var video = h.querySelector('video');
    var entry = h.querySelector('[data-testid="hero-video-entry"] img');
    if (!root || !header || !video) return;
    var images = root.querySelectorAll('img');
    if (images.length < 4) return;
    tracked = true;
    if (observer) observer.disconnect();

    Array.prototype.forEach.call(images, trackImage);

    var fontTasks = [];
    if (document.fonts) {
      var fontElements = [
        h.querySelector('[data-testid="hero-title"] > span'),
        h.querySelector('[data-testid="hero-support"]'),
        header
      ];
      fontElements.forEach(function (node) {
        if (!node || !document.fonts.load) return;
        var cs = getComputedStyle(node);
        try {
          fontTasks.push(document.fonts.load(cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily, node.textContent || 'Domů'));
        } catch (_) {}
      });
      trackPromise(Promise.all(fontTasks).then(function () { return document.fonts.ready; }));
    }

    if (video.poster || video.getAttribute('poster')) trackUrl(video.poster || video.getAttribute('poster'));
    if (entry) trackImage(entry);

    var logo = h.querySelector('[data-testid="hero-logo"]');
    var mask = logo ? (getComputedStyle(logo).maskImage || getComputedStyle(logo).webkitMaskImage) : '';
    var match = mask && mask.match(/url\(["']?(.*?)["']?\)/);
    trackUrl(match ? match[1] : '/solo logo.svg');
    Array.prototype.forEach.call(header.querySelectorAll('img'), trackImage);

    trackPromise(new Promise(function (resolve) {
      requestAnimationFrame(function () { resolve(); });
    }));
  }

  var controller = {
    id: Math.random(),
    hydrated: false,
    exited: false,
    started: false,
    scheduled: false,
    complete: false,
    reduced: reduced.matches,
    get locked() { return locked; },
    hydrate: function () {
      controller.hydrated = true;
      find();
      stopLenis();
      if (exited) runSequence();
      window.dispatchEvent(new Event('hero-loader-hydrated'));
    }
  };
  if (window.__heroIntroController && window.__heroIntroController.destroy) {
    window.__heroIntroController.destroy();
  }
  window.__heroIntroController = controller;

  observer = new MutationObserver(find);
  observer.observe(document.documentElement, { childList: true, subtree: true });
  find();

  controller.destroy = el.__heroLoaderCleanup = function () {
    if (destroyed) return;
    destroyed = true;
    clearTimeout(deadline);
    clearTimeout(minTimer);
    timers.forEach(clearTimeout);
    if (observer) observer.disconnect();
    animations.forEach(function (a) { try { a.cancel(); } catch (_) {} });
    window.removeEventListener('hero-parallax-intro', onIntro);
    html.removeAttribute('data-hero-consent-lock');
    unlock();
    el.dataset.state = 'done';
    if (window.__heroIntroController === controller) delete window.__heroIntroController;
  };
}

const initialScript = '(' + bootHeroLoader.toString() + ')(document.currentScript.previousElementSibling,' + JSON.stringify(HERO_TIMELINE) + ');'

export default function HeroLoader() {
  const ref = useRef(null)

  useLayoutEffect(() => {
    const el = ref.current
    // Initial page loads start from the inline script; client-side navigation starts here.
    bootHeroLoader(el, HERO_TIMELINE)
    return () => {
      queueMicrotask(() => {
        if (!el.isConnected && el.__heroLoaderCleanup) el.__heroLoaderCleanup()
      })
    }
  }, [])

  return (
    <>
      <div ref={ref} className={styles.loader} data-testid="hero-loader" suppressHydrationWarning>
        <div className={styles.content}>
          <span className={styles.logo} role="img" aria-label="Domy v Itálii" />
          <div
            className={styles.track}
            role="progressbar"
            aria-label="Načítání stránky"
            aria-valuenow={0}
            aria-valuemin={0}
            aria-valuemax={100}
            suppressHydrationWarning
          >
            <span className={styles.progress} data-loader-progress suppressHydrationWarning />
          </div>
        </div>
      </div>
      <script suppressHydrationWarning dangerouslySetInnerHTML={{ __html: initialScript }} />
      <noscript><style>{'[data-testid="hero-loader"]{display:none!important}[data-testid="homepage-container"] *{opacity:1!important;pointer-events:auto!important}'}</style></noscript>
    </>
  )
}
