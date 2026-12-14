import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { AssetPrefabDefinition } from '../assetTypes';
import { cm } from '../../model/units';
import { createBrushedCopperMaterials } from './brushedCopperMaterial';

/**
 * Fortifura Calvi Opbouw Douchethermostaat + 90 cm Glijstangset met Staafhanddouche
 * PVD Geborsteld Koper (SW970036 + SW1239442)
 *
 * Exact CAD-verified product dimensions from manufacturer PDFs:
 * 1. Fortifura Calvi Opbouw Douchethermostaat (`SW970036`):
 *    - Total width: 27.2 cm (19.0 cm cylindrical main bar + 2 × 4.0 cm end-knobs + 1.2 mm seams)
 *    - Main body & knob diameter: Ø 4.0 cm (uniform minimalist cylinder)
 *    - Wall rosettes: Ø 6.0 cm × 2.05 cm deep at 15.0 cm h.o.h., hex union nuts (30 mm AF)
 *    - Wall projection: 8.1 cm to center axis & bottom G1/2" outlet, 10.1 cm total front depth
 *    - Right temperature knob features the 38°C top safety-stop push button; left knob underside nub
 * 2. Fortifura Calvi 90 cm Glijstangset (`SW1239442`):
 *    - Slide bar: 90.0 cm tall × Ø 2.0 cm vertical cylinder, rail center 7.7 cm off wall
 *    - Wall standoffs: 2 × Ø 2.8 cm horizontal cylindrical barrels (8.7 cm projection to front cap)
 *    - Sliding holder (glijstuk): Ø 3.1 × 6.3 cm sleeve, left vertical lock lever, right offset cradle
 *    - Staafhanddouche: Ø 2.5 cm × 21.2 cm slim cylindrical wand (+ 1.0 cm G1/2" neck = 22.2 cm)
 *      with 4 × 11 light-grey silicone anti-calc spray nozzles on the upper front face
 *    - Gladde doucheslang: 150 cm smooth satin brushed-copper hose (Ø 1.4 cm) with conical 28 mm
 *      wand nut and 12 mm thermostat hex coupling, draping smoothly in a natural U-loop
 *
 * Local coordinate system (27.2 × 10.1 × 142.0 cm, placed at elevationOffsetY = 0.76 m):
 * - Back wall rosettes & slide bar brackets sit flush at local Z = -depth/2 (-0.0505 m), front +Z.
 * - Local Y = 0.000 m is the bottom of the hanging hose U-loop (world +0.76 m above bath floor).
 * - Local Y = 0.290 m is the thermostat center axis (world +1.05 m above bath floor).
 * - Local Y = 0.520..1.420 m is the 90.0 cm slide bar (world +1.28..+2.18 m above bath floor).
 */
