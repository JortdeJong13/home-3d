import * as THREE from 'three';
import { AssetPrefabDefinition } from '../assetTypes';
import { cm } from '../../model/units';

/**
 * Attic Washing Machine Plumbing Connection (Wasmachinekraan + Afvoer met Sifon — `wm`)
 *
 * Modeled faithfully after the Ooms Wonen / HomeDNA reference photo
 * and Technische omschrijving §21.1 & §23:
 * - Surface-mounted vertical copper supply pipe with wall clips rising to a
 *   chrome-plated brass washing-machine tap (`wasmachinekraan met beluchter`)
 *   with a dark blue/charcoal triangular-lobed handwheel
 * - Surface-mounted matte-white Ø 40 mm PVC drain standpipe (~78 cm tall)
 *   with wall bracket clip and curved PVC U-trap siphon entering the floor
 *
 * Local coordinate convention (exact bounding box, Y = 0 on floor):
 * - X spans [-width/2, +width/2]  (24 cm)
 * - Y spans [0, height]           (116 cm)
 * - Z spans [-depth/2, +depth/2]  (12 cm; back flush on wall at -depth/2, front faces +Z)
 */
export const atticWashingConnectionPrefab: AssetPrefabDefinition = {
  prefabId: 'attic_washing_connection',
  defaultLabel: 'Wasmachine-aansluiting (Kraan met Beluchter & PVC Afvoer met Sifon)',
  defaultDimensions: {
    width: cm(
      24,
      'verified_drawing',
      'Ooms HomeDNA referentiefoto & VK-06/55.3: koperen aanvoer + wasmachinekraan links naast PVC afvoer (24 cm)'
    ),
    depth: cm(
      12,
      'verified_drawing',
      'Ooms HomeDNA referentiefoto: uitsteek kraan + beluchter & sifon vanaf wand (12 cm)'
    ),
    height: cm(
      116,
      'verified_drawing',
      'Ooms HomeDNA referentiefoto & Technische omschrijving §21.1/§23: wasmachinekraan op ~112 cm boven vloer'
    ),
  },

  build3D: ({ width, depth, height }) => {
    const group = new THREE.Group();
    const backZ = -depth / 2; // -0.06 m (flush on wall)
    const frontZ = depth / 2; // +0.06 m

    const copperMat = new THREE.MeshStandardMaterial({
      color: '#b87654', // Soft matte architectural copper
      roughness: 0.56,
      metalness: 0.35,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: '#cfd4d9',
      roughness: 0.36,
      metalness: 0.55,
    });
    const pvcWhiteMat = new THREE.MeshStandardMaterial({
      color: '#f2f0ea',
      roughness: 0.84,
      metalness: 0.0,
    });
    const pvcCollarMat = new THREE.MeshStandardMaterial({
      color: '#dcd8cf',
      roughness: 0.88,
      metalness: 0.0,
    });
    const knobBlueDarkMat = new THREE.MeshStandardMaterial({
      color: '#2d3b4d', // Dark blue-charcoal tap handwheel matching HomeDNA photo
      roughness: 0.72,
      metalness: 0.05,
    });

    // =========================================================================
    // 1. LEFT SIDE: COPPER COLD-WATER RISER + CHROME WASHING MACHINE TAP
    // =========================================================================
    const pipeX = -width / 2 + 0.042; // -0.078 m
    const pipeZ = backZ + 0.018;
    const tapY = height - 0.055; // ~1.105 m

    // Vertical copper supply pipe (flush at Y = 0 up to wall elbow)
    const copperRiser = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0075, 0.0075, tapY, 12),
      copperMat
    );
    copperRiser.position.set(pipeX, tapY / 2, pipeZ);
    group.add(copperRiser);

    // Wall pipe clips along copper riser
    for (const cy of [0.22, 0.58, 0.90]) {
      if (cy >= tapY) continue;
      const clip = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.014, 0.022), pvcCollarMat);
      clip.position.set(pipeX, cy, backZ + 0.011);
      group.add(clip);
    }

    // Wall plate elbow (muurplaat) flush on wall
    const wallPlate = new THREE.Mesh(
      new THREE.CylinderGeometry(0.020, 0.022, 0.012, 16),
      chromeMat
    );
    wallPlate.rotation.x = Math.PI / 2;
    wallPlate.position.set(pipeX, tapY, backZ + 0.006);
    group.add(wallPlate);

    // Chrome horizontal tap body protruding forward
    const bodyLen = 0.072;
    const tapBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.011, 0.011, bodyLen, 14),
      chromeMat
    );
    tapBody.rotation.x = Math.PI / 2;
    tapBody.position.set(pipeX, tapY, backZ + 0.010 + bodyLen / 2);
    group.add(tapBody);

    // Downward threaded hose spout + integrated check-valve aerator (beluchter)
    const spoutZ = backZ + 0.076;
    const spout = new THREE.Mesh(
      new THREE.CylinderGeometry(0.010, 0.012, 0.044, 14),
      chromeMat
    );
    spout.position.set(pipeX, tapY - 0.024, spoutZ);
    group.add(spout);

    // Top stem + dark blue-charcoal handwheel (reaches exact `height` and `frontZ`)
    const knobStem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.007, 0.007, 0.026, 12),
      chromeMat
    );
    knobStem.position.set(pipeX, tapY + 0.018, spoutZ - 0.016);
    group.add(knobStem);

    const wheelY = height - 0.012;
    const handwheel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.024, 0.020, 0.024, 6), // Compact lobed wheel
      knobBlueDarkMat
    );
    handwheel.position.set(pipeX, wheelY, frontZ - 0.024);
    group.add(handwheel);

    // Tiny left edge bracket ensuring exact -width/2 bound
    const leftStop = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.020, 0.010), pvcCollarMat);
    leftStop.position.set(-width / 2 + 0.004, tapY, backZ + 0.005);
    group.add(leftStop);

    // =========================================================================
    // 2. RIGHT SIDE: WHITE Ø 40 MM PVC DRAIN STANDPIPE + U-TRAP SIPHON
    // =========================================================================
    const pvcX = width / 2 - 0.046; // +0.074 m
    const pvcZ = backZ + 0.036;
    const pvcR = 0.020; // Ø 40 mm standard Dutch drain pipe
    const standTopY = 0.80;
    const siphonBotY = 0.14;

    // Upper straight white PVC standpipe (Y = 0.24 .. 0.80 m)
    const standH = standTopY - 0.24;
    const standPipe = new THREE.Mesh(
      new THREE.CylinderGeometry(pvcR, pvcR, standH, 16),
      pvcWhiteMat
    );
    standPipe.position.set(pvcX, 0.24 + standH / 2, pvcZ);
    group.add(standPipe);

    // Slight top flare collar on open drain mouth
    const topFlare = new THREE.Mesh(
      new THREE.CylinderGeometry(pvcR + 0.004, pvcR + 0.002, 0.022, 16),
      pvcWhiteMat
    );
    topFlare.position.set(pvcX, standTopY - 0.011, pvcZ);
    group.add(topFlare);

    // White wall clamp bracket holding the PVC standpipe (matching HomeDNA Photo 3)
    const pvcClampY = 0.62;
    const clampRing = new THREE.Mesh(
      new THREE.CylinderGeometry(pvcR + 0.005, pvcR + 0.005, 0.022, 16),
      pvcWhiteMat
    );
    clampRing.position.set(pvcX, pvcClampY, pvcZ);
    group.add(clampRing);
    const clampStem = new THREE.Mesh(
      new THREE.BoxGeometry(0.028, 0.022, pvcZ - backZ),
      pvcWhiteMat
    );
    clampStem.position.set(pvcX, pvcClampY, backZ + (pvcZ - backZ) / 2);
    group.add(clampStem);

    // Curved S/U-trap siphon at bottom (protruding gently to +X = +width/2)
    const siphonCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(pvcX, 0.24, pvcZ),
      new THREE.Vector3(pvcX, siphonBotY, pvcZ),
      new THREE.Vector3(width / 2 - pvcR, siphonBotY - 0.012, pvcZ + 0.014),
      new THREE.Vector3(width / 2 - pvcR, 0.21, pvcZ + 0.014),
      new THREE.Vector3(pvcX + 0.012, 0.21, pvcZ - 0.006),
      new THREE.Vector3(pvcX + 0.012, 0.001, pvcZ - 0.006),
    ]);
    const siphonMesh = new THREE.Mesh(
      new THREE.TubeGeometry(siphonCurve, 24, pvcR, 14, false),
      pvcWhiteMat
    );
    group.add(siphonMesh);

    // Grey floor entry sleeve flush at Y = 0.000
    const floorStub = new THREE.Mesh(
      new THREE.CylinderGeometry(pvcR + 0.004, pvcR + 0.005, 0.044, 16),
      pvcCollarMat
    );
    floorStub.position.set(pvcX + 0.012, 0.022, pvcZ - 0.006);
    group.add(floorStub);

    return group;
  },
};
