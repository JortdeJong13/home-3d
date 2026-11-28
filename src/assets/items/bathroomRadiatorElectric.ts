import * as THREE from 'three';
import { AssetPrefabDefinition } from '../assetTypes';
import { cm } from '../../model/units';

/**
 * Slim Modern Electric Bathroom Designer Radiator (Elektrische Badkamerradiator · 45 × 120 cm)
 *
 * Based on Technische omschrijving §19 ("In de badruimte wordt vloerverwarming aangelegd
 * en een elektrische radiator aangebracht") and Verkooptekening VK-06 / Tekening 55.2 (`rad`).
 * Note: Exact brand/model/dimensions are not specified in the documentation (marked `assumed`);
 * 45 × 8.5 × 120 cm matches the compact `rad` symbol proportion on 55.2 / VK-06 and standard
 * Dutch new-build supplementary electric bathroom designer radiators (flat-bar profile).
 *
 * - Dimensions: 45 × 8.5 × 120 cm (W × D × H)
 * - Orientation: Back mounting plates sit flush at local Z = -depth/2, front faces +Z.
 * - Mounted in the 1st-floor Badkamer on the right tiled wall (X = 2.404 m) at elevationOffsetY = 0.55 m
 *   (spanning Y = 0.55..1.75 m above finished bathroom floor).
 */
