import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { placeModel } from './modelLoader.js';

function rbox(sx, sy, sz, mat, radius = 0.06, x = 0, y = 0, z = 0) {
  const r = Math.min(radius, sx * 0.45, sy * 0.45, sz * 0.45);
  const mesh = new THREE.Mesh(new RoundedBoxGeometry(sx, sy, sz, 2, r), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function box(sx, sy, sz, mat, x = 0, y = 0, z = 0, cast = true, receive = true) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  return mesh;
}

function cyl(rt, rb, h, mat, seg = 18, x = 0, y = 0, z = 0, cast = true) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = cast;
  mesh.receiveShadow = true;
  return mesh;
}

function placeLocal(parent, obj, x, d, rotY = 0, y = 0) {
  obj.position.set(x, y, -d);
  obj.rotation.y = rotY;
  parent.add(obj);
  return obj;
}

/** Adds a soft radial contact-shadow AO decal beneath a furniture piece at floor level. */
function addContactShadow(parent, mats, x, d, w, dp, y = 0.019) {
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.18, dp * 1.18), mats.contactShadow);
  quad.rotation.x = -Math.PI / 2;
  quad.position.set(x, y, -d);
  parent.add(quad);
}

/** Clean modern upholstered bed with real sheen linen bedding, folded duvet, 4 pillows & throw. */
function makeModernBed(mats, w = 5.5, l = 6.5, duvetMat = mats.duvetBlue, headboardMat = mats.headboardCharcoal) {
  const g = new THREE.Group();
  // Low walnut/oak plinth + tapered legs
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      g.add(cyl(0.08, 0.055, 0.36, mats.walnutDark, 10, sx * (w / 2 - 0.25), 0.18, sz * (l / 2 - 0.25)));
    }
  }
  g.add(rbox(w + 0.34, 0.68, l + 0.24, mats.oakLight, 0.08, 0, 0.52, 0));

  // Channel-tufted upholstered headboard (flush against local -Z)
  g.add(rbox(w + 0.52, 3.25, 0.34, headboardMat, 0.1, 0, 1.72, -l / 2 - 0.04));
  const channels = 6;
  const cw = (w + 0.1) / channels;
  for (let i = 0; i < channels; i++) {
    const cx = -(w + 0.1) / 2 + cw * (i + 0.5);
    g.add(rbox(cw - 0.08, 2.75, 0.14, headboardMat, 0.06, cx, 1.82, -l / 2 + 0.14));
  }

  // Deep plush mattress
  g.add(rbox(w, 0.8, l - 0.15, mats.linenWhite, 0.15, 0, 1.18, 0.06));
  // Layered duvet + folded top sheet
  g.add(rbox(w + 0.12, 0.34, l * 0.67, duvetMat, 0.15, 0, 1.54, l * 0.155));
  g.add(rbox(w + 0.14, 0.17, 0.52, mats.linenWhite, 0.08, 0, 1.69, -l * 0.12));
  // Foot throw runner
  g.add(rbox(w + 0.18, 0.12, 1.25, mats.cushionMustard, 0.06, 0, 1.72, l * 0.34));
  // 4 layered pillows (2 back sleeping pillows + 2 accent pillows)
  for (const sx of [-1, 1]) {
    const pw = w * 0.39;
    const bp = rbox(pw, 0.38, 1.12, mats.linenWhite, 0.15, sx * (w * 0.24), 1.72, -l / 2 + 0.88);
    bp.rotation.x = 0.22;
    g.add(bp);
    const ap = rbox(pw * 0.72, 0.32, 0.74, duvetMat, 0.12, sx * (w * 0.22), 1.76, -l / 2 + 1.48);
    ap.rotation.x = 0.3;
    g.add(ap);
  }
  return g;
}

/** Clean modern dining table with crisp wooden slab top and tapered legs (aligned to room axes!). */
function makeDiningTable(mats, w = 5.4, d = 3.05, h = 2.48) {
  const g = new THREE.Group();
  // Clean solid wooden top
  g.add(rbox(w, 0.16, d, mats.diningWoodTop, 0.04, 0, h - 0.08, 0));
  // Subtle recessed apron frame
  g.add(box(w - 0.72, 0.22, d - 0.56, mats.walnutDark, 0, h - 0.26, 0));
  // Tapered solid wood legs
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      g.add(cyl(0.11, 0.072, h - 0.16, mats.walnutDark, 12, sx * (w / 2 - 0.42), (h - 0.16) / 2, sz * (d / 2 - 0.34)));
    }
  }
  return g;
}

/** Floor-to-ceiling modern wardrobe WITH overhead loft cabinets (clipped cleanly by wall cutaway slider!). */
function makeWardrobe(mats, upperMat, w = 5.2, d = 1.85, h = 7.0, loftTop = 9.75) {
  const g = new THREE.Group();
  const bodyMat = upperMat || mats.cabinetWhite;
  // Recessed oak plinth
  g.add(box(w + 0.02, 0.28, d - 0.08, mats.oakLight, 0, 0.14, -0.02));
  // Lower full-height wardrobe body (y = 0.28 .. 7.0)
  g.add(rbox(w, h - 0.28, d, mats.cabinetWhite, 0.04, 0, 0.28 + (h - 0.28) / 2, 0));
  const doors = w >= 4.8 ? 4 : 3;
  for (let i = 1; i < doors; i++) {
    const dx = -w / 2 + (w * i) / doors;
    g.add(box(0.025, h - 0.42, 0.03, mats.wallCutCap, dx, 0.32 + (h - 0.42) / 2, d / 2 + 0.01, false, false));
  }
  for (let i = 0; i < doors; i++) {
    const px = -w / 2 + (w * (i + 0.5)) / doors + (i % 2 === 0 ? 0.16 : -0.16);
    g.add(box(0.038, 1.45, 0.055, mats.brushedBrass, px, 3.65, d / 2 + 0.025, false, false));
  }
  // Crisp shadow reveal band between wardrobe and loft
  g.add(box(w + 0.02, 0.09, d - 0.04, mats.wallCutCap, 0, h + 0.045, -0.02, false, false));
  // Overhead loft cabinet doors (y = 7.09 .. loftTop, matching wall height!)
  const loftH = loftTop - (h + 0.09);
  g.add(rbox(w, loftH, d, bodyMat, 0.04, 0, h + 0.09 + loftH / 2, 0));
  for (let i = 1; i < doors; i++) {
    const dx = -w / 2 + (w * i) / doors;
    g.add(box(0.025, loftH - 0.1, 0.03, mats.wallCutCap, dx, h + 0.09 + loftH / 2, d / 2 + 0.01, false, false));
  }
  for (let i = 0; i < doors; i++) {
    const px = -w / 2 + (w * (i + 0.5)) / doors;
    g.add(box(0.38, 0.04, 0.055, mats.brushedBrass, px, h + 0.48, d / 2 + 0.025, false, false));
  }
  return g;
}

