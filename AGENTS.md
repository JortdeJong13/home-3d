# AGENTS.md — Bouwnummer 55 3D House Visualiser (`home-3d`)

This file is the canonical context & operating manual for AI agents working in `/Users/jortdejong/GitHub/home-3d/`. Read this file first in any new chat session.

---

## 1. Project Overview & Build Target
- **Subject**: Interactive, dimensionally accurate 3D architectural diorama visualiser for **Bouwnummer 55** (*Wonen aan de Hulk, Scharwoude* — two-under-one-roof house with attached *Berging* and `2.40 m` rear extension `B11a`).
- **Attached Context**: Right-hand neighbour **Bouwnummer 56** (`2.20 m` cutaway section in neutral greyscale) and a `~1.85 m` surrounding ground margin with a soft radial GLSL fade.
- **Standalone Build Output**: Compiles via Vite + `vite-plugin-singlefile` into a self-contained, offline-ready HTML file at `/Users/jortdejong/GitHub/home-3d/house-visualiser.html` (and `dist/index.html`).
- **Always Verify & Build + Commit Checkpoints**:
  After any code change, always run:
  ```bash
  npm run verify && npm run build
  ```
  and commit a clean Git checkpoint (`git add -A && git commit -m "..."`) when a task is completed.
- **No Self-Testing in Browser**:
  Do not launch a dev server or open/test the app in a browser yourself to visually validate the house — the user will validate the rendered house directly. Rely on `npm run verify && npm run build` for automated checks.

---

## 2. Canonical 3D Coordinate System (`1.0 = 1.00 metre`)
All internal geometry uses **metres** (`1.0 = 1.00 m`). Helper functions `m(...)` and `cm(...)` in `src/model/units.ts` attach provenance metadata (`verified_drawing` | `user_supplied` | `calculated` | `assumed`).

- **`X` axis (Left → Right, West → East)**:
  - `X = -5.00 m` (front-left plot corner) to `X = -4.28 m` (rear-left plot corner): Slanted left plot boundary (`10.87 m` front plot width, `10.15 m` rear plot width).
  - `X = -3.27 m` to `X = 0.00 m`: Attached *Berging* (`8 cm` left wall at `X = -3.27..-3.19 m`, `3.19 m` interior at `X = -3.19..0.00 m`).
  - `X = 0.00 m`: Outer face of main house left brick wall (`40 cm` thick).
  - `X = 0.40 m`: Inner face of main house left wall.
  - `X = 0.40 m` to `X = 5.57 m`: Main house interior width (**`5.17 m` / `517 cm`** across all floors).
  - `X = 5.57 m` to `X = 5.87 m`: Shared neighbour wall (*woningscheidende wand*, **`30 cm` thick**, centerline `X = 5.72 m`).
  - `X = 5.87 m`: Straight right plot boundary (`25.63 m` total length) and start of neighbour `bnr. 56` cutaway (`X = 5.87..8.05 m`).
- **`Z` axis (Rear → Front)**:
  - `Z = +5.00 m`: Front plot boundary (`5.00 m` front garden depth in front of `Z = 0.00 m`).
  - `Z = 0.00 m`: Outer face of main house front façade (`Voorgevel`).
  - `Z = -0.40 m`: Inner face of `40 cm` front exterior wall.
  - `Z = -10.06 m`: Inner face of `40 cm` upper-floor rear exterior wall (`9.66 m` base interior depth).
  - `Z = -10.46 m`: Outer face of upper-floor rear exterior wall (`10.46 m` base exterior depth).
  - `Z = -12.46 m`: Inner face of `40 cm` extended ground-floor rear wall (`9.66 m + 2.40 m B11a extension = 12.06 m` interior depth).
  - `Z = -12.86 m`: Outer face of extended ground-floor rear wall (`12.86 m` exterior depth).
  - `Z = -13.72 m`: Outer face of *Berging* rear wall (`0.86 m` protrusion behind extended house; *Berging* spans `Z = -7.45..-13.72 m`, inside length `5.99 m`, total length `6.27 m`).
  - `Z = -20.63 m`: Rear plot boundary (`7.77 m` back garden depth behind `Z = -12.86 m`).
