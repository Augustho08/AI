import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.164.0/build/three.module.js';
import { EffectComposer } from 'https://cdn.jsdelivr.net/npm/three@0.164.0/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'https://cdn.jsdelivr.net/npm/three@0.164.0/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'https://cdn.jsdelivr.net/npm/three@0.164.0/examples/jsm/postprocessing/UnrealBloomPass.js';
import { BokehPass } from 'https://cdn.jsdelivr.net/npm/three@0.164.0/examples/jsm/postprocessing/BokehPass.js';
import { ShaderPass } from 'https://cdn.jsdelivr.net/npm/three@0.164.0/examples/jsm/postprocessing/ShaderPass.js';
import { FXAAShader } from 'https://cdn.jsdelivr.net/npm/three@0.164.0/examples/jsm/shaders/FXAAShader.js';

const canvas = document.getElementById('webgl');
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  alpha: false,
  powerPreference: 'high-performance',
  context: canvas.getContext('webgl2'),
});

// Debug: indicate script loaded
console.log('[Singularity] app.js loaded');
window.addEventListener('error', (e) => {
  console.error('[Singularity] Runtime error:', e.message || e);
});

function detectDeviceQuality() {
  const ua = navigator.userAgent || '';
  const isTouch = navigator.maxTouchPoints > 1 || /Mobi|Android|iPhone|iPad|iPod/.test(ua);
  const cores = navigator.hardwareConcurrency || 4;
  const memory = navigator.deviceMemory || 4;
  const gl = renderer.getContext();
  const debug = gl.getExtension('WEBGL_debug_renderer_info');
  const rendererName = debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) || '' : '';
  const weakGpu = /Adreno|Mali|PowerVR|Intel.*HD|Apple.*GPU/.test(rendererName);
  let mode = 'high';
  if (!isTouch) {
    mode = cores >= 10 && memory >= 12 ? 'ultra' : 'high';
  } else if (memory <= 2 || cores <= 2) {
    mode = 'low';
  } else if (cores >= 8 && memory >= 6 && !weakGpu) {
    mode = 'high';
  } else if (cores >= 4) {
    mode = 'medium';
  } else {
    mode = 'low';
  }
  if (memory <= 3 && mode !== 'low') {
    mode = 'medium';
  }
  return { mode, isTouch, cores, memory, rendererName };
}

const deviceInfo = detectDeviceQuality();
const qualityLabels = { ultra: 'Ultra', high: 'Alto', medium: 'Médio', low: 'Baixo' };
const qualityProfiles = {
  ultra: { pixelRatioMax: 2, explosionParticles: 18000, webPoints: 9600, galaxyStars: 1100, backgroundSegments: 32, bloomStrength: 1.8, bloomRadius: 0.35, bloomThreshold: 0.06, bokehEnabled: true, planetDetail: 5, cloudDetail: 1 },
  high: { pixelRatioMax: 1.7, explosionParticles: 12000, webPoints: 6800, galaxyStars: 850, backgroundSegments: 28, bloomStrength: 1.4, bloomRadius: 0.32, bloomThreshold: 0.07, bokehEnabled: true, planetDetail: 4, cloudDetail: 1 },
  medium: { pixelRatioMax: 1.3, explosionParticles: 7200, webPoints: 4200, galaxyStars: 520, backgroundSegments: 24, bloomStrength: 1.0, bloomRadius: 0.26, bloomThreshold: 0.08, bokehEnabled: false, planetDetail: 3, cloudDetail: 2 },
  low: { pixelRatioMax: 1.0, explosionParticles: 4200, webPoints: 2600, galaxyStars: 300, backgroundSegments: 18, bloomStrength: 0.7, bloomRadius: 0.18, bloomThreshold: 0.09, bokehEnabled: false, planetDetail: 2, cloudDetail: 2 },
};
let qualityMode = deviceInfo.mode;
let qualitySettings = qualityProfiles[qualityMode];

renderer.setPixelRatio(Math.min(window.devicePixelRatio, qualitySettings.pixelRatioMax));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x050a16, 0.00009);

const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 15000);
camera.position.set(0, 12, 44);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), qualitySettings.bloomStrength, 0.55, qualitySettings.bloomRadius);
bloomPass.threshold = qualitySettings.bloomThreshold;
bloomPass.strength = qualitySettings.bloomStrength;
bloomPass.radius = qualitySettings.bloomRadius;
composer.addPass(bloomPass);
const bokehPass = new BokehPass(scene, camera, {
  focus: 28,
  aperture: 0.00012,
  maxblur: 0.015,
  width: window.innerWidth,
  height: window.innerHeight,
});
bokehPass.enabled = qualitySettings.bokehEnabled;
composer.addPass(bokehPass);
const fxaaPass = new ShaderPass(FXAAShader);
fxaaPass.uniforms['resolution'].value.set(1 / window.innerWidth, 1 / window.innerHeight);
composer.addPass(fxaaPass);

const startButton = document.getElementById('startButton');
const stageLabel = document.getElementById('stageLabel');
const infoPanel = document.getElementById('infoPanel');
const infoText = document.getElementById('infoText');
const qualityLabel = document.getElementById('qualityLabel');