function makeTableLamp(mats) {
  const g = new THREE.Group();
  g.add(cyl(0.16, 0.22, 0.44, mats.ceramic, 14, 0, 0.22, 0));
  g.add(cyl(0.28, 0.38, 0.42, mats.lampShade, 16, 0, 0.62, 0, false));
  return g;
}

function makeToilet(mats) {
  const g = new THREE.Group();
  g.add(rbox(1.22, 1.48, 0.72, mats.ceramic, 0.1, 0, 1.54, -0.78));
  g.add(cyl(0.54, 0.4, 1.3, mats.ceramic, 18, 0, 0.65, 0.1));
  g.add(rbox(1.16, 0.14, 1.34, mats.ceramic, 0.12, 0, 1.34, 0.16));
  g.add(box(0.52, 0.24, 0.04, mats.chrome, 0, 2.06, -0.4, false, false));
  return g;
}

function makeVanity(mats, w = 2.4, d = 1.4, addMirror = true) {
  const g = new THREE.Group();
  g.add(rbox(w, 1.55, d, mats.cabinetGreige, 0.05, 0, 1.82, 0));
  g.add(rbox(w + 0.08, 0.12, d + 0.06, mats.marbleWhite, 0.03, 0, 2.66, 0.02));
  g.add(cyl(0.52, 0.39, 0.26, mats.ceramic, 18, 0, 2.82, 0.06));
  g.add(cyl(0.042, 0.042, 0.48, mats.chrome, 10, 0, 2.94, -0.42));
  g.add(box(0.055, 0.05, 0.34, mats.chrome, 0, 3.14, -0.28));
  if (addMirror) {
    g.add(box(w * 0.85, 2.35, 0.08, mats.darkMetal, 0, 4.72, -d / 2 + 0.05));
    g.add(box(w * 0.8, 2.24, 0.03, mats.mirror, 0, 4.72, -d / 2 + 0.1, false, false));
  }
  return g;
}

function addShowerZone(parent, mats, x1, x2, d1, d2, glassAxis, glassCoord, showerWallSide) {
  const w = x2 - x1;
  const d = d2 - d1;
  parent.add(box(w * 0.65, 0.025, 0.14, mats.drainGrate, (x1 + x2) / 2, 0.025, -(d1 + d2) / 2, false, true));

  if (glassAxis === 'h') {
    const z = -glassCoord;
    const span = w * 0.68;
    const gx = x1 + span / 2;
    parent.add(box(span, 6.8, 0.05, mats.showerGlass, gx, 3.4, z, false, false));
    parent.add(box(span, 0.08, 0.09, mats.darkMetal, gx, 6.8, z));
    parent.add(box(0.08, 6.8, 0.09, mats.darkMetal, x1 + 0.04, 3.4, z));
  } else {
    const x = glassCoord;
    const span = d * 0.68;
    const gz = -(d1 + span / 2);
    parent.add(box(0.05, 6.8, span, mats.showerGlass, x, 3.4, gz, false, false));
    parent.add(box(0.09, 0.08, span, mats.darkMetal, x, 6.8, gz));
    parent.add(box(0.09, 6.8, 0.08, mats.darkMetal, x, 3.4, -(d1 + 0.04)));
  }

  let sx = (x1 + x2) / 2;
  let sz = -(d1 + d2) / 2;
  let armDX = 0;
  let armDZ = 0;
  if (showerWallSide === 'n') { sz = -d2 + 0.14; armDZ = 0.72; }
  else if (showerWallSide === 's') { sz = -d1 - 0.14; armDZ = -0.72; }
  else if (showerWallSide === 'w') { sx = x1 + 0.14; armDX = 0.72; }
  else if (showerWallSide === 'e') { sx = x2 - 0.14; armDX = -0.72; }
  parent.add(cyl(0.04, 0.04, 3.6, mats.chrome, 10, sx, 4.9, sz));
  parent.add(box(Math.abs(armDX) || 0.06, 0.06, Math.abs(armDZ) || 0.06, mats.chrome, sx + armDX / 2, 6.65, sz + armDZ / 2));
  parent.add(cyl(0.32, 0.34, 0.06, mats.chrome, 20, sx + armDX, 6.56, sz + armDZ));
}

/** Narrow single-size double-door stainless refrigerator (2'-2" wide so plenty of walking room). */
function makeRefrigerator(mats) {
  const g = new THREE.Group();
  g.add(rbox(2.15, 6.0, 2.15, mats.stainless, 0.08, 0, 3.0, 0));
  // Horizontal top-freezer/bottom-fridge double-door split seam
  g.add(box(2.1, 0.04, 0.04, mats.darkMetal, 0, 4.15, 1.08, false, false));
  // Recessed handles on both doors (left-side pull)
  g.add(box(0.06, 1.1, 0.09, mats.chrome, -0.82, 4.95, 1.14, false, false));
  g.add(box(0.06, 1.65, 0.09, mats.chrome, -0.82, 2.95, 1.14, false, false));
  return g;
}

