# AGENTS.md — Bouwnummer 55 3D House Visualiser (`home-3d`)

This file is the canonical context & operating manual for AI agents working in `/Users/jortdejong/GitHub/home-3d/`. Read this file first in any new chat session.

---

## 1. Project Overview & Build Target
- **Subject**: Interactive, metre-based 3D architectural diorama visualiser for **Bouwnummer 55** (*Wonen aan de Hulk, Scharwoude* — two-under-one-roof house with attached *Berging* and `2.40 m` rear extension `B11a`).
- **Attached Context**: Neighbour 56 shows the full width of the main dwelling and B11b in neutral grey. The neighbour's berging is omitted. The context ground extends 4.18 m past the neighbour's outer wall, matching the margin on the other sides. The right-hand blur builds from the plot boundary and the fade starts at the neighbour's outer wall. See `NEIGHBOUR_CONTEXT` in `houseData.ts` and `HOUSE_DIMENSIONS.surroundingContextMargin` in the same file.
- **Standalone Build Output**: Compiles via Vite + `vite-plugin-singlefile` into a self-contained, offline-ready HTML file at `/Users/jortdejong/GitHub/home-3d/house-visualiser.html` (and `dist/index.html`).
- **Always Verify & Build + Commit Checkpoints**:
  After any code change, always run:
  ```bash
  npm run verify && npm run build
  ```
  Commit a clean Git checkpoint when the task is complete. Check `git status --short` before editing and review the diff before staging. Include the tracked `house-visualiser.html` when the build changes it. Keep unrelated work out of the commit.
- **Automatic Push**: After each meaningful completed change, verify and build as required above, commit the checkpoint, then push it automatically to the branch's configured upstream. Do not wait for the user to end the chat. Keep unfinished experiments local, review outgoing commits before pushing, and never force-push. If pushing fails or would include unrelated unreviewed commits, report the issue without pushing them.
- **Build scope**: `npm run verify` runs the Node scene and dimension checks. `npm run build` type-checks, bundles the main viewer and copies the result to the repository root. The optional isolated asset preview uses `ASSET=<prefabId> npm run asset:build`. Deployment is separate.
- **No Self-Testing in Browser**:
  Do not launch a dev server or open/test the app in a browser yourself to visually validate the house — the user will validate the rendered house directly. Rely on `npm run verify && npm run build` for automated checks.

---

## 2. Canonical 3D Coordinate System (`1.0 = 1.00 metre`)
All internal geometry uses **metres** (`1.0 = 1.00 m`). Helper functions `m(...)` and `cm(...)` in `src/model/units.ts` attach provenance metadata (`verified_drawing` | `user_supplied` | `calculated` | `assumed`).

- **`X` axis (Left → Right from the street, towards bnr. 56)**:
  - `X = -5.00 m` (front-left plot corner) to `X = -4.28 m` (rear-left plot corner): Slanted left plot boundary (`10.87 m` front plot width, `10.15 m` rear plot width).
  - `X = -3.27 m` to `X = 0.00 m`: Attached *Berging* (`8 cm` left wall at `X = -3.27..-3.19 m`, `3.19 m` clear beside the house). Behind the extension, Z = −13.64..−12.86 m, the inside widens to 3.44 m (X = −3.19..+0.25 m). The rear wall spans 3.60 m.
  - `X = 0.00 m`: Outer face of main house left brick wall (`40 cm` thick).
  - `X = 0.40 m`: Inner face of main house left wall.
  - `X = 0.40 m` to `X = 5.57 m`: Main house interior width (**`5.17 m` / `517 cm`** across all floors).
  - `X = 5.57 m` to `X = 5.87 m`: Shared neighbour wall (*woningscheidende wand*, **`30 cm` thick**, centerline `X = 5.72 m`).
  - `X = 5.87 m`: Straight right plot boundary (`25.63 m` total length). The main volume of bnr. 56 extends to `X = 11.44 m`. The B11b extension continues the 30 cm party wall at `X = 5.57..5.87 m`.