const clock = new THREE.Clock();
const pointer = { x: 0.5, y: 0.5 };
const gestureState = {
  pointers: new Map(),
  lastDistance: 0,
  lastMidpoint: null,
  lastSingle: null,
  rotation: new THREE.Vector2(0, 0),
  pan: new THREE.Vector2(0, 0),
  isTouch: deviceInfo.isTouch,
};
let zoomTarget = 0.0;
let zoomVelocity = 0.0;
let lastFrameTime = 0;
let selectedGalaxyIndex = 1;
const performanceState = {
  frameTimes: [],
  lastAdjustment: 0,
  currentMode: qualityMode,
};

const phases = [
  { name: 'bigbang', duration: 10, label: '#01  Big Bang' },
  { name: 'expansion', duration: 12, label: '#02  Expansão Cósmica' },
  { name: 'galaxies', duration: 16, label: '#03  Formação das Galáxias' },
  { name: 'flight', duration: 11, label: '#04  Viagem Cósmica' },
  { name: 'selectGalaxy', duration: 10, label: '#05  Escolha de uma Galáxia' },
  { name: 'solarSystem', duration: 14, label: '#06  Sistema Solar Procedural' },
  { name: 'planetZoom', duration: 14, label: '#07  Zoom Planetário' },
  { name: 'surface', duration: 9999, label: '#08  Superfície' },
];
const phaseStart = phases.reduce((acc, phase, index) => {
  acc.push(index === 0 ? 0 : acc[index - 1] + phases[index - 1].duration);
  return acc;
}, []);

const state = {
  started: false,
  phaseIndex: 0,
  phaseTime: 0,
  totalTime: 0,
  infoVisible: true,
  seed: 6243517,
};

const loadData = {
  explosion: null,
  web: null,
  galaxies: null,
  solarSystem: null,
  planetSurface: null,
};

const controls = {
  cameraTarget: new THREE.Vector3(),
  lookAtTarget: new THREE.Vector3(0, 0, 0),
  currentCameraPos: camera.position.clone(),
  currentLookAt: new THREE.Vector3(0, 0, 0),
};

function seededRandom(seed) {
  return function () {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

function hashStr(value) {
  let h = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    h ^= value.charCodeAt(i);
    h += (h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24);
  }
  return Math.abs(h);
}

function lerp(a, b, t) {
  return a * (1 - t) + b * t;
}

function easeOutExpo(t) {
  return t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
}

function easeInOutQuad(t) {
  return t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function updateQualityLabel() {
  if (!qualityLabel) return;
  qualityLabel.textContent = `Modo: ${qualityLabels[qualityMode]} ${deviceInfo.isTouch ? '• Mobile' : '• Desktop'}`;
}

function adjustQualityBasedOnPerformance(delta) {
  const fps = 1 / delta;
  performanceState.frameTimes.push(fps);
  if (performanceState.frameTimes.length > 40) {
    performanceState.frameTimes.shift();
  }
  const currentTime = clock.getElapsedTime();
  if (currentTime - performanceState.lastAdjustment < 8) return;
  const averageFps = performanceState.frameTimes.reduce((sum, value) => sum + value, 0) / performanceState.frameTimes.length;
  if (qualityMode === 'ultra' && averageFps < 45) {
    setQualityMode('high');
  } else if (qualityMode === 'high' && averageFps < 40) {
    setQualityMode('medium');
  } else if (qualityMode === 'medium' && averageFps < 34) {
    setQualityMode('low');
  }
}

function setQualityMode(mode) {
  if (mode === qualityMode) return;
  qualityMode = mode;
  qualitySettings = qualityProfiles[qualityMode];
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, qualitySettings.pixelRatioMax));
  renderer.setSize(window.innerWidth, window.innerHeight);
  bloomPass.threshold = qualitySettings.bloomThreshold;
  bloomPass.strength = qualitySettings.bloomStrength;
  bloomPass.radius = qualitySettings.bloomRadius;
  bokehPass.enabled = qualitySettings.bokehEnabled;
  fxaaPass.uniforms['resolution'].value.set(1 / window.innerWidth, 1 / window.innerHeight);
  updateParticleLOD();
  updateQualityLabel();
  performanceState.lastAdjustment = clock.getElapsedTime();
}

function updateParticleLOD() {
  if (loadData.explosion && loadData.explosion.geometry) {
    loadData.explosion.geometry.setDrawRange(0, qualitySettings.explosionParticles);
  }
  if (loadData.web && loadData.web.geometry) {
    loadData.web.geometry.setDrawRange(0, qualitySettings.webPoints);
  }
  if (loadData.galaxies) {
    loadData.galaxies.children.forEach((galaxy) => {
      galaxy.children.forEach((child) => {
        if (child.isInstancedMesh) {
          child.count = qualitySettings.galaxyStars;
          child.instanceMatrix.needsUpdate = true;
        }
      });
    });
  }
}

