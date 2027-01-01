import type { EnginePackageOptions, TargetGameEngine } from './enginePackageTypes';

export function buildEngineReadme(
  targetEngine: TargetGameEngine,
  projectName: string,
  options: EnginePackageOptions,
): string {
  const files = ['level.glb', 'level_metadata.json'];
  if (options.includeMinimap) files.push('minimap.png');
  if (options.includeLoaderScript && targetEngine === 'godot4') files.push('worldbuilder_loader.gd');
  if (options.includeLoaderScript && targetEngine === 'unity') files.push('WorldBuilderLevelLoader.cs');
  files.push('IMPORT_README.txt');

  const header = [
    `WorldBuilder Studio — Game Engine Export Package`,
    `Project: ${projectName}`,
    `Target Engine: ${targetEngine.toUpperCase()}`,
    `Schema Version: 2 (Right-Handed, Y-Up, 1 unit = 1 meter)`,
    `Included Files: ${files.join(', ')}`,
    '',
  ];

  if (targetEngine === 'godot4') {
    return [
      ...header,
      'GODOT 4 — 3-STEP IMPORT GUIDE',
      '-----------------------------',
      '1. Copy all files from this package into a folder inside your Godot 4 project (e.g. res://levels/my_level/).',
      '2. Solid geometry leaf meshes already end with "-col" (Godot automatically creates StaticBody3D + CollisionShape3D). Non-collidable scatter layers (e.g. grass/bush) intentionally omit "-col".',
      '3. Create a Node3D in your scene, attach "worldbuilder_loader.gd", and run or toggle "rebuild_level". All generated nodes live under "WBGenerated" for safe re-importing. Use world_to_minimap_uv(pos) for TextureRect minimap tracking (top-left origin).',
      '',
    ].join('\n');
  }

  if (targetEngine === 'unity') {
    return [
      ...header,
      'UNITY — 3-STEP IMPORT GUIDE',
      '---------------------------',
      '1. Copy all files into your Unity project under Assets/Levels/MyLevel/ and import level.glb using glTFast or your preferred glTF importer.',
      '2. Add "WorldBuilderLevelLoader.cs" to an empty GameObject in your scene and drag "level_metadata.json" into its "metadataJson" slot.',
      '3. Press Play (or right-click component -> "Rebuild WorldBuilder Level"). Positions are auto-converted from right-handed (Three.js) to left-handed (Unity, Z-flip). Use WorldToMinimapUV(pos) for RawImage/Texture2D minimaps (bottom-left origin).',
      '',
    ].join('\n');
  }

  return [
    ...header,
    'GENERIC ENGINE — 3-STEP IMPORT GUIDE',
    '------------------------------------',
    '1. Import "level.glb" into your 3D engine (scale: 1 unit = 1 meter, Y-up, right-handed).',
    '2. Parse "level_metadata.json" (schemaVersion: 2) for environment, fog, bloom, lights (+ flicker), markers (spawn/trigger/cover/patrol), and 3D labels.',
    '3. If included, map world XZ positions to "minimap.png" using minimap.worldMinX/MaxX/MinZ/MaxZ and imageWidth/Height.',
    '',
  ].join('\n');
}