/** Integrated 24" stainless steel dishwasher placed beside the kitchen sink. */
function makeDishwasher(mats) {
  const g = new THREE.Group();
  g.add(box(1.96, 2.46, 0.08, mats.stainless, 0, 1.55, 0.04));
  // Control fascia bar along top
  g.add(box(1.94, 0.24, 0.09, mats.darkMetal, 0, 2.66, 0.05, false, false));
  // Tiny status LED
  g.add(box(0.18, 0.04, 0.03, mats.brushedBrass, 0.65, 2.66, 0.1, false, false));
  // Horizontal towel/pull bar
  g.add(box(1.52, 0.06, 0.12, mats.chrome, 0, 2.28, 0.14, false, false));
  return g;
}

/** Outdoor kitchen washing sink + small dish-drying platform on the Compass South setback wall. */
function makeOutdoorWashStation(mats) {
  const g = new THREE.Group();
  // Masonry/concrete base stand (total width along wall 4'-10", depth 1'-11")
  const platY = 2.7;
  g.add(box(1.9, platY - 0.16, 4.85, mats.stepStone, 0, (platY - 0.16) / 2, 0));
  // Polished granite/stone top counter
  g.add(box(1.98, 0.16, 4.95, mats.kitchenCounter, 0, platY - 0.08, 0));
  // Deep outdoor washing sink basin (positioned toward d=7.2 side = +Z local -> -d!)
  g.add(rbox(1.52, 0.12, 1.95, mats.stainless, 0.04, 0.06, platY + 0.02, 1.15));
  g.add(box(1.22, 0.1, 1.62, mats.darkMetal, 0.06, platY + 0.03, 1.15, false, false));
  // Wall-mounted chrome faucet over basin (back face at local +X against house wall)
  g.add(cyl(0.045, 0.045, 0.55, mats.chrome, 10, 0.78, platY + 0.45, 1.15));
  g.add(box(0.62, 0.06, 0.06, mats.chrome, 0.5, platY + 0.72, 1.15));
  // Small raised dish-drying platform next to sink (-Z local -> higher d toward Dining door!)
  g.add(rbox(1.75, 0.14, 2.05, mats.marbleWhite, 0.03, 0, platY + 0.07, -1.25));
  // Minimal stainless ribbed dish-drying rack + 2 clean stacked ceramic plates
  for (let i = -3; i <= 3; i++) {
    g.add(box(1.3, 0.04, 0.03, mats.stainless, 0, platY + 0.17, -1.25 + i * 0.22, false, false));
  }
  g.add(cyl(0.36, 0.28, 0.12, mats.ceramic, 16, -0.15, platY + 0.24, -1.1));
  g.add(cyl(0.32, 0.24, 0.1, mats.ceramic, 16, -0.15, platY + 0.34, -1.1));
  g.add(cyl(0.28, 0.22, 0.22, mats.ceramic, 14, 0.35, platY + 0.29, -1.55));
  return g;
}

/**
 * Exact Asian Paints "Indoor Plants & Greenery TV Wall Decor" implementation with a true 65" 16:9 TV.
 * Local orientation: back flush against local -Z, front facing +Z.
 * Exact 65" 16:9 screen: 56.65" x 31.87" (4.721' x 2.656'); w/ slim bezel: 4.80' x 2.74'.
 * Total feature wall footprint: 9.40' W x 9.60' H x 1.30' D.
 */
