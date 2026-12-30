import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

interface AntiAliasedGridProps {
  cellColor: string;
  sectionColor: string;
  isOrtho: boolean;
  fadeDistance: number;
}

const VERTEX_SHADER = `
varying vec3 vWorldPos;
void main() {
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vWorldPos = worldPosition.xyz;
  gl_Position = projectionMatrix * viewMatrix * worldPosition;
}
`;

const FRAGMENT_SHADER = `
uniform vec3 uCellColor;
uniform vec3 uSectionColor;
uniform float uFadeDistance;
uniform float uIsOrtho;
uniform vec3 uCamPos;
varying vec3 vWorldPos;

void main() {
  vec2 fw1 = max(fwidth(vWorldPos.xz), vec2(0.0001));
  vec2 grid1 = abs(fract(vWorldPos.xz - 0.5) - 0.5) / fw1;
  float line1 = 1.0 - min(min(grid1.x, grid1.y), 1.0);
  float moire1 = 1.0 - smoothstep(0.28, 0.78, max(fw1.x, fw1.y));
  line1 *= moire1;

  vec2 c5 = vWorldPos.xz / 5.0;
  vec2 fw5 = max(fwidth(c5), vec2(0.0001));
  vec2 grid5 = abs(fract(c5 - 0.5) - 0.5) / fw5;
  float line5 = 1.0 - min(min(grid5.x, grid5.y), 1.0);
  float moire5 = 1.0 - smoothstep(0.28, 0.78, max(fw5.x, fw5.y));
  line5 *= moire5;

  vec3 viewDir = normalize(cameraPosition - vWorldPos);
  float grazing = uIsOrtho > 0.5 ? 1.0 : smoothstep(0.03, 0.24, abs(viewDir.y));

  float distXZ = length(vWorldPos.xz - uCamPos.xz);
  float radial = 1.0 - smoothstep(uFadeDistance * 0.45, uFadeDistance, distXZ);

  float a1 = line1 * 0.42;
  float a5 = line5 * 0.85;
  float alpha = max(a1, a5) * grazing * radial;
  if (alpha < 0.004) discard;

  vec3 color = mix(uCellColor, uSectionColor, clamp(line5, 0.0, 1.0));
  gl_FragColor = vec4(color, alpha);
}
`;

export function AntiAliasedGrid({
  cellColor,
  sectionColor,
  isOrtho,
  fadeDistance,
}: AntiAliasedGridProps) {
  const meshRef = useRef<THREE.Mesh | null>(null);

  const geometry = useMemo(() => {
    const geo = new THREE.PlaneGeometry(2400, 2400);
    geo.rotateX(-Math.PI / 2);
    return geo;
  }, []);

  const uniforms = useMemo(
    () => ({
      uCellColor: { value: new THREE.Color(cellColor) },
      uSectionColor: { value: new THREE.Color(sectionColor) },
      uFadeDistance: { value: fadeDistance },
      uIsOrtho: { value: isOrtho ? 1 : 0 },
      uCamPos: { value: new THREE.Vector3() },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: VERTEX_SHADER,
        fragmentShader: FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        depthTest: true,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: 2,
        polygonOffsetUnits: 2,
        uniforms,
      }),
    [uniforms],
  );

  useEffect(() => {
    uniforms.uCellColor.value.set(cellColor);
    uniforms.uSectionColor.value.set(sectionColor);
    uniforms.uFadeDistance.value = fadeDistance;
    uniforms.uIsOrtho.value = isOrtho ? 1 : 0;
  }, [cellColor, fadeDistance, isOrtho, sectionColor, uniforms]);

  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => material.dispose(), [material]);

  useFrame(({ camera }) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const snapX = Math.round(camera.position.x / 5) * 5;
    const snapZ = Math.round(camera.position.z / 5) * 5;
    mesh.position.set(snapX, -0.05, snapZ);
    uniforms.uCamPos.value.copy(camera.position);
  });

  return (
    <mesh
      ref={meshRef}
      geometry={geometry}
      material={material}
      position={[0, -0.05, 0]}
      renderOrder={-1}
      frustumCulled={false}
      raycast={() => null}
    />
  );
}
