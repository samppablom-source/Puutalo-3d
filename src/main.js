// Sovelluksen kokoaminen: tila -> 3D-näkymä, laskelmat, URL.

import { createStore, createUrlSync, parseState, shareUrl } from './state.js';
import { createScene } from './scene.js';
import { buildHouse } from './house.js';
import { calculate } from './calc.js';
import { initUI, renderStats, toast } from './ui.js';

const GEO_KEYS = ['length', 'width', 'wallHeight', 'roofType', 'pitch', 'wallType', 'species', 'windows', 'door', 'deck'];

const store = createStore(parseState(location.search));
const canvas = document.getElementById('view');
const stage = document.querySelector('.stage');
const panel = document.getElementById('panel');
const stats = document.getElementById('stats');
const mobileSlot = document.getElementById('stats-mobile-slot');

let view;
try {
  view = createScene(canvas);
} catch (err) {
  console.error(err);
  stage.insertAdjacentHTML('beforeend', '<p class="noscript">WebGL ei ole käytettävissä tässä selaimessa.</p>');
  throw err;
}

/* ---- Talon uudelleenrakennus (yhdistetään saman framen muutokset) ---- */
let house = null;
let rebuildQueued = false;
function rebuild() {
  rebuildQueued = false;
  const next = buildHouse(store.get(), { anisotropy: view.anisotropy });
  view.setHouse(next.group);
  if (house) house.dispose();
  house = next;
}
function queueRebuild() {
  if (rebuildQueued) return;
  rebuildQueued = true;
  requestAnimationFrame(rebuild);
}

const syncUrl = createUrlSync(store);

store.subscribe((state, changed) => {
  if (changed.some((k) => GEO_KEYS.includes(k))) {
    queueRebuild();
    renderStats(calculate(state), state);
  }
  if (changed.includes('hour')) view.setHour(state.hour);
  syncUrl();
});

/* ---- Toiminnot ---- */
async function copyLink() {
  const url = shareUrl(store.get());
  try {
    await navigator.clipboard.writeText(url);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = url;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.append(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    ta.remove();
    if (!ok) {
      toast('Linkin kopiointi epäonnistui');
      return;
    }
  }
  toast('Linkki kopioitu');
}

function screenshot() {
  if (rebuildQueued) rebuild();
  const url = view.screenshot();
  const a = document.createElement('a');
  a.href = url;
  a.download = 'puutalo-3d.png';
  document.body.append(a);
  a.click();
  a.remove();
  toast('Kuva tallennettu');
}

function reset() {
  store.reset();
  toast('Oletukset palautettu');
}

/* ---- Asettelu ---- */
const mq = window.matchMedia('(max-width: 799px)');
function layout() {
  const mobile = mq.matches;
  if (mobile && stats.parentElement !== mobileSlot) mobileSlot.append(stats);
  if (!mobile && stats.parentElement !== stage) stage.append(stats);

  const w = stage.clientWidth;
  const h = stage.clientHeight;
  let shift = 0;
  if (!mobile && w > 0) {
    const left = panel.getBoundingClientRect().right;
    const right = stats.offsetWidth + 16;
    shift = Math.round((left - right) / 2);
  }
  view.resize(Math.max(1, w), Math.max(1, h), shift);
}

initUI(store, { copyLink, screenshot, reset, layoutChanged: layout });
mq.addEventListener('change', layout);
new ResizeObserver(layout).observe(stage);
window.addEventListener('resize', layout);

/* ---- Käynnistys ---- */
const initial = store.get();
renderStats(calculate(initial), initial);
view.setHour(initial.hour);
rebuild();
layout();
view.start();

// Ohjeteksti piiloon ensimmäisen vuorovaikutuksen jälkeen
const hint = document.getElementById('hint');
const hideHint = () => hint.classList.add('hidden');
canvas.addEventListener('pointerdown', hideHint, { once: true });
setTimeout(hideHint, 9000);

