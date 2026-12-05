// Talon geometria. Kaikki osat kerätään materiaalikohtaisiin ämpäreihin ja yhdistetään
// yhdeksi meshiksi per materiaali (muutama draw call).

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { C, planOpenings, roofHeightAt } from './calc.js';
import { SPECIES } from './presets.js';
import { getTexture } from './textures.js';

export const BASE = 0.45; // sokkelin korkeus (m)
const LOG_OVERHANG = 0.22;
const ROOF_T = 0.12; // kattolevyn paksuus (m)

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------- Apurit ---------- */

function boxGeo(x0, x1, y0, y1, z0, z1) {
  const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  setUvByNormal(g);
  return g;
}

/** UV metreinä sen mukaan, mihin suuntaan pinta osoittaa. */
function setUvByNormal(g) {
  const p = g.attributes.position;
  const n = g.attributes.normal;
  const uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i));
    const ay = Math.abs(n.getY(i));
    const az = Math.abs(n.getZ(i));
    if (ax >= ay && ax >= az) uv.setXY(i, p.getZ(i), p.getY(i));
    else if (ay >= az) uv.setXY(i, p.getX(i), p.getZ(i));
    else uv.setXY(i, p.getX(i), p.getY(i));
  }
}

class Collector {
  constructor() {
    this.map = new Map();
    this.M = new THREE.Matrix4();
  }
  put(key, geo, shade = 1) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (g !== geo) geo.dispose();
    g.applyMatrix4(this.M);
    const col = new Float32Array(g.attributes.position.count * 3).fill(shade);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    if (!this.map.has(key)) this.map.set(key, []);
    this.map.get(key).push(g);
  }
  box(key, x0, x1, y0, y1, z0, z1, shade = 1) {
    if (x1 - x0 < 1e-4 || y1 - y0 < 1e-4 || z1 - z0 < 1e-4) return;
    this.put(key, boxGeo(x0, x1, y0, y1, z0, z1), shade);
  }
}

function subtractRects(rect, holes) {
  let pieces = [rect];
  for (const h of holes) {
    const next = [];
    for (const r of pieces) {
      if (h.u1 <= r.u0 || h.u0 >= r.u1 || h.y1 <= r.y0 || h.y0 >= r.y1) {
        next.push(r);
        continue;
      }
      if (h.u0 > r.u0) next.push({ u0: r.u0, u1: h.u0, y0: r.y0, y1: r.y1 });
      if (h.u1 < r.u1) next.push({ u0: h.u1, u1: r.u1, y0: r.y0, y1: r.y1 });
      const m0 = Math.max(r.u0, h.u0);
      const m1 = Math.min(r.u1, h.u1);
      if (h.y0 > r.y0) next.push({ u0: m0, u1: m1, y0: r.y0, y1: h.y0 });
      if (h.y1 < r.y1) next.push({ u0: m0, u1: m1, y0: h.y1, y1: r.y1 });
    }
    pieces = next;
  }
  return pieces.filter((p) => p.u1 - p.u0 > 0.01 && p.y1 - p.y0 > 0.01);
}

function topAt(poly, u) {
  if (u <= poly[0][0]) return poly[0][1];
  for (let i = 0; i < poly.length - 1; i++) {
    const [u1, h1] = poly[i];
    const [u2, h2] = poly[i + 1];
    if (u <= u2) return h1 + ((h2 - h1) * (u - u1)) / (u2 - u1 || 1);
  }
  return poly[poly.length - 1][1];
}

/** Väli, jolla (koveran) profiilin korkeus on >= y. */
function intervalAtY(poly, y) {
  const xs = [];
  for (let i = 0; i < poly.length; i++) {
    const [u, h] = poly[i];
    if (h >= y) xs.push(u);
    if (i < poly.length - 1) {
      const [u2, h2] = poly[i + 1];
      if ((h - y) * (h2 - y) < 0) xs.push(u + ((u2 - u) * (y - h)) / (h2 - h));
    }
  }
  return xs.length ? [Math.min(...xs), Math.max(...xs)] : null;
}

/* ---------- Materiaalit ---------- */

