import * as THREE from 'three';
import type { EnvironmentLightingState } from '../types';

export const DEFAULT_ENVIRONMENT_LIGHTING: EnvironmentLightingState = {
  timeOfDay: 13.5,
  sunAzimuthDeg: 42,
  sunElevationDeg: 58,
  useManualElevation: false,
  shadowsEnabled: true,
  fogMode: 'none',
  fogColor: '#cbd5e1',
  fogNear: 10,
  fogFar: 80,
  fogDensity: 0.02,
  exposure: 1.0,
  bloomEnabled: false,
  bloomStrength: 0.35,
  bloomThreshold: 0.85,
  bloomRadius: 0.4,
};

export interface ComputedEnvironment {
  skyColor: string;
  sunColor: string;
  sunIntensity: number;
  sunPosition: [number, number, number];
  hemiSkyColor: string;
  hemiGroundColor: string;
  hemiIntensity: number;
  isNight: boolean;
  effectiveElevationDeg: number;
}

const SUN_ORBIT_RADIUS = 58;

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function lerpColor(hexA: string, hexB: string, t: number): string {
  const c = new THREE.Color(hexA);
  c.lerp(new THREE.Color(hexB), clamp01(t));
  return `#${c.getHexString()}`;
}

export function formatTimeOfDay(hours: number): string {
  const wrapped = ((hours % 24) + 24) % 24;
  const h = Math.floor(wrapped);
  const m = Math.round((wrapped - h) * 60) % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function computeEnvironmentLight(env: EnvironmentLightingState): ComputedEnvironment {
  const hour = ((env.timeOfDay % 24) + 24) % 24;
  const isNightTime = hour < 5.5 || hour > 19.5;

  // Elevation driven by time-of-day solar arc unless manually overridden
  let autoElevation: number;
  if (hour >= 5.5 && hour <= 19.5) {
    const phase = (hour - 5.5) / 14;
    autoElevation = Math.sin(phase * Math.PI) * 76;
  } else {
    autoElevation = 32; // Moonlit angle for night readability
  }

  const effectiveElevationDeg = env.useManualElevation
    ? Math.max(2, Math.min(88, env.sunElevationDeg))
    : Math.max(2, Math.min(88, autoElevation));

  const azRad = THREE.MathUtils.degToRad(env.sunAzimuthDeg);
  const elRad = THREE.MathUtils.degToRad(effectiveElevationDeg);
  const horiz = Math.cos(elRad) * SUN_ORBIT_RADIUS;
  const sunPosition: [number, number, number] = [
    Math.sin(azRad) * horiz,
    Math.sin(elRad) * SUN_ORBIT_RADIUS,
    Math.cos(azRad) * horiz,
  ];

  // Daylight blend factor (0 = full night, 1 = midday)
  let dayFactor: number;
  if (hour >= 8.5 && hour <= 16.5) {
    dayFactor = 1;
  } else if (hour > 5.5 && hour < 8.5) {
    dayFactor = (hour - 5.5) / 3;
  } else if (hour > 16.5 && hour < 19.5) {
    dayFactor = 1 - (hour - 16.5) / 3;
  } else {
    dayFactor = 0;
  }

  // Warm sunset/sunrise glow factor (peaks at 6.8 and 18.0)
  const dawnPeak = Math.max(0, 1 - Math.abs(hour - 6.8) / 1.8);
  const duskPeak = Math.max(0, 1 - Math.abs(hour - 18.0) / 1.8);
  const goldenFactor = Math.max(dawnPeak, duskPeak);

  let skyColor = lerpColor('#0b1224', '#dbe7f5', dayFactor);
  skyColor = lerpColor(skyColor, '#e07a5f', goldenFactor * 0.6);

  let sunColor = lerpColor('#93b4f5', '#fff8eb', dayFactor);
  sunColor = lerpColor(sunColor, '#ff9a5a', goldenFactor * 0.78);

  const sunIntensity = isNightTime
    ? 0.14
    : Math.max(0.45, 0.45 + dayFactor * 1.45 - goldenFactor * 0.25);

  let hemiSkyColor = lerpColor('#1d2a4a', '#f1f5f9', dayFactor);
  hemiSkyColor = lerpColor(hemiSkyColor, '#f4a261', goldenFactor * 0.35);
  const hemiGroundColor = lerpColor('#090d16', '#526071', dayFactor);
  const hemiIntensity = isNightTime ? 0.16 : 0.32 + dayFactor * 0.62;

  return {
    skyColor,
    sunColor,
    sunIntensity,
    sunPosition,
    hemiSkyColor,
    hemiGroundColor,
    hemiIntensity,
    isNight: isNightTime,
    effectiveElevationDeg,
  };
}
