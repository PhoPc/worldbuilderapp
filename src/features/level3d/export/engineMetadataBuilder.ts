import * as THREE from 'three';
import { COVER_HEIGHT_METERS } from '../markers/markerTypes';
import type { MinimapMetadata } from '../minimap/minimapTypes';
import { computeEnvironmentLight, DEFAULT_ENVIRONMENT_LIGHTING } from '../scene/environmentMath';
import type { EnvironmentLightingState, SceneLight3d, SceneMarker3d, SceneObject3d, SceneText3d, Vec3 } from '../types';
import type {
  LevelMetadataV2,
  MetadataLight,
  MetadataMarker,
  MetadataMinimap,
  MetadataVec3,
  TargetGameEngine,
} from './enginePackageTypes';

function r3(v: number): number {
  return Math.round(v * 1000) / 1000;
}

function toVec3(v: Vec3): MetadataVec3 {
  return { x: r3(v.x), y: r3(v.y), z: r3(v.z) };
}

function computeForwardDownDirection(rotDeg: Vec3): MetadataVec3 {
  const euler = new THREE.Euler(
    THREE.MathUtils.degToRad(rotDeg.x),
    THREE.MathUtils.degToRad(rotDeg.y),
    THREE.MathUtils.degToRad(rotDeg.z),
    'XYZ',
  );
  // Three.js SpotLight target sits at local (0, -1, 0)
  const dir = new THREE.Vector3(0, -1, 0).applyEuler(euler).normalize();
  return { x: r3(dir.x), y: r3(dir.y), z: r3(dir.z) };
}

function serializeLight(light: SceneLight3d): MetadataLight {
  return {
    id: light.id,
    name: light.name,
    kind: light.kind,
    position: toVec3(light.position),
    rotation: toVec3(light.rotation),
    direction: computeForwardDownDirection(light.rotation),
    color: light.color,
    intensity: r3(light.intensity),
    distance: r3(light.distance),
    castShadow: Boolean(light.castShadow),
    angleDeg: r3(light.angleDeg),
    penumbra: r3(light.penumbra),
    flicker: {
      enabled: Boolean(light.flicker?.enabled),
      mode: light.flicker?.mode ?? 'candle',
      speed: r3(light.flicker?.speed ?? 2.0),
      intensity: r3(light.flicker?.intensity ?? 45),
    },
  };
}

function serializeMarker(m: SceneMarker3d): MetadataMarker {
  const base = {
    id: m.id,
    name: m.name,
    kind: m.kind,
    tag: m.tag,
    color: m.color,
    notes: m.notes ?? '',
  };
  if (m.kind === 'spawn') {
    return {
      ...base,
      position: toVec3(m.position),
      rotation: { x: 0, y: r3(m.rotationY), z: 0 },
      scale: { x: 1, y: 1, z: 1 },
      rotationY: r3(m.rotationY),
      role: m.role,
      eventTag: '',
      triggerOnce: false,
      points: [],
      coverHeight: '',
      coverHeightMeters: 0,
      side: '',
      closed: false,
      waitSeconds: 0,
      moveSpeed: 0,
    };
  }
  if (m.kind === 'trigger') {
    return {
      ...base,
      position: toVec3(m.position),
      rotation: toVec3(m.rotation),
      scale: toVec3(m.scale),
      rotationY: r3(m.rotation.y),
      role: '',
      eventTag: m.eventTag,
      triggerOnce: Boolean(m.triggerOnce),
      points: [],
      coverHeight: '',
      coverHeightMeters: 0,
      side: '',
      closed: false,
      waitSeconds: 0,
      moveSpeed: 0,
    };
  }
  if (m.kind === 'cover') {
    const first = m.points[0] ?? { x: 0, y: 0, z: 0 };
    return {
      ...base,
      position: toVec3(first),
      rotation: { x: 0, y: 0, z: 0 },
      scale: { x: 1, y: 1, z: 1 },
      rotationY: 0,
      role: '',
      eventTag: '',
      triggerOnce: false,
      points: m.points.map(toVec3),
      coverHeight: m.coverHeight,
      coverHeightMeters: COVER_HEIGHT_METERS[m.coverHeight],
      side: m.side,
      closed: false,
      waitSeconds: 0,
      moveSpeed: 0,
    };
  }
  const first = m.points[0] ?? { x: 0, y: 0, z: 0 };
  return {
    ...base,
    position: toVec3(first),
    rotation: { x: 0, y: 0, z: 0 },
    scale: { x: 1, y: 1, z: 1 },
    rotationY: 0,
    role: '',
    eventTag: '',
    triggerOnce: false,
    points: m.points.map(toVec3),
    coverHeight: '',
    coverHeightMeters: 0,
    side: '',
    closed: Boolean(m.closed),
    waitSeconds: r3(m.waitSeconds),
    moveSpeed: r3(m.moveSpeed),
  };
}

