import * as THREE from 'three';
import { AssetBuilderContext, AssetPrefabDefinition } from '../assetTypes';
import { switchPitch } from '../../model/lightingPlan';
import { cm } from '../../model/units';

/**
 * Simple Architectural Diorama Wall Outlets & Ethernet Jacks (RAL 9010)
 *
 * Designed per Technische omschrijving §22.1 & §22.5, Verkooptekening VK-06,
 * and Tekening woonwensen 55.1 / 55.2 / 55.3:
 * - Finish: soft powdery matte RAL 9010 white (`#f3f1ec`) matching the diorama style.
 * - Double WCDs are vertically stacked ("inbouw samengesteld boven elkaar").
 * - Passing `dimensionsOverride.depth` >= 2.5 cm automatically renders a deeper
 *   surface-mounted (`opbouw`) housing box behind the faceplate (for Berging & Zolder installaties).
 *
 * Local coordinate convention (exact bounding-box fit):
 * - X spans [-width / 2, +width / 2]
 * - Y spans [0, height]
 * - Z spans [-depth / 2, +depth / 2] (back flush on wall at -depth/2, front facing +Z)
 */

interface OutletPalette {
  frame: THREE.MeshStandardMaterial;
  backbox: THREE.MeshStandardMaterial;
  recess: THREE.MeshStandardMaterial;
  seam: THREE.MeshStandardMaterial;
  darkHole: THREE.MeshStandardMaterial;
  earthClip: THREE.MeshStandardMaterial;
  ethernetAccent: THREE.MeshStandardMaterial;
  goldPin: THREE.MeshStandardMaterial;
  indicatorGlow: THREE.MeshStandardMaterial;
}

let cachedPalette: OutletPalette | null = null;

function getOutletPalette(): OutletPalette {
  if (cachedPalette) return cachedPalette;
  cachedPalette = {
    frame: new THREE.MeshStandardMaterial({
      color: '#f3f1ec', // Soft matte RAL 9010
      roughness: 0.86,
      metalness: 0.0,
    }),
    backbox: new THREE.MeshStandardMaterial({
      color: '#e8e5dd', // Slightly warmer surface-mount (opbouw) box
      roughness: 0.88,
      metalness: 0.0,
    }),
    recess: new THREE.MeshStandardMaterial({
      color: '#dcd8cf', // Subtle recessed socket well
      roughness: 0.90,
      metalness: 0.0,
    }),
    seam: new THREE.MeshStandardMaterial({
      color: '#cbc6bc', // Soft hairline reveal
      roughness: 0.92,
      metalness: 0.0,
    }),
    darkHole: new THREE.MeshStandardMaterial({
      color: '#34363a', // Pin holes & RJ45 cavity
      roughness: 0.88,
      metalness: 0.05,
    }),
    earthClip: new THREE.MeshStandardMaterial({
      color: '#b4b1aa', // Subtle Schuko earth clips
      roughness: 0.55,
      metalness: 0.35,
    }),
    ethernetAccent: new THREE.MeshStandardMaterial({
      color: '#5a7ea6', // Muted diorama blue Cat6 indicator bar
      roughness: 0.82,
      metalness: 0.0,
    }),
    goldPin: new THREE.MeshStandardMaterial({
      color: '#c8a55a', // Subtle RJ45 contact strip
      roughness: 0.50,
      metalness: 0.40,
    }),
    indicatorGlow: new THREE.MeshStandardMaterial({
      color: '#e59a42', // Warm amber pilot indicator dot (controlelampje u)
      emissive: '#d97a26',
      emissiveIntensity: 0.45,
      roughness: 0.45,
      metalness: 0.0,
    }),
  };
  return cachedPalette;
}

/**
 * Adds the base housing (flush plate or deeper opbouw backbox + front plate)
 * spanning exact X: [-width/2, +width/2], Y: [0, height], Z: [-depth/2, faceZ].
 */
