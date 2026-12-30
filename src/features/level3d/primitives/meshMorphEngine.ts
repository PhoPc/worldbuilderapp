import * as THREE from 'three';
import type { ObjectMorphParams } from '../types';
import { hasActiveMorph } from './primitiveGeometry';

export const DEFAULT_OBJECT_MORPH: ObjectMorphParams = {
  taper: 0,
  bend: 0,
  bendAxis: 'x',
  twist: 0,
  shearX: 0,
  shearZ: 0,
  bulge: 0,
};

export function applyMeshMorph(
  geometry: THREE.BufferGeometry,
  morph?: ObjectMorphParams,
): void {
  if (!morph || !hasActiveMorph(morph)) return;
  const pos = geometry.getAttribute('position');
  if (!(pos instanceof THREE.BufferAttribute)) return;

  const taperFactor = Math.max(-0.92, Math.min(1.5, morph.taper / 100));
  const bulgeFactor = Math.max(-0.85, Math.min(1.5, morph.bulge / 100));
  const shearX = morph.shearX / 100;
  const shearZ = morph.shearZ / 100;
  const twistRad = THREE.MathUtils.degToRad(morph.twist);
  const bendRad = THREE.MathUtils.degToRad(morph.bend);

  for (let i = 0; i < pos.count; i += 1) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    // Normalized height t in [0, 1] for unit primitives spanning [-0.5, 0.5]
    const t = y + 0.5;

    // 1. Taper (scales XZ smoothly from bottom to top)
    if (taperFactor !== 0) {
      const s = Math.max(0.08, 1 - taperFactor * t);
      x *= s;
      z *= s;
    }

    // 2. Bulge / Pinch (sinusoidal waist profile)
    if (bulgeFactor !== 0) {
      const waist = Math.sin(Math.max(0, Math.min(1, t)) * Math.PI);
      const s = Math.max(0.12, 1 + bulgeFactor * 0.55 * waist);
      x *= s;
      z *= s;
    }

    // 3. Shear / Skew along X and Z proportional to height
    if (shearX !== 0 || shearZ !== 0) {
      x += y * shearX;
      z += y * shearZ;
    }

    // 4. Twist around Y axis
    if (twistRad !== 0) {
      const angle = twistRad * t;
      const ca = Math.cos(angle);
      const sa = Math.sin(angle);
      const nx = x * ca - z * sa;
      const nz = x * sa + z * ca;
      x = nx;
      z = nz;
    }

    // 5. Bend along chosen axis (circular arc over height Y)
    if (Math.abs(bendRad) > 0.001) {
      const radius = 1 / bendRad;
      const theta = bendRad * y;
      const ct = Math.cos(theta);
      const st = Math.sin(theta);
      if (morph.bendAxis === 'z') {
        const nz = (z + radius) * ct - radius;
        const ny = (z + radius) * st;
        z = nz;
        y = ny;
      } else {
        const nx = (x + radius) * ct - radius;
        const ny = (x + radius) * st;
        x = nx;
        y = ny;
      }
    }

    pos.setXYZ(i, x, y, z);
  }

  pos.needsUpdate = true;
  geometry.computeVertexNormals();
}