function makeMaterials(sp, aniso) {
  const H = getTexture('grainH', aniso);
  const V = getTexture('grainV', aniso);
  const col = (hex, f = 1) => new THREE.Color(hex).multiplyScalar(f);
  const wood = (map, color, rough = 0.8) =>
    new THREE.MeshStandardMaterial({ map, color, roughness: rough, metalness: 0, vertexColors: true });
  const mats = {
    log: wood(H, col(sp.wall), 0.78),
    core: wood(V, col(sp.wall, 0.5)),
    board: wood(V, col(sp.wall)),
    batten: wood(V, col(sp.wall, 1.05)),
    trim: wood(V, col(sp.trim)),
    trimH: wood(H, col(sp.trim)),
    door: wood(V, col(sp.door), 0.7),
    deck: wood(H, col(sp.deck), 0.85),
    deckDark: wood(H, col(sp.deck, 0.5), 0.9),
    roofEdge: wood(H, col(sp.trim), 0.8),
    roof: new THREE.MeshStandardMaterial({
      map: getTexture('seam', aniso),
      normalMap: getTexture('seamNormal', aniso),
      normalScale: new THREE.Vector2(1.1, 1.1),
      color: col(sp.roof),
      roughness: 0.48,
      metalness: 0.25,
      vertexColors: true,
    }),
    ridge: new THREE.MeshStandardMaterial({
      color: col(sp.roof, 1.55),
      roughness: 0.42,
      metalness: 0.3,
      vertexColors: true,
    }),
    metal: new THREE.MeshStandardMaterial({ color: '#2b2e31', roughness: 0.4, metalness: 0.7, vertexColors: true }),
    glass: new THREE.MeshStandardMaterial({
      color: '#bcdcec',
      transparent: true,
      opacity: 0.34,
      roughness: 0.04,
      metalness: 0,
      depthWrite: false,
      vertexColors: true,
    }),
    plinth: new THREE.MeshStandardMaterial({
      map: getTexture('stone', aniso),
      color: '#a8a59e',
      roughness: 0.95,
      vertexColors: true,
    }),
    stone: new THREE.MeshStandardMaterial({
      map: getTexture('stone', aniso),
      color: '#c4c0b8',
      roughness: 0.95,
      vertexColors: true,
    }),
    brick: new THREE.MeshStandardMaterial({
      map: getTexture('stone', aniso),
      color: '#8a5a4b',
      roughness: 0.92,
      vertexColors: true,
    }),
    gravel: new THREE.MeshStandardMaterial({
      map: getTexture('gravel', aniso),
      color: '#d2ccc0',
      roughness: 1,
      vertexColors: true,
    }),
  };
  return mats;
}

// avain -> [cast, receive]
const SHADOW = {
  glass: [false, false],
  gravel: [false, true],
  stone: [false, true],
};

/* ---------- Seinät ---------- */

function wallDefs(s) {
  const { length: L, width: W, wallHeight: H, roofType } = s;
  const tp = Math.tan((s.pitch * Math.PI) / 180);
  const flat = (len, h) => [
    [-len / 2, h],
    [len / 2, h],
  ];
  const backH = roofType === 'shed' ? H + W * tp : H;
  const sidePoly = (side) => {
    if (roofType === 'gable')
      return [
        [-W / 2, H],
        [0, H + (W / 2) * tp],
        [W / 2, H],
      ];
    if (roofType === 'shed') {
      // oikea seinä: u = -z, matala etuosa u=-W/2; vasen: u = z
      return side === 'right'
        ? [
            [-W / 2, H],
            [W / 2, H + W * tp],
          ]
        : [
            [-W / 2, H + W * tp],
            [W / 2, H],
          ];
    }
    return flat(W, H);
  };
  return [
    { id: 'front', len: L, px: 0, pz: W / 2, rot: 0, parity: 0, top: flat(L, H) },
    { id: 'back', len: L, px: 0, pz: -W / 2, rot: Math.PI, parity: 0, top: flat(L, backH) },
    { id: 'right', len: W, px: L / 2, pz: 0, rot: Math.PI / 2, parity: 1, top: sidePoly('right') },
    { id: 'left', len: W, px: -L / 2, pz: 0, rot: -Math.PI / 2, parity: 1, top: sidePoly('left') },
  ];
}

function placeOpenings(s, wall, c, plan) {
  const out = [];
  const k = plan.byWall[wall.id] || 0;
  const sill = Math.round(C.windowSill / c) * c;
  const wTop = sill + Math.max(1, Math.round(C.windowH / c)) * c;
  const mk = (uc) => ({
    kind: 'window',
    u0: uc - C.windowW / 2,
    u1: uc + C.windowW / 2,
    y0: sill,
    y1: wTop,
  });
  const hasDoor = wall.id === 'front' && s.door;
  if (hasDoor) {
    out.push({
      kind: 'door',
      u0: -C.doorW / 2,
      u1: C.doorW / 2,
      y0: 0,
      y1: Math.round(C.doorH / c) * c,
    });
    const R = wall.len / 2 - C.doorW / 2;
    const kl = Math.ceil(k / 2);
    const kr = k - kl;
    for (let j = 0; j < kl; j++) out.push(mk(-wall.len / 2 + (j + 0.5) * (R / kl)));
    for (let j = 0; j < kr; j++) out.push(mk(wall.len / 2 - (j + 0.5) * (R / kr)));
  } else {
    for (let j = 0; j < k; j++) out.push(mk(-wall.len / 2 + (j + 0.5) * (wall.len / k)));
  }
  return out;
}

