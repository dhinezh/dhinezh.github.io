import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const M_TO_FT = 3.28084;

const FABRIC_MODELS = new Set([
  'sofa_03',
  'sofa_02',
  'modern_arm_chair_01',
  'mid_century_lounge_chair',
]);

const BOTANICAL_MODELS = new Set([
  'fern_02',
  'anthurium_botany_01',
  'calathea_orbifolia_01',
  'pachira_aquatica_01',
  'potted_plant_01',
  'potted_plant_02',
  'potted_plant_04',
  'shrub_04',
  'shrub_02',
  'shrub_sorrel_01',
  'periwinkle_plant',
  'flower_gazania',
  'othonna_cerarioides',
]);

// Poly Haven botanical GLTFs often pack 4-11 specimens side-by-side on a multi-meter grid.
// Keep ONLY one clean centered specimen per asset so plants never span across walls or outside plots!
const SINGLE_SPECIMEN_KEEP = {
  pachira_aquatica_01: ['pachira_aquatica_01_bark_b', 'pachira_aquatica_01_leaves_b'],
  othonna_cerarioides: ['othonna_cerarioides_b'],
  shrub_02: ['shrub_02_b'],
  shrub_sorrel_01: ['shrub_sorrel_01_c'],
  fern_02: ['fern_02_b'],
  anthurium_botany_01: ['anthurium_botany_01_b'],
  calathea_orbifolia_01: ['calathea_orbifolia_01_b'],
  flower_gazania: ['flower_gazania_b_LOD0'],
  periwinkle_plant: ['periwinkle_plant_03_LOD0'],
};

function isolateSingleSpecimen(id, scene) {
  const keepNames = SINGLE_SPECIMEN_KEEP[id];
  if (!keepNames) return;
  const keepSet = new Set(keepNames);
  const toRemove = [];
  scene.children.forEach((child) => {
    // Check child name or whether any descendant matches keepSet
    let matches = keepSet.has(child.name);
    if (!matches) {
      child.traverse((d) => {
        if (keepSet.has(d.name)) matches = true;
      });
    }
    if (!matches) toRemove.push(child);
  });
  toRemove.forEach((ch) => scene.remove(ch));
}

function upgradeToSheenFabric(mesh, tintHex = null, sheenHex = 0xe9e2d8, sheenIntensity = 0.82) {
  const old = mesh.material;
  if (!old || Array.isArray(old)) return;
  const mat = new THREE.MeshPhysicalMaterial({
    name: old.name,
    color: tintHex ? new THREE.Color(tintHex) : old.color?.clone() ?? new THREE.Color(0xffffff),
    map: old.map ?? null,
    normalMap: old.normalMap ?? null,
    normalScale: old.normalScale ? old.normalScale.clone() : new THREE.Vector2(0.8, 0.8),
    roughnessMap: old.roughnessMap ?? null,
    roughness: Math.max(0.72, old.roughness ?? 0.9),
    metalness: 0.0,
    sheen: sheenIntensity,
    sheenRoughness: 0.55,
    sheenColor: new THREE.Color(sheenHex),
    envMapIntensity: 0.78,
  });
  mesh.material = mat;
}

/**
 * Loads all CC0 Poly Haven GLTF models listed in manifest.models.
 */
