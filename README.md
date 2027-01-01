<div align="center">

# WorldBuilder Studio

**A lightweight, offline-first 2D Cartography & 3D Level Design Studio for Indie Game Developers.**

[![Latest Release](https://img.shields.io/github/v/release/PhoPc/worldbuilderapp?style=for-the-badge&color=d97706)](https://github.com/PhoPc/worldbuilderapp/releases/latest)
[![Platform](https://img.shields.io/badge/Windows-x64%20(Tauri%20v2)-0ea5e9?style=for-the-badge)](https://github.com/PhoPc/worldbuilderapp/releases/latest)
[![Tech Stack](https://img.shields.io/badge/React%2019%20%E2%80%A2%20Three.js%20%E2%80%A2%20Rust-1e293b?style=for-the-badge)](#architecture--tech-stack)
[![i18n](https://img.shields.io/badge/Languages-EN%20%7C%20TR-16a34a?style=for-the-badge)](#desktop-experience--ui)

**[Download for Windows (`v1.3.1`)](https://github.com/PhoPc/worldbuilderapp/releases/latest)** · **[Features](#key-features)** · **[Game Engine Pipeline](#game-engine-export-pipeline-godot-4--unity)** · **[Build from Source](#building-from-source)**

<br />

<img src="docs/screenshots/hero-3d-dark.png" alt="WorldBuilder Studio 3D Level Editor — Dark Theme" width="100%" />

</div>

---

## Overview

**WorldBuilder Studio** bridges 2D world cartography and 3D greybox level blocking in a single ~3.5 MB Windows desktop app (built with **Tauri v2**, **React 19**, **Three.js / R3F**, and **Konva**). Sketch an island or floor plan in the 2D editor, elevate it into a walkable 3D terrain or greybox layout with one click, carve doors/windows, place tactical gameplay markers, playtest in **FPS / Third-Person / Isometric** cameras, and export a ready-to-run package straight into **Godot 4** or **Unity**.

---

## Downloads (Windows x64)

Grab the latest binaries from **[GitHub Releases](https://github.com/PhoPc/worldbuilderapp/releases/latest)**:

| Package | Size | Notes |
| :--- | :--- | :--- |
| **`WorldBuilder Studio_1.3.1_x64-setup.exe`** | ~3.48 MB | **Recommended** — Per-user NSIS installer (no admin required). Automatically registers `.wb2d` and `.wb3d` double-click file associations. |
| **`worldbuilder-studio.exe`** | ~11.56 MB | Standalone portable executable. |

> Requires **Microsoft Edge WebView2 Runtime** (pre-installed on Windows 10/11).

---

## Key Features

### 3D Level Design Studio
* **Primitives, Terrain & Morphing:** Build with Cubes, Cylinders, Spheres, Triangular Prisms, Floor Planes, and `49×49` sculptable **Terrain** (*Raise, Lower, Smooth, Flatten, Noise*) with `512×512` surface color painting and world-space tiled textures.
* **Non-Destructive CSG Cutouts:** Drag-and-drop **Door (`1.2×2.3 m`)** and **Window (`1.6×1.2 m`)** cutouts—or turn any Cube/Cylinder into a cutout volume—powered by `three-bvh-csg`. Works on both primitive blocks and **Spline Walls** with live shadow updates and walkable openings.
* **Spline Builder (`Road` / `Wall` / `Fence`):** Point-based curves and polygons with terrain-conforming roads, watertight miter-joined walls (CSG-ready with clean 90° corners & closed loops), and post-and-rail fences.
* **60 FPS Foliage & Prop Scatter Brush (`THREE.InstancedMesh`):** Paint and erase up to `2,000` instances per layer using 5 procedural low-poly presets (*Pine, Tree, Rock, Bush, Grass*) or import custom **`.glb` / `.obj`** models directly from the Scatter panel. Supports min spacing, max slope, normal alignment, optional Walk collision, and automatic **terrain sculpt height syncing**.
* **Outliner, Multi-Selection, Prefabs & Starter Kit:** Searchable/filterable Scene Outliner, `Shift+Click` shared-pivot gizmo, grouping (`Ctrl+G` / `Ctrl+Shift+G`), custom reusable Prefabs, plus an **8-piece built-in Starter Kit** (*Stairs, Ramp, Archway, Barricade, Crate, Barrel, Table, Street Lamp with live Point Light*).
* **Lighting, Atmosphere & Post-FX:** Point & Spot lights with **Flicker** presets, Time of Day sky/sun controls, Linear/Exp2 **Distance Fog** (*Match Sky*), `ACESFilmic` **Exposure**, one-click mood presets (*Clear, Morning Mist, Night / Noir*), and **zero-cost optional Bloom** (`UnrealBloomPass` + WebGL2 MSAA).

### Tactical Tools & Live Playtest Cameras
<p align="center">
  <img src="docs/screenshots/tactical-iso-walk.png" alt="Walk Mode — Orthographic Isometric Camera Preview" width="100%" />
</p>

* **FPS, Third-Person (`TPS`) & Orthographic Isometric (`Iso`) Playtest (`V`):** Walk your level with BVH collision physics (`three-mesh-bvh`), automatic `TPS` wall-collision camera pull-in, and true orthographic `Iso` camera (`Q`/`E` 45° yaw snap, `35°`/`50°` pitch, wheel zoom).
* **Crouch & Crouch-Sprint (`C` / `Shift`):** Toggle between `1.8 m` standing and `1.1 m` crouching height with ceiling-clearance checks to test low/high cover sightlines.
* **Gameplay Markers & 3D Ruler:** Place editor-only **Spawn Points** (*Player, Enemy, NPC, Objective*), **Trigger Boxes**, **Cover Lines** (*Low 1.1 m* / *High 2.1 m*), and **Patrol Paths** (with live loop/ping-pong route preview), toggleable in Walk Mode (`M`). Measure multi-segment **Distance (`m`)**, **Horizontal (`ΔXZ`)**, **Elevation (`ΔY`)**, and **Slope (`°`)** with the interactive 3D Ruler.
* **Minimap Generator:** Export top-down or angled **WebGL PNG** and **Vector SVG** minimaps with optional tactical marker overlays.

### 2D Map Editor & Cartography Helpers
<p align="center">
  <img src="docs/screenshots/2deditor.png" alt="2D Map Editor with Coastline Ripples, River, Compass Rose & Scale Bar" width="100%" />
</p>

* **Multi-Layer Canvas & Brushes:** Raster and object layers, custom textured brushes, stamp library, Morph tool (*Push, Bloat, Pinch, Swirl, Smooth*), Lasso & Bucket fills.
* **Interactive Vector Path / River Tool:** Place and drag live control points with Catmull-Rom smoothing, closed loops, and 4 presets (*Road, Tapered River, Dashed Route with arrows, Solid Ink*).
* **Fast EDT Coastline & Ripple Generator:** Linear-time Euclidean Distance Transform coastline outlines with `0–3` tapered water ripple rings written non-destructively to a new layer in a single Undo step.
* **Procedural Stamps & Symmetry Brush:** Vector **Compass Rose** (3 styles, `N/E/S/W` or `K/D/G/B`), **Scale Bar** (2 styles + quick ink swatches), and 6-mode **Symmetry Brush & Eraser** (*Vertical, Horizontal, Quad, Radial 6×, Radial 8×*) with export-clean guide overlays.

### 2D ↔ 3D Bridge (`Elevate to 3D`)
<p align="center">
  <img src="docs/screenshots/bridge-2d-to-3d.png" alt="Elevate 2D Map to 3D Modal — Live Heightmap & Wall Merge Preview" width="100%" />
</p>

* **Heightmap Terrain:** Sample all visible 2D layers or any single layer into a `49×49` aspect-locked 3D `Terrain` with Gaussian smoothing, invert option, and automatic **512×512 color baking** onto the terrain paint layer.
* **Greedy-Merged Greybox Walls:** Extract floor plans via *Alpha* or *Dark Ink* detection into minimal, watertight 3D wall blocks grouped under `2D Walls`—immediately ready for CSG door/window cutouts and Walk Mode collision.
* **Combined Mode (`Both`):** Elevate terrain and walls together with slope-aware wall footing so structures never float on hillsides.

### Game Engine Export Pipeline (Godot 4 & Unity)
<p align="center">
  <img src="docs/screenshots/engine-export-modal.png" alt="Export 3D Scene — Game Engine Package Modal" width="100%" />
</p>

Export either individual `.glb`/`.json` files or a complete **Game Engine Package** (as a `.zip` archive or directly to a project folder on Desktop):

| File in Package | Purpose |
| :--- | :--- |
| **`level.glb`** | Clean 3D level geometry. For **Godot 4**, automatically appends unique `-col` suffixes to leaf solid meshes, CSG walls, splines, and colliding scatter instances (skipping grass/bush, cutouts, and markers). |
| **`level_metadata.json`** | `schemaVersion: 2` Unity `JsonUtility`-compatible metadata containing lighting + flicker, fog/exposure/bloom, all tactical markers, 3D labels, and exact orthographic minimap calibration bounds (`worldMin/Max`, `pixelsPerMeter`). |
| **`minimap.png`** | World-calibrated `1024×1024` top-down orthographic map texture (`Shaded` or `Tactical`). |
| **`worldbuilder_loader.gd`** | Ready-to-run **Godot 4** `@tool` script reconstructing `WorldEnvironment`, flickering lights, `Marker3D` spawns, `Area3D` triggers, `Path3D` patrols, cover nodes, and `world_to_minimap_uv()`. |
| **`WorldBuilderLevelLoader.cs`** | Zero-dependency **Unity** `MonoBehaviour` handling right-handed → left-handed (`Z`-flip) conversion, `RenderSettings` fog, flickering lights, trigger `BoxCollider`s, and `WorldToMinimapUV()`. |
| **`IMPORT_README.txt`** | 3-step engine-specific setup guide. |

### Desktop Experience & UI
<p align="center">
  <img src="docs/screenshots/light-theme-overview.png" alt="WorldBuilder Studio — Warm Paper Light Theme & Starter Kit" width="100%" />
</p>

* **Dual Drafting Studio Themes:** **Carbon & Amber Dark** and **Warm Paper Light** with IBM Plex Sans / Mono typography.
* **Full Localization:** 100% English (`EN`) and Turkish (`TR`) interface parity.
* **Native Desktop Workflow:** Local `.wb2d` / `.wb3d` ZIP-archive project files with Windows Explorer double-click association, unsaved-change guards, and an in-app **GitHub Releases Update Checker** in the *About* modal.

---

## Essential 3D Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `Q` / `W` / `E` / `R` | Select / Move / Rotate / Scale tool |
| `M` | Terrain Morph brush *(or toggle Markers overlay in Walk Mode)* |
| `Shift + Click` | Multi-select objects, splines, lights, and markers |
| `Ctrl + G` / `Ctrl + Shift + G` | Group / Ungroup selection |
| `Ctrl + D` / `Del` / `F` | Duplicate / Delete / Focus camera on selection |
| `Ctrl + Z` / `Ctrl + Y` | Undo / Redo (single-step atomic actions) |
| `WASD` + `Shift` + `C` | Walk / Sprint / Crouch (`1.8 m` ↔ `1.1 m`) in Walk Mode |
| `V` / `Q` & `E` / `Esc` | Cycle `FPS`/`TPS`/`Iso` / Rotate Iso 45° / Exit Walk or active tool |

---

## Architecture & Tech Stack

* **Frontend:** React 19, TypeScript (strict, `0 any`), Vite, Tailwind CSS, Zustand
* **3D Engine:** Three.js (`0.188`), React Three Fiber, Drei, `three-mesh-bvh`, `three-bvh-csg`
* **2D Engine:** Konva / React-Konva, custom HTML5 Canvas 2D engines (EDT Coastline, Catmull-Rom Path, Symmetry Brush, Greedy Wall Merger)
* **Desktop Shell:** Tauri v2 (Rust backend, native file dialogs, validated IPC, NSIS installer with file associations)
* **Code Hygiene:** Modular `<= 300` lines/file architecture, zero cross-imports between `map2d` and `level3d` (decoupled via `src/shared/bridge/`), and `1:1` EN/TR i18n parity.

---

## Building from Source

### Prerequisites
* **Node.js** `20+` and **npm**
* **Rust** toolchain (`rustup`) + **Visual Studio Build Tools** (MSVC C++ workload on Windows) for Tauri desktop builds

### Commands

```bash
# 1. Clone and install dependencies
git clone [https://github.com/PhoPc/worldbuilderapp.git](https://github.com/PhoPc/worldbuilderapp.git)
cd worldbuilderapp
npm install

# 2. Run web development server
npm run dev

# 3. Run Tauri desktop development window
npm run desktop:dev

# 4. Typecheck & build production web bundle
npx tsc --noEmit
npm run build

# 5. Build Windows release .exe & NSIS installer
npm run desktop:build
```

Built Windows artifacts are written to:
* `src-tauri/target/release/worldbuilder-studio.exe`
* `src-tauri/target/release/bundle/nsis/WorldBuilder Studio_<version>_x64-setup.exe`

---

## License

MIT License — see [LICENSE](LICENSE) for details.