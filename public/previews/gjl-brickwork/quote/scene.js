import * as THREE from './vendor/three.module.js';
import { OrbitControls } from './vendor/OrbitControls.js';

const DEFAULTS = {
  service: 'extensions', houseWidth: 8, houseDepth: 7, width: 4.5, depth: 3.5,
  height: 2.8, storeys: 1, placement: 'rear', offset: 0, roof: 'flat',
  glazing: 'bifold', material: 'red', wallStyle: 'straight', piers: true,
  gate: false, detail: 'arch', openingWidth: 2.4, openingHeight: 2.1,
  condition: 'weathered', area: 15,
};
const PALETTE = { red: '#9b5140', buff: '#c1a375', stone: '#a5a291', render: '#e7e3d5', flint: '#6d7470' };
const clamp = (n, min, max) => {
  const value = Number(n);
  return Math.min(max, Math.max(min, Number.isFinite(value) ? value : min));
};

/** Interactive, self-contained architectural model. All geometry and textures are local. */
export function createScene(container, { onReady = () => {}, onError = () => {} } = {}) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  } catch (error) {
    const fallback = document.createElement('div');
    fallback.className = 'scene-fallback';
    fallback.style.cssText = 'padding:40px;display:grid;place-content:center;min-height:320px;text-align:center;color:#345449;background:#e7eee5;border-radius:20px';
    fallback.innerHTML = '<strong>Your project, in perspective</strong><p>The 3D view needs WebGL. You can still configure your project and explore the measured plan.</p>';
    container.replaceChildren(fallback);
    onError(error);
    return { update() {}, setView() {}, setLighting() {}, setExploded() {}, setActive() {}, setTouchOrbit() {}, zoom() {}, zoomIn() {}, zoomOut() {}, capture: () => null, resize() {}, dispose: () => fallback.remove() };
  }

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#e7eee5');
  const camera = new THREE.PerspectiveCamera(33, 1, 0.1, 180);
  camera.position.set(14, 11, 17);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.22;
  renderer.domElement.className = 'architectural-canvas';
  renderer.domElement.style.cssText = 'display:block;width:100%;height:100%;touch-action:pan-y;outline:none';
  renderer.domElement.setAttribute('role', 'img');
  renderer.domElement.setAttribute('aria-label', 'Interactive 3D project model. Mouse-drag to orbit. Use the zoom buttons or hold Control or Command while scrolling to zoom. On touch, scroll normally or enable Rotate model to orbit.');
  renderer.domElement.tabIndex = 0;
  container.appendChild(renderer.domElement);
  const controls = new OrbitControls(camera, renderer.domElement);
  // Preserve normal page scrolling when a visitor passes over the embedded model.
  const filterWheel = event => {
    if (!event.ctrlKey && !event.metaKey) event.stopImmediatePropagation();
  };
  renderer.domElement.addEventListener('wheel', filterWheel, { capture: true, passive: true });
  renderer.domElement.style.touchAction = 'pan-y';
  controls.touches.ONE = null;
  controls.touches.TWO = THREE.TOUCH.DOLLY_ROTATE;
  controls.enableDamping = true;
  controls.dampingFactor = 0.075;
  controls.enablePan = true;
  controls.screenSpacePanning = true;
  controls.minDistance = 3;
  controls.maxDistance = 65;
  controls.minPolarAngle = 0.015;
  controls.maxPolarAngle = Math.PI / 2 - 0.015;
  controls.rotateSpeed = 0.65;
  controls.zoomSpeed = 0.75;
  controls.target.set(0, 1, 0);

  const ambient = new THREE.HemisphereLight('#f8faf5', '#b0b4a6', 2.65);
  scene.add(ambient);
  const sun = new THREE.DirectionalLight('#fff8e8', 3.8);
  sun.position.set(-8, 15, 9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 65 });
  sun.shadow.normalBias = 0.025;
  sun.shadow.bias = -0.00025;
  sun.shadow.radius = 4;
  scene.add(sun);
  const fill = new THREE.DirectionalLight('#e5f0ff', 1.0);
  fill.position.set(9, 8, -8);
  scene.add(fill);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(180, 180), new THREE.MeshStandardMaterial({ color: '#e7eee5', roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.22;
  ground.receiveShadow = true;
  scene.add(ground);
  const grid = new THREE.GridHelper(80, 80, '#cbd6c8', '#d5dfd2');
  grid.position.y = -0.212;
  grid.material.transparent = true;
  grid.material.opacity = 0.2;
  scene.add(grid);

  const textures = createTextures();
  let config = { ...DEFAULTS };
  let model = null;
  let buildGroup = null;
  let roofs = [];
  let windows = [];
  let warmLights = [];
  let mode = 'day';
  let exploded = false;
  let disposed = false;
  let requestedActive = true;
  let fitSize = 12;
  let framedSize = 12;
  let modelHeight = 5;
  let ready = false;
  let intro = 1;
  let cameraTween = null;
  let previousTime = performance.now();
  let frame = null;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const motionReduced = () => reduceMotion.matches || document.documentElement.dataset.motion === 'reduced';
  const canRender = () => requestedActive && !document.hidden && !disposed;
  const cancelTween = () => { cameraTween = null; };
  controls.addEventListener('start', cancelTween);

  function createTextures() {
    // Stable noise keeps the masonry from flickering when dimensions change.
    let seed = 9182;
    const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const result = {};
    for (const key of ['red', 'buff', 'red_flemish', 'buff_flemish', 'stone', 'flint', 'roof', 'render']) {
      const base = key.split('_')[0];
      const canvas = document.createElement('canvas');
      canvas.width = 1024; canvas.height = 512;
      const ctx = canvas.getContext('2d');
      if (key === 'render') {
        ctx.fillStyle = '#e3dfd3'; ctx.fillRect(0, 0, 1024, 512);
        for (let i = 0; i < 15000; i++) {
          ctx.fillStyle = `rgba(83,79,66,${random() * 0.06})`;
          ctx.fillRect(random() * 1024, random() * 512, random() * 2 + 1, 1);
        }
      } else if (key === 'stone' || key === 'flint') {
        ctx.fillStyle = key === 'stone' ? '#c9c7b7' : '#c7c7ba'; ctx.fillRect(0, 0, 1024, 512);
        const rows = key === 'stone' ? 5 : 7;
        for (let row = -1; row < rows + 1; row++) {
          let x = -140 + (row % 2) * 90;
          while (x < 1060) {
            const width = key === 'stone' ? 110 + random() * 150 : 65 + random() * 100;
            const top = row * (512 / rows) + 5;
            const bottom = top + 512 / rows - 9;
            const shade = key === 'stone' ? 136 + random() * 48 : 71 + random() * 56;
            ctx.fillStyle = `rgb(${shade + 7},${shade + 5},${shade - (key === 'stone' ? 8 : -1)})`;
            ctx.beginPath();
            ctx.moveTo(x + 10, top + random() * 13);
            ctx.lineTo(x + width - 11, top + random() * 12);
            ctx.lineTo(x + width - 4, bottom - random() * 14);
            ctx.lineTo(x + 6, bottom - random() * 8);
            ctx.closePath(); ctx.fill();
            ctx.strokeStyle = 'rgba(255,255,240,.11)'; ctx.lineWidth = 3; ctx.stroke();
            x += width;
          }
        }
        for (let i = 0; i < 23000; i++) {
          ctx.fillStyle = random() > 0.5 ? 'rgba(30,35,27,.08)' : 'rgba(255,250,224,.1)';
          ctx.fillRect(random() * 1024, random() * 512, random() * 5 + 1, random() * 3 + 1);
        }
      } else {
        const roof = key === 'roof';
        ctx.fillStyle = roof ? '#303937' : base === 'buff' ? '#d2c0a2' : '#c9b8a1';
        ctx.fillRect(0, 0, 1024, 512);
        const brickW = roof ? 102 : 171, brickH = roof ? 85.33 : 57;
        for (let row = -1; row < 11; row++) {
          let cursor = -brickW + (row % 2) * brickW / 2;
          for (let col = -1; col < 18; col++) {
            const width = key.includes('flemish') && col % 2 === 0 ? brickW / 2 : brickW;
            const x = cursor;
            const y = row * brickH;
            const light = random() * 14 - 7;
            ctx.fillStyle = roof ? `hsl(154 6% ${29 + light / 2}%)` : base === 'buff' ? `hsl(${34 + random() * 5} 29% ${61 + light}%)` : `hsl(${12 + random() * 7} 36% ${43 + light}%)`;
            ctx.fillRect(x + 3, y + 3, width - 6, brickH - 6);
            ctx.fillStyle = 'rgba(255,248,215,.08)'; ctx.fillRect(x + 4, y + 4, width - 8, 2);
            cursor += width;
          }
        }
        for (let i = 0; i < 22000; i++) {
          ctx.fillStyle = random() > 0.5 ? 'rgba(15,26,16,.08)' : 'rgba(255,234,190,.10)';
          ctx.fillRect(random() * 1024, random() * 512, 1 + random() * 4, 1 + random() * 2);
        }
      }
      const texture = new THREE.CanvasTexture(canvas);
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      result[key] = texture;
    }
    return result;
  }

  function makeMaterials() {
    const masonry = key => {
      const texture = textures[config.service === 'brickwork' && config.bond === 'flemish' && ['red', 'buff'].includes(key) ? `${key}_flemish` : key];
      return new THREE.MeshStandardMaterial({ map: texture, bumpMap: texture, bumpScale: key === 'render' ? 0.018 : 0.035, roughness: 0.9 });
    };
    return {
      red: masonry('red'), buff: masonry('buff'), stone: masonry('stone'), flint: masonry('flint'), render: masonry('render'),
      existing: new THREE.MeshStandardMaterial({ color: '#e7e4d6', roughness: 0.86 }),
      roof: new THREE.MeshStandardMaterial({ map: textures.roof, bumpMap: textures.roof, bumpScale: 0.026, roughness: 0.8 }),
      flatRoof: new THREE.MeshStandardMaterial({ color: '#535e58', roughness: 0.87 }),
      frames: new THREE.MeshStandardMaterial({ color: '#303d36', metalness: 0.25, roughness: 0.56 }),
      trim: new THREE.MeshStandardMaterial({ color: '#eeeadd', roughness: 0.7 }),
      glass: new THREE.MeshPhysicalMaterial({ color: '#b6ceca', transparent: true, opacity: 0.54, roughness: 0.13, metalness: 0.12, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false }),
      paving: new THREE.MeshStandardMaterial({ color: '#c8c9b9', roughness: 0.95 }),
      slab: new THREE.MeshStandardMaterial({ color: '#dedccc', roughness: 0.95 }),
      grass: new THREE.MeshStandardMaterial({ color: '#abbca0', roughness: 1 }),
      green: new THREE.MeshStandardMaterial({ color: '#588567', roughness: 0.88 }),
      timber: new THREE.MeshStandardMaterial({ color: '#967d57', roughness: 0.86 }),
      joint: new THREE.MeshStandardMaterial({ color: config.mortar === 'dark' ? '#686d5f' : config.mortar === 'warm' ? '#d1bf8f' : '#e2e4ce', roughness: 0.92, emissive: '#476044', emissiveIntensity: 0.04 }),
      crack: new THREE.LineBasicMaterial({ color: '#423e33', transparent: true, opacity: 0.85 }),
    };
  }

  function box(parent, w, h, d, x, y, z, material, rotation = 0) {
    if (w <= 0 || h <= 0 || d <= 0) return null;
    const geo = new THREE.BoxGeometry(w, h, d);
    const pos = geo.attributes.position, normal = geo.attributes.normal, uv = geo.attributes.uv;
    const coarse = [textures.stone, textures.flint, textures.roof].includes(material.map);
    for (let i = 0; i < pos.count; i++) {
      const nx = Math.abs(normal.getX(i)), ny = Math.abs(normal.getY(i));
      const u = nx > 0.5 ? pos.getZ(i) + z : pos.getX(i) + x;
      const v = ny > 0.5 ? pos.getZ(i) + z : pos.getY(i) + y - 0.12;
      uv.setXY(i, u / (coarse ? 2.4 : 1.32), v / (coarse ? 1.2 : 0.6));
    }
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotation;
    mesh.castShadow = true; mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  function line(parent, points, color = '#6b9477', opacity = 0.9) {
    const geo = new THREE.BufferGeometry().setFromPoints(points.map(p => new THREE.Vector3(...p)));
    const mesh = new THREE.Line(geo, new THREE.LineBasicMaterial({ color, transparent: true, opacity }));
    parent.add(mesh); return mesh;
  }

  function outline(parent, x, z, w, d, y = 0.1) {
    line(parent, [[x - w / 2, y, z - d / 2], [x + w / 2, y, z - d / 2], [x + w / 2, y, z + d / 2], [x - w / 2, y, z + d / 2], [x - w / 2, y, z - d / 2]], '#427b58');
  }

  function dimension(parent, start, end, color = '#789483') {
    line(parent, [start, end], color, 0.7);
    const axisX = Math.abs(start[0] - end[0]) > Math.abs(start[2] - end[2]);
    for (const point of [start, end]) {
      const a = [...point], b = [...point];
      a[axisX ? 2 : 0] -= 0.13; b[axisX ? 2 : 0] += 0.13;
      line(parent, [a, b], color, 0.9);
    }
  }

  function windowUnit(parent, x, y, z, w, h, mats, panes = 2, rotateY = 0, existing = false) {
    const frame = new THREE.Group(); frame.position.set(x, y, z); frame.rotation.y = rotateY;
    parent.add(frame);
    const metal = existing ? mats.trim : mats.frames;
    box(frame, w, h, 0.055, 0, 0, 0, mats.glass);
    for (const side of [-1, 1]) {
      box(frame, 0.045, h + 0.09, 0.10, side * w / 2, 0, 0, metal);
      box(frame, w + 0.1, 0.045, 0.10, 0, side * h / 2, 0, metal);
    }
    for (let i = 1; i < panes; i++) box(frame, 0.04, h, 0.085, -w / 2 + w * i / panes, 0, 0.015, metal);
    if (existing) {
      box(frame, w + 0.22, 0.095, 0.23, 0, -h / 2 - 0.05, 0.015, mats.trim);
      box(frame, w, 0.034, 0.08, 0, 0.04, 0.015, metal);
    } else if (h > 1.7) {
      for (const direction of [-1, 1]) box(frame, 0.024, 0.18, 0.035, direction * 0.07, -0.06, 0.075, metal);
    }
    // A recessed warm surface behind glazing makes dusk readable without intense bloom.
    const warmMat = new THREE.MeshStandardMaterial({ color: '#a8b8a7', emissive: '#ffc778', emissiveIntensity: mode === 'dusk' ? 1.5 : 0.05, roughness: 0.9 });
    const backing = box(frame, w - 0.055, h - 0.055, 0.012, 0, 0, -0.012, warmMat);
    backing.castShadow = false;
    windows.push(warmMat);
    return frame;
  }

  function pitchedRoof(parent, x, y, z, w, d, height, mats, isExisting = false) {
    const roof = new THREE.Group(); roof.position.set(x, y, z); parent.add(roof);
    const half = w / 2 + 0.23;
    const rise = height;
    const slope = Math.sqrt(half * half + rise * rise);
    for (const sign of [-1, 1]) {
      const plane = box(roof, slope, 0.13, d + 0.5, sign * half / 2, rise / 2 + 0.045, 0, mats.roof);
      plane.rotation.z = -sign * Math.atan2(rise, half);
      box(roof, 0.11, 0.13, d + 0.55, sign * half, -0.005, 0, mats.frames);
    }
    box(roof, 0.16, 0.13, d + 0.53, 0, rise + 0.07, 0, mats.roof);
    const triangle = new THREE.Shape();
    triangle.moveTo(-w / 2, 0); triangle.lineTo(w / 2, 0); triangle.lineTo(0, rise - 0.05); triangle.closePath();
    for (const sign of [-1, 1]) {
      const geom = new THREE.ExtrudeGeometry(triangle, { depth: 0.11, bevelEnabled: false });
      const face = new THREE.Mesh(geom, isExisting ? mats.existing : mats[config.material] || mats.red);
      face.position.z = sign * d / 2 - 0.055;
      face.castShadow = face.receiveShadow = true;
      roof.add(face);
    }
    roof.userData.baseY = y;
    roof.userData.lift = isExisting ? 2.5 : 2.0;
    roofs.push(roof);
    return roof;
  }

  function flatRoof(parent, x, y, z, w, d, mats, lantern = false) {
    const roof = new THREE.Group(); roof.position.set(x, y, z); parent.add(roof);
    box(roof, w + 0.22, 0.15, d + 0.22, 0, 0.07, 0, mats.flatRoof);
    for (const side of [-1, 1]) {
      box(roof, 0.06, 0.13, d + 0.3, side * (w / 2 + 0.12), 0.14, 0, mats.frames);
      box(roof, w + 0.3, 0.13, 0.06, 0, 0.14, side * (d / 2 + 0.12), mats.frames);
    }
    if (lantern) {
      const lw = Math.min(w * 0.57, 2.7), ld = Math.min(d * 0.57, 2.1);
      box(roof, lw, 0.17, ld, 0, 0.22, 0, mats.frames);
      const glass = box(roof, lw - 0.1, 0.045, ld - 0.1, 0, 0.48, 0, mats.glass);
      glass.rotation.z = 0.08;
      for (const side of [-1, 1]) {
        box(roof, 0.06, 0.32, ld, side * lw / 2, 0.34, 0, mats.frames);
        box(roof, lw, 0.32, 0.04, 0, 0.34, side * ld / 2, mats.glass);
      }
      for (let i = -1; i <= 1; i++) box(roof, 0.045, 0.055, ld, i * lw / 3, 0.5, 0, mats.frames);
    }
    roof.userData.baseY = y; roof.userData.lift = 2;
    roofs.push(roof);
    return roof;
  }

  function furniture(parent, x, z, w, d, mats, roomHeight = 2.8) {
    const scale = Math.min(1, w / 4, d / 3, roomHeight / 2.6);
    const group = new THREE.Group(); group.position.set(x, 0, z); group.scale.setScalar(scale); parent.add(group);
    // Restrained furniture gives the floor plate a sense of scale in exploded view.
    box(group, 1.8, 0.24, 0.7, -0.65, 0.27, -0.35, mats.trim);
    box(group, 1.8, 0.52, 0.18, -0.65, 0.46, -0.65, mats.trim);
    for (const side of [-1, 1]) box(group, 0.17, 0.35, 0.73, -0.65 + side * 0.82, 0.37, -0.35, mats.trim);
    box(group, 1.05, 0.075, 0.55, -0.65, 0.35, 0.55, mats.timber);
    for (const side of [-1, 1]) box(group, 0.04, 0.25, 0.4, -0.65 + side * 0.4, 0.2, 0.55, mats.frames);
    const tabletop = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.54, 0.055, 36), mats.timber);
    tabletop.position.set(1.15, 0.7, -0.2); tabletop.castShadow = true; group.add(tabletop);
    box(group, 0.09, 0.64, 0.09, 1.15, 0.35, -0.2, mats.frames);
    for (const side of [-1, 1]) {
      box(group, 0.36, 0.055, 0.36, 1.15, 0.4, -0.2 + side * 0.76, mats.green);
      box(group, 0.37, 0.4, 0.07, 1.15, 0.55, -0.2 + side * 0.92, mats.green);
    }
  }

  function house(parent, mats, { opening = false } = {}) {
    const w = opening ? clamp(config.width, 1, 12) : clamp(config.houseWidth, 4, 16);
    const d = clamp(config.houseDepth, 4, 16);
    const h = opening ? clamp(config.height, 0.5, 4) : 4.65;
    const group = new THREE.Group(); parent.add(group);
    box(group, w + 0.08, 0.14, d + 0.08, 0, 0.07, -d / 2, mats.slab);
    box(group, 0.24, h, d, -w / 2 + 0.12, h / 2 + 0.13, -d / 2, mats.existing);
    box(group, 0.24, h, d, w / 2 - 0.12, h / 2 + 0.13, -d / 2, mats.existing);
    box(group, w, h, 0.24, 0, h / 2 + 0.13, -d + 0.12, mats.existing);
    if (opening) {
      const ow = Math.min(clamp(config.openingWidth, 1, 6), Math.max(0.25, w - 0.5));
      const oh = Math.min(clamp(config.openingHeight, 1.8, 3.2), Math.max(0.2, h - 0.25));
      box(group, (w - ow) / 2, h, 0.24, -(w + ow) / 4, h / 2 + 0.13, -0.12, mats.existing);
      box(group, (w - ow) / 2, h, 0.24, (w + ow) / 4, h / 2 + 0.13, -0.12, mats.existing);
      box(group, ow, h - oh, 0.24, 0, oh + (h - oh) / 2 + 0.13, -0.12, mats.existing);
      box(group, ow + 0.44, 0.2, 0.32, 0, oh + 0.24, -0.1, mats.frames);
      if (config.detail === 'garage') {
        const sill = Math.min(0.85, oh * 0.38);
        box(group, ow, sill, 0.3, 0, sill / 2 + 0.13, 0.015, mats[config.material] || mats.red);
        box(group, ow + 0.16, 0.07, 0.4, 0, sill + 0.13, 0.015, mats.slab);
        windowUnit(group, 0, sill + (oh - sill) / 2 + 0.14, 0.06, ow - 0.08, oh - sill - 0.03, mats, Math.max(2, Math.round(ow / 0.85)));
      } else windowUnit(group, 0, oh / 2 + 0.15, 0.04, ow - 0.08, oh - 0.03, mats, config.glazing === 'bifold' ? Math.max(3, Math.round(ow / 0.9)) : 2);
      for (const side of [-1, 1]) box(group, 0.17, oh + 0.2, 0.29, side * (ow / 2 + 0.1), (oh + 0.2) / 2 + 0.12, -0.03, mats[config.material] || mats.red);
      outline(group, 0, 0.025, ow + 0.54, 0.45, 0.17);
    } else {
      box(group, w, h, 0.24, 0, h / 2 + 0.13, -0.12, mats.existing);
    }
    // Muted sash-like windows remain visually subordinate to proposed works.
    for (const x of [-w * 0.3, w * 0.3]) {
      if (!opening) {
        windowUnit(group, x, 3.65, 0.065, Math.min(1.13, w * 0.23), 1.36, mats, 2, 0, true);
        windowUnit(group, x, 1.42, 0.065, Math.min(1.15, w * 0.23), 1.4, mats, 2, 0, true);
      }
    }
    for (const side of [-1, 1]) for (const z of [-d * 0.25, -d * 0.74]) {
      if (!opening) windowUnit(group, side * (w / 2 + 0.025), 3.6, z, Math.min(1.13, d * 0.22), 1.34, mats, 2, side * Math.PI / 2, true);
      windowUnit(group, side * (w / 2 + 0.025), opening ? h * 0.52 : 1.4, z, Math.min(1.13, d * 0.22), opening ? Math.min(1.34, h * 0.45) : 1.34, mats, 2, side * Math.PI / 2, true);
    }
    // The upper floor is inset, leaving a legible central stairwell under the lifted roof.
    if (!opening) {
      box(group, w - 0.5, 0.12, d - 0.5, 0, 2.45, -d / 2, mats.slab);
      box(group, 0.12, 2.08, d - 0.5, 0, 3.55, -d / 2, mats.trim);
      box(group, w - 0.5, 2.08, 0.12, 0, 3.55, -d * 0.55, mats.trim);
    } else furniture(group, 0, -d / 2, w - 0.5, d - 0.5, mats, h);
    const roof = pitchedRoof(group, 0, h + 0.13, -d / 2, w, d, w * 0.245, mats, true);
    box(roof, 0.65, 1.3, 0.7, -w * 0.28, w * 0.2, -d * 0.22, mats.existing);
    box(roof, 0.76, 0.09, 0.79, -w * 0.28, w * 0.2 + 0.68, -d * 0.22, mats.trim);
    for (const side of [-1, 1]) {
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.11, 0.3, 16), mats.red);
      pot.position.set(-w * 0.28 + side * 0.17, w * 0.2 + 0.86, -d * 0.22); pot.castShadow = true; roof.add(pot);
    }
    return { group, w, d, h };
  }

  function extension(parent, mats, existing) {
    const w = clamp(config.width, 2, 12), d = clamp(config.depth, 1.5, 8);
    const storeys = Math.round(clamp(config.storeys, 1, 2));
    const level = clamp(config.height, 0.5, 4), h = level * storeys;
    const side = config.placement === 'side';
    const overlapLimit = side ? (existing.d + d) / 2 - 1 : (existing.w + w) / 2 - 1;
    const offset = clamp(config.offset, -overlapLimit, overlapLimit);
    const x = side ? existing.w / 2 + w / 2 : offset;
    const z = side ? -existing.d / 2 + offset : d / 2;
    const proposal = new THREE.Group(); proposal.position.set(x, 0, z); parent.add(proposal);
    const material = mats[config.material] || mats.red;
    box(proposal, w + 0.12, 0.16, d + 0.12, 0, 0.13, 0, mats.slab);
    box(proposal, 0.24, h, d, -w / 2 + 0.12, h / 2 + 0.2, 0, material);
    box(proposal, 0.24, h, d, w / 2 - 0.12, h / 2 + 0.2, 0, material);
    if (side) box(proposal, w, h, 0.24, 0, h / 2 + 0.2, -d / 2 + 0.12, material);
    const glazingH = Math.min(Math.max(0.18, level - 0.25), 2.5);
    const glazingW = config.glazing === 'window' ? Math.min(w - 0.8, 2.7) : config.glazing === 'french' ? Math.min(w - 0.8, 2.15) : w - 0.66;
    const sill = config.glazing === 'window' ? Math.min(0.85, level * 0.32) : Math.min(0.15, level * 0.08);
    const gh = config.glazing === 'window' ? Math.min(1.55, level * 0.5) : glazingH;
    const pierW = (w - glazingW) / 2;
    for (const direction of [-1, 1]) box(proposal, pierW, h, 0.24, direction * (w + glazingW) / 4, h / 2 + 0.2, d / 2 - 0.12, material);
    box(proposal, glazingW, h - gh - sill, 0.24, 0, gh + sill + (h - gh - sill) / 2 + 0.2, d / 2 - 0.12, material);
    if (sill > 0.2) box(proposal, glazingW, sill, 0.24, 0, sill / 2 + 0.2, d / 2 - 0.12, material);
    windowUnit(proposal, 0, sill + gh / 2 + 0.19, d / 2 + 0.012, glazingW - 0.055, gh, mats, config.glazing === 'bifold' ? Math.max(3, Math.round(glazingW / 0.8)) : 2);
    if (storeys === 2) {
      box(proposal, w - 0.48, 0.1, d - 0.25, 0, level + 0.2, 0, mats.slab);
      for (const direction of [-1, 1]) windowUnit(proposal, direction * w * 0.24, level + 0.2 + level * 0.54, d / 2 + 0.015, Math.min(1.2, w * 0.3), Math.min(1.4, level * 0.5), mats, 2);
    }
    const sideWindowZ = -d * 0.12;
    windowUnit(proposal, w / 2 + 0.015, 0.2 + level * 0.52, sideWindowZ, Math.min(1.65, d * 0.5), Math.min(1.32, level * 0.48), mats, 2, Math.PI / 2);
    if (config.roof === 'pitched') pitchedRoof(proposal, 0, h + 0.2, 0, w, d, Math.min(1.8, w * 0.25), mats);
    else flatRoof(proposal, 0, h + 0.2, 0, w, d, mats, config.roof === 'lantern');
    furniture(proposal, 0, 0, w, d, mats, level);
    outline(proposal, 0, 0, w + 0.18, d + 0.18, 0.23);
    dimension(proposal, [-w / 2, 0.06, d / 2 + 1.0], [w / 2, 0.06, d / 2 + 1.0]);
    dimension(proposal, [w / 2 + 0.65, 0.06, -d / 2], [w / 2 + 0.65, 0.06, d / 2]);
    // Paved terrace, individual joints and two shallow steps.
    const terraceD = 1.5;
    box(parent, w + 1.4, 0.06, terraceD, x, 0.01, z + d / 2 + terraceD / 2, mats.paving);
    for (let i = 0; i <= Math.ceil((w + 1.4) / 0.7); i++) line(parent, [[x - (w + 1.4) / 2 + i * 0.7, 0.045, z + d / 2], [x - (w + 1.4) / 2 + i * 0.7, 0.045, z + d / 2 + terraceD]], '#a4aea0', 0.4);
    box(parent, glazingW + 0.18, 0.08, 0.38, x, 0.08, z + d / 2 + 0.17, mats.slab);
    return { x, z, w, d, h };
  }

  function tree(parent, x, z, scale, mats) {
    const group = new THREE.Group(); group.position.set(x, 0, z); group.scale.setScalar(scale); parent.add(group);
    box(group, 0.12, 1.35, 0.12, 0, 0.65, 0, mats.timber);
    const leaf = new THREE.MeshStandardMaterial({ color: '#819477', roughness: 1 });
    const paleLeaf = new THREE.MeshStandardMaterial({ color: '#9aab88', roughness: 1 });
    const positions = [[0, 1.6, 0, 0.6], [-0.3, 1.45, 0.2, 0.46], [0.31, 1.7, -0.12, 0.5], [0.03, 2.05, 0.04, 0.42]];
    positions.forEach(([a, b, c, r], i) => {
      const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 2), i % 2 ? paleLeaf : leaf);
      mesh.position.set(a, b, c); mesh.scale.y = 1.15; mesh.castShadow = true; mesh.receiveShadow = true; group.add(mesh);
    });
    const bed = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.025, 36), mats.grass);
    bed.position.y = 0.02; bed.receiveShadow = true; group.add(bed);
  }

  function planter(parent, x, z, mats) {
    box(parent, 0.6, 0.5, 0.6, x, 0.25, z, mats.frames);
    const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.35, 2), mats.green);
    mesh.position.set(x, 0.65, z); mesh.castShadow = true; parent.add(mesh);
  }

  function pier(parent, x, z, height, material, mats) {
    box(parent, 0.46, height, 0.46, x, height / 2 + 0.1, z, material);
    box(parent, 0.58, 0.1, 0.58, x, height + 0.16, z, mats.slab);
  }

  function boundary(parent, mats, { stone = false, repoint = false, repairs = false, brickwork = false } = {}) {
    const w = clamp(config.width, 1, 12), h = clamp(config.height, 0.5, 4);
    const t = stone ? 0.4 : 0.23;
    const material = stone ? mats[config.material === 'flint' ? 'flint' : 'stone'] : mats[config.material] || mats.red;
    const hasGate = !!config.gate && !repoint && !repairs && !brickwork;
    const gap = hasGate ? Math.min(1.25, w * 0.27) : brickwork ? Math.min(1.15, w * 0.25) : 0;
    const gapX = brickwork ? -w * 0.18 : 0;
    const wallY = h / 2 + 0.12;
    if (gap > 0) {
      const left = w / 2 + gapX - gap / 2, right = w / 2 - gapX - gap / 2;
      box(parent, left, h, t, -w / 2 + left / 2, wallY, 0, material);
      box(parent, right, h, t, w / 2 - right / 2, wallY, 0, material);
      if (brickwork) {
        const oh = Math.min(2.0, h - 0.25);
        box(parent, gap, h - oh, t, gapX, oh + (h - oh) / 2 + 0.12, 0, material);
        box(parent, gap + 0.22, 0.13, t + 0.08, gapX, oh + 0.2, 0, mats.buff);
        for (let i = 0; i < 7; i++) box(parent, gap / 7 - 0.022, oh - 0.05, 0.055, gapX - gap / 2 + (i + 0.5) * gap / 7, oh / 2 + 0.12, 0.04, mats.timber);
      } else {
        for (let i = 0; i < 9; i++) box(parent, 0.028, h * 0.78, 0.035, -gap / 2 + 0.08 + i * (gap - 0.16) / 8, h * 0.4 + 0.16, 0, mats.frames);
        for (const y of [0.29, h * 0.83]) box(parent, gap - 0.1, 0.035, 0.05, 0, y, 0, mats.frames);
        pier(parent, -gap / 2 - 0.14, 0, h + 0.22, material, mats);
        pier(parent, gap / 2 + 0.14, 0, h + 0.22, material, mats);
      }
    } else box(parent, w, h, t, 0, wallY, 0, material);
    // Coping and a second course of differently oriented engineering brick.
    if (gap === 0) box(parent, w + 0.1, 0.085, t + 0.1, 0, h + 0.17, 0, stone ? mats.slab : material);
    else for (const side of [-1, 1]) {
      const length = w / 2 + side * -gapX - gap / 2;
      box(parent, length + 0.07, 0.085, t + 0.1, side * (w / 2 - length / 2), h + 0.17, 0, stone ? mats.slab : material);
    }
    if (config.piers && !repoint && !repairs) {
      pier(parent, -w / 2 + 0.12, 0, h + 0.16, material, mats);
      pier(parent, w / 2 - 0.12, 0, h + 0.16, material, mats);
      if (w > 6 && !gap) pier(parent, 0, 0, h + 0.16, material, mats);
    }
    if (config.wallStyle === 'corner' && !repoint && !repairs) {
      const corner = clamp(config.depth, 0.2, 8);
      box(parent, t, h, corner, -w / 2 + t / 2, wallY, -corner / 2, material);
      box(parent, t + 0.1, 0.09, corner + 0.06, -w / 2 + t / 2, h + 0.17, -corner / 2, stone ? mats.slab : material);
      if (config.piers) pier(parent, -w / 2 + 0.12, -corner, h + 0.16, material, mats);
    }
    if (brickwork && h > 1.4) {
      // A recessed bond panel and projecting soldier course make this a masonry sample.
      const panelW = Math.min(1.55, w * 0.3), panelX = w * 0.23;
      box(parent, panelW + 0.14, 0.95, 0.04, panelX, h * 0.52 + 0.15, t / 2 + 0.025, mats.buff);
      box(parent, panelW - 0.05, 0.76, 0.055, panelX, h * 0.52 + 0.15, t / 2 + 0.05, mats.red);
      for (let i = 0; i < Math.ceil(w / 0.13); i++) box(parent, 0.1, 0.22, 0.07, -w / 2 + 0.075 + i * 0.13, h - 0.08, t / 2 + 0.025, mats.buff);
    }
    if (repoint) {
      const areaW = Math.min(w - 0.16, Math.sqrt(clamp(config.area, 1, 100)) * 0.95);
      const areaH = Math.min(h - 0.13, clamp(config.area, 1, 100) / areaW);
      const brickH = 0.6 * 57 / 512, brickW = 1.32 * 171 / 1024;
      const bottom = 0.12 + brickH;
      const rowCount = Math.floor(areaH / brickH), colCount = Math.floor(areaW / brickW);
      const jointCount = (rowCount + 1) + rowCount * colCount;
      const joints = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mats.joint, jointCount);
      joints.receiveShadow = true;
      const transform = new THREE.Object3D(); let instance = 0;
      const joint = (w, height, x, y) => {
        transform.position.set(x, y, t / 2 + 0.006); transform.scale.set(w, height, 0.011); transform.updateMatrix();
        joints.setMatrixAt(instance++, transform.matrix);
      };
      for (let row = 0; row <= rowCount; row++) {
        const y = bottom + row * brickH;
        joint(areaW, 0.009, 0, y);
        if (row < rowCount) for (let col = 0; col < colCount; col++) {
          const x = -Math.floor(areaW / 2 / brickW) * brickW + col * brickW + ((row + 1) % 2) * brickW / 2;
          joint(0.008, brickH, x, y + brickH / 2);
        }
      }
      joints.instanceMatrix.needsUpdate = true;
      parent.add(joints);
      outline(parent, 0, 0, w + 0.1, t + 0.15, 0.15);
    }
    if (repairs) {
      const z = t / 2 + 0.017;
      if (config.condition === 'cracked') {
        const pts = [[-0.1, h + 0.11, z], [-0.1, h * 0.86, z], [0.1, h * 0.86, z], [0.1, h * 0.73, z], [0.33, h * 0.73, z], [0.33, h * 0.59, z], [0.17, h * 0.5, z], [0.17, h * 0.37, z], [0.42, h * 0.37, z], [0.42, 0.16, z]];
        const crack = line(parent, pts, '#493b31'); crack.material.linewidth = 2;
        for (let i = 0; i < 4; i++) box(parent, 0.5, 0.027, 0.018, 0.17, h * 0.35 + i * 0.26, z + 0.014, mats.green);
      } else if (config.condition === 'loose') {
        for (let i = 0; i < 5; i++) {
          const brick = box(parent, 0.21, 0.065, 0.12, -0.5 + i * 0.24, h + 0.23 + (i % 2) * 0.028, 0.02 + (i % 2) * 0.065, mats.red);
          brick.rotation.y = (i - 2) * 0.07; brick.rotation.z = (i % 2 ? 1 : -1) * 0.05;
        }
      } else {
        const weather = new THREE.MeshStandardMaterial({ color: '#728266', transparent: true, opacity: 0.32, roughness: 1 });
        for (let i = 0; i < 13; i++) box(parent, 0.19 + (i % 3) * 0.05, 0.06, 0.012, -w * 0.31 + (i % 5) * 0.33, 0.21 + Math.floor(i / 5) * 0.09, z, weather);
        for (let i = 0; i < 6; i++) box(parent, 0.21, 0.058, 0.014, 0.18 + (i % 3) * 0.245, 0.52 + Math.floor(i / 3) * 0.071, z + 0.01, mats.buff);
      }
    }
    const run = config.wallStyle === 'corner' && !repoint && !repairs ? clamp(config.depth, 0.2, 8) : 0;
    box(parent, w + 1.8, 0.055, 1.05, 0, 0.018, 0.8, mats.paving);
    dimension(parent, [-w / 2, 0.062, 1.55], [w / 2, 0.062, 1.55]);
    return { w, h, run };
  }

  function decorative(parent, mats) {
    const w = clamp(config.width, 1, 12), h = clamp(config.height, 0.5, 4), d = clamp(config.depth, 0.2, 8);
    const material = mats[config.material] || mats.red;
    if (config.detail === 'steps') {
      const steps = Math.max(3, Math.ceil(h / 0.18));
      for (let i = 0; i < steps; i++) {
        const rise = h * (steps - i) / steps;
        box(parent, w, rise, d / steps, 0, rise / 2 + 0.1, -d / 2 + d / steps * (i + 0.5), material);
        box(parent, w, 0.035, d / steps, 0, rise + 0.09, -d / 2 + d / steps * (i + 0.5), mats.slab);
      }
      dimension(parent, [-w / 2, 0.05, d / 2 + 0.5], [w / 2, 0.05, d / 2 + 0.5]);
      return { w: w + 1.3, d: d + 2.3, h: h + 0.2 };
    }
    if (config.detail === 'pillars') {
      const cap = Math.min(0.88, w * 0.3, d);
      const body = cap * 0.67, baseH = Math.min(0.15, h * 0.15), capH = Math.min(0.12, h * 0.1);
      const ballRadius = Math.min(0.18, h * 0.1, cap * 0.22);
      const shaftH = h - baseH - capH - ballRadius * 2;
      const courses = Math.max(2, Math.round(shaftH / 0.095)), courseHeight = shaftH / courses;
      for (const side of [-1, 1]) {
        const x = side * (w - cap) / 2;
        box(parent, cap, baseH, d, x, 0.1 + baseH / 2, 0, mats.slab);
        for (let i = 0; i < courses; i++) {
          const brick = box(parent, body, Math.max(0.015, courseHeight - 0.006), body, x, 0.1 + baseH + (i + 0.5) * courseHeight, 0, material);
          brick.rotation.y = Math.sin(i / courses * Math.PI) * 0.75;
        }
        box(parent, cap, capH, cap, x, 0.1 + baseH + shaftH + capH / 2, 0, mats.slab);
        const ball = new THREE.Mesh(new THREE.SphereGeometry(ballRadius, 28, 18), mats.slab);
        ball.position.set(x, h + 0.1 - ballRadius, 0); ball.castShadow = true; parent.add(ball);
      }
      box(parent, w, 0.06, d, 0, 0.06, 0, mats.paving);
      outline(parent, 0, 0, w, d, 0.105);
      return { w: w + 1.7, d: d + 2, h: h + 0.2 };
    }
    if (config.detail === 'panel') {
      box(parent, w, h, d, 0, h / 2 + 0.1, 0, material);
      const pw = Math.min(w * 0.7, 3.0), ph = Math.min(h * 0.65, 1.8);
      box(parent, pw + 0.1, ph + 0.1, 0.035, 0, h / 2 + 0.1, d / 2 + 0.01, mats.buff);
      box(parent, pw, ph, 0.025, 0, h / 2 + 0.1, d / 2 + 0.03, mats.frames);
      const rows = Math.max(1, Math.floor(ph / 0.18)), cols = Math.max(1, Math.floor(pw / 0.23));
      for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
        const mesh = box(parent, Math.min(0.18, pw / cols * 0.7), Math.min(0.055, ph / rows * 0.25), 0.045, -pw / 2 + (col + 0.5) * pw / cols, h / 2 + 0.1 - ph / 2 + (row + 0.5) * ph / rows, d / 2 + 0.05, material);
        mesh.rotation.z = (col % 2 ? 1 : -1) * Math.PI / 4;
      }
      box(parent, w, 0.075, d, 0, h + 0.1, 0, mats.slab);
      return { w: w + 1.8, d: d + 2, h: h + 0.2 };
    }
    // A true radial voussoir arch: the opening remains empty all the way through.
    const pierW = Math.min(0.32, w * 0.14, h * 0.24), opening = w - pierW * 2, radius = opening / 2;
    const rise = Math.min(radius, h * 0.45), spring = h - rise - pierW;
    for (const side of [-1, 1]) {
      box(parent, pierW, spring, d, side * (opening + pierW) / 2, spring / 2 + 0.1, 0, material);
      box(parent, pierW, Math.min(0.07, spring * 0.2), d, side * (opening + pierW) / 2, spring + 0.1, 0, mats.buff);
    }
    const blocks = Math.max(13, Math.min(61, Math.round(radius * 18)));
    const outer = radius + pierW;
    for (let i = 0; i < blocks; i++) {
      const a = i / blocks * Math.PI + 0.004, b = (i + 1) / blocks * Math.PI - 0.004;
      const shape = new THREE.Shape();
      shape.moveTo(Math.cos(a) * radius, Math.sin(a) * rise);
      shape.lineTo(Math.cos(a) * outer, Math.sin(a) * (rise + pierW));
      shape.absellipse(0, 0, outer, rise + pierW, a, b, false, 0);
      shape.lineTo(Math.cos(b) * radius, Math.sin(b) * rise);
      shape.absellipse(0, 0, radius, rise, b, a, true, 0); shape.closePath();
      const geo = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false, curveSegments: 3 });
      const mesh = new THREE.Mesh(geo, i === Math.floor(blocks / 2) ? mats.buff : material);
      mesh.position.set(0, spring + 0.1, -d / 2); mesh.castShadow = mesh.receiveShadow = true; parent.add(mesh);
    }
    box(parent, w, 0.08, d, 0, 0.04, 0, mats.paving);
    outline(parent, 0, 0, w, d, 0.1);
    return { w: w + 1.8, d: d + 2, h: h + 0.2 };
  }

  function disposeObject(object) {
    const geometries = new Set(), materials = new Set();
    object.traverse(child => {
      if (child.geometry) geometries.add(child.geometry);
      if (child.material) (Array.isArray(child.material) ? child.material : [child.material]).forEach(mat => materials.add(mat));
      if (child.isInstancedMesh) child.dispose();
    });
    geometries.forEach(geo => geo.dispose()); materials.forEach(mat => mat.dispose());
    object.removeFromParent();
  }

  function rebuild(serviceChanged) {
    if (model) disposeObject(model);
    model = new THREE.Group(); scene.add(model);
    buildGroup = new THREE.Group(); model.add(buildGroup);
    roofs = []; windows = []; warmLights = [];
    const mats = makeMaterials();
    let width, depth, centerX = 0, centerZ = 0, height;
    if (config.service === 'extensions') {
      const existing = house(buildGroup, mats);
      const proposed = extension(buildGroup, mats, existing);
      const minX = Math.min(-existing.w / 2, proposed.x - proposed.w / 2);
      const maxX = Math.max(existing.w / 2, proposed.x + proposed.w / 2);
      const minZ = Math.min(-existing.d, proposed.z - proposed.d / 2);
      const maxZ = Math.max(0, proposed.z + proposed.d / 2 + 1.6);
      width = maxX - minX + 3.4; depth = maxZ - minZ + 2.4;
      centerX = (minX + maxX) / 2; centerZ = (minZ + maxZ) / 2; height = Math.max(7, proposed.h + 1.6);
      tree(model, minX - 0.9, minZ + 1.8, 1.2, mats);
      tree(model, maxX + 0.92, minZ + 2.4, 0.95, mats);
      planter(model, proposed.x - proposed.w / 2 - 0.5, proposed.z + proposed.d / 2 + 0.65, mats);
      planter(model, proposed.x + proposed.w / 2 + 0.5, proposed.z + proposed.d / 2 + 0.65, mats);
    } else if (config.service === 'alterations') {
      const existing = house(buildGroup, mats, { opening: true });
      width = existing.w + 3.8; depth = existing.d + 4.0; centerZ = -existing.d / 2 + 0.7; height = 7;
      box(model, Math.min(existing.w + 1.2, 10), 0.055, 2.7, 0, 0.015, 1.35, mats.paving);
      planter(model, -existing.w / 2 + 0.4, 1.2, mats); planter(model, existing.w / 2 - 0.4, 1.2, mats);
      tree(model, -existing.w / 2 - 0.95, -3, 1.2, mats);
      dimension(model, [-config.openingWidth / 2, 0.062, 1], [config.openingWidth / 2, 0.062, 1]);
    } else if (config.service === 'decorative') {
      const bounds = decorative(buildGroup, mats);
      width = bounds.w + 1; depth = bounds.d; height = bounds.h;
      tree(model, width / 2 - 0.5, -1.3, 0.7, mats);
      tree(model, -width / 2 + 0.4, -1.4, 0.8, mats);
    } else {
      const bounds = boundary(buildGroup, mats, {
        stone: config.service === 'stonework', brickwork: config.service === 'brickwork',
        repoint: config.service === 'repointing', repairs: config.service === 'repairs',
      });
      width = bounds.w + 2.9; depth = 4.4 + bounds.run; centerZ = -bounds.run / 2; height = bounds.h + 0.7;
      if (config.service !== 'repointing' && config.service !== 'repairs') {
        tree(model, -bounds.w / 2 - 0.7, -1.2, 0.8, mats);
        tree(model, bounds.w / 2 + 0.7, -0.7, 0.7, mats);
      }
    }
    // Plinth edge and a inset lawn are intentionally simple, like an architect's study model.
    box(model, width, 0.18, depth, centerX, -0.12, centerZ, mats.slab);
    box(model, width - 0.18, 0.04, depth - 0.18, centerX, -0.015, centerZ, mats.grass);
    model.position.set(-centerX, 0, -centerZ);
    fitSize = Math.max(width, depth, height * 1.5);
    modelHeight = height;
    if (serviceChanged || !ready) {
      intro = motionReduced() ? 1 : 0;
      setView('perspective', !ready);
    } else if (fitSize > framedSize * 1.15 || fitSize < framedSize * 0.68) {
      // Keep a chosen orbit angle while accommodating a substantial dimension change.
      const target = new THREE.Vector3(0, Math.min(height * 0.31, 2), 0);
      const to = camera.position.clone().sub(controls.target).multiplyScalar(fitSize / framedSize).add(target);
      cameraTween = { from: camera.position.clone(), to, targetFrom: controls.target.clone(), targetTo: target, progress: 0 };
      framedSize = fitSize;
    }
    for (const roof of roofs) roof.position.y = roof.userData.baseY + (exploded ? roof.userData.lift : 0);
    setLighting(mode);
    // Dispose unused materials as well as those mounted in the scene.
    const used = new Set(); model.traverse(o => { if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => used.add(m)); });
    Object.values(mats).forEach(m => { if (!used.has(m)) m.dispose(); });
  }

  function update(next = {}) {
    if (disposed) return;
    const serviceChanged = config.service !== next.service && next.service !== undefined;
    config = { ...config, ...next };
    if (!PALETTE[config.material]) config.material = 'red';
    rebuild(serviceChanged);
    if (motionReduced()) snapMotion();
    if (!ready) {
      ready = true;
      renderer.render(scene, camera);
      onReady();
    }
  }

  function setView(view, immediate = false) {
    if (disposed) return;
    const target = new THREE.Vector3(0, Math.min(modelHeight * 0.31, 2) + (exploded ? 0.55 : 0), 0);
    const aspect = Math.max(0.5, camera.aspect);
    const framing = Math.max(1, 1.05 / aspect);
    const distance = fitSize * 1.84 * framing * (exploded ? 1.18 : 1);
    let offset;
    if (view === 'top') {
      offset = new THREE.Vector3(0.001, distance * 1.3, 0.001);
      target.y = 0;
    } else if (view === 'front') offset = new THREE.Vector3(0.001, distance * 0.14, distance * 1.13);
    else offset = new THREE.Vector3(distance * 0.62, distance * 0.56, distance * 0.82);
    const position = target.clone().add(offset);
    framedSize = fitSize;
    if (immediate || motionReduced()) {
      camera.position.copy(position); controls.target.copy(target); controls.update(); cameraTween = null;
    } else cameraTween = { from: camera.position.clone(), to: position, targetFrom: controls.target.clone(), targetTo: target, progress: 0 };
    controls.maxDistance = Math.max(40, fitSize * 5);
  }

  function setLighting(nextMode) {
    if (disposed) return;
    mode = nextMode === 'dusk' ? 'dusk' : 'day';
    const dusk = mode === 'dusk';
    scene.background.set(dusk ? '#b3c0ba' : '#e7eee5');
    ground.material.color.set(dusk ? '#b3c0ba' : '#e7eee5');
    ambient.color.set(dusk ? '#b8cbd0' : '#f8faf5');
    ambient.groundColor.set(dusk ? '#73816f' : '#b0b4a6');
    ambient.intensity = dusk ? 1.55 : 2.65;
    sun.color.set(dusk ? '#ffc18d' : '#fff8e8');
    sun.intensity = dusk ? 2.5 : 3.8;
    sun.position.set(dusk ? -13 : -8, dusk ? 6 : 15, dusk ? 5 : 9);
    fill.intensity = dusk ? 0.65 : 1;
    renderer.toneMappingExposure = dusk ? 1.07 : 1.22;
    windows.forEach(mat => { mat.emissiveIntensity = dusk ? 1.5 : 0.05; mat.color.set(dusk ? '#e7ba7d' : '#a8b8a7'); });
    warmLights.forEach(light => { light.visible = dusk; });
  }

  function setExploded(value) {
    const next = !!value;
    if (next === exploded || disposed) return;
    const ratio = next ? 1.18 : 1 / 1.18;
    exploded = next;
    const target = controls.target.clone(); target.y += next ? 0.55 : -0.55;
    const to = camera.position.clone().sub(controls.target).multiplyScalar(ratio).add(target);
    if (motionReduced()) {
      camera.position.copy(to); controls.target.copy(target); controls.update(); cameraTween = null;
    } else cameraTween = { from: camera.position.clone(), to, targetFrom: controls.target.clone(), targetTo: target, progress: 0 };
    if (motionReduced()) snapMotion();
  }

  function zoom(factor = 1) {
    if (disposed) return;
    const scale = Number(factor);
    if (!Number.isFinite(scale) || scale <= 0) return;
    const zoomTarget = cameraTween?.targetTo || controls.target;
    const offset = (cameraTween?.to || camera.position).clone().sub(zoomTarget);
    const distance = clamp(offset.length() * scale, controls.minDistance, controls.maxDistance);
    const to = zoomTarget.clone().add(offset.setLength(distance));
    if (motionReduced()) {
      camera.position.copy(to); controls.target.copy(zoomTarget); controls.update(); cameraTween = null;
    } else cameraTween = { from: camera.position.clone(), to, targetFrom: controls.target.clone(), targetTo: zoomTarget.clone(), progress: 0 };
  }

  function setTouchOrbit(enabled) {
    if (disposed) return;
    controls.touches.ONE = enabled ? THREE.TOUCH.ROTATE : null;
    renderer.domElement.style.touchAction = enabled ? 'none' : 'pan-y';
    renderer.domElement.dataset.touchOrbit = String(!!enabled);
  }

  function snapMotion() {
    // Switching the site's motion setting also completes in-flight model transitions.
    const nextCamera = cameraTween;
    controls.enableDamping = false;
    controls.update();
    if (nextCamera) {
      camera.position.copy(nextCamera.to);
      controls.target.copy(nextCamera.targetTo);
      cameraTween = null;
      controls.update();
    }
    intro = 1;
    if (buildGroup) { buildGroup.position.y = 0; buildGroup.scale.setScalar(1); }
    for (const roof of roofs) roof.position.y = roof.userData.baseY + (exploded ? roof.userData.lift : 0);
  }

  function syncMotion() {
    if (disposed) return;
    controls.enableDamping = !motionReduced();
    if (motionReduced()) snapMotion();
  }

  function syncActivity() {
    if (disposed) return;
    controls.enabled = canRender();
    if (!canRender()) {
      if (frame !== null) cancelAnimationFrame(frame);
      frame = null;
      return;
    }
    if (frame === null) {
      previousTime = performance.now();
      frame = requestAnimationFrame(render);
    }
  }

  function setActive(active) {
    requestedActive = !!active;
    syncActivity();
  }

  function resize() {
    if (disposed) return;
    const width = Math.max(1, container.clientWidth), height = Math.max(1, container.clientHeight || 500);
    const oldAspect = camera.aspect;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    if (ready && Math.abs(oldAspect - camera.aspect) > 0.35) setView('perspective');
  }

  const observer = new ResizeObserver(resize);
  observer.observe(container);
  resize();

  function render(time) {
    frame = null;
    if (!canRender()) return;
    const delta = Math.min((time - previousTime) / 1000, 0.05); previousTime = time;
    if (motionReduced() && (cameraTween || intro < 1)) snapMotion();
    if (cameraTween) {
      cameraTween.progress = Math.min(1, cameraTween.progress + delta / 0.85);
      const t = cameraTween.progress, eased = 1 - Math.pow(1 - t, 3);
      camera.position.lerpVectors(cameraTween.from, cameraTween.to, eased);
      controls.target.lerpVectors(cameraTween.targetFrom, cameraTween.targetTo, eased);
      if (t === 1) cameraTween = null;
    }
    if (buildGroup && intro < 1) {
      intro = Math.min(1, intro + delta / 0.9);
      const eased = 1 - Math.pow(1 - intro, 3);
      buildGroup.position.y = -0.34 * (1 - eased);
      buildGroup.scale.setScalar(0.97 + 0.03 * eased);
    }
    for (const roof of roofs) {
      const desired = roof.userData.baseY + (exploded ? roof.userData.lift : 0);
      roof.position.y = motionReduced() ? desired : THREE.MathUtils.damp(roof.position.y, desired, 6, delta);
    }
    controls.update();
    renderer.render(scene, camera);
    frame = requestAnimationFrame(render);
  }
  const motionObserver = new MutationObserver(syncMotion);
  motionObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-motion'] });
  reduceMotion.addEventListener('change', syncMotion);
  document.addEventListener('visibilitychange', syncActivity);
  syncMotion();
  syncActivity();

  function capture() {
    if (disposed) return null;
    const previousDamping = controls.enableDamping;
    try {
      snapMotion();
      renderer.render(scene, camera);
      return renderer.domElement.toDataURL('image/png');
    } catch { return null; }
    finally { controls.enableDamping = previousDamping; }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
    observer.disconnect(); motionObserver.disconnect();
    reduceMotion.removeEventListener('change', syncMotion);
    document.removeEventListener('visibilitychange', syncActivity);
    renderer.domElement.removeEventListener('wheel', filterWheel, true);
    controls.removeEventListener('start', cancelTween); controls.dispose();
    if (model) disposeObject(model);
    disposeObject(ground); disposeObject(grid);
    Object.values(textures).forEach(texture => texture.dispose());
    sun.shadow.dispose(); renderer.dispose(); renderer.domElement.remove();
  }

  return { update, setView, setLighting, setExploded, setActive, setTouchOrbit, zoom, zoomIn: () => zoom(0.82), zoomOut: () => zoom(1.22), capture, resize, dispose };
}