- **`Y` axis (Vertical Elevation)**:
  - `Y = 0.00 m`: Ground floor finished floor level (*Peil*), `2.60 m` ceiling height.
  - `Y = +2.85 m`: 1st floor finished floor level (`2.60 m` ceiling + `0.25 m` slab), `2.60 m` ceiling height, and flat roof elevation of the *Berging* & `2.40 m` rear extension.
  - `Y = +5.70 m`: 2nd floor (*Zolder*) finished floor level (`2.85 m + 2.60 m + 0.25 m`).
  - `Y = +6.13 m`: Eaves gutter height (*goothoogte*, `+0.43 m` above Zolder floor).
  - `Y = +10.90 m`: Roof ridge height (*nokhoogte*, `+5.20 m` above Zolder floor; interior roof underside at `+10.24 m` / `+4.54 m` above Zolder floor with `0.66 m` vertical roof build-up).

---

## 3. Verified Dimensional Chains (`0.0 mm` Discrepancy)
All chains are automatically asserted by `npm run verify` (`src/scripts/verifyDimensions.ts`):

- **Wall Thicknesses**:
  - Main house outer walls (front, left, rear): **`40 cm` (`0.40 m`)**
  - Shared neighbour wall (*woningscheidende wand*): **`30 cm` (`0.30 m`)**
  - Load-bearing wall in front of stairs (Ground & 1st floor): **`12 cm` (`0.12 m`)**
  - Standard inner walls (Ground & 1st floor): **`7 cm` (`0.07 m`)**
  - Attic (*Zolder*) stair-hall (*Overloop*) inner walls: **`12.5 cm` (`0.125 m`)**
  - *Berging* front wall (with garage door): **`20 cm` (`0.20 m`)**; other *Berging* walls: **`8 cm` (`0.08 m`)**
- **Total Building Width (`914 cm`)**:
  `8 cm` (Berging left wall) + `319 cm` (Berging) + `40 cm` (Left outer wall) + `517 cm` (Main interior) + `30 cm` (Shared wall) = **`914 cm` (`9.14 m`)**.
- **Ground Floor Chains**:
  - Depth: `344 cm` (Woonkamer voor) + `12 cm` (Trapwand) + `242 cm` (Hal) + `7 cm` + `92 cm` (Toilet) + `7 cm` + `262 cm` (Keuken basis) = **`966 cm`** (`+ 240 cm` B11a extension = **`1206 cm`** interior / **`1286 cm`** exterior).
  - Width: `254 cm` (Hal) + `7 cm` (Wand) + `256 cm` (Woonkamer passage) = **`517 cm`**.
  - Hal/Toilet Width: `97 cm` (Niche) + `7 cm` (Wand) + `150 cm` (Toilet) = **`254 cm`**.
- **1st Floor Chains**:
  - Depth: `344 cm` (Slaapkamer 2) + `12 cm` (Trapwand) + `227 cm` (Overloop/Kast) + `7 cm` + `376 cm` (Badkamer/Kantoor) = **`966 cm`**.
  - Middle Width: `360 cm` (Overloop) + `7 cm` (Wand) + `150 cm` (Inloopkast) = **`517 cm`**.
  - Rear Width: `201 cm` (Badkamer) + `7 cm` (Wand) + `309 cm` (Kantoor) = **`517 cm`**.
- **2nd Floor (*Zolder*) Chains**:
  - Depth: `346 cm` (Zolder voor) + `12.5 cm` (Wand) + `225 cm` (Overloop) + `12.5 cm` (Wand) + `370 cm` (Zolder achter) = **`966 cm`**.
  - Right-side Party Wall & `H = 1.50 m` Contour Depth: `157.5 cm` (Front `1.50 m` contour zone) + `651 cm` (Middle party wall span) + `157.5 cm` (Rear `1.50 m` contour zone) = **`966 cm`**.
  - Width at `H = 1.50 m`: `74 cm` (Left eaves storage behind *knieschot*) + `178 cm` (Overloop) + `12.5 cm` (Wand) + `252.5 cm` (Zolder rechts) = **`517 cm`** (`443 cm` from left knieschot to shared wall; `364 cm` between left and right `H = 1.50 m` contour lines).
  - Overloop Door (`sf_door_overloop_to_zolder`): Positioned at `offsetAlongWall: 1.850 m` (center `Z = -5.710 m`, outer frame `Z = -6.200..-5.220 m`) on `sf_int_overloop_right` so its rear casing sits **`3.5 cm`** from the inner rear wall (`10.0 cm` clear doorway opening, matching VK-06) and its front casing clears the stairwell exit (`Z = -5.160 m`) by **`6.0 cm`** (`12.5 cm` clear to the door leaf).

