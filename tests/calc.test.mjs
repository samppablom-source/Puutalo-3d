// Nollariippuvuuksinen testi: node tests/calc.test.mjs
import assert from 'node:assert/strict';
import { calculate, planOpenings, C } from '../src/calc.js';
import { DEFAULTS, parseState, serializeState } from '../src/state.js';

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log(`  ok   ${name}`);
  } catch (err) {
    console.error(`  FAIL ${name}\n       ${err.message}`);
    process.exitCode = 1;
  }
}
const near = (actual, expected, tol = 1e-6, msg = '') =>
  assert.ok(Math.abs(actual - expected) <= tol, `${msg} odotettu ${expected}, saatiin ${actual}`);

const base = { ...DEFAULTS, length: 10, width: 7, wallHeight: 2.8, pitch: 30, windows: 5, door: true, deck: true };
const cos30 = Math.cos(Math.PI / 6);
const tan30 = Math.tan(Math.PI / 6);

console.log('calc.js');

test('lattiapinta-ala: ulko- ja sisämitat', () => {
  const r = calculate({ ...base, wallType: 'log' });
  near(r.floorOuter, 70);
  near(r.floorInner, (10 - 0.4) * (7 - 0.4)); // 63,36
  near(calculate({ ...base, wallType: 'frame' }).floorInner, (10 - 0.5) * (7 - 0.5));
});

test('harjakatto: 2 lappeen käsin laskettu pinta-ala', () => {
  // lape: pituus 10 + 2*0,5 = 11 m, juoksu (7/2 + 0,5) = 4 m -> kaltevaa 4 / cos30
  const hand = 2 * 11 * (4 / cos30);
  near(hand, 101.6136, 1e-3);
  near(calculate({ ...base, roofType: 'gable' }).roofArea, hand, 1e-9);
});

test('pulpettikatto: yksi taso (leveys + 2*0,5) / cos(kaltevuus)', () => {
  const hand = 11 * (8 / cos30);
  near(calculate({ ...base, roofType: 'shed' }).roofArea, hand, 1e-9);
});

test('aumakatto: summa neljästä lappeesta (trapetsit + kolmiot)', () => {
  // räystäsmitat 11 x 8, harjan pituus L - W = 3; kaikilla lappeilla juoksu 4 m
  const slope = 4 / cos30;
  const trapezoids = 2 * ((11 + 3) / 2) * slope;
  const triangles = 2 * (8 * slope) / 2;
  near(trapezoids + triangles, 101.6136, 1e-3);
  near(calculate({ ...base, roofType: 'hip' }).roofArea, trapezoids + triangles, 1e-9);
});

test('kattopinta-ala kasvaa kaltevuuden mukana (45°)', () => {
  near(calculate({ ...base, pitch: 45 }).roofArea, (11 * 8) / Math.cos(Math.PI / 4), 1e-9);
});

test('seinäpinta-ala: harjakatto, aukot vähennetty', () => {
  const gross = 2 * (10 + 7) * 2.8 + (7 * 7 * tan30) / 2;
  const openings = 5 * 1.2 * 1.2 + 1.0 * 2.1;
  const r = calculate({ ...base, roofType: 'gable' });
  near(r.wallGross, gross, 1e-9);
  near(r.wallNet, gross - openings, 1e-9);
});

test('seinäpinta-ala: pulpetti lisää päädyt ja takaseinän, aumakatto ei lisää mitään', () => {
  const flat = 2 * 17 * 2.8;
  near(calculate({ ...base, roofType: 'hip' }).wallGross, flat, 1e-9);
  near(calculate({ ...base, roofType: 'shed' }).wallGross, flat + 7 * 7 * tan30 + 10 * 7 * tan30, 1e-9);
});

test('puun tilavuus (hirsi, mänty) ja CO2 = V × ρ × 0,5 × 44/12', () => {
  const r = calculate({ ...base, roofType: 'gable', wallType: 'log', species: 'pine' });
  const walls = r.wallNet * 0.2;
  const roof = r.roofArea * 0.09;
  const floor = 70 * 0.08;
  const deck = 10 * 2.4 * 0.07;
  near(r.volume.total, walls + roof + floor + deck, 1e-9);
  near(r.co2, r.volume.total * 460 * 0.5 * (44 / 12), 1e-6);
  near(r.co2, 30725, 5, 'oletustalon CO2 (kg)');
});

test('kuusen tiheys 420 -> CO2 suhteessa 420/460', () => {
  const pine = calculate({ ...base, species: 'pine' });
  const spruce = calculate({ ...base, species: 'spruce' });
  near(spruce.co2 / pine.co2, 420 / 460, 1e-9);
});

test('terassi pois -> terassin tilavuus 0', () => {
  const r = calculate({ ...base, deck: false });
  assert.equal(r.volume.deck, 0);
  assert.equal(r.deckArea, 0);
});

test('autovertailu: 1,6 t CO2 / vuosi', () => {
  const r = calculate(base);
  near(r.carYears, r.co2 / C.carYearCo2, 1e-9);
  assert.equal(C.carYearCo2, 1600);
});

test('ikkunoiden sijoittelu: ei yli kapasiteetin, jakautuu seinille', () => {
  const small = planOpenings({ ...base, length: 4, width: 3, windows: 12 });
  assert.ok(small.placed < 12 && small.placed === small.capacity);
  const normal = planOpenings({ ...base, windows: 5 });
  assert.equal(normal.placed, 5);
  assert.equal(Object.values(normal.byWall).reduce((a, b) => a + b, 0), 5);
  assert.equal(planOpenings({ ...base, windows: 0 }).placed, 0);
});

console.log('state.js');

test('URL-parametrit: kierros (serialize -> parse) ja rajojen pakotus', () => {
  const s = { ...DEFAULTS, length: 13.5, roofType: 'hip', species: 'red', door: false, hour: 7.25 };
  assert.deepEqual(parseState(`?${serializeState(s)}`), s);
  const bad = parseState('?pituus=999&leveys=-3&katto=ufo&aika=abc&puulaji=x');
  assert.equal(bad.length, 16);
  assert.equal(bad.width, 3);
  assert.equal(bad.roofType, DEFAULTS.roofType);
  assert.equal(bad.hour, DEFAULTS.hour);
  assert.equal(bad.species, DEFAULTS.species);
});

console.log(`\n${passed} testiä läpi${process.exitCode ? ' – VIRHEITÄ' : ''}`);