function addLog(B, a, b, yc, r, rnd) {
  const len = b - a;
  const g = new THREE.CylinderGeometry(r, r, len, 14, 1, false);
  g.rotateZ(Math.PI / 2);
  g.translate((a + b) / 2, yc, -r);
  const uv = g.attributes.uv;
  const pos = g.attributes.position;
  const torso = 15 * 2;
  const off = rnd() * 7;
  for (let k = 0; k < pos.count; k++) {
    if (k < torso) uv.setXY(k, pos.getX(k) + off, uv.getX(k) * 2 * Math.PI * r);
    else uv.setXY(k, pos.getZ(k), pos.getY(k));
  }
  B.put('log', g, 0.88 + rnd() * 0.16);
}

function buildLogWall(B, wall, c, rnd, s) {
  const r = c * 0.52;
  const len = wall.len;
  const maxTop = Math.max(...wall.top.map((p) => p[1]));
  const n = Math.ceil(maxTop / c) + 1;
  for (let i = 0; i < n; i++) {
    const yc = (i + 0.5) * c;
    const iv = intervalAtY(wall.top, yc);
    if (!iv) continue;
    let a = Math.max(iv[0], -len / 2);
    let b = Math.min(iv[1], len / 2);
    const ext = (i + wall.parity) % 2 === 0;
    // Räystäällä katto laskee ulospäin: jyrkällä katolla ylimpien hirsien nurkkaulkonema rajataan,
    // ettei hirren pää työnny katon läpi.
    let ov = LOG_OVERHANG;
    const eaveDrops = s.roofType === 'hip' || wall.parity === 1;
    if (eaveDrops) {
      const tp = Math.tan((s.pitch * Math.PI) / 180);
      const dt = ROOF_T / Math.cos((s.pitch * Math.PI) / 180);
      ov = Math.min(LOG_OVERHANG, Math.max(0, (s.wallHeight + dt - 0.02 - (yc + r)) / tp));
    }
    if (a <= -len / 2 + 1e-6) a = ext ? -len / 2 - ov : -len / 2 + 2 * r;
    if (b >= len / 2 - 1e-6) b = ext ? len / 2 + ov : len / 2 - 2 * r;
    const holes = wall.openings
      .filter((o) => yc > o.y0 + 1e-6 && yc < o.y1 - 1e-6)
      .map((o) => [o.u0, o.u1])
      .sort((p, q) => p[0] - q[0]);
    let segs = [[a, b]];
    for (const [h0, h1] of holes) {
      const next = [];
      for (const [s0, s1] of segs) {
        if (h1 <= s0 || h0 >= s1) next.push([s0, s1]);
        else {
          if (h0 > s0) next.push([s0, h0]);
          if (h1 < s1) next.push([h1, s1]);
        }
      }
      segs = next;
    }
    for (const [s0, s1] of segs) if (s1 - s0 > 0.06) addLog(B, s0, s1, yc, r, rnd);
  }
}

