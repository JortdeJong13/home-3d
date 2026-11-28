import * as THREE from 'three';
import { AssetPrefabDefinition } from '../assetTypes';
import { cm } from '../../model/units';

/**
 * Electric Bathroom Towel Radiator (Elektrische Designradiator / Handdoekradiator)
 *
 * Based on Technische omschrijving §19 ("In de badruimte wordt vloerverwarming aangelegd
 * en een elektrische radiator aangebracht") and Verkooptekening VK-06 / Tekening 55.2 (`rad`).
 *
 * - Dimensions: 60 × 10 × 140 cm (W × D × H)
 * - Orientation: Back mounting brackets sit flush at local Z = -depth/2, front faces +Z.
 * - Mounted in the 1st-floor Badkamer on the right tiled wall (X = 2.404 m) at elevationOffsetY = 0.50 m
 *   (spanning Y = 0.50..1.90 m above finished bathroom floor).
 */
export const bathroomRadiatorElectricPrefab: AssetPrefabDefinition = {
  prefabId: 'bathroom_radiator_electric',
  defaultLabel: 'Elektrische Badkamerradiator (60 × 140 cm)',
  defaultDimensions: {
    width: cm(60, 'assumed', 'Standard Dutch electric bathroom ladder towel radiator width 60 cm (VK-06 / 55.2 rad)'),
    depth: cm(10, 'assumed', 'Standard wall-mounted towel radiator projection 10 cm incl. brackets'),
    height: cm(140, 'assumed', 'Standard electric bathroom towel radiator height 140 cm'),
  },
  build3D: ({ width, depth, height }) => {
    const group = new THREE.Group();

    // Soft satin-matte white powder-coated steel matching the diorama palette
    const whiteSteelMat = new THREE.MeshStandardMaterial({
      color: '#f5f4ef',
      roughness: 0.54,
      metalness: 0.04,
    });
    const bracketMat = new THREE.MeshStandardMaterial({
      color: '#ebe9e3',
      roughness: 0.62,
      metalness: 0.04,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: '#cfd4d8',
      roughness: 0.30,
      metalness: 0.45,
    });
    const displayBezelMat = new THREE.MeshStandardMaterial({
      color: '#34383d',
      roughness: 0.42,
      metalness: 0.08,
    });
    const ledDotMat = new THREE.MeshStandardMaterial({
      color: '#e6a85c',
      roughness: 0.35,
      metalness: 0.0,
    });
    const cordMat = new THREE.MeshStandardMaterial({
      color: '#eeede8',
      roughness: 0.78,
      metalness: 0.0,
    });

    const zBack = -depth / 2; // Flush against tiled bathroom wall
    const collectorW = 0.032;
    const collectorD = 0.034;
    const collectorCenterZ = depth / 2 - collectorD / 2;
    const collectorOffsetX = width / 2 - collectorW / 2;

    // Leave 9.5 cm at bottom of right collector for the integrated electric thermostat module
    const controllerH = 0.095;
    const bodyBottomY = controllerH;
    const bodyTopY = height - 0.008; // 8 mm top chrome cap allowance
    const collectorH = bodyTopY - bodyBottomY;

    // 1. Two Vertical Side Collectors (left & right)
    const collectorGeo = new THREE.BoxGeometry(collectorW, collectorH, collectorD);
    for (const side of [-1, 1]) {
      const col = new THREE.Mesh(collectorGeo, whiteSteelMat);
      col.name = side < 0 ? 'radiator_collector_left' : 'radiator_collector_right';
      col.position.set(side * collectorOffsetX, bodyBottomY + collectorH / 2, collectorCenterZ);
      group.add(col);

      // Top air-vent / blind chrome cap
      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.011, 0.012, 0.008, 16),
        chromeMat
      );
      cap.name = side < 0 ? 'radiator_cap_left' : 'radiator_cap_right';
      cap.position.set(side * collectorOffsetX, bodyTopY + 0.004, collectorCenterZ);
      group.add(cap);
    }

    // Bottom end-cap under left collector (extends down to Y = 0.075 m for clean silhouette)
    const leftPlug = new THREE.Mesh(
      new THREE.CylinderGeometry(0.011, 0.011, 0.016, 16),
      chromeMat
    );
    leftPlug.name = 'radiator_plug_left';
    leftPlug.position.set(-collectorOffsetX, bodyBottomY - 0.008, collectorCenterZ);
    group.add(leftPlug);

    // 2. Electric Thermostat & Heating Element Controller (bottom of right collector, Y: 0..0.095 m)
    const ctrlW = collectorW;
    const ctrlD = collectorD - 0.004;
    const ctrlBodyH = controllerH - 0.004;
    const ctrlCenterZ = collectorCenterZ - 0.002;
    const ctrlBody = new THREE.Mesh(
      new THREE.BoxGeometry(ctrlW, ctrlBodyH, ctrlD),
      whiteSteelMat
    );
    ctrlBody.name = 'radiator_electric_controller';
    ctrlBody.position.set(collectorOffsetX, ctrlBodyH / 2, ctrlCenterZ);
    group.add(ctrlBody);

    // Subtle chrome collar joining controller to right collector
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.014, 0.010, 16),
      chromeMat
    );
    collar.name = 'radiator_controller_collar';
    collar.position.set(collectorOffsetX, controllerH - 0.002, collectorCenterZ);
    group.add(collar);

    // Small dark thermostat display strip on front face of controller
    const bezel = new THREE.Mesh(
      new THREE.BoxGeometry(0.022, 0.036, 0.0025),
      displayBezelMat
    );
    bezel.name = 'radiator_thermostat_display';
    bezel.position.set(collectorOffsetX, ctrlBodyH * 0.54, ctrlCenterZ + ctrlD / 2 + 0.00125);
    group.add(bezel);

    const ledDot = new THREE.Mesh(
      new THREE.SphereGeometry(0.0024, 10, 10),
      ledDotMat
    );
    ledDot.name = 'radiator_thermostat_led';
    ledDot.position.set(collectorOffsetX, ctrlBodyH * 0.66, ctrlCenterZ + ctrlD / 2 + 0.0016);
    group.add(ledDot);

    // Flush white wall electrical connection box (aansluitdoos) behind bottom-right
    const boxW = 0.072;
    const boxH = 0.072;
    const boxD = 0.012;
    const wallBox = new THREE.Mesh(
      new THREE.BoxGeometry(boxW, boxH, boxD),
      whiteSteelMat
    );
    wallBox.name = 'radiator_wall_power_box';
    wallBox.position.set(collectorOffsetX - 0.055, 0.055, zBack + boxD / 2);
    group.add(wallBox);

    // Curved white power cord from bottom-back of controller into wall electrical box
    const cordCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(collectorOffsetX, 0.020, collectorCenterZ - ctrlD / 2 + 0.004),
      new THREE.Vector3(collectorOffsetX - 0.012, 0.012, zBack + 0.040),
      new THREE.Vector3(collectorOffsetX - 0.038, 0.026, zBack + 0.022),
      new THREE.Vector3(collectorOffsetX - 0.055, 0.052, zBack + boxD - 0.002),
    ]);
    const cordMesh = new THREE.Mesh(
      new THREE.TubeGeometry(cordCurve, 18, 0.0035, 8, false),
      cordMat
    );
    cordMesh.name = 'radiator_power_cord';
    group.add(cordMesh);

    // 3. Horizontal Round Ladder Towel Bars (4 rhythmic banks: 4 + 5 + 5 + 6 = 20 rails)
    // Leaves natural open towel-hanging slots between banks, classic Dutch designradiator look
    const railSpan = width - collectorW;
    const railRadius = 0.0095; // 1.9 cm diameter round tubes
    const railGeo = new THREE.CylinderGeometry(railRadius, railRadius, railSpan, 14);
    railGeo.rotateZ(Math.PI / 2);

    const railBanks: Array<{ startY: number; count: number; pitch: number }> = [
      { startY: bodyBottomY + 0.055, count: 4, pitch: 0.044 },
      { startY: bodyBottomY + 0.305, count: 5, pitch: 0.044 },
      { startY: bodyBottomY + 0.605, count: 5, pitch: 0.044 },
      { startY: bodyBottomY + 0.905, count: 6, pitch: 0.044 },
    ];

    let railIdx = 0;
    for (const bank of railBanks) {
      for (let i = 0; i < bank.count; i++) {
        const y = bank.startY + i * bank.pitch;
        if (y > bodyTopY - 0.03) continue;
        const rail = new THREE.Mesh(railGeo, whiteSteelMat);
        rail.name = `radiator_rail_${railIdx++}`;
        rail.position.set(0, y, collectorCenterZ);
        group.add(rail);
      }
    }

    // 4. Four Wall-Mounting Brackets (wandbeugels) spanning from zBack to the rear of the collectors
    const bracketLen = collectorCenterZ - collectorD / 2 - zBack + 0.004;
    const bracketPostGeo = new THREE.CylinderGeometry(0.009, 0.009, bracketLen, 12);
    bracketPostGeo.rotateX(Math.PI / 2);
    const bracketPlateGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.006, 16);
    bracketPlateGeo.rotateX(Math.PI / 2);

    const bracketYs = [bodyBottomY + 0.12, bodyTopY - 0.12];
    for (const y of bracketYs) {
      for (const side of [-1, 1]) {
        const bx = side * collectorOffsetX;
        const plate = new THREE.Mesh(bracketPlateGeo, bracketMat);
        plate.name = `radiator_bracket_plate_${side < 0 ? 'l' : 'r'}_${y.toFixed(2)}`;
        plate.position.set(bx, y, zBack + 0.003);
        group.add(plate);

        const post = new THREE.Mesh(bracketPostGeo, bracketMat);
        post.name = `radiator_bracket_post_${side < 0 ? 'l' : 'r'}_${y.toFixed(2)}`;
        post.position.set(bx, y, zBack + bracketLen / 2);
        group.add(post);
      }
    }

    return group;
  },
};