function addBaseHousing(
  group: THREE.Group,
  width: number,
  depth: number,
  height: number,
  pal: OutletPalette
): number {
  const zBack = -depth / 2;
  const isSurfaceMount = depth >= 0.025;

  if (isSurfaceMount) {
    const faceT = 0.008;
    const boxD = depth - faceT;
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(width * 0.94, height * 0.96, boxD),
      pal.backbox
    );
    box.position.set(0, height / 2, zBack + boxD / 2);
    group.add(box);

    const frame = new THREE.Mesh(new THREE.BoxGeometry(width, height, faceT), pal.frame);
    frame.position.set(0, height / 2, zBack + boxD + faceT / 2);
    group.add(frame);

    return zBack + boxD + faceT;
  }

  // Standard flush (inbouw) outer frame — leave 2 mm front relief for socket ring / rocker
  const relief = Math.min(0.002, depth * 0.2);
  const frameT = depth - relief;
  const frame = new THREE.Mesh(new THREE.BoxGeometry(width, height, frameT), pal.frame);
  frame.position.set(0, height / 2, zBack + frameT / 2);
  group.add(frame);

  return zBack + frameT;
}

/**
 * Adds a clean, recognizable Dutch Schuko (randaarde) socket gang centered at (0, centerY)
 * flush onto `faceZ`, with front rim reaching `zFront`.
 */
function addSchukoSocket(
  group: THREE.Group,
  centerY: number,
  faceZ: number,
  zFront: number,
  pal: OutletPalette
): void {
  const proud = Math.max(0.001, zFront - faceZ);

  // Subtle square inner insert outline (5.4 × 5.4 cm)
  const insert = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.054, proud * 0.55), pal.seam);
  insert.position.set(0, centerY, faceZ + proud * 0.275);
  group.add(insert);

  const insertFace = new THREE.Mesh(new THREE.BoxGeometry(0.051, 0.051, proud * 0.85), pal.frame);
  insertFace.position.set(0, centerY, faceZ + proud * 0.425);
  group.add(insertFace);

  // Circular recessed Schuko well (Ø 4.1 cm)
  const wellGeo = new THREE.CylinderGeometry(0.0205, 0.0205, proud * 0.95, 20);
  wellGeo.rotateX(Math.PI / 2);
  const well = new THREE.Mesh(wellGeo, pal.recess);
  well.position.set(0, centerY, faceZ + proud * 0.475);
  group.add(well);

  // Two dark Schuko pin holes (19 mm center-to-center -> ±9.5 mm)
  const pinGeo = new THREE.CylinderGeometry(0.0028, 0.0028, proud * 0.5, 10);
  pinGeo.rotateX(Math.PI / 2);
  for (const sx of [-0.0095, 0.0095]) {
    const pin = new THREE.Mesh(pinGeo, pal.darkHole);
    pin.position.set(sx, centerY, zFront - proud * 0.25);
    group.add(pin);
  }

  // Top & bottom earth clips (randaarde)
  const clipGeo = new THREE.BoxGeometry(0.0045, 0.003, proud * 0.5);
  for (const sy of [-0.0185, 0.0185]) {
    const clip = new THREE.Mesh(clipGeo, pal.earthClip);
    clip.position.set(0, centerY + sy, zFront - proud * 0.25);
    group.add(clip);
  }
}

/**
 * Adds a clean matte rocker light switch gang centered at (0, centerY)
 * flush onto `faceZ`, with front tip reaching `zFront`.
 */
function addRockerSwitch(
  group: THREE.Group,
  centerY: number,
  faceZ: number,
  zFront: number,
  pal: OutletPalette
): THREE.Mesh {
  const proud = Math.max(0.002, zFront - faceZ);

  const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.054, proud * 0.4), pal.seam);
  bezel.position.set(0, centerY, faceZ + proud * 0.2);
  group.add(bezel);

  // Slightly proud angled rocker paddle (clean tactile architectural look)
  const paddleT = proud * 0.72;
  const paddle = new THREE.Mesh(new THREE.BoxGeometry(0.050, 0.050, paddleT), pal.frame);
  paddle.position.set(0, centerY, faceZ + proud - paddleT / 2 - 0.0004);
  paddle.rotation.x = -0.05; // Gentle tilt toward top
  paddle.name = 'light_rocker';
  group.add(paddle);
  return paddle;
}

