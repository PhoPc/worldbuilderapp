import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { useLevel3dStore } from '../store/useLevel3dStore';

function BloomPostProcessor({
  strength,
  threshold,
  radius,
}: {
  strength: number;
  threshold: number;
  radius: number;
}) {
  const { gl, scene, camera, size } = useThree();

  const pipeline = useMemo(() => {
    const w = Math.max(1, size.width);
    const h = Math.max(1, size.height);
    const dpr = gl.getPixelRatio();
    const rt = new THREE.WebGLRenderTarget(Math.max(1, Math.round(w * dpr)), Math.max(1, Math.round(h * dpr)), {
      type: THREE.HalfFloatType,
      samples: gl.capabilities.isWebGL2 ? 4 : 0,
    });
    const composer = new EffectComposer(gl, rt);
    composer.setPixelRatio(dpr);
    composer.setSize(w, h);
    const renderPass = new RenderPass(scene, camera);
    const bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), strength, radius, threshold);
    const outputPass = new OutputPass();
    composer.addPass(renderPass);
    composer.addPass(bloomPass);
    composer.addPass(outputPass);
    return { composer, renderPass, bloomPass, outputPass, rt };
    // Recreate pipeline only when WebGL context or initial mount changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl]);

  // Update bloom parameters without rebuilding render targets
  useEffect(() => {
    pipeline.bloomPass.strength = Math.max(0, Math.min(3, strength));
    pipeline.bloomPass.threshold = Math.max(0, Math.min(2, threshold));
    pipeline.bloomPass.radius = Math.max(0, Math.min(1, radius));
  }, [pipeline, radius, strength, threshold]);

  // Keep composer & bloom pass matched to viewport resize / pixel ratio
  useEffect(() => {
    const w = Math.max(1, size.width);
    const h = Math.max(1, size.height);
    const dpr = gl.getPixelRatio();
    pipeline.composer.setPixelRatio(dpr);
    pipeline.composer.setSize(w, h);
    pipeline.bloomPass.resolution.set(w, h);
  }, [gl, pipeline, size.height, size.width]);

  // Clean GPU teardown when Bloom is disabled or viewport unmounts
  useEffect(() => {
    return () => {
      gl.setRenderTarget(null);
      pipeline.bloomPass.dispose();
      pipeline.outputPass.dispose();
      pipeline.renderPass.dispose();
      pipeline.composer.renderTarget1.dispose();
      pipeline.composer.renderTarget2.dispose();
      pipeline.rt.dispose();
      pipeline.composer.dispose();
    };
  }, [gl, pipeline]);

  // Priority 1 takes over rendering and syncs active camera every frame (Editor / FPS / TPS / Iso)
  useFrame((state) => {
    pipeline.renderPass.scene = state.scene;
    pipeline.renderPass.camera = state.camera;
    pipeline.composer.render();
  }, 1);

  return null;
}

export function SceneAtmosphere() {
  const { gl, scene } = useThree();
  const env = useLevel3dStore((s) => s.environment);

  const fogMode = env.fogMode ?? 'none';
  const fogColor = env.fogColor ?? '#cbd5e1';
  const fogNear = Math.max(0.1, env.fogNear ?? 10);
  const fogFar = Math.max(fogNear + 1, env.fogFar ?? 80);
  const fogDensity = Math.max(0.0005, Math.min(0.2, env.fogDensity ?? 0.02));
  const exposure = Math.max(0.5, Math.min(2.0, env.exposure ?? 1.0));
  const bloomEnabled = Boolean(env.bloomEnabled);

  useEffect(() => {
    if (fogMode === 'linear') {
      scene.fog = new THREE.Fog(fogColor, fogNear, fogFar);
    } else if (fogMode === 'exp2') {
      scene.fog = new THREE.FogExp2(fogColor, fogDensity);
    } else {
      scene.fog = null;
    }
    return () => {
      scene.fog = null;
    };
  }, [fogColor, fogDensity, fogFar, fogMode, scene]);

  useEffect(() => {
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = exposure;
    return () => {
      gl.toneMappingExposure = 1.0;
    };
  }, [exposure, gl]);

  // Zero GPU overhead when Bloom is disabled
  if (!bloomEnabled) return null;

  return (
    <BloomPostProcessor
      strength={env.bloomStrength ?? 0.35}
      threshold={env.bloomThreshold ?? 0.85}
      radius={env.bloomRadius ?? 0.4}
    />
  );
}