- **`Z` axis (Rear garden → Street)**:
  - `Z = +5.00 m`: Front plot boundary (`5.00 m` front garden depth in front of `Z = 0.00 m`).
  - `Z = 0.00 m`: Outer face of main house front façade (`Voorgevel`).
  - `Z = -0.40 m`: Inner face of `40 cm` front exterior wall.
  - `Z = -10.06 m`: Inner face of `40 cm` upper-floor rear exterior wall (`9.66 m` base interior depth).
  - `Z = -10.46 m`: Outer face of upper-floor rear exterior wall (`10.46 m` base exterior depth).
  - `Z = -12.46 m`: Inner face of `40 cm` extended ground-floor rear wall (`9.66 m + 2.40 m B11a extension = 12.06 m` interior depth).
  - `Z = -12.86 m`: Outer face of extended ground-floor rear wall (`12.86 m` exterior depth).
  - `Z = -13.72 m`: Outer face of *Berging* rear wall (`0.86 m` protrusion behind extended house; *Berging* spans `Z = -7.45..-13.72 m`, inside length `5.99 m`, total length `6.27 m`).
  - `Z = -13.84 m`: Outer rear wall of bnr. 56 with the 3.60 m B11b extension.
  - `Z = -20.63 m`: Rear plot boundary (`7.77 m` back garden depth behind `Z = -12.86 m`).
- **`Y` axis (Vertical Elevation)**:
  - Floor group datums are 0.00 (*Peil*), +2.85 and +5.70 m. The ground-floor living, kitchen and hall tiles range from +1 to +6 mm above the flat lawn at 0 mm. Other finishes render 5 mm above each datum. Model ceilings are +2.60 and +5.45 m.
  - The assumed 25 cm floor build-up includes a 225 mm slab ending 25 mm below the datum, then a 30 mm finish (31 mm for the profiled ground-floor tiles). The flat roofs have a nominal +2.85 m level. Bitumen reaches +2.84 m and trim +2.87 m.
  - Eaves and ridge are model estimates. Section AA does not give explicit elevation dimensions.
  - `Y = +6.13 m`: Eaves gutter height (*goothoogte*, `+0.43 m` above Zolder floor).
  - `Y = +10.90 m`: Roof ridge height (*nokhoogte*, `+5.20 m` above Zolder floor; interior roof underside at `+10.24 m` / `+4.54 m` above Zolder floor with `0.66 m` vertical roof build-up at the ridge only).

---

## 3. Dimensional Chains & Placement Constraints

Use local axes. The owner’s solar plan uses approximately 161° for +Z, 341° for −Z and 251° for −X. Viewer lighting is illustrative. See [REVIEW.md](./REVIEW.md) for source conflicts, placement checks and remaining assumptions.
Use `src/model/houseData.ts` for dimension values and provenance, and `src/scripts/verifyDimensions.ts` for the specific assertions and tolerances. The checks cover selected chains, geometry and interactions. They do not compare the model directly with PDFs or establish visual accuracy.

- **Wall Thicknesses**:
  - Main house outer walls (front, left, rear): **`40 cm` (`0.40 m`)**
  - Shared neighbour wall (*woningscheidende wand*): **`30 cm` (`0.30 m`)**
  - Load-bearing wall in front of stairs (Ground & 1st floor): **`12 cm` (`0.12 m`)**
  - Standard inner walls (Ground & 1st floor): **`7 cm` (`0.07 m`)**
  - Attic (*Zolder*) stair-hall (*Overloop*) inner walls: **`12.5 cm` (`0.125 m`)** except the front wall (10 cm assumed to align with the stair edge)
  - *Berging* front wall (with garage door): **`20 cm` (`0.20 m`)**; other *Berging* walls: **`8 cm` (`0.08 m`)**
