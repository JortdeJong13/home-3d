import * as THREE from 'three';
import { AssetPrefabDefinition } from '../assetTypes';
import { cm, m } from '../../model/units';
import { SOLAR_ARRAY_SPEC } from './solarPanelsArray';

/**
 * Solar Inverter — Fronius Primo GEN24 4.0 + AC Werkschakelaar (Zonnepanelen plan.html)
 *
 * Designed in Bouwnummer 55's soft powdery matte architectural diorama style:
 * - Authentic Fronius Primo GEN24 proportions (47.4 × 16.5 × 52.8 cm housing)
 *   plus compact rotary AC werkschakelaar beside it and neat bottom DC/AC glands
 * - Matte cool-white front cover (`#f2efe8`), satin light-silver beveled perimeter frame,
 *   dark-anthracite ribbed heatsink backing, signature Fronius muted-terracotta top bar,
 *   and circular dark front optical-sensor / status bezel
 *
 * Local coordinate convention (exact bounding box):
 * - X spans [-width/2, +width/2]  (62 cm: 47.4 cm inverter + 3.6 cm gap + 11 cm werkschakelaar)
 * - Y spans [0, height]           (68 cm: 15.2 cm lower conduit stubs + 52.8 cm inverter)
 * - Z spans [-depth/2, +depth/2]  (17 cm; back at -depth/2 flush on wall, front faces +Z)
 */
