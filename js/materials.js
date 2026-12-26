import * as THREE from 'three';

const TEXTURE_SETS = [
  'laminate_floor_02',
  'wood_floor',
  'floor_tiles_06',
  'stone_tiles_02',
  'terrazzo_tiles',
  'square_concrete_pavers',
  'concrete_pavement',
  'white_plaster_02',
  'beige_wall_001',
  'marble_01',
  'teak_veneer',
  'american_walnut_veneer',
  'rough_linen',
  'clean_asphalt',
  'sparse_grass',
];

function loadTexture(loader, url, isColor, maxAnisotropy) {
  return new Promise((resolve, reject) => {
    loader.load(
      url,
      (tex) => {
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.anisotropy = maxAnisotropy;
        if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
        resolve(tex);
      },
      undefined,
      (err) => reject(new Error(`Failed to load texture ${url}: ${err?.message || err}`))
    );
  });
}

function cloneTex(tex, rx, ry) {
  const c = tex.clone();
  c.needsUpdate = true;
  c.wrapS = THREE.RepeatWrapping;
  c.wrapT = THREE.RepeatWrapping;
  c.repeat.set(rx, ry);
  c.anisotropy = tex.anisotropy;
  c.colorSpace = tex.colorSpace;
  return c;
}

/** Soft rounded-rect contact shadow texture placed subtly beneath every furniture piece. */
function makeContactShadowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);
  const grad = ctx.createRadialGradient(64, 64, 14, 64, 64, 62);
  grad.addColorStop(0.0, 'rgba(20, 18, 15, 0.34)');
  grad.addColorStop(0.55, 'rgba(20, 18, 15, 0.16)');
  grad.addColorStop(1.0, 'rgba(20, 18, 15, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Soft feathered sunlit floor-patch glow entering through windows. */
function makeSunPatchTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0.0, 'rgba(255, 232, 180, 0.42)');
  grad.addColorStop(0.5, 'rgba(255, 224, 165, 0.18)');
  grad.addColorStop(1.0, 'rgba(255, 220, 150, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(10, 0, 108, 128);
  // Soft feather left/right edges
  ctx.globalCompositeOperation = 'destination-in';
  const mask = ctx.createLinearGradient(0, 0, 128, 0);
  mask.addColorStop(0.0, 'rgba(0,0,0,0)');
  mask.addColorStop(0.18, 'rgba(0,0,0,1)');
  mask.addColorStop(0.82, 'rgba(0,0,0,1)');
  mask.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.fillStyle = mask;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Loads all CC0 Poly Haven PBR texture sets (color, normal_gl, roughness) from ./assets/textures/.
 */
export async function createMaterialLibrary(renderer, onProgress, maxAnisoCap = null) {
  const isCoarseOrSmall = typeof window !== 'undefined'
    && (window.matchMedia?.('(pointer: coarse)').matches || window.innerWidth <= 768);
  const cap = maxAnisoCap ?? (isCoarseOrSmall ? 4 : 8);
  const maxAniso = Math.min(cap, renderer.capabilities.getMaxAnisotropy());
  const loader = new THREE.TextureLoader();

  const manifestRes = await fetch('./assets/manifest.json');
  if (!manifestRes.ok) throw new Error('Could not load ./assets/manifest.json');
  const manifest = await manifestRes.json();

  const pbr = {};
  let loaded = 0;
  const total = TEXTURE_SETS.length * 3;

  await Promise.all(
    TEXTURE_SETS.map(async (id) => {
      const entry = manifest.textures[id];
      if (!entry) throw new Error(`Missing texture manifest entry: ${id}`);
      const [map, normalMap, roughnessMap] = await Promise.all([
        loadTexture(loader, entry.map, true, maxAniso).then((t) => { loaded++; onProgress?.(loaded, total, id); return t; }),
        loadTexture(loader, entry.normalMap, false, maxAniso).then((t) => { loaded++; onProgress?.(loaded, total, id); return t; }),
        loadTexture(loader, entry.roughnessMap, false, maxAniso).then((t) => { loaded++; onProgress?.(loaded, total, id); return t; }),
      ]);
      pbr[id] = { map, normalMap, roughnessMap };
    })
  );

  // Warm off-white plaster walls
  const wallInterior = new THREE.MeshStandardMaterial({
    color: 0xf7f1e6,
    map: cloneTex(pbr.white_plaster_02.map, 2, 1.5),
    normalMap: cloneTex(pbr.white_plaster_02.normalMap, 2, 1.5),
    normalScale: new THREE.Vector2(0.24, 0.24),
    roughnessMap: cloneTex(pbr.white_plaster_02.roughnessMap, 2, 1.5),
    roughness: 0.91,
    metalness: 0.0,
    envMapIntensity: 0.58,
  });

  const wallExterior = new THREE.MeshStandardMaterial({
    color: 0xede3d3,
    map: cloneTex(pbr.beige_wall_001.map, 2, 1.4),
    normalMap: cloneTex(pbr.beige_wall_001.normalMap, 2, 1.4),
    normalScale: new THREE.Vector2(0.38, 0.38),
    roughnessMap: cloneTex(pbr.beige_wall_001.roughnessMap, 2, 1.4),
    roughness: 0.93,
    metalness: 0.0,
    envMapIntensity: 0.65,
  });

  // Real wood veneer doors & frames
  const doorLeaf = new THREE.MeshStandardMaterial({
    color: 0xc99c74,
    map: cloneTex(pbr.teak_veneer.map, 1, 2),
    normalMap: cloneTex(pbr.teak_veneer.normalMap, 1, 2),
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: cloneTex(pbr.teak_veneer.roughnessMap, 1, 2),
    roughness: 0.48,
    metalness: 0.02,
    envMapIntensity: 0.95,
  });

  const mainDoorLeaf = new THREE.MeshStandardMaterial({
    color: 0x8a6144,
    map: cloneTex(pbr.american_walnut_veneer.map, 1, 2),
    normalMap: cloneTex(pbr.american_walnut_veneer.normalMap, 1, 2),
    normalScale: new THREE.Vector2(0.6, 0.6),
    roughnessMap: cloneTex(pbr.american_walnut_veneer.roughnessMap, 1, 2),
    roughness: 0.38,
    metalness: 0.04,
    envMapIntensity: 1.05,
  });

  const doorFrame = new THREE.MeshStandardMaterial({
    color: 0x6f4f38,
    map: cloneTex(pbr.american_walnut_veneer.map, 0.5, 2),
    normalMap: cloneTex(pbr.american_walnut_veneer.normalMap, 0.5, 2),
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughness: 0.52,
    metalness: 0.02,
  });

  // Clean smooth wood material for dining tabletop & furniture accents
  const diningWoodTop = new THREE.MeshPhysicalMaterial({
    color: 0xcda274,
    map: cloneTex(pbr.teak_veneer.map, 1.8, 1.0),
    normalMap: cloneTex(pbr.teak_veneer.normalMap, 1.8, 1.0),
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughnessMap: cloneTex(pbr.teak_veneer.roughnessMap, 1.8, 1.0),
    roughness: 0.36,
    metalness: 0.02,
    clearcoat: 0.35,
    clearcoatRoughness: 0.28,
    envMapIntensity: 1.1,
  });

  // Glossy marble kitchen counter & bath vanities
  const kitchenCounter = new THREE.MeshPhysicalMaterial({
    color: 0xf4f2ee,
    map: cloneTex(pbr.marble_01.map, 2.2, 0.8),
    normalMap: cloneTex(pbr.marble_01.normalMap, 2.2, 0.8),
    normalScale: new THREE.Vector2(0.16, 0.16),
    roughnessMap: cloneTex(pbr.marble_01.roughnessMap, 2.2, 0.8),
    roughness: 0.12,
    metalness: 0.02,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    reflectivity: 1.0,
    envMapIntensity: 1.5,
  });

  const marbleWhite = new THREE.MeshPhysicalMaterial({
    color: 0xf6f4f0,
    map: cloneTex(pbr.marble_01.map, 1, 1),
    normalMap: cloneTex(pbr.marble_01.normalMap, 1, 1),
    normalScale: new THREE.Vector2(0.12, 0.12),
    roughness: 0.14,
    clearcoat: 0.9,
    clearcoatRoughness: 0.07,
    envMapIntensity: 1.4,
  });

  const makeFabricMat = (hex, sheenHex, rx = 3, ry = 3, sheen = 0.85, roughness = 0.9) =>
    new THREE.MeshPhysicalMaterial({
      color: hex,
      map: cloneTex(pbr.rough_linen.map, rx, ry),
      normalMap: cloneTex(pbr.rough_linen.normalMap, rx, ry),
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughnessMap: cloneTex(pbr.rough_linen.roughnessMap, rx, ry),
      roughness,
      metalness: 0.0,
      sheen,
      sheenRoughness: 0.5,
      sheenColor: new THREE.Color(sheenHex),
      envMapIntensity: 0.72,
    });

  // Real reflective architectural glass
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0xcbe8f4,
    roughness: 0.04,
    metalness: 0.12,
    ior: 1.5,
    reflectivity: 1.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    transparent: true,
    opacity: 0.28,
    envMapIntensity: 2.1,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const frostedGlass = new THREE.MeshPhysicalMaterial({
    color: 0xe3eef2,
    roughness: 0.48,
    metalness: 0.04,
    ior: 1.48,
    transparent: true,
    opacity: 0.62,
    envMapIntensity: 1.05,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const showerGlass = new THREE.MeshPhysicalMaterial({
    color: 0xc4e4ee,
    roughness: 0.05,
    metalness: 0.08,
    ior: 1.5,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    transparent: true,
    opacity: 0.26,
    envMapIntensity: 1.85,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  // Pleated sheer-linen curtains
  const curtainSheer = new THREE.MeshPhysicalMaterial({
    color: 0xf6f1e8,
    map: cloneTex(pbr.rough_linen.map, 2, 4),
    normalMap: cloneTex(pbr.rough_linen.normalMap, 2, 4),
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughness: 0.88,
    metalness: 0.0,
    sheen: 0.85,
    sheenRoughness: 0.55,
    sheenColor: new THREE.Color(0xffffff),
    transparent: true,
    opacity: 0.84,
    side: THREE.DoubleSide,
  });

  const oakLight = new THREE.MeshStandardMaterial({
    color: 0xd2b18c,
    map: cloneTex(pbr.teak_veneer.map, 1, 1),
    normalMap: cloneTex(pbr.teak_veneer.normalMap, 1, 1),
    normalScale: new THREE.Vector2(0.4, 0.4),
    roughness: 0.46,
    metalness: 0.02,
  });

  const walnutDark = new THREE.MeshStandardMaterial({
    color: 0x75533a,
    map: cloneTex(pbr.american_walnut_veneer.map, 1, 1),
    normalMap: cloneTex(pbr.american_walnut_veneer.normalMap, 1, 1),
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughness: 0.44,
    metalness: 0.03,
  });

  // Shared contact-shadow & sunlight-patch materials
  const contactShadow = new THREE.MeshBasicMaterial({
    map: makeContactShadowTexture(),
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });

  const sunPatch = new THREE.MeshBasicMaterial({
    map: makeSunPatchTexture(),
    transparent: true,
    opacity: 0.55,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  // Emissive warm ceiling lamp fixture (brightens automatically at evening/night!)
  const ceilingFixtureGlow = new THREE.MeshStandardMaterial({
    color: 0xfff8e8,
    emissive: 0xffd592,
    emissiveIntensity: 0.0,
    roughness: 0.4,
  });

  // Asian Paints TV wall materials (warm sand/beige plaster backing, warm LED cove glow, greenery)
  const tvFeatureWall = new THREE.MeshStandardMaterial({
    color: 0xede2d3,
    map: cloneTex(pbr.white_plaster_02.map, 2, 2),
    normalMap: cloneTex(pbr.white_plaster_02.normalMap, 2, 2),
    normalScale: new THREE.Vector2(0.18, 0.18),
    roughness: 0.9,
  });
  const tvLedGlow = new THREE.MeshStandardMaterial({
    color: 0xffe4ad,
    emissive: 0xffc66d,
    emissiveIntensity: 1.85,
    roughness: 0.3,
  });
  const tvConsoleMatte = new THREE.MeshPhysicalMaterial({
    color: 0xd5cbc0,
    roughness: 0.48,
    metalness: 0.02,
    clearcoat: 0.15,
    clearcoatRoughness: 0.4,
  });
  const bookCream = new THREE.MeshStandardMaterial({ color: 0xf1ece3, roughness: 0.85 });
  const bookSlate = new THREE.MeshStandardMaterial({ color: 0x5c646d, roughness: 0.85 });
  const bookSand = new THREE.MeshStandardMaterial({ color: 0xcabca8, roughness: 0.85 });
  const leafDark = new THREE.MeshStandardMaterial({ color: 0x3b6334, roughness: 0.68 });
  const leafMid = new THREE.MeshStandardMaterial({ color: 0x4f7f3c, roughness: 0.66 });
  const leafBright = new THREE.MeshStandardMaterial({ color: 0x6ea04c, roughness: 0.64 });
  const soilDark = new THREE.MeshStandardMaterial({ color: 0x493728, roughness: 0.98 });
  const treeBark = new THREE.MeshStandardMaterial({ color: 0x5d4532, roughness: 0.94 });
  const compoundWallMat = new THREE.MeshStandardMaterial({
    color: 0xe7dfd2,
    map: cloneTex(pbr.beige_wall_001.map, 4, 1),
    normalMap: cloneTex(pbr.beige_wall_001.normalMap, 4, 1),
    normalScale: new THREE.Vector2(0.4, 0.4),
    roughness: 0.92,
  });
  const compoundCapMat = new THREE.MeshStandardMaterial({ color: 0x6e6a62, roughness: 0.72 });
  const gateMetalMat = new THREE.MeshStandardMaterial({ color: 0x262b32, roughness: 0.35, metalness: 0.82 });
  const flowerCoral = new THREE.MeshStandardMaterial({ color: 0xd86b5c, roughness: 0.75 });
  const flowerWhite = new THREE.MeshStandardMaterial({ color: 0xf4f0e8, roughness: 0.78 });
  const flowerYellow = new THREE.MeshStandardMaterial({ color: 0xe6be53, roughness: 0.76 });

  return {
    pbr,
    manifest,
    wallInterior,
    wallExterior,
    wallCutCap: new THREE.MeshStandardMaterial({ color: 0x2b323b, roughness: 0.72, metalness: 0.06 }),
    parapetCap: new THREE.MeshStandardMaterial({
      color: 0x868178,
      map: cloneTex(pbr.concrete_pavement.map, 3, 0.5),
      normalMap: cloneTex(pbr.concrete_pavement.normalMap, 3, 0.5),
      normalScale: new THREE.Vector2(0.3, 0.3),
      roughness: 0.72,
    }),
    slabSide: new THREE.MeshStandardMaterial({
      color: 0xdcd5c9,
      map: cloneTex(pbr.beige_wall_001.map, 3, 0.3),
      roughness: 0.88,
    }),
    slabUnderside: new THREE.MeshStandardMaterial({ color: 0xe6e1d7, roughness: 0.92 }),
    basePlinth: new THREE.MeshStandardMaterial({ color: 0x5c5b57, roughness: 0.86, metalness: 0.02 }),
    baseboard: new THREE.MeshStandardMaterial({ color: 0x6c523c, roughness: 0.54, metalness: 0.02 }),

    doorFrame,
    doorLeaf,
    mainDoorLeaf,
    diningWoodTop,
    winFrame: new THREE.MeshStandardMaterial({ color: 0x2c3138, roughness: 0.32, metalness: 0.58, envMapIntensity: 1.25 }),
    winSill: new THREE.MeshStandardMaterial({ color: 0xe6e0d6, roughness: 0.54, metalness: 0.02 }),
    glass,
    frostedGlass,
    showerGlass,
    curtainSheer,
    swingArc: new THREE.LineBasicMaterial({ color: 0x3f4b5c, transparent: true, opacity: 0.34 }),
    swingArcDoor: new THREE.LineBasicMaterial({ color: 0x24574a, transparent: true, opacity: 0.45 }),

    stairTread: new THREE.MeshStandardMaterial({
      color: 0xd4b58f,
      map: cloneTex(pbr.laminate_floor_02.map, 1.5, 0.5),
      normalMap: cloneTex(pbr.laminate_floor_02.normalMap, 1.5, 0.5),
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap: cloneTex(pbr.laminate_floor_02.roughnessMap, 1.5, 0.5),
      roughness: 0.5,
      metalness: 0.02,
    }),
    stairRiser: wallInterior,
    darkMetal: new THREE.MeshStandardMaterial({ color: 0x22262c, roughness: 0.32, metalness: 0.8, envMapIntensity: 1.2 }),
    brushedBrass: new THREE.MeshStandardMaterial({ color: 0xcba158, roughness: 0.26, metalness: 0.9, envMapIntensity: 1.35 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xe0e5ea, roughness: 0.12, metalness: 0.96, envMapIntensity: 1.55 }),
    stainless: new THREE.MeshStandardMaterial({ color: 0xcbd1d7, roughness: 0.24, metalness: 0.9, envMapIntensity: 1.4 }),

    oakLight,
    walnutDark,
    cabinetWhite: new THREE.MeshPhysicalMaterial({
      color: 0xf4f2ed,
      roughness: 0.34,
      metalness: 0.02,
      clearcoat: 0.35,
      clearcoatRoughness: 0.28,
    }),
    cabinetSage: new THREE.MeshPhysicalMaterial({
      color: 0x8ea195,
      roughness: 0.38,
      metalness: 0.03,
      clearcoat: 0.28,
      clearcoatRoughness: 0.32,
    }),
    cabinetGreige: new THREE.MeshStandardMaterial({ color: 0xc0b7a8, roughness: 0.46, metalness: 0.03 }),
    kitchenCounter,
    marbleWhite,
    backsplashTile: new THREE.MeshPhysicalMaterial({
      color: 0xf0ece5,
      roughness: 0.22,
      clearcoat: 0.65,
      clearcoatRoughness: 0.18,
    }),

    linenWhite: makeFabricMat(0xf8f6f2, 0xffffff, 2, 2, 0.78, 0.88),
    duvetBlue: makeFabricMat(0x7c93a3, 0xcad8e2, 3, 3, 0.88, 0.88),
    duvetSage: makeFabricMat(0x889e8c, 0xc9d6cb, 3, 3, 0.88, 0.88),
    duvetSand: makeFabricMat(0xc8b499, 0xe8ddce, 3, 3, 0.88, 0.88),
    cushionMustard: makeFabricMat(0xc89a4d, 0xf0cf8d, 1.5, 1.5, 0.92, 0.86),
    cushionTerracotta: makeFabricMat(0xb66a52, 0xe4aa94, 1.5, 1.5, 0.92, 0.86),
    headboardCharcoal: makeFabricMat(0x4f5862, 0x9aa4ae, 2, 1.5, 0.88, 0.88),
    headboardTaupe: makeFabricMat(0x9a8876, 0xd4c8bb, 2, 1.5, 0.88, 0.88),
    rugLiving: makeFabricMat(0xdcd4c6, 0xf3eee6, 4.5, 3.5, 0.72, 0.96),
    rugBorder: makeFabricMat(0x8d8273, 0xcac0b3, 6, 1.5, 0.65, 0.95),
    rugBed: makeFabricMat(0xded9cf, 0xf5f2ec, 4, 3, 0.68, 0.96),
    rugRunner: makeFabricMat(0x94a29c, 0xd2dad7, 4, 1.5, 0.7, 0.96),
    rugOutdoor: makeFabricMat(0xc9c0b0, 0xe8e2d8, 4.5, 3.5, 0.6, 0.96),

    ceramic: new THREE.MeshPhysicalMaterial({
      color: 0xfafaf8,
      roughness: 0.11,
      metalness: 0.02,
      clearcoat: 0.92,
      clearcoatRoughness: 0.07,
      envMapIntensity: 1.4,
    }),
    mirror: new THREE.MeshStandardMaterial({ color: 0xe6eef4, roughness: 0.03, metalness: 0.96, envMapIntensity: 1.7 }),
    tvScreen: new THREE.MeshPhysicalMaterial({
      color: 0x111418,
      roughness: 0.09,
      metalness: 0.32,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      envMapIntensity: 1.45,
    }),
    cooktop: new THREE.MeshPhysicalMaterial({
      color: 0x121417,
      roughness: 0.07,
      metalness: 0.38,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
    }),
    drainGrate: new THREE.MeshStandardMaterial({ color: 0x737980, roughness: 0.38, metalness: 0.72 }),
    lampShade: new THREE.MeshStandardMaterial({
      color: 0xfbf4e4,
      emissive: 0xffdfab,
      emissiveIntensity: 0.5,
      roughness: 0.78,
    }),
    washerDoor: new THREE.MeshPhysicalMaterial({
      color: 0x262d36,
      roughness: 0.12,
      metalness: 0.35,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
    }),

    carBody: new THREE.MeshPhysicalMaterial({
      color: 0x9aa4ae,
      roughness: 0.22,
      metalness: 0.74,
      clearcoat: 1.0,
      clearcoatRoughness: 0.07,
      envMapIntensity: 1.5,
    }),
    carGlass: new THREE.MeshPhysicalMaterial({
      color: 0x1d2833,
      roughness: 0.08,
      metalness: 0.42,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      envMapIntensity: 1.65,
    }),
    carTire: new THREE.MeshStandardMaterial({ color: 0x202225, roughness: 0.9, metalness: 0.0 }),
    carLight: new THREE.MeshStandardMaterial({ color: 0xf6f8fa, emissive: 0xfff6dd, emissiveIntensity: 0.35, roughness: 0.15 }),
    carTail: new THREE.MeshStandardMaterial({ color: 0xb82b2b, roughness: 0.22, metalness: 0.2 }),

    curb: new THREE.MeshStandardMaterial({ color: 0xd0ccc3, roughness: 0.88 }),
    roadMark: new THREE.MeshStandardMaterial({ color: 0xf4f1e8, roughness: 0.84 }),
    stepStone: new THREE.MeshStandardMaterial({
      color: 0xc2bcb1,
      map: cloneTex(pbr.concrete_pavement.map, 2, 1.2),
      normalMap: cloneTex(pbr.concrete_pavement.normalMap, 2, 1.2),
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 0.86,
    }),
    setbackLine: new THREE.LineDashedMaterial({ color: 0xd64545, dashSize: 0.9, gapSize: 0.55, transparent: true, opacity: 0.78 }),

    contactShadow,
    sunPatch,
    ceilingFixtureGlow,
    tvFeatureWall,
    tvLedGlow,
    tvConsoleMatte,
    bookCream,
    bookSlate,
    bookSand,
    leafDark,
    leafMid,
    leafBright,
    soilDark,
    treeBark,
    compoundWallMat,
    compoundCapMat,
    gateMetalMat,
    flowerCoral,
    flowerWhite,
    flowerYellow,
  };
}

/**
 * Returns a physically textured floor material scaled accurately in feet (color + normal + roughness maps).
 */
export function makeScaledFloorMaterial(pbrSet, widthFt, depthFt, tileSpanFt, roughness = 0.62, metalness = 0.02, normalStrength = 0.55, tintHex = 0xffffff) {
  const rx = Math.max(0.5, widthFt / tileSpanFt);
  const ry = Math.max(0.5, depthFt / tileSpanFt);
  return new THREE.MeshStandardMaterial({
    color: tintHex,
    map: cloneTex(pbrSet.map, rx, ry),
    normalMap: cloneTex(pbrSet.normalMap, rx, ry),
    normalScale: new THREE.Vector2(normalStrength, normalStrength),
    roughnessMap: cloneTex(pbrSet.roughnessMap, rx, ry),
    roughness,
    metalness,
    envMapIntensity: 1.0,
  });
}

/**
 * Returns a per-floor clone of a material wired to its horizontal cutaway clipping plane.
 */
export function cloneWithClipPlane(mat, clipPlane) {
  const c = mat.clone();
  c.clippingPlanes = [clipPlane];
  c.clipShadows = true;
  c.side = THREE.DoubleSide;
  return c;
}
