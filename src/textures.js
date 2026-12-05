// Proseduraaliset tekstuurit (CanvasTexture). Kaikki UV:t ovat metrejä; repeat = 1 / laatan koko.

import * as THREE from 'three';

const cache = new Map();

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas(size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return c;
}

function finish(c, tileMeters, { srgb = true, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1 / tileMeters, 1 / tileMeters);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

/** Piirtää kuvion siten, että se jatkuu saumattomasti reunojen yli. */
function wrapped(ctx, size, draw) {
  for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) draw(dx, dy);
}

function grainCanvas(size, seed) {
  const rand = mulberry(seed);
  const c = canvas(size);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#e9e5de';
  ctx.fillRect(0, 0, size, size);

  // Pehmeät sävyvaihtelut
  for (let i = 0; i < 26; i++) {
    const y = rand() * size;
    const h = 8 + rand() * 40;
    const a = 0.03 + rand() * 0.05;
    ctx.fillStyle = rand() > 0.5 ? `rgba(120,80,40,${a})` : `rgba(255,255,255,${a})`;
    wrapped(ctx, size, (dx, dy) => ctx.fillRect(0, y + dy - h / 2, size, h));
  }

  // Syyt (vaakasuuntaisia, jaksollisia käyriä)
  for (let i = 0; i < 190; i++) {
    const y0 = rand() * size;
    const amp = 0.6 + rand() * 4;
    const k = 1 + Math.floor(rand() * 3);
    const ph = rand() * Math.PI * 2;
    const w = 0.4 + rand() * 1.5;
    const a = 0.05 + rand() * 0.16;
    ctx.strokeStyle = `rgba(${70 + rand() * 40},${40 + rand() * 25},20,${a})`;
    ctx.lineWidth = w;
    wrapped(ctx, size, (dx, dy) => {
      ctx.beginPath();
      for (let x = 0; x <= size; x += 8) {
        const y = y0 + dy + Math.sin((x / size) * Math.PI * 2 * k + ph) * amp;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    });
  }

  // Oksat
  for (let i = 0; i < 3; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rx = 6 + rand() * 10;
    const ry = 3 + rand() * 4;
    wrapped(ctx, size, (dx, dy) => {
      for (let r = 3; r >= 1; r--) {
        ctx.strokeStyle = `rgba(70,40,20,${0.12 + 0.06 * (4 - r)})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(x + dx, y + dy, (rx * r) / 1.4, (ry * r) / 1.4, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(60,35,18,0.5)';
      ctx.beginPath();
      ctx.ellipse(x + dx, y + dy, rx * 0.35, ry * 0.35, 0, 0, Math.PI * 2);
      ctx.fill();
    });
  }
  return c;
}

function rotated(src) {
  const size = src.width;
  const c = canvas(size);
  const ctx = c.getContext('2d');
  ctx.translate(size / 2, size / 2);
  ctx.rotate(Math.PI / 2);
  ctx.drawImage(src, -size / 2, -size / 2);
  return c;
}

export function getTexture(name, aniso = 8) {
  if (cache.has(name)) return cache.get(name);
  let tex;
  switch (name) {
    case 'grainH': // syyt kulkevat u-suunnassa
      tex = finish(grainCanvas(512, 11), 1.0, { aniso });
      break;
    case 'grainV': // syyt kulkevat v-suunnassa
      tex = finish(rotated(grainCanvas(512, 29)), 1.0, { aniso });
      break;
    case 'seam': {
      // Konesaumattu peltikatto: saumat u-suunnassa 0,5 m välein
      const size = 256;
      const c = canvas(size);
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#e4e4e4';
      ctx.fillRect(0, 0, size, size);
      for (let i = 0; i < 2; i++) {
        const x = i * (size / 2);
        const g = ctx.createLinearGradient(x - 5, 0, x + 5, 0);
        g.addColorStop(0, 'rgba(0,0,0,0)');
        g.addColorStop(0.35, 'rgba(255,255,255,0.55)');
        g.addColorStop(0.5, 'rgba(0,0,0,0.38)');
        g.addColorStop(0.7, 'rgba(0,0,0,0.12)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        wrapped(ctx, size, (dx) => ctx.fillRect(x + dx - 5, 0, 10, size));
      }
      tex = finish(c, 1.0, { aniso });
      break;
    }
    case 'seamNormal': {
      // Konesauman korotus normaalikarttana: saumat u-suunnassa 0,5 m välein
      const size = 256;
      const c = canvas(size);
      const ctx = c.getContext('2d');
      const img = ctx.createImageData(size, size);
      const sigma = 4.5;
      for (let x = 0; x < size; x++) {
        let d = ((x + size / 4) % (size / 2)) - size / 4; // etäisyys lähimpään saumaan
        const hgt = Math.exp(-(d * d) / (sigma * sigma));
        const dh = (-2 * d) / (sigma * sigma) * hgt;
        const nx = Math.max(-1, Math.min(1, -dh * 3.3));
        const len = Math.hypot(nx, 1);
        const r = Math.round(((nx / len) * 0.5 + 0.5) * 255);
        const b = Math.round(((1 / len) * 0.5 + 0.5) * 255);
        for (let y = 0; y < size; y++) {
          const i = (y * size + x) * 4;
          img.data[i] = r;
          img.data[i + 1] = 128;
          img.data[i + 2] = b;
          img.data[i + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
      tex = finish(c, 1.0, { srgb: false, aniso });
      break;
    }
    case 'gravel':
    case 'stone': {
      const size = 512;
      const rand = mulberry(name === 'gravel' ? 5 : 8);
      const c = canvas(size);
      const ctx = c.getContext('2d');
      ctx.fillStyle = name === 'gravel' ? '#b9b3a6' : '#b4b0a8';
      ctx.fillRect(0, 0, size, size);
      const n = name === 'gravel' ? 5200 : 2600;
      for (let i = 0; i < n; i++) {
        const x = rand() * size;
        const y = rand() * size;
        const r = name === 'gravel' ? 0.8 + rand() * 2.2 : 1 + rand() * 3.4;
        const l = 55 + rand() * 40;
        ctx.fillStyle = `hsla(${30 + rand() * 20},${6 + rand() * 8}%,${l}%,${0.55 + rand() * 0.4})`;
        wrapped(ctx, size, (dx, dy) => {
          ctx.beginPath();
          ctx.arc(x + dx, y + dy, r, 0, Math.PI * 2);
          ctx.fill();
        });
      }
      tex = finish(c, name === 'gravel' ? 2.0 : 1.5, { aniso });
      break;
    }
    case 'grass': {
      const size = 1024;
      const rand = mulberry(3);
      const c = canvas(size);
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#7d9a55';
      ctx.fillRect(0, 0, size, size);
      // Laajat laikut
      for (let i = 0; i < 70; i++) {
        const x = rand() * size;
        const y = rand() * size;
        const r = 50 + rand() * 170;
        const hue = 78 + rand() * 30;
        const l = 34 + rand() * 18;
        wrapped(ctx, size, (dx, dy) => {
          const g = ctx.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
          g.addColorStop(0, `hsla(${hue},34%,${l}%,0.5)`);
          g.addColorStop(1, `hsla(${hue},34%,${l}%,0)`);
          ctx.fillStyle = g;
          ctx.fillRect(x + dx - r, y + dy - r, r * 2, r * 2);
        });
      }
      // Heinä
      for (let i = 0; i < 9000; i++) {
        const x = rand() * size;
        const y = rand() * size;
        const l = 28 + rand() * 30;
        ctx.strokeStyle = `hsla(${70 + rand() * 40},${30 + rand() * 20}%,${l}%,${0.25 + rand() * 0.4})`;
        ctx.lineWidth = 1;
        const len = 2 + rand() * 4;
        const a = -Math.PI / 2 + (rand() - 0.5) * 1.2;
        wrapped(ctx, size, (dx, dy) => {
          ctx.beginPath();
          ctx.moveTo(x + dx, y + dy);
          ctx.lineTo(x + dx + Math.cos(a) * len, y + dy + Math.sin(a) * len);
          ctx.stroke();
        });
      }
      tex = finish(c, 28, { aniso });
      break;
    }
    case 'birch': {
      const c = canvas(128);
      const ctx = c.getContext('2d');
      const rand = mulberry(17);
      ctx.fillStyle = '#ece9e1';
      ctx.fillRect(0, 0, 128, 128);
      for (let i = 0; i < 26; i++) {
        ctx.fillStyle = `rgba(30,28,26,${0.35 + rand() * 0.5})`;
        const x = rand() * 128;
        ctx.fillRect(x, rand() * 128, 6 + rand() * 22, 1.5 + rand() * 2.5);
      }
      tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      break;
    }
    default:
      throw new Error(`Tuntematon tekstuuri: ${name}`);
  }
  cache.set(name, tex);
  return tex;
}
