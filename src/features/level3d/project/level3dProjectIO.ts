import {
  disposeAllCustomAssets,
  getCustomAssetBinary,
  restoreCustomAssetFromBuffer,
} from '../customAssets/customAssetRegistry';
import {
  disposeAllCustom3dTextures,
  getBuiltIn3dTextures,
  getCustom3dTextureBlob,
  restoreCustom3dTextureFromBlob,
} from '../textures/texture3dRegistry';
import {
  createProjectZip,
  openProjectZip,
  PROJECT_SCHEMA_VERSION,
  readZipArrayBuffer,
  readZipBlob,
  type ArchiveEntry,
  type ProjectManifestBase,
} from '../../../shared/storage/projectArchive';
import { disposeAllTerrainPaints } from '../primitives/terrainPaintEngine';
import { DEFAULT_ENVIRONMENT_LIGHTING } from '../scene/environmentMath';
import {
  disposeAllCustom3dFonts,
  getBuiltIn3dFonts,
  getCustom3dFontBinary,
  restoreCustom3dFontFromBuffer,
} from '../scene/text3dFontRegistry';
import { useLevel3dStore } from '../store/useLevel3dStore';
import type {
  CustomAsset3d, EnvironmentLightingState, Level3dGroup, SceneLight3d, SceneMarker3d, SceneObject3d, SceneScatter3d, SceneSpline3d, SceneText3d,
} from '../types';

interface Level3dManifest extends ProjectManifestBase {
  projectType: 'level3d';
  objects: SceneObject3d[];
  lights: SceneLight3d[];
  texts?: SceneText3d[];
  splines?: SceneSpline3d[];
  scatters?: SceneScatter3d[];
  markers?: SceneMarker3d[];
  groups?: Level3dGroup[];
  environment: EnvironmentLightingState;
  snapEnabled: boolean;
  stepScale: number;
  gridVisible: boolean;
  customTextures: Array<{ id: string; name: string }>;
  customFonts?: Array<{ id: string; label: string; family: string; fileName: string; ext: 'ttf' | 'otf' | 'woff2' }>;
  customAssets: Array<{ id: string; name: string; format: 'glb' | 'gltf' | 'obj'; hasThumb: boolean }>;
  terrainPaintIds?: string[];
}

async function dataUrlToBlob(url: string): Promise<Blob | null> {
  if (!url.startsWith('data:')) return null;
  try {
    const res = await fetch(url);
    return await res.blob();
  } catch {
    return null;
  }
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('Failed to read thumbnail blob'));
    reader.readAsDataURL(blob);
  });
}

export async function serializeLevel3dProject(): Promise<{
  blob: Blob;
  projectId: string;
  projectName: string;
}> {
  const s = useLevel3dStore.getState();
  const entries: ArchiveEntry[] = [];

  const customTextures: Level3dManifest['customTextures'] = [];
  for (const tex of s.textures) {
    if (tex.builtIn) continue;
    const png = await getCustom3dTextureBlob(tex.id);
    if (png) {
      entries.push({ path: `assets/textures/${tex.id}.png`, data: png });
      customTextures.push({ id: tex.id, name: tex.name });
    }
  }

  const customAssets: Level3dManifest['customAssets'] = [];
  for (const asset of s.customAssets) {
    const bin = getCustomAssetBinary(asset.id);
    if (!bin) continue;
    entries.push({ path: `assets/models/${asset.id}.${bin.format}`, data: bin.buffer });
    let hasThumb = false;
    const thumbBlob = await dataUrlToBlob(asset.previewUrl);
    if (thumbBlob) {
      entries.push({ path: `assets/models/${asset.id}.thumb.png`, data: thumbBlob });
      hasThumb = true;
    }
    customAssets.push({ id: asset.id, name: asset.name, format: bin.format, hasThumb });
  }

  const customFonts: NonNullable<Level3dManifest['customFonts']> = [];
  for (const font of s.fonts) {
    if (font.builtIn) continue;
    const bin = getCustom3dFontBinary(font.id);
    if (!bin) continue;
    entries.push({ path: `assets/fonts/${font.id}.${bin.ext}`, data: bin.buffer });
    customFonts.push({
      id: font.id,
      label: font.label,
      family: font.family,
      fileName: font.fileName ?? `${font.label}.${bin.ext}`,
      ext: bin.ext,
    });
  }

  const terrainPaintIds: string[] = [];
  const cleanObjects = s.objects.map((obj) => {
    if (obj.kind === 'terrain' && obj.terrainPaintDataUrl) {
      terrainPaintIds.push(obj.id);
      return { ...obj, terrainPaintDataUrl: null };
    }
    return obj;
  });
  for (const obj of s.objects) {
    if (obj.kind === 'terrain' && obj.terrainPaintDataUrl) {
      const paintBlob = await dataUrlToBlob(obj.terrainPaintDataUrl);
      if (paintBlob) {
        entries.push({ path: `assets/terrain/${obj.id}.paint.png`, data: paintBlob });
      }
    }
  }

  const manifest: Level3dManifest = {
    schemaVersion: PROJECT_SCHEMA_VERSION,
    projectType: 'level3d',
    projectId: s.projectId,
    projectName: s.projectName,
    savedAt: new Date().toISOString(),
    objects: cleanObjects,
    lights: s.lights,
    texts: s.texts,
    splines: s.splines,
    scatters: s.scatters,
    markers: s.markers,
    groups: s.groups,
    environment: s.environment,
    snapEnabled: s.snapEnabled,
    stepScale: s.stepScale,
    gridVisible: s.gridVisible,
    customTextures,
    customFonts,
    customAssets,
    terrainPaintIds,
  };

  const blob = await createProjectZip(manifest, entries);
  return { blob, projectId: s.projectId, projectName: s.projectName };
}

