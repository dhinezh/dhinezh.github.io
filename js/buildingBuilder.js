import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { ARCH, PLOT_DATA } from './planData.js';
import { makeScaledFloorMaterial, cloneWithClipPlane } from './materials.js';
import { buildDimensionLines } from './dimensions.js';
import { placeModel } from './modelLoader.js';

const FLOOR_TEX_MAP = {
  // Real wooden floors in bedrooms, living, dining, lobby & stairs
  oak: { key: 'laminate_floor_02', roughness: 0.48, metalness: 0.02, normal: 0.48, tint: 0xf4eee4 },
  living: { key: 'laminate_floor_02', roughness: 0.42, metalness: 0.02, normal: 0.44, tint: 0xf8f3ea },
  walnut: { key: 'wood_floor', roughness: 0.48, metalness: 0.02, normal: 0.52, tint: 0xeee5d8 },
  stair: { key: 'laminate_floor_02', roughness: 0.52, metalness: 0.02, normal: 0.44, tint: 0xf2ebe0 },
  // Matte-satin tiles in kitchen & bathrooms
  kitchen: { key: 'floor_tiles_06', roughness: 0.68, metalness: 0.02, normal: 0.42, tint: 0xf5f2ec },
  bath: { key: 'stone_tiles_02', roughness: 0.72, metalness: 0.02, normal: 0.46, tint: 0xe4ecef },
  bathWarm: { key: 'terrazzo_tiles', roughness: 0.68, metalness: 0.02, normal: 0.34, tint: 0xf2ece3 },
  // Exterior pavers
  portico: { key: 'concrete_pavement', roughness: 0.86, metalness: 0.02, normal: 0.58, tint: 0xc9c9c6 },
  terrace: { key: 'square_concrete_pavers', roughness: 0.84, metalness: 0.02, normal: 0.52, tint: 0xe9e1d5 },
};

// Windows that receive pleated sheer curtains (framed neatly on both sides)
const CURTAIN_WINDOWS = {
  ground: [
    { wall: 'h', d: 0.75, start: 20.083, end: 26.083, side: 1 },   // W2 Living front
    { wall: 'v', x: 0.75, start: 16.75, end: 19.75, side: 1 },     // W4 Dining smaller window (clear of door!)
    { wall: 'v', x: 0.75, start: 22.775, end: 26.775, side: 1 },   // W5 M.Bed west
    { wall: 'h', d: 33.0, start: 11.75, end: 15.75, side: -1 },    // W6 M.Bed north
    { wall: 'v', x: 28.5, start: 12.937, end: 18.937, side: -1 },  // W8 Living east
  ],
  first: [
    { wall: 'v', x: 0.75, start: 6.875, end: 10.875, side: 1 },    // W3 Front M.Bed west
    { wall: 'v', x: 11.75, start: 6.875, end: 10.875, side: -1 },  // W5 Front M.Bed east
    { wall: 'v', x: 0.75, start: 22.775, end: 26.775, side: 1 },   // W4 Rear M.Bed west
    { wall: 'h', d: 33.0, start: 11.75, end: 15.75, side: -1 },    // W1 Rear M.Bed north
  ],
};

// Soft sunlit floor glow patches inside south/west/east windows
const SUN_PATCHES = {
  ground: [
    { x: 23.08, d: 3.3, w: 6.4, len: 5.2, rotY: 0 },               // W2 Living
    { x: 9.88, d: 2.5, w: 3.4, len: 3.6, rotY: 0 },                // W1 Kitchen
    { x: 3.0, d: 13.75, w: 3.2, len: 4.0, rotY: Math.PI / 2 },     // Dining door
    { x: 3.0, d: 18.25, w: 3.2, len: 4.2, rotY: Math.PI / 2 },     // W4 Dining window
    { x: 3.1, d: 24.78, w: 4.3, len: 4.6, rotY: Math.PI / 2 },     // W5 M.Bed
    { x: 26.0, d: 15.94, w: 6.2, len: 4.8, rotY: -Math.PI / 2 },   // W8 Living portico
  ],
  first: [
    { x: 3.0, d: 8.88, w: 4.2, len: 4.2, rotY: Math.PI / 2 },      // W3 Front M.Bed west
    { x: 9.5, d: 8.88, w: 4.2, len: 4.2, rotY: -Math.PI / 2 },     // W5 Front M.Bed east
    { x: 3.1, d: 24.78, w: 4.3, len: 4.6, rotY: Math.PI / 2 },     // W4 Rear M.Bed west
    { x: 25.33, d: 18.8, w: 3.4, len: 3.0, rotY: 0 },              // W6 Lobby terrace
  ],
};

// Interior ceiling night lights (warm soft downward glow when evening/night)
const NIGHT_LIGHTS = {
  ground: [
    [6.2, 5.8],    // Kitchen
    [6.2, 16.0],   // Dining
    [20.4, 11.2],  // Living
    [8.4, 27.6],   // M.Bed
    [19.1, 27.5],  // Bath 1
    [34.2, 12.0],  // Portico
    [35.4, 30.8],  // Bath 2
  ],
  first: [
    [6.2, 13.4],   // Front M.Bed
    [8.4, 27.6],   // Rear M.Bed
    [19.4, 19.25], // Lobby
    [19.1, 27.5],  // Rear Bath
    [6.2, 3.0],    // Front Bath
  ],
};

function makeBoxMesh(sx, sy, sz, mat, x, y, z, castShadow = true, receiveShadow = true) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  return mesh;
}

function addWallBlock(group, x1, x2, d1, d2, y1, y2, matSide, matTop, hasCap = true) {
  const sx = x2 - x1;
  const sy = y2 - y1;
  const sz = d2 - d1;
  if (sx <= 1e-4 || sy <= 1e-4 || sz <= 1e-4) return;
  const mats = [matSide, matSide, hasCap ? matTop : matSide, matSide, matSide, matSide];
  group.add(makeBoxMesh(sx, sy, sz, mats, (x1 + x2) / 2, (y1 + y2) / 2, -(d1 + d2) / 2, true, true));
}

function addSkirtingStrip(group, isH, a, b, faceCoord, dir, mat) {
  const len = b - a;
  if (len <= 0.1) return;
  const h = 0.36;
  const t = 0.045;
  if (isH) {
    group.add(makeBoxMesh(len, h, t, mat, (a + b) / 2, h / 2 + 0.012, -(faceCoord + dir * (t / 2)), false, true));
  } else {
    group.add(makeBoxMesh(t, h, len, mat, faceCoord + dir * (t / 2), h / 2 + 0.012, -(a + b) / 2, false, true));
  }
}