export const solarInverterFroniusPrefab: AssetPrefabDefinition = {
  prefabId: 'solar_inverter_fronius',
  defaultLabel: 'Zonnepanelen Omvormer (Fronius Primo GEN24 4.0) & Werkschakelaar',
  defaultDimensions: {
    width: cm(
      62,
      'user_supplied',
      'Zonnepanelen plan.html: Fronius Primo GEN24 4.0 (47.4 cm) + AC werkschakelaar ernaast (62 cm totaal)'
    ),
    depth: cm(
      17,
      'user_supplied',
      'Fronius Primo GEN24 4.0 diepte 16.5 cm + montagebeugel (17 cm)'
    ),
    height: cm(
      68,
      'user_supplied',
      'Fronius Primo GEN24 4.0 hoogte 52.8 cm + onderste DC/AC kabelwartels & buisbochten (68 cm)'
    ),
  },

  build3D: ({ width, depth, height }) => {
    const group = new THREE.Group();
    const backZ = -depth / 2; // -0.085 m (wall face)
    const frontZ = depth / 2; // +0.085 m

    const frontWhiteMat = new THREE.MeshStandardMaterial({
      color: '#f2efe8',
      roughness: 0.84,
      metalness: 0.0,
    });
    const frameSilverMat = new THREE.MeshStandardMaterial({
      color: '#cfd4da',
      roughness: 0.62,
      metalness: 0.22,
    });
    const heatsinkDarkMat = new THREE.MeshStandardMaterial({
      color: '#32363d',
      roughness: 0.84,
      metalness: 0.08,
    });
    const froniusRedMat = new THREE.MeshStandardMaterial({
      color: '#b84b40', // Muted architectural Fronius red accent bar
      roughness: 0.78,
      metalness: 0.0,
    });
    const statusGreenMat = new THREE.MeshStandardMaterial({
      color: '#63c685',
      emissive: '#3fa966',
      emissiveIntensity: 0.45,
      roughness: 0.50,
      metalness: 0.0,
    });
    const switchGreyMat = new THREE.MeshStandardMaterial({
      color: '#e5e3dc',
      roughness: 0.86,
      metalness: 0.0,
    });
    const switchYellowMat = new THREE.MeshStandardMaterial({
      color: '#d9b54a',
      roughness: 0.78,
      metalness: 0.0,
    });
    const conduitGreyMat = new THREE.MeshStandardMaterial({
      color: '#737982',
      roughness: 0.86,
      metalness: 0.02,
    });

    const invW = 0.474;
    const invH = 0.528;
    const invBaseY = height - invH; // 0.152 m
    const invCenterY = invBaseY + invH / 2;
    const invCenterX = -width / 2 + invW / 2; // -0.073 m (spans -0.310 .. +0.164 m)

    // 1. Rear dark-anthracite heatsink chassis (flush on backZ)
    const sinkD = depth * 0.46;
    const heatsink = new THREE.Mesh(
      new THREE.BoxGeometry(invW - 0.014, invH - 0.016, sinkD),
      heatsinkDarkMat
    );
    heatsink.position.set(invCenterX, invCenterY, backZ + sinkD / 2);
    group.add(heatsink);

    // Subtle vertical heatsink cooling fins on sides
    for (let i = 0; i < 6; i++) {
      const fy = invBaseY + 0.06 + i * 0.082;
      const fin = new THREE.Mesh(new THREE.BoxGeometry(invW, 0.014, sinkD * 0.72), heatsinkDarkMat);
      fin.position.set(invCenterX, fy, backZ + sinkD * 0.42);
      group.add(fin);
    }

    // 2. Main matte light-silver body shell
    const bodyD = depth * 0.44;
    const bodyZ = backZ + sinkD + bodyD / 2 - 0.004;
    const body = new THREE.Mesh(new THREE.BoxGeometry(invW, invH, bodyD), frameSilverMat);
    body.position.set(invCenterX, invCenterY, bodyZ);
    group.add(body);

    // 3. Recessed matte-white front cover plate (reaches exact frontZ)
    const faceT = 0.018;
    const frontCover = new THREE.Mesh(
      new THREE.BoxGeometry(invW - 0.022, invH - 0.022, faceT),
      frontWhiteMat
    );
    frontCover.position.set(invCenterX, invCenterY, frontZ - faceT / 2);
    group.add(frontCover);

    // Signature Fronius GEN24 upper accent strip (muted terracotta-red)
    const accentBar = new THREE.Mesh(new THREE.BoxGeometry(invW - 0.056, 0.022, 0.004), froniusRedMat);
    accentBar.position.set(invCenterX, invBaseY + invH - 0.048, frontZ - 0.001);
    group.add(accentBar);

    // Iconic GEN24 circular center fan-grille / status dial bezel
    const dialR = 0.062;
    const dialBezel = new THREE.Mesh(
      new THREE.CylinderGeometry(dialR, dialR + 0.004, 0.005, 24),
      heatsinkDarkMat
    );
    dialBezel.rotation.x = Math.PI / 2;
    dialBezel.position.set(invCenterX, invCenterY - 0.02, frontZ - 0.001);
    group.add(dialBezel);

    const dialInner = new THREE.Mesh(
      new THREE.CylinderGeometry(dialR - 0.010, dialR - 0.010, 0.006, 24),
      frameSilverMat
    );
    dialInner.rotation.x = Math.PI / 2;
    dialInner.position.set(invCenterX, invCenterY - 0.02, frontZ - 0.001);
    group.add(dialInner);

    // Subtle green status indicator dot
    const ledDot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.006, 0.006, 0.004, 12),
      statusGreenMat
    );
    ledDot.rotation.x = Math.PI / 2;
    ledDot.position.set(invCenterX + 0.14, invBaseY + invH - 0.095, frontZ - 0.0005);
    group.add(ledDot);

    // Bottom DC rotary isolator dial (left underside of inverter)
    const dcKnob = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.018, 0.016, 14),
      heatsinkDarkMat
    );
    dcKnob.position.set(invCenterX - 0.15, invBaseY - 0.008, bodyZ);
    group.add(dcKnob);

    // Neat DC & AC bottom conduit stubs (down to Y = 0.000)
    for (const [cx, r] of [
      [invCenterX - 0.08, 0.010],
      [invCenterX - 0.04, 0.010],
      [invCenterX + 0.09, 0.014],
    ]) {
      const stub = new THREE.Mesh(
        new THREE.CylinderGeometry(r, r, invBaseY, 12),
        conduitGreyMat
      );
      stub.position.set(cx, invBaseY / 2, backZ + 0.028);
      group.add(stub);
    }

    // 4. Compact AC Werkschakelaar (rotary isolator switch right beside inverter, reaches +width/2)
    const swW = 0.096;
    const swH = 0.125;
    const swD = 0.068;
    const swX = width / 2 - swW / 2; // +0.262 m
    const swY = invBaseY + 0.12;
    const swBox = new THREE.Mesh(new THREE.BoxGeometry(swW, swH, swD), switchGreyMat);
    swBox.position.set(swX, swY, backZ + swD / 2);
    group.add(swBox);

    const yellowPlate = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.056, 0.006), switchYellowMat);
    yellowPlate.position.set(swX, swY, backZ + swD + 0.003);
    group.add(yellowPlate);

    const redHandle = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.038, 0.022), froniusRedMat);
    redHandle.position.set(swX, swY, backZ + swD + 0.016);
    group.add(redHandle);

    // Connecting horizontal AC conduit between inverter and werkschakelaar
    const acLinkLen = swX - (invCenterX + invW / 2);
    const acLink = new THREE.Mesh(
      new THREE.CylinderGeometry(0.011, 0.011, acLinkLen + 0.02, 10),
      conduitGreyMat
    );
    acLink.rotation.z = Math.PI / 2;
    acLink.position.set((invCenterX + invW / 2 + swX) / 2, swY - 0.03, backZ + 0.024);
    group.add(acLink);

    return group;
  },
};

/**
 * Attic Empty 32 mm PV Conduit (Option E14 — Loze Leiding PV-panelen Zolder)
 *
 * Surface-mounted 32 mm grey PVC conduit rising from floor slab with wall clips
 * and a sealed junction/pull box at top (Opdrachtbevestiging E14 & Tekening 55.3).
 */