---

## 4. Key Architectural & Visual Rules
1. **Exterior Wall Orientation & Trim**:
   - All owned exterior walls (`isExterior: true, !isNeighbour`) are oriented counter-clockwise in `(X, Z)` so their local `+Z` normal points **outward**.
   - Decorative red-brown brick frames (`hasTerracottaSurround`) and the front door arch (`hasArchTrim`) in `src/geometry/componentCatalog.ts` are mounted strictly on the exterior face (`+wallThickness / 2`), leaving interior walls clean white plaster.
2. **Floor Slabs Inside Outer Walls**:
   - Structural floor slabs (`buildStructuralSlabCollars` in `src/geometry/houseBuilder.ts`) span strictly between the inner faces of the exterior walls (`X: 0.40..5.57 m`), while exterior & shared party walls extend `25 cm` downward (`bottomY = -0.25 m`) so no white slab stripe or stairwell gap is ever visible on the yellow brick exterior.
3. **White Double-90°-Turn Staircases**:
   - Both the Ground→1st and 1st→2nd floor stairs use the centralized `instantiateWhiteDoubleTurnStaircase3D` prefab in `src/geometry/componentCatalog.ts` (14 treads with four winders per turn, white inner and outer stringers, newel posts and spindled balustrades).
   - Ground→1st is closed per B61.1 on 55.1. The open 1st→Zolder stair has a *stootbord* at entry and at the landing (§14.1), leaving the gaps between treads open.
4. **Intersecting Roof System (*Dwarskap* + *Langskap*) & Zolder Layout**:
   - Built via `buildRoofSlopeGeometries` and shared `ROOF_SPEC` in `src/geometry/houseBuilder.ts` so the main front-to-back *dwarskap* (`ridgeX = 2.985 m`) and perpendicular *langskap* (`nbRidgeZ = -5.23 m`) share exact 3D vertices along the diagonal valley lines (*kielkepers*) with zero gap, anthracite roof tiles outside, and white `interior_wall_plaster` undersides inside.
   - Includes mitered anthracite *gevelpannen* (verge tiles) along the front & rear gables, half-round *nokvorsten* (ridge caps) at `+10.90 m`, horizontal *bakgoten* (box gutters) + *klossen* along the eaves, a rear-left Velux *dakraam* cut into the left roof slope, and roof vents.
   - The perpendicular *langskap* wing above Bouwnummer 55's Zolder (`X: 2.985..5.87 m`) is colored in `roof_tile_anthracite`; only the neighbour section (`X: 5.87..10.05 m`) is `neighbour_roof_grey`.
   - Per *VK-06* and *Doorsnede AA*, Zolder has a continuous `1.00 m` high left *knieschot* (`sf_wall_left_eaves` at `X = 0.685 m`, inner face `0.72 m`, directly beneath the rear-left *dakraam*), and `1.50 m` right-side corner *knieschotten* aligned directly to the `1.50 m` interior roof/gable intersection (`X = 4.828 m`, outer face `4.863 m`; `Z = -1.934 m` / `-8.526 m`, outer face `-1.969 m` / `-8.491 m`).
5. **Scroll-Driven Assembly & Staggered Secondary/Furniture Drop**:
   - Scroll steps (`src/viewer/scrollTimeline.ts`): `0 · Kavel` → `1 · Begane Grond` → `2 · 1e Verdieping` → `3 · 2e Verdieping` → `4 · Kap`.
   - Secondary/furniture assets (`staggeredAssets`: the 14 *Oprit* pavers, *Tuinpoort*, Zolder WP warmtepomp unit, and any furniture in `PLACED_ASSETS`) drop right behind their floor (`8%–26%` start offset, `6.5 m` relative drop height) in a pseudo-random staggered cascade.
6. **Removed UI Toggles**:
   - Do **not** re-add the `Optie B33: Inloopkast Open` toggle (the 1st-floor walk-in closet is permanently enclosed) or the `Maatvoering & Bronnen` toggle (dimensions and provenance are inspected directly via the bottom-right selection card).