function makeAsianPaintsTVWall(mats, models) {
  const g = new THREE.Group();
  const wallW = 9.4;
  const wallH = 9.5;
  const conH = 1.36;
  const conD = 1.28;

  // Warm cream/beige smooth feature plaster backdrop panel
  g.add(box(wallW, wallH, 0.08, mats.tvFeatureWall, 0, wallH / 2, 0.04, false, true));

  // Low matte-taupe 4-drawer console w/ recessed plinth + warm walnut wood top slab
  g.add(box(wallW - 0.16, 0.28, conD - 0.2, mats.wallCutCap, 0, 0.14, conD / 2 - 0.04));
  g.add(rbox(wallW, conH - 0.38, conD, mats.tvConsoleMatte, 0.03, 0, 0.28 + (conH - 0.38) / 2, conD / 2));
  // 4 drawer seam dividers matching reference photo
  for (let i = 1; i < 4; i++) {
    const dx = -wallW / 2 + (wallW * i) / 4;
    g.add(box(0.025, conH - 0.44, 0.025, mats.wallCutCap, dx, 0.28 + (conH - 0.38) / 2, conD + 0.01, false, false));
  }
  // Warm walnut wood top slab on console
  g.add(rbox(wallW + 0.04, 0.12, conD + 0.05, mats.oakLight, 0.02, 0, conH - 0.06, conD / 2 + 0.01));

  // EXACT 65-inch 16:9 TV centered on feature wall (bezel 4.80' x 2.74', screen 4.72' x 2.66')
  const tvW = 4.8;
  const tvH = 2.74;
  const tvY = 4.25; // bottom = 2.88', top = 5.62' (cinematic eye-level!)
  g.add(box(tvW, tvH, 0.12, mats.darkMetal, 0, tvY, 0.14));
  g.add(box(4.721, 2.656, 0.04, mats.tvScreen, 0, tvY, 0.2, false, false));

  // Full-width floating walnut top shelf + warm LED under-shelf strip light
  const topShelfY = 6.95;
  g.add(rbox(wallW, 0.16, 0.85, mats.oakLight, 0.025, 0, topShelfY, 0.46));
  g.add(box(wallW - 0.3, 0.05, 0.06, mats.tvLedGlow, 0, topShelfY - 0.1, 0.18, false, false));
  const topGlow = new THREE.PointLight(0xffcb80, 7.5, 14, 2);
  topGlow.position.set(0, topShelfY - 0.45, 0.72);
  g.add(topGlow);

  // Two stacked floating walnut shelves on the RIGHT side (+X local) w/ warm LED glow strips
  const rsX = 3.6;
  const rsW = 1.95;
  for (const sy of [3.45, 5.0]) {
    g.add(rbox(rsW, 0.14, 0.72, mats.oakLight, 0.025, rsX, sy, 0.4));
    g.add(box(rsW - 0.2, 0.045, 0.05, mats.tvLedGlow, rsX, sy - 0.09, 0.16, false, false));
  }
  const sideGlow = new THREE.PointLight(0xffcb80, 4.2, 8, 2);
  sideGlow.position.set(rsX, 4.25, 0.7);
  g.add(sideGlow);

  // --- TOP SHELF DECOR (100% REAL POLY HAVEN BOTANICAL MODELS!) ---
  // Left ceramic planter + real glossy tropical anthurium + cascading fern_02 draping over shelf edge
  g.add(cyl(0.36, 0.3, 0.44, mats.ceramic, 16, -3.45, topShelfY + 0.3, 0.46));
  placeModel(g, models.anthurium_botany_01, { x: -3.45, d: -0.46, floorY: topShelfY + 0.48, scale: 0.42, rotY: 0.5 });
  // Graceful cascading real fern fronds hanging past left edge of TV (matching reference pothos drape!)
  placeModel(g, models.fern_02, { x: -3.55, d: -0.82, floorY: topShelfY - 1.35, scale: 0.56, rotX: Math.PI * 0.54, rotY: 0.1 });
  placeModel(g, models.fern_02, { x: -3.15, d: -0.78, floorY: topShelfY - 0.85, scale: 0.38, rotX: Math.PI * 0.44, rotY: -0.35 });
  // Center-right white books + small brass finial sculpture
  g.add(box(0.85, 0.11, 0.55, mats.bookCream, 1.1, topShelfY + 0.14, 0.46));
  g.add(box(0.72, 0.09, 0.48, mats.bookSand, 1.1, topShelfY + 0.24, 0.46));
  g.add(cyl(0.08, 0.14, 0.32, mats.brushedBrass, 12, 1.1, topShelfY + 0.44, 0.46));
  // Right top-shelf wide ceramic pot + real calathea_orbifolia_01
  g.add(cyl(0.42, 0.35, 0.4, mats.ceramic, 16, 2.75, topShelfY + 0.28, 0.46));
  placeModel(g, models.calathea_orbifolia_01, { x: 2.75, d: -0.46, floorY: topShelfY + 0.44, scale: 0.5, rotY: -0.4 });

  // --- RIGHT STACKED FLOATING SHELVES DECOR ---
  // Upper small shelf: real fern_02 in ceramic pot draping naturally over edge
  g.add(cyl(0.28, 0.23, 0.34, mats.ceramic, 16, rsX, 5.24, 0.42));
  placeModel(g, models.fern_02, { x: rsX, d: -0.42, floorY: 5.38, scale: 0.36, rotY: 0.2 });
  placeModel(g, models.fern_02, { x: rsX + 0.22, d: -0.68, floorY: 4.12, scale: 0.32, rotX: Math.PI * 0.5, rotY: 0.3 });
  // Lower small shelf: row of vertical books
  const bookMats = [mats.bookSlate, mats.bookCream, mats.bookSand, mats.bookSlate, mats.bookCream];
  for (let i = 0; i < 5; i++) {
    const bh = 0.78 + (i % 2) * 0.16;
    g.add(box(0.14, bh, 0.48, bookMats[i], rsX - 0.32 + i * 0.16, 3.52 + bh / 2, 0.4));
  }

  // --- CONSOLE TOP DECOR (100% REAL POLY HAVEN BOTANICAL MODELS!) ---
  const conTop = conH;
  // Left: ceramic pot + real calathea (monstera-scale broad tropical leaves!) + brass pot + real fern + books
  g.add(cyl(0.42, 0.35, 0.62, mats.ceramic, 16, -3.85, conTop + 0.31, 0.66));
  placeModel(g, models.calathea_orbifolia_01, { x: -3.85, d: -0.66, floorY: conTop + 0.56, scale: 0.68, rotY: 0.3 });
  g.add(cyl(0.26, 0.22, 0.42, mats.brushedBrass, 16, -2.72, conTop + 0.21, 0.68));
  placeModel(g, models.fern_02, { x: -2.72, d: -0.68, floorY: conTop + 0.38, scale: 0.32, rotY: -0.5 });
  g.add(box(0.95, 0.1, 0.62, mats.bookCream, -1.5, conTop + 0.05, 0.64));
  g.add(box(0.78, 0.09, 0.54, mats.bookSand, -1.48, conTop + 0.15, 0.64));
  // Right: real potted_plant_04 beside glowing white dome mushroom table lamp
  placeModel(g, models.potted_plant_04, { x: 2.55, d: -0.68, floorY: conTop, scale: 0.92, rotY: 0.6 });
  g.add(cyl(0.24, 0.32, 0.62, mats.ceramic, 16, 3.72, conTop + 0.31, 0.64));
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(0.46, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
    mats.lampShade
  );
  dome.position.set(3.72, conTop + 0.62, 0.64);
  g.add(dome);

  return g;
}

/**
 * Compact front-load washing machine for the Portico utility bay.
 * Note: utility sink beside the washing machine was removed per request.
 */
function makeWashingMachine(mats) {
  const g = new THREE.Group();
  g.add(rbox(2.0, 2.8, 1.95, mats.cabinetWhite, 0.06, 0, 1.4, 0));
  g.add(box(1.9, 0.42, 0.05, mats.cabinetGreige, 0, 2.5, 0.98, false, false));
  g.add(cyl(0.11, 0.11, 0.08, mats.chrome, 16, 0, 2.5, 1.01).rotateX(Math.PI / 2));
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.66, 0.1, 24).rotateX(Math.PI / 2), mats.chrome);
  rim.position.set(0, 1.38, 0.97);
  g.add(rim);
  const door = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.54, 0.12, 24).rotateX(Math.PI / 2), mats.washerDoor);
  door.position.set(0, 1.38, 0.98);
  g.add(door);
  return g;
}

function makeSlimDesk(mats, w = 3.6, d = 1.55) {
  const g = new THREE.Group();
  g.add(rbox(w, 0.1, d, mats.diningWoodTop, 0.03, 0, 2.45, 0));
  for (const sx of [-1, 1]) {
    g.add(box(0.08, 2.4, d - 0.18, mats.darkMetal, sx * (w / 2 - 0.18), 1.2, 0));
  }
  return g;
}