export const pvConduitE14Prefab: AssetPrefabDefinition = {
  prefabId: 'pv_conduit_e14',
  defaultLabel: 'Loze PV-Leiding Ø 32 mm (Optie E14)',
  defaultDimensions: {
    width: cm(10, 'verified_drawing', 'Lasdoos / trekdop bovenop 32 mm PV-leiding (10 cm)'),
    depth: cm(5.5, 'verified_drawing', 'Opbouw 32 mm leiding + lasdoos (5.5 cm)'),
    height: cm(108, 'verified_drawing', 'Tekening 55.3 Optie E14: opbouw 32 mm PVC leiding vanuit vloer (108 cm)'),
  },

  build3D: ({ width, depth, height }) => {
    const group = new THREE.Group();
    const backZ = -depth / 2;

    const pvcGreyMat = new THREE.MeshStandardMaterial({
      color: '#8f949b',
      roughness: 0.84,
      metalness: 0.02,
    });
    const boxGreyMat = new THREE.MeshStandardMaterial({
      color: '#cfd2d6',
      roughness: 0.86,
      metalness: 0.0,
    });
    const clipMat = new THREE.MeshStandardMaterial({
      color: '#aeb3ba',
      roughness: 0.85,
      metalness: 0.02,
    });

    const boxH = 0.10;
    const pipeR = 0.016; // Ø 32 mm exact!
    const pipeH = height - boxH;
    const pipeZ = backZ + pipeR + 0.008;

    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(pipeR, pipeR, pipeH, 14), pvcGreyMat);
    pipe.position.set(0, pipeH / 2, pipeZ);
    group.add(pipe);

    for (const cy of [0.22, 0.56, 0.86]) {
      const clip = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.018, 0.036), clipMat);
      clip.position.set(0, cy, backZ + 0.018);
      group.add(clip);
    }

    // Top sealed junction box (reaches exact ±width/2, depth/2, height)
    const jBox = new THREE.Mesh(new THREE.BoxGeometry(width, boxH, depth), boxGreyMat);
    jBox.position.set(0, height - boxH / 2, 0);
    group.add(jBox);

    return group;
  },
};

/**
 * Ubbink Solar Airtight Roof Cable Feedthrough Tile (DC-Doorvoerpan)
 *
 * Per Zonnepanelen plan.html (§1 & §4): pre-pitched to the 57.41° main left roof slope
 * so it sits flush on the ceramic roof tiles right beneath P6/P7.
 */
const SLOPE_ANGLE = SOLAR_ARRAY_SPEC.slopeAngleRad;
const COS_T = Math.cos(SLOPE_ANGLE);
const SIN_T = Math.sin(SLOPE_ANGLE);
const PAN_S = 0.38;
const PAN_Z = 0.28;
const HOOD_H = 0.11;

export const solarDcRoofFeedthroughPrefab: AssetPrefabDefinition = {
  prefabId: 'solar_dc_roof_feedthrough',
  defaultLabel: 'Ubbink Solar DC-Dakdoorvoerpan (Luchtdicht met Manchet)',
  defaultDimensions: {
    width: m(PAN_S * COS_T + HOOD_H * SIN_T, 'user_supplied', 'Geprojecteerde X-breedte op 57.4° dakvlak'),
    depth: m(PAN_Z, 'user_supplied', 'Ubbink Solar dakdoorvoerpan breedte langs dakgoot (28 cm)'),
    height: m(PAN_S * SIN_T + HOOD_H * COS_T, 'user_supplied', 'Geprojecteerde Y-hoogte op 57.4° dakvlak'),
  },

  build3D: ({ getMat }) => {
    const root = new THREE.Group();
    const pitched = new THREE.Group();

    const tileMat = getMat('roof_tile_anthracite');
    const rubberMat = new THREE.MeshStandardMaterial({
      color: '#23262c',
      roughness: 0.88,
      metalness: 0.04,
    });

    // Base flashing pan (0.38 m along slope × 0.28 m along Z × 0.022 m thick)
    const basePlate = new THREE.Mesh(new THREE.BoxGeometry(PAN_S, 0.022, PAN_Z), tileMat);
    basePlate.position.set(0, 0.011, 0);
    pitched.add(basePlate);

    // Low-profile aerodynamic weather hood (Ubbink Solar kabeldoorvoer kap)
    const hood = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.088, 0.13), tileMat);
    hood.position.set(0.02, 0.022 + 0.044, 0);
    pitched.add(hood);

    // Down-slope rubber cable entry boot (manchet)
    const boot = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.055, 14), rubberMat);
    boot.rotation.z = Math.PI / 2;
    boot.position.set(-0.075, 0.056, 0);
    pitched.add(boot);

    pitched.rotation.z = SLOPE_ANGLE;
    // Normalize exact local bounding box: minY = 0, centerX = 0, centerZ = 0
    pitched.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(pitched);
    const center = box.getCenter(new THREE.Vector3());
    pitched.position.set(-center.x, -box.min.y, -center.z);

    root.add(pitched);
    return root;
  },
};