7. **Interactive Doors, Gate & Animated Assets (`src/viewer/interactiveDoors.ts`)**:
   - All architectural doors (`door_inner_standard_b77b`, `door_inner_living_glass_b72`, `door_entrance_front`, `door_garden_double_b13`, `door_berging_garage_double`, `door_berging_garden_rear`) and the timber `garden_gate` (*Tuinpoort*) are mounted on hinge pivots with stationary invisible doorway trigger meshes so they swing open smoothly on pointer hover and close when the pointer moves away.
   - Clicking a door/gate (without dragging the camera) toggles its `isPinned` state to keep it open while inspecting rooms.
   - Furniture assets in `PLACED_ASSETS` can also register hinged doors via `ctx.registerInteractiveDoor` in `AssetBuilderContext`.

---

## 5. Adding 3D Furniture & Assets in New Chats (Model & Token Efficiency)
- **Always Match Style & Exact Dimensions (Standing Requirement)**:
  - Every new 3D furniture item or asset **must** match the project's soft, warm, powdery matte architectural diorama aesthetic (high roughness `0.84–0.94`, near-zero metalness, subtle low-contrast procedural textures where appropriate) **and** faithfully match the reference product's real-world silhouette, proportions, materials, and details (always inspect provided product URLs/photos before modeling).
  - **Smooth, Ultra-Low-Contrast Wood Grain (Standing User Preference)**: All wood surfaces (oak vanities, cabinets, tables, bed frames/legs, shelves) **must** look silky smooth with **very low contrast** — wood grain/veins should be barely perceptible, never high-contrast, streaky, zebra-striped, knotty, speckled with pores, or textured with heavy bump/normal maps. Keep albedo tonal variation tightly bounded (**~8–15 RGB units** total between light and dark grain tones, matching `diningTableOak.ts` and `bedLivsonNo6.ts`), use only broad low-frequency grain waves, and omit wood-grain bump maps on furniture assets.
  - Overall dimensions (`W × D × H` in canonical metres) **must** be dimensionally accurate to the real product specification (sub-millimetre bounding-box accuracy, `Y = 0` flush on floor, centered in XZ) with realistic clearance to surrounding walls and furniture.