- **Total Building Width (`914 cm`)**:
  `8 cm` (Berging left wall) + `319 cm` (Berging) + `40 cm` (Left outer wall) + `517 cm` (Main interior) + `30 cm` (Shared wall) = **`914 cm` (`9.14 m`)**.
- **Ground Floor Chains**:
  - Depth: `344 cm` (Woonkamer voor) + `12 cm` (Trapwand) + `242 cm` (Hal) + `7 cm` + `92 cm` (Toilet) + `7 cm` + `262 cm` (Keuken basis) = **`966 cm`** (`+ 240 cm` B11a extension = **`1206 cm`** interior / **`1286 cm`** exterior).
  - Width: `254 cm` (Hal) + `7 cm` (Wand) + `256 cm` (Woonkamer passage) = **`517 cm`**.
  - Hal/Toilet Width: `97 cm` (Niche) + `7 cm` (Wand) + `150 cm` (Toilet) = **`254 cm`**.
- **1st Floor Chains**:
  - Depth: `344 cm` (Slaapkamer 2) + `12 cm` (Trapwand) + `227 cm` (Overloop) + `7 cm` + `376 cm` (Badkamer/Kantoor) = **`966 cm`**.
  - B33 closet depth at the 7 cm partition (VK-24) is 232 cm, Z = −6.23..−3.91 m. The parallel chain is 344 + 7 + 232 + 7 + 376 = 966 cm.
  - Middle Width: `360 cm` (Overloop) + `7 cm` (Wand) + `150 cm` (Inloopkast) = **`517 cm`**.
  - Rear Width: `201 cm` (Badkamer) + `7 cm` (Wand) + `309 cm` (Kantoor) = **`517 cm`**.
- **2nd Floor (*Zolder*) Chains**:
  - Depth: `346 cm` (Zolder voor) + `10 cm` (Voorwand, assumed) + `227.5 cm` (Overloop) + `12.5 cm` (Wand) + `370 cm` (Zolder achter) = **`966 cm`**.
  - Right-side Party Wall & `H = 1.50 m` Contour Depth: `157.5 cm` (Front `1.50 m` contour zone) + `651 cm` (Middle party wall span) + `157.5 cm` (Rear `1.50 m` contour zone) = **`966 cm`**.
  - At 1.50 m headroom the left and right contour lines are at X = 1.14 and 4.78 m. They are 3.64 m apart, with 4.43 m from the left line to the party wall. The 74 cm from X = 0.40 to 1.14 m includes usable floor in front of the knee wall.
  - The overloop partition spans X = 2.94..3.065 m. This gives 1.80 m from the left contour to the partition (drawing dimension 1.78 m, 2 cm difference retained at the stair edge) and 2.505 m from the partition to the party wall (drawing 2.53 m, difference −25 mm).
  - Overloop Door (`sf_door_overloop_to_zolder`): Positioned at `offsetAlongWall: 1.850 m` (center `Z = -5.710 m`, outer frame `Z = -6.200..-5.220 m`) on `sf_int_overloop_right` so its rear casing sits **`3.5 cm`** from the inner rear wall (`10.0 cm` modelled offset to the clear opening) and its front casing clears the stairwell exit (`Z = -5.160 m`) by **`6.0 cm`** (`12.5 cm` clear to the door leaf).

---

## 4. Key Architectural & Visual Rules
1. **Exterior Wall Orientation & Trim**:
   - All owned exterior walls (`isExterior: true, !isNeighbour`) are oriented counter-clockwise in `(X, Z)` so their local `+Z` normal points **outward**.
   - Decorative red-brown brick frames (`hasTerracottaSurround`) and the front door arch (`hasArchTrim`) in `src/geometry/componentCatalog.ts` are mounted strictly on the exterior face (`+wallThickness / 2`), leaving interior walls clean white plaster. The upper segment of the entrance arch follows the first floor. Preserve natural zinc gutters and grey PVC downpipes (`rain_pipe_pvc`, §25).
