import type { CustomAsset3d } from '../types';
import { registerCustomAssetFromFile } from './customAssetRegistry';

const LARGE_MODEL_BYTES = 25 * 1024 * 1024;

export interface ImportCustomAssetsResult {
  imported: CustomAsset3d[];
  failedNames: string[];
  largeNames: string[];
}

export async function importCustomAssetFiles(
  files: readonly File[],
): Promise<ImportCustomAssetsResult> {
  const imported: CustomAsset3d[] = [];
  const failedNames: string[] = [];
  const largeNames: string[] = [];

  for (const file of files) {
    if (file.size > LARGE_MODEL_BYTES) {
      largeNames.push(file.name);
    }
    try {
      const asset = await registerCustomAssetFromFile(file);
      imported.push(asset);
    } catch {
      failedNames.push(file.name);
    }
  }

  return { imported, failedNames, largeNames };
}
