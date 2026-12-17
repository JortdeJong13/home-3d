import * as THREE from 'three';
import { AssetPrefabDefinition } from '../assetTypes';
import { cm } from '../../model/units';

/**
 * Floor Heating Manifold (Vloerverwarmingsverdeler — `vv`) — Bouwnummer 55
 *
 * Modeled faithfully after the Ooms Wonen / HomeDNA site reference photo
 * and Technische omschrijving §19 (3 manifolds: Hal under stairs, Slaapkamer 2,
 * and Zolder installation zone):
 * - Dual brushed-steel horizontal collector bars (aanvoer & retour)
 * - 5 terracotta-red PEX floor-heating loops curving neatly into the floor
 *   with dark protective floor sleeves, red handwheel valves & brass lockshields
 * - Circular analog temperature/pressure gauge on the lower bar
 * - Right-side Wilo-style circulation pump (dark housing, satin-silver face,
 *   soft green illuminated status ring) + white thermostatic valves
 * - Galvanized steel vertical supply/return risers with brass top air-vents
 *
 * Local coordinate convention (exact bounding box, Y = 0 on floor):
 * - X spans [-width/2, +width/2]  (50 cm)
 * - Y spans [0, height]           (92 cm)
 * - Z spans [-depth/2, +depth/2]  (18 cm; back at -depth/2 flush on wall, front faces +Z)
 */