function buildFrameWall(B, wall, rnd) {
  const len = wall.len;
  const doors = wall.openings.filter((o) => o.kind === 'door');
  const wins = wall.openings.filter((o) => o.kind === 'window');

  // Ydin: ääriviiva + reiät
  const shape = new THREE.Shape();
  shape.moveTo(-len / 2, 0);
  for (const d of doors) {
    shape.lineTo(d.u0, 0);
    shape.lineTo(d.u0, d.y1);
    shape.lineTo(d.u1, d.y1);
    shape.lineTo(d.u1, 0);
  }
  shape.lineTo(len / 2, 0);
  for (let i = wall.top.length - 1; i >= 0; i--) shape.lineTo(wall.top[i][0], wall.top[i][1]);
  shape.closePath();
  for (const w of wins) {
    const h = new THREE.Path();
    h.moveTo(w.u0, w.y0);
    h.lineTo(w.u1, w.y0);
    h.lineTo(w.u1, w.y1);
    h.lineTo(w.u0, w.y1);
    h.closePath();
    shape.holes.push(h);
  }
  const core = new THREE.ExtrudeGeometry(shape, { depth: 0.17, bevelEnabled: false });
  core.translate(0, 0, -0.2);
  B.put('core', core);

  // Pystylaudat ja peiterimat
  const count = Math.max(2, Math.round(len / 0.15));
  const mw = len / count;
  const holes = wall.openings.map((o) => ({ u0: o.u0, u1: o.u1, y0: o.y0, y1: o.y1 }));
  for (let i = 0; i < count; i++) {
    const u0 = -len / 2 + i * mw + 0.004;
    const u1 = -len / 2 + (i + 1) * mw - 0.004;
    const top = Math.max(topAt(wall.top, u0), topAt(wall.top, u1));
    for (const p of subtractRects({ u0, u1, y0: 0, y1: top }, holes))
      B.box('board', p.u0, p.u1, p.y0, p.y1, -0.03, 0, 0.9 + rnd() * 0.16);
  }
  for (let j = 1; j < count; j++) {
    const u = -len / 2 + j * mw;
    const top = topAt(wall.top, u);
    for (const p of subtractRects({ u0: u - 0.022, u1: u + 0.022, y0: 0, y1: top }, holes))
      B.box('batten', p.u0, p.u1, p.y0, p.y1, 0, 0.022, 0.95 + rnd() * 0.1);
  }
}

function decorateWindow(B, o) {
  const { u0, u1, y0, y1 } = o;
  const cw = 0.075;
  const zo = 0.045;
  B.box('trim', u0 - cw, u0, y0 - 0.02, y1 + cw, -0.02, zo);
  B.box('trim', u1, u1 + cw, y0 - 0.02, y1 + cw, -0.02, zo);
  B.box('trim', u0 - cw, u1 + cw, y1, y1 + cw, -0.02, zo);
  B.box('trimH', u0 - cw - 0.03, u1 + cw + 0.03, y0 - 0.055, y0, -0.02, 0.09);
  // Ikkunan puitteet
  const f = 0.05;
  const z0 = -0.13;
  const z1 = -0.07;
  B.box('trim', u0, u0 + f, y0, y1, z0, z1);
  B.box('trim', u1 - f, u1, y0, y1, z0, z1);
  B.box('trim', u0, u1, y0, y0 + f, z0, z1);
  B.box('trim', u0, u1, y1 - f, y1, z0, z1);
  const uc = (u0 + u1) / 2;
  const yc = (y0 + y1) / 2;
  B.box('trim', uc - 0.02, uc + 0.02, y0, y1, z0 + 0.01, z1 - 0.01);
  B.box('trim', u0, u1, yc - 0.02, yc + 0.02, z0 + 0.01, z1 - 0.01);
  B.box('glass', u0, u1, y0, y1, -0.105, -0.095);
}

function decorateDoor(B, o) {
  const { u0, u1, y0, y1 } = o;
  const cw = 0.08;
  B.box('trim', u0 - cw, u0, y0, y1 + cw, -0.02, 0.045);
  B.box('trim', u1, u1 + cw, y0, y1 + cw, -0.02, 0.045);
  B.box('trim', u0 - cw, u1 + cw, y1, y1 + cw, -0.02, 0.045);
  B.box('deck', u0 - 0.02, u1 + 0.02, y0 - 0.03, y0 + 0.02, -0.2, 0.07);
  // Ovilehti
  B.box('door', u0 + 0.02, u1 - 0.02, y0 + 0.02, y1 - 0.02, -0.13, -0.08);
  // Peilit
  B.box('door', u0 + 0.12, u1 - 0.12, y0 + 0.22, y0 + 0.9, -0.08, -0.065);
  B.box('door', u0 + 0.12, u1 - 0.12, y1 - 0.85, y1 - 0.2, -0.08, -0.065);
  // Pieni ikkuna ovessa
  B.box('trim', u0 + 0.22, u1 - 0.22, y1 - 0.8, y1 - 0.25, -0.075, -0.06);
  B.box('glass', u0 + 0.26, u1 - 0.26, y1 - 0.76, y1 - 0.29, -0.065, -0.055);
  // Kahva
  B.box('metal', u1 - 0.14, u1 - 0.1, y0 + 0.95, y0 + 1.2, -0.065, -0.035);
}

