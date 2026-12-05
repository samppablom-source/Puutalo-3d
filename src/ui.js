// Paneelin sidonta: säätimet <-> tila, laskelmien esitys, toast.

import { LIMITS } from './state.js';
import { SPECIES, SPECIES_ORDER, TEMPLATES } from './presets.js';
import { C } from './calc.js';

const nf = (d) => new Intl.NumberFormat('fi-FI', { minimumFractionDigits: d, maximumFractionDigits: d });
const f0 = nf(0);
const f1 = nf(1);
const f2 = nf(2);
const fmtHour = (h) => {
  const hh = Math.floor(h);
  const mm = Math.round((h - hh) * 60);
  return `${hh}:${String(mm).padStart(2, '0')}`;
};

const OUTPUTS = {
  length: (v) => `${f1.format(v)} m`,
  width: (v) => `${f1.format(v)} m`,
  wallHeight: (v) => `${f1.format(v)} m`,
  pitch: (v) => `${f0.format(v)}°`,
  windows: (v) => `${f0.format(v)} kpl`,
  hour: (v) => `klo ${fmtHour(v)}`,
};

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function initUI(store, actions) {
  // Alueslaiderit
  const ranges = $$('input[type=range][data-key]');
  for (const el of ranges) {
    const lim = LIMITS[el.dataset.key];
    el.min = lim.min;
    el.max = lim.max;
    el.step = lim.step;
    el.addEventListener('input', () => store.set({ [el.dataset.key]: parseFloat(el.value) }));
  }

  // Mallipohjat
  const tplBox = $('#templates');
  for (const t of TEMPLATES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'tpl';
    btn.dataset.id = t.id;
    btn.setAttribute('aria-pressed', 'false');
    btn.innerHTML = `<svg viewBox="0 0 30 28" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${t.icon}</svg><span>${t.label}</span>`;
    tplBox.append(btn);
  }
  tplBox.addEventListener('click', (e) => {
    const btn = e.target.closest('.tpl');
    if (btn) store.set(TEMPLATES.find((t) => t.id === btn.dataset.id).values);
  });

  // Segmentit
  for (const group of $$('fieldset.seg')) {
    group.addEventListener('change', (e) => {
      if (e.target.matches('input[type=radio]')) store.set({ [group.dataset.key]: e.target.value });
    });
  }

  // Värisuattimet
  const swatchBox = $('#swatches');
  for (const id of SPECIES_ORDER) {
    const sp = SPECIES[id];
    const label = document.createElement('label');
    label.className = 'swatch';
    label.innerHTML = `<input type="radio" name="species" value="${id}" /><span class="chip" style="--w:${sp.wall};--t:${sp.trim}"></span><span class="swatch-name">${sp.label}</span>`;
    swatchBox.append(label);
  }
  swatchBox.addEventListener('change', (e) => {
    if (e.target.matches('input[type=radio]')) store.set({ species: e.target.value });
  });

  // Kytkimet
  for (const el of $$('input[type=checkbox][data-key]')) {
    el.addEventListener('change', () => store.set({ [el.dataset.key]: el.checked }));
  }

  // Painikkeet
  $('#btn-copy').addEventListener('click', actions.copyLink);
  $('#btn-shot').addEventListener('click', actions.screenshot);
  $('#btn-reset').addEventListener('click', actions.reset);

  // Paneelin kutistus
  const panel = $('#panel');
  const collapse = $('#collapse');
  collapse.addEventListener('click', () => {
    const collapsed = panel.classList.toggle('collapsed');
    collapse.setAttribute('aria-expanded', String(!collapsed));
    actions.layoutChanged?.();
  });

  function sync(state) {
    for (const el of ranges) {
      const key = el.dataset.key;
      const v = state[key];
      if (parseFloat(el.value) !== v) el.value = v;
      const pct = ((v - LIMITS[key].min) / (LIMITS[key].max - LIMITS[key].min)) * 100;
      el.style.setProperty('--p', `${pct}%`);
      $(`#out-${key}`).textContent = OUTPUTS[key](v);
      el.setAttribute('aria-valuetext', OUTPUTS[key](v));
    }
    for (const group of $$('fieldset.seg')) {
      for (const r of $$('input', group)) r.checked = r.value === state[group.dataset.key];
    }
    for (const r of $$('input', swatchBox)) r.checked = r.value === state.species;
    for (const el of $$('input[type=checkbox][data-key]')) el.checked = !!state[el.dataset.key];
    for (const btn of $$('.tpl', tplBox)) {
      const t = TEMPLATES.find((x) => x.id === btn.dataset.id);
      btn.setAttribute('aria-pressed', String(Object.entries(t.values).every(([k, v]) => state[k] === v)));
    }
    $('#wall-note').textContent =
      state.wallType === 'log'
        ? 'Pyöreät hirret ja ulkonevat nurkat (nurkkasalvos).'
        : 'Pystyvuoraus peiterimoilla ja nurkkalaudat.';
  }

  sync(store.get());
  store.subscribe(sync);
  return { sync };
}