function createBackground() {
  const bgMaterial = new THREE.ShaderMaterial({
    uniforms: {
      time: { value: 0 },
      colorA: { value: new THREE.Color(0x060d1e) },
      colorB: { value: new THREE.Color(0x07123a) },
      colorC: { value: new THREE.Color(0x14305f) },
    },
    vertexShader: `varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position, 1.0);
      }`,
    fragmentShader: `uniform float time;
      uniform vec3 colorA;
      uniform vec3 colorB;
      uniform vec3 colorC;
      varying vec2 vUv;
      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        float a = hash(i);
        float b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0));
        float d = hash(i + vec2(1.0, 1.0));
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(a, b, u.x) + (c - a) * u.y * (1.0 - u.x) + (d - b) * u.x * u.y;
      }
      void main() {
        vec2 uv = (vUv - 0.5) * 2.0;
        float q = noise(uv * 1.8 + time * 0.03);
        float r = noise(uv * 3.4 - time * 0.05);
        float s = noise(uv * 6.5 + time * 0.11);
        float m = mix(q, r, 0.52);
        vec3 color = mix(colorA, colorB, m);
        color = mix(color, colorC, smoothstep(0.2, 0.9, s));
        float glow = smoothstep(0.9, 0.1, length(uv));
        color += vec3(0.2, 0.18, 0.35) * glow * (0.9 + q * 0.6);
        gl_FragColor = vec4(color, 1.0);
      }`,
    depthWrite: false,
    depthTest: false,
    side: THREE.DoubleSide,
  });
  const backgroundMesh = new THREE.Mesh(new THREE.SphereGeometry(380, qualitySettings.backgroundSegments, qualitySettings.backgroundSegments), bgMaterial);
  backgroundMesh.material.side = THREE.BackSide;
  backgroundMesh.frustumCulled = false;
  scene.add(backgroundMesh);
  loadData.background = backgroundMesh;
}