2. **Floor Slabs Inside Outer Walls**:
   - Structural floor slabs (`buildStructuralSlabCollars` in `src/geometry/houseBuilder.ts`) span strictly between the inner faces of the exterior walls (`X: 0.40..5.57 m`), while exterior & shared party walls extend `25 cm` downward (`bottomY = -0.25 m`) so no white slab stripe or stairwell gap is ever visible on the yellow brick exterior.
   - Keep door gaps above finishes and paving (§20). Toilet and bathroom have raised anthracite artificial stone thresholds (§14.2). Other interior openings continue the floor through the frame. Use `threshold_anthracite_stone` for exterior door sills (§25). B72 omits the hall door and frame at handover. The glass door is an owner addition.
3. **White Double-90°-Turn Staircases**:
   - Both the Ground→1st and 1st→2nd floor stairs use the centralized `instantiateWhiteDoubleTurnStaircase3D` prefab in `src/geometry/componentCatalog.ts` (14 treads with four winders per turn, white inner and outer stringers, newel posts and spindled balustrades).
   - Ground→1st is closed per B61.1 on 55.1. The open 1st→Zolder stair has a *stootbord* at entry and at the landing (§14.1), leaving the gaps between treads open.
4. **Intersecting Roof System (*Dwarskap* + *Langskap*) & Zolder Layout**:
   - In `src/geometry/houseBuilder.ts`, use `getZolderRoofTopY(x, z)` for the tile shell and `getZolderRoofUndersideY(x, z)` for interior headroom and wall clipping. The dwarskap ridge is at X = 2.985 m and the langskap ridge at Z = −5.23 m. The lining follows the VK-06 headroom contours with its own pitches and valley lines. Use `attic_roof_board` for the interior roof lining.
   - Includes mitered anthracite *gevelpannen* (verge tiles) along the front & rear gables, half-round *nokvorsten* (ridge caps) at `+10.90 m`, horizontal *bakgoten* (box gutters) + *klossen* along the eaves, a rear-left Velux *dakraam* cut into the left roof slope, and roof vents.
   - Owned slopes use profiled `roof_tile_ceramic` tiles with anthracite detailing. The grey neighbour roof starts at X = 5.87 m. Preserve the roof openings, valley flashing and ten individually staggered solar panels when editing the roof.
   - The 1.00 m left knieschot has separate front and rear runs at X = 0.802 m (room face 0.837 m), interrupted at the stairwell. The stair cheek ends at X = 0.767 m. The 1.50 m right corner walls have centrelines X = 4.815 m and Z = −1.940 / −8.520 m. See the `sf_wall_left_eaves*` and `sf_knieschot_*` wall specs.
   - `ATTIC_WINDOW` models an estimated standard rear-left skylight (0.82 × 1.18 m). Keep the cutout, reveals and interactive centre pivot aligned. VK-06 shows a standard window. B40 is a separate catalogue option (1.14 × 1.18 m with external shade), unconfirmed here. The owner’s solar plan assumes 0.78 × 1.18 m.
5. **Scroll-Driven Assembly & Staggered Secondary/Furniture Drop**:
   - Scroll steps (`src/viewer/scrollTimeline.ts`): `0 · Kavel` → `1 · Begane Grond` → `2 · 1e Verdieping` → `3 · 2e Verdieping` → `4 · Kap`.
   - Floor construction drops 24 m. Staggered items (including stairs, paving, gate and solar panels) drop 6.5 m relative to the floor, starting 8–26% into its segment. The white stair corner casing follows the storey walls up to the ceiling.
   - Magnetic snap radius is 35% of one floor interval (`0.0875` of total progress). Keep the settled dead band and pixel rounding checks in sync with scroll changes.
6. **Removed UI Toggles**:
   - Keep the walk-in closet enclosed. Leave the removed `Optie B33: Inloopkast Open` and `Maatvoering & Bronnen` toggles out. Inspect provenance in the model data, mesh registry and verification output. The viewer no longer has a selection card.