export const floorHeatingManifoldPrefab: AssetPrefabDefinition = {
  prefabId: 'floor_heating_manifold',
  defaultLabel: 'Vloerverwarmingsverdeler (vv · 5-groeps met Wilo pomp)',
  defaultDimensions: {
    width: cm(
      50,
      'verified_drawing',
      'Ooms HomeDNA referentiefoto & VK-06/55.1-55.3: 5-groeps stalen verdeler incl. pomp & stijgleidingen (50 cm)'
    ),
    depth: cm(
      18,
      'verified_drawing',
      'Ooms HomeDNA referentiefoto: totale uitsteek verdelerbalk + Wilo circulatiepomp vanaf wand (18 cm)'
    ),
    height: cm(
      92,
      'verified_drawing',
      'Ooms HomeDNA referentiefoto: vloeraansluiting t/m ontluchters boven stijgleidingen (92 cm)'
    ),
  },

  build3D: ({ width, depth, height }) => {
    const group = new THREE.Group();
    const backZ = -depth / 2; // -0.09 m (flush on wall)
    const frontZ = depth / 2; // +0.09 m

    // Soft, powdery matte architectural diorama materials matching HomeDNA photo
    const steelMat = new THREE.MeshStandardMaterial({
      color: '#b9bec4',
      roughness: 0.62,
      metalness: 0.28,
    });
    const darkSteelMat = new THREE.MeshStandardMaterial({
      color: '#6d737a',
      roughness: 0.72,
      metalness: 0.18,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#c4a66a',
      roughness: 0.56,
      metalness: 0.34,
    });
    const pexRedMat = new THREE.MeshStandardMaterial({
      color: '#a84440', // Muted diorama red matching HomeDNA red PEX loops
      roughness: 0.80,
      metalness: 0.0,
    });
    const knobRedMat = new THREE.MeshStandardMaterial({
      color: '#9b3a36',
      roughness: 0.78,
      metalness: 0.0,
    });
    const pumpDarkMat = new THREE.MeshStandardMaterial({
      color: '#2e3238',
      roughness: 0.78,
      metalness: 0.08,
    });
    const pumpFaceMat = new THREE.MeshStandardMaterial({
      color: '#cfd4d9',
      roughness: 0.55,
      metalness: 0.25,
    });
    const sleeveBlackMat = new THREE.MeshStandardMaterial({
      color: '#34383e',
      roughness: 0.88,
      metalness: 0.02,
    });
    const matteWhiteMat = new THREE.MeshStandardMaterial({
      color: '#f1eee8',
      roughness: 0.84,
      metalness: 0.0,
    });
    const ledGreenMat = new THREE.MeshStandardMaterial({
      color: '#63c685',
      emissive: '#3fa966',
      emissiveIntensity: 0.55,
      roughness: 0.45,
      metalness: 0.0,
    });
    const gaugeDialMat = new THREE.MeshStandardMaterial({
      color: '#f7f5f0',
      roughness: 0.72,
      metalness: 0.0,
    });

    const addTube = (p1: THREE.Vector3, p2: THREE.Vector3, r: number, mat: THREE.Material) => {
      const dir = new THREE.Vector3().subVectors(p2, p1);
      const len = dir.length();
      if (len < 0.001) return;
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 10), mat);
      m.position.copy(p1).addScaledVector(dir, 0.5);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      group.add(m);
    };

    const sX = width / 0.50;
    const sY = height / 0.92;

    // 1. Wall mounting brackets (two flat galvanized steel vertical rails flush at backZ)
    const bracketW = 0.026 * sX;
    const bracketD = 0.012;
    const bracketH = 0.36 * sY;
    for (const bx of [-0.21 * sX, 0.08 * sX]) {
      const br = new THREE.Mesh(new THREE.BoxGeometry(bracketW, bracketH, bracketD), steelMat);
      br.position.set(bx, 0.44 * sY, backZ + bracketD / 2);
      group.add(br);
    }

    // 2. Horizontal steel collector bars (upper supply at Y=0.58, lower return at Y=0.33)
    const barW = 0.34 * sX;
    const barH = 0.042 * sY;
    const barD = 0.044;
    const barCenterX = -0.075 * sX; // Spans [-0.245, +0.095] * sX
    const upperBarY = 0.575 * sY;
    const lowerBarY = 0.325 * sY;
    const barZ = backZ + 0.058; // Wall stand-off

    for (const by of [upperBarY, lowerBarY]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(barW, barH, barD), steelMat);
      bar.position.set(barCenterX, by, barZ);
      group.add(bar);

      // Stand-off arms anchoring bar to wall rails
      for (const bx of [-0.21 * sX, 0.08 * sX]) {
        const armD = barZ - backZ - barD / 2;
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.018 * sX, 0.022 * sY, armD), darkSteelMat);
        arm.position.set(bx, by, backZ + armD / 2);
        group.add(arm);
      }
    }

    // 3. Five terracotta-red PEX floor-heating loops + upper red valves + lower lockshields
    const numLoops = 5;
    const loopStartX = -0.215 * sX;
    const loopPitch = 0.052 * sX; // 5.2 cm Dutch standard pitch -> -0.215 .. -0.007
    const upperValveZ = barZ + barD / 2 + 0.022;

    for (let i = 0; i < numLoops; i++) {
      const lx = loopStartX + i * loopPitch;

      // Upper supply valve tee + red rotary handwheel knob on top
      const valveBody = new THREE.Mesh(
        new THREE.CylinderGeometry(0.011, 0.011, 0.042, 12),
        steelMat
      );
      valveBody.position.set(lx, upperBarY + 0.008, upperValveZ);
      group.add(valveBody);

      const valveStub = new THREE.Mesh(
        new THREE.CylinderGeometry(0.009, 0.009, 0.028, 10),
        brassMat
      );
      valveStub.rotation.x = Math.PI / 2;
      valveStub.position.set(lx, upperBarY, barZ + barD / 2 + 0.012);
      group.add(valveStub);

      const redKnob = new THREE.Mesh(
        new THREE.CylinderGeometry(0.016, 0.013, 0.032, 14),
        knobRedMat
      );
      redKnob.position.set(lx, upperBarY + 0.044, upperValveZ);
      group.add(redKnob);

      // Lower brass return valve under lower bar
      const retValve = new THREE.Mesh(
        new THREE.CylinderGeometry(0.010, 0.010, 0.036, 10),
        brassMat
      );
      retValve.position.set(lx, lowerBarY - 0.036, barZ);
      group.add(retValve);

      // Curved supply PEX pipe (from upper valve curving down to floor)
      const supplyCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(lx, upperBarY - 0.012, upperValveZ),
        new THREE.Vector3(lx - 0.006, 0.44 * sY, upperValveZ - 0.004),
        new THREE.Vector3(lx - 0.010, 0.21 * sY, barZ + 0.016),
        new THREE.Vector3(lx - 0.010, 0.055, barZ + 0.014),
        new THREE.Vector3(lx - 0.010, 0.002, barZ + 0.014),
      ]);
      const supplyMesh = new THREE.Mesh(
        new THREE.TubeGeometry(supplyCurve, 16, 0.008, 8, false),
        pexRedMat
      );
      group.add(supplyMesh);

      // Straight-ish return PEX pipe (from lower valve down into floor)
      const retCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(lx, lowerBarY - 0.052, barZ),
        new THREE.Vector3(lx + 0.008, 0.16 * sY, barZ - 0.008),
        new THREE.Vector3(lx + 0.008, 0.055, barZ - 0.010),
        new THREE.Vector3(lx + 0.008, 0.002, barZ - 0.010),
      ]);
      const retMesh = new THREE.Mesh(
        new THREE.TubeGeometry(retCurve, 12, 0.008, 8, false),
        pexRedMat
      );
      group.add(retMesh);

      // Dark floor-entry protective sleeves (flush at Y = 0.000)
      for (const [sx, sz] of [
        [lx - 0.010, barZ + 0.014],
        [lx + 0.008, barZ - 0.010],
      ]) {
        const sleeve = new THREE.Mesh(
          new THREE.CylinderGeometry(0.011, 0.012, 0.052, 10),
          sleeveBlackMat
        );
        sleeve.position.set(sx, 0.026, sz);
        group.add(sleeve);
      }
    }

    // 4. Analog pressure/temperature gauge on front face of lower bar
    const gaugeX = -0.02 * sX;
    const gaugeRim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, 0.018, 18),
      darkSteelMat
    );
    gaugeRim.rotation.x = Math.PI / 2;
    gaugeRim.position.set(gaugeX, lowerBarY, barZ + barD / 2 + 0.011);
    group.add(gaugeRim);

    const gaugeDial = new THREE.Mesh(
      new THREE.CylinderGeometry(0.021, 0.021, 0.003, 18),
      gaugeDialMat
    );
    gaugeDial.rotation.x = Math.PI / 2;
    gaugeDial.position.set(gaugeX, lowerBarY, barZ + barD / 2 + 0.021);
    group.add(gaugeDial);

    // 5. Right-side Wilo circulation pump (bridging lower -> upper collector bar)
    const pumpX = 0.075 * sX;
    const pumpY = (upperBarY + lowerBarY) / 2; // ~0.45 m
    const pumpZ = barZ + 0.044;

    // Vertical pump connecting pipe between lower and upper collector
    addTube(
      new THREE.Vector3(pumpX, lowerBarY, barZ),
      new THREE.Vector3(pumpX, upperBarY + 0.16 * sY, barZ),
      0.016,
      steelMat
    );

    // Pump volute housing + matte-black motor body
    const pumpVolute = new THREE.Mesh(
      new THREE.CylinderGeometry(0.048, 0.048, 0.056, 20),
      pumpDarkMat
    );
    pumpVolute.rotation.x = Math.PI / 2;
    pumpVolute.position.set(pumpX, pumpY, pumpZ - 0.010);
    group.add(pumpVolute);

    // Iconic rectangular Wilo front control module (front face reaches exact frontZ = +depth/2)
    const ctrlW = 0.076;
    const ctrlH = 0.105;
    const ctrlD = Math.max(0.030, frontZ - (pumpZ + 0.004));
    const pumpCtrl = new THREE.Mesh(new THREE.BoxGeometry(ctrlW, ctrlH, ctrlD), pumpDarkMat);
    pumpCtrl.position.set(pumpX + 0.012, pumpY + 0.005, frontZ - ctrlD / 2 - 0.003);
    group.add(pumpCtrl);

    const pumpFace = new THREE.Mesh(new THREE.BoxGeometry(ctrlW - 0.010, ctrlH - 0.012, 0.003), pumpFaceMat);
    pumpFace.position.set(pumpX + 0.012, pumpY + 0.005, frontZ - 0.0015);
    group.add(pumpFace);

    // Signature green Wilo circular status LED
    const statusLed = new THREE.Mesh(
      new THREE.CylinderGeometry(0.007, 0.007, 0.003, 14),
      ledGreenMat
    );
    statusLed.rotation.x = Math.PI / 2;
    statusLed.position.set(pumpX + 0.024, pumpY + 0.005, frontZ - 0.0002);
    group.add(statusLed);

    // 6. Two white thermostatic heads (maximaalthermostaat / aanvoerregeling) above pump
    const thermoHead1 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.019, 0.022, 0.054, 14),
      matteWhiteMat
    );
    thermoHead1.rotation.z = Math.PI / 2;
    thermoHead1.position.set(pumpX + 0.058, upperBarY + 0.095 * sY, barZ + 0.018);
    group.add(thermoHead1);

    const thermoHead2 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.019, 0.022, 0.054, 14),
      matteWhiteMat
    );
    thermoHead2.rotation.z = Math.PI / 2;
    thermoHead2.position.set(pumpX - 0.042, upperBarY + 0.065 * sY, barZ + 0.024);
    group.add(thermoHead2);

    // 7. Galvanized supply & return riser pipes on right side (to floor + top brass air-vents)
    const riser1X = 0.168 * sX;
    const riser2X = 0.214 * sX;
    const riserZ = backZ + 0.036;
    const riserTopY1 = height - 0.042;
    const riserTopY2 = height - 0.125;

    // Riser 1 (tall, reaches exact height with brass air-vent cap)
    addTube(
      new THREE.Vector3(riser1X, 0.0, riserZ),
      new THREE.Vector3(riser1X, riserTopY1, riserZ),
      0.011,
      steelMat
    );
    addTube(
      new THREE.Vector3(riser1X, riserTopY1 - 0.035, riserZ),
      new THREE.Vector3(pumpX, riserTopY1 - 0.035, barZ),
      0.010,
      steelMat
    );
    addTube(
      new THREE.Vector3(pumpX, upperBarY + 0.15 * sY, barZ),
      new THREE.Vector3(pumpX, riserTopY1 - 0.035, barZ),
      0.010,
      steelMat
    );

    const vent1 = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.015, 0.042, 12), brassMat);
    vent1.position.set(riser1X, height - 0.021, riserZ);
    group.add(vent1);

    // Riser 2 (stepped slightly lower on far right, X reaches near +width/2)
    addTube(
      new THREE.Vector3(riser2X, 0.0, riserZ),
      new THREE.Vector3(riser2X, riserTopY2, riserZ),
      0.011,
      steelMat
    );
    addTube(
      new THREE.Vector3(riser2X, riserTopY2 - 0.035, riserZ),
      new THREE.Vector3(pumpX + 0.025, riserTopY2 - 0.035, barZ),
      0.010,
      steelMat
    );

    const vent2 = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.015, 0.042, 12), brassMat);
    vent2.position.set(riser2X, riserTopY2 + 0.021, riserZ);
    group.add(vent2);

    // Dark insulating sleeves at bottom of both main risers + small grey relay box on right
    for (const rx of [riser1X, riser2X]) {
      const rSleeve = new THREE.Mesh(
        new THREE.CylinderGeometry(0.015, 0.016, 0.12, 12),
        sleeveBlackMat
      );
      rSleeve.position.set(rx, 0.06, riserZ);
      group.add(rSleeve);
    }

    // Small matte grey RF pump relay box (matching HomeDNA photo right side; ensures exact +width/2 extent)
    const relayW = 0.044;
    const relayH = 0.088;
    const relayD = 0.048;
    const relayBox = new THREE.Mesh(new THREE.BoxGeometry(relayW, relayH, relayD), darkSteelMat);
    relayBox.position.set(width / 2 - relayW / 2, 0.47 * sY, backZ + relayD / 2 + 0.008);
    group.add(relayBox);

    // Ensure exact -width/2 bound via left end-cap on upper steel collector bar
    const leftCap = new THREE.Mesh(new THREE.BoxGeometry(0.010, barH * 0.9, barD * 0.9), darkSteelMat);
    leftCap.position.set(-width / 2 + 0.005, upperBarY, barZ);
    group.add(leftCap);

    return group;
  },
};