function makeBorderedRug(mats, w, d, mainMat, borderMat, x, z) {
  const g = new THREE.Group();
  g.add(box(w, 0.032, d, borderMat, x, 0.026, z, false, true));
  g.add(box(w - 0.65, 0.038, d - 0.65, mainMat, x, 0.029, z, false, true));
  return g;
}

function makeCar(mats) {
  const g = new THREE.Group();
  const w = 5.5;
  const l = 12.8;
  const wheelGeo = new THREE.CylinderGeometry(1.04, 1.04, 0.72, 22);
  wheelGeo.rotateZ(Math.PI / 2);
  for (const sx of [-1, 1]) {
    for (const sz of [-3.85, 3.8]) {
      const tire = new THREE.Mesh(wheelGeo, mats.carTire);
      tire.position.set(sx * (w / 2 - 0.34), 1.04, sz);
      tire.castShadow = true;
      g.add(tire);
      const rim = new THREE.Mesh(
        new THREE.CylinderGeometry(0.62, 0.62, 0.76, 16).rotateZ(Math.PI / 2),
        mats.chrome
      );
      rim.position.set(sx * (w / 2 - 0.34), 1.04, sz);
      g.add(rim);
    }
  }
  g.add(rbox(w, 1.9, l, mats.carBody, 0.36, 0, 2.02, 0));
  g.add(rbox(w * 0.85, 1.65, l * 0.54, mats.carGlass, 0.45, 0, 3.5, -0.35));
  g.add(rbox(w * 0.78, 0.24, l * 0.42, mats.carBody, 0.12, 0, 4.32, -0.45));
  for (const sx of [-1, 1]) {
    g.add(rbox(1.08, 0.34, 0.2, mats.carLight, 0.08, sx * (w * 0.32), 2.12, l / 2 - 0.04));
    g.add(rbox(1.08, 0.3, 0.2, mats.carTail, 0.08, sx * (w * 0.32), 2.22, -l / 2 + 0.04));
  }
  return g;
}

// ---------- GROUND FLOOR ----------