function createExplosion() {
  const particleCount = qualitySettings.explosionParticles;
  const geometry = new THREE.BufferGeometry();
  const positions = new Float32Array(particleCount * 3);
  const startRadius = new Float32Array(particleCount);
  const speed = new Float32Array(particleCount);
  const color = new Float32Array(particleCount * 3);
  const random = seededRandom(state.seed);
  for (let i = 0; i < particleCount; i += 1) {
    const angle = random() * Math.PI * 2;
    const radius = random() * 0.6;
    positions[i * 3] = Math.cos(angle) * radius;
    positions[i * 3 + 1] = (random() - 0.5) * 0.3;
    positions[i * 3 + 2] = Math.sin(angle) * radius;
    startRadius[i] = random();
    speed[i] = 0.8 + random() * 1.6;
    const hue = random() * 0.12 + 0.08;
    color[i * 3] = hue;
    color[i * 3 + 1] = 0.4 + random() * 0.55;
    color[i * 3 + 2] = 0.85 + random() * 0.15;
  }
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aStart', new THREE.BufferAttribute(startRadius, 1));
  geometry.setAttribute('aSpeed', new THREE.BufferAttribute(speed, 1));
  geometry.setAttribute('aColor', new THREE.BufferAttribute(color, 3));

  const material = new THREE.ShaderMaterial({
    uniforms: {
      time: { value: 0 },
      progress: { value: 0 },
      bloom: { value: 1 },
    },
    vertexShader: `attribute float aStart;
      attribute float aSpeed;
      attribute vec3 aColor;
      varying vec3 vColor;
      varying float vAlpha;
      uniform float time;
      uniform float progress;
      void main() {
        float radius = aStart * 0.6 + 0.25;
        float t = time * aSpeed * 0.18 + aStart * 4.0;
        float explosion = pow(progress, 1.6);
        vec3 offset = vec3(position.xyz) * (1.0 - explosion * 0.4);
        vec3 direction = normalize(position.xyz + vec3(sin(t), cos(t * 0.8), sin(t * 0.7)) * 0.15);
        vec3 finalPos = offset + direction * (explosion * 30.0 * radius);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(finalPos, 1.0);
        gl_PointSize = mix(1.8, 14.8, explosion) * (0.9 + aStart * 0.6) * (300.0 / -gl_Position.z);
        vColor = aColor;
        vAlpha = smoothstep(0.2, 0.75, explosion) * (1.0 - length(offset) * 0.6);
      }`,
    fragmentShader: `varying vec3 vColor;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        float alpha = smoothstep(0.5, 0.0, d) * vAlpha;
        vec3 col = vColor * 1.35;
        gl_FragColor = vec4(col, alpha);
      }`,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  scene.add(points);
  loadData.explosion = points;
}

function createCosmicWeb() {
  const pointCount = qualitySettings.webPoints;
  const geometry = new THREE.BufferGeometry();
  const positions = new Float32Array(pointCount * 3);
  const speeds = new Float32Array(pointCount);
  const base = new Float32Array(pointCount);
  const random = seededRandom(state.seed + 321);
  for (let i = 0; i < pointCount; i += 1) {
    const zone = (i / pointCount) * Math.PI * 4;
    const radius = 24 + random() * 180;
    const height = (random() - 0.5) * 28;
    const angle = zone + random() * 0.8;
    positions[i * 3] = Math.cos(angle) * radius;
    positions[i * 3 + 1] = height;
    positions[i * 3 + 2] = Math.sin(angle) * radius;
    speeds[i] = random() * 0.4 + 0.2;
    base[i] = random();
  }
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
  geometry.setAttribute('aBase', new THREE.BufferAttribute(base, 1));

  const material = new THREE.ShaderMaterial({
    uniforms: {
      time: { value: 0 },
      progress: { value: 0 },
    },
    vertexShader: `attribute float aSpeed;
      attribute float aBase;
      varying float vAlpha;
      uniform float time;
      uniform float progress;
      void main() {
        vec3 pos = position;
        float drift = sin(time * aSpeed + aBase * 12.0) * 2.6;
        pos.x += drift * (1.0 - progress);
        pos.z += cos(time * aSpeed * 0.7 + aBase * 9.0) * 2.3 * (1.0 - progress);
        vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
        gl_Position = projectionMatrix * mvPos;
        gl_PointSize = (1.1 + aBase * 2.5) * progress * (200.0 / -mvPos.z);
        vAlpha = smoothstep(0.08, 0.72, progress) * (0.45 + aBase * 0.45);
      }`,
    fragmentShader: `varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        float alpha = smoothstep(0.5, 0.15, d) * vAlpha;
        vec3 color = mix(vec3(0.38, 0.64, 1.0), vec3(0.95, 0.75, 0.45), alpha);
        gl_FragColor = vec4(color, alpha);
      }`,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  scene.add(points);
  loadData.web = points;
}

function createGalaxyCluster() {
  const cluster = new THREE.Group();
  const galaxyCount = 5;
  const random = seededRandom(state.seed + 127);
  for (let i = 0; i < galaxyCount; i += 1) {
    const type = i % 2 === 0 ? 'spiral' : 'elliptical';
    const x = (i - 2) * 32 + (random() - 0.5) * 14;
    const y = (random() - 0.5) * 12;
    const z = -48 + i * 16 + (random() - 0.5) * 22;
    const galaxy = createGalaxy(type, hashStr(`${i}-${state.seed}`));
    galaxy.position.set(x, y, z);
    galaxy.scale.setScalar(1.4 + random() * 0.4);
    galaxy.userData = { index: i };
    cluster.add(galaxy);
  }
  cluster.rotation.x = -0.07;
  scene.add(cluster);
  loadData.galaxies = cluster;
}

function createGalaxy(type, seedValue) {
  const random = seededRandom(seedValue);
  const group = new THREE.Group();

  const starCount = qualitySettings.galaxyStars;
  const plane = new THREE.PlaneGeometry(0.09, 0.09);
  const instancedGeometry = plane;
  const material = new THREE.ShaderMaterial({
    uniforms: {
      time: { value: 0 },
      pulse: { value: 1 },
    },
    vertexShader: `attribute vec3 instanceColor;
      attribute float instanceScale;
      varying vec3 vColor;
      varying float vStrength;
      varying vec2 vUv;
      void main() {
        vColor = instanceColor;
        vStrength = instanceScale;
        vUv = uv;
        vec3 transformed = position * instanceScale;
        vec4 worldPosition = instanceMatrix * vec4(transformed, 1.0);
        gl_Position = projectionMatrix * modelViewMatrix * worldPosition;
      }`,
    fragmentShader: `varying vec3 vColor;
      varying float vStrength;
      varying vec2 vUv;
      void main() {
        float d = length(vUv - vec2(0.5));
        float alpha = smoothstep(0.6, 0.0, d) * vStrength;
        vec3 color = vColor * (0.85 + vStrength * 0.25);
        gl_FragColor = vec4(color, alpha);
      }`,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
    side: THREE.DoubleSide,
  });

  const mesh = new THREE.InstancedMesh(instancedGeometry, material, starCount);
  const colors = new Float32Array(starCount * 3);
  const scales = new Float32Array(starCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < starCount; i += 1) {
    const radius = type === 'spiral'
      ? Math.pow(random(), 1.5) * 13.0 + 1.1
      : Math.pow(random(), 0.9) * 12.6 + 1.4;
    const branch = (i % 3) * (Math.PI * 2 / 3);
    const twist = type === 'spiral' ? radius * 0.55 : 0;
    const angle = radius * 0.65 + branch + twist;
    const height = (random() - 0.5) * (type === 'spiral' ? 1.8 : 5.6);
    const distance = radius + (random() - 0.5) * 0.8;
    dummy.position.set(Math.cos(angle) * distance, height, Math.sin(angle) * distance);
    dummy.rotation.set(0, angle + Math.PI * 0.5, 0);
    const scale = 0.15 + Math.pow(random(), 2.0) * 0.24;
    dummy.scale.set(scale, scale, scale);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    const hue = type === 'spiral'
      ? 0.55 + random() * 0.18
      : 0.15 + random() * 0.13;
    colors[i * 3] = hue;
    colors[i * 3 + 1] = 0.82 + random() * 0.18;
    colors[i * 3 + 2] = 0.9;
    scales[i] = scale * (1.0 + random() * 0.5);
  }
  instancedGeometry.setAttribute('instanceColor', new THREE.InstancedBufferAttribute(colors, 3));
  instancedGeometry.setAttribute('instanceScale', new THREE.InstancedBufferAttribute(scales, 1));
  mesh.frustumCulled = false;
  group.add(mesh);

  const core = new THREE.Mesh(
    new THREE.SphereGeometry(1.7, 24, 24),
    new THREE.MeshBasicMaterial({ color: type === 'spiral' ? 0xffd8a9 : 0xd4e6ff, transparent: true, opacity: 0.7 }),
  );
  core.scale.setScalar(1.0 + random() * 0.5);
  group.add(core);

  const halo = new THREE.Mesh(
    new THREE.SphereGeometry(4.5, 28, 28),
    new THREE.MeshBasicMaterial({ color: 0xd0e4ff, transparent: true, opacity: 0.15, side: THREE.BackSide }),
  );
  group.add(halo);
  return group;
}

function createSolarSystem() {
  const system = new THREE.Group();
  const sun = new THREE.PointLight(0xffe5c4, 3.8, 220, 2);
  sun.position.set(0, 0, 0);
  system.add(sun);
  const sunMesh = new THREE.Mesh(
    new THREE.SphereGeometry(3.4, 32, 32),
    new THREE.MeshBasicMaterial({ color: 0xffedcc, transparent: true, opacity: 0.9 }),
  );
  system.add(sunMesh);

  const planetData = [
    { radius: 0.95, orbit: 10.2, color: 0x6db6ff, speed: 0.018, roughness: 0.72 },
    { radius: 1.5, orbit: 16.5, color: 0xffb873, speed: 0.013, roughness: 0.68 },
    { radius: 2.3, orbit: 23.5, color: 0x6c8b61, speed: 0.0095, roughness: 0.45 },
    { radius: 1.9, orbit: 31.2, color: 0x9046b3, speed: 0.0073, roughness: 0.56 },
  ];
  const planets = []; 
  planetData.forEach((data, index) => {
    const geo = new THREE.SphereGeometry(data.radius, 32, 32);
    const mat = new THREE.MeshStandardMaterial({
      color: data.color,
      roughness: data.roughness,
      metalness: 0.05,
      emissive: 0x000000,
      flatShading: false,
    });
    const planet = new THREE.Mesh(geo, mat);
    planet.userData = { orbit: data.orbit, speed: data.speed, angle: (index * 0.82) + Math.random() * Math.PI, orbitOffset: index * 0.03 };
    planet.position.set(data.orbit, 0, 0);
    system.add(planet);
    planets.push(planet);

    const ringGeometry = new THREE.RingGeometry(data.orbit - 0.02, data.orbit + 0.02, 64);
    const ring = new THREE.Mesh(ringGeometry, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.07, side: THREE.DoubleSide }));
    ring.rotation.x = Math.PI / 2;
    system.add(ring);
  });

  const beltCount = 260;
  const beltGeo = new THREE.IcosahedronGeometry(0.09, 0);
  const beltMat = new THREE.MeshStandardMaterial({ color: 0xc5d7ff, roughness: 0.88, metalness: 0.05 });
  const belt = new THREE.InstancedMesh(beltGeo, beltMat, beltCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < beltCount; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const radius = 37.5 + (Math.random() - 0.5) * 2.3;
    const height = (Math.random() - 0.5) * 0.5;
    const scale = 0.35 + Math.random() * 0.35;
    dummy.position.set(Math.cos(angle) * radius, height, Math.sin(angle) * radius);
    dummy.scale.setScalar(scale);
    dummy.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
    dummy.updateMatrix();
    belt.setMatrixAt(i, dummy.matrix);
  }
  belt.frustumCulled = false;
  system.add(belt);

  loadData.solarSystem = { group: system, planets, sunMesh };
  scene.add(system);
}

function createPlanetSurface() {
  const surfaceGroup = new THREE.Group();
  const geometry = new THREE.IcosahedronGeometry(8, qualitySettings.planetDetail);
  const random = seededRandom(state.seed + 9999);

  const colors = [];
  for (let i = 0; i < geometry.attributes.position.count; i += 1) {
    const vertex = new THREE.Vector3();
    vertex.fromBufferAttribute(geometry.attributes.position, i);
    const noise = Math.sin(vertex.x * 1.8) * Math.cos(vertex.y * 1.7) * 0.65
      + Math.sin(vertex.z * 2.1) * 0.4
      + Math.sin(vertex.x * 0.9 + vertex.y * 1.1 + vertex.z * 0.7) * 0.5;
    const displacement = noise * 1.45 + Math.pow(Math.abs(vertex.y), 1.8) * 0.6;
    vertex.normalize().multiplyScalar(8 + displacement);
    geometry.attributes.position.setXYZ(i, vertex.x, vertex.y, vertex.z);
    const height = (vertex.y + 8) / 16;
    const base = new THREE.Color().setHSL(0.55 - height * 0.06, 0.6 + height * 0.25, 0.24 + height * 0.24);
    if (vertex.y < -1.4) {
      base.set(0x1c3e72);
    } else if (vertex.y > 3.7) {
      base.set(0xc8c5bf);
    }
    colors.push(base.r, base.g, base.b);
  }
  geometry.attributes.position.needsUpdate = true;
  geometry.computeVertexNormals();
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));

  const terrain = new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.86,
      metalness: 0.02,
      flatShading: false,
      emissive: 0x00141f,
      emissiveIntensity: 0.03,
    }),
  );
  terrain.castShadow = true;
  terrain.receiveShadow = true;
  surfaceGroup.add(terrain);

  const ocean = new THREE.Mesh(
    new THREE.SphereGeometry(8.02, 64, 64),
    new THREE.MeshPhysicalMaterial({
      color: 0x155a8b,
      roughness: 0.08,
      metalness: 0.24,
      transmission: 0.42,
      transparent: true,
      opacity: 0.86,
      clearcoat: 0.22,
      clearcoatRoughness: 0.24,
      ior: 1.31,
    }),
  );
  surfaceGroup.add(ocean);

  const cloudMaterial = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 } },
    vertexShader: `varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `uniform float time;
      varying vec2 vUv;
      float rand(vec2 p) {
        return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453123);
      }
      void main() {
        vec2 uv = vUv * 4.0;
        float noise = rand(floor(uv + time * 0.02)) * 0.45;
        float pattern = smoothstep(0.4, 0.5, fract(sin(dot(uv, vec2(12.9898, 78.233))) * 43758.5453123 + noise));
        float alpha = smoothstep(0.45, 0.2, pattern) * 0.35;
        if (alpha < 0.02) discard;
        gl_FragColor = vec4(vec3(1.0), alpha);
      }`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const cloudSegments = Math.max(16, 16 * qualitySettings.cloudDetail);
  const clouds = new THREE.Mesh(new THREE.SphereGeometry(8.1, cloudSegments, cloudSegments), cloudMaterial);
  clouds.rotation.y = 0.8;
  surfaceGroup.add(clouds);

  const atmosphere = new THREE.Mesh(
    new THREE.SphereGeometry(8.25, cloudSegments, cloudSegments),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.BackSide,
      uniforms: { intensity: { value: 0.55 } },
      vertexShader: `varying vec3 vNormal;
        void main() {
          vNormal = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `uniform float intensity;
        varying vec3 vNormal;
        void main() {
          float fresnel = pow(1.0 - dot(vNormal, vec3(0.0, 0.0, 1.0)), 2.8);
          gl_FragColor = vec4(0.4, 0.72, 1.0, 0.24 * fresnel * intensity);
        }`,
    }),
  );
  surfaceGroup.add(atmosphere);

  surfaceGroup.visible = false;
  scene.add(surfaceGroup);
  loadData.planetSurface = { group: surfaceGroup, clouds: cloudMaterial, terrain };
}

