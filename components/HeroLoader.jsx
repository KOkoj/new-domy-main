'use client'

import { useLayoutEffect, useRef } from 'react'
import styles from './HeroLoader.module.css'

function bootHeroLoader(el) {
  if (!el || el.__heroLoader) return;
  el.__heroLoader = true;
  var key = 'domy-hero-loader-seen';
  var seen = !!window.__domyHeroLoaderSeen;
  try { seen = seen || window.sessionStorage.getItem(key) === '1'; } catch (e) {}
  var path = location.pathname;
  if (seen || (path !== '/' && path !== '/hero' && path !== '/hero/')) {
    el.dataset.state = 'done';
    return;
  }
  window.__domyHeroLoaderSeen = true;
  document.documentElement.setAttribute('data-hero-loader-seen', '1');
  try { window.sessionStorage.setItem(key, '1'); } catch (e) {}
  el.dataset.state = 'loading';

  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  var progress = el.querySelector('[data-loader-progress]');
  var observer = null;
  var finished = false;
  var tracked = false;
  var count = 0;
  var cleanup = [];

  function finish(reason) {
    if (finished) return;
    finished = true;
    clearTimeout(deadline);
    if (observer) observer.disconnect();
    cleanup.forEach(function (fn) { fn(); });
    if (reason === 'ready') {
      el.querySelector('[role="progressbar"]').setAttribute('aria-valuenow', '100');
    }
    var root = document.querySelector('[data-testid="hero-parallax"]');
    if (root && reason === 'ready' && !reduced.matches && root.dataset.intro === 'pending') {
      root.setAttribute('data-loader-ready', 'true');
    }
    var duration = reduced.matches ? 150 : 550;
    el.style.setProperty('--loader-exit', duration + 'ms');
    el.dataset.reason = reason;
    el.dataset.state = 'leaving';
    setTimeout(function () { el.dataset.state = 'done'; }, duration + 30);
  }

  var deadline = setTimeout(function () { finish('timeout'); }, 4000);

  function settled() {
    if (finished) return;
    count += 1;
    var value = Math.round(count / 4 * 100);
    progress.style.transform = 'scaleX(' + (count / 4) + ')';
    el.querySelector('[role="progressbar"]').setAttribute('aria-valuenow', String(value));
    if (count === 4) finish('ready');
  }

  function find() {
    if (tracked || finished) return;
    var root = document.querySelector('[data-testid="hero-parallax"]');
    if (!root) return;
    var images = root.querySelectorAll('img');
    if (images.length < 4) return;
    tracked = true;
    if (observer) observer.disconnect();
    Array.prototype.forEach.call(images, function (img) {
      var completed = false;
      function done() {
        if (completed) return;
        completed = true;
        img.removeEventListener('load', decode);
        img.removeEventListener('error', done);
        settled();
      }
      function decode() {
        if (img.decode) img.decode().then(done, done);
        else done();
      }
      cleanup.push(function () {
        img.removeEventListener('load', decode);
        img.removeEventListener('error', done);
      });
      if (img.complete) decode();
      else {
        img.addEventListener('load', decode);
        img.addEventListener('error', done);
      }
    });
  }
  observer = new MutationObserver(find);
  observer.observe(document.documentElement, { childList: true, subtree: true });
  find();

  el.__heroLoaderCleanup = function () {
    clearTimeout(deadline);
    if (observer) observer.disconnect();
    cleanup.forEach(function (fn) { fn(); });
    finished = true;
    el.dataset.state = 'done';
  };
}
const initialScript = '(' + "function bootHeroLoader(el) {\n  if (!el || el.__heroLoader) return;\n  el.__heroLoader = true;\n  var key = 'domy-hero-loader-seen';\n  var seen = !!window.__domyHeroLoaderSeen;\n  try { seen = seen || window.sessionStorage.getItem(key) === '1'; } catch (e) {}\n  var path = location.pathname;\n  if (seen || (path !== '/' && path !== '/hero' && path !== '/hero/')) {\n    el.dataset.state = 'done';\n    return;\n  }\n  window.__domyHeroLoaderSeen = true;\n  document.documentElement.setAttribute('data-hero-loader-seen', '1');\n  try { window.sessionStorage.setItem(key, '1'); } catch (e) {}\n  el.dataset.state = 'loading';\n\n  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)');\n  var progress = el.querySelector('[data-loader-progress]');\n  var observer = null;\n  var finished = false;\n  var tracked = false;\n  var count = 0;\n  var cleanup = [];\n\n  function finish(reason) {\n    if (finished) return;\n    finished = true;\n    clearTimeout(deadline);\n    if (observer) observer.disconnect();\n    cleanup.forEach(function (fn) { fn(); });\n    if (reason === 'ready') {\n      el.querySelector('[role=\"progressbar\"]').setAttribute('aria-valuenow', '100');\n    }\n    var root = document.querySelector('[data-testid=\"hero-parallax\"]');\n    if (root && reason === 'ready' && !reduced.matches && root.dataset.intro === 'pending') {\n      root.setAttribute('data-loader-ready', 'true');\n    }\n    var duration = reduced.matches ? 150 : 550;\n    el.style.setProperty('--loader-exit', duration + 'ms');\n    el.dataset.reason = reason;\n    el.dataset.state = 'leaving';\n    setTimeout(function () { el.dataset.state = 'done'; }, duration + 30);\n  }\n\n  var deadline = setTimeout(function () { finish('timeout'); }, 4000);\n\n  function settled() {\n    if (finished) return;\n    count += 1;\n    var value = Math.round(count / 4 * 100);\n    progress.style.transform = 'scaleX(' + (count / 4) + ')';\n    el.querySelector('[role=\"progressbar\"]').setAttribute('aria-valuenow', String(value));\n    if (count === 4) finish('ready');\n  }\n\n  function find() {\n    if (tracked || finished) return;\n    var root = document.querySelector('[data-testid=\"hero-parallax\"]');\n    if (!root) return;\n    var images = root.querySelectorAll('img');\n    if (images.length < 4) return;\n    tracked = true;\n    if (observer) observer.disconnect();\n    Array.prototype.forEach.call(images, function (img) {\n      var completed = false;\n      function done() {\n        if (completed) return;\n        completed = true;\n        img.removeEventListener('load', decode);\n        img.removeEventListener('error', done);\n        settled();\n      }\n      function decode() {\n        if (img.decode) img.decode().then(done, done);\n        else done();\n      }\n      cleanup.push(function () {\n        img.removeEventListener('load', decode);\n        img.removeEventListener('error', done);\n      });\n      if (img.complete) decode();\n      else {\n        img.addEventListener('load', decode);\n        img.addEventListener('error', done);\n      }\n    });\n  }\n  observer = new MutationObserver(find);\n  observer.observe(document.documentElement, { childList: true, subtree: true });\n  find();\n\n  el.__heroLoaderCleanup = function () {\n    clearTimeout(deadline);\n    if (observer) observer.disconnect();\n    cleanup.forEach(function (fn) { fn(); });\n    finished = true;\n    el.dataset.state = 'done';\n  };\n}" + ')(document.currentScript.previousElementSibling);'

export default function HeroLoader() {
  const ref = useRef(null)

  useLayoutEffect(() => {
    const el = ref.current
    // Initial page loads start from the inline script; client-side navigation starts here.
    bootHeroLoader(el)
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
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={0}
            suppressHydrationWarning
          >
            <span className={styles.progress} data-loader-progress suppressHydrationWarning />
          </div>
        </div>
      </div>
      <script suppressHydrationWarning dangerouslySetInnerHTML={{ __html: initialScript }} />
      <noscript><style>{'[data-testid="hero-loader"]{display:none!important}'}</style></noscript>
    </>
  )
}