// =============================================================================
// 1. VERTICAL DOUBLE WALL OUTLET (Inbouw / Opbouw)
// =============================================================================
export const doubleOutletGangOffset = (height: number) => height * 0.232;

export const wallOutletDoublePrefab: AssetPrefabDefinition = {
  prefabId: 'wall_outlet_double',
  defaultLabel: 'Dubbele Wandcontactdoos (WCD · RAL 9010)',
  defaultDimensions: {
    width: cm(8.2, 'verified_drawing', 'Standaard enkelbrede afdekraam 8.2 cm (RAL 9010)'),
    depth: cm(1.2, 'verified_drawing', 'Inbouw wandcontactdoos opbouwruimte 1.2 cm (Technische omschrijving §22.1)'),
    height: cm(15.3, 'verified_drawing', 'Dubbele WCD verticaal samengesteld boven elkaar (15.3 cm)'),
  },
  build3D: ({ width, depth, height }) => {
    const group = new THREE.Group();
    const pal = getOutletPalette();
    const faceZ = addBaseHousing(group, width, depth, height, pal);
    const zFront = depth / 2;

    const gangOffset = doubleOutletGangOffset(height); // ±3.55 cm (standard 71 mm Dutch center-to-center!)
    addSchukoSocket(group, height / 2 + gangOffset, faceZ, zFront, pal);
    addSchukoSocket(group, height / 2 - gangOffset, faceZ, zFront, pal);

    return group;
  },
};

// =============================================================================
// 2. SINGLE WALL OUTLET (Inbouw / Opbouw)
// =============================================================================
export const wallOutletSinglePrefab: AssetPrefabDefinition = {
  prefabId: 'wall_outlet_single',
  defaultLabel: 'Enkele Wandcontactdoos (WCD · RAL 9010)',
  defaultDimensions: {
    width: cm(8.2, 'verified_drawing', 'Standaard 1-voudig afdekraam 8.2 cm (RAL 9010)'),
    depth: cm(1.2, 'verified_drawing', 'Inbouw wandcontactdoos 1.2 cm (Technische omschrijving §22.1)'),
    height: cm(8.2, 'verified_drawing', 'Standaard 1-voudig afdekraam 8.2 cm'),
  },
  build3D: ({ width, depth, height }) => {
    const group = new THREE.Group();
    const pal = getOutletPalette();
    const faceZ = addBaseHousing(group, width, depth, height, pal);
    addSchukoSocket(group, height / 2, faceZ, depth / 2, pal);
    return group;
  },
};

