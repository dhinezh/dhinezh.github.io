import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import { ARCH, GROUND_FLOOR_PLAN, FIRST_FLOOR_PLAN } from './planData.js';
import { createMaterialLibrary } from './materials.js';
import { loadPolyHavenModels } from './modelLoader.js';
import { buildFloorAssembly, buildSiteContext, makeFloorBadgeLabel } from './buildingBuilder.js';
import { buildGroundFloorFurniture, buildFirstFloorFurniture } from './furniture.js';

const SIDE_GAP = 20.0;
const EYE_HEIGHT = 5.33; // 5'-4"

const ROOM_NOTES = {
  'gf-kitchen': 'Modular L-kitchen: glossy marble counter, sink below W1, dishwasher, hob & chimney, slim double-door fridge & wall cabinets. Outdoor washing sink & dish platform right behind on South side.',
  'gf-dining': 'Axis-aligned wooden dining table with 6 chairs, sideboard, side door to outdoor washing sink & smaller window (same 7\'-0" head height).',
  'gf-living': 'Wooden floor, 65" Asian Paints greenery TV wall (8.25 ft THX distance), 3-seater sofa + 2 perpendicular single sofas, coffee table & sheer curtains.',
  'gf-portico': 'Rear alcove with front-load washing machine, parking bay & 5\'-0" compound wall gate entrance.',
  'ext-garden': 'West-side backyard garden with ornamental Poly Haven trees, flowering beds, stepping stones, teak bench & solar bollards.',
  'ff-terrace-south': 'L-shaped open terrace with outdoor sofa, mid-century lounge chairs, bistro set & planters.',
  'ff-terrace-east': 'East wing open terrace wrapped by 3\'-6" parapet wall.',
};

const viewport = document.getElementById('viewport');
const errorBanner = document.getElementById('error-banner');
const loadingOverlay = document.getElementById('loading-overlay');
const loadingText = document.getElementById('loading-text');
const loadingBar = document.getElementById('loading-bar');
const toastEl = document.getElementById('toast');

function showError(msg) {
  errorBanner.textContent = msg;
  errorBanner.hidden = false;
  loadingOverlay.classList.add('done');
}

function setProgress(pct, text) {
  loadingBar.style.width = `${Math.min(100, Math.round(pct))}%`;
  if (text) loadingText.textContent = text;
}

let toastTimer = null;
function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastEl.hidden = true; }, 2200);
}

function clamp01(v) { return Math.max(0, Math.min(1, v)); }
function lerp(a, b, t) { return a + (b - a) * t; }