/* ---------- Laskelmat ---------- */

function set(el, text) {
  if (el && el.textContent !== text) el.textContent = text;
}

export function renderStats(r, state) {
  const q = (k) => $(`[data-s="${k}"]`);
  set(q('floorOuter'), `${f1.format(r.floorOuter)} m²`);
  set(q('floorInner'), `sisämitoin n. ${f1.format(r.floorInner)} m²`);
  set(q('wallNet'), `${f1.format(r.wallNet)} m²`);
  set(q('openings'), `aukot (−${f1.format(r.openingsArea)} m²) vähennetty`);
  set(q('roofArea'), `${f1.format(r.roofArea)} m²`);
  set(q('volume'), `${f1.format(r.volume.total)} m³`);
  set(q('volumeNote'), `tiheys ${f0.format(r.species.density)} kg/m³ · ${f1.format(r.mass / 1000)} t`);
  set(q('co2'), `${f1.format(r.co2 / 1000)} t CO₂`);
  set(q('co2Note'), `${f0.format(r.co2)} kg · ${r.species.speciesName}`);
  const cars = r.carYears < 10 ? f1.format(r.carYears) : f0.format(r.carYears);
  set(q('co2Compare'), `≈ ${cars} henkilöauton vuoden päästöt (arvio)`);
  set($('[data-c="floor"]'), `${f0.format(r.floorOuter)} m²`);
  set($('[data-c="volume"]'), `${f1.format(r.volume.total)} m³`);
  set($('[data-c="co2"]'), `${f1.format(r.co2 / 1000)} t`);

  const hint = $('#win-hint');
  const short = r.windowsPlaced < r.windowsRequested;
  hint.hidden = !short;
  if (short) hint.textContent = `Seinille mahtuu vain ${r.windowsPlaced} ikkunaa.`;

  renderHow(r, state);
}