function buildWalls(B, s, plan, rnd) {
  const c = s.wallHeight / Math.max(1, Math.round(s.wallHeight / 0.2));
  for (const wall of wallDefs(s)) {
    wall.openings = placeOpenings(s, wall, c, plan);
    B.M.makeTranslation(wall.px, BASE, wall.pz).multiply(new THREE.Matrix4().makeRotationY(wall.rot));
    if (s.wallType === 'log') buildLogWall(B, wall, c, rnd, s);
    else buildFrameWall(B, wall, rnd);
    for (const o of wall.openings) (o.kind === 'door' ? decorateDoor : decorateWindow)(B, o);
  }

  // Nurkkalaudat (rankarunko)
  B.M.makeTranslation(0, BASE, 0);
  if (s.wallType === 'frame') {
    const L = s.length;
    const W = s.width;
    const tp = Math.tan((s.pitch * Math.PI) / 180);
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        const h = s.roofType === 'shed' && sz < 0 ? s.wallHeight + W * tp : s.wallHeight;
        const cx = (sx * L) / 2;
        const cz = (sz * W) / 2;
        const xa = sx > 0 ? cx - 0.1 : cx - 0.04;
        const xb = sx > 0 ? cx + 0.04 : cx + 0.1;
        const za = sz > 0 ? cz - 0.1 : cz - 0.04;
        const zb = sz > 0 ? cz + 0.04 : cz + 0.1;
        B.box('trim', xa, xb, 0, h, za, zb);
      }
  }

  // Sisälattia
  B.M.makeTranslation(0, BASE, 0);
  B.box('deck', -s.length / 2 + 0.1, s.length / 2 - 0.1, 0, 0.03, -s.width / 2 + 0.1, s.width / 2 - 0.1);
}

/* ---------- Katto ---------- */

function roofPolys(s) {
  const { length: L, width: W, wallHeight: H, roofType } = s;
  const tp = Math.tan((s.pitch * Math.PI) / 180);
  const o = C.overhang;
  const Ex = L / 2 + o;
  const Ez = W / 2 + o;
  const eY = H - o * tp;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  if (roofType === 'gable') {
    const R = H + (W / 2) * tp;
    return [
      [V(-Ex, eY, Ez), V(Ex, eY, Ez), V(Ex, R, 0), V(-Ex, R, 0)],
      [V(Ex, eY, -Ez), V(-Ex, eY, -Ez), V(-Ex, R, 0), V(Ex, R, 0)],
    ];
  }
  if (roofType === 'shed') {
    const hi = H + (W / 2 + Ez) * tp;
    return [[V(-Ex, eY, Ez), V(Ex, eY, Ez), V(Ex, hi, -Ez), V(-Ex, hi, -Ez)]];
  }
  const R = H + (Math.min(L, W) / 2) * tp;
  const FL = V(-Ex, eY, Ez);
  const FR = V(Ex, eY, Ez);
  const BR = V(Ex, eY, -Ez);
  const BL = V(-Ex, eY, -Ez);
  if (L >= W) {
    const rx = (L - W) / 2;
    const R1 = V(-rx, R, 0);
    const R2 = V(rx, R, 0);
    return [[FL, FR, R2, R1], [FR, BR, R2], [BR, BL, R1, R2], [BL, FL, R1]];
  }
  const rz = (W - L) / 2;
  const R1 = V(0, R, rz);
  const R2 = V(0, R, -rz);
  return [[FL, FR, R1], [FR, BR, R2, R1], [BR, BL, R2], [BL, FL, R1, R2]];
}

function orient(poly) {
  // poistetaan peräkkäiset duplikaatit, käännetään niin että normaali osoittaa ylös
  const p = poly.filter((v, i) => v.distanceToSquared(poly[(i + 1) % poly.length]) > 1e-8);
  const n = new THREE.Vector3();
  for (let i = 0; i < p.length; i++) {
    const a = p[i];
    const b = p[(i + 1) % p.length];
    n.x += (a.y - b.y) * (a.z + b.z);
    n.y += (a.z - b.z) * (a.x + b.x);
    n.z += (a.x - b.x) * (a.y + b.y);
  }
  return n.y < 0 ? p.reverse() : p;
}

function polyNormal(p) {
  const a = new THREE.Vector3().subVectors(p[1], p[0]);
  const b = new THREE.Vector3().subVectors(p[2], p[0]);
  return a.cross(b).normalize();
}