7. **Interactive Doors, Gate & Animated Assets (`src/viewer/interactiveDoors.ts`)**:
   - The manager handles hinged doors, the garden gate, operable windows, the skylight, curtains, the front screen and furniture. By default, hover opens and a click without dragging toggles pinning. Curtains and the front screen use `clickOnly: true`. Keep stationary hit targets separate from moving leaves. Dining chairs use `hoverOnly`. Preserve the paired `blockedBy` and `waitForSash` links in `houseBuilder.ts` for the front and side windows in the living room and bedroom.
   - Clicking a door/gate (without dragging the camera) toggles its `isPinned` state to keep it open while inspecting rooms.
   - Furniture assets in `PLACED_ASSETS` can also register hinged doors via `ctx.registerInteractiveDoor` in `AssetBuilderContext`.

---

## 5. Adding 3D Furniture & Assets in New Chats (Model & Token Efficiency)
- **Always Match Style & Exact Dimensions (Standing Requirement)**:
  - Every new 3D furniture item or asset **must** match the project's soft, warm, powdery matte architectural diorama aesthetic (high roughness `0.84–0.94`, near-zero metalness, subtle low-contrast procedural textures where appropriate) **and** faithfully match the reference product's real-world silhouette, proportions, materials, and details (always inspect provided product URLs/photos before modeling).
  - **Smooth, Ultra-Low-Contrast Wood Grain (Standing User Preference)**: All wood surfaces (oak vanities, cabinets, tables, bed frames/legs, shelves) **must** look silky smooth with **very low contrast** — wood grain/veins should be barely perceptible, never high-contrast, streaky, zebra-striped, knotty, speckled with pores, or textured with heavy bump/normal maps. Keep albedo tonal variation tightly bounded (**~8–15 RGB units** total between light and dark grain tones, matching `diningTableOak.ts` and `bedLivsonNo6.ts`), use only broad low-frequency grain waves, and omit wood-grain bump maps on furniture assets.
  - Overall dimensions (`W × D × H` in canonical metres) **must** be dimensionally accurate to the real product specification (sub-millimetre bounding-box accuracy, `Y = 0` flush on floor, centered in XZ) with realistic clearance to surrounding walls and furniture.