export const fortifuraCalviShowerCopperPrefab: AssetPrefabDefinition = {
  prefabId: 'fortifura_calvi_shower_copper',
  defaultLabel: 'Fortifura Calvi Doucheset PVD Geborsteld Koper (Thermostaat & 90 cm Glijstang)',
  defaultDimensions: {
    width: cm(
      27.2,
      'user_supplied',
      'Fortifura Calvi SW970036 CAD drawing: 272 mm total thermostat width (190 mm body + end knobs)'
    ),
    depth: cm(
      10.1,
      'user_supplied',
      'Fortifura Calvi SW970036 CAD drawing: 100.5 mm (~10.1 cm) wall projection (80.5 mm outlet + 20 mm radius)'
    ),
    height: cm(
      142.0,
      'calculated',
      'Total vertical span from 150 cm hose U-loop bottom (+0.76 m) to top of 90.0 cm SW1239442 slide bar (+2.18 m)'
    ),
  },
  build3D: ({ width, depth, height }) => {
    const group = new THREE.Group();
    const { primary: copperMat, accent: copperSatinMat, seam: copperSeamMat } =
      createBrushedCopperMaterials();

    const siliconeNozzleMat = new THREE.MeshStandardMaterial({
      color: '#cfd2d6',
      roughness: 0.72,
      metalness: 0.02,
    });

    const zWall = -depth / 2; // -0.0505 m: flush against tiled left shower wall

    // =========================================================================
    // 1. FORTIFURA CALVI OPBOUW DOUCHETHERMOSTAAT (SW970036)
    //    Local Y = 0.290 m -> +1.05 m above bathroom floor
    // =========================================================================
    const mixerY = 0.290;
    const mixerR = 0.020; // Exact Ø 40 mm cylindrical body (CAD doc_2.pdf)
    const mixerZ = zWall + depth - mixerR; // zWall + 0.081 m -> front face hits exact +depth/2

    // Flush cylindrical wall rosettes (Ø 60 mm × 20.5 mm at 150 mm h.o.h.)
    const rosetteR = 0.030;
    const rosetteDepth = 0.0205;
    const rosetteGeo = new THREE.CylinderGeometry(rosetteR, rosetteR, rosetteDepth, 28);
    rosetteGeo.rotateX(Math.PI / 2);

    // Subtle front chamfer ring on rosette
    const rosetteRimGeo = new THREE.CylinderGeometry(rosetteR * 0.94, rosetteR, 0.002, 28);
    rosetteRimGeo.rotateX(Math.PI / 2);

    // Hex union nut (wartelmoer, 30 mm across flats -> circumradius 17.3 mm, 15 mm deep)
    const hexNutDepth = 0.015;
    const hexNutGeo = new THREE.CylinderGeometry(0.0173, 0.0173, hexNutDepth, 6);
    hexNutGeo.rotateX(Math.PI / 2);

    // Rear cylindrical union boss flaring smoothly into main Ø 40 mm body
    const neckStartZ = zWall + rosetteDepth + hexNutDepth - 0.002;
    const neckLen = mixerZ - neckStartZ;
    const neckGeo = new THREE.CylinderGeometry(0.0145, 0.0125, neckLen, 20);
    neckGeo.rotateX(Math.PI / 2);

    for (const side of [-1, 1]) {
      const rx = side * 0.075; // Exact 150 mm center-to-center (h.o.h.)

      const rosette = new THREE.Mesh(rosetteGeo, copperMat);
      rosette.name = side < 0 ? 'calvi_rosette_hot' : 'calvi_rosette_cold';
      rosette.position.set(rx, mixerY, zWall + rosetteDepth / 2);
      group.add(rosette);

      const rosetteRim = new THREE.Mesh(rosetteRimGeo, copperMat);
      rosetteRim.name = side < 0 ? 'calvi_rosette_rim_hot' : 'calvi_rosette_rim_cold';
      rosetteRim.position.set(rx, mixerY, zWall + rosetteDepth + 0.001);
      group.add(rosetteRim);

      const hexNut = new THREE.Mesh(hexNutGeo, copperSatinMat);
      hexNut.name = side < 0 ? 'calvi_hex_nut_hot' : 'calvi_hex_nut_cold';
      hexNut.position.set(rx, mixerY, zWall + rosetteDepth + hexNutDepth / 2);
      group.add(hexNut);

      const neck = new THREE.Mesh(neckGeo, copperMat);
      neck.name = side < 0 ? 'calvi_neck_hot' : 'calvi_neck_cold';
      neck.position.set(rx, mixerY, neckStartZ + neckLen / 2);
      group.add(neck);
    }

    // Center cylindrical body (190 mm) + hairline seam rings (1.2 mm) + left & right knobs spanning exact `width` (272 mm)
    const centerBarLen = Math.min(0.190, width - 0.060);
    const seamW = 0.0012;
    const knobLen = (width - centerBarLen - 2 * seamW) / 2; // 39.8 mm each

    const centerBarGeo = new THREE.CylinderGeometry(mixerR, mixerR, centerBarLen, 32);
    centerBarGeo.rotateZ(Math.PI / 2);
    const centerBar = new THREE.Mesh(centerBarGeo, copperMat);
    centerBar.name = 'calvi_thermostat_body';
    centerBar.position.set(0, mixerY, mixerZ);
    group.add(centerBar);

    const seamGeo = new THREE.CylinderGeometry(mixerR * 0.96, mixerR * 0.96, seamW, 28);
    seamGeo.rotateZ(Math.PI / 2);
    const knobGeo = new THREE.CylinderGeometry(mixerR, mixerR, knobLen, 32);
    knobGeo.rotateZ(Math.PI / 2);

    for (const side of [-1, 1]) {
      const seamX = side * (centerBarLen / 2 + seamW / 2);
      const seamRing = new THREE.Mesh(seamGeo, copperSeamMat);
      seamRing.name = side < 0 ? 'calvi_seam_left' : 'calvi_seam_right';
      seamRing.position.set(seamX, mixerY, mixerZ);
      group.add(seamRing);

      const knobX = side * (centerBarLen / 2 + seamW + knobLen / 2);
      const knob = new THREE.Mesh(knobGeo, copperMat);
      knob.name = side < 0 ? 'calvi_knob_flow' : 'calvi_knob_temp';
      knob.position.set(knobX, mixerY, mixerZ);
      group.add(knob);
    }

    // Signature Fortifura Calvi 38°C temperature safety-stop push-button on top of right (+X) knob
    const safetyBtn = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0038, 0.0038, 0.006, 16),
      copperMat
    );
    safetyBtn.name = 'calvi_temp_safety_button';
    safetyBtn.position.set(centerBarLen / 2 + seamW + knobLen * 0.45, mixerY + mixerR + 0.0022, mixerZ);
    group.add(safetyBtn);

    // Subtle underside grip/index pin on left (-X) flow knob (visible in thermo_2.jpg & thermo_3.jpg)
    const flowPin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0026, 0.0024, 0.0032, 12),
      copperMat
    );
    flowPin.name = 'calvi_flow_index_pin';
    flowPin.position.set(-(centerBarLen / 2 + seamW + knobLen * 0.55), mixerY - mixerR - 0.0012, mixerZ);
    group.add(flowPin);

    // Bottom G1/2" threaded outlet nipple + 12 mm hose hex coupling nut
    const outletNippleH = 0.013;
    const outletNipple = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0105, 0.0105, outletNippleH, 20),
      copperSatinMat
    );
    outletNipple.name = 'calvi_outlet_g12';
    outletNipple.position.set(0, mixerY - mixerR - outletNippleH / 2 + 0.001, mixerZ);
    group.add(outletNipple);

    const hoseBottomNutH = 0.012;
    const hoseBottomNut = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0118, 0.0118, hoseBottomNutH, 6),
      copperSatinMat
    );
    hoseBottomNut.name = 'calvi_hose_thermo_nut';
    hoseBottomNut.position.set(0, mixerY - mixerR - outletNippleH - hoseBottomNutH / 2 + 0.002, mixerZ);
    group.add(hoseBottomNut);

    const hoseStartY = mixerY - mixerR - outletNippleH - hoseBottomNutH + 0.003;

    // =========================================================================
    // 2. FORTIFURA CALVI 90 CM GLIJSTANG (SW1239442)
    //    Exact 90.0 cm vertical bar (local Y = 0.520..1.420 m -> +1.28..+2.18 m)
    // =========================================================================
    const railH = 0.900; // Exact 900 mm from CAD doc_4.pdf
    const railTopY = height; // 1.420 m
    const railBottomY = railTopY - railH; // 0.520 m
    const railR = 0.010; // Exact Ø 20 mm cylindrical rod (CAD doc_4.pdf)
    const bracketFrontZ = zWall + 0.087; // Exact 87 mm wall projection (CAD doc_4.pdf)
    const railZ = bracketFrontZ - railR; // zWall + 0.077 m (77 mm center off wall)

    const slideBar = new THREE.Mesh(
      new THREE.CylinderGeometry(railR, railR, railH, 24),
      copperMat
    );
    slideBar.name = 'calvi_slide_bar_90cm';
    slideBar.position.set(0, railBottomY + railH / 2, railZ);
    group.add(slideBar);

    // Top & bottom Ø 28 mm horizontal cylindrical wall standoff barrels (exact CAD doc_4.pdf)
    const standoffR = 0.014; // Exact Ø 28 mm
    const standoffLen = 0.087; // Flush from zWall to zWall + 87 mm
    const standoffGeo = new THREE.CylinderGeometry(standoffR, standoffR, standoffLen, 24);
    standoffGeo.rotateX(Math.PI / 2);

    const wallCollarGeo = new THREE.CylinderGeometry(standoffR + 0.001, standoffR + 0.001, 0.0025, 24);
    wallCollarGeo.rotateX(Math.PI / 2);

    for (const [tag, my] of [
      ['bottom', railBottomY + 0.055],
      ['top', railTopY - 0.075],
    ] as const) {
      const barrel = new THREE.Mesh(standoffGeo, copperMat);
      barrel.name = `calvi_rail_standoff_${tag}`;
      barrel.position.set(0, my, zWall + standoffLen / 2);
      group.add(barrel);

      const collar = new THREE.Mesh(wallCollarGeo, copperSatinMat);
      collar.name = `calvi_rail_wall_collar_${tag}`;
      collar.position.set(0, my, zWall + 0.00125);
      group.add(collar);
    }

    // =========================================================================
    // 3. SLIDING HANDSHOWER HOLDER (GLIJSTUK) — Exact CAD doc_4.pdf
    // =========================================================================
    const holderY = railBottomY + 0.640; // Local 1.160 m -> world +1.92 m (matching thermo_5.jpg!)
    const sleeveR = 0.0155; // Exact Ø 31 mm
    const sleeveH = 0.063;  // Exact 63 mm tall
    const sliderSleeve = new THREE.Mesh(
      new THREE.CylinderGeometry(sleeveR, sleeveR, sleeveH, 24),
      copperMat
    );
    sliderSleeve.name = 'calvi_slider_sleeve';
    sliderSleeve.position.set(0, holderY, railZ);
    group.add(sliderSleeve);

    // Left (-X) locking hub + vertical downward locking lever (distinctive Calvi detail)
    const lockHubLen = 0.024;
    const lockHubGeo = new THREE.CylinderGeometry(0.0065, 0.0065, lockHubLen, 16);
    lockHubGeo.rotateZ(Math.PI / 2);
    const lockHub = new THREE.Mesh(lockHubGeo, copperMat);
    lockHub.name = 'calvi_slider_lock_hub';
    lockHub.position.set(-(sleeveR + lockHubLen / 2 - 0.003), holderY + 0.004, railZ);
    group.add(lockHub);

    const lockLeverH = 0.042;
    const lockLever = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0028, 0.0026, lockLeverH, 12),
      copperMat
    );
    lockLever.name = 'calvi_slider_lock_lever';
    lockLever.position.set(-(sleeveR + lockHubLen - 0.007), holderY + 0.004 - lockLeverH / 2, railZ);
    group.add(lockLever);

    // Right (+X) horizontal arm + cylindrical wand cradle cup (wand sits inline at X = +0.054 m)
    const wandCenterX = 0.054;
    const armLen = wandCenterX - sleeveR + 0.004;
    const armGeo = new THREE.CylinderGeometry(0.0075, 0.0075, armLen, 16);
    armGeo.rotateZ(Math.PI / 2);
    const holderArm = new THREE.Mesh(armGeo, copperMat);
    holderArm.name = 'calvi_slider_wand_arm';
    holderArm.position.set(sleeveR - 0.002 + armLen / 2, holderY, railZ);
    group.add(holderArm);

    const wandTiltRad = THREE.MathUtils.degToRad(2.2); // Crisp near-vertical posture per thermo_5.jpg
    const cradleCup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.013, 0.030, 22),
      copperMat
    );
    cradleCup.name = 'calvi_slider_cradle_cup';
    cradleCup.rotation.x = wandTiltRad;
    cradleCup.position.set(wandCenterX, holderY, railZ);
    group.add(cradleCup);

    // =========================================================================
    // 4. ULTRA-SLIM STAAFHANDDOUCHE (Ø 2.5 cm × 21.2 cm body + G1/2" neck)
    // =========================================================================
    const wandGroup = new THREE.Group();
    wandGroup.name = 'calvi_staafhanddouche';
    wandGroup.position.set(wandCenterX, holderY, railZ);
    wandGroup.rotation.x = wandTiltRad;
    group.add(wandGroup);

    const wandR = 0.0125; // Ø 25 mm (24 mm CAD / 26 mm product spec)
    const wandBodyH = 0.212; // Exact 212 mm cylinder (CAD doc_5.pdf)

    // Conical 28 mm brushed-copper hose coupling nut seated directly inside the cradle cup
    const coneNutH = 0.028;
    const coneNut = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0115, 0.0092, coneNutH, 20),
      copperSatinMat
    );
    coneNut.name = 'calvi_hose_wand_conical_nut';
    coneNut.position.set(0, -0.004, 0);
    wandGroup.add(coneNut);

    // Short G1/2" threaded wand base collar just above conical nut
    const wandNeck = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0102, 0.0102, 0.008, 18),
      copperSatinMat
    );
    wandNeck.name = 'calvi_wand_g12_neck';
    wandNeck.position.set(0, 0.012, 0);
    wandGroup.add(wandNeck);

    // Main slim brushed-copper cylindrical staafhanddouche body
    const wandBaseY = 0.015;
    const wandBody = new THREE.Mesh(
      new THREE.CylinderGeometry(wandR, wandR, wandBodyH, 24),
      copperMat
    );
    wandBody.name = 'calvi_wand_body';
    wandBody.position.set(0, wandBaseY + wandBodyH / 2, 0);
    wandGroup.add(wandBody);

    // 4 × 11 matrix of crisp light-grey silicone anti-calc spray nubs along upper front (+Z) face
    // Matches fortifura_calvi_glijstang_4.jpg & CAD doc_5.pdf (merged into 1 clean mesh)
    const nozzleGeos: THREE.BufferGeometry[] = [];
    const nozzleTopY = wandBaseY + wandBodyH - 0.014;
    const nozzleRows = 11;
    const nozzleCols = 4;
    const rowStep = 0.0068;
    const colAngles = [-0.42, -0.14, 0.14, 0.42]; // Angular spread across front arc

    for (let r = 0; r < nozzleRows; r++) {
      const ny = nozzleTopY - r * rowStep;
      for (let c = 0; c < nozzleCols; c++) {
        const ang = colAngles[c];
        const nubGeo = new THREE.CylinderGeometry(0.0009, 0.0013, 0.0024, 6);
        nubGeo.rotateX(Math.PI / 2);
        nubGeo.rotateY(ang);
        const nr = wandR + 0.0008;
        nubGeo.translate(Math.sin(ang) * nr, ny, Math.cos(ang) * nr);
        nozzleGeos.push(nubGeo);
      }
    }
    const mergedNozzles = mergeGeometries(nozzleGeos, false);
    for (const g of nozzleGeos) g.dispose();
    const nozzleMesh = new THREE.Mesh(mergedNozzles, siliconeNozzleMat);
    nozzleMesh.name = 'calvi_wand_silicone_nozzles';
    wandGroup.add(nozzleMesh);

    // =========================================================================
    // 5. GLADDE DOUCHESLANG (150 cm smooth brushed copper hose, Ø 14 mm)
    //    Natural hanging U-loop from thermostat outlet to conical wand nut
    //    calibrated so bottom of loop touches exact local Y = 0.000 m
    // =========================================================================
    const hoseR = 0.007; // Exact Ø 14 mm (CAD doc_2.pdf)
    const wandHoseAnchor = new THREE.Vector3(0, -0.017, 0)
      .applyAxisAngle(new THREE.Vector3(1, 0, 0), wandTiltRad)
      .add(wandGroup.position);

    const buildHoseCurve = (bottomDipY: number) =>
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, hoseStartY, mixerZ),
        new THREE.Vector3(-0.006, hoseStartY - 0.11, mixerZ + 0.003),
        new THREE.Vector3(0.006, bottomDipY + 0.014, mixerZ + 0.006),
        new THREE.Vector3(0.032, bottomDipY, mixerZ + 0.007), // Lowest point of smooth U-loop
        new THREE.Vector3(0.058, bottomDipY + 0.020, mixerZ + 0.007),
        new THREE.Vector3(0.070, 0.24, mixerZ + 0.005),
        new THREE.Vector3(0.068, 0.56, railZ + 0.005),
        new THREE.Vector3(0.061, 0.88, railZ + 0.003),
        new THREE.Vector3(wandHoseAnchor.x + 0.002, wandHoseAnchor.y - 0.07, wandHoseAnchor.z + 0.001),
        wandHoseAnchor,
      ]);

    // Calibrate the U-loop bottom dip so the tube geometry's exact lowest vertex sits flush at local Y = 0.000 m
    let dipY = hoseR;
    let hoseGeo!: THREE.TubeGeometry;
    for (let iter = 0; iter < 4; iter++) {
      const testGeo = new THREE.TubeGeometry(buildHoseCurve(dipY), 64, hoseR, 12, false);
      testGeo.computeBoundingBox();
      const minY = testGeo.boundingBox!.min.y;
      if (Math.abs(minY) < 0.0001 || iter === 3) {
        hoseGeo = testGeo;
        break;
      }
      testGeo.dispose();
      dipY -= minY;
    }

    const hoseMesh = new THREE.Mesh(hoseGeo, copperSatinMat);
    hoseMesh.name = 'calvi_smooth_copper_hose';
    group.add(hoseMesh);

    return group;
  },
};
