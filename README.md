<div align="center">
  <img src="public/applogo.png" alt="WorldBuilder Studio" width="96" height="96" />
  <h1>WorldBuilder Studio</h1>
  <p><strong>Offline-first 2D World Map Editor &amp; 3D Level Designer for Windows</strong></p>
  <p>
    <a href="https://github.com/PhoPc/worldbuilderapp/releases">
      <img src="https://img.shields.io/github/v/release/PhoPc/worldbuilderapp?style=flat-square&color=dfa224" alt="Latest Release" />
    </a>
    <img src="https://img.shields.io/badge/Tauri-v2-24C8DB?style=flat-square&logo=tauri&logoColor=white" alt="Tauri v2" />
    <img src="https://img.shields.io/badge/Three.js-WebGL-000000?style=flat-square&logo=threedotjs&logoColor=white" alt="Three.js" />
    <img src="https://img.shields.io/badge/Platform-Windows%20x64-0078D6?style=flat-square&logo=windows&logoColor=white" alt="Windows x64" />
  </p>
</div>

---

**WorldBuilder Studio** is a lightweight desktop application built with **Tauri v2**, **React**, and **Three.js** for designing 2D world maps and blocking out interactive 3D levels — completely offline, with native file I/O and fast startup.

## Download

Grab the latest Windows x64 build from the **[Releases](https://github.com/PhoPc/worldbuilderapp/releases)** page:

* **`WorldBuilder Studio_1.0.0_x64-setup.exe`** (~3.3 MB) — NSIS installer (current-user install, no admin privileges required).
* **`worldbuilder-studio.exe`** (~11.3 MB) — Standalone portable executable.

> Requires Microsoft Edge WebView2 Runtime (pre-installed on Windows 10 and Windows 11).

---

## Features

### 2D World Map Editor (`.wb2d`)
* **Multi-Layer Canvas:** Layer management with visibility, opacity, and ordering controls.
* **Drawing & Composition Tools:** Custom brush textures, color ring picker, flood fill, drag-and-drop stamp library, and 2D text tool.
* **High-Performance 2D Morph:** RAM-buffered, `requestAnimationFrame`-coalesced morphing for responsive editing even when zoomed out.
* **Multi-Format Export:** Live preview export with custom dimensions to **PNG**, **JPG**, **WebP**, and **SVG**.

### 3D Level Designer (`.wb3d`)
* **Drag-and-Drop Level Blocking:** Place primitives (Cube, Cylinder, Sphere, Triangular Prism, Floor Plane, Terrain), Point/Spot lights, 3D text labels, and custom **`.glb` / `.obj`** models directly onto surfaces with raycasting and grid snapping.
* **Terrain Sculpting & Paint Brush:** Real-time heightfield sculpting (*Raise, Lower, Smooth, Flatten, Noise*) combined with a `512×512` paint layer (presets, custom color, eraser, falloff, single-step Undo/Redo, and full `.wb3d` / `.glb` / Minimap export integration).
* **Object Morphing:** Non-destructive Taper, Bend, Twist, centered Shear X/Z, and Inflate/Shrink deformations with pivot alignment preserved.
* **Lighting, Environment & 3D Labels:** Dynamic time-of-day sun and shadows, Point/Spot light **Flicker** presets (*Candle, Fluorescent, Pulse, Faulty*), and `World 3D` / `Billboard` text labels with toggleable outlines.
* **Camera Modes & BVH Walk Mode:**
  * **Perspective** (with dolly-through close-range zoom and consistent panning), **Orthographic**, and **Free Fly** (`RMB + WASD/QE`).
  * **Walk (Pegman) Mode:** Real mesh collision detection powered by `three-mesh-bvh`, O(1) terrain height queries, smooth ramp traversal, wall sliding, and thin-wall tunneling protection.
  * Custom screen-space anti-aliased world grid (`fwidth` shader with grazing-angle fade).
* **Minimap & 3D Export:** Export scenes to **`.glb`** / **JSON**, or render orthographic **Top-Down** and **Isometric** minimaps (*Shaded, Tactical, B&W Mask, SVG*) with optional 3D labels.

### Workspace & UI
* **Native Desktop Shell:** Frameless Tauri v2 window, native file/folder pickers, binary IPC with full Unicode path support, auto-save drafts, and unsaved-changes exit protection.
* **Drafting Studio Theme:** Offline-bundled `IBM Plex Sans` & `IBM Plex Mono` fonts, **Dark (Carbon & Amber)** and **Light (Warm Paper)** themes, customizable keybindings, and full **English / Turkish (`EN` / `TR`)** localization.

---

## Core Shortcuts (3D Editor)

| Action | Shortcut |
| --- | --- |
| Select / Move / Rotate / Scale / Morph | `Q` / `W` / `E` / `R` / `M` (or `1`–`5`) |
| Duplicate / Delete / Focus Selected | `Ctrl+D` / `Del` / `F` |
| Undo / Redo / Save | `Ctrl+Z` / `Ctrl+Y` / `Ctrl+S` |
| Free Camera Fly | Hold `RMB` + `WASD` / `Q` / `E` (`Shift` boost, Wheel speed) |
| Walk Mode | `WASD` Move, `Space` Jump, `Shift` Sprint, `Esc` Exit |

*(All shortcuts can be customized inside **Settings → Keybindings**.)*

---

## Tech Stack

* **Desktop & Backend:** Tauri v2, Rust (`tauri-plugin-dialog`, `tauri-plugin-fs`, raw binary IPC)
* **Frontend:** React 19, TypeScript, Vite, Tailwind CSS, Zustand
* **3D Engine:** Three.js, React Three Fiber, Drei, `three-mesh-bvh`
* **2D Engine:** HTML5 Canvas / Konva
* **Typography:** `@fontsource/ibm-plex-sans`, `@fontsource/ibm-plex-mono`

---

## Building from Source

### Prerequisites
* [Node.js](https://nodejs.org/) (v20+)
* [Rust & Cargo](https://www.rust-lang.org/tools/install) (with MSVC build tools on Windows)

### Commands

```bash
# Install dependencies
npm install

# Run web preview in browser ([http://127.0.0.1:5173](http://127.0.0.1:5173))
npm run dev

# Run native Tauri desktop app in dev mode
npm run desktop:dev

# Build production Windows .exe and NSIS installer
npm run desktop:build
```

Built artifacts are generated under:
* `src-tauri/target/release/worldbuilder-studio.exe`
* `src-tauri/target/release/bundle/nsis/WorldBuilder Studio_1.0.0_x64-setup.exe`

---

## Project Structure

```text
worldbuilderapp/
├── src/
│   ├── app/                  # Root app shell, theme provider, project coordinator
│   ├── features/
│   │   ├── hub/              # Startup hub, recent projects, preferences
│   │   ├── map2d/            # 2D map editor, canvas engines, layers, export
│   │   └── level3d/          # 3D scene, BVH walk physics, terrain, morph, minimap
│   ├── shared/               # Reusable UI components, i18n (en/tr), Tauri bridge, storage
│   └── styles/               # Custom form controls & studio styling
├── src-tauri/                # Tauri v2 Rust backend, capabilities, icons, bundle config
└── public/                   # Static assets (applogo.png)
```