function createHelpers() {
  const light = new THREE.DirectionalLight(0xc2d7ff, 1.1);
  light.position.set(-22, 22, 28);
  light.castShadow = true;
  light.shadow.mapSize.set(2048, 2048);
  light.shadow.camera.near = 0.5;
  light.shadow.camera.far = 150;
  scene.add(light);
  const ambient = new THREE.AmbientLight(0x4461a2, 0.45);
  scene.add(ambient);
}

function updateInfoText() {
  if (!state.infoVisible) return;
  const currentPhase = phases[state.phaseIndex];
  const descriptions = {
    bigbang: 'Singularidade condensada, energia imensurável e um pulso de luz atravessando a tela.',
    expansion: 'A matéria desacelera, filamentos cósmicos surgem em uma dança gravitacional abstrata.',
    galaxies: 'Galáxias espirais e elípticas brotam do vácuo em rotas orbitalmente definidas.',
    flight: 'A câmera atravessa o universo em um fluxo contínuo, com profundidade de campo cinematográfica.',
    selectGalaxy: 'Uma galáxia escolhida por semente procedural recebe foco e escala.',
    solarSystem: 'Um sistema estelar nasce com planeta, anéis e cinturão de asteroides.',
    planetZoom: 'Zoom contínuo através da atmosfera até a superfície azul e nuvens volumétricas.',
    surface: 'Pouso suave em um mundo procedural completo com relevo, oceanos e ciclo dia/noite.',
  };
  infoText.textContent = descriptions[currentPhase.name] || '';
  stageLabel.textContent = currentPhase.label;
}