export interface BuildEngineMetadataParams {
  targetEngine: TargetGameEngine;
  projectName: string;
  environment?: EnvironmentLightingState;
  objects: readonly SceneObject3d[];
  lights: readonly SceneLight3d[];
  markers: readonly SceneMarker3d[];
  texts: readonly SceneText3d[];
  minimapMeta: MinimapMetadata | null;
}

export function buildEngineMetadataV2(params: BuildEngineMetadataParams): LevelMetadataV2 {
  const env = { ...DEFAULT_ENVIRONMENT_LIGHTING, ...params.environment };
  const computed = computeEnvironmentLight(env);
  const sunPos = new THREE.Vector3(computed.sunPosition[0], computed.sunPosition[1], computed.sunPosition[2]);
  const sunDir = sunPos.clone().negate().normalize();

  const mm = params.minimapMeta;
  const minimap: MetadataMinimap = mm
    ? {
        enabled: true,
        fileName: 'minimap.png',
        projection: 'top-down-ortho',
        worldMinX: r3(mm.minX),
        worldMaxX: r3(mm.maxX),
        worldMinZ: r3(mm.minZ),
        worldMaxZ: r3(mm.maxZ),
        imageWidth: mm.widthPx,
        imageHeight: mm.heightPx,
        pixelsPerMeterX: r3(mm.widthPx / Math.max(0.001, mm.maxX - mm.minX)),
        pixelsPerMeterZ: r3(mm.heightPx / Math.max(0.001, mm.maxZ - mm.minZ)),
      }
    : {
        enabled: false,
        fileName: '',
        projection: 'top-down-ortho',
        worldMinX: 0,
        worldMaxX: 0,
        worldMinZ: 0,
        worldMaxZ: 0,
        imageWidth: 0,
        imageHeight: 0,
        pixelsPerMeterX: 0,
        pixelsPerMeterZ: 0,
      };

  return {
    schemaVersion: 2,
    exporter: 'WorldBuilder Studio',
    targetEngine: params.targetEngine,
    projectName: params.projectName,
    exportedAt: new Date().toISOString(),
    coordinateSystem: { rightHanded: true, upAxis: 'Y', metersPerUnit: 1 },
    environment: {
      timeOfDay: r3(env.timeOfDay),
      sunAzimuthDeg: r3(env.sunAzimuthDeg),
      sunElevationDeg: r3(computed.effectiveElevationDeg),
      shadowsEnabled: Boolean(env.shadowsEnabled),
      skyColor: computed.skyColor,
      sunColor: computed.sunColor,
      sunIntensity: r3(computed.sunIntensity),
      sunPosition: { x: r3(sunPos.x), y: r3(sunPos.y), z: r3(sunPos.z) },
      sunDirection: { x: r3(sunDir.x), y: r3(sunDir.y), z: r3(sunDir.z) },
      fog: {
        mode: env.fogMode ?? 'none',
        color: env.fogColor ?? '#cbd5e1',
        near: r3(env.fogNear ?? 10),
        far: r3(env.fogFar ?? 80),
        density: Math.round((env.fogDensity ?? 0.02) * 10000) / 10000,
      },
      exposure: r3(env.exposure ?? 1.0),
      bloom: {
        enabled: Boolean(env.bloomEnabled),
        strength: r3(env.bloomStrength ?? 0.35),
        threshold: r3(env.bloomThreshold ?? 0.85),
        radius: r3(env.bloomRadius ?? 0.4),
      },
    },
    lights: params.lights.map(serializeLight),
    markers: params.markers.map(serializeMarker),
    texts: params.texts.map((tx) => ({
      id: tx.id,
      name: tx.name,
      text: tx.text,
      position: toVec3(tx.position),
      rotation: toVec3(tx.rotation),
      scale: toVec3(tx.scale),
      fontSize: tx.fontSize,
      color: tx.color,
      orientation: tx.orientation,
    })),
    objects: params.objects.map((o) => ({
      id: o.id,
      name: o.name,
      kind: o.kind,
      position: toVec3(o.position),
      rotation: toVec3(o.rotation),
      scale: toVec3(o.scale),
      minimapTag: o.minimapTag,
    })),
    minimap,
  };
}
