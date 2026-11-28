import * as THREE from 'three';
import { AssetPrefabDefinition } from '../assetTypes';
import { cm } from '../../model/units';

/**
 * Chrome Thermostatic Shower Set (Verchroomde Douchemengkraan, Glijstang & Douchekop)
 *
 * Based on Technische omschrijving §23 (Sanitair — Badruimte):
 * - "Een verchroomde douchemengkraan, glijstang en douchekop"
 * - "De douchehoek heeft een afmeting van 0,9 x 1,2 meter. De douchestang met kraan bevindt
 *    zich in het midden van de douchehoek conform tekening."
 *
 * Local coordinate system (30 × 22 × 150 cm, placed at elevationOffsetY = 0.65 m):
 * - Back wall rosettes & brackets sit flush at local Z = -depth/2, front faces +Z.
 * - Local Y = 0.00 m (world +0.65 m): bottom of draped flexible shower hose loop
 * - Local Y = 0.45 m (world +1.10 m): thermostatic chrome shower mixer bar (15 cm c.t.c.)
 * - Local Y = 0.70..1.45 m (world +1.35..2.10 m): vertical chrome slide rail (glijstang)
 * - Local Y = 1.24..1.50 m (world +1.89..2.15 m): angled handheld showerhead in sliding bracket
 */