- See **[ASSET_WORKFLOW.md](file:///Users/jortdejong/GitHub/home-3d/ASSET_WORKFLOW.md)** for the step-by-step workflow to create and place 3D furniture/assets (`src/assets/items/<assetId>.ts` → register in `src/assets/assetRegistry.ts`).
- By default a placement gets `category: 'furniture'` and a staggered drop. Use `staggerWith` to share another placement’s timing. Set `partOfFloor: true` for fixed components that should move with construction. These go directly into the floor group and get `category: 'construction'`.
- **Ceiling lights**. Start in [lightingPlan.ts](./src/model/lightingPlan.ts). Match the room and switch letter, preserve the point ID, feed position and switch group, and set `fixtureId` to the new **placement ID** in `assetRegistry.ts`. This replaces the temporary spot automatically. Omit `fixtureId` for a placeholder or set it to `null` for an explicitly unused feed. Multiple points can share a switch letter. Model a multi-spot rail on one feed as one fixture. Drawing positions and attic mounting near the ridge are estimates.
  - Set `ceilingMounted: true` on the room’s floor and omit `staggerWith`. For flush mounts use `flushToCeiling: true` without `elevationOffsetY` (follows the roof slope). For pendants include the suspension and set the bottom elevation relative to the room floor. See `gf_keuken_hanglamp`. The fixture moves with the slab or roof, stays visible in the assembled walkthrough and leaves its light in the room.
  - Switch letters drive real controls. Register the light sources on the prefab with `registerEmitter` as described in [ASSET_WORKFLOW.md](./ASSET_WORKFLOW.md). Keep lenses, halos and light output on the same circuit. Verify the new fixture replaces its placeholder, meets the ceiling and responds to the right switch.
- When moving walls, doors or built-ins, also review the explicit finished-face paths and reveal returns in `src/geometry/skirtingBoards.ts`. White skirting rises 35 mm above the finish and is 9 mm deep downstairs, 12 mm deep upstairs. Downstairs it extends down through the tile relief (+1 to +41 mm).
---

## 6. Repository Map
- `index.html` and `src/main.ts` — Controls, input, scroll smoothing, lighting, rendering and animation loop.
- `src/model/renderProfile.ts` and `src/viewer/mobileScene.ts` — Mobile detection, texture resolution, mesh batching and floor warm-up. Preserve interactive meshes and moving parts when changing batching.
- `src/model/seasons.ts`, `src/viewer/skyRenderer.ts`, `weatherSystem.ts` and `edgeBlur.ts` — Seasonal transitions, sky, weather and edge blur.
- `src/geometry/roofTiles.ts`, `frontScreen.ts` and `skirtingBoards.ts` — Profiled tiles, exterior screen and interior trim.
- `src/model/brickTexture.ts` and `src/model/accentBrickPalette.ts` — Masonry texture and accent brick colours.
- `src/model/units.ts` — `m()`, `cm()`, provenance types and formatting.
- `src/model/materials.ts` — Semantic `MaterialId` palette for Day and Night modes.
- `src/model/houseData.ts` — Canonical dimensions (`HOUSE_DIMENSIONS`), walls (`getHouseWalls()`), and room floor slabs (`getRoomFloors()`).
- `src/geometry/componentCatalog.ts` — Reusable 3D architectural prefabs (`OPENING_PREFABS`, `instantiateOpeningPrefab3D`, `instantiateWhiteDoubleTurnStaircase3D`).
- `src/geometry/houseBuilder.ts` — Procedural 3D scene builder (`buildHouseScene`, `getZolderRoofUndersideY`, `buildPitchedRoofSystem`).
- `src/assets/assetTypes.ts` & `src/assets/assetRegistry.ts` — Modular 3D furniture/asset registry (`ASSET_PREFABS`, `PLACED_ASSETS`).
- `src/viewer/scrollTimeline.ts` — Scroll-driven floor & staggered furniture drop animation.
- `src/viewer/interactiveDoors.ts` — Hover-to-open and click-to-pin animation manager for doors, gate, and interactive furniture.
- `src/model/lightingPlan.ts` maps switches, feeds and lamps. `src/viewer/roomLighting.ts` handles picking, controls and emitter placement. `lightVolume.ts` precomputes light per circuit and `movingLight.ts` tracks contact shadows and door spill. See `src/scripts/verifyLighting.ts`.
- `src/viewer/dayNightController.ts` — Day/Night lighting transition and 180° rotating celestial backdrop wheel.
- `src/viewer/cameraController.ts` — Orthographic isometric diorama camera controller.
- `src/scripts/verifyDimensions.ts` — Automated dimensional chain, wall orientation, roof intersection, and 3D scene verification suite.
- `src/scripts/verifyClearances.ts` — Assembled floor areas, slab seams, threshold and door gaps, dining chair travel and selected fixtures.

---

## 7. House Reference Documents (`Wonen aan de Hulk` Workspace)
All house drawings, specifications, kitchen plans, and visual renders live directly in the sibling workspace `/Users/jortdejong/Documents/Wonen aan de Hulk/` (treat this folder as read-only reference material — do not create symlinks or copy files into `home-3d/`, and avoid reading personal legal/financial folders such as `Notaris/`, `Facturen /`, or `Inschrijving/` unless explicitly requested).

**Drawing identity conflict.** The three files named 55.1–55.3 have title blocks reading Bouwnummer 56. Follow the project mapping below for explicit option callouts. Check against VK-06 and the option catalogue. Do not scale the option sketches or infer final service positions from them.

Use `Tekeningen/Verkooptekening.pdf` for the standard design and dimensions. For selected *meerwerk*, apply the changes shown in `Tekeningen/Tekening woonwensen 55.x.pdf` for the relevant floor (55.1 ground, 55.2 first, 55.3 attic). Use `Overeenkomsten/Technische omschrijving.pdf` for construction details and finishes.

### Technical Drawings & Specifications
| Path (under `/Users/jortdejong/Documents/Wonen aan de Hulk/`) | When to Use | Notes |
| --- | --- | --- |
| `Tekeningen/Verkooptekening.pdf` | Base architectural floorplans, exact room & wall dimensions, façade elevations (*Voor-/Achter-/Zijgevel*), and cross-sections (*Doorsnede AA*). | Primary source for verified base measurements (single sheet `VK-06`). |
| `Tekeningen/Tekening woonwensen 55.1.pdf` | Ground floor (*Begane Grond*) layout with selected buyer options (e.g. `2.40 m` rear extension `B11a`, interior doors). | Option drawing; contains limited measurements. |
| `Tekeningen/Tekening woonwensen 55.2.pdf` | 1st floor (*1e Verdieping*) layout with selected buyer options (walk-in closet, bathroom, office). | Option drawing; contains limited measurements. |
| `Tekeningen/Tekening woonwensen 55.3.pdf` | 2nd floor (*Zolder*) layout with selected buyer options (overloop walls, *knieschotten*, *dakraam*, WP unit). | Option drawing; contains limited measurements. |
| `Tekeningen/Optietekeningen-twee-onder-een-kapwoningen.pdf` & `Situatie tekening.pdf` | Catalogue of standard builder options and site/plot orientation context. | Supplementary technical drawings. |
| `Overeenkomsten/Technische omschrijving.pdf` & `Overeenkomsten/Koperskeuzes.pdf` | Material specifications, brickwork/roof tile/window frame finishes, wall build-ups, installation details, and available buyer options. | Koperskeuzes is a catalogue. Confirm selection separately. |
| `Keuken/Tekening.pdf`, `Keuken/De Jong - 47359_1 - Alternatief - 1 - Aangepaste order.pdf`, & `Keuken/Leidingschema/47359_1_1_*.pdf` | Exact kitchen cabinetry layout, island dimensions, tall cabinet wall, cooking side, and electrical/plumbing schematics. | Primary source for kitchen geometry & appliances. |
| `Badkamer plan.html` & `Verlichting.html` | Bathroom and lighting plans. | Check the registry separately for what is currently modelled. |
| `Zonnepanelen plan.html` & `Hornbach deur.pdf` | Solar panel layout plan and specific door product reference. | Supplementary project files. |

### Visual Renders & Inspiration
| Path (under `/Users/jortdejong/Documents/Wonen aan de Hulk/`) | When to Use | Notes |
| --- | --- | --- |
| `Afbeeldingen/Woning.jpg` | Exterior architectural look & feel (yellow-tan brickwork, terracotta trim, dark roof tiles, gutters, front door). | Project exterior render. |
| `Afbeeldingen/Plattegrond 1.jpg` through `Plattegrond 3.jpg` | High-level overview of the floorplans and room arrangement. | Marketing overview; use `Verkooptekening.pdf` for exact dimensions. |
| `Afbeeldingen/Renders/Eetkamer*.png` | Interior dining/living mood, colour palette, and furniture styling inspiration. | Interior renders. |
| `Afbeeldingen/Renders/Garden layout.png` & `Garden.png` | Back garden, terrace, *Berging* exterior, and fence/gate layout inspiration. | Exterior garden renders. |
| `Keuken/Keuken rose groot.webp`, `Kraan rose.webp`, & `Kitchen area*.png` | Kitchen cabinetry/island colour, tap finish, and styling references. | Kitchen visual references. |