// =============================================================================
// 3. COMBINED SWITCH + SINGLE WALL OUTLET (105 cm+ · Inbouw / Opbouw)
// =============================================================================
export const wallOutletSwitchComboPrefab: AssetPrefabDefinition = {
  prefabId: 'wall_outlet_switch_combo',
  defaultLabel: 'Schakelaar met Enkele WCD (RAL 9010)',
  defaultDimensions: {
    width: cm(8.2, 'verified_drawing', 'Standaard 2-voudig verticaal afdekraam 8.2 cm (RAL 9010)'),
    depth: cm(1.5, 'verified_drawing', 'Inbouw schakelaar + WCD combinatie 1.5 cm'),
    height: cm(15.3, 'verified_drawing', '2-voudig verticaal afdekraam 15.3 cm (71 mm h.o.h.)'),
  },
  build3D: ({ width, depth, height, switchFrame }) => {
    const group = new THREE.Group();
    const pal = getOutletPalette();
    if (switchFrame === 'centre') {
      // Keep the rocker at the origin for picking. The left insert is a separate switch.
      const faceZ = addSwitchHousing(group, width, depth, height, pal);
      addRockerSwitch(group, height / 2, faceZ, depth / 2, pal);
      const socket = new THREE.Group();
      socket.position.x = switchPitch;
      addSchukoSocket(socket, height / 2, faceZ, faceZ + 0.002, pal);
      group.add(socket);
      return group;
    }
    const zBack = -depth / 2;
    const isSurfaceMount = depth >= 0.025;
    let faceZ: number;

    if (isSurfaceMount) {
      const faceT = 0.008;
      const rockerAllowance = 0.004;
      const boxD = depth - faceT - rockerAllowance;
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(width * 0.94, height * 0.96, boxD),
        pal.backbox
      );
      box.position.set(0, height / 2, zBack + boxD / 2);
      group.add(box);

      const frame = new THREE.Mesh(new THREE.BoxGeometry(width, height, faceT), pal.frame);
      frame.position.set(0, height / 2, zBack + boxD + faceT / 2);
      group.add(frame);
      faceZ = zBack + boxD + faceT;
    } else {
      const frameT = depth - 0.004;
      const frame = new THREE.Mesh(new THREE.BoxGeometry(width, height, frameT), pal.frame);
      frame.position.set(0, height / 2, zBack + frameT / 2);
      group.add(frame);
      faceZ = zBack + frameT;
    }

    const gangOffset = height * 0.232;
    addRockerSwitch(group, height / 2 + gangOffset, faceZ, depth / 2, pal);
    addSchukoSocket(group, height / 2 - gangOffset, faceZ, faceZ + 0.002, pal);

    return group;
  },
};

// =============================================================================
// 4. SINGLE CAT6 RJ45 ETHERNET WALL JACK (Option E17.1)
// =============================================================================
export const wallOutletEthernetPrefab: AssetPrefabDefinition = {
  prefabId: 'wall_outlet_ethernet',
  defaultLabel: 'Netwerkaansluiting Cat6 RJ45 (Optie E17.1 · RAL 9010)',
  defaultDimensions: {
    width: cm(8.2, 'verified_drawing', 'Standaard 1-voudig afdekraam 8.2 cm (RAL 9010)'),
    depth: cm(1.2, 'verified_drawing', 'Inbouw RJ45 data-wandcontactdoos 1.2 cm (Optie E17.1)'),
    height: cm(8.2, 'verified_drawing', 'Standaard 1-voudig afdekraam 8.2 cm'),
  },
  build3D: ({ width, depth, height }) => {
    const group = new THREE.Group();
    const pal = getOutletPalette();
    const faceZ = addBaseHousing(group, width, depth, height, pal);
    const zFront = depth / 2;
    const proud = Math.max(0.001, zFront - faceZ);
    const cy = height / 2;

    // Square data faceplate with crisp hairline reveal
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.054, proud * 0.55), pal.seam);
    bezel.position.set(0, cy, faceZ + proud * 0.275);
    group.add(bezel);

    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.051, 0.051, proud * 0.85), pal.frame);
    plate.position.set(0, cy, faceZ + proud * 0.425);
    group.add(plate);

    // Muted blue Cat6 label strip above keystone port so Ethernet jacks read clearly from afar
    const labelBar = new THREE.Mesh(
      new THREE.BoxGeometry(0.024, 0.005, proud * 0.4),
      pal.ethernetAccent
    );
    labelBar.position.set(0, cy + 0.013, zFront - proud * 0.2);
    group.add(labelBar);

    // Recessed RJ45 keystone port cavity + latch notch + subtle gold contacts
    const portOuter = new THREE.Mesh(
      new THREE.BoxGeometry(0.018, 0.016, proud * 0.55),
      pal.recess
    );
    portOuter.position.set(0, cy - 0.003, zFront - proud * 0.35);
    group.add(portOuter);

    const portHole = new THREE.Mesh(
      new THREE.BoxGeometry(0.013, 0.011, proud * 0.5),
      pal.darkHole
    );
    portHole.position.set(0, cy - 0.003, zFront - proud * 0.25);
    group.add(portHole);

    const contacts = new THREE.Mesh(
      new THREE.BoxGeometry(0.009, 0.0022, proud * 0.35),
      pal.goldPin
    );
    contacts.position.set(0, cy - 0.007, zFront - proud * 0.18);
    group.add(contacts);

    return group;
  },
};