export async function loadPolyHavenModels(manifest, renderer, onProgress, maxAnisoCap = null) {
  const loader = new GLTFLoader();
  const isCoarseOrSmall = typeof window !== 'undefined'
    && (window.matchMedia?.('(pointer: coarse)').matches || window.innerWidth <= 768);
  const cap = maxAnisoCap ?? (isCoarseOrSmall ? 4 : 8);
  const maxAniso = Math.min(cap, renderer.capabilities.getMaxAnisotropy());
  const entries = Object.entries(manifest.models);
  const models = {};
  let loaded = 0;

  await Promise.all(
    entries.map(async ([id, url]) => {
      const gltf = await loader.loadAsync(url);
      const scene = gltf.scene;
      isolateSingleSpecimen(id, scene);
      scene.traverse((child) => {
        if (!child.isMesh) return;
        child.castShadow = true;
        child.receiveShadow = true;
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        mats.forEach((m) => {
          if (!m) return;
          if (m.map) m.map.anisotropy = maxAniso;
          if (m.normalMap) m.normalMap.anisotropy = maxAniso;
          if (m.roughnessMap) m.roughnessMap.anisotropy = maxAniso;
          if (m.metalnessMap) m.metalnessMap.anisotropy = maxAniso;
          // Crisp alpha-cutout leaves so botanical foliage casts real leaf shadows & plays cleanly with GTAO
          if (BOTANICAL_MODELS.has(id)) {
            const nm = (m.name || '').toLowerCase();
            const isLeafy = nm.includes('leaf') || nm.includes('leaves') || nm.includes('fern')
              || nm.includes('shrub') || nm.includes('anthurium') || nm.includes('calathea')
              || nm.includes('periwinkle') || nm.includes('gazania') || m.transparent || m.alphaTest > 0;
            if (isLeafy && !nm.includes('pot') && !nm.includes('bark')) {
              m.alphaTest = Math.max(m.alphaTest || 0, 0.38);
              m.transparent = false;
              m.depthWrite = true;
              m.side = THREE.DoubleSide;
              m.needsUpdate = true;
            }
          }
        });
        if (FABRIC_MODELS.has(id)) {
          const matName = (child.material?.name || '').toLowerCase();
          if (id === 'sofa_03') {
            upgradeToSheenFabric(child, null, 0xe8e2d8, 0.85);
          } else if (id === 'sofa_02') {
            upgradeToSheenFabric(child, null, 0xeee8df, 0.78);
          } else if (id === 'modern_arm_chair_01' && !matName.includes('wood') && !matName.includes('leg')) {
            upgradeToSheenFabric(child, null, 0xe8e0d6, 0.72);
          } else if (id === 'mid_century_lounge_chair' && !matName.includes('wood')) {
            upgradeToSheenFabric(child, null, 0xeee5d8, 0.68);
          }
        }
      });
      models[id] = scene;
      loaded++;
      onProgress?.(loaded, entries.length, id);
    })
  );

  return models;
}

/**
 * Clones a loaded GLTF template (in meters), converts to feet, applies optional exact target dimensions
 * (targetW/targetH/targetD) or uniform scaleFactor, rotates around Y, centers XZ at plan (x, d),
 * and grounds Box3.min.y EXACTLY to y = floorY (zero floating, zero sinking!).
 */
export function placeModel(parent, template, opts) {
  const {
    x,
    d,
    floorY = 0,
    rotX = 0,
    rotY = 0,
    rotZ = 0,
    scale = 1.0,
    targetW = null,
    targetH = null,
    targetD = null,
    tintHex = null,
    sheen = null,
  } = opts;

  const wrapper = new THREE.Group();
  const clone = template.clone(true);

  if (tintHex !== null || sheen !== null) {
    clone.traverse((child) => {
      if (!child.isMesh || !child.material) return;
      const m = child.material.clone();
      if (tintHex !== null) m.color.setHex(tintHex);
      if (sheen !== null && m.isMeshPhysicalMaterial) m.sheen = sheen;
      child.material = m;
    });
  }

  // Convert native meters -> feet
  clone.scale.setScalar(M_TO_FT * scale);
  clone.updateMatrixWorld(true);

  // Measure native oriented bbox before rotation
  if (targetW !== null || targetH !== null || targetD !== null) {
    const rawBox = new THREE.Box3().setFromObject(clone);
    const size = rawBox.getSize(new THREE.Vector3());
    const sx = targetW !== null && size.x > 1e-4 ? targetW / size.x : null;
    const sy = targetH !== null && size.y > 1e-4 ? targetH / size.y : null;
    const sz = targetD !== null && size.z > 1e-4 ? targetD / size.z : null;
    const fallback = sy ?? sx ?? sz ?? 1;
    clone.scale.multiply(new THREE.Vector3(sx ?? fallback, sy ?? fallback, sz ?? fallback));
    clone.updateMatrixWorld(true);
  }

  clone.rotation.set(rotX, rotY, rotZ);
  clone.updateMatrixWorld(true);

  // Re-measure final world bbox inside wrapper so min.y sits EXACTLY at 0 and XZ is centered!
  const b = new THREE.Box3().setFromObject(clone);
  const center = b.getCenter(new THREE.Vector3());
  clone.position.set(-center.x, -b.min.y, -center.z);

  wrapper.position.set(x, floorY, -d);
  wrapper.add(clone);
  parent.add(wrapper);
  return wrapper;
}
