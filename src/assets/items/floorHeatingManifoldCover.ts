import * as THREE from 'three';
import { AssetPrefabDefinition } from '../assetTypes';
import { cm } from '../../model/units';

/**
 * Ventilated White Metal / Lacquered MDF Floor-Heating Manifold Cover
 * ("Witte Geventileerde Verdeler-Ombouw") — Bouwnummer 55
 *
 * Designed to neatly enclose the 42 × 14 × 66 cm `floor_heating_manifold` (`vv`)
 * in Slaapkamer 2 and under the ground-floor staircase in the Hal:
 * - Hollow 3-sided + top architectural cabinet in soft powdery matte white
 *   (powder-coated steel / satin-lacquered MDF, matching interior plaster & trim)
 * - Open back flush to the wall so it slides cleanly over the existing manifold
 *   with +0.8 cm side, +1.8 cm front, and +2.6 cm top internal air clearance
 * - Removable magnetic front panel framed by a crisp 2.5 mm shadow reveal
 * - Upper and lower horizontal ventilation louvre slots (chimney airflow) plus
 *   a subtle recessed top ventilation slot along the rear top edge
 * - Rear-bottom plinth notch so the cover sits neatly over wall skirting
 *
 * Local coordinate convention (exact bounding box, Y = 0 flush on floor):
 * - X spans [-width / 2, +width / 2]   (46 cm)
 * - Y spans [0, height]                (70 cm)
 * - Z spans [-depth / 2, +depth / 2]   (17 cm; open back at -depth/2 flush on wall, front faces +Z)
 */