async function init() {
  // Device profile: adaptive defaults for mobile link viewers without downgrading desktop
  const isMobile = Boolean(window.matchMedia?.('(pointer: coarse)').matches) || window.innerWidth <= 768;
  const isPortraitPhone = window.innerWidth <= 680 && window.innerHeight > window.innerWidth;
  const dprCap = isMobile ? 1.5 : 2;
  const maxAnisoCap = isMobile ? 4 : 8;
  const shouldShowTouchDpad = () =>
    window.innerWidth <= 960 || Boolean(window.matchMedia?.('(pointer: coarse)').matches);

  // ---------------- RENDERER ----------------
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.localClippingEnabled = true;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  viewport.appendChild(renderer.domElement);

  let contextLost = false;
  renderer.domElement.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    contextLost = true;
    renderer.setAnimationLoop(null);
    errorBanner.textContent = 'Graphics context was paused or lost (low device memory). Close other tabs or reload the page to restore the 3D view.';
    errorBanner.hidden = false;
  });
  renderer.domElement.addEventListener('webglcontextrestored', () => {
    contextLost = false;
    errorBanner.hidden = true;
    handleResize();
    renderer.setAnimationLoop(animate);
    showToast('3D view restored');
  });

  const labelRenderer = new CSS2DRenderer();
  labelRenderer.setSize(window.innerWidth, window.innerHeight);
  labelRenderer.domElement.style.position = 'fixed';
  labelRenderer.domElement.style.top = '0';
  labelRenderer.domElement.style.left = '0';
  labelRenderer.domElement.style.pointerEvents = 'none';
  labelRenderer.domElement.style.zIndex = '10';
  viewport.appendChild(labelRenderer.domElement);

  // ---------------- SCENE & ASSETS ----------------
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xe9eef2);
  scene.fog = new THREE.Fog(0xe9eef2, 260, 620);

  setProgress(6, 'Loading PBR textures…');
  const mats = await createMaterialLibrary(renderer, (done, total, id) => {
    setProgress(6 + (done / total) * 38, `Texture: ${id}`);
  }, maxAnisoCap);

  setProgress(46, 'Loading HDRI sky environment…');
  const hdrLoader = new HDRLoader();
  const hdrTex = await hdrLoader.loadAsync(mats.manifest.hdri);
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  scene.environment = pmrem.fromEquirectangular(hdrTex).texture;
  scene.environmentIntensity = 0.65;
  hdrTex.dispose();
  pmrem.dispose();

  setProgress(54, 'Loading 3D furniture models…');
  const models = await loadPolyHavenModels(mats.manifest, renderer, (done, total, id) => {
    setProgress(54 + (done / total) * 38, `Model: ${id}`);
  }, maxAnisoCap);

  setProgress(95, 'Assembling residence & controls…');

  // Studio ground plane
  const studioMat = new THREE.MeshStandardMaterial({ color: 0xe3e8ed, roughness: 0.98, metalness: 0.0 });
  const studioPlane = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), studioMat);
  studioPlane.rotation.x = -Math.PI / 2;
  studioPlane.position.y = -ARCH.SLAB_H - 0.36;
  studioPlane.receiveShadow = true;
  scene.add(studioPlane);

  // ---------------- LIGHTING ----------------
  const hemi = new THREE.HemisphereLight(0xeef5ff, 0xcabfaa, 0.72);
  hemi.position.set(0, 90, 0);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xfff1dc, 2.5);
  sun.position.set(54, 62, 74);
  sun.castShadow = true;
  const shadowSize = isMobile ? 2048 : 4096;
  sun.shadow.mapSize.set(shadowSize, shadowSize);
  sun.shadow.camera.near = 15;
  sun.shadow.camera.far = 300;
  const shExt = 88;
  sun.shadow.camera.left = -shExt;
  sun.shadow.camera.right = shExt;
  sun.shadow.camera.top = shExt;
  sun.shadow.camera.bottom = -shExt;
  sun.shadow.bias = -0.00035;
  sun.shadow.normalBias = 0.04;
  sun.shadow.radius = 2.8;
  scene.add(sun);

  const fill = new THREE.DirectionalLight(0xd4e6f7, 0.45);
  fill.position.set(-55, 45, -62);
  scene.add(fill);

  // ---------------- BUILD FLOORS ----------------
  const gf = buildFloorAssembly(GROUND_FLOOR_PLAN, mats, { includeStair: true });
  const ff = buildFloorAssembly(FIRST_FLOOR_PLAN, mats, { includeStair: true });

  const gfFurniture = buildGroundFloorFurniture(mats, models, gf.cmats);
  const ffFurniture = buildFirstFloorFurniture(mats, models, ff.cmats);
  gf.root.add(gfFurniture);
  ff.root.add(ffFurniture);

  const gfBadge = makeFloorBadgeLabel('Ground Floor', '1,375 sq.ft', ARCH.BUILDING_W / 2, 0.4, -15.6);
  const ffBadge = makeFloorBadgeLabel('First Floor', '730 sq.ft', ARCH.BUILDING_W / 2, 0.4, -15.6);
  gf.root.add(gfBadge);
  ff.root.add(ffBadge);

  const siteContext = buildSiteContext(mats, models);
  gf.root.add(siteContext);

  scene.add(gf.root);
  scene.add(ff.root);

  // ---------------- CAMERAS & CONTROLS ----------------
  const aspect = window.innerWidth / window.innerHeight;
  let baseFrustum = 72;
  const orthoCam = new THREE.OrthographicCamera(
    (-baseFrustum * aspect) / 2,
    (baseFrustum * aspect) / 2,
    baseFrustum / 2,
    -baseFrustum / 2,
    12,
    700
  );
  const perspCam = new THREE.PerspectiveCamera(36, aspect, 0.35, 750);
  const walkCam = new THREE.PerspectiveCamera(58, aspect, 0.25, 320);

  let activeCam = orthoCam;
  let useOrtho = true;
  let walkMode = false;
  let walkFloor = 'ground';

  const controls = new OrbitControls(activeCam, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.065;
  controls.screenSpacePanning = true;
  controls.touches = {
    ONE: THREE.TOUCH.ROTATE,
    TWO: THREE.TOUCH.DOLLY_ROTATE,
  };
  controls.rotateSpeed = isMobile ? 0.78 : 1.0;
  controls.zoomSpeed = isMobile ? 0.9 : 1.0;
  controls.panSpeed = isMobile ? 0.85 : 1.0;
  controls.maxPolarAngle = Math.PI * 0.485;
  controls.minZoom = 0.35;
  controls.maxZoom = 5.5;
  controls.minDistance = 10;
  controls.maxDistance = 420;
  controls.autoRotate = false;
  controls.autoRotateSpeed = 1.25;

  // ---------------- POST-PROCESSING (GTAO + ACES Output) ----------------
  let composer = null;
  let renderPass = null;
  let gtaoPass = null;
  let aoEnabled = true;

  try {
    composer = new EffectComposer(renderer);
    composer.setSize(window.innerWidth, window.innerHeight);
    composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));

    renderPass = new RenderPass(scene, activeCam);
    composer.addPass(renderPass);

    gtaoPass = new GTAOPass(scene, activeCam, window.innerWidth, window.innerHeight);
    gtaoPass.output = GTAOPass.OUTPUT.Default;
    gtaoPass.blendIntensity = 0.65;
    gtaoPass.updateGtaoMaterial({
      radius: 1.8,
      distanceExponent: 1.6,
      thickness: 1.4,
      scale: 1.0,
      samples: isMobile ? 6 : 10,
      distanceFallOff: 1.0,
      screenSpaceRadius: false,
    });
    gtaoPass.updatePdMaterial({
      lumaPhi: 10,
      depthPhi: 2,
      normalPhi: 3,
      radius: 4,
      radiusExponent: 1,
      rings: isMobile ? 1 : 2,
      samples: isMobile ? 6 : 10,
    });
    composer.addPass(gtaoPass);
    composer.addPass(new OutputPass());
  } catch (aoErr) {
    console.warn('GTAOPass unavailable, falling back to direct render:', aoErr);
    composer = null;
    aoEnabled = false;
  }

  function syncComposerCamera() {
    if (!composer) return;
    renderPass.camera = activeCam;
    gtaoPass.camera = activeCam;
    gtaoPass.gtaoMaterial.defines.PERSPECTIVE_CAMERA = activeCam.isPerspectiveCamera ? 1 : 0;
    gtaoPass.gtaoMaterial.needsUpdate = true;
    gtaoPass.pdMaterial.defines.PERSPECTIVE_CAMERA = activeCam.isPerspectiveCamera ? 1 : 0;
    gtaoPass.pdMaterial.needsUpdate = true;
  }

  // ---------------- STATE ----------------
  let currentMode = isPortraitPhone ? 'ground' : 'side-by-side';
  let labelsVisible = true;
  let dimsVisible = false;
  let furnitureVisible = true;
  let contextVisible = true;
  let wallCutH = 10.0;
  let savedCutBeforeWalk = 10.0;
  let currentTod = 11.2;
  let selectedRoom = null;

  function updateWallCutaway(h) {
    const applied = walkMode ? ARCH.WALL_H : h;
    // Slight epsilon above 10 so full-height coping/cut caps never z-clip at 10.0
    const pad = applied >= 9.95 ? 0.8 : 0.0;
    gf.clipPlane.constant = gf.root.position.y + applied + pad;
    ff.clipPlane.constant = ff.root.position.y + applied + pad;
  }

  function applyVisibility() {
    const showLabels = labelsVisible && !walkMode;
    gf.labelsGroup.visible = showLabels && gf.root.visible && currentMode !== 'stacked';
    ff.labelsGroup.visible = showLabels && ff.root.visible;
    gfBadge.visible = showLabels && currentMode === 'side-by-side';
    ffBadge.visible = showLabels && currentMode === 'side-by-side';
    gf.dimsGroup.visible = dimsVisible && gf.root.visible && !walkMode;
    ff.dimsGroup.visible = dimsVisible && ff.root.visible && !walkMode;
    gfFurniture.visible = furnitureVisible;
    ffFurniture.visible = furnitureVisible;
    siteContext.visible = contextVisible && (currentMode !== 'first');
  }

  function applyModeLayout(mode) {
    currentMode = mode;
    document.querySelectorAll('.mode-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.mode === mode);
    });
    if (mode === 'side-by-side') {
      const totalW = ARCH.BUILDING_W * 2 + SIDE_GAP;
      const offsetX = -totalW / 2;
      gf.root.visible = true;
      ff.root.visible = true;
      gf.root.position.set(offsetX, 0, ARCH.BUILDING_D / 2);
      ff.root.position.set(offsetX + ARCH.BUILDING_W + SIDE_GAP, 0, ARCH.BUILDING_D / 2);
      gf.columnsGroup.visible = false;
      if (ff.stairGroup) ff.stairGroup.visible = true;
    } else if (mode === 'ground') {
      gf.root.visible = true;
      ff.root.visible = false;
      gf.root.position.set(-ARCH.BUILDING_W / 2, 0, ARCH.BUILDING_D / 2);
      gf.columnsGroup.visible = false;
    } else if (mode === 'first') {
      gf.root.visible = false;
      ff.root.visible = true;
      ff.root.position.set(-ARCH.BUILDING_W / 2, 0, ARCH.BUILDING_D / 2);
      if (ff.stairGroup) ff.stairGroup.visible = true;
    } else if (mode === 'stacked') {
      gf.root.visible = true;
      ff.root.visible = true;
      gf.root.position.set(-ARCH.BUILDING_W / 2, 0, ARCH.BUILDING_D / 2);
      ff.root.position.set(-ARCH.BUILDING_W / 2, ARCH.FLOOR_TO_FLOOR, ARCH.BUILDING_D / 2);
      gf.columnsGroup.visible = true;
      if (ff.stairGroup) ff.stairGroup.visible = false;
    }
    updateWallCutaway(wallCutH);
    applyVisibility();
  }

  // ---------------- TIME OF DAY ----------------
  const cMorningSky = new THREE.Color(0xf6dfd0);
  const cNoonSky = new THREE.Color(0xe9eef2);
  const cEveningSky = new THREE.Color(0xecbfa0);
  const cNightSky = new THREE.Color(0x162030);
  const cStudioDay = new THREE.Color(0xe3e8ed);
  const cStudioNight = new THREE.Color(0x1a2230);

  const cMorningSun = new THREE.Color(0xffc994);
  const cNoonSun = new THREE.Color(0xfff4e2);
  const cEveningSun = new THREE.Color(0xff9b5e);
  const cMoon = new THREE.Color(0x88a8dc);

  const todLabel = document.getElementById('tod-label');
  const todSlider = document.getElementById('slider-tod');

  function applyTimeOfDay(hour) {
    currentTod = hour;
    const isNight = hour >= 19.2 || hour < 6.0;

    // Sun angle arc: 6.0 (east low) -> 12.2 (high overhead-south) -> 18.5 (west low)
    const sunT = clamp01((hour - 6.0) / 12.5);
    const azimuth = lerp(-0.95, 0.95, sunT); // E -> W
    const elev = Math.sin(sunT * Math.PI);   // 0 -> 1 -> 0

    let skyCol = cNoonSky.clone();
    let sunCol = cNoonSun.clone();
    let sunInt = 0;
    let hemiInt = 0.7;
    let envInt = 0.65;
    let nightAmount = 0;
    let patchOp = 0;
    let studioCol = cStudioDay.clone();

    if (hour < 6.0) {
      skyCol.copy(cNightSky);
      studioCol.copy(cStudioNight);
      sunCol.copy(cMoon);
      sunInt = 0.55;
      hemiInt = 0.24;
      envInt = 0.16;
      nightAmount = 1.0;
      sun.position.set(-45, 58, 45);
    } else if (hour < 9.2) {
      const k = clamp01((hour - 6.0) / 3.2);
      skyCol.lerpColors(cNightSky, cMorningSky, clamp01(k * 1.4)).lerp(cNoonSky, k * 0.45);
      studioCol.lerpColors(cStudioNight, cStudioDay, clamp01(k * 1.4));
      sunCol.copy(cMorningSun);
      sunInt = lerp(0.6, 2.35, k);
      hemiInt = lerp(0.28, 0.68, k);
      envInt = lerp(0.2, 0.58, k);
      nightAmount = clamp01(1 - k * 1.8);
      patchOp = lerp(0.15, 0.6, k);
      sun.position.set(Math.sin(azimuth) * 95 + 22, 22 + elev * 66, 68);
    } else if (hour < 15.8) {
      const k = (hour - 9.2) / 6.6;
      skyCol.copy(cNoonSky);
      sunCol.copy(cNoonSun);
      sunInt = 2.55;
      hemiInt = 0.74;
      envInt = 0.66;
      nightAmount = 0.0;
      patchOp = 0.48 + Math.sin(k * Math.PI) * 0.12;
      sun.position.set(Math.sin(azimuth) * 78, 52 + elev * 42, 66);
    } else if (hour < 19.2) {
      const k = clamp01((hour - 15.8) / 3.4);
      skyCol.lerpColors(cNoonSky, cEveningSky, clamp01(k * 1.3)).lerp(cNightSky, clamp01((k - 0.55) / 0.45));
      studioCol.lerpColors(cStudioDay, cStudioNight, clamp01((k - 0.45) / 0.55));
      sunCol.lerpColors(cNoonSun, cEveningSun, clamp01(k * 1.2));
      sunInt = lerp(2.4, 0.45, k);
      hemiInt = lerp(0.68, 0.25, k);
      envInt = lerp(0.58, 0.18, k);
      nightAmount = clamp01((k - 0.45) / 0.55);
      patchOp = lerp(0.58, 0.0, k);
      sun.position.set(Math.sin(azimuth) * 98 - 20, Math.max(18, 20 + elev * 64), 60);
    } else {
      skyCol.copy(cNightSky);
      studioCol.copy(cStudioNight);
      sunCol.copy(cMoon);
      sunInt = 0.48;
      hemiInt = 0.22;
      envInt = 0.14;
      nightAmount = 1.0;
      sun.position.set(-48, 60, -42);
    }

    scene.background.copy(skyCol);
    scene.fog.color.copy(skyCol);
    studioMat.color.copy(studioCol);
    sun.color.copy(sunCol);
    sun.intensity = sunInt;
    hemi.intensity = hemiInt;
    fill.intensity = isNight ? 0.18 : 0.45;
    scene.environmentIntensity = envInt;
    renderer.toneMappingExposure = lerp(1.0, 1.08, nightAmount);

    // Interior ceiling night lights + emissive pucks
    const ptInt = nightAmount * 28.0;
    gf.pointLights.forEach((pl) => { pl.intensity = ptInt; });
    ff.pointLights.forEach((pl) => { pl.intensity = ptInt; });
    mats.ceilingFixtureGlow.emissiveIntensity = nightAmount * 1.8;
    gf.nightLightsGroup.visible = nightAmount > 0.04;
    ff.nightLightsGroup.visible = nightAmount > 0.04;

    // Warm sunlit floor patches fade out smoothly at night
    mats.sunPatch.opacity = patchOp;
    mats.sunPatch.color.copy(sunCol);
    gf.sunPatchesGroup.visible = patchOp > 0.02;
    ff.sunPatchesGroup.visible = patchOp > 0.02;

    // Label update
    if (hour < 9.5) todLabel.textContent = 'Morning';
    else if (hour < 15.5) todLabel.textContent = 'Noon';
    else if (hour < 19.2) todLabel.textContent = 'Evening';
    else todLabel.textContent = 'Night';

    document.querySelectorAll('.preset-dot').forEach((d) => {
      d.classList.toggle('active', Math.abs(parseFloat(d.dataset.tod) - hour) < 0.8);
    });
  }

  // ---------------- CAMERA POSES & SMOOTH FLY-TO ----------------
  function getDefaultCameraPose(mode) {
    const a = window.innerWidth / window.innerHeight;
    const portraitPad = a < 0.85 ? 1.08 : 1.03;
    if (mode === 'side-by-side') {
      const frustum = Math.max(72, 114 / a) * portraitPad;
      return {
        target: new THREE.Vector3(0, 2.0, -3.5),
        dir: new THREE.Vector3(0.18, 1.05, 0.72).normalize(),
        dist: Math.min(310, Math.max(158, frustum * 0.75)),
        frustum,
      };
    }
    if (mode === 'stacked') {
      const frustum = Math.max(58, 70 / a) * (a < 0.85 ? 1.06 : 1.0);
      return {
        target: new THREE.Vector3(0, 8.5, 0),
        dir: new THREE.Vector3(0.58, 0.72, 0.68).normalize(),
        dist: Math.min(300, Math.max(120, frustum * 0.85)),
        frustum,
      };
    }
    const spanW = mode === 'ground' ? 68 : 54;
    const spanH = mode === 'ground' ? 74 : 50;
    const frustum = Math.max(spanH, spanW / a) * (a < 0.85 ? 1.08 : 1.04);
    return {
      target: new THREE.Vector3(0, 2.0, mode === 'ground' ? -6.0 : 0),
      dir: new THREE.Vector3(0.28, 0.96, 0.68).normalize(),
      dist: Math.min(300, Math.max(mode === 'ground' ? 128 : 112, frustum * 0.85)),
      frustum,
    };
  }

  let anim = null;

  function startCameraAnim(goalTarget, goalDir, goalDist, goalFrustum, duration = 560) {
    const goalPos = goalTarget.clone().addScaledVector(goalDir, goalDist);
    anim = {
      startTime: performance.now(),
      duration,
      startPos: activeCam.position.clone(),
      endPos: goalPos,
      startTarget: controls.target.clone(),
      endTarget: goalTarget,
      startZoom: orthoCam.zoom,
      endZoom: 1,
      startFrustum: baseFrustum,
      endFrustum: goalFrustum,
    };
  }

  function setCameraPose(mode, immediate = false) {
    const pose = getDefaultCameraPose(mode);
    if (immediate) {
      baseFrustum = pose.frustum;
      updateOrthoFrustum();
      orthoCam.position.copy(pose.target).addScaledVector(pose.dir, pose.dist);
      orthoCam.zoom = 1;
      orthoCam.updateProjectionMatrix();
      perspCam.position.copy(orthoCam.position);
      controls.target.copy(pose.target);
      controls.update();
      anim = null;
      return;
    }
    startCameraAnim(pose.target, pose.dir, pose.dist, pose.frustum, 520);
  }

  function updateOrthoFrustum() {
    const a = window.innerWidth / window.innerHeight;
    orthoCam.left = (-baseFrustum * a) / 2;
    orthoCam.right = (baseFrustum * a) / 2;
    orthoCam.top = baseFrustum / 2;
    orthoCam.bottom = -baseFrustum / 2;
    orthoCam.updateProjectionMatrix();
  }

  // ---------------- ROOM SELECTION & FLY-TO ----------------
  const roomInfoCard = document.getElementById('room-info-card');
  const riFloor = document.getElementById('ri-floor');
  const riName = document.getElementById('ri-name');
  const riDim = document.getElementById('ri-dim');
  const riArea = document.getElementById('ri-area');
  const riNote = document.getElementById('ri-note');

  // Mobile/desktop sheet helpers (keep Rooms popover and mobile Tools sheet mutually exclusive)
  const roomsPopover = document.getElementById('rooms-popover');
  const btnRooms = document.getElementById('btn-rooms');
  const btnRoomsMobile = document.getElementById('btn-rooms-mobile');
  const btnToolsToggle = document.getElementById('btn-tools-toggle');
  const bottomToolbar = document.getElementById('bottom-toolbar');
  const touchWalkControls = document.getElementById('touch-walk-controls');

  function setToolsOpen(open) {
    bottomToolbar.classList.toggle('mobile-open', open);
    document.body.classList.toggle('mobile-tools-open', open);
    if (btnToolsToggle) {
      btnToolsToggle.classList.toggle('active', open);
      btnToolsToggle.setAttribute('aria-expanded', String(open));
    }
    if (open) {
      roomsPopover.hidden = true;
      btnRooms.classList.remove('active');
      if (btnRoomsMobile) btnRoomsMobile.classList.remove('active');
    }
  }

  function setRoomsOpen(open) {
    roomsPopover.hidden = !open;
    btnRooms.classList.toggle('active', open);
    if (btnRoomsMobile) btnRoomsMobile.classList.toggle('active', open);
    if (open) setToolsOpen(false);
  }

  function focusRoom(room, floorId) {
    if (walkMode) exitWalkthrough();
    setRoomsOpen(false);
    setToolsOpen(false);
    controls.autoRotate = false;
    document.getElementById('btn-autorotate').classList.remove('active');

    // Switch mode cleanly if a room is occluded (e.g. clicking a GF room while Stacked)
    if (currentMode === 'stacked' && floorId === 'ground') {
      applyModeLayout('ground');
    } else if (currentMode === 'ground' && floorId === 'first') {
      applyModeLayout('first');
    } else if (currentMode === 'first' && floorId === 'ground') {
      applyModeLayout('ground');
    }

    selectedRoom = room.id;
    document.querySelectorAll('.rp-item').forEach((el) => {
      el.classList.toggle('selected', el.dataset.roomId === room.id);
    });

    const floorObj = floorId === 'ground' ? gf : ff;
    const cx = floorObj.root.position.x + (room.x1 + room.x2) / 2;
    const cy = floorObj.root.position.y + 1.6;
    const cz = floorObj.root.position.z - (room.d1 + room.d2) / 2;
    const w = room.x2 - room.x1;
    const d = room.d2 - room.d1;
    const area = Math.round(w * d);

    const a = window.innerWidth / window.innerHeight;
    const frustum = Math.max(d * 1.45, (w * 1.45) / a, 16);
    const dir = room.id === 'ext-garden'
      ? new THREE.Vector3(-0.36, 0.72, -0.58).normalize() // nice view looking straight into the backyard garden & bench!
      : new THREE.Vector3(0.28, 0.92, 0.62).normalize();
    startCameraAnim(new THREE.Vector3(cx, cy, cz), dir, Math.min(340, Math.max(48, frustum * 1.4)), frustum, 600);

    riFloor.textContent = room.id === 'ext-garden' ? 'Outdoor Area' : (floorId === 'ground' ? 'Ground Floor' : 'First Floor');
    riName.textContent = room.name;
    riDim.textContent = room.dim;
    riArea.textContent = room.id === 'ext-garden' ? '~310 sq.ft' : `${area.toLocaleString()} sq.ft`;
    const note = ROOM_NOTES[room.id];
    riNote.textContent = note || '';
    riNote.hidden = !note;
    roomInfoCard.hidden = false;
  }

  function clearRoomSelection(flyBack = false) {
    selectedRoom = null;
    roomInfoCard.hidden = true;
    document.querySelectorAll('.rp-item').forEach((el) => el.classList.remove('selected'));
    if (flyBack) setCameraPose(currentMode, false);
  }

  // Populate Rooms List Popover
  const roomsListEl = document.getElementById('rooms-list');
  function buildRoomsMenu(plan) {
    const sec = document.createElement('div');
    sec.className = 'rp-section';
    const h = document.createElement('h3');
    h.textContent = `${plan.title} (${plan.areaLabel})`;
    sec.appendChild(h);
    for (const r of plan.rooms) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'rp-item';
      btn.dataset.roomId = r.id;
      const area = Math.round((r.x2 - r.x1) * (r.d2 - r.d1));
      const nm = document.createElement('span');
      nm.textContent = r.name;
      const sz = document.createElement('span');
      sz.textContent = `${area} sq.ft`;
      btn.append(nm, sz);
      btn.addEventListener('click', () => {
        focusRoom(r, plan.id);
      });
      sec.appendChild(btn);
    }
    roomsListEl.appendChild(sec);
  }
  buildRoomsMenu(GROUND_FLOOR_PLAN);
  buildRoomsMenu(FIRST_FLOOR_PLAN);
  // Outdoor Garden section inside Rooms list
  const extSec = document.createElement('div');
  extSec.className = 'rp-section';
  const extH = document.createElement('h3');
  extH.textContent = 'Outdoor';
  extSec.appendChild(extH);
  const gardenRoom = siteContext.userData.gardenPickMesh.userData.room;
  const gBtn = document.createElement('button');
  gBtn.type = 'button';
  gBtn.className = 'rp-item';
  gBtn.dataset.roomId = gardenRoom.id;
  const gNm = document.createElement('span');
  gNm.textContent = gardenRoom.name;
  const gSz = document.createElement('span');
  gSz.textContent = '~310 sq.ft';
  gBtn.append(gNm, gSz);
  gBtn.addEventListener('click', () => {
    focusRoom(gardenRoom, 'ground');
  });
  extSec.appendChild(gBtn);
  roomsListEl.appendChild(extSec);

  // Raycast click/tap on 3D room floors (ignores pinch-zoom & two-finger pans!)
  const raycaster = new THREE.Raycaster();
  const activePointers = new Map();
  let tapCandidate = null;
  renderer.domElement.addEventListener('pointerdown', (e) => {
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (activePointers.size === 1) {
      tapCandidate = { id: e.pointerId, x: e.clientX, y: e.clientY, time: performance.now() };
    } else {
      tapCandidate = null;
    }
  });
  renderer.domElement.addEventListener('pointercancel', (e) => {
    activePointers.delete(e.pointerId);
    tapCandidate = null;
  });
  renderer.domElement.addEventListener('pointerup', (e) => {
    activePointers.delete(e.pointerId);
    if (walkMode) { tapCandidate = null; return; }
    if (!tapCandidate || tapCandidate.id !== e.pointerId || activePointers.size > 0) {
      tapCandidate = null;
      return;
    }
    const moveDist = Math.hypot(e.clientX - tapCandidate.x, e.clientY - tapCandidate.y);
    const elapsed = performance.now() - tapCandidate.time;
    tapCandidate = null;
    const tapSlop = isMobile ? 10 : 5;
    if (moveDist > tapSlop || elapsed > 400) return;
    const rect = renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1
    );
    raycaster.setFromCamera(ndc, activeCam);
    const candidates = [];
    if (gf.root.visible) candidates.push(...gf.roomPickMeshes);
    if (ff.root.visible) candidates.push(...ff.roomPickMeshes);
    if (siteContext.visible && siteContext.userData.gardenPickMesh) {
      candidates.push(siteContext.userData.gardenPickMesh);
    }
    const hits = raycaster.intersectObjects(candidates, false);
    if (hits.length > 0) {
      const { room, floorId } = hits[0].object.userData;
      focusRoom(room, floorId);
    }
  });

  // ---------------- WALKTHROUGH MODE (WASD / Touch D-pad + Look + Wall Collision) ----------------
  const walkHUD = document.getElementById('walk-hud');
  const btnWalk = document.getElementById('btn-walk');
  const btnWalkFloor = document.getElementById('btn-walk-floor');

  const keys = new Set();
  const dpadPointerMap = new Map(); // pointerId -> { btn, key }
  let yaw = 0;
  let pitch = -0.05;
  let walkDragging = false;
  let lastMouse = { x: 0, y: 0 };
  let lookTouchId = null;
  let lastTouch = { x: 0, y: 0 };
  const walkPosPlan = { x: 22.8, d: 14.5 }; // GF Living clear spot

  function syncTouchDpadVisibility() {
    if (touchWalkControls) {
      touchWalkControls.hidden = !(walkMode && shouldShowTouchDpad());
    }
  }

  function releaseDpadPointer(pointerId) {
    const entry = dpadPointerMap.get(pointerId);
    if (!entry) return;
    dpadPointerMap.delete(pointerId);
    entry.btn.classList.remove('active');
    const stillHeld = [...dpadPointerMap.values()].some((v) => v.key === entry.key);
    if (!stillHeld) keys.delete(entry.key);
  }

  function clearDpadState() {
    for (const id of [...dpadPointerMap.keys()]) releaseDpadPointer(id);
  }

  function spawnWalk(floorId) {
    walkFloor = floorId;
    btnWalkFloor.textContent = floorId === 'ground' ? 'Floor: GF' : 'Floor: FF';
    if (floorId === 'ground') {
      applyModeLayout('ground');
      walkPosPlan.x = 24.4;
      walkPosPlan.d = 12.8;
      yaw = Math.PI * 0.66; // frames 65" Asian Paints TV wall, sofa, coffee table & sunlit window W2!
    } else {
      applyModeLayout('first');
      walkPosPlan.x = 20.4;
      walkPosPlan.d = 19.2;
      yaw = Math.PI * 0.85; // look south toward open terrace door & view
    }
    pitch = -0.04;
    syncWalkCamera();
  }

  function syncWalkCamera() {
    const floorObj = walkFloor === 'ground' ? gf : ff;
    walkCam.position.set(
      floorObj.root.position.x + walkPosPlan.x,
      floorObj.root.position.y + EYE_HEIGHT,
      floorObj.root.position.z - walkPosPlan.d
    );
    const euler = new THREE.Euler(pitch, yaw, 0, 'YXZ');
    walkCam.quaternion.setFromEuler(euler);
  }

  function collidesAt(nx, nd, colliders, r = 0.72) {
    if (nx < -4.2 || nx > 41.8 || nd < -5.8 || nd > 34.5) return true;
    for (const c of colliders) {
      const cx = Math.max(c.x1, Math.min(nx, c.x2));
      const cd = Math.max(c.d1, Math.min(nd, c.d2));
      if (Math.hypot(nx - cx, nd - cd) < r) return true;
    }
    return false;
  }

  function enterWalkthrough() {
    if (walkMode) return;
    walkMode = true;
    savedCutBeforeWalk = wallCutH;
    clearRoomSelection(false);
    setRoomsOpen(false);
    setToolsOpen(false);
    controls.enabled = false;
    controls.autoRotate = false;
    document.getElementById('btn-autorotate').classList.remove('active');
    btnWalk.classList.add('active');
    walkHUD.hidden = false;
    syncTouchDpadVisibility();

    activeCam = walkCam;
    spawnWalk(currentMode === 'first' ? 'first' : 'ground');
    updateWallCutaway(ARCH.WALL_H);
    syncComposerCamera();
    applyVisibility();
    showToast(isMobile ? 'Walkthrough — use arrows to move, drag to look' : 'Walkthrough active — WASD + drag/click mouse to look');
  }

  function exitWalkthrough() {
    if (!walkMode) return;
    walkMode = false;
    walkDragging = false;
    lookTouchId = null;
    clearDpadState();
    keys.clear();
    if (document.pointerLockElement === renderer.domElement) {
      document.exitPointerLock();
    }
    controls.enabled = true;
    btnWalk.classList.remove('active');
    bottomToolbar.hidden = false;
    walkHUD.hidden = true;
    syncTouchDpadVisibility();

    activeCam = useOrtho ? orthoCam : perspCam;
    controls.object = activeCam;
    wallCutH = savedCutBeforeWalk;
    updateWallCutaway(wallCutH);
    syncComposerCamera();
    applyVisibility();
    setCameraPose(currentMode, false);
  }

  btnWalk.addEventListener('click', () => (walkMode ? exitWalkthrough() : enterWalkthrough()));
  document.getElementById('btn-walk-exit').addEventListener('click', exitWalkthrough);
  btnWalkFloor.addEventListener('click', () => spawnWalk(walkFloor === 'ground' ? 'first' : 'ground'));

  // Mobile virtual D-pad buttons for Walkthrough mode
  document.querySelectorAll('[data-walk-key]').forEach((btn) => {
    const walkKey = btn.dataset.walkKey;
    btn.addEventListener('pointerdown', (e) => {
      if (!walkMode) return;
      e.preventDefault();
      e.stopPropagation();
      try { btn.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      dpadPointerMap.set(e.pointerId, { btn, key: walkKey });
      keys.add(walkKey);
      btn.classList.add('active');
    });
    btn.addEventListener('pointerup', (e) => { e.stopPropagation(); releaseDpadPointer(e.pointerId); });
    btn.addEventListener('pointercancel', (e) => { e.stopPropagation(); releaseDpadPointer(e.pointerId); });
    btn.addEventListener('lostpointercapture', (e) => releaseDpadPointer(e.pointerId));
  });

  // One-finger touch drag to look around in Walkthrough mode
  renderer.domElement.addEventListener('touchstart', (e) => {
    if (!walkMode || lookTouchId !== null || e.changedTouches.length === 0) return;
    const t = e.changedTouches[0];
    lookTouchId = t.identifier;
    lastTouch = { x: t.clientX, y: t.clientY };
  }, { passive: true });
  renderer.domElement.addEventListener('touchmove', (e) => {
    if (!walkMode || lookTouchId === null) return;
    for (const t of e.changedTouches) {
      if (t.identifier !== lookTouchId) continue;
      e.preventDefault();
      const sens = 0.0042;
      const dx = t.clientX - lastTouch.x;
      const dy = t.clientY - lastTouch.y;
      lastTouch = { x: t.clientX, y: t.clientY };
      yaw -= dx * sens;
      pitch = Math.max(-1.15, Math.min(1.15, pitch - dy * sens));
      syncWalkCamera();
      break;
    }
  }, { passive: false });
  function endLookTouch(e) {
    if (lookTouchId === null) return;
    for (const t of e.changedTouches) {
      if (t.identifier === lookTouchId) {
        lookTouchId = null;
        break;
      }
    }
  }
  renderer.domElement.addEventListener('touchend', endLookTouch, { passive: true });
  renderer.domElement.addEventListener('touchcancel', endLookTouch, { passive: true });

  // Two-finger twist rotation around target (complements OrbitControls TWO: DOLLY_ROTATE)
  // Uses pure public vector math so it works on both Ortho & Persp cameras without private APIs.
  let prevTwistAngle = null;
  const twistOffset = new THREE.Vector3();
  const twistYAxis = new THREE.Vector3(0, 1, 0);
  renderer.domElement.addEventListener('touchstart', (e) => {
    if (walkMode) { prevTwistAngle = null; return; }
    if (e.touches.length === 2) {
      const dx = e.touches[1].clientX - e.touches[0].clientX;
      const dy = e.touches[1].clientY - e.touches[0].clientY;
      prevTwistAngle = Math.atan2(dy, dx);
      anim = null;
    } else {
      prevTwistAngle = null;
    }
  }, { passive: true });
  renderer.domElement.addEventListener('touchmove', (e) => {
    if (walkMode || e.touches.length !== 2 || prevTwistAngle === null) return;
    const dx = e.touches[1].clientX - e.touches[0].clientX;
    const dy = e.touches[1].clientY - e.touches[0].clientY;
    if (Math.hypot(dx, dy) < 20) return;
    const angle = Math.atan2(dy, dx);
    let delta = angle - prevTwistAngle;
    if (delta > Math.PI) delta -= Math.PI * 2;
    if (delta < -Math.PI) delta += Math.PI * 2;
    prevTwistAngle = angle;
    // Ignore tiny angle noise while pinching straight in/out
    if (Math.abs(delta) < 0.0025) return;
    delta = Math.max(-0.25, Math.min(0.25, delta));
    twistOffset.copy(activeCam.position).sub(controls.target);
    twistOffset.applyAxisAngle(twistYAxis, delta);
    activeCam.position.copy(controls.target).add(twistOffset);
    activeCam.lookAt(controls.target);
  }, { passive: true });
  function endTwistTouch(e) {
    if (!e.touches || e.touches.length !== 2) prevTwistAngle = null;
  }
  renderer.domElement.addEventListener('touchend', endTwistTouch, { passive: true });
  renderer.domElement.addEventListener('touchcancel', endTwistTouch, { passive: true });

  // Prevent stuck keys or pointers when switching apps/tabs on mobile or desktop
  window.addEventListener('blur', () => {
    activePointers.clear();
    tapCandidate = null;
    walkDragging = false;
    lookTouchId = null;
    prevTwistAngle = null;
    clearDpadState();
    keys.clear();
  });

  // Mouse look (supports both drag AND optional pointer lock!)
  renderer.domElement.addEventListener('mousedown', (e) => {
    if (!walkMode || e.button !== 0 || lookTouchId !== null) return;
    walkDragging = true;
    lastMouse = { x: e.clientX, y: e.clientY };
  });
  window.addEventListener('mouseup', () => { walkDragging = false; });
  window.addEventListener('mousemove', (e) => {
    if (!walkMode || lookTouchId !== null) return;
    const sens = 0.0028;
    if (document.pointerLockElement === renderer.domElement) {
      yaw -= e.movementX * sens;
      pitch = Math.max(-1.15, Math.min(1.15, pitch - e.movementY * sens));
      syncWalkCamera();
    } else if (walkDragging) {
      const dx = e.clientX - lastMouse.x;
      const dy = e.clientY - lastMouse.y;
      lastMouse = { x: e.clientX, y: e.clientY };
      yaw -= dx * sens;
      pitch = Math.max(-1.15, Math.min(1.15, pitch - dy * sens));
      syncWalkCamera();
    }
  });
  renderer.domElement.addEventListener('dblclick', () => {
    if (walkMode && renderer.domElement.requestPointerLock) {
      try { renderer.domElement.requestPointerLock(); } catch { /* drag look still works */ }
    }
  });

  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    keys.add(k);
    if (k === 'escape' && walkMode) exitWalkthrough();
    if (k === 'r' && !walkMode) setCameraPose(currentMode, false);
  });
  window.addEventListener('keyup', (e) => { keys.delete(e.key.toLowerCase()); });

  // ---------------- UI WIRING ----------------
  document.querySelectorAll('.mode-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (walkMode) exitWalkthrough();
      const mode = btn.dataset.mode;
      if (mode === currentMode) return;
      clearRoomSelection(false);
      applyModeLayout(mode);
      setCameraPose(mode, false);
    });
  });

  document.getElementById('btn-reset').addEventListener('click', () => {
    if (walkMode) exitWalkthrough();
    clearRoomSelection(false);
    setCameraPose(currentMode, false);
  });

  const btnAutoRotate = document.getElementById('btn-autorotate');
  btnAutoRotate.addEventListener('click', () => {
    if (walkMode) return;
    controls.autoRotate = !controls.autoRotate;
    btnAutoRotate.classList.toggle('active', controls.autoRotate);
  });

  // Save Screenshot (synchronous render + toDataURL guarantees non-blank PNG!)
  function renderFrame() {
    if (composer && aoEnabled) composer.render();
    else renderer.render(scene, activeCam);
    labelRenderer.render(scene, activeCam);
  }
  document.getElementById('btn-screenshot').addEventListener('click', () => {
    renderFrame();
    try {
      const dataUrl = renderer.domElement.toDataURL('image/png');
      const a = document.createElement('a');
      a.download = `residence-3d-${currentMode}.png`;
      a.href = dataUrl;
      document.body.appendChild(a);
      a.click();
      a.remove();
      showToast(isMobile ? 'Screenshot saved (check Downloads/Photos)' : 'Screenshot saved as PNG');
    } catch (err) {
      showToast(`Screenshot failed: ${err.message}`);
    }
  });

  // Rooms popover & mobile Tools drawer toggles
  btnRooms.addEventListener('click', () => setRoomsOpen(roomsPopover.hidden));
  if (btnRoomsMobile) {
    btnRoomsMobile.addEventListener('click', () => setRoomsOpen(roomsPopover.hidden));
  }
  if (btnToolsToggle) {
    btnToolsToggle.addEventListener('click', () => {
      setToolsOpen(!bottomToolbar.classList.contains('mobile-open'));
    });
  }
  document.getElementById('btn-rooms-close').addEventListener('click', () => setRoomsOpen(false));

  document.getElementById('btn-room-close').addEventListener('click', () => clearRoomSelection(false));
  document.getElementById('btn-room-overview').addEventListener('click', () => clearRoomSelection(true));

  // Time of day slider + presets
  todSlider.addEventListener('input', (e) => applyTimeOfDay(parseFloat(e.target.value)));
  document.querySelectorAll('.preset-dot').forEach((dot) => {
    dot.addEventListener('click', () => {
      const val = parseFloat(dot.dataset.tod);
      todSlider.value = String(val);
      applyTimeOfDay(val);
    });
  });

  // Wall height cutaway slider
  const wallSlider = document.getElementById('slider-wall-h');
  const wallVal = document.getElementById('wall-h-val');
  wallSlider.addEventListener('input', (e) => {
    wallCutH = parseFloat(e.target.value);
    wallVal.textContent = wallCutH >= 9.95 ? `10'` : `${wallCutH.toFixed(1)}'`;
    updateWallCutaway(wallCutH);
  });

  // Toggle chips
  const btnDims = document.getElementById('btn-dims');
  btnDims.addEventListener('click', () => {
    dimsVisible = !dimsVisible;
    btnDims.classList.toggle('active', dimsVisible);
    applyVisibility();
  });

  const btnLabels = document.getElementById('btn-labels');
  btnLabels.addEventListener('click', () => {
    labelsVisible = !labelsVisible;
    btnLabels.classList.toggle('active', labelsVisible);
    applyVisibility();
  });

  const btnFurniture = document.getElementById('btn-furniture');
  btnFurniture.addEventListener('click', () => {
    furnitureVisible = !furnitureVisible;
    btnFurniture.classList.toggle('active', furnitureVisible);
    applyVisibility();
  });

  const btnContext = document.getElementById('btn-context');
  btnContext.addEventListener('click', () => {
    contextVisible = !contextVisible;
    btnContext.classList.toggle('active', contextVisible);
    applyVisibility();
  });

  const btnAO = document.getElementById('btn-ao');
  if (!composer) btnAO.classList.remove('active');
  btnAO.addEventListener('click', () => {
    if (!composer) return;
    aoEnabled = !aoEnabled;
    if (gtaoPass) gtaoPass.enabled = aoEnabled;
    btnAO.classList.toggle('active', aoEnabled);
  });

  const btnCamType = document.getElementById('btn-camera-type');
  btnCamType.addEventListener('click', () => {
    if (walkMode) return;
    useOrtho = !useOrtho;
    const prevPos = activeCam.position.clone();
    const prevTarget = controls.target.clone();
    activeCam = useOrtho ? orthoCam : perspCam;
    activeCam.position.copy(prevPos);
    controls.object = activeCam;
    controls.target.copy(prevTarget);
    if (useOrtho) {
      orthoCam.zoom = 1;
      updateOrthoFrustum();
    } else {
      perspCam.aspect = window.innerWidth / window.innerHeight;
      perspCam.updateProjectionMatrix();
    }
    syncComposerCamera();
    controls.update();
    btnCamType.textContent = useOrtho ? 'Iso' : 'Persp';
    btnCamType.classList.toggle('active', useOrtho);
  });

  controls.addEventListener('start', () => { anim = null; });

  let lastResizeW = window.innerWidth;
  let lastResizeH = window.innerHeight;
  function handleResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (w < 1 || h < 1) return;
    lastResizeW = w;
    lastResizeH = h;
    const dpr = Math.min(window.devicePixelRatio || 1, dprCap);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h);
    labelRenderer.setSize(w, h);
    if (composer) {
      composer.setPixelRatio(dpr);
      composer.setSize(w, h);
    }
    perspCam.aspect = w / h;
    perspCam.updateProjectionMatrix();
    walkCam.aspect = w / h;
    walkCam.updateProjectionMatrix();
    updateOrthoFrustum();
    syncTouchDpadVisibility();
    if (w > 680 && bottomToolbar.classList.contains('mobile-open')) {
      setToolsOpen(false);
    }
  }
  window.addEventListener('resize', handleResize);
  window.addEventListener('orientationchange', () => setTimeout(handleResize, 150));
  window.visualViewport?.addEventListener('resize', () => {
    if (Math.abs(window.innerWidth - lastResizeW) > 1 || Math.abs(window.innerHeight - lastResizeH) > 1) {
      handleResize();
    }
  });

  // ---------------- START ----------------
  applyModeLayout(currentMode);
  setCameraPose(currentMode, true);
  applyTimeOfDay(currentTod);
  syncComposerCamera();

  setProgress(100, 'Ready');
  setTimeout(() => loadingOverlay.classList.add('done'), 160);

  let prevTime = performance.now();
  function animate(now) {
    if (contextLost) return;
    const dt = Math.min(0.05, (now - prevTime) / 1000);
    prevTime = now;

    if (walkMode) {
      const speed = keys.has('shift') ? 14.0 : 7.5;
      // Forward vector in world XZ -> plan (x, d = -z)
      const fwdX = -Math.sin(yaw);
      const fwdD = Math.cos(yaw);
      const rightX = Math.cos(yaw);
      const rightD = Math.sin(yaw);
      let mx = 0;
      let md = 0;
      if (keys.has('w') || keys.has('arrowup')) { mx += fwdX; md += fwdD; }
      if (keys.has('s') || keys.has('arrowdown')) { mx -= fwdX; md -= fwdD; }
      if (keys.has('d') || keys.has('arrowright')) { mx += rightX; md += rightD; }
      if (keys.has('a') || keys.has('arrowleft')) { mx -= rightX; md -= rightD; }
      const mlen = Math.hypot(mx, md);
      if (mlen > 1e-4) {
        mx = (mx / mlen) * speed * dt;
        md = (md / mlen) * speed * dt;
        const col = walkFloor === 'ground' ? gf.colliders : ff.colliders;
        if (!collidesAt(walkPosPlan.x + mx, walkPosPlan.d, col)) walkPosPlan.x += mx;
        if (!collidesAt(walkPosPlan.x, walkPosPlan.d + md, col)) walkPosPlan.d += md;
        syncWalkCamera();
      }
    } else {
      if (anim) {
        const t = Math.min(1, (now - anim.startTime) / anim.duration);
        const ease = 1 - Math.pow(1 - t, 3);
        activeCam.position.lerpVectors(anim.startPos, anim.endPos, ease);
        controls.target.lerpVectors(anim.startTarget, anim.endTarget, ease);
        baseFrustum = THREE.MathUtils.lerp(anim.startFrustum, anim.endFrustum, ease);
        orthoCam.zoom = THREE.MathUtils.lerp(anim.startZoom, anim.endZoom, ease);
        updateOrthoFrustum();
        if (t >= 1) anim = null;
      }
      controls.update();
    }

    renderFrame();
  }

  renderer.setAnimationLoop(animate);
}

init().catch((err) => {
  console.error(err);
  showError(`Failed to initialize 3D studio view: ${err.message}`);
});
