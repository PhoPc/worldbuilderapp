import packageJson from '../../../package.json';

export const CURRENT_APP_VERSION: string = packageJson.version;
export const GITHUB_OWNER = 'PhoPc';
export const GITHUB_REPO = 'worldbuilderapp';
export const GITHUB_RELEASES_URL = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases`;
const GITHUB_LATEST_API = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`;
const UPDATE_TIMEOUT_MS = 6000;

export type UpdateCheckResult =
  | { status: 'up-to-date'; currentVersion: string; latestVersion: string; releaseUrl: string }
  | { status: 'update-available'; currentVersion: string; latestVersion: string; releaseUrl: string }
  | { status: 'error'; currentVersion: string; releaseUrl: string };

interface GitHubReleasePayload {
  tag_name?: string;
  html_url?: string;
}

function parseSemver(raw: string): [number, number, number] | null {
  const cleaned = raw.trim().replace(/^v/i, '').split('-')[0] ?? '';
  const parts = cleaned.split('.');
  if (parts.length < 2) return null;
  const major = Number.parseInt(parts[0] ?? '0', 10);
  const minor = Number.parseInt(parts[1] ?? '0', 10);
  const patch = Number.parseInt(parts[2] ?? '0', 10);
  if (!Number.isFinite(major) || !Number.isFinite(minor) || !Number.isFinite(patch)) return null;
  return [major, minor, patch];
}

export function compareSemver(current: string, remote: string): number {
  const a = parseSemver(current);
  const b = parseSemver(remote);
  if (!a || !b) return 0;
  if (a[0] !== b[0]) return a[0] - b[0];
  if (a[1] !== b[1]) return a[1] - b[1];
  return a[2] - b[2];
}

export async function checkForUpdates(): Promise<UpdateCheckResult> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), UPDATE_TIMEOUT_MS);
  try {
    const response = await fetch(GITHUB_LATEST_API, {
      headers: { Accept: 'application/vnd.github+json' },
      signal: controller.signal,
    });
    if (!response.ok) {
      return {
        status: 'error',
        currentVersion: CURRENT_APP_VERSION,
        releaseUrl: GITHUB_RELEASES_URL,
      };
    }
    const data = (await response.json()) as GitHubReleasePayload;
    const rawTag = typeof data.tag_name === 'string' ? data.tag_name.trim() : '';
    const latestVersion = rawTag.replace(/^v/i, '');
    const releaseUrl =
      typeof data.html_url === 'string' && data.html_url.startsWith('https://')
        ? data.html_url
        : GITHUB_RELEASES_URL;
    if (!latestVersion || !parseSemver(latestVersion)) {
      return {
        status: 'error',
        currentVersion: CURRENT_APP_VERSION,
        releaseUrl: GITHUB_RELEASES_URL,
      };
    }
    const cmp = compareSemver(CURRENT_APP_VERSION, latestVersion);
    return cmp < 0
      ? { status: 'update-available', currentVersion: CURRENT_APP_VERSION, latestVersion, releaseUrl }
      : { status: 'up-to-date', currentVersion: CURRENT_APP_VERSION, latestVersion, releaseUrl };
  } catch {
    return {
      status: 'error',
      currentVersion: CURRENT_APP_VERSION,
      releaseUrl: GITHUB_RELEASES_URL,
    };
  } finally {
    window.clearTimeout(timer);
  }
}
