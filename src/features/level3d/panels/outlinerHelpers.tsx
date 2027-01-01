import {
  Box, BrickWall, Circle, Cylinder, DoorOpen, Fence, Flashlight, Layers, Lightbulb, Mountain, Route, Trees, Triangle, Type,
} from 'lucide-react';
import { isCsgCutout } from '../primitives/csgEngine';
import type { SceneItemKind, SceneLight3d, SceneObject3d, SceneScatter3d, SceneSpline3d } from '../types';

export type OutlinerFilter = 'all' | 'object' | 'spline' | 'scatter' | 'light' | 'text';

export interface OutlinerItemEntry {
  kind: SceneItemKind;
  id: string;
  name: string;
  groupId: string | null;
  hidden: boolean;
  locked: boolean;
  badge?: string;
  icon: React.ReactNode;
}

export function getObjectIcon(obj: SceneObject3d): React.ReactNode {
  if (isCsgCutout(obj)) return <DoorOpen className="h-3 w-3 text-accent" />;
  switch (obj.kind) {
    case 'cylinder': return <Cylinder className="h-3 w-3" />;
    case 'sphere': return <Circle className="h-3 w-3" />;
    case 'prism': return <Triangle className="h-3 w-3" />;
    case 'floor': return <Layers className="h-3 w-3" />;
    case 'terrain': return <Mountain className="h-3 w-3" />;
    default: return <Box className="h-3 w-3" />;
  }
}

export function getLightIcon(light: SceneLight3d): React.ReactNode {
  return light.kind === 'spot' ? <Flashlight className="h-3 w-3" /> : <Lightbulb className="h-3 w-3" />;
}

export function getSplineIcon(spline: SceneSpline3d): React.ReactNode {
  if (spline.mode === 'wall') return <BrickWall className="h-3 w-3" />;
  if (spline.mode === 'fence') return <Fence className="h-3 w-3" />;
  return <Route className="h-3 w-3" />;
}

export function buildOutlinerEntries(
  objects: readonly SceneObject3d[],
  lights: readonly SceneLight3d[],
  texts: readonly { id: string; name: string; groupId?: string | null; hidden?: boolean; locked?: boolean }[],
  splines: readonly SceneSpline3d[],
  scatters: readonly SceneScatter3d[] = [],
): OutlinerItemEntry[] {
  const entries: OutlinerItemEntry[] = [];
  for (const obj of objects) entries.push({ kind: 'object', id: obj.id, name: obj.name, groupId: obj.groupId ?? null, hidden: Boolean(obj.hidden), locked: Boolean(obj.locked), icon: getObjectIcon(obj) });
  for (const spline of splines) entries.push({ kind: 'spline', id: spline.id, name: spline.name, groupId: spline.groupId ?? null, hidden: Boolean(spline.hidden), locked: Boolean(spline.locked), icon: getSplineIcon(spline) });
  for (const sc of scatters) entries.push({ kind: 'scatter', id: sc.id, name: sc.name, groupId: sc.groupId ?? null, hidden: Boolean(sc.hidden), locked: Boolean(sc.locked), badge: String(sc.instances.length), icon: <Trees className="h-3 w-3" /> });
  for (const light of lights) entries.push({ kind: 'light', id: light.id, name: light.name, groupId: light.groupId ?? null, hidden: Boolean(light.hidden), locked: Boolean(light.locked), icon: getLightIcon(light) });
  for (const tx of texts) entries.push({ kind: 'text', id: tx.id, name: tx.name, groupId: tx.groupId ?? null, hidden: Boolean(tx.hidden), locked: Boolean(tx.locked), icon: <Type className="h-3 w-3" /> });
  return entries;
}