function buildDoor(group, wall, op, cmats) {
  const isH = wall.orientation === 'h';
  const w = op.end - op.start;
  const h = op.height;
  const thick = wall.t2 - wall.t1;
  const isMain = op.type === 'mainDoor';
  const frameMat = isMain ? cmats.mainDoorLeaf : cmats.doorFrame;
  const leafMat = isMain ? cmats.mainDoorLeaf : cmats.doorLeaf;
  const frameThick = 0.14;
  const frameDepth = thick + 0.04;
  const leafThick = isMain ? 0.16 : 0.12;
  const openRad = THREE.MathUtils.degToRad(op.openDeg ?? 40);
  const u = op.hinge === 'start' ? 1 : -1;
  const swingDir = op.swingDir ?? 1;

  if (isH) {
    const zMid = -(wall.t1 + wall.t2) / 2;
    group.add(makeBoxMesh(frameThick, h, frameDepth, frameMat, op.start + frameThick / 2, h / 2, zMid));
    group.add(makeBoxMesh(frameThick, h, frameDepth, frameMat, op.end - frameThick / 2, h / 2, zMid));
    group.add(makeBoxMesh(w, frameThick, frameDepth, frameMat, (op.start + op.end) / 2, h - frameThick / 2, zMid));
    group.add(makeBoxMesh(w, 0.04, frameDepth, cmats.winSill, (op.start + op.end) / 2, 0.02, zMid, false, true));

    const leafW = w - frameThick * 2;
    const leafH = h - frameThick - 0.03;
    const hingeX = op.hinge === 'start' ? op.start + frameThick : op.end - frameThick;
    const hingeD = swingDir === 1 ? wall.t2 : wall.t1;
    const hingeZ = -hingeD;

    const pivot = new THREE.Group();
    pivot.position.set(hingeX, 0.03, hingeZ);
    pivot.rotation.y = u * swingDir * openRad;
    pivot.add(makeBoxMesh(leafW, leafH, leafThick, leafMat, (u * leafW) / 2, leafH / 2, -swingDir * (leafThick / 2)));
    pivot.add(makeBoxMesh(0.28, 0.06, leafThick + 0.22, isMain ? cmats.brushedBrass : cmats.darkMetal, u * (leafW - 0.28), 3.1, -swingDir * (leafThick / 2), false, false));
    group.add(pivot);

    const pts = [];
    for (let i = 0; i <= 22; i++) {
      const t = (i / 22) * (Math.PI / 2);
      pts.push(new THREE.Vector3(hingeX + u * leafW * Math.cos(t), 0.025, hingeZ - swingDir * leafW * Math.sin(t)));
    }
    group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), cmats.swingArcDoor));
    group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(hingeX, 0.025, hingeZ),
      new THREE.Vector3(hingeX, 0.025, hingeZ - swingDir * leafW),
    ]), cmats.swingArc));
  } else {
    const xMid = (wall.t1 + wall.t2) / 2;
    group.add(makeBoxMesh(frameDepth, h, frameThick, frameMat, xMid, h / 2, -(op.start + frameThick / 2)));
    group.add(makeBoxMesh(frameDepth, h, frameThick, frameMat, xMid, h / 2, -(op.end - frameThick / 2)));
    group.add(makeBoxMesh(frameDepth, frameThick, w, frameMat, xMid, h - frameThick / 2, -(op.start + op.end) / 2));
    group.add(makeBoxMesh(frameDepth, 0.04, w, cmats.winSill, xMid, 0.02, -(op.start + op.end) / 2, false, true));

    const leafW = w - frameThick * 2;
    const leafH = h - frameThick - 0.03;
    const hingeD = op.hinge === 'start' ? op.start + frameThick : op.end - frameThick;
    const hingeZ = -hingeD;
    const hingeX = swingDir === 1 ? wall.t2 : wall.t1;

    const pivot = new THREE.Group();
    pivot.position.set(hingeX, 0.03, hingeZ);
    pivot.rotation.y = -u * swingDir * openRad;
    pivot.add(makeBoxMesh(leafThick, leafH, leafW, leafMat, swingDir * (leafThick / 2), leafH / 2, -(u * leafW) / 2));

    if (isMain) {
      pivot.add(makeBoxMesh(leafThick + 0.03, leafH * 0.72, 0.06, cmats.brushedBrass, swingDir * (leafThick / 2), leafH * 0.5, -(u * leafW) * 0.35, false, false));
      pivot.add(makeBoxMesh(leafThick + 0.015, leafH * 0.36, leafW * 0.72, cmats.doorFrame, swingDir * (leafThick / 2), leafH * 0.25, -(u * leafW) / 2, false, true));
      pivot.add(makeBoxMesh(leafThick + 0.015, leafH * 0.36, leafW * 0.72, cmats.doorFrame, swingDir * (leafThick / 2), leafH * 0.72, -(u * leafW) / 2, false, true));
    }

    pivot.add(makeBoxMesh(leafThick + 0.22, 0.06, 0.28, isMain ? cmats.brushedBrass : cmats.darkMetal, swingDir * (leafThick / 2), 3.1, -u * (leafW - 0.28), false, false));
    group.add(pivot);

    const pts = [];
    for (let i = 0; i <= 22; i++) {
      const t = (i / 22) * (Math.PI / 2);
      pts.push(new THREE.Vector3(hingeX + swingDir * leafW * Math.sin(t), 0.025, hingeZ - u * leafW * Math.cos(t)));
    }
    group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), cmats.swingArcDoor));
    group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(hingeX, 0.025, hingeZ),
      new THREE.Vector3(hingeX + swingDir * leafW, 0.025, hingeZ),
    ]), cmats.swingArc));
  }
}

