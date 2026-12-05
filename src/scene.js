// Renderöijä, valot, taivas, maa, puut ja kamera.

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { getTexture } from './textures.js';

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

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

/** Auringon asento ja värit kellonajalle 6–21. */
export function sunAt(hour) {
  const f = Math.min(1, Math.max(0, (hour - 6) / 15));
  const el = THREE.MathUtils.degToRad(4 + 50 * Math.pow(Math.sin(Math.PI * f), 0.9));
  const az = THREE.MathUtils.degToRad(100 - 200 * f); // itä (+x) -> etelä (+z) -> länsi (-x)
  const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
  const k = Math.sin(el);
  const warm = 1 - smooth(0.06, 0.5, k);
  const mix = (a, b) => new THREE.Color(a).lerp(new THREE.Color(b), warm);
  return {
    dir,
    k,
    warm,
    sunColor: mix('#fff4e4', '#ff9650'),
    top: mix('#4a8bd8', '#5a74ad'),
    horizon: mix('#cfe5f3', '#f2b186'),
    intensity: 0.95 + 2.3 * smooth(0.0, 0.7, k),
    hemi: 0.34 + 0.16 * k,
    env: 0.42 + 0.3 * smooth(0, 0.6, k),
  };
}

const SKY_VERT = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const SKY_FRAG = /* glsl */ `
  uniform vec3 topColor;
  uniform vec3 horizonColor;
  uniform vec3 sunDir;
  uniform vec3 sunColor;
  varying vec3 vDir;
  void main() {
    vec3 d = normalize(vDir);
    float h = d.y;
    vec3 col = mix(horizonColor, topColor, pow(clamp(h, 0.0, 1.0), 0.5));
    col = mix(col, horizonColor, smoothstep(0.0, -0.04, h));
    float s = max(dot(d, sunDir), 0.0);
    col += sunColor * (pow(s, 900.0) * 6.0 + pow(s, 16.0) * 0.28 + pow(s, 3.0) * 0.08);
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog('#cfe5f3', 50, 150);

  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 700);
  camera.position.set(16.5, 9.5, 20);

  const controls = new OrbitControls(camera, canvas);
  controls.target.set(0, 1.8, 0);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = 5;
  controls.maxDistance = 55;
  controls.maxPolarAngle = Math.PI / 2 - 0.04;
  controls.screenSpacePanning = false;
  controls.update();
  controls.addEventListener('change', () => {
    const t = controls.target;
    t.x = THREE.MathUtils.clamp(t.x, -30, 30);
    t.z = THREE.MathUtils.clamp(t.z, -30, 30);
    t.y = THREE.MathUtils.clamp(t.y, 0.3, 8);
    if (camera.position.y < 0.4) camera.position.y = 0.4;
    needsRender = true;
  });

  /* Taivas */
  const skyUniforms = {
    topColor: { value: new THREE.Color() },
    horizonColor: { value: new THREE.Color() },
    sunDir: { value: new THREE.Vector3(0, 1, 0) },
    sunColor: { value: new THREE.Color() },
  };
  const skyMat = new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), skyMat);
  sky.renderOrder = -1;
  sky.frustumCulled = false;
  scene.add(sky);

  const envScene = new THREE.Scene();
  envScene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), skyMat));
  const pmrem = new THREE.PMREMGenerator(renderer);
  let envTarget = null;
  let envDirty = true;

  /* Valot */
  const sun = new THREE.DirectionalLight('#ffffff', 2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = -26;
  sc.right = 26;
  sc.top = 26;
  sc.bottom = -26;
  sc.near = 1;
  sc.far = 170;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.035;
  sun.shadow.radius = 3;
  scene.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight('#bcd7f0', '#6f7a4e', 0.3);
  scene.add(hemi);

  /* Maa */
  const grass = getTexture('grass', anisotropy);
  grass.repeat.set(340 / 28, 340 / 28);
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(170, 72).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ map: grass, color: '#ffffff', roughness: 1 }),
  );
  ground.receiveShadow = true;
  scene.add(ground);

  scene.add(buildForest());

  const houseSlot = new THREE.Group();
  scene.add(houseSlot);

  /* Aika */
  function setHour(hour) {
    const s = sunAt(hour);
    sun.color.copy(s.sunColor);
    sun.intensity = s.intensity;
    sun.position.copy(s.dir).multiplyScalar(80);
    sun.target.position.set(0, 0, 0);
    hemi.intensity = s.hemi;
    skyUniforms.topColor.value.copy(s.top);
    skyUniforms.horizonColor.value.copy(s.horizon);
    skyUniforms.sunDir.value.copy(s.dir);
    skyUniforms.sunColor.value.copy(s.sunColor);
    scene.fog.color.copy(s.horizon);
    scene.environmentIntensity = s.env;
    envDirty = true;
    needsRender = true;
  }

  function setHouse(group) {
    houseSlot.clear();
    houseSlot.add(group);
    needsRender = true;
  }

  let viewShift = 0;
  let size = { w: 1, h: 1 };
  function resize(w, h, shiftPx = 0) {
    size = { w, h };
    viewShift = shiftPx;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Pystysuunnassa kapea näkymä: levennä kuvakulmaa, jotta talo mahtuu
    camera.fov = Math.min(68, THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(19)) * Math.max(1, 1.25 / camera.aspect))));
    if (shiftPx) camera.setViewOffset(w, h, -shiftPx, 0, w, h);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    needsRender = true;
  }

  let needsRender = true;
  function draw() {
    if (envDirty) {
      const rt = pmrem.fromScene(envScene, 0, 0.1, 50);
      if (envTarget) envTarget.dispose();
      envTarget = rt;
      scene.environment = rt.texture;
      envDirty = false;
    }
    renderer.render(scene, camera);
  }

  function loop() {
    requestAnimationFrame(loop);
    const moved = controls.update();
    if (moved || needsRender) {
      needsRender = false;
      draw();
    }
  }

  function screenshot() {
    draw(); // sama tapahtumasilmukka -> piirtopuskuri on vielä voimassa
    return canvas.toDataURL('image/png');
  }

  return {
    anisotropy,
    camera,
    controls,
    setHour,
    setHouse,
    resize,
    screenshot,
    requestRender: () => (needsRender = true),
    start: loop,
    get viewShift() {
      return viewShift;
    },
    get size() {
      return size;
    },
  };
}

/* ---------- Puut, kivet ---------- */

function buildForest() {
  const rand = rng(77);
  const group = new THREE.Group();
  const EXCL = 17; // talolle jätettävä vapaa säde
  const placed = [];
  // Kameran oletussuunta: välttele tiheää metsää sen edessä
  const camAng = Math.atan2(16.5, 20);

  function spot(minR, maxR, spacing) {
    for (let tries = 0; tries < 60; tries++) {
      const a = rand() * Math.PI * 2;
      const r = minR + Math.pow(rand(), 0.8) * (maxR - minR);
      const x = Math.sin(a) * r;
      const z = Math.cos(a) * r;
      let da = Math.abs(a - camAng);
      da = Math.min(da, Math.PI * 2 - da);
      if (da < 0.7 && r < 40 && rand() < 0.92) continue;
      if (placed.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < (spacing + p.r) ** 2)) continue;
      placed.push({ x, z, r: spacing });
      return { x, z };
    }
    return null;
  }

  // Männyt/kuuset
  const pines = [];
  for (let i = 0; i < 70; i++) {
    const p = spot(EXCL + 1, 95, 2.4);
    if (p) pines.push({ ...p, s: 0.6 + rand() * 0.65, rot: rand() * 6.28, hue: rand() });
  }
  const layers = [
    [1.9, 2.8, 1.2],
    [1.55, 2.5, 2.6],
    [1.15, 2.2, 4.0],
    [0.7, 1.8, 5.3],
  ];
  const coneMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9, flatShading: true });
  const cones = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 7, 1), coneMat, pines.length * layers.length);
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#5a4332', roughness: 1 });
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.12, 0.2, 1, 6), trunkMat, pines.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const c = new THREE.Color();
  let ci = 0;
  pines.forEach((t, i) => {
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), t.rot);
    m.compose(new THREE.Vector3(t.x, 1.1 * t.s, t.z), q, new THREE.Vector3(t.s, 2.2 * t.s, t.s));
    trunks.setMatrixAt(i, m);
    c.setHSL(0.34 + t.hue * 0.05, 0.38 + t.hue * 0.12, 0.17 + t.hue * 0.07);
    for (const [r, h, y0] of layers) {
      m.compose(new THREE.Vector3(t.x, (y0 + h / 2) * t.s, t.z), q, new THREE.Vector3(r * t.s, h * t.s, r * t.s));
      cones.setMatrixAt(ci, m);
      cones.setColorAt(ci, c);
      ci++;
    }
  });
  for (const mesh of [cones, trunks]) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    group.add(mesh);
  }

  // Koivut
  const birches = [];
  for (let i = 0; i < 14; i++) {
    const p = spot(EXCL + 1, 70, 2.2);
    if (p) birches.push({ ...p, s: 0.8 + rand() * 0.5, hue: rand() });
  }
  const bark = getTexture('birch');
  bark.repeat.set(2, 5);
  const bTrunks = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.08, 0.13, 1, 7),
    new THREE.MeshStandardMaterial({ map: bark, roughness: 0.9 }),
    birches.length,
  );
  const bLeaves = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1, 1),
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9, flatShading: true }),
    birches.length * 3,
  );
  let li = 0;
  birches.forEach((t, i) => {
    q.identity();
    m.compose(new THREE.Vector3(t.x, 2.6 * t.s, t.z), q, new THREE.Vector3(t.s, 5.2 * t.s, t.s));
    bTrunks.setMatrixAt(i, m);
    c.setHSL(0.22 + t.hue * 0.07, 0.5, 0.36 + t.hue * 0.1);
    const blobs = [
      [0, 4.7, 0, 1.5],
      [0.7, 3.9, 0.3, 1.1],
      [-0.6, 4.1, -0.4, 1.2],
    ];
    for (const [dx, dy, dz, r] of blobs) {
      m.compose(
        new THREE.Vector3(t.x + dx * t.s, dy * t.s, t.z + dz * t.s),
        q,
        new THREE.Vector3(r * t.s * 1.1, r * t.s * 0.95, r * t.s * 1.1),
      );
      bLeaves.setMatrixAt(li, m);
      bLeaves.setColorAt(li, c);
      li++;
    }
  });
  for (const mesh of [bTrunks, bLeaves]) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    group.add(mesh);
  }

  // Kivet
  const rockGeo = new THREE.IcosahedronGeometry(1, 1);
  const rp = rockGeo.attributes.position;
  for (let i = 0; i < rp.count; i++) {
    const h = Math.sin(rp.getX(i) * 12.9 + rp.getY(i) * 78.2 + rp.getZ(i) * 37.7) * 43758.5;
    const j = 0.82 + (h - Math.floor(h)) * 0.36;
    rp.setXYZ(i, rp.getX(i) * j, rp.getY(i) * j, rp.getZ(i) * j);
  }
  rockGeo.computeVertexNormals();
  const rocks = [];
  for (let i = 0; i < 22; i++) {
    const p = spot(EXCL, 55, 1.2);
    if (p) rocks.push({ ...p, s: 0.35 + Math.pow(rand(), 2) * 1.2, rot: rand() * 6.28, g: rand() });
  }
  const rockMesh = new THREE.InstancedMesh(
    rockGeo,
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95, flatShading: true }),
    rocks.length,
  );
  rocks.forEach((r, i) => {
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r.rot);
    m.compose(new THREE.Vector3(r.x, r.s * 0.25, r.z), q, new THREE.Vector3(r.s * 1.2, r.s * 0.7, r.s));
    rockMesh.setMatrixAt(i, m);
    c.setHSL(0.1, 0.05, 0.42 + r.g * 0.2);
    rockMesh.setColorAt(i, c);
  });
  rockMesh.castShadow = true;
  rockMesh.receiveShadow = true;
  rockMesh.frustumCulled = false;
  group.add(rockMesh);

  return group;
}