export function buildGroundFloorFurniture(mats, models, cmats) {
  const g = new THREE.Group();
  g.name = 'furniture-ground';
  const upperCabMat = cmats ? cmats.cabinetWhite : mats.cabinetWhite;

  // --- KITCHEN: Realistic L-shaped Modular Kitchen (x=0.75..11.75, d=0.75..10.75) ---
  // Toe-kick plinth + base cabinets
  g.add(box(11.0, 0.3, 1.82, mats.darkMetal, 6.25, 0.15, -1.66));
  g.add(box(11.0, 2.5, 2.0, mats.cabinetSage, 6.25, 1.55, -1.75));
  g.add(box(1.82, 0.3, 8.0, mats.darkMetal, 1.66, 0.15, -6.75));
  g.add(box(2.0, 2.5, 8.0, mats.cabinetSage, 1.75, 1.55, -6.75));
  // Door seams + brass edge pulls on lower cabinets
  for (let x = 2.75; x < 11.4; x += 1.8) {
    g.add(box(0.025, 2.38, 0.03, mats.wallCutCap, x, 1.55, -2.76, false, false));
    g.add(box(0.45, 0.04, 0.05, mats.brushedBrass, x + 0.9, 2.66, -2.78, false, false));
  }
  for (let d = 3.5; d < 10.6; d += 1.8) {
    g.add(box(0.03, 2.38, 0.025, mats.wallCutCap, 2.76, 1.55, -d, false, false));
    g.add(box(0.05, 0.04, 0.45, mats.brushedBrass, 2.78, 2.66, -(d + 0.85), false, false));
  }
  // Glossy marble countertop
  g.add(box(11.0, 0.16, 2.12, mats.kitchenCounter, 6.25, 2.88, -1.8));
  g.add(box(2.12, 0.16, 8.0, mats.kitchenCounter, 1.8, 2.88, -6.75));
  // Subtle glossy backsplash strip (solid sections)
  g.add(box(7.5, 1.8, 0.06, mats.backsplashTile, 4.5, 3.86, -0.78, false, true));
  g.add(box(0.06, 1.8, 5.0, mats.backsplashTile, 0.78, 3.86, -3.25, false, true));

  // Floating upper wall cabinets (STRICTLY on solid walls, never blocking W1 or W3 or chimney!)
  g.add(rbox(7.1, 2.35, 1.25, upperCabMat, 0.04, 4.35, 6.55, -1.38)); // south solid wall left of W1
  for (let x = 2.6; x < 7.5; x += 1.78) {
    g.add(box(0.025, 2.25, 0.03, mats.wallCutCap, x, 6.55, -2.01, false, false));
  }
  g.add(rbox(1.25, 2.35, 1.4, upperCabMat, 0.04, 1.38, 6.55, -2.7)); // west corner (clear of south cab & chimney)
  g.add(rbox(1.25, 2.35, 1.7, upperCabMat, 0.04, 1.38, 6.55, -9.85)); // west north of W3

  // Double-bowl sink + gooseneck chrome faucet RIGHT BELOW W1 window (x=9.85)
  g.add(rbox(2.55, 0.08, 1.35, mats.stainless, 0.04, 9.85, 2.95, -1.75));
  g.add(box(1.02, 0.06, 1.05, mats.darkMetal, 9.28, 2.98, -1.75, false, false));
  g.add(box(1.02, 0.06, 1.05, mats.darkMetal, 10.42, 2.98, -1.75, false, false));
  g.add(cyl(0.045, 0.045, 0.85, mats.chrome, 10, 9.85, 3.35, -1.05));
  g.add(box(0.06, 0.06, 0.55, mats.chrome, 9.85, 3.74, -1.32));

  // Built-in 24" stainless dishwasher right next to the washing sink area (x=7.45, facing into kitchen)
  placeLocal(g, makeDishwasher(mats), 7.45, 2.75, Math.PI);

  // 4-burner black glass hob + sloped stainless chimney hood
  g.add(rbox(1.5, 0.08, 2.1, mats.cooktop, 0.03, 1.75, 2.98, -4.5));
  for (const bx of [-0.36, 0.36]) {
    for (const bz of [-0.52, 0.52]) {
      g.add(cyl(0.2, 0.22, 0.05, mats.darkMetal, 14, 1.75 + bx, 3.04, -4.5 + bz, false));
    }
  }
  g.add(box(1.4, 0.3, 2.1, mats.stainless, 1.5, 5.75, -4.5));
  g.add(box(0.65, 2.45, 0.72, mats.stainless, 1.15, 7.12, -4.5));
  placeModel(g, models.potted_plant_04, { x: 1.75, d: 1.68, floorY: 2.96, scale: 1.0 });

  // Narrow single-size double-door fridge moved North (+X) for generous walking space (2'-8" clear from counter!)
  addContactShadow(g, mats, 6.5, 9.6, 2.35, 2.35);
  placeLocal(g, makeRefrigerator(mats), 6.5, 9.6, 0);

  // --- OUTDOOR WASHING SINK & DISH PLATFORM (behind Kitchen on Compass South side, x < 0) ---
  addContactShadow(g, mats, -0.98, 8.2, 2.2, 5.2, -0.6);
  placeLocal(g, makeOutdoorWashStation(mats), -0.98, 8.2, 0, -0.62);

  // --- DINING: Axis-aligned clean wooden table + 6 evenly tucked real chairs ---
  // Shifted slightly east (x=6.65) so the new Dining door (d=12.25..15.25) swings completely free!
  addContactShadow(g, mats, 6.65, 15.65, 5.8, 4.6);
  placeLocal(g, makeDiningTable(mats, 5.4, 3.05, 2.48), 6.65, 15.65, 0);
  [4.85, 6.65, 8.45].forEach((cx) => {
    placeModel(g, models.dining_chair_02, { x: cx, d: 17.55, rotY: 0 });
    placeModel(g, models.dining_chair_02, { x: cx, d: 13.75, rotY: Math.PI });
  });
  placeModel(g, models.ceramic_vase_01, { x: 6.65, d: 15.65, floorY: 2.48, scale: 0.92 });
  // Sideboard on north wall
  addContactShadow(g, mats, 6.5, 20.48, 5.4, 1.6);
  placeModel(g, models.modern_wooden_cabinet, { x: 6.5, d: 20.48, targetW: 5.2, targetH: 2.2, targetD: 1.35, rotY: 0 });
  placeModel(g, models.potted_plant_04, { x: 4.6, d: 20.48, floorY: 2.2, scale: 1.05 });

  // --- LIVING (x=12.5..28.5, d=0.75..21.25) ---
  // Mathematically verified cohesive sofa set facing the 65" Asian Paints TV wall (x=12.5):
  //   - 3-seater sofa_03 at (20.8, 7.35), rotY=-PI/2 (faces -X at TV; 8.25' THX viewing distance; 3.01' clear of MD swing)
  //   - Single sofa #1 at (17.3, 2.65), rotY=PI (faces +d / -Z inward toward coffee table & sofa #2!)
  //   - Single sofa #2 at (17.3, 12.05), rotY=0 (faces -d / +Z inward toward coffee table & sofa #1!)
  //   - Coffee table centered at (17.0, 7.35) — exact 1.31' (15.7") legroom to both single sofas!
  g.add(makeBorderedRug(mats, 8.6, 12.2, mats.rugLiving, mats.rugBorder, 18.8, -7.35));

  // Asian Paints TV wall w/ 65" 16:9 TV flush on Compass South wall (x=12.5, facing North +X -> rotY = +PI/2!)
  addContactShadow(g, mats, 13.14, 7.35, 1.55, 9.7);
  placeLocal(g, makeAsianPaintsTVWall(mats, models), 12.5, 7.35, Math.PI / 2);

  // 3-seater fabric sofa facing TV (-X)
  addContactShadow(g, mats, 20.8, 7.35, 3.25, 8.3);
  placeModel(g, models.sofa_03, { x: 20.8, d: 7.35, targetW: 8.0, targetH: 3.1, targetD: 2.95, rotY: -Math.PI / 2 });

  // Coffee table aligned parallel to TV & 3-seater sofa
  addContactShadow(g, mats, 17.0, 7.35, 2.2, 4.1);
  placeModel(g, models.modern_coffee_table_01, { x: 17.0, d: 7.35, targetW: 1.97, targetH: 1.28, targetD: 3.94, rotY: 0 });
  placeModel(g, models.potted_plant_04, { x: 17.0, d: 7.35, floorY: 1.28, scale: 0.95 });

  // 2 single sofas perpendicular to the 3-seater sofa, facing inward toward coffee table
  addContactShadow(g, mats, 17.3, 2.65, 2.8, 3.0);
  placeModel(g, models.modern_arm_chair_01, { x: 17.3, d: 2.65, targetW: 2.6, targetH: 3.0, targetD: 2.85, rotY: Math.PI });
  addContactShadow(g, mats, 17.3, 12.05, 2.8, 3.0);
  placeModel(g, models.modern_arm_chair_01, { x: 17.3, d: 12.05, targetW: 2.6, targetH: 3.0, targetD: 2.85, rotY: 0 });

  // Side table at sofa north-east side (clear of Single Sofa #2 & MD walkway)
  addContactShadow(g, mats, 20.8, 12.85, 1.8, 1.6);
  placeModel(g, models.side_table_01, { x: 20.8, d: 12.85, targetW: 1.6, targetH: 1.72, targetD: 1.4 });
  placeModel(g, models.ceramic_vase_01, { x: 20.8, d: 12.85, floorY: 1.72, scale: 0.72 });

  // Clean open NE corner plant beside W8/Staircase
  addContactShadow(g, mats, 27.0, 19.75, 2.1, 2.1);
  placeModel(g, models.potted_plant_02, { x: 27.0, d: 19.75, scale: 1.08 });

  // --- REAR M.BED ROOM (x=0.75..16.5, d=22.0..33.0) ---
  g.add(makeBorderedRug(mats, 9.2, 6.6, mats.rugBed, mats.rugBorder, 8.4, -28.4));
  addContactShadow(g, mats, 8.4, 29.6, 5.8, 6.8);
  placeLocal(g, makeModernBed(mats, 5.5, 6.5, mats.duvetBlue, mats.headboardCharcoal), 8.4, 29.6, 0);
  // Real nightstands + bedside lamps
  addContactShadow(g, mats, 4.55, 32.22, 1.7, 1.5);
  placeModel(g, models.ClassicNightstand_01, { x: 4.55, d: 32.22, targetW: 1.55, targetH: 2.05, targetD: 1.3, rotY: Math.PI });
  placeLocal(g, makeTableLamp(mats), 4.55, 32.22, 0, 2.05);
  addContactShadow(g, mats, 12.25, 32.22, 1.7, 1.5);
  placeModel(g, models.ClassicNightstand_01, { x: 12.25, d: 32.22, targetW: 1.55, targetH: 2.05, targetD: 1.3, rotY: Math.PI });
  placeLocal(g, makeTableLamp(mats), 12.25, 32.22, 0, 2.05);
  // Sleek floor-to-ceiling wardrobe WITH loft along west wall north of W5 (d=27.1..32.5, clear of W5 ending 26.775!)
  addContactShadow(g, mats, 1.68, 29.8, 2.0, 5.6);
  placeLocal(g, makeWardrobe(mats, upperCabMat, 5.4, 1.85, 7.0, 9.75), 1.68, 29.8, Math.PI / 2);
  // Study desk + lamp + chair on south wall clear of door swing
  addContactShadow(g, mats, 5.8, 22.85, 4.0, 1.8);
  placeLocal(g, makeSlimDesk(mats, 3.8, 1.55), 5.8, 22.85, Math.PI);
  placeModel(g, models.desk_lamp_arm_01, { x: 4.5, d: 22.75, floorY: 2.5, scale: 0.85, rotY: 0.4 });
  placeModel(g, models.dining_chair_02, { x: 6.1, d: 24.3, rotY: Math.PI });
  addContactShadow(g, mats, 14.3, 31.1, 1.8, 1.8);
  placeModel(g, models.potted_plant_02, { x: 14.3, d: 31.1, scale: 0.85 });

  // --- REAR W.C.BATH (x=16.875..21.375, d=22.0..33.0) ---
  addShowerZone(g, mats, 16.875, 21.375, 29.5, 33.0, 'h', 29.5, 'n');
  placeLocal(g, makeToilet(mats), 20.42, 27.6, -Math.PI / 2);
  placeLocal(g, makeVanity(mats, 2.4, 1.4), 20.6, 24.1, -Math.PI / 2);

  // --- PORTICO REAR W.C.BATH (x=31.875..38.875, d=28.5..33.0) ---
  addShowerZone(g, mats, 31.875, 34.65, 28.5, 33.0, 'v', 34.65, 'w');
  placeLocal(g, makeToilet(mats), 35.75, 32.02, 0);
  placeLocal(g, makeVanity(mats, 1.75, 1.2, true), 37.9, 32.35, 0);

  // --- PORTICO UTILITY ALCOVE (x=29.25..31.5, d=27.75..33.0) ---
  // Washing machine only (utility sink removed per request)
  addContactShadow(g, mats, 30.38, 31.85, 2.2, 2.2);
  placeLocal(g, makeWashingMachine(mats), 30.38, 31.85, 0);

  // --- PORTICO (x=29.25..39.25, d=0..27.75) ---
  addContactShadow(g, mats, 35.0, 10.6, 6.2, 13.6);
  placeLocal(g, makeCar(mats), 35.0, 10.6, 0);
  addContactShadow(g, mats, 30.8, 25.7, 2.1, 2.1);
  placeModel(g, models.potted_plant_02, { x: 30.8, d: 25.7, scale: 1.08 });
  addContactShadow(g, mats, 37.5, 24.0, 2.0, 2.0);
  placeModel(g, models.potted_plant_02, { x: 37.5, d: 24.0, scale: 1.0 });

  return g;
}