- See **[ASSET_WORKFLOW.md](file:///Users/jortdejong/GitHub/home-3d/ASSET_WORKFLOW.md)** for the step-by-step workflow to create and place 3D furniture/assets (`src/assets/items/<assetId>.ts` → register in `src/assets/assetRegistry.ts`).
- Every asset placed in `PLACED_ASSETS` automatically receives `category: 'furniture'` metadata and participates in the staggered drop animation on its floor.
- **Using Different Models Across Chats**:
  - You can start a new chat on any lighter/faster model for general placement, layout adjustments, or code edits, and either switch models in the chat selector when generating complex 3D asset geometry or ask the agent to delegate the 3D asset generation to a subagent/worker (`invoke_subagent` with `Model: "pro"` or `swarm` `add` with a specific model).

---

## 6. Repository Map
- `src/model/units.ts` — `m()`, `cm()`, provenance types and formatting.
- `src/model/materials.ts` — Semantic `MaterialId` palette for Day and Night modes.
- `src/model/houseData.ts` — Canonical dimensions (`HOUSE_DIMENSIONS`), walls (`getHouseWalls()`), and room floor slabs (`getRoomFloors()`).
- `src/geometry/componentCatalog.ts` — Reusable 3D architectural prefabs (`OPENING_PREFABS`, `instantiateOpeningPrefab3D`, `instantiateWhiteDoubleTurnStaircase3D`).
- `src/geometry/houseBuilder.ts` — Procedural 3D scene builder (`buildHouseScene`, `getZolderRoofUndersideY`, `buildPitchedRoofSystem`).
- `src/assets/assetTypes.ts` & `src/assets/assetRegistry.ts` — Modular 3D furniture/asset registry (`ASSET_PREFABS`, `PLACED_ASSETS`).
- `src/viewer/scrollTimeline.ts` — Scroll-driven floor & staggered furniture drop animation.
- `src/viewer/interactiveDoors.ts` — Hover-to-open and click-to-pin animation manager for doors, gate, and interactive furniture.
- `src/viewer/dayNightController.ts` — Day/Night lighting transition and 180° rotating celestial backdrop wheel.
- `src/viewer/cameraController.ts` — Orthographic isometric diorama camera controller.
- `src/scripts/verifyDimensions.ts` — Automated dimensional chain, wall orientation, roof intersection, and 3D scene verification suite.

---

## 7. House Reference Documents (`Wonen aan de Hulk` Workspace)
All house drawings, specifications, kitchen plans, and visual renders live directly in the sibling workspace `/Users/jortdejong/Documents/Wonen aan de Hulk/` (treat this folder as read-only reference material — do not create symlinks or copy files into `home-3d/`, and avoid reading personal legal/financial folders such as `Notaris/`, `Facturen /`, or `Inschrijving/` unless explicitly requested).

Use `Tekeningen/Verkooptekening.pdf` for the standard design and dimensions. For selected *meerwerk*, apply the changes shown in `Tekeningen/Tekening woonwensen 55.x.pdf` for the relevant floor (55.1 ground, 55.2 first, 55.3 attic). Use `Overeenkomsten/Technische omschrijving.pdf` for construction details and finishes.

### Technical Drawings & Specifications
| Path (under `/Users/jortdejong/Documents/Wonen aan de Hulk/`) | When to Use | Notes |
| --- | --- | --- |
| `Tekeningen/Verkooptekening.pdf` | Base architectural floorplans, exact room & wall dimensions, façade elevations (*Voor-/Achter-/Zijgevel*), and cross-sections (*Doorsnede AA*). | Primary source for verified base measurements (`VK-01`..`VK-06`). |
| `Tekeningen/Tekening woonwensen 55.1.pdf` | Ground floor (*Begane Grond*) layout with selected buyer options (e.g. `2.40 m` rear extension `B11a`, interior doors). | Option drawing; contains limited measurements. |
| `Tekeningen/Tekening woonwensen 55.2.pdf` | 1st floor (*1e Verdieping*) layout with selected buyer options (walk-in closet, bathroom, office). | Option drawing; contains limited measurements. |
| `Tekeningen/Tekening woonwensen 55.3.pdf` | 2nd floor (*Zolder*) layout with selected buyer options (overloop walls, *knieschotten*, *dakraam*, WP unit). | Option drawing; contains limited measurements. |
| `Tekeningen/Optietekeningen-twee-onder-een-kapwoningen.pdf` & `Situatie tekening.pdf` | Catalogue of standard builder options and site/plot orientation context. | Supplementary technical drawings. |
| `Overeenkomsten/Technische omschrijving.pdf` & `Koperskeuzes.pdf` | Material specifications, brickwork/roof tile/window frame finishes, wall build-ups, installation details, and selected buyer options. | Textual specification documents. |
| `Keuken/Tekening.pdf`, `Keuken/De Jong - 47359_1 - Alternatief - 1 - Aangepaste order.pdf`, & `Keuken/Leidingschema/47359_1_1_*.pdf` | Exact kitchen cabinetry layout, island dimensions, tall cabinet wall, cooking side, and electrical/plumbing schematics. | Primary source for kitchen geometry & appliances. |
| `Zonnepanelen plan.html` & `Hornbach deur.pdf` | Solar panel layout plan and specific door product reference. | Supplementary project files. |

### Visual Renders & Inspiration
| Path (under `/Users/jortdejong/Documents/Wonen aan de Hulk/`) | When to Use | Notes |
| --- | --- | --- |
| `Afbeeldingen/Woning.jpg` | Exterior architectural look & feel (yellow-tan brickwork, terracotta trim, dark roof tiles, gutters, front door). | Project exterior render. |
| `Afbeeldingen/Plattegrond.png` | High-level coloured overview of the floorplans and room arrangement. | Marketing overview; use `Verkooptekening.pdf` for exact dimensions. |
| `Afbeeldingen/Renders/Eetkamer*.png` | Interior dining/living mood, colour palette, and furniture styling inspiration. | Interior renders. |
| `Afbeeldingen/Renders/Garden layout.png` & `Garden.png` | Back garden, terrace, *Berging* exterior, and fence/gate layout inspiration. | Exterior garden renders. |
| `Keuken/Keuken rose groot.webp`, `Kraan rose.webp`, & `Kitchen area*.png` | Kitchen cabinetry/island colour, tap finish, and styling references. | Kitchen visual references. |
