import { getElectronApi } from './electronBridge';

interface DirectoryHandleLike {
  name: string;
}

type WindowWithDirectoryPicker = Window & {
  showDirectoryPicker?: () => Promise<DirectoryHandleLike>;
};

export type DirectoryPickResult =
  | { status: 'selected'; name: string }
  | { status: 'cancelled' }
  | { status: 'unsupported' };

export async function pickDirectoryName(): Promise<DirectoryPickResult> {
  const electronApi = getElectronApi();
  if (electronApi) {
    const picked = await electronApi.pickDirectory();
    return picked ? { status: 'selected', name: picked } : { status: 'cancelled' };
  }

  const picker = (window as WindowWithDirectoryPicker).showDirectoryPicker;
  if (typeof picker !== 'function') {
    return { status: 'unsupported' };
  }

  try {
    const handle = await picker();
    return { status: 'selected', name: handle.name };
  } catch {
    return { status: 'cancelled' };
  }
}