function buildWindowOrVent(group, wall, op, cmats) {
  const isH = wall.orientation === 'h';
  const w = op.end - op.start;
  const h = op.height;
  const y0 = op.sill;
  const thick = wall.t2 - wall.t1;
  const isVent = op.type === 'vent';
  const isSidelight = op.type === 'sidelight';
  const frameBar = isVent ? 0.1 : 0.12;
  const frameDepth = isVent ? thick * 0.65 : 0.26;
  const extSide = op.extSide ?? 1;
  const glassMat = isVent || isSidelight ? cmats.frostedGlass : cmats.glass;
  const panes = isVent ? 1 : w >= 5.0 ? 3 : w >= 3.0 ? 2 : 1;

  if (isH) {
    const zMid = -(wall.t1 + wall.t2) / 2;
    const xMid = (op.start + op.end) / 2;
    group.add(makeBoxMesh(w, frameBar, frameDepth, cmats.winFrame, xMid, y0 + frameBar / 2, zMid));
    group.add(makeBoxMesh(w, frameBar, frameDepth, cmats.winFrame, xMid, y0 + h - frameBar / 2, zMid));
    group.add(makeBoxMesh(frameBar, h, frameDepth, cmats.winFrame, op.start + frameBar / 2, y0 + h / 2, zMid));
    group.add(makeBoxMesh(frameBar, h, frameDepth, cmats.winFrame, op.end - frameBar / 2, y0 + h / 2, zMid));
    for (let i = 1; i < panes; i++) {
      group.add(makeBoxMesh(0.08, h - frameBar * 2, frameDepth * 0.85, cmats.winFrame, op.start + (w * i) / panes, y0 + h / 2, zMid));
    }
    if (isVent) {
      for (let i = 1; i <= 4; i++) {
        const slat = makeBoxMesh(w - frameBar * 2, 0.04, frameDepth * 0.72, cmats.frostedGlass, xMid, y0 + (h * i) / 5, zMid, false, false);
        slat.rotation.x = Math.PI * 0.16;
        group.add(slat);
      }
    } else {
      group.add(makeBoxMesh(w - frameBar * 2, h - frameBar * 2, 0.04, glassMat, xMid, y0 + h / 2, zMid, false, false));
    }
    group.add(makeBoxMesh(w + 0.25, 0.14, 0.26, cmats.winSill, xMid, y0 - 0.04, zMid - extSide * (thick / 2 + 0.04)));
  } else {
    const xMid = (wall.t1 + wall.t2) / 2;
    const zMid = -(op.start + op.end) / 2;
    group.add(makeBoxMesh(frameDepth, frameBar, w, cmats.winFrame, xMid, y0 + frameBar / 2, zMid));
    group.add(makeBoxMesh(frameDepth, frameBar, w, cmats.winFrame, xMid, y0 + h - frameBar / 2, zMid));
    group.add(makeBoxMesh(frameDepth, h, frameBar, cmats.winFrame, xMid, y0 + h / 2, -(op.start + frameBar / 2)));
    group.add(makeBoxMesh(frameDepth, h, frameBar, cmats.winFrame, xMid, y0 + h / 2, -(op.end - frameBar / 2)));
    for (let i = 1; i < panes; i++) {
      group.add(makeBoxMesh(frameDepth * 0.85, h - frameBar * 2, 0.08, cmats.winFrame, xMid, y0 + h / 2, -(op.start + (w * i) / panes)));
    }
    if (isVent) {
      for (let i = 1; i <= 4; i++) {
        const slat = makeBoxMesh(frameDepth * 0.72, 0.04, w - frameBar * 2, cmats.frostedGlass, xMid, y0 + (h * i) / 5, zMid, false, false);
        slat.rotation.z = Math.PI * 0.16;
        group.add(slat);
      }
    } else {
      group.add(makeBoxMesh(0.04, h - frameBar * 2, w - frameBar * 2, glassMat, xMid, y0 + h / 2, zMid, false, false));
    }
    group.add(makeBoxMesh(0.26, 0.14, w + 0.25, cmats.winSill, xMid + extSide * (thick / 2 + 0.04), y0 - 0.04, zMid));
  }
}

function buildCasedOpening(group, wall, op, cmats) {
  const isH = wall.orientation === 'h';
  const thick = wall.t2 - wall.t1 + 0.04;
  const trimT = 0.09;
  const h = op.height;
  if (isH) {
    const zMid = -(wall.t1 + wall.t2) / 2;
    group.add(makeBoxMesh(trimT, h, thick, cmats.doorFrame, op.start + trimT / 2, h / 2, zMid));
    group.add(makeBoxMesh(trimT, h, thick, cmats.doorFrame, op.end - trimT / 2, h / 2, zMid));
    group.add(makeBoxMesh(op.end - op.start, trimT, thick, cmats.doorFrame, (op.start + op.end) / 2, h - trimT / 2, zMid));
  } else {
    const xMid = (wall.t1 + wall.t2) / 2;
    group.add(makeBoxMesh(thick, h, trimT, cmats.doorFrame, xMid, h / 2, -(op.start + trimT / 2)));
    group.add(makeBoxMesh(thick, h, trimT, cmats.doorFrame, xMid, h / 2, -(op.end - trimT / 2)));
    group.add(makeBoxMesh(thick, trimT, op.end - op.start, cmats.doorFrame, xMid, h - trimT / 2, -(op.start + op.end) / 2));
  }
}

function buildCurtains(group, planId, cmats) {
  const defs = CURTAIN_WINDOWS[planId] || [];
  for (const c of defs) {
    const isH = c.wall === 'h';
    const span = c.end - c.start + 1.3;
    const rodY = 7.75;
    const curH = 7.55;
    const panelW = 0.85;
    const folds = 4;

    if (isH) {
      const zBase = -(c.d + c.side * 0.24);
      const midX = (c.start + c.end) / 2;
      group.add(makeBoxMesh(span, 0.06, 0.06, cmats.darkMetal, midX, rodY, zBase, false, false));
      for (const side of [-1, 1]) {
        const edgeX = side === -1 ? c.start - 0.12 : c.end + 0.12;
        for (let i = 0; i < folds; i++) {
          const fx = edgeX + side * (i * (panelW / folds) - 0.18);
          const fz = zBase + (i % 2 === 0 ? 0.08 : -0.06);
          const drape = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, curH, 8), cmats.curtainSheer);
          drape.position.set(fx, 0.12 + curH / 2, fz);
          drape.castShadow = true;
          group.add(drape);
        }
      }
    } else {
      const xBase = c.x + c.side * 0.24;
      const midZ = -(c.start + c.end) / 2;
      group.add(makeBoxMesh(0.06, 0.06, span, cmats.darkMetal, xBase, rodY, midZ, false, false));
      for (const side of [-1, 1]) {
        const edgeD = side === -1 ? c.start - 0.12 : c.end + 0.12;
        for (let i = 0; i < folds; i++) {
          const fd = edgeD + side * (i * (panelW / folds) - 0.18);
          const fx = xBase + (i % 2 === 0 ? 0.08 : -0.06);
          const drape = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, curH, 8), cmats.curtainSheer);
          drape.position.set(fx, 0.12 + curH / 2, -fd);
          drape.castShadow = true;
          group.add(drape);
        }
      }
    }
  }
}

