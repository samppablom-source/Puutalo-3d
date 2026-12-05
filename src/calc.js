// Puhtaat laskentafunktiot: pinta-alat, tilavuus ja hiilidioksidi.
// Ei riippuvuuksia Three.js:ään tai DOMiin – kaikki luvut ovat ARVIOITA.

import { SPECIES } from './presets.js';

export const C = {
  overhang: 0.5, // räystään ulkonema (m)
  logThickness: 0.2, // hirsiseinän paksuus (m)
  frameWallThickness: 0.25, // rankaseinän paksuus (m), vain sisäpinta-alan arvioon
  windowW: 1.2,
  windowH: 1.2,
  windowSill: 0.9,
  doorW: 1.0,
  doorH: 2.1,
  deckDepth: 2.4,
  // Rankarunkoseinän ekvivalentti puumassan paksuus (m)
  frameStuds: 0.013, // 48x148 k600 + ylä-/alajuoksut
  frameCladding: 0.028, // pystyvuorilauta + peiterimat
  frameLining: 0.014, // sisäpaneeli
  roofStructure: 0.09, // kattoristikot/ruoteet/aluslaudoitus (m)
  floorStructure: 0.08, // lattiapalkit + lattialaudat (m)
  deckStructure: 0.07, // terassin laudat + rungot (m)
  carbonFraction: 0.5,
  co2Ratio: 44 / 12,
  carYearCo2: 1600, // kg CO2 / vuosi: keskimääräinen henkilöauto (~13 000 km × ~120 g/km)
};

const rad = (deg) => (deg * Math.PI) / 180;

/** Ikkunoiden jako seinille. Palauttaa montako ikkunaa kullekin seinälle mahtuu/sijoitetaan. */
export function planOpenings(state) {
  const walls = [
    { id: 'front', len: state.length, door: state.door },
    { id: 'back', len: state.length, door: false },
    { id: 'right', len: state.width, door: false },
    { id: 'left', len: state.width, door: false },
  ];
  const SLOT = 1.8;
  for (const w of walls) {
    // Ovellisella seinällä ikkunat jakautuvat ovesta kahdelle puolelle
    w.cap = w.door
      ? 2 * Math.max(0, Math.floor((w.len / 2 - C.doorW / 2) / SLOT))
      : Math.max(0, Math.floor(w.len / SLOT));
    w.count = 0;
  }
  let placed = 0;
  for (let i = 0; i < state.windows; i++) {
    let best = null;
    let bestScore = Infinity;
    for (const w of walls) {
      if (w.count >= w.cap) continue;
      const score = (w.count + (w.door ? 1 : 0)) / w.len;
      if (score < bestScore - 1e-9) {
        bestScore = score;
        best = w;
      }
    }
    if (!best) break;
    best.count++;
    placed++;
  }
  const byWall = {};
  for (const w of walls) byWall[w.id] = w.count;
  const capacity = walls.reduce((s, w) => s + w.cap, 0);
  return { byWall, placed, capacity, requested: state.windows };
}

/** Katon geometria: harjakorkeus, räystäskorkeus jne. (mitat metreinä) */
export function roofDims(state) {
  const { length: L, width: W, wallHeight: H, roofType, pitch } = state;
  const tp = Math.tan(rad(pitch));
  const o = C.overhang;
  let ridge;
  if (roofType === 'gable') ridge = H + (W / 2) * tp;
  else if (roofType === 'shed') ridge = H + W * tp;
  else ridge = H + (Math.min(L, W) / 2) * tp;
  return { tanP: tp, cosP: Math.cos(rad(pitch)), ridge, eaveDrop: o * tp, rise: ridge - H };
}

/** Pystyetäisyys katon alapinnasta (m, seinänlinjan korkeus H = 0 + H) pisteessä (x,z). */
export function roofHeightAt(state, x, z) {
  const { length: L, width: W, wallHeight: H, roofType } = state;
  const tp = Math.tan(rad(state.pitch));
  if (roofType === 'gable') return H + (W / 2 - Math.abs(z)) * tp;
  if (roofType === 'shed') return H + (W / 2 - z) * tp;
  return H + Math.min(W / 2 - Math.abs(z), L / 2 - Math.abs(x)) * tp;
}

export function calculate(state) {
  const { length: L, width: W, wallHeight: H, roofType, pitch, wallType, species } = state;
  const sp = SPECIES[species] || SPECIES.pine;
  const tp = Math.tan(rad(pitch));
  const o = C.overhang;

  // Lattia
  const floorOuter = L * W;
  const t = wallType === 'log' ? C.logThickness : C.frameWallThickness;
  const floorInner = Math.max(0, (L - 2 * t) * (W - 2 * t));

  // Seinät (ulkomitoin)
  const base = 2 * (L + W) * H;
  let gableExtra = 0;
  if (roofType === 'gable') gableExtra = (W * W * tp) / 2;
  else if (roofType === 'shed') gableExtra = W * W * tp + L * W * tp;
  const wallGross = base + gableExtra;

  const open = planOpenings(state);
  const windowsArea = open.placed * C.windowW * C.windowH;
  const doorArea = state.door ? C.doorW * C.doorH : 0;
  const openingsArea = windowsArea + doorArea;
  const wallNet = Math.max(0, wallGross - openingsArea);

  // Katto: sama kaava kaikille tyypeille, kun kaikilla lappeilla sama kaltevuus
  const roofPlan = (L + 2 * o) * (W + 2 * o);
  const roofArea = roofPlan / Math.cos(rad(pitch));

  // Terassi
  const deckArea = state.deck ? L * C.deckDepth : 0;

  // Tilavuudet
  let wallVolume;
  let wallDetail;
  if (wallType === 'log') {
    wallVolume = wallNet * C.logThickness;
    wallDetail = { hirret: wallVolume };
  } else {
    const studs = wallNet * C.frameStuds;
    const cladding = wallNet * C.frameCladding;
    const lining = wallNet * C.frameLining;
    wallVolume = studs + cladding + lining;
    wallDetail = { rungot: studs, vuorilaudat: cladding, sisapaneeli: lining };
  }
  const roofVolume = roofArea * C.roofStructure;
  const floorVolume = floorOuter * C.floorStructure;
  const deckVolume = deckArea * C.deckStructure;
  const volume = wallVolume + roofVolume + floorVolume + deckVolume;

  const mass = volume * sp.density; // kg
  const co2 = mass * C.carbonFraction * C.co2Ratio; // kg

  return {
    species: sp,
    floorOuter,
    floorInner,
    wallGross,
    openingsArea,
    windowsPlaced: open.placed,
    windowsRequested: state.windows,
    windowsCapacity: open.capacity,
    wallNet,
    roofArea,
    deckArea,
    volume: { walls: wallVolume, wallDetail, roof: roofVolume, floor: floorVolume, deck: deckVolume, total: volume },
    mass,
    co2,
    carYears: co2 / C.carYearCo2,
  };
}