export const bathroomRadiatorElectricPrefab: AssetPrefabDefinition = {
  prefabId: 'bathroom_radiator_electric',
  defaultLabel: 'Elektrische Badkamerradiator (45 × 120 cm)',
  defaultDimensions: {
    width: cm(45, 'assumed', 'Compact Dutch electric bathroom designer radiator width 45 cm (matches `rad` symbol scale on 55.2 / VK-06)'),
    depth: cm(8.5, 'assumed', 'Slim wall-mounted electric radiator projection 8.5 cm incl. discreet brackets'),
    height: cm(120, 'assumed', 'Compact supplementary electric bathroom radiator height 120 cm'),
  },
  build3D: ({ width, depth, height }) => {
    const group = new THREE.Group();

    // Crisp satin-matte warm white powder-coated steel
    const whiteSteelMat = new THREE.MeshStandardMaterial({
      color: '#f6f5f1',
      roughness: 0.48,
      metalness: 0.04,
    });
    const whiteTrimMat = new THREE.MeshStandardMaterial({
      color: '#ecebe6',
      roughness: 0.56,
      metalness: 0.04,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: '#d4d8dc',
      roughness: 0.26,
      metalness: 0.52,
    });
    const screenMat = new THREE.MeshStandardMaterial({
      color: '#34383d',
      roughness: 0.40,
      metalness: 0.08,
    });

    const zBack = -depth / 2; // Flush against right tiled bathroom wall

    // Slim vertical side collectors (2.6 × 2.8 cm) positioned near the front face
    const colW = 0.026;
    const colD = 0.028;
    const colCenterZ = depth / 2 - colD / 2;
    const colOffsetX = width / 2 - colW / 2;

    // Compact inline electric thermostat module (6.8 cm tall, flush width with collector)
    const ctrlH = 0.068;
    const bodyBottomY = ctrlH;
    const bodyTopY = height - 0.005;
    const colH = bodyTopY - bodyBottomY;

    // 1. Slim Vertical Side Collectors (left & right)
    const colGeo = new THREE.BoxGeometry(colW, colH, colD);
    for (const side of [-1, 1]) {
      const col = new THREE.Mesh(colGeo, whiteSteelMat);
      col.name = side < 0 ? 'radiator_collector_left' : 'radiator_collector_right';
      col.position.set(side * colOffsetX, bodyBottomY + colH / 2, colCenterZ);
      group.add(col);

      // Flush minimal top cap
      const topCap = new THREE.Mesh(
        new THREE.BoxGeometry(colW - 0.004, 0.005, colD - 0.004),
        whiteTrimMat
      );
      topCap.name = side < 0 ? 'radiator_cap_left' : 'radiator_cap_right';
      topCap.position.set(side * colOffsetX, bodyTopY + 0.0025, colCenterZ);
      group.add(topCap);
    }

    // Discreet bottom blind plug on left collector
    const leftPlug = new THREE.Mesh(
      new THREE.CylinderGeometry(0.008, 0.008, 0.010, 14),
      chromeMat
    );
    leftPlug.name = 'radiator_plug_left';
    leftPlug.position.set(-colOffsetX, bodyBottomY - 0.005, colCenterZ);
    group.add(leftPlug);

    // 2. Compact Inline Electric Thermostat Module (bottom of right collector, Y: 0..0.068 m)
    const ctrlRadius = colW / 2;
    const ctrlCyl = new THREE.Mesh(
      new THREE.CylinderGeometry(ctrlRadius, ctrlRadius, ctrlH - 0.006, 20),
      whiteSteelMat
    );
    ctrlCyl.name = 'radiator_electric_controller';
    ctrlCyl.position.set(colOffsetX, (ctrlH - 0.006) / 2, colCenterZ);
    group.add(ctrlCyl);

    // Subtle chrome transition ring between collector and thermostat
    const ctrlRing = new THREE.Mesh(
      new THREE.CylinderGeometry(ctrlRadius * 0.92, ctrlRadius * 0.92, 0.006, 20),
      chromeMat
    );
    ctrlRing.name = 'radiator_controller_ring';
    ctrlRing.position.set(colOffsetX, ctrlH - 0.003, colCenterZ);
    group.add(ctrlRing);

    // Tiny recessed dark indicator strip on front of thermostat
    const indicator = new THREE.Mesh(
      new THREE.BoxGeometry(0.012, 0.018, 0.002),
      screenMat
    );
    indicator.name = 'radiator_thermostat_screen';
    indicator.position.set(colOffsetX, ctrlH * 0.45, colCenterZ + ctrlRadius - 0.0005);
    group.add(indicator);

    // Neat concealed rear power lead straight back into a flush mini wall grommet
    const leadLen = colCenterZ - zBack;
    const wallGrommet = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.014, 0.005, 16),
      whiteTrimMat
    );
    wallGrommet.name = 'radiator_power_grommet';
    wallGrommet.rotation.x = Math.PI / 2;
    wallGrommet.position.set(colOffsetX, 0.022, zBack + 0.0025);
    group.add(wallGrommet);

    const powerLead = new THREE.Mesh(
      new THREE.CylinderGeometry(0.003, 0.003, leadLen, 8),
      whiteTrimMat
    );
    powerLead.name = 'radiator_power_lead';
    powerLead.rotation.x = Math.PI / 2;
    powerLead.position.set(colOffsetX, 0.022, zBack + leadLen / 2);
    group.add(powerLead);

    // 3. Modern Flat-Bar Horizontal Slats (2.2 cm tall × 1.0 cm thin, 3 crisp architectural banks)
    //    Mounted cleanly across the front/middle of the collectors with 2 sleek towel gaps
    const slatSpan = width - colW * 1.4;
    const slatH = 0.020; // 2.0 cm flat bar face
    const slatD = 0.010; // 1.0 cm ultra-slim depth
    const slatGeo = new THREE.BoxGeometry(slatSpan, slatH, slatD);

    const banks: Array<{ startY: number; count: number; pitch: number }> = [
      { startY: bodyBottomY + 0.055, count: 5, pitch: 0.038 },
      { startY: bodyBottomY + 0.345, count: 6, pitch: 0.038 },
      { startY: bodyBottomY + 0.675, count: 7, pitch: 0.038 },
    ];

    let slatIdx = 0;
    for (const bank of banks) {
      for (let i = 0; i < bank.count; i++) {
        const y = bank.startY + i * bank.pitch;
        if (y > bodyTopY - 0.028) continue;
        const slat = new THREE.Mesh(slatGeo, whiteSteelMat);
        slat.name = `radiator_slat_${slatIdx++}`;
        slat.position.set(0, y, colCenterZ + 0.003);
        group.add(slat);
      }
    }

    // 4. Four Discreet Slim Wall-Mounting Brackets tucked behind the collectors
    const bracketLen = colCenterZ - colD / 2 - zBack + 0.003;
    const postGeo = new THREE.CylinderGeometry(0.0065, 0.0065, bracketLen, 12);
    postGeo.rotateX(Math.PI / 2);
    const baseGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.005, 16);
    baseGeo.rotateX(Math.PI / 2);

    const bracketYs = [bodyBottomY + 0.11, bodyTopY - 0.11];
    for (const y of bracketYs) {
      for (const side of [-1, 1]) {
        const bx = side * colOffsetX;
        const plate = new THREE.Mesh(baseGeo, whiteTrimMat);
        plate.name = `radiator_bracket_plate_${side < 0 ? 'l' : 'r'}_${y.toFixed(2)}`;
        plate.position.set(bx, y, zBack + 0.0025);
        group.add(plate);

        const post = new THREE.Mesh(postGeo, whiteTrimMat);
        post.name = `radiator_bracket_post_${side < 0 ? 'l' : 'r'}_${y.toFixed(2)}`;
        post.position.set(bx, y, zBack + bracketLen / 2);
        group.add(post);
      }
    }

    return group;
  },
};