function buildWall(group, wall, cmats, baseMats) {
  const h = wall.height ?? ARCH.WALL_H;
  const isH = wall.orientation === 'h';
  const matSide = wall.ext ? cmats.wallExterior : cmats.wallInterior;
  const matTop = wall.isParapet ? cmats.parapetCap : cmats.wallCutCap;

  const ops = [...(wall.openings || [])].sort((a, b) => a.start - b.start);
  let cursor = wall.start;

  const pushSolid = (a, b, y1, y2, cap = true) => {
    if (b - a <= 1e-4 || y2 - y1 <= 1e-4) return;
    if (isH) {
      addWallBlock(group, a, b, wall.t1, wall.t2, y1, y2, matSide, matTop, cap);
      // Skirting along both lower wall faces for non-parapet walls
      if (!wall.isParapet && y1 === 0) {
        addSkirtingStrip(group, true, a, b, wall.t1, -1, baseMats.baseboard);
        addSkirtingStrip(group, true, a, b, wall.t2, 1, baseMats.baseboard);
      }
    } else {
      addWallBlock(group, wall.t1, wall.t2, a, b, y1, y2, matSide, matTop, cap);
      if (!wall.isParapet && y1 === 0) {
        addSkirtingStrip(group, false, a, b, wall.t1, -1, baseMats.baseboard);
        addSkirtingStrip(group, false, a, b, wall.t2, 1, baseMats.baseboard);
      }
    }
  };

  for (const op of ops) {
    pushSolid(cursor, op.start, 0, h, true);
    if (op.sill > 0) pushSolid(op.start, op.end, 0, op.sill, false);
    const opTop = op.sill + op.height;
    if (opTop < h) pushSolid(op.start, op.end, opTop, h, true);

    if (op.type === 'door' || op.type === 'mainDoor') buildDoor(group, wall, op, cmats);
    else if (op.type === 'window' || op.type === 'vent' || op.type === 'sidelight') buildWindowOrVent(group, wall, op, cmats);
    else if (op.type === 'opening') buildCasedOpening(group, wall, op, cmats);
    cursor = op.end;
  }

  pushSolid(cursor, wall.end, 0, h, true);

  if (wall.isParapet) {
    const pad = 0.06;
    if (isH) {
      group.add(makeBoxMesh(wall.end - wall.start + pad * 2, 0.14, wall.t2 - wall.t1 + pad * 2, cmats.parapetCap, (wall.start + wall.end) / 2, h + 0.07, -(wall.t1 + wall.t2) / 2));
    } else {
      group.add(makeBoxMesh(wall.t2 - wall.t1 + pad * 2, 0.14, wall.end - wall.start + pad * 2, cmats.parapetCap, (wall.t1 + wall.t2) / 2, h + 0.07, -(wall.start + wall.end) / 2));
    }
  }
}

export function buildStaircase(mats, isUpperOnlyView = false) {
  const group = new THREE.Group();
  const xMin = 22.125;
  const xMid = ARCH.STAIR_MID_X;
  const xMax = 28.5;
  const dStart = ARCH.STAIR_D_START;
  const dTreadEnd = ARCH.STAIR_TREADS_END;
  const dEnd = ARCH.STAIR_D_END;
  const flightW = xMax - xMid - 0.08;
  const numTreads = 10;
  const treadD = (dTreadEnd - dStart) / numTreads;
  const rise = 0.5;
  const landingY = 11 * rise;

  for (let i = 0; i < numTreads; i++) {
    const topY = (i + 1) * rise;
    const d1 = dStart + i * treadD;
    const d2 = d1 + treadD;
    group.add(makeBoxMesh(flightW, topY, treadD, mats.stairRiser, (xMid + 0.08 + xMax) / 2, topY / 2, -(d1 + d2) / 2));
    group.add(makeBoxMesh(flightW + 0.04, 0.09, treadD + 0.08, mats.stairTread, (xMid + 0.08 + xMax) / 2, topY - 0.02, -(d1 + d2) / 2 + 0.03));
  }

  const landD = dEnd - dTreadEnd;
  group.add(makeBoxMesh(xMax - xMin, 0.55, landD, mats.stairRiser, (xMin + xMax) / 2, landingY - 0.275, -(dTreadEnd + dEnd) / 2));
  group.add(makeBoxMesh(xMax - xMin, 0.09, landD, mats.stairTread, (xMin + xMax) / 2, landingY - 0.02, -(dTreadEnd + dEnd) / 2));

  if (!isUpperOnlyView) {
    group.add(makeBoxMesh(0.45, landingY - 0.55, 0.45, mats.wallInterior, xMin + 0.25, (landingY - 0.55) / 2, -(dEnd - 0.25)));
    group.add(makeBoxMesh(0.45, landingY - 0.55, 0.45, mats.wallInterior, xMax - 0.25, (landingY - 0.55) / 2, -(dEnd - 0.25)));
  }

  for (let i = 0; i < numTreads; i++) {
    const topY = landingY + (i + 1) * rise;
    const d2 = dTreadEnd - i * treadD;
    const d1 = d2 - treadD;
    const blockH = 0.68;
    group.add(makeBoxMesh(flightW, blockH, treadD + 0.04, mats.stairRiser, (xMin + xMid - 0.08) / 2, topY - blockH / 2, -(d1 + d2) / 2));
    group.add(makeBoxMesh(flightW + 0.04, 0.09, treadD + 0.08, mats.stairTread, (xMin + xMid - 0.08) / 2, topY - 0.02, -(d1 + d2) / 2 - 0.03));
  }

  const addRail = (x, y1, d1, y2, d2) => {
    const dy = y2 - y1;
    const dz = -(d2 - d1);
    const len = Math.hypot(dy, dz);
    const rail = makeBoxMesh(0.11, 0.09, len, mats.darkMetal, x, (y1 + y2) / 2, -(d1 + d2) / 2);
    rail.rotation.x = Math.atan2(dy, -dz);
    group.add(rail);
  };

  const railH = 3.0;
  for (let i = 0; i <= numTreads; i += 2) {
    const dPos = dStart + i * treadD;
    group.add(makeBoxMesh(0.08, railH, 0.08, mats.darkMetal, xMid + 0.04, Math.min(landingY, i * rise) + railH / 2, -dPos));
    group.add(makeBoxMesh(0.08, railH, 0.08, mats.darkMetal, xMid - 0.04, landingY + (numTreads - i) * rise + railH / 2, -dPos));
  }
  addRail(xMid + 0.04, rise + railH, dStart, landingY + railH, dTreadEnd);
  addRail(xMid - 0.04, landingY + railH, dTreadEnd, ARCH.FLOOR_TO_FLOOR + railH, dStart);

  // Subtle red UP arrow matching PDF
  group.add(new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(26.85, 0.03, -22.2),
      new THREE.Vector3(26.85, 0.03, -24.4),
    ]),
    new THREE.LineBasicMaterial({ color: 0xc9423a })
  ));
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.55, 4), new THREE.MeshBasicMaterial({ color: 0xc9423a }));
  cone.rotation.x = -Math.PI / 2;
  cone.position.set(26.85, 0.03, -24.55);
  group.add(cone);

  return group;
}

export function buildFFStairGuardrail(mats) {
  const g = new THREE.Group();
  const x1 = ARCH.STAIR_MID_X;
  const x2 = 28.5;
  const z = -ARCH.STAIR_D_START;
  const h = 3.1;
  g.add(makeBoxMesh(x2 - x1, h - 0.15, 0.05, mats.glass, (x1 + x2) / 2, (h - 0.15) / 2, z, false, false));
  g.add(makeBoxMesh(x2 - x1 + 0.08, 0.1, 0.12, mats.darkMetal, (x1 + x2) / 2, h, z));
  g.add(makeBoxMesh(0.1, h, 0.1, mats.darkMetal, x1, h / 2, z));
  g.add(makeBoxMesh(0.1, h, 0.1, mats.darkMetal, x2, h / 2, z));
  return g;
}