function getPhaseByTime(time) {
  for (let i = phases.length - 1; i >= 0; i -= 1) {
    if (time >= phaseStart[i]) return i;
  }
  return 0;
}

function getPhaseProgress(index, time) {
  const phase = phases[index];
  const start = phaseStart[index];
  return clamp((time - start) / phase.duration, 0, 1);
}

function updateCameraTargets(delta) {
  const currentPhase = phases[state.phaseIndex].name;
  const t = getPhaseProgress(state.phaseIndex, state.totalTime);
  if (currentPhase === 'bigbang') {
    controls.cameraTarget.set(0, 12, 36);
    controls.lookAtTarget.set(0, 0, 0);
  } else if (currentPhase === 'expansion') {
    const factor = easeOutExpo(t);
    controls.cameraTarget.set(0, 16 + factor * 2.2, 46 + factor * 12.4);
    controls.lookAtTarget.set(0, 0, -6 * factor);
  } else if (currentPhase === 'galaxies') {
    controls.cameraTarget.set(-14, 26, 82);
    controls.lookAtTarget.set(-4, 4, -36);
  } else if (currentPhase === 'flight') {
    const path = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-14, 26, 82),
      new THREE.Vector3(-22, 18, 54),
      new THREE.Vector3(8, 16, 32),
      new THREE.Vector3(6, 12, 18),
      new THREE.Vector3(0, 7, 10),
    ]);
    controls.cameraTarget.copy(path.getPoint(clamp(t, 0, 1)));
    controls.lookAtTarget.copy(path.getPoint(clamp(t + 0.07, 0, 1))).multiplyScalar(0.92);
  } else if (currentPhase === 'selectGalaxy') {
    const galaxy = loadData.galaxies.children[selectedGalaxyIndex];
    const target = galaxy.position.clone().add(new THREE.Vector3(0, 2.6, 10));
    controls.cameraTarget.lerp(target, delta * 1.6);
    controls.lookAtTarget.lerp(galaxy.position, delta * 1.8);
  } else if (currentPhase === 'solarSystem') {
    controls.cameraTarget.set(-4, 9, 34);
    controls.lookAtTarget.set(0, 0, 0);
  } else if (currentPhase === 'planetZoom') {
    const planet = loadData.solarSystem.planets[2];
    const offset = new THREE.Vector3(0, 6.4, 14.8);
    const target = planet.position.clone().add(offset);
    controls.cameraTarget.lerp(target, delta * 1.4);
    controls.lookAtTarget.lerp(planet.position, delta * 1.4);
  } else {
    controls.cameraTarget.set(4, 10.6, 15.5);
    controls.lookAtTarget.set(0, 0, 0);
  }
  const rotationOffset = new THREE.Vector3(gestureState.rotation.y * 12, gestureState.rotation.x * 6, 0);
  const panOffset = new THREE.Vector3(gestureState.pan.x, gestureState.pan.y, 0);
  controls.cameraTarget.add(rotationOffset).add(panOffset);
  controls.lookAtTarget.add(rotationOffset).add(panOffset);
  const pointerOffset = new THREE.Vector3((pointer.x - 0.5) * 18, (pointer.y - 0.5) * 8, 0);
  controls.lookAtTarget.add(pointerOffset);
  gestureState.rotation.multiplyScalar(0.94);
  gestureState.pan.multiplyScalar(0.92);
  controls.currentCameraPos.lerp(controls.cameraTarget, delta * 1.8 + Math.abs(zoomVelocity) * delta * 40);
  controls.currentLookAt.lerp(controls.lookAtTarget, delta * 1.9);
  camera.position.copy(controls.currentCameraPos);
  camera.lookAt(controls.currentLookAt);
}