export const showerSetChromePrefab: AssetPrefabDefinition = {
  prefabId: 'shower_set_chrome',
  defaultLabel: 'Doucheset Verchroomd (Mengkraan, Glijstang & Douchekop)',
  defaultDimensions: {
    width: cm(30, 'verified_drawing', 'Standard thermostatic shower mixer bar width (~28-30 cm) per Technische omschrijving §23'),
    depth: cm(22, 'assumed', 'Wall projection of slide bar, holder & angled handheld showerhead (~22 cm)'),
    height: cm(150, 'assumed', 'Combined vertical span from draped hose loop (0.65 m) to top of showerhead (2.15 m)'),
  },
  build3D: ({ width, depth, height }) => {
    const group = new THREE.Group();

    // Satin-chrome architectural diorama finish (matches wallHungToilet & cistern trim)
    const chromeMat = new THREE.MeshStandardMaterial({
      color: '#d4d9dd',
      roughness: 0.24,
      metalness: 0.58,
    });
    const chromeDarkMat = new THREE.MeshStandardMaterial({
      color: '#adb3b8',
      roughness: 0.34,
      metalness: 0.50,
    });
    const nozzleFaceMat = new THREE.MeshStandardMaterial({
      color: '#5a5f64',
      roughness: 0.76,
      metalness: 0.06,
    });
    const safetyRingMat = new THREE.MeshStandardMaterial({
      color: '#c95c50',
      roughness: 0.60,
      metalness: 0.02,
    });

    const zWall = -depth / 2; // Flush against left tiled shower wall

    // =========================================================================
    // 1. THERMOSTATIC SHOWER MIXER BAR (Douchemengkraan at local Y = 0.45 m)
    // =========================================================================
    const mixerY = 0.45;
    const mixerZ = zWall + 0.072; // 7.2 cm off the tiled wall
    const mixerRadius = 0.020;

    // Two circular wall rosettes (S-koppelingen at standard 15 cm center-to-center)
    const rosetteRadius = 0.032;
    const rosetteThick = 0.012;
    const rosetteGeo = new THREE.CylinderGeometry(rosetteRadius, rosetteRadius, rosetteThick, 24);
    rosetteGeo.rotateX(Math.PI / 2);

    const neckLen = mixerZ - (zWall + rosetteThick) + 0.006;
    const neckGeo = new THREE.CylinderGeometry(0.013, 0.015, neckLen, 16);
    neckGeo.rotateX(Math.PI / 2);

    for (const side of [-1, 1]) {
      const rx = side * 0.075; // 15 cm c.t.c.
      const rosette = new THREE.Mesh(rosetteGeo, chromeMat);
      rosette.name = side < 0 ? 'shower_rosette_hot' : 'shower_rosette_cold';
      rosette.position.set(rx, mixerY, zWall + rosetteThick / 2);
      group.add(rosette);

      const neck = new THREE.Mesh(neckGeo, chromeMat);
      neck.name = side < 0 ? 'shower_coupling_hot' : 'shower_coupling_cold';
      neck.position.set(rx, mixerY, zWall + rosetteThick + neckLen / 2 - 0.003);
      group.add(neck);
    }

    // Main horizontal cylindrical thermostatic mixer body + end knobs spanning exact `width`
    const knobLen = 0.036;
    const barLen = width - 2 * knobLen - 0.004;
    const barGeo = new THREE.CylinderGeometry(mixerRadius, mixerRadius, barLen, 24);
    barGeo.rotateZ(Math.PI / 2);
    const mixerBar = new THREE.Mesh(barGeo, chromeMat);
    mixerBar.name = 'shower_mixer_body';
    mixerBar.position.set(0, mixerY, mixerZ);
    group.add(mixerBar);

    // Left (flow) and right (temperature) control knobs at ends of the mixer bar
    const knobGeo = new THREE.CylinderGeometry(0.019, 0.019, knobLen, 20);
    knobGeo.rotateZ(Math.PI / 2);
    const gripTabGeo = new THREE.BoxGeometry(0.016, 0.008, 0.012);

    for (const side of [-1, 1]) {
      const kx = side * (barLen / 2 + knobLen / 2 + 0.002);
      const knob = new THREE.Mesh(knobGeo, chromeMat);
      knob.name = side < 0 ? 'shower_knob_flow' : 'shower_knob_temp';
      knob.position.set(kx, mixerY, mixerZ);
      group.add(knob);

      // Subtle tactile grip tab on each knob
      const tab = new THREE.Mesh(gripTabGeo, chromeDarkMat);
      tab.name = side < 0 ? 'shower_knob_tab_flow' : 'shower_knob_tab_temp';
      tab.position.set(kx, mixerY + 0.019, mixerZ + 0.006);
      group.add(tab);
    }

    // Subtle 38°C safety stop ring accent on temperature side
    const safetyRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.0192, 0.0018, 8, 20),
      safetyRingMat
    );
    safetyRing.name = 'shower_temp_safety_ring';
    safetyRing.rotation.y = Math.PI / 2;
    safetyRing.position.set(barLen / 2 + 0.001, mixerY, mixerZ);
    group.add(safetyRing);

    // Bottom G1/2" hose outlet fitting on underside of mixer
    const outlet = new THREE.Mesh(
      new THREE.CylinderGeometry(0.010, 0.011, 0.024, 16),
      chromeDarkMat
    );
    outlet.name = 'shower_hose_outlet';
    outlet.position.set(0, mixerY - mixerRadius - 0.010, mixerZ);
    group.add(outlet);

    // =========================================================================
    // 2. VERTICAL SLIDE BAR (Glijstang at local Y = 0.70..1.48 m)
    // =========================================================================
    const railBottomY = 0.70;
    const railTopY = height - 0.02;
    const railH = railTopY - railBottomY;
    const railZ = zWall + 0.064;
    const railRadius = 0.011;

    const slideRail = new THREE.Mesh(
      new THREE.CylinderGeometry(railRadius, railRadius, railH, 20),
      chromeMat
    );
    slideRail.name = 'shower_slide_bar';
    slideRail.position.set(0, railBottomY + railH / 2, railZ);
    group.add(slideRail);

    // Top & bottom wall-mount brackets for the slide bar
    const railMountLen = railZ - zWall;
    const railMountGeo = new THREE.CylinderGeometry(0.011, 0.013, railMountLen, 16);
    railMountGeo.rotateX(Math.PI / 2);
    const railBaseGeo = new THREE.CylinderGeometry(0.020, 0.020, 0.008, 20);
    railBaseGeo.rotateX(Math.PI / 2);

    for (const [tag, my] of [
      ['bottom', railBottomY + 0.018],
      ['top', railTopY - 0.018],
    ] as const) {
      const base = new THREE.Mesh(railBaseGeo, chromeMat);
      base.name = `shower_rail_base_${tag}`;
      base.position.set(0, my, zWall + 0.004);
      group.add(base);

      const post = new THREE.Mesh(railMountGeo, chromeMat);
      post.name = `shower_rail_bracket_${tag}`;
      post.position.set(0, my, zWall + railMountLen / 2);
      group.add(post);

      const collarCap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.014, 0.014, 0.028, 16),
        chromeMat
      );
      collarCap.name = `shower_rail_collar_${tag}`;
      collarCap.position.set(0, my, railZ);
      group.add(collarCap);
    }

    // Adjustable sliding handheld bracket (glijstuk) near top of rail
    const holderY = railTopY - 0.125;
    const sliderSleeve = new THREE.Mesh(
      new THREE.CylinderGeometry(0.016, 0.016, 0.056, 18),
      chromeMat
    );
    sliderSleeve.name = 'shower_slider_sleeve';
    sliderSleeve.position.set(0, holderY, railZ);
    group.add(sliderSleeve);

    // Side release button on slider
    const sliderBtn = new THREE.Mesh(
      new THREE.CylinderGeometry(0.010, 0.010, 0.018, 14),
      chromeDarkMat
    );
    sliderBtn.name = 'shower_slider_button';
    sliderBtn.rotation.z = Math.PI / 2;
    sliderBtn.position.set(0.018, holderY, railZ);
    group.add(sliderBtn);

    // Cradle arm projecting forward to hold the showerhead
    const cradleArm = new THREE.Mesh(
      new THREE.BoxGeometry(0.024, 0.022, 0.048),
      chromeMat
    );
    cradleArm.name = 'shower_holder_arm';
    cradleArm.position.set(0, holderY, railZ + 0.032);
    group.add(cradleArm);

    // =========================================================================
    // 3. HANDHELD SHOWERHEAD (Douchekop resting in the sliding cradle)
    // =========================================================================
    const headGroup = new THREE.Group();
    headGroup.name = 'shower_handheld_head';
    headGroup.position.set(0, holderY, railZ + 0.055);
    // Tilt forward (+Z) by ~28° so spray face aims comfortably down into the shower zone
    headGroup.rotation.x = THREE.MathUtils.degToRad(28);
    group.add(headGroup);

    // Tapered ergonomic handle
    const handle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.013, 0.0095, 0.125, 16),
      chromeMat
    );
    handle.name = 'shower_handle';
    handle.position.set(0, 0.025, 0);
    headGroup.add(handle);

    // Conical back shell of circular spray head (~10 cm diameter)
    const headShell = new THREE.Mesh(
      new THREE.CylinderGeometry(0.049, 0.016, 0.026, 24),
      chromeMat
    );
    headShell.name = 'shower_head_shell';
    headShell.rotation.x = Math.PI / 2;
    headShell.position.set(0, 0.115, 0.014);
    headGroup.add(headShell);

    // Matte dark-grey anti-limescale silicone spray plate
    const sprayFace = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.045, 0.004, 24),
      nozzleFaceMat
    );
    sprayFace.name = 'shower_spray_face';
    sprayFace.rotation.x = Math.PI / 2;
    sprayFace.position.set(0, 0.115, 0.027);
    headGroup.add(sprayFace);

    // =========================================================================
    // 4. FLEXIBLE CHROME SHOWER HOSE (Doucheslang draping smoothly to local Y = 0)
    // =========================================================================
    // Compute exact world/local attachment point at bottom of tilted showerhead handle
    const handleBottomLocal = new THREE.Vector3(0, -0.038, 0)
      .applyAxisAngle(new THREE.Vector3(1, 0, 0), headGroup.rotation.x)
      .add(headGroup.position);

    const hoseCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, mixerY - mixerRadius - 0.020, mixerZ),
      new THREE.Vector3(-0.028, 0.22, mixerZ + 0.018),
      new THREE.Vector3(-0.042, 0.0065, mixerZ + 0.028), // Bottom of drape touches Y = 0.000
      new THREE.Vector3(0.018, 0.065, mixerZ + 0.032),
      new THREE.Vector3(0.036, 0.42, railZ + 0.048),
      new THREE.Vector3(0.024, 0.88, railZ + 0.056),
      new THREE.Vector3(0.006, handleBottomLocal.y - 0.07, handleBottomLocal.z - 0.010),
      handleBottomLocal,
    ]);
    const hoseMesh = new THREE.Mesh(
      new THREE.TubeGeometry(hoseCurve, 44, 0.0065, 10, false),
      chromeDarkMat
    );
    hoseMesh.name = 'shower_flexible_hose';
    group.add(hoseMesh);

    return group;
  },
};
