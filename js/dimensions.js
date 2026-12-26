import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { ARCH } from './planData.js';

function addDimLine(group, x1, d1, x2, d2, labelText, y = 0.12, tickSize = 0.55, lineMat) {
  const dx = x2 - x1;
  const dd = d2 - d1;
  const len = Math.hypot(dx, dd) || 1;
  // Unit perpendicular vector in (x, d)
  const px = (-dd / len) * tickSize;
  const pd = (dx / len) * tickSize;

  const pts = [
    new THREE.Vector3(x1, y, -d1),
    new THREE.Vector3(x2, y, -d2),
  ];
  group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lineMat));

  // End perpendicular ticks
  for (const [tx, td] of [[x1, d1], [x2, d2]]) {
    const tPts = [
      new THREE.Vector3(tx - px, y, -(td - pd)),
      new THREE.Vector3(tx + px, y, -(td + pd)),
    ];
    group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(tPts), lineMat));
  }

  const el = document.createElement('div');
  el.className = 'dim-label';
  el.textContent = labelText;
  const badge = new CSS2DObject(el);
  badge.position.set((x1 + x2) / 2, y + 0.12, -(d1 + d2) / 2);
  group.add(badge);
}

/**
 * Builds crisp architectural dimension lines matching the exact floor plan measurements.
 */
export function buildDimensionLines(planId) {
  const g = new THREE.Group();
  g.name = `dims-${planId}`;
  const lineMat = new THREE.LineBasicMaterial({ color: 0xb44a30, transparent: true, opacity: 0.85 });

  // Outer building dimensions (both floors share 39'-3" x 33'-9")
  addDimLine(g, 0, -2.4, ARCH.BUILDING_W, -2.4, `39'-3"`, 0.25, 0.65, lineMat);
  addDimLine(g, -2.4, 0, -2.4, ARCH.BUILDING_D, `33'-9"`, 0.25, 0.65, lineMat);

  if (planId === 'ground') {
    // Sub-spans along front
    addDimLine(g, 0, -1.1, 29.25, -1.1, `29'-3" (Main)`, 0.2, 0.4, lineMat);
    addDimLine(g, 29.25, -1.1, 39.25, -1.1, `10'-0" (Portico)`, 0.2, 0.4, lineMat);
    // Internal room span indicators
    addDimLine(g, 0.75, 2.2, 11.75, 2.2, `11'-0"`, 0.16, 0.3, lineMat);
    addDimLine(g, 12.5, 2.2, 28.5, 2.2, `16'-0"`, 0.16, 0.3, lineMat);
    addDimLine(g, 26.8, 0.75, 26.8, 21.25, `20'-6"`, 0.16, 0.3, lineMat);
    addDimLine(g, 10.6, 0.75, 10.6, 10.75, `10'-0"`, 0.16, 0.3, lineMat);
    addDimLine(g, 10.6, 11.125, 10.6, 21.25, `10'-2"`, 0.16, 0.3, lineMat);
    addDimLine(g, 0.75, 25.0, 16.5, 25.0, `15'-9"`, 0.16, 0.3, lineMat);
    addDimLine(g, 16.875, 25.0, 21.375, 25.0, `4'-6"`, 0.16, 0.3, lineMat);
    addDimLine(g, 31.875, 29.4, 38.875, 29.4, `7'-0"`, 0.16, 0.3, lineMat);
    addDimLine(g, 39.9, 0, 39.9, 27.75, `27'-9"`, 0.2, 0.4, lineMat);
    // Plot setbacks
    addDimLine(g, -4.75, -5.0, 42.25, -5.0, `47'-0" (Plot)`, 0.08, 0.55, lineMat);
    addDimLine(g, 43.3, -6.25, 43.3, 33.75, `40'-0" (Plot)`, 0.08, 0.55, lineMat);
    addDimLine(g, -2.2, -6.25, -2.2, 0, `6'-3"`, 0.08, 0.35, lineMat);
  } else {
    // First floor room spans
    addDimLine(g, 0.75, 4.4, 11.75, 4.4, `11'-0"`, 0.16, 0.3, lineMat);
    addDimLine(g, 10.8, 5.625, 10.8, 21.25, `15'-8"`, 0.16, 0.3, lineMat);
    addDimLine(g, 0.75, 25.0, 16.5, 25.0, `15'-9"`, 0.16, 0.3, lineMat);
    addDimLine(g, 16.875, 25.0, 21.375, 25.0, `4'-6"`, 0.16, 0.3, lineMat);
    addDimLine(g, 12.5, 1.8, 38.5, 1.8, `26'-0"`, 0.16, 0.3, lineMat);
    addDimLine(g, 29.25, 24.5, 38.5, 24.5, `9'-3"`, 0.16, 0.3, lineMat);
    addDimLine(g, 12.5, 18.0, 28.5, 18.0, `16'-0"`, 0.16, 0.3, lineMat);
  }

  return g;
}