function updateVisibility() {
  const current = phases[state.phaseIndex].name;
  loadData.explosion.visible = current !== 'surface';
  loadData.web.visible = ['expansion', 'galaxies', 'flight', 'selectGalaxy'].includes(current);
  loadData.galaxies.visible = ['galaxies', 'flight', 'selectGalaxy'].includes(current);
  loadData.solarSystem.group.visible = ['solarSystem', 'planetZoom'].includes(current);
  loadData.planetSurface.group.visible = current === 'surface';
}

function updatePhaseObjects(delta) {
  const phase = phases[state.phaseIndex].name;
  const progress = getPhaseProgress(state.phaseIndex, state.totalTime);
  if (loadData.explosion) {
    loadData.explosion.material.uniforms.time.value = state.totalTime;
    loadData.explosion.material.uniforms.progress.value = phase === 'bigbang' ? easeOutExpo(progress) : 1.0;
  }
  if (loadData.web) {
    loadData.web.material.uniforms.time.value = state.totalTime;
    loadData.web.material.uniforms.progress.value = phase === 'expansion' || phase === 'galaxies' ? easeInOutQuad(progress) : 1.0;
  }
  if (loadData.galaxies) {
    loadData.galaxies.rotation.y += delta * 0.017;
  }
  if (loadData.solarSystem) {
    loadData.solarSystem.planets.forEach((planet) => {
      planet.userData.angle += delta * planet.userData.speed;
      const orbit = planet.userData.orbit;
      planet.position.set(Math.cos(planet.userData.angle) * orbit, Math.sin(planet.userData.angle * 0.26) * 0.32, Math.sin(planet.userData.angle) * orbit);
    });
    loadData.solarSystem.sunMesh.material.opacity = 0.7 + Math.sin(state.totalTime * 1.8) * 0.08;
  }
  if (loadData.planetSurface) {
    loadData.planetSurface.clouds.uniforms.time.value = state.totalTime * 0.26;
    loadData.planetSurface.group.rotation.y = state.totalTime * 0.023;
  }
}

function resetUniverse() {
  state.started = false;
  state.phaseIndex = 0;
  state.phaseTime = 0;
  state.totalTime = 0;
  selectedGalaxyIndex = 1;
  controls.currentCameraPos.copy(new THREE.Vector3(0, 12, 44));
  controls.currentLookAt.set(0, 0, 0);
  if (loadData.explosion) loadData.explosion.material.uniforms.progress.value = 0;
  if (startButton) {
    startButton.style.opacity = '1';
    startButton.style.pointerEvents = 'auto';
  }
  updateInfoText();
  updateVisibility();
}

function startUniverse() {
  state.started = true;
  state.phaseIndex = 0;
  state.phaseTime = 0;
  state.totalTime = 0;
  state.startTime = clock.getElapsedTime();
  if (startButton) {
    startButton.style.opacity = '0';
    startButton.style.pointerEvents = 'none';
  }
}

function onResize() {
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, qualitySettings.pixelRatioMax));
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  fxaaPass.uniforms['resolution'].value.set(1 / window.innerWidth, 1 / window.innerHeight);
}

function updateUI() {
  updateInfoText();
}

function getTouchDistance(a, b) {
  const dx = a.clientX - b.clientX;
  const dy = a.clientY - b.clientY;
  return Math.sqrt(dx * dx + dy * dy);
}

function getTouchMidpoint(a, b) {
  return {
    x: (a.clientX + b.clientX) * 0.5,
    y: (a.clientY + b.clientY) * 0.5,
  };
}