function makeRoomLabel(name, dim, x, y, d) {
  const el = document.createElement('div');
  el.className = 'room-label';
  const nameEl = document.createElement('div');
  nameEl.className = 'rl-name';
  nameEl.textContent = name;
  el.appendChild(nameEl);
  if (dim) {
    const dimEl = document.createElement('div');
    dimEl.className = 'rl-dim';
    dimEl.textContent = dim;
    el.appendChild(dimEl);
  }
  const obj = new CSS2DObject(el);
  obj.position.set(x, y, -d);
  return obj;
}

export function makeFloorBadgeLabel(title, area, x, y, d) {
  const el = document.createElement('div');
  el.className = 'floor-title-label';
  el.textContent = title;
  const span = document.createElement('span');
  span.textContent = area;
  el.appendChild(span);
  const obj = new CSS2DObject(el);
  obj.position.set(x, y, -d);
  return obj;
}

/**
 * Generates exact 2D collision boxes (in plan coords [x1, x2, d1, d2]) for all solid walls
 * (skipping doors, main door, and open arches so walkthrough mode walks cleanly through doorways!).
 */
export function buildWallColliders(plan) {
  const boxes = [];
  for (const w of plan.walls) {
    const isH = w.orientation === 'h';
    const passable = (w.openings || [])
      .filter((op) => op.type === 'door' || op.type === 'mainDoor' || op.type === 'opening')
      .sort((a, b) => a.start - b.start);

    let cursor = w.start;
    const push = (a, b) => {
      if (b - a <= 0.05) return;
      if (isH) boxes.push({ x1: a, x2: b, d1: w.t1, d2: w.t2 });
      else boxes.push({ x1: w.t1, x2: w.t2, d1: a, d2: b });
    };
    for (const op of passable) {
      push(cursor, op.start);
      cursor = op.end;
    }
    push(cursor, w.end);
  }
  return boxes;
}

export function buildFloorAssembly(plan, mats, options = {}) {
  const root = new THREE.Group();
  root.name = `floor-${plan.id}`;

  // Per-floor clipping plane for interactive Wall Height / Cutaway slider
  const clipPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), ARCH.WALL_H + 0.5);
  const cmats = {
    wallInterior: cloneWithClipPlane(mats.wallInterior, clipPlane),
    wallExterior: cloneWithClipPlane(mats.wallExterior, clipPlane),
    wallCutCap: cloneWithClipPlane(mats.wallCutCap, clipPlane),
    parapetCap: cloneWithClipPlane(mats.parapetCap, clipPlane),
    doorFrame: cloneWithClipPlane(mats.doorFrame, clipPlane),
    doorLeaf: cloneWithClipPlane(mats.doorLeaf, clipPlane),
    mainDoorLeaf: cloneWithClipPlane(mats.mainDoorLeaf, clipPlane),
    winFrame: cloneWithClipPlane(mats.winFrame, clipPlane),
    winSill: cloneWithClipPlane(mats.winSill, clipPlane),
    glass: cloneWithClipPlane(mats.glass, clipPlane),
    frostedGlass: cloneWithClipPlane(mats.frostedGlass, clipPlane),
    curtainSheer: cloneWithClipPlane(mats.curtainSheer, clipPlane),
    darkMetal: cloneWithClipPlane(mats.darkMetal, clipPlane),
    brushedBrass: cloneWithClipPlane(mats.brushedBrass, clipPlane),
    cabinetWhite: cloneWithClipPlane(mats.cabinetWhite, clipPlane),
    swingArc: mats.swingArc,
    swingArcDoor: mats.swingArcDoor,
  };

  const structureGroup = new THREE.Group();
  const labelsGroup = new THREE.Group();
  const sunPatchesGroup = new THREE.Group();
  const nightLightsGroup = new THREE.Group();
  const dimsGroup = buildDimensionLines(plan.id);
  dimsGroup.visible = false;

  root.add(structureGroup, labelsGroup, sunPatchesGroup, nightLightsGroup, dimsGroup);

  // Structural floor slab(s)
  for (const s of plan.slabPolygons) {
    const sx = s.x2 - s.x1;
    const sz = s.d2 - s.d1;
    const slabMats = [mats.slabSide, mats.slabSide, mats.slabUnderside, mats.slabUnderside, mats.slabSide, mats.slabSide];
    structureGroup.add(makeBoxMesh(sx, ARCH.SLAB_H, sz, slabMats, (s.x1 + s.x2) / 2, -ARCH.SLAB_H / 2, -(s.d1 + s.d2) / 2, true, true));
  }

  if (plan.id === 'ground') {
    structureGroup.add(makeBoxMesh(
      ARCH.BUILDING_W + 0.4, 0.25, ARCH.BUILDING_D + 0.4,
      mats.basePlinth,
      ARCH.BUILDING_W / 2, -ARCH.SLAB_H - 0.125, -ARCH.BUILDING_D / 2,
      true, true
    ));
    structureGroup.add(new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(29.25, 0.02, 0),
        new THREE.Vector3(39.25, 0.02, 0),
        new THREE.Vector3(39.25, 0.02, -27.75),
      ]),
      new THREE.LineBasicMaterial({ color: 0x6b7280, transparent: true, opacity: 0.6 })
    ));
    structureGroup.add(makeBoxMesh(3.4, 0.24, 1.3, mats.stepStone, 30.9, -0.38, 0.65));
    structureGroup.add(makeBoxMesh(3.4, 0.24, 1.3, mats.stepStone, 30.9, -0.14, 0.15));

    // Side landing step & paved utility apron outside Dining door & behind Kitchen (Compass South side, x < 0)
    structureGroup.add(makeBoxMesh(2.9, 0.12, 11.0, mats.stepStone, -1.45, -0.68, -10.5, false, true));
    structureGroup.add(makeBoxMesh(1.5, 0.24, 3.4, mats.stepStone, -0.75, -0.46, -13.75, true, true));
    structureGroup.add(makeBoxMesh(1.2, 0.22, 3.4, mats.stepStone, -0.6, -0.22, -13.75, true, true));
  }

  // Clickable room floor overlays
  const roomPickMeshes = [];
  for (const r of plan.rooms) {
    const cfg = FLOOR_TEX_MAP[r.floor] ?? FLOOR_TEX_MAP.living;
    const w = r.x2 - r.x1;
    const d = r.d2 - r.d1;
    const floorMat = makeScaledFloorMaterial(mats.pbr[cfg.key], w, d, r.tileSpan, cfg.roughness, cfg.metalness, cfg.normal, cfg.tint);
    const tile = new THREE.Mesh(new THREE.PlaneGeometry(w, d), floorMat);
    tile.rotation.x = -Math.PI / 2;
    tile.position.set((r.x1 + r.x2) / 2, 0.012, -(r.d1 + r.d2) / 2);
    tile.receiveShadow = true;
    tile.userData = { room: r, floorId: plan.id, floorTitle: plan.title };
    structureGroup.add(tile);
    roomPickMeshes.push(tile);

    if (r.showLabel !== false) {
      const ly = r.id === 'gf-stair-floor' ? 0.6 : r.floor === 'terrace' ? 0.9 : 2.3;
      labelsGroup.add(makeRoomLabel(r.name, r.dim, r.labelPos[0], ly, r.labelPos[1]));
    }
  }

  // Walls, doors, windows, skirting & curtains
  for (const w of plan.walls) {
    buildWall(structureGroup, w, cmats, mats);
  }
  buildCurtains(structureGroup, plan.id, cmats);

  // Warm sunlight floor patches inside windows (opacity driven dynamically by time-of-day!)
  for (const sp of SUN_PATCHES[plan.id] || []) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(sp.w, sp.len), mats.sunPatch);
    p.rotation.x = -Math.PI / 2;
    p.rotation.z = sp.rotY;
    p.position.set(sp.x, 0.022, -sp.d);
    sunPatchesGroup.add(p);
  }

  // Interior ceiling night lights (turn on smoothly at evening/night!)
  const pointLights = [];
  for (const [lx, ld] of NIGHT_LIGHTS[plan.id] || []) {
    const pl = new THREE.PointLight(0xffcb84, 0, 26, 2);
    pl.position.set(lx, 8.2, -ld);
    nightLightsGroup.add(pl);
    pointLights.push(pl);

    // Subtle ceiling recessed light puck (only glows when lit / visible at night)
    const puck = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.1, 16), mats.ceilingFixtureGlow);
    puck.position.set(lx, 9.2, -ld);
    nightLightsGroup.add(puck);
  }

  // Portico columns (visible in Stacked mode)
  const columnsGroup = new THREE.Group();
  if (plan.porticoColumns) {
    for (const c of plan.porticoColumns) {
      if (c.beamOnly) {
        addWallBlock(columnsGroup, c.x1, c.x2, c.d1, c.d2, ARCH.WALL_H - 1.0, ARCH.WALL_H, cmats.wallExterior, cmats.wallExterior, false);
      } else {
        addWallBlock(columnsGroup, c.x1, c.x2, c.d1, c.d2, 0, ARCH.WALL_H, cmats.wallExterior, cmats.wallCutCap, false);
      }
    }
    addWallBlock(columnsGroup, 29.25, 39.25, 0, 0.75, ARCH.WALL_H - 0.9, ARCH.WALL_H, cmats.wallExterior, cmats.wallExterior, false);
    addWallBlock(columnsGroup, 38.5, 39.25, 0.75, 27.75, ARCH.WALL_H - 0.9, ARCH.WALL_H, cmats.wallExterior, cmats.wallExterior, false);
  }
  root.add(columnsGroup);

  let stairGroup = null;
  if (plan.id === 'ground' && options.includeStair) {
    stairGroup = buildStaircase(mats, false);
    structureGroup.add(stairGroup);
  } else if (plan.id === 'first') {
    structureGroup.add(buildFFStairGuardrail(mats));
    stairGroup = buildStaircase(mats, true);
    stairGroup.position.y = -ARCH.FLOOR_TO_FLOOR;
    root.add(stairGroup);
  }

  const colliders = buildWallColliders(plan);

  return {
    root,
    structureGroup,
    labelsGroup,
    columnsGroup,
    stairGroup,
    sunPatchesGroup,
    nightLightsGroup,
    pointLights,
    dimsGroup,
    roomPickMeshes,
    clipPlane,
    cmats,
    colliders,
  };
}