export const floorHeatingManifoldCoverPrefab: AssetPrefabDefinition = {
  prefabId: 'floor_heating_manifold_cover',
  defaultLabel: 'Witte Geventileerde Verdeler-Ombouw (46 × 17 × 70 cm)',
  defaultDimensions: {
    width: cm(
      46,
      'calculated',
      'Geventileerde witte verdeler-ombouw met 2 cm rondom speling om 42 cm vloerverwarmingsverdeler'
    ),
    depth: cm(
      17,
      'calculated',
      'Geventileerde witte verdeler-ombouw (17 cm uitsteek over 14 cm diepe vloerverwarmingsverdeler)'
    ),
    height: cm(
      70,
      'calculated',
      'Geventileerde witte verdeler-ombouw (70 cm hoog over 66 cm hoge vloerverwarmingsverdeler)'
    ),
  },

  build3D: ({ width, depth, height }) => {
    const group = new THREE.Group();
    const backZ = -depth / 2;
    const frontZ = depth / 2;

    // Soft matte powder-coated white / satin MDF matching Bouwnummer 55 diorama aesthetic
    const coverWhiteMat = new THREE.MeshStandardMaterial({
      color: '#f4f2ed', // Crisp warm architectural white (slightly cleaner than plaster so it reads gently)
      roughness: 0.85,
      metalness: 0.03,
    });
    const frontPanelMat = new THREE.MeshStandardMaterial({
      color: '#f7f5f0', // Subtle tonal lift on magnetic front panel
      roughness: 0.84,
      metalness: 0.03,
    });
    const ventShadowMat = new THREE.MeshStandardMaterial({
      color: '#52504c', // Soft dark ventilation cavity backing (never harsh pure black)
      roughness: 0.94,
      metalness: 0.0,
    });
    const innerLinerMat = new THREE.MeshStandardMaterial({
      color: '#e6e3dc', // Matte white inner wall lining
      roughness: 0.90,
      metalness: 0.0,
    });

    const sideT = 0.012; // 1.2 cm side panels
    const topT = 0.014; // 1.4 cm top cap
    const frontT = 0.012; // 1.2 cm removable magnetic front panel
    const shadowGap = 0.0025; // 2.5 mm perimeter reveal around front panel
    const plinthCutD = 0.016; // 1.6 cm rear skirting cutout depth
    const plinthCutH = 0.072; // 7.2 cm rear skirting cutout height

    // 1. Left & Right Side Panels (with rear-bottom skirting notch; exact ±width/2 and Y = 0..height - topT)
    const sideH = height - topT;
    const lowerSideD = depth - plinthCutD;
    for (const sign of [-1, 1] as const) {
      const sx = sign * (width / 2 - sideT / 2);

      // Upper full-depth section (above skirting notch, flush to backZ and frontZ)
      const upperSideH = sideH - plinthCutH;
      const upperSide = new THREE.Mesh(new THREE.BoxGeometry(sideT, upperSideH, depth), coverWhiteMat);
      upperSide.position.set(sx, plinthCutH + upperSideH / 2, 0);
      upperSide.name = sign < 0 ? 'manifold_cover_side_left_upper' : 'manifold_cover_side_right_upper';
      group.add(upperSide);

      // Lower front section (from frontZ back to backZ + plinthCutD, flush at Y = 0)
      const lowerSide = new THREE.Mesh(
        new THREE.BoxGeometry(sideT, plinthCutH, lowerSideD),
        coverWhiteMat
      );
      lowerSide.position.set(sx, plinthCutH / 2, frontZ - lowerSideD / 2);
      lowerSide.name = sign < 0 ? 'manifold_cover_side_left_lower' : 'manifold_cover_side_right_lower';
      group.add(lowerSide);
    }

    // 2. Top Cap Lid (full width × depth, flush at Y = height) with recessed rear top vent slot
    const topVentD = 0.022;
    const topVentMarginBack = 0.018;
    const topVentW = width - 0.090;
    const topFrontD = depth - topVentMarginBack - topVentD;

    // Front solid section of top cap
    const topFront = new THREE.Mesh(
      new THREE.BoxGeometry(width, topT, topFrontD),
      coverWhiteMat
    );
    topFront.position.set(0, height - topT / 2, frontZ - topFrontD / 2);
    topFront.name = 'manifold_cover_top_front';
    group.add(topFront);

    // Rear solid strip behind top vent slot (reaches exact backZ)
    const topBack = new THREE.Mesh(
      new THREE.BoxGeometry(width, topT, topVentMarginBack),
      coverWhiteMat
    );
    topBack.position.set(0, height - topT / 2, backZ + topVentMarginBack / 2);
    topBack.name = 'manifold_cover_top_back';
    group.add(topBack);

    // Left & right side bridges flanking the top vent slot
    const topBridgeW = (width - topVentW) / 2;
    const topVentZ = backZ + topVentMarginBack + topVentD / 2;
    for (const sign of [-1, 1] as const) {
      const bridge = new THREE.Mesh(
        new THREE.BoxGeometry(topBridgeW, topT, topVentD),
        coverWhiteMat
      );
      bridge.position.set(sign * (width / 2 - topBridgeW / 2), height - topT / 2, topVentZ);
      group.add(bridge);
    }

    // Recessed dark ventilation baffle + 2 slim white louvre bars inside top vent slot
    const topVentBack = new THREE.Mesh(
      new THREE.BoxGeometry(topVentW, 0.003, topVentD),
      ventShadowMat
    );
    topVentBack.position.set(0, height - topT + 0.002, topVentZ);
    group.add(topVentBack);

    const topLouvreBar = new THREE.Mesh(
      new THREE.BoxGeometry(topVentW - 0.006, 0.005, 0.004),
      coverWhiteMat
    );
    topLouvreBar.position.set(0, height - 0.005, topVentZ);
    group.add(topLouvreBar);

    // 3. Recessed dark shadow frame directly behind the magnetic front panel reveal
    const innerW = width - sideT * 2;
    const revealStripT = 0.005;
    const revealZ = frontZ - frontT - 0.001;
    const revealTop = new THREE.Mesh(
      new THREE.BoxGeometry(innerW, revealStripT, 0.004),
      ventShadowMat
    );
    revealTop.position.set(0, sideH - revealStripT / 2, revealZ);
    group.add(revealTop);

    for (const sign of [-1, 1] as const) {
      const revealSide = new THREE.Mesh(
        new THREE.BoxGeometry(revealStripT, sideH, 0.004),
        ventShadowMat
      );
      revealSide.position.set(sign * (innerW / 2 - revealStripT / 2), sideH / 2, revealZ);
      group.add(revealSide);
    }

    // 4. Removable Magnetic Front Panel (inset 1.2 mm inside front frame lip, 1.2 cm off floor for bottom intake)
    const bottomIntakeGap = 0.012; // 1.2 cm bottom air-intake shadow gap
    const frontInset = 0.0015; // 1.5 mm crisp inset behind outer casing face (prevents Z-fighting with vent slots)
    const panelW = innerW - shadowGap * 2;
    const panelH = sideH - shadowGap - bottomIntakeGap;
    const panelBottomY = bottomIntakeGap;
    const panelFrontZ = frontZ - frontInset;
    const panelZ = panelFrontZ - frontT / 2;

    const frontPanel = new THREE.Mesh(
      new THREE.BoxGeometry(panelW, panelH, frontT),
      frontPanelMat
    );
    frontPanel.position.set(0, panelBottomY + panelH / 2, panelZ);
    frontPanel.name = 'manifold_cover_front_panel';
    group.add(frontPanel);

    // Subtle inner stiffening lip behind front panel bottom edge
    const bottomLip = new THREE.Mesh(
      new THREE.BoxGeometry(panelW - 0.016, 0.008, 0.010),
      innerLinerMat
    );
    bottomLip.position.set(0, panelBottomY + 0.004, panelFrontZ - frontT - 0.005);
    group.add(bottomLip);

    // 5. Crisp Horizontal Ventilation Louvre Slots (upper & lower banks on front panel)
    const slotW = panelW - 0.084; // 4.2 cm side margin on each side of slots
    const slotH = 0.0075; // 7.5 mm clean milled slot height
    const slotPitch = 0.0185; // 18.5 mm vertical pitch
    const upperSlotYs = [0.605, 0.605 - slotPitch, 0.605 - slotPitch * 2, 0.605 - slotPitch * 3];
    const lowerSlotYs = [0.068, 0.068 + slotPitch, 0.068 + slotPitch * 2];

    for (const sy of [...upperSlotYs, ...lowerSlotYs]) {
      // Dark ventilated slot recess cleanly proud of panelFrontZ by 0.7 mm (stays strictly within frontZ)
      const slot = new THREE.Mesh(new THREE.BoxGeometry(slotW, slotH, 0.0008), ventShadowMat);
      slot.position.set(0, sy, panelFrontZ + 0.0004);
      group.add(slot);

      // Fine matte-white top louver bevel right above each slot
      const bevel = new THREE.Mesh(new THREE.BoxGeometry(slotW + 0.004, 0.0022, 0.0012), coverWhiteMat);
      bevel.position.set(0, sy + slotH / 2 + 0.0011, panelFrontZ + 0.0006);
      group.add(bevel);
    }

    // 6. Subtle top-center magnetic panel finger-pull notch along top reveal
    const pullNotch = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.005, 0.0008), ventShadowMat);
    pullNotch.position.set(0, panelBottomY + panelH - 0.0025, panelFrontZ + 0.0004);
    group.add(pullNotch);

    return group;
  },
};