function updateCameraControls() {
  if (gestureState.pointers.size !== 1) return;
  const pointer = Array.from(gestureState.pointers.values())[0];
  if (!gestureState.lastSingle) {
    gestureState.lastSingle = { x: pointer.clientX, y: pointer.clientY };
    return;
  }
  const dx = pointer.clientX - gestureState.lastSingle.x;
  const dy = pointer.clientY - gestureState.lastSingle.y;
  gestureState.lastSingle = { x: pointer.clientX, y: pointer.clientY };
  gestureState.rotation.x = clamp(gestureState.rotation.x - dy * 0.0014, -0.28, 0.28);
  gestureState.rotation.y = clamp(gestureState.rotation.y - dx * 0.0018, -0.32, 0.32);
  gestureState.pan.x = clamp(gestureState.pan.x - dx * 0.0046, -8, 8);
  gestureState.pan.y = clamp(gestureState.pan.y + dy * 0.0028, -4, 4);
}

function updatePinch() {
  const touches = Array.from(gestureState.pointers.values());
  if (touches.length !== 2) return;
  const distance = getTouchDistance(touches[0], touches[1]);
  if (!gestureState.lastDistance) {
    gestureState.lastDistance = distance;
    gestureState.lastMidpoint = getTouchMidpoint(touches[0], touches[1]);
    return;
  }
  const delta = distance - gestureState.lastDistance;
  gestureState.lastDistance = distance;
  zoomVelocity -= delta * 0.00016;
  const midpoint = getTouchMidpoint(touches[0], touches[1]);
  const moveX = midpoint.x - gestureState.lastMidpoint.x;
  const moveY = midpoint.y - gestureState.lastMidpoint.y;
  gestureState.lastMidpoint = midpoint;
  gestureState.pan.x = clamp(gestureState.pan.x - moveX * 0.005, -10, 10);
  gestureState.pan.y = clamp(gestureState.pan.y + moveY * 0.0028, -6, 6);
}

function animate() {
  const elapsed = clock.getElapsedTime();
  const delta = Math.min(0.042, elapsed - lastFrameTime);
  lastFrameTime = elapsed;
  if (state.started) {
    state.totalTime = elapsed - state.startTime;
    const nextPhaseIndex = getPhaseByTime(state.totalTime);
    state.phaseIndex = Math.min(nextPhaseIndex, phases.length - 1);
    state.phaseTime = state.totalTime - phaseStart[state.phaseIndex];
    updatePhaseObjects(delta);
    updateVisibility();
  }
  updateCameraTargets(delta);
  adjustQualityBasedOnPerformance(delta);
  zoomVelocity = lerp(zoomVelocity, 0, delta * 6.0);
  composer.render(delta);
  requestAnimationFrame(animate);
}

function bindEvents() {
  window.addEventListener('resize', onResize);
  window.addEventListener('pointermove', (event) => {
    pointer.x = event.clientX / window.innerWidth;
    pointer.y = 1 - event.clientY / window.innerHeight;
  });
  window.addEventListener('pointerdown', (event) => {
    gestureState.pointers.set(event.pointerId, event);
    if (gestureState.pointers.size === 1) {
      gestureState.lastSingle = { x: event.clientX, y: event.clientY };
    }
    if (gestureState.pointers.size === 2) {
      const touches = Array.from(gestureState.pointers.values());
      gestureState.lastDistance = getTouchDistance(touches[0], touches[1]);
      gestureState.lastMidpoint = getTouchMidpoint(touches[0], touches[1]);
    }
  }, { passive: true });
  window.addEventListener('pointermove', (event) => {
    if (!gestureState.pointers.has(event.pointerId)) return;
    gestureState.pointers.set(event.pointerId, event);
    if (gestureState.pointers.size === 1) {
      updateCameraControls();
    } else if (gestureState.pointers.size === 2) {
      updatePinch();
    }
  }, { passive: true });
  window.addEventListener('pointerup', (event) => {
    gestureState.pointers.delete(event.pointerId);
    if (gestureState.pointers.size < 2) {
      gestureState.lastDistance = 0;
      gestureState.lastMidpoint = null;
    }
    if (gestureState.pointers.size === 0) {
      gestureState.lastSingle = null;
    }
  });
  window.addEventListener('pointercancel', (event) => {
    gestureState.pointers.delete(event.pointerId);
  });
  window.addEventListener('wheel', (event) => {
    zoomVelocity += event.deltaY * 0.00008;
    zoomVelocity = clamp(zoomVelocity, -0.16, 0.16);
  }, { passive: true });
  window.addEventListener('keydown', (event) => {
    if (event.key === 'r' || event.key === 'R') {
      resetUniverse();
    }
    if (event.key === 'g' || event.key === 'G') {
      state.infoVisible = !state.infoVisible;
      infoPanel.classList.toggle('hidden', !state.infoVisible);
    }
  });
  startButton.addEventListener('click', (ev) => {
    console.log('[Singularity] startButton click', ev);
    startUniverse();
  });
}

function buildScene() {
  createBackground();
  createExplosion();
  createCosmicWeb();
  createGalaxyCluster();
  createSolarSystem();
  createPlanetSurface();
  createHelpers();
  bindEvents();
  updateInfoText();
  updateQualityLabel();
  updateParticleLOD();
  updateVisibility();
  animate();
}

buildScene();