export function buildSiteContext(mats, models) {
  const group = new THREE.Group();
  const baseY = -ARCH.SLAB_H - 0.25;

  const shape = new THREE.Shape();
  PLOT_DATA.polygon.forEach(([x, d], idx) => {
    if (idx === 0) shape.moveTo(x, d);
    else shape.lineTo(x, d);
  });
  shape.closePath();

  const plotGeo = new THREE.ShapeGeometry(shape);
  const grassSet = mats.pbr.sparse_grass;
  const grassMat = new THREE.MeshStandardMaterial({
    color: 0xd0dbc0,
    map: grassSet.map.clone(),
    normalMap: grassSet.normalMap.clone(),
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughnessMap: grassSet.roughnessMap.clone(),
    roughness: 0.96,
    metalness: 0.0,
  });
  for (const t of [grassMat.map, grassMat.normalMap, grassMat.roughnessMap]) {
    t.needsUpdate = true;
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(0.11, 0.11);
  }
  grassMat.map.colorSpace = THREE.SRGBColorSpace;
  const plotMesh = new THREE.Mesh(plotGeo, grassMat);
  plotMesh.rotation.x = -Math.PI / 2;
  plotMesh.position.y = baseY;
  plotMesh.receiveShadow = true;
  group.add(plotMesh);

  group.add(makeBoxMesh(10.0, 0.06, 6.25, mats.stepStone, 34.25, baseY + 0.03, 3.125, false, true));

  const plotPts = PLOT_DATA.polygon.map(([x, d]) => new THREE.Vector3(x, baseY + 0.06, -d));
  plotPts.push(plotPts[0].clone());
  group.add(new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(plotPts),
    new THREE.LineBasicMaterial({ color: 0x5c6470, transparent: true, opacity: 0.7 })
  ));

  const sb = PLOT_DATA.setbackRect;
  const sbLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(sb.x1, baseY + 0.08, -sb.d1),
      new THREE.Vector3(sb.x2, baseY + 0.08, -sb.d1),
      new THREE.Vector3(sb.x2, baseY + 0.08, -sb.d2),
      new THREE.Vector3(sb.x1, baseY + 0.08, -sb.d2),
      new THREE.Vector3(sb.x1, baseY + 0.08, -sb.d1),
    ]),
    mats.setbackLine
  );
  sbLine.computeLineDistances();
  group.add(sbLine);

  // --- 5'-0" COMPOUND WALL AROUND EXACT PROPERTY BOUNDARY ---
  const wallH = 5.0;
  const wallT = 0.5;
  const pillarH = 5.65;
  const pillarW = 0.9;
  const poly = PLOT_DATA.polygon; // [SW, SE, NE, N-kink, NW]

  const addCompoundSpan = (x1, d1, x2, d2) => {
    const dx = x2 - x1;
    const dd = d2 - d1;
    const len = Math.hypot(dx, dd);
    if (len < 0.2) return;
    const angle = Math.atan2(dd, dx); // in (x, d); in world (x, -d), rotY = angle
    const seg = makeBoxMesh(len, wallH, wallT, mats.compoundWallMat, (x1 + x2) / 2, baseY + wallH / 2, -(d1 + d2) / 2, true, true);
    seg.rotation.y = angle;
    group.add(seg);
    const cap = makeBoxMesh(len + 0.14, 0.2, wallT + 0.2, mats.compoundCapMat, (x1 + x2) / 2, baseY + wallH + 0.1, -(d1 + d2) / 2, true, true);
    cap.rotation.y = angle;
    group.add(cap);
  };

  const addPillar = (x, d) => {
    group.add(makeBoxMesh(pillarW, pillarH, pillarW, mats.compoundWallMat, x, baseY + pillarH / 2, -d, true, true));
    group.add(makeBoxMesh(pillarW + 0.18, 0.22, pillarW + 0.18, mats.compoundCapMat, x, baseY + pillarH + 0.11, -d, true, true));
  };

  // Edge 0 (Front road boundary, d=-6.25): Gate opening x = 29.0 .. 39.5 aligned with Portico driveway!
  addCompoundSpan(poly[0][0], poly[0][1], 29.0, -6.25);
  addCompoundSpan(39.5, -6.25, poly[1][0], poly[1][1]);
  // Edges 1..4 (East 40', Rear 23.81'+25.0'=48'9", West 59'6")
  addCompoundSpan(poly[1][0], poly[1][1], poly[2][0], poly[2][1]);
  addCompoundSpan(poly[2][0], poly[2][1], poly[3][0], poly[3][1]);
  addCompoundSpan(poly[3][0], poly[3][1], poly[4][0], poly[4][1]);
  addCompoundSpan(poly[4][0], poly[4][1], poly[0][0], poly[0][1]);

  // Corner & gate pillars
  poly.forEach(([px, pd]) => addPillar(px, pd));
  addPillar(29.0, -6.25);
  addPillar(39.5, -6.25);
  // Subtle intermediate pillar along long 59'6" west wall for structural realism
  addPillar(-3.62, 23.5);

  // Modern matte-black slatted double driveway gate (swung slightly open inward)
  for (const side of [-1, 1]) {
    const hingeX = side === -1 ? 29.45 : 39.05;
    const gPivot = new THREE.Group();
    gPivot.position.set(hingeX, baseY + 0.12, 6.25);
    gPivot.rotation.y = side === -1 ? Math.PI * 0.24 : -Math.PI * 0.24;
    const leafW = 4.6;
    const leafH = 4.55;
    const cx = -side * (leafW / 2);
    gPivot.add(makeBoxMesh(leafW, 0.14, 0.14, mats.gateMetalMat, cx, 0.07, 0));
    gPivot.add(makeBoxMesh(leafW, 0.14, 0.14, mats.gateMetalMat, cx, leafH - 0.07, 0));
    gPivot.add(makeBoxMesh(0.14, leafH, 0.14, mats.gateMetalMat, -side * 0.07, leafH / 2, 0));
    gPivot.add(makeBoxMesh(0.14, leafH, 0.14, mats.gateMetalMat, -side * (leafW - 0.07), leafH / 2, 0));
    for (let i = 1; i <= 7; i++) {
      gPivot.add(makeBoxMesh(0.1, leafH - 0.28, 0.08, mats.gateMetalMat, -side * ((leafW * i) / 8), leafH / 2, 0));
    }
    group.add(gPivot);
  }

  // --- WEST-SIDE BACKYARD GARDEN (100% REAL POLY HAVEN CC0 TREES, SHRUBS & FLOWERS!) ---
  const bedEdge = new THREE.Shape();
  bedEdge.moveTo(-2.2, 45.2);
  bedEdge.lineTo(17.5, 38.6);
  bedEdge.lineTo(19.4, 42.2);
  bedEdge.lineTo(-2.2, 52.3);
  bedEdge.closePath();
  const bedMesh = new THREE.Mesh(new THREE.ExtrudeGeometry(bedEdge, { depth: 0.24, bevelEnabled: false }), mats.soilDark);
  bedMesh.rotation.x = -Math.PI / 2;
  bedMesh.position.y = baseY + 0.02;
  bedMesh.receiveShadow = true;
  group.add(bedMesh);
  const bedTopY = baseY + 0.26;

  // Real Poly Haven ornamental trees (single isolated specimens!) verified strictly INSIDE plot walls
  placeModel(group, models.pachira_aquatica_01, { x: 1.8, d: 45.2, floorY: bedTopY, targetH: 4.5, rotY: 0.4 });
  placeModel(group, models.othonna_cerarioides, { x: 8.2, d: 43.6, floorY: bedTopY, targetH: 5.5, rotY: 1.9 });
  placeModel(group, models.pachira_aquatica_01, { x: 14.6, d: 39.2, floorY: bedTopY, targetH: 4.2, rotY: -1.1 });

  // Real Poly Haven lush shrub hedges lining strictly inside the rear flowerbed (zero wall contact!)
  [
    [4.4, 45.4, 0.56, 0.2],
    [6.4, 44.5, 0.52, 1.4],
    [10.8, 42.3, 0.54, 0.8],
    [12.8, 41.4, 0.5, 2.3],
    [17.4, 39.2, 0.48, 0.5],
    [-0.4, 43.2, 0.5, 1.6],
  ].forEach(([sx, sd, sc, ry]) => {
    placeModel(group, models.shrub_02, { x: sx, d: sd, floorY: bedTopY, scale: sc, rotY: ry });
  });

  // Real Poly Haven leafy border ferns, tropical anthurium & calathea (single specimens, strictly inside plot!)
  [
    [2.0, 44.5, 'anthurium_botany_01', 0.9, 0.3],
    [4.4, 43.5, 'calathea_orbifolia_01', 0.95, 1.1],
    [6.8, 42.5, 'fern_02', 0.9, 2.0],
    [9.4, 41.4, 'anthurium_botany_01', 0.85, 0.9],
    [11.8, 40.3, 'calathea_orbifolia_01', 0.92, 2.6],
    [14.2, 39.2, 'fern_02', 0.88, 0.4],
    [-0.8, 38.6, 'fern_02', 0.78, 1.2],
    [-0.9, 36.6, 'shrub_04', 0.95, 0.2],
  ].forEach(([px, pd, mid, sc, ry]) => {
    placeModel(group, models[mid], { x: px, d: pd, floorY: baseY + 0.04, scale: sc, rotY: ry });
  });

  // Real Poly Haven flowering border clusters (single isolated specimens!)
  [
    [2.8, 44.0, 'flower_gazania', 1.1, 0.5],
    [5.4, 42.9, 'periwinkle_plant', 1.15, 1.2],
    [8.2, 41.8, 'flower_gazania', 1.05, 2.1],
    [10.8, 40.7, 'periwinkle_plant', 1.1, 0.4],
    [13.4, 39.6, 'flower_gazania', 1.05, 1.8],
    [15.4, 38.7, 'periwinkle_plant', 1.05, 2.6],
    [1.0, 44.0, 'shrub_sorrel_01', 4.5, 0.7],
    [7.4, 42.0, 'shrub_sorrel_01', 4.2, 1.9],
    [12.4, 39.9, 'shrub_sorrel_01', 4.0, 0.3],
    [0.2, 37.5, 'shrub_sorrel_01', 3.8, 2.4],
  ].forEach(([fx, fd, mid, sc, ry]) => {
    placeModel(group, models[mid], { x: fx, d: fd, floorY: baseY + 0.04, scale: sc, rotY: ry });
  });

  // Real potted accent plants flanking the garden bench nook
  placeModel(group, models.potted_plant_01, { x: 1.6, d: 41.2, floorY: baseY + 0.08, scale: 0.9, rotY: 0.3 });
  placeModel(group, models.potted_plant_02, { x: 8.1, d: 40.7, floorY: baseY + 0.08, scale: 0.98, rotY: -0.6 });

  // Clickable pick mesh for the Backyard Garden (so clicking the garden flies right to it!)
  const gardenPickShape = new THREE.Shape();
  gardenPickShape.moveTo(-2.5, 34.0);
  gardenPickShape.lineTo(22.0, 34.0);
  gardenPickShape.lineTo(20.2, 42.7);
  gardenPickShape.lineTo(-2.5, 53.0);
  gardenPickShape.closePath();
  const gardenPickMesh = new THREE.Mesh(
    new THREE.ShapeGeometry(gardenPickShape),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  gardenPickMesh.rotation.x = -Math.PI / 2;
  gardenPickMesh.position.y = baseY + 0.14;
  gardenPickMesh.userData = {
    room: {
      id: 'ext-garden',
      name: 'BACK GARDEN',
      dim: `~24' × 19'`,
      x1: -2.0,
      x2: 19.5,
      d1: 34.0,
      d2: 52.0,
    },
    floorId: 'ground',
    isGarden: true,
  };
  group.add(gardenPickMesh);
  group.userData.gardenPickMesh = gardenPickMesh;

  // Curved stepping-stone garden path leading from side yard (d=33) to garden bench nook
  const stones = [
    [-1.4, 33.4], [-1.3, 35.8], [-0.4, 38.0], [1.2, 39.6], [3.2, 40.4], [5.4, 40.8], [7.6, 40.2], [9.8, 39.1],
  ];
  stones.forEach(([sx, sd]) => {
    const st = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.8, 0.1, 14), mats.stepStone);
    st.scale.set(1.15, 1, 0.82);
    st.position.set(sx, baseY + 0.05, -sd);
    st.receiveShadow = true;
    group.add(st);
  });

  // Cozy garden seating pad & slatted teak garden bench
  const pad = makeBoxMesh(5.8, 0.12, 3.4, mats.stepStone, 4.8, baseY + 0.06, -40.8, false, true);
  group.add(pad);
  const bench = new THREE.Group();
  bench.position.set(4.8, baseY + 0.12, -41.5);
  bench.add(makeBoxMesh(4.4, 0.16, 1.45, mats.oakLight, 0, 1.38, 0));
  bench.add(makeBoxMesh(4.4, 1.2, 0.14, mats.oakLight, 0, 2.08, -0.68));
  for (const sx of [-1.95, 1.95]) {
    bench.add(makeBoxMesh(0.14, 1.35, 1.35, mats.gateMetalMat, sx, 0.675, 0));
  }
  group.add(bench);

  // Warm solar garden bollard path lights (auto-glow at evening/night!)
  [[0.6, 37.8], [2.4, 42.4], [7.2, 42.0], [11.2, 38.6]].forEach(([bx, bd]) => {
    group.add(makeBoxMesh(0.22, 1.45, 0.22, mats.gateMetalMat, bx, baseY + 0.725, -bd, true, true));
    const lens = makeBoxMesh(0.24, 0.34, 0.24, mats.ceilingFixtureGlow, bx, baseY + 1.56, -bd, false, false);
    group.add(lens);
  });

  const roadW = 47 + PLOT_DATA.roadExtend * 2;
  const roadCX = 18.75;
  const roadD = PLOT_DATA.roadD2 - PLOT_DATA.roadD1;
  const roadCZ = -(PLOT_DATA.roadD1 + PLOT_DATA.roadD2) / 2;
  const asphaltSet = mats.pbr.clean_asphalt;
  const asphaltMat = new THREE.MeshStandardMaterial({
    color: 0x9aa0a6,
    map: asphaltSet.map.clone(),
    normalMap: asphaltSet.normalMap.clone(),
    normalScale: new THREE.Vector2(0.5, 0.5),
    roughnessMap: asphaltSet.roughnessMap.clone(),
    roughness: 0.94,
    metalness: 0.0,
  });
  for (const t of [asphaltMat.map, asphaltMat.normalMap, asphaltMat.roughnessMap]) {
    t.needsUpdate = true;
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(roadW / 7, roadD / 7);
  }
  asphaltMat.map.colorSpace = THREE.SRGBColorSpace;
  group.add(makeBoxMesh(roadW, 0.08, roadD, asphaltMat, roadCX, baseY - 0.02, roadCZ, false, true));
  group.add(makeBoxMesh(roadW, 0.16, 0.35, mats.curb, roadCX, baseY + 0.06, -PLOT_DATA.roadD2 + 0.175, false, true));
  for (let x = roadCX - roadW / 2 + 2; x < roadCX + roadW / 2 - 2; x += 6) {
    group.add(makeBoxMesh(2.8, 0.02, 0.22, mats.roadMark, x, baseY + 0.03, roadCZ, false, false));
  }

  const roadLabelEl = document.createElement('div');
  roadLabelEl.className = 'road-label';
  roadLabelEl.textContent = '10.0m Wide Road';
  const roadLabel = new CSS2DObject(roadLabelEl);
  roadLabel.position.set(18.75, baseY + 0.2, roadCZ + 1.0);
  group.add(roadLabel);

  const compass = new THREE.Group();
  compass.position.set(47.2, baseY + 0.08, -32.0);
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(1.75, 2.05, 36),
    new THREE.MeshBasicMaterial({ color: 0x3b4250, side: THREE.DoubleSide })
  );
  ring.rotation.x = -Math.PI / 2;
  compass.add(ring);
  const nArr = new THREE.Mesh(new THREE.ConeGeometry(0.65, 2.4, 3), new THREE.MeshBasicMaterial({ color: 0x24574a }));
  nArr.rotation.z = -Math.PI / 2;
  nArr.position.set(0.95, 0.05, 0);
  compass.add(nArr);
  const sArr = new THREE.Mesh(new THREE.ConeGeometry(0.55, 2.0, 3), new THREE.MeshBasicMaterial({ color: 0x9aa2ad }));
  sArr.rotation.z = Math.PI / 2;
  sArr.position.set(-0.8, 0.04, 0);
  compass.add(sArr);
  const nEl = document.createElement('div');
  nEl.className = 'compass-label';
  nEl.textContent = 'N';
  const nObj = new CSS2DObject(nEl);
  nObj.position.set(2.9, 0.2, 0);
  compass.add(nObj);
  group.add(compass);

  return group;
}