// =============================================================================
// 5. EMPTY CONDUIT BLANK COVER PLATE (Loze Leiding 'll' · Blindplaat)
// =============================================================================
export const wallOutletConduitBlankPrefab: AssetPrefabDefinition = {
  prefabId: 'wall_outlet_conduit_blank',
  defaultLabel: 'Loze Leiding Data/Telecom · Blindplaat (ll · RAL 9010)',
  defaultDimensions: {
    width: cm(8.2, 'verified_drawing', 'Standaard 1-voudig afdekraam 8.2 cm (RAL 9010)'),
    depth: cm(1.0, 'verified_drawing', 'Inbouw blindplaat 1.0 cm (Technische omschrijving §22.5)'),
    height: cm(8.2, 'verified_drawing', 'Standaard 1-voudig afdekraam 8.2 cm'),
  },
  build3D: ({ width, depth, height }) => {
    const group = new THREE.Group();
    const pal = getOutletPalette();
    const faceZ = addBaseHousing(group, width, depth, height, pal);
    const zFront = depth / 2;
    const proud = Math.max(0.001, zFront - faceZ);
    const cy = height / 2;

    // Clean square flush blank cover plate (blindplaat)
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.054, proud * 0.55), pal.seam);
    bezel.position.set(0, cy, faceZ + proud * 0.275);
    group.add(bezel);

    const cover = new THREE.Mesh(new THREE.BoxGeometry(0.051, 0.051, proud), pal.frame);
    cover.position.set(0, cy, faceZ + proud * 0.5);
    group.add(cover);

    return group;
  },
};

/**
 * Helper for standalone light switch base housing (flush 1.5 cm or opbouw >= 2.5 cm),
 * reserving 4 mm front allowance for the angled rocker paddle(s).
 */
function addSwitchHousing(
  group: THREE.Group,
  width: number,
  depth: number,
  height: number,
  pal: OutletPalette,
  switchFrame?: AssetBuilderContext['switchFrame']
): number {
  const zBack = -depth / 2;
  const rockerAllowance = 0.004;
  if (switchFrame === 'insert') return depth / 2 - rockerAllowance;
  if (depth >= 0.025) {
    const faceT = 0.008;
    const boxD = depth - faceT - rockerAllowance;
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(width * 0.94, height * 0.94, boxD),
      pal.backbox
    );
    box.position.set(0, height / 2, zBack + boxD / 2);
    group.add(box);

    const frame = new THREE.Mesh(new THREE.BoxGeometry(width, height, faceT), pal.frame);
    frame.position.set(0, height / 2, zBack + boxD + faceT / 2);
    group.add(frame);
    return zBack + boxD + faceT;
  }

  const frameT = Math.max(0.006, depth - rockerAllowance);
  const frame = new THREE.Mesh(new THREE.BoxGeometry(width, height, frameT), pal.frame);
  frame.position.set(0, height / 2, zBack + frameT / 2);
  group.add(frame);
  return zBack + frameT;
}

