import JSZip from 'jszip';
import { getDesktopApi } from '../../../shared/storage/desktopBridge';
import { disposeMinimapRenderer, renderMinimapOutput } from '../minimap/minimapEngine';
import { createDefaultMinimapSettings, type MinimapMetadata } from '../minimap/minimapTypes';
import type {
  EnvironmentLightingState,
  SceneLight3d,
  SceneMarker3d,
  SceneObject3d,
  SceneScatter3d,
  SceneSpline3d,
  SceneText3d,
} from '../types';
import { buildEngineMetadataV2 } from './engineMetadataBuilder';
import type { EnginePackageOptions } from './enginePackageTypes';
import { buildEngineReadme } from './engineReadmeTemplate';
import { exportSceneToGlb, sanitizeExportBaseName, triggerFileDownload } from './export3dEngine';
import { buildGodotLoaderScript } from './godotScriptTemplate';
import { buildUnityLoaderScript } from './unityScriptTemplate';

export interface EnginePackageInput {
  projectName: string;
  options: EnginePackageOptions;
  objects: readonly SceneObject3d[];
  exportableObjects: readonly SceneObject3d[];
  lights: readonly SceneLight3d[];
  texts: readonly SceneText3d[];
  splines: readonly SceneSpline3d[];
  scatters: readonly SceneScatter3d[];
  markers: readonly SceneMarker3d[];
  environment?: EnvironmentLightingState;
}

export interface PackageFileEntry {
  name: string;
  data: Blob | string;
  precompressed: boolean;
}

export interface BuiltEnginePackage {
  zipBlob: Blob;
  zipFileName: string;
  files: PackageFileEntry[];
}

export async function buildEnginePackage(input: EnginePackageInput): Promise<BuiltEnginePackage> {
  const { options, objects, exportableObjects, lights, texts, splines, scatters, markers, environment, projectName } = input;
  const baseName = sanitizeExportBaseName(options.baseName || projectName, 'level');
  const addCol = options.targetEngine === 'godot4' && options.addGodotCollisionSuffixes
    ? true
    : options.addGodotCollisionSuffixes && options.targetEngine !== 'godot4'
      ? options.addGodotCollisionSuffixes
      : false;

  const glbBlob = await exportSceneToGlb(objects, texts, splines, scatters, {
    addGodotCollisionSuffixes: addCol,
  });

  let minimapBlob: Blob | null = null;
  let minimapMeta: MinimapMetadata | null = null;
  if (options.includeMinimap) {
    const mmSettings = createDefaultMinimapSettings(baseName);
    mmSettings.viewMode = 'topDown';
    mmSettings.rotationDeg = 0;
    mmSettings.resolution = 1024;
    mmSettings.renderStyle = options.minimapStyle;
    mmSettings.showGrid = false;
    mmSettings.show3dLabels = false;
    mmSettings.includeTacticalMarkers = false;
    mmSettings.format = 'png';
    mmSettings.transparentBg = false;
    mmSettings.exportMetadataJson = false;
    try {
      const mmResult = await renderMinimapOutput(objects, mmSettings, [], splines, scatters, []);
      URL.revokeObjectURL(mmResult.previewUrl);
      minimapBlob = mmResult.blob;
      minimapMeta = mmResult.metadata;
    } finally {
      disposeMinimapRenderer();
    }
  }

  const metadata = buildEngineMetadataV2({
    targetEngine: options.targetEngine,
    projectName,
    environment,
    objects: exportableObjects,
    lights,
    markers,
    texts,
    minimapMeta,
  });

  const files: PackageFileEntry[] = [
    { name: 'level.glb', data: glbBlob, precompressed: true },
    { name: 'level_metadata.json', data: JSON.stringify(metadata, null, 2), precompressed: false },
  ];

  if (minimapBlob) {
    files.push({ name: 'minimap.png', data: minimapBlob, precompressed: true });
  }
  if (options.includeLoaderScript && options.targetEngine === 'godot4') {
    files.push({ name: 'worldbuilder_loader.gd', data: buildGodotLoaderScript(), precompressed: false });
  } else if (options.includeLoaderScript && options.targetEngine === 'unity') {
    files.push({ name: 'WorldBuilderLevelLoader.cs', data: buildUnityLoaderScript(), precompressed: false });
  }
  files.push({ name: 'IMPORT_README.txt', data: buildEngineReadme(options.targetEngine, projectName, options), precompressed: false });

  const zip = new JSZip();
  for (const entry of files) {
    zip.file(entry.name, entry.data, {
      compression: entry.precompressed ? 'STORE' : 'DEFLATE',
      compressionOptions: { level: 3 },
    });
  }
  const zipBlob = await zip.generateAsync({ type: 'blob' });
  const zipFileName = `${baseName}_${options.targetEngine}_package.zip`;
  return { zipBlob, zipFileName, files };
}

export async function exportEnginePackageZip(input: EnginePackageInput): Promise<string | null> {
  const pkg = await buildEnginePackage(input);
  const desktopApi = getDesktopApi();
  if (desktopApi) {
    const saved = await desktopApi.saveFile({
      data: await pkg.zipBlob.arrayBuffer(),
      suggestedName: pkg.zipFileName,
      extension: 'zip',
      description: 'WorldBuilder Engine Package',
      forceSaveAs: true,
    });
    return saved ? saved.fileName : null;
  }
  triggerFileDownload(pkg.zipBlob, pkg.zipFileName);
  return pkg.zipFileName;
}

export async function exportEnginePackageToFolder(input: EnginePackageInput): Promise<string | null> {
  const desktopApi = getDesktopApi();
  if (!desktopApi) return null;
  const folder = await desktopApi.pickDirectory();
  if (!folder) return null;
  const pkg = await buildEnginePackage(input);
  const sep = folder.includes('\\') ? '\\' : '/';
  const cleanDir = folder.replace(/[\\/]+$/, '');
  const encoder = new TextEncoder();
  for (const entry of pkg.files) {
    const fullPath = `${cleanDir}${sep}${entry.name}`;
    const bytes = typeof entry.data === 'string'
      ? encoder.encode(entry.data)
      : new Uint8Array(await entry.data.arrayBuffer());
    await desktopApi.writeFileAtPath(fullPath, bytes);
  }
  return cleanDir;
}