let lastHow = '';
function renderHow(r, state) {
  const v = r.volume;
  const rho = r.species.density;
  const wallRows =
    state.wallType === 'log'
      ? `<tr><td>Hirsiseinät</td><td>${f1.format(r.wallNet)} m² × ${f2.format(C.logThickness)} m</td><td>${f2.format(v.walls)} m³</td></tr>`
      : `<tr><td>Rankarunkoseinät</td><td>${f1.format(r.wallNet)} m² × ${f2.format(C.frameStuds + C.frameCladding + C.frameLining)} m <span class="muted">(rungot ${f3(C.frameStuds)} + vuorilauta ${f3(C.frameCladding)} + sisäpaneeli ${f3(C.frameLining)})</span></td><td>${f2.format(v.walls)} m³</td></tr>`;
  const html = `
    <p class="muted">Kaikki luvut ovat <strong>arvioita</strong> ulkomitoista – ne eivät korvaa rakennesuunnittelua tai määrälaskentaa.</p>
    <h3>Pinta-alat</h3>
    <ul>
      <li><strong>Lattia:</strong> pituus × leveys = ${f1.format(state.length)} × ${f1.format(state.width)} = ${f1.format(r.floorOuter)} m². Sisäpinta-ala: seinäpaksuus ${state.wallType === 'log' ? f2.format(C.logThickness) : f2.format(C.frameWallThickness)} m molemmin puolin.</li>
      <li><strong>Seinät:</strong> ympärys × seinäkorkeus + päätykolmiot/pulpetin lisäkorkeus (${f1.format(r.wallGross)} m²) − ikkunat (${f0.format(r.windowsPlaced)} × ${f2.format(C.windowW)} × ${f2.format(C.windowH)} m) − ovi (${f2.format(C.doorW)} × ${f2.format(C.doorH)} m) = ${f1.format(r.wallNet)} m².</li>
      <li><strong>Katto:</strong> (pituus + 2 × ${f1.format(C.overhang)} m) × (leveys + 2 × ${f1.format(C.overhang)} m) ÷ cos(kaltevuus) = ${f1.format(r.roofArea)} m². Kaava pätee harja-, pulpetti- ja aumakatolle, kun kaikki lappeet ovat yhtä kalteat.</li>
    </ul>
    <h3>Puun tilavuus</h3>
    <table>
      <tbody>
        ${wallRows}
        <tr><td>Kattorakenne</td><td>${f1.format(r.roofArea)} m² × ${f2.format(C.roofStructure)} m</td><td>${f2.format(v.roof)} m³</td></tr>
        <tr><td>Lattia</td><td>${f1.format(r.floorOuter)} m² × ${f2.format(C.floorStructure)} m</td><td>${f2.format(v.floor)} m³</td></tr>
        <tr><td>Terassi</td><td>${f1.format(r.deckArea)} m² × ${f2.format(C.deckStructure)} m</td><td>${f2.format(v.deck)} m³</td></tr>
        <tr class="sum"><td colspan="2">Yhteensä</td><td>${f2.format(v.total)} m³</td></tr>
      </tbody>
    </table>
    <p class="muted">Paksuudet ovat tasapaksuiksi muunnettuja puumääriä (esim. rangat k600, laudoitus, kattoruoteet).</p>
    <h3>Hiilidioksidi</h3>
    <p class="formula">CO₂ = V × ρ × 0,5 × 44/12</p>
    <p>${f2.format(v.total)} m³ × ${f0.format(rho)} kg/m³ × 0,5 × 3,667 = ${f0.format(r.co2)} kg = <strong>${f1.format(r.co2 / 1000)} t CO₂</strong></p>
    <ul>
      <li>ρ = puun tiheys kuivana-ilmassa (n. 12 % kosteus): mänty ≈ 460 kg/m³, kuusi ≈ 420 kg/m³. Valittu: ${r.species.speciesName}.</li>
      <li>0,5 = hiilen osuus kuivapainosta (karkea oletus; tiheyttä ei korjata kosteudella).</li>
      <li>44/12 = CO₂:n ja hiilen moolimassojen suhde.</li>
      <li>Luku kuvaa puuhun sitoutunutta hiiltä, ei koko rakennuksen elinkaaren päästöjä.</li>
      <li><strong>Autovertailu:</strong> keskimääräisen suomalaisen henkilöauton oletetaan päästävän ${f1.format(C.carYearCo2 / 1000)} t CO₂ vuodessa (n. 13 000 km × ~120 g/km). Tulos = CO₂ ÷ ${f1.format(C.carYearCo2 / 1000)} t ≈ ${f1.format(r.carYears)} auton vuotta. Vertailu on havainnollinen arvio, ei laskennallinen väite.</li>
    </ul>`;
  if (html === lastHow) return;
  lastHow = html;
  $('#how-body').innerHTML = html;
}
const f3 = (n) => nf(3).format(n);

/* ---------- Toast ---------- */

let toastTimer = 0;
export function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}