function polysToGeo(polys, roofUv) {
  const pos = [];
  const nor = [];
  const uvs = [];
  for (const p of polys) {
    const n = polyNormal(p);
    let ua;
    let va;
    if (roofUv) {
      va = new THREE.Vector3(0, -1, 0).addScaledVector(n, n.y).normalize();
      ua = new THREE.Vector3().crossVectors(n, va).normalize();
    }
    for (let i = 1; i < p.length - 1; i++) {
      for (const v of [p[0], p[i], p[i + 1]]) {
        pos.push(v.x, v.y, v.z);
        nor.push(n.x, n.y, n.z);
        if (roofUv) uvs.push(v.dot(ua), v.dot(va));
        else {
          const ax = Math.abs(n.x);
          const ay = Math.abs(n.y);
          const az = Math.abs(n.z);
          if (ax >= ay && ax >= az) uvs.push(v.z, v.y);
          else if (ay >= az) uvs.push(v.x, v.z);
          else uvs.push(v.x, v.y);
        }
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return g;
}

function newell(p) {
  const n = new THREE.Vector3();
  for (let i = 0; i < p.length; i++) {
    const a = p[i];
    const b = p[(i + 1) % p.length];
    n.x += (a.y - b.y) * (a.z + b.z);
    n.y += (a.z - b.z) * (a.x + b.x);
    n.z += (a.x - b.x) * (a.y + b.y);
  }
  return n;
}

/** Käännetään monikulmio osoittamaan annettuun suuntaan. */
function toward(poly, hint) {
  return newell(poly).dot(hint) < 0 ? poly.slice().reverse() : poly;
}

/** Räystäs-/otsalauta reunalle a->b (reunan vasemmalla puolella on lape). */
function addEaveBoard(B, a, b, t) {
  const d = new THREE.Vector3().subVectors(b, a);
  const len = d.length();
  d.normalize();
  const out = new THREE.Vector3(-d.z, 0, d.x).normalize();
  const y = new THREE.Vector3().crossVectors(out, d).normalize();
  const g = new THREE.BoxGeometry(len + 0.06, t + 0.13, 0.05);
  g.translate(0, (t + 0.03 - 0.1) / 2, 0.025);
  setUvByNormal(g);
  const m = new THREE.Matrix4().makeBasis(d, y, out).setPosition(a.clone().add(b).multiplyScalar(0.5));
  g.applyMatrix4(m);
  B.put('roofEdge', g);
}

/** Harja-/aumapelti: kaksi lappeen mukaista levyä + harjalista. */
function addRidgeCap(B, a, b, faceA, faceB, dt, w) {
  const up = new THREE.Vector3(0, dt, 0);
  const A0 = a.clone().add(up);
  const A1 = b.clone().add(up);
  const e = new THREE.Vector3().subVectors(b, a).normalize();
  const faces = [faceA, faceB].map((f) => {
    const n = polyNormal(f);
    const c = f.reduce((acc, v) => acc.add(v), new THREE.Vector3()).multiplyScalar(1 / f.length);
    const sv = c.sub(a);
    sv.addScaledVector(e, -sv.dot(e)).normalize();
    return { n, sv };
  });
  const m = faces[0].n.clone().add(faces[1].n).normalize();
  const P0 = A0.clone().addScaledVector(m, 0.075);
  const P1 = A1.clone().addScaledVector(m, 0.075);
  const lift = 0.028;
  const polys = [];
  const S = faces.map(({ n, sv }) => [
    A0.clone().addScaledVector(sv, w).addScaledVector(n, lift),
    A1.clone().addScaledVector(sv, w).addScaledVector(n, lift),
  ]);
  faces.forEach(({ n, sv }, i) => {
    polys.push(toward([P0, P1, S[i][1], S[i][0]], m.clone().add(n)));
    // reunalista, jotta lappeen ja pellin väliin ei jää rakoa
    polys.push(
      toward(
        [S[i][0], S[i][1], S[i][1].clone().addScaledVector(n, -lift), S[i][0].clone().addScaledVector(n, -lift)],
        sv,
      ),
    );
  });
  polys.push(toward([P0, S[0][0], S[1][0]], e.clone().negate()));
  polys.push(toward([P1, S[0][1], S[1][1]], e));
  B.put('ridge', polysToGeo(polys, false));
}

function buildRoof(B, s) {
  const polys = roofPolys(s).map(orient);
  const dt = ROOF_T / Math.cos((s.pitch * Math.PI) / 180);
  const up = new THREE.Vector3(0, dt, 0);
  B.M.makeTranslation(0, BASE, 0);

  B.put('roof', polysToGeo(polys.map((p) => p.map((v) => v.clone().add(up))), true));
  B.put('roofEdge', polysToGeo(polys.map((p) => p.map((v) => v.clone()).reverse()), false));

  const key = (v) => `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`;
  const edges = new Map();
  for (const p of polys)
    for (let i = 0; i < p.length; i++) {
      const a = p[i];
      const b = p[(i + 1) % p.length];
      const k = [key(a), key(b)].sort().join('|');
      if (!edges.has(k)) edges.set(k, []);
      edges.get(k).push({ a, b, face: p });
    }
  const fascia = [];
  for (const list of edges.values()) {
    if (list.length === 1) {
      const { a, b } = list[0];
      fascia.push([a.clone(), b.clone(), b.clone().add(up), a.clone().add(up)]);
      addEaveBoard(B, a, b, ROOF_T);
    } else if (list.length === 2) {
      const hip = s.roofType === 'hip' && Math.abs(list[0].a.y - list[0].b.y) > 1e-3;
      addRidgeCap(B, list[0].a, list[0].b, list[0].face, list[1].face, dt, hip ? 0.16 : 0.2);
    }
  }
  if (fascia.length) B.put('roofEdge', polysToGeo(fascia, false));
}

function buildChimney(B, s) {
  const { length: L, width: W, roofType } = s;
  let x = L * 0.2;
  let z = 0;
  if (roofType === 'shed') z = -W * 0.18;
  if (roofType === 'hip') x = 0;
  const hw = 0.28;
  const dt = ROOF_T / Math.cos((s.pitch * Math.PI) / 180);
  let top = -Infinity;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) top = Math.max(top, roofHeightAt(s, x + sx * hw, z + sz * hw));
  top += dt + 0.85;
  const low = roofHeightAt(s, x, z) - 0.9;
  B.M.makeTranslation(0, BASE, 0);
  B.box('brick', x - hw, x + hw, low, top, z - hw, z + hw, 0.95);
  B.box('plinth', x - hw - 0.05, x + hw + 0.05, top, top + 0.07, z - hw - 0.05, z + hw + 0.05);
}

/* ---------- Pohja, terassi, piha ---------- */

function platform(B, x0, x1, z0, z1, top, rnd) {
  const n = Math.max(1, Math.floor((z1 - z0) / 0.142));
  const pitch = (z1 - z0) / n;
  const pieces = Math.max(1, Math.ceil((x1 - x0) / 4.8));
  const pl = (x1 - x0) / pieces;
  for (let i = 0; i < n; i++)
    for (let k = 0; k < pieces; k++) {
      const stagger = (i % 2) * pl * 0.0;
      B.box(
        'deck',
        x0 + k * pl + stagger + 0.004,
        x0 + (k + 1) * pl + stagger - 0.004,
        top - 0.032,
        top,
        z0 + i * pitch + 0.006,
        z0 + (i + 1) * pitch - 0.006,
        0.88 + rnd() * 0.2,
      );
    }
  // Rungot ja vuorilaudat
  const jn = Math.max(2, Math.round((x1 - x0) / 0.6) + 1);
  for (let j = 0; j < jn; j++) {
    const x = x0 + 0.04 + (j * (x1 - x0 - 0.08)) / (jn - 1);
    B.box('deckDark', x - 0.025, x + 0.025, top - 0.16, top - 0.032, z0, z1 - 0.03);
  }
  B.box('deckDark', x0, x1, 0.04, top - 0.032, z1 - 0.03, z1);
  B.box('deckDark', x0, x0 + 0.03, 0.04, top - 0.032, z0, z1);
  B.box('deckDark', x1 - 0.03, x1, 0.04, top - 0.032, z0, z1);
}

function rail(B, ax, f, a0, a1, top) {
  if (a1 - a0 < 0.2) return;
  const bx = (s0, s1, y0, y1, t0, t1, key) =>
    ax === 'x' ? B.box(key, s0, s1, y0, y1, f + t0, f + t1) : B.box(key, f + t0, f + t1, y0, y1, s0, s1);
  bx(a0, a1, top + 0.68, top + 0.73, -0.04, 0.04, 'trimH');
  bx(a0, a1, top + 0.08, top + 0.11, -0.02, 0.02, 'trimH');
  const n = Math.max(1, Math.floor((a1 - a0) / 0.13));
  for (let k = 0; k < n; k++) {
    const sPos = a0 + ((k + 0.5) * (a1 - a0)) / n;
    bx(sPos - 0.0175, sPos + 0.0175, top, top + 0.68, -0.0175, 0.0175, 'trim');
  }
  const posts = Math.max(1, Math.round((a1 - a0) / 2.2));
  for (let k = 0; k <= posts; k++) {
    const p = a0 + (k * (a1 - a0)) / posts;
    const q = Math.min(a1 - 0.04, Math.max(a0 + 0.04, p));
    bx(q - 0.04, q + 0.04, top, top + 0.76, -0.04, 0.04, 'trim');
  }
}

function buildGround(B, s, rnd) {
  const { length: L, width: W } = s;
  B.M.identity();

  // Sokkeli
  B.box('plinth', -L / 2 - 0.03, L / 2 + 0.03, 0, BASE, -W / 2 - 0.03, W / 2 + 0.03);

  const top = BASE - 0.05;
  let frontZ = W / 2 + 0.03;
  if (s.deck) {
    const z1 = W / 2 + C.deckDepth;
    platform(B, -L / 2, L / 2, W / 2 + 0.03, z1, top, rnd);
    rail(B, 'x', z1 - 0.05, -L / 2 + 0.04, -0.9, top);
    rail(B, 'x', z1 - 0.05, 0.9, L / 2 - 0.04, top);
    rail(B, 'z', -L / 2 + 0.05, W / 2 + 0.1, z1 - 0.1, top);
    rail(B, 'z', L / 2 - 0.05, W / 2 + 0.1, z1 - 0.1, top);
    frontZ = z1;
  } else if (s.door) {
    const z1 = W / 2 + 1.1;
    platform(B, -1.1, 1.1, W / 2 + 0.03, z1, top, rnd);
    frontZ = z1;
  }
  if (s.deck || s.door) {
    // Askelma
    B.box('deck', -0.8, 0.8, 0.02, top - 0.17, frontZ, frontZ + 0.38);
    frontZ += 0.38;
  }

  // Sorapiha
  const m = 1.4;
  const x0 = -L / 2 - m;
  const x1 = L / 2 + m;
  const zBack = -W / 2 - m;
  const zFront = frontZ + 1.0;
  const rr = 1.0;
  const sh = new THREE.Shape();
  // shape (x,y) -> maailma (x, 0, -y)
  const ya = -zFront;
  const yb = -zBack;
  sh.moveTo(x0 + rr, ya);
  sh.lineTo(x1 - rr, ya);
  sh.quadraticCurveTo(x1, ya, x1, ya + rr);
  sh.lineTo(x1, yb - rr);
  sh.quadraticCurveTo(x1, yb, x1 - rr, yb);
  sh.lineTo(x0 + rr, yb);
  sh.quadraticCurveTo(x0, yb, x0, yb - rr);
  sh.lineTo(x0, ya + rr);
  sh.quadraticCurveTo(x0, ya, x0 + rr, ya);
  const pad = new THREE.ShapeGeometry(sh, 8);
  const padUv = pad.attributes.uv;
  const padPos = pad.attributes.position;
  for (let i = 0; i < padPos.count; i++) padUv.setXY(i, padPos.getX(i), padPos.getY(i));
  pad.rotateX(-Math.PI / 2);
  pad.translate(0, 0.02, 0);
  B.put('gravel', pad);

  // Askelkivet
  if (s.door || s.deck) {
    for (let k = 0; k < 5; k++) {
      const g = new THREE.CylinderGeometry(0.34 + rnd() * 0.06, 0.36 + rnd() * 0.06, 0.06, 10);
      g.translate(Math.sin(k * 1.7) * 0.14, 0.05, zFront + 0.2 + k * 0.85);
      B.put('stone', g, 0.9 + rnd() * 0.15);
    }
  }
}

/* ---------- Julkinen API ---------- */

export function buildHouse(s, { anisotropy = 8 } = {}) {
  const sp = SPECIES[s.species] || SPECIES.pine;
  const rnd = rng(1234);
  const plan = planOpenings(s);
  const B = new Collector();

  buildGround(B, s, rnd);
  buildWalls(B, s, plan, rnd);
  buildRoof(B, s);
  buildChimney(B, s);

  const mats = makeMaterials(sp, anisotropy);
  const group = new THREE.Group();
  group.name = 'house';
  for (const [key, list] of B.map) {
    const merged = mergeGeometries(list, false);
    list.forEach((g) => g.dispose());
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, mats[key]);
    const [cast, receive] = SHADOW[key] || [true, true];
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    if (key === 'glass') mesh.renderOrder = 2;
    group.add(mesh);
  }

  const dispose = () => {
    group.traverse((o) => o.geometry && o.geometry.dispose());
    Object.values(mats).forEach((m) => m.dispose());
  };
  return { group, dispose, info: plan };
}
