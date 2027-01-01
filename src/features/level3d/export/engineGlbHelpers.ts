import * as THREE from 'three';

export interface GlbNameRegistry {
  allocateLeafMeshName: (rawName: string, addCol: boolean) => string;
  allocateGroupName: (rawName: string) => string;
}

const TRAILING_COL_SUFFIX = /-(colonly|convcolonly|convcol|col)$/i;

function sanitizeNodeBase(raw: string, fallback: string): string {
  const cleaned = raw
    .trim()
    .replace(TRAILING_COL_SUFFIX, '')
    .replace(/[^a-zA-Z0-9_]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned || fallback;
}

/**
 * Guarantees unique base node names BEFORE appending `-col` at the very end,
 * so Godot 4 always receives `Cube-col`, `Cube_2-col` instead of broken `Cube-col_1`.
 * Empty container Groups never receive `-col`.
 */
export function createGlbNameRegistry(): GlbNameRegistry {
  const usedBaseNames = new Set<string>();

  const claimUniqueBase = (rawName: string, fallback: string): string => {
    const base = sanitizeNodeBase(rawName, fallback);
    if (!usedBaseNames.has(base)) {
      usedBaseNames.add(base);
      return base;
    }
    let idx = 2;
    while (usedBaseNames.has(`${base}_${idx}`)) idx += 1;
    const unique = `${base}_${idx}`;
    usedBaseNames.add(unique);
    return unique;
  };

  return {
    allocateLeafMeshName(rawName: string, addCol: boolean): string {
      const unique = claimUniqueBase(rawName, 'Mesh');
      return addCol ? `${unique}-col` : unique;
    },
    allocateGroupName(rawName: string): string {
      return claimUniqueBase(rawName, 'Group');
    },
  };
}

/**
 * Names container Groups without `-col` and every real leaf THREE.Mesh with unique `-col` if enabled.
 */
export function applyLeafMeshNames(
  root: THREE.Object3D,
  baseName: string,
  addCol: boolean,
  registry: GlbNameRegistry,
): void {
  if (root instanceof THREE.Mesh) {
    root.name = registry.allocateLeafMeshName(baseName, addCol);
    return;
  }
  root.name = registry.allocateGroupName(baseName);
  let partIdx = 1;
  root.traverse((child) => {
    if (child === root || !(child instanceof THREE.Mesh)) return;
    const meshLabel = child.name ? `${baseName}_${child.name}` : `${baseName}_Part${partIdx}`;
    partIdx += 1;
    child.name = registry.allocateLeafMeshName(meshLabel, addCol);
  });
}