export async function deserializeLevel3dProject(blob: Blob): Promise<{
  projectId: string;
  projectName: string;
}> {
  const { zip, manifest } = await openProjectZip<Level3dManifest>(blob, 'level3d');

  disposeAllCustom3dTextures();
  disposeAllCustom3dFonts();
  disposeAllCustomAssets();
  disposeAllTerrainPaints();

  const restoredFonts = [...getBuiltIn3dFonts()];
  for (const meta of manifest.customFonts ?? []) {
    const buffer = await readZipArrayBuffer(zip, `assets/fonts/${meta.id}.${meta.ext}`);
    if (!buffer) continue;
    try {
      restoredFonts.push(
        await restoreCustom3dFontFromBuffer(meta.id, meta.label, meta.family, meta.fileName, buffer),
      );
    } catch {
      // Skip invalid font entries without aborting project open
    }
  }

  const restoredTextures = [...getBuiltIn3dTextures()];
  for (const meta of manifest.customTextures ?? []) {
    const png = await readZipBlob(zip, `assets/textures/${meta.id}.png`);
    if (png) restoredTextures.push(await restoreCustom3dTextureFromBlob(meta.id, meta.name, png));
  }

  const restoredAssets: CustomAsset3d[] = [];
  for (const meta of manifest.customAssets ?? []) {
    const buffer = await readZipArrayBuffer(zip, `assets/models/${meta.id}.${meta.format}`);
    if (!buffer) continue;
    let previewUrl: string | undefined;
    if (meta.hasThumb) {
      const thumbBlob = await readZipBlob(zip, `assets/models/${meta.id}.thumb.png`);
      if (thumbBlob) previewUrl = await blobToDataUrl(thumbBlob);
    }
    restoredAssets.push(
      await restoreCustomAssetFromBuffer(meta.id, meta.name, meta.format, buffer, previewUrl),
    );
  }

  const restoredGroups: Level3dGroup[] = Array.isArray(manifest.groups)
    ? manifest.groups.map((g) => ({
        id: g.id,
        name: g.name,
        collapsed: g.collapsed ?? false,
        hidden: g.hidden ?? false,
        locked: g.locked ?? false,
      }))
    : [];
  const validGroupIds = new Set(restoredGroups.map((g) => g.id));
  const normFlags = <T extends { hidden?: boolean; locked?: boolean; groupId?: string | null }>(item: T) => ({
    hidden: item.hidden ?? false,
    locked: item.locked ?? false,
    groupId: item.groupId && validGroupIds.has(item.groupId) ? item.groupId : null,
  });

  const restoredObjects: SceneObject3d[] = [];
  for (const obj of manifest.objects ?? []) {
    const baseFlags = { ...normFlags(obj), csgOperation: obj.csgOperation ?? 'none' as const };
    if (obj.kind === 'terrain' && (manifest.terrainPaintIds ?? []).includes(obj.id)) {
      const paintBlob = await readZipBlob(zip, `assets/terrain/${obj.id}.paint.png`);
      if (paintBlob) {
        restoredObjects.push({ ...obj, ...baseFlags, terrainPaintDataUrl: await blobToDataUrl(paintBlob) });
        continue;
      }
    }
    restoredObjects.push({ ...obj, ...baseFlags });
  }

  const restoredLights = (manifest.lights ?? []).map((l) => ({ ...l, ...normFlags(l) }));
  const restoredSplines = Array.isArray(manifest.splines)
    ? manifest.splines.map((sp) => ({ ...sp, ...normFlags(sp) }))
    : [];
  const restoredScatters = Array.isArray(manifest.scatters)
    ? manifest.scatters.map((sc) => ({ ...sc, ...normFlags(sc) }))
    : [];
  const restoredMarkers: SceneMarker3d[] = Array.isArray(manifest.markers)
    ? manifest.markers.map((m) => ({ ...m, ...normFlags(m) }))
    : [];

  const restoredTexts = (manifest.texts ?? []).map((tx) => {
    // Legacy pre-Phase-A saves stored showOnMinimap: false by default without showOutline
    const isLegacyText = tx.showOutline === undefined;
    return {
      ...tx,
      ...normFlags(tx),
      showOnMinimap: isLegacyText ? true : (tx.showOnMinimap ?? true),
      showOutline: tx.showOutline ?? true,
    };
  });

  useLevel3dStore.getState().hydrateProject({
    projectId: manifest.projectId,
    projectName: manifest.projectName,
    objects: restoredObjects,
    lights: restoredLights,
    texts: restoredTexts,
    splines: restoredSplines,
    scatters: restoredScatters,
    markers: restoredMarkers,
    groups: restoredGroups,
    environment: manifest.environment ?? { ...DEFAULT_ENVIRONMENT_LIGHTING },
    textures: restoredTextures,
    fonts: restoredFonts,
    customAssets: restoredAssets,
    snapEnabled: manifest.snapEnabled ?? true,
    stepScale: manifest.stepScale ?? 0.5,
    gridVisible: manifest.gridVisible ?? true,
  });

  return { projectId: manifest.projectId, projectName: manifest.projectName };
}
