import * as THREE from 'three';
import type { Vec3 } from '../types';

const THUMB_SIZE = 128;

export function renderModelThumbnail(templateGroup: THREE.Group, baseSize: Vec3): string {
  const renderer = new THREE.WebGLRenderer({
    alpha: true,
    antialias: true,
    preserveDrawingBuffer: true,
  });

  try {
    renderer.setSize(THUMB_SIZE, THUMB_SIZE, false);
    renderer.setPixelRatio(1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0x000000, 0);

    const scene = new THREE.Scene();
    const hemi = new THREE.HemisphereLight('#f8fafc', '#475569', 1.15);
    const key = new THREE.DirectionalLight('#ffffff', 1.4);
    key.position.set(8, 12, 10);
    const fill = new THREE.DirectionalLight('#cbd5e1', 0.55);
    fill.position.set(-8, 5, -6);
    scene.add(hemi, key, fill);

    const clone = templateGroup.clone(true);
    scene.add(clone);

    const radius = Math.max(0.35, Math.hypot(baseSize.x, baseSize.y, baseSize.z) * 0.5);
    const center = new THREE.Vector3(0, baseSize.y * 0.5, 0);
    const fov = 40;
    const distance = (radius / Math.sin(THREE.MathUtils.degToRad(fov * 0.5))) * 1.18;

    const camera = new THREE.PerspectiveCamera(fov, 1, Math.max(0.02, distance * 0.05), distance * 6);
    const dir = new THREE.Vector3(1, 0.72, 1.05).normalize();
    camera.position.copy(center).addScaledVector(dir, distance);
    camera.lookAt(center);
    camera.updateProjectionMatrix();

    renderer.render(scene, camera);
    const dataUrl = renderer.domElement.toDataURL('image/png');
    scene.remove(clone);
    return dataUrl;
  } finally {
    renderer.dispose();
    renderer.forceContextLoss();
  }
}