// ---------- FIRST FLOOR ----------

export function buildFirstFloorFurniture(mats, models, cmats) {
  const g = new THREE.Group();
  g.name = 'furniture-first';
  const upperCabMat = cmats ? cmats.cabinetWhite : mats.cabinetWhite;

  // --- REAR M.BED ROOM (x=0.75..16.5, d=22.0..33.0) ---
  g.add(makeBorderedRug(mats, 9.2, 6.6, mats.rugBed, mats.rugBorder, 8.4, -28.4));
  addContactShadow(g, mats, 8.4, 29.6, 5.8, 6.8);
  placeLocal(g, makeModernBed(mats, 5.5, 6.5, mats.duvetSage, mats.headboardTaupe), 8.4, 29.6, 0);
  addContactShadow(g, mats, 4.55, 32.22, 1.7, 1.5);
  placeModel(g, models.ClassicNightstand_01, { x: 4.55, d: 32.22, targetW: 1.55, targetH: 2.05, targetD: 1.3, rotY: Math.PI });
  placeLocal(g, makeTableLamp(mats), 4.55, 32.22, 0, 2.05);
  addContactShadow(g, mats, 12.25, 32.22, 1.7, 1.5);
  placeModel(g, models.ClassicNightstand_01, { x: 12.25, d: 32.22, targetW: 1.55, targetH: 2.05, targetD: 1.3, rotY: Math.PI });
  placeLocal(g, makeTableLamp(mats), 12.25, 32.22, 0, 2.05);
  addContactShadow(g, mats, 1.68, 29.8, 2.0, 5.6);
  placeLocal(g, makeWardrobe(mats, upperCabMat, 5.4, 1.85, 7.0, 9.75), 1.68, 29.8, Math.PI / 2);
  addContactShadow(g, mats, 5.8, 22.85, 4.0, 1.8);
  placeLocal(g, makeSlimDesk(mats, 3.8, 1.55), 5.8, 22.85, Math.PI);
  placeModel(g, models.desk_lamp_arm_01, { x: 4.5, d: 22.75, floorY: 2.5, scale: 0.85, rotY: 0.4 });
  placeModel(g, models.dining_chair_02, { x: 6.1, d: 24.3, rotY: Math.PI });
  addContactShadow(g, mats, 15.05, 31.45, 1.9, 1.9);
  placeModel(g, models.potted_plant_02, { x: 15.05, d: 31.45, scale: 0.92 });

  // --- REAR W.C.BATH (x=16.875..21.375, d=22.0..33.0) ---
  addShowerZone(g, mats, 16.875, 21.375, 29.5, 33.0, 'h', 29.5, 'n');
  placeLocal(g, makeToilet(mats), 20.42, 27.6, -Math.PI / 2);
  placeLocal(g, makeVanity(mats, 2.4, 1.4), 20.6, 24.1, -Math.PI / 2);

  // --- FRONT M.BED ROOM (x=0.75..11.75, d=5.625..21.25) ---
  // Bed HEAD in COMPASS SOUTH direction (x=0.75 wall, facing North +X!)
  // Foot reaches x=7.43 (16.2" clear of east door swing x=8.78..11.75!)
  g.add(makeBorderedRug(mats, 6.4, 7.8, mats.rugBed, mats.rugBorder, 4.7, -16.0));
  addContactShadow(g, mats, 4.18, 16.0, 6.7, 5.3);
  placeLocal(g, makeModernBed(mats, 5.0, 6.5, mats.duvetSand, mats.headboardTaupe), 4.18, 16.0, Math.PI / 2);
  // Flanking nightstands along Compass South wall (x=1.42, native back +Z -> -PI/2 faces +X North)
  addContactShadow(g, mats, 1.42, 12.6, 1.5, 1.6);
  placeModel(g, models.ClassicNightstand_01, { x: 1.42, d: 12.6, targetW: 1.32, targetH: 2.0, targetD: 1.2, rotY: -Math.PI / 2 });
  placeLocal(g, makeTableLamp(mats), 1.42, 12.6, 0, 2.0);
  addContactShadow(g, mats, 1.42, 19.4, 1.5, 1.6);
  placeModel(g, models.ClassicNightstand_01, { x: 1.42, d: 19.4, targetW: 1.32, targetH: 2.0, targetD: 1.2, rotY: -Math.PI / 2 });
  placeLocal(g, makeTableLamp(mats), 1.42, 19.4, 0, 2.0);
  // Floor-to-ceiling wardrobe WITH loft along front/west wall (x=1.8..6.8, clear of W3 & bath door x=8.875!)
  addContactShadow(g, mats, 4.3, 6.52, 5.2, 2.0);
  placeLocal(g, makeWardrobe(mats, upperCabMat, 5.0, 1.75, 7.0, 9.75), 4.3, 6.52, 0);
  // Slim study desk + lamp + chair on Compass North wall (x=10.92, d=14.0, clear of W5 & door!)
  addContactShadow(g, mats, 10.92, 14.0, 1.7, 3.8);
  placeLocal(g, makeSlimDesk(mats, 3.6, 1.5), 10.92, 14.0, -Math.PI / 2);
  placeModel(g, models.desk_lamp_arm_01, { x: 10.88, d: 12.9, floorY: 2.5, scale: 0.8, rotY: -1.4 });
  placeModel(g, models.dining_chair_02, { x: 9.45, d: 14.2, rotY: Math.PI / 2 });

  // --- FRONT W.C.BATH (x=0.75..11.75, d=0.75..5.25) ---
  addShowerZone(g, mats, 0.75, 4.1, 0.75, 5.25, 'v', 4.1, 'w');
  placeLocal(g, makeToilet(mats), 5.6, 1.75, Math.PI);
  placeLocal(g, makeVanity(mats, 2.3, 1.35), 7.65, 1.48, Math.PI);

  // --- LOBBY / LANDING ---
  g.add(makeBorderedRug(mats, 8.2, 2.3, mats.rugRunner, mats.rugBorder, 19.6, -19.25));

  // --- L-SHAPED OPEN TERRACE ---
  g.add(makeBorderedRug(mats, 11.4, 8.6, mats.rugOutdoor, mats.rugBorder, 28.0, -7.8));
  addContactShadow(g, mats, 28.0, 3.9, 6.4, 3.0);
  placeModel(g, models.sofa_02, { x: 28.0, d: 3.9, targetW: 6.2, targetH: 2.5, targetD: 2.75, rotY: 0 });
  addContactShadow(g, mats, 23.0, 8.2, 3.2, 3.0);
  placeModel(g, models.mid_century_lounge_chair, { x: 23.0, d: 8.2, targetW: 2.8, targetH: 2.95, targetD: 3.0, rotY: Math.PI / 2 });
  addContactShadow(g, mats, 33.0, 8.2, 3.2, 3.0);
  placeModel(g, models.mid_century_lounge_chair, { x: 33.0, d: 8.2, targetW: 2.8, targetH: 2.95, targetD: 3.0, rotY: -Math.PI / 2 });
  addContactShadow(g, mats, 28.0, 8.2, 4.1, 2.2);
  placeModel(g, models.modern_coffee_table_01, { x: 28.0, d: 8.2, targetW: 1.97, targetH: 1.28, targetD: 3.94, rotY: Math.PI / 2 });
  placeModel(g, models.potted_plant_04, { x: 28.0, d: 8.2, floorY: 1.28, scale: 1.0 });
  addContactShadow(g, mats, 17.8, 10.6, 5.8, 2.9);
  placeModel(g, models.outdoor_table_chair_set_01, { x: 17.8, d: 10.6, targetW: 2.7, targetH: 2.85, targetD: 5.7, rotY: Math.PI / 2 });

  [
    [14.9, 2.6, 1.05],
    [36.6, 2.6, 1.05],
    [36.4, 16.0, 1.1],
    [36.4, 30.8, 1.05],
    [31.4, 30.8, 0.98],
    [21.8, 15.0, 0.92],
  ].forEach(([px, pd, sc]) => {
    addContactShadow(g, mats, px, pd, 2.0 * sc, 2.0 * sc);
    placeModel(g, models.potted_plant_02, { x: px, d: pd, scale: sc });
  });

  return g;
}
