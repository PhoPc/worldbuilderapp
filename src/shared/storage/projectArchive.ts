import JSZip from 'jszip';
import type { ProjectType } from '../types/app';

export const PROJECT_SCHEMA_VERSION = 1;
const MAX_ARCHIVE_ENTRIES = 500;
const MAX_UNCOMPRESSED_BYTES = 150 * 1024 * 1024;
const PRECOMPRESSED_EXT = /\.(png|jpg|jpeg|webp|glb|woff2|otf|ttf)$/i;

export type ProjectArchiveErrorCode =
  | 'invalid-zip'
  | 'missing-manifest'
  | 'invalid-json'
  | 'unsupported-version'
  | 'wrong-type';

export class ProjectArchiveError extends Error {
  readonly code: ProjectArchiveErrorCode;
  constructor(code: ProjectArchiveErrorCode, message: string) {
    super(message);
    this.name = 'ProjectArchiveError';
    this.code = code;
  }
}

export interface ProjectManifestBase {
  schemaVersion: number;
  projectType: ProjectType;
  projectId: string;
  projectName: string;
  savedAt: string;
}

export interface ArchiveEntry {
  path: string;
  data: Blob | ArrayBuffer | Uint8Array | string;
}

function isUnsafeZipPath(entryPath: string): boolean {
  if (!entryPath || entryPath.startsWith('/') || entryPath.startsWith('\\')) return true;
  if (/^[a-zA-Z]:/.test(entryPath)) return true;
  const parts = entryPath.split(/[\\/]+/);
  return parts.some((part) => part === '..');
}

function validateZipSafety(zip: JSZip): void {
  const entries = Object.values(zip.files);
  if (entries.length > MAX_ARCHIVE_ENTRIES) {
    throw new ProjectArchiveError('invalid-zip', 'Archive contains too many entries.');
  }
  let totalUncompressed = 0;
  for (const entry of entries) {
    if (isUnsafeZipPath(entry.name)) {
      throw new ProjectArchiveError('invalid-zip', 'Archive contains unsafe entry path.');
    }
    const meta = entry as unknown as { _data?: { uncompressedSize?: number } };
    const size = meta._data?.uncompressedSize;
    if (typeof size === 'number' && Number.isFinite(size) && size > 0) {
      totalUncompressed += size;
      if (totalUncompressed > MAX_UNCOMPRESSED_BYTES) {
        throw new ProjectArchiveError('invalid-zip', 'Archive exceeds maximum safe uncompressed size.');
      }
    }
  }
}

export async function createProjectZip(
  manifest: ProjectManifestBase,
  entries: readonly ArchiveEntry[],
): Promise<Blob> {
  const zip = new JSZip();
  zip.file('project.json', JSON.stringify(manifest, null, 2), {
    compression: 'DEFLATE',
    compressionOptions: { level: 3 },
  });
  for (const entry of entries) {
    if (isUnsafeZipPath(entry.path)) {
      throw new ProjectArchiveError('invalid-zip', `Unsafe archive entry path: ${entry.path}`);
    }
    const storeOnly = PRECOMPRESSED_EXT.test(entry.path);
    zip.file(entry.path, entry.data, {
      compression: storeOnly ? 'STORE' : 'DEFLATE',
      compressionOptions: { level: 1 },
    });
  }
  return zip.generateAsync({ type: 'blob' });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export async function openProjectZip<T extends ProjectManifestBase>(
  source: Blob | ArrayBuffer,
  expectedType?: ProjectType,
): Promise<{ zip: JSZip; manifest: T }> {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(source);
  } catch {
    throw new ProjectArchiveError('invalid-zip', 'Corrupt or invalid project archive.');
  }

  validateZipSafety(zip);

  const manifestFile = zip.file('project.json');
  if (!manifestFile) {
    throw new ProjectArchiveError('missing-manifest', 'Project archive is missing project.json.');
  }

  let parsed: unknown;
  try {
    const raw = await manifestFile.async('string');
    parsed = JSON.parse(raw) as unknown;
  } catch {
    throw new ProjectArchiveError('invalid-json', 'project.json could not be parsed.');
  }

  if (!isRecord(parsed)) {
    throw new ProjectArchiveError('invalid-json', 'project.json root must be an object.');
  }

  const version = parsed.schemaVersion;
  if (typeof version !== 'number' || version !== PROJECT_SCHEMA_VERSION) {
    throw new ProjectArchiveError(
      'unsupported-version',
      `Unsupported project schemaVersion: ${String(version)}.`,
    );
  }

  const projectType = parsed.projectType;
  if (projectType !== 'map2d' && projectType !== 'level3d') {
    throw new ProjectArchiveError('wrong-type', `Invalid projectType: ${String(projectType)}.`);
  }

  if (expectedType && projectType !== expectedType) {
    throw new ProjectArchiveError(
      'wrong-type',
      `Expected ${expectedType} project, got ${projectType}.`,
    );
  }

  return { zip, manifest: parsed as unknown as T };
}

export async function readZipBlob(zip: JSZip, path: string): Promise<Blob | null> {
  if (isUnsafeZipPath(path)) return null;
  const file = zip.file(path);
  if (!file) return null;
  return file.async('blob');
}

export async function readZipArrayBuffer(zip: JSZip, path: string): Promise<ArrayBuffer | null> {
  if (isUnsafeZipPath(path)) return null;
  const file = zip.file(path);
  if (!file) return null;
  return file.async('arraybuffer');
}