// =============================================================================
// 6. SINGLE-ROCKER LIGHT SWITCH (1-polig / Wisselschakelaar · RAL 9010)
// =============================================================================
export const wallSwitchSinglePrefab: AssetPrefabDefinition = {
  prefabId: 'wall_switch_single',
  defaultLabel: 'Lichtschakelaar Enkel (1-polig / Wissel · RAL 9010)',
  defaultDimensions: {
    width: cm(8.2, 'verified_drawing', 'Standaard 1-voudig schakelaar afdekraam 8.2 cm (RAL 9010)'),
    depth: cm(1.5, 'verified_drawing', 'Inbouw lichtschakelaar incl. wip 1.5 cm (Technische omschrijving §22.1)'),
    height: cm(8.2, 'verified_drawing', 'Standaard 1-voudig schakelaar afdekraam 8.2 cm'),
  },
  build3D: ({ width, depth, height, switchFrame }) => {
    const group = new THREE.Group();
    const pal = getOutletPalette();
    const faceZ = addSwitchHousing(group, width, depth, height, pal, switchFrame);
    addRockerSwitch(group, height / 2, faceZ, depth / 2, pal);
    return group;
  },
};

// =============================================================================
// 7. DUAL-ROCKER LIGHT SWITCH (Serieschakelaar · RAL 9010)
// =============================================================================
export const wallSwitchDoublePrefab: AssetPrefabDefinition = {
  prefabId: 'wall_switch_double',
  defaultLabel: 'Serieschakelaar Dubbele Wip (RAL 9010)',
  defaultDimensions: {
    width: cm(8.2, 'verified_drawing', 'Standaard 1-voudig serieschakelaar afdekraam 8.2 cm (RAL 9010)'),
    depth: cm(1.5, 'verified_drawing', 'Inbouw serieschakelaar incl. dubbele wip 1.5 cm'),
    height: cm(8.2, 'verified_drawing', 'Standaard 1-voudig serieschakelaar afdekraam 8.2 cm'),
  },
  build3D: ({ width, depth, height, switchFrame }) => {
    const group = new THREE.Group();
    const pal = getOutletPalette();
    const faceZ = addSwitchHousing(group, width, depth, height, pal, switchFrame);
    const proud = Math.max(0.002, depth / 2 - faceZ);
    const cy = height / 2;

    const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.054, proud * 0.4), pal.seam);
    bezel.position.set(0, cy, faceZ + proud * 0.2);
    group.add(bezel);

    // Two side-by-side slim matte rockers with a crisp 2 mm center reveal
    const paddleT = proud * 0.72;
    const paddleW = 0.024;
    for (const sx of [-0.013, 0.013]) {
      const paddle = new THREE.Mesh(new THREE.BoxGeometry(paddleW, 0.050, paddleT), pal.frame);
      paddle.position.set(sx, cy, faceZ + proud - paddleT / 2 - 0.0004);
      paddle.rotation.x = -0.05;
      paddle.name = 'light_rocker';
      group.add(paddle);
    }

    return group;
  },
};

// =============================================================================
// 8. LIGHT SWITCH WITH PILOT INDICATOR (Controlelampje · Option B33 Inloopkast)
// =============================================================================
export const wallSwitchIndicatorPrefab: AssetPrefabDefinition = {
  prefabId: 'wall_switch_indicator',
  defaultLabel: 'Lichtschakelaar met Controlelampje (Optie B33 · RAL 9010)',
  defaultDimensions: {
    width: cm(8.2, 'verified_drawing', 'Standaard 1-voudig afdekraam 8.2 cm (RAL 9010)'),
    depth: cm(1.5, 'verified_drawing', 'Inbouw schakelaar met controlelampje 1.5 cm (Optie B33)'),
    height: cm(8.2, 'verified_drawing', 'Standaard 1-voudig afdekraam 8.2 cm'),
  },
  build3D: ({ width, depth, height }) => {
    const group = new THREE.Group();
    const pal = getOutletPalette();
    const faceZ = addSwitchHousing(group, width, depth, height, pal);
    const paddle = addRockerSwitch(group, height / 2, faceZ, depth / 2, pal);

    // Subtle warm amber indicator lens centered near top of rocker paddle
    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.0035, 0.0012), pal.indicatorGlow);
    lens.material = pal.indicatorGlow.clone();
    lens.name = 'switch_pilot';
    lens.position.set(0, 0.015, 0.0017);
    paddle.add(lens);

    return group;
  },
};
