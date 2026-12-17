import * as THREE from 'three';
import { AssetPrefabDefinition } from '../assetTypes';
import { cm } from '../../model/units';

/**
 * Attic Balanced-Ventilation WTW Unit (Brink Renovent Excellent) + Visible Ductwork
 *
 * Modeled faithfully after the Ooms Wonen / HomeDNA attic reference photo
 * and Technische omschrijving §20 (balansventilatie met WTW, kanalen in het zicht):
 * - Brink Renovent Excellent rectangular housing: crisp matte-white outer shell
 *   with signature matte cool-grey full-height center service panel
 * - Raised top white control module with recessed green-lit LCD display & 4 dark buttons
 * - Powder-coated matte-white 4-leg tubular steel floor stand
 * - Exposed dark-charcoal insulated EPP ducts rising from the top spigots (toward roof
 *   WTW combikap) and curving down the right side via a matte-charcoal silencer/manifold
 *   & galvanized transitions into the floor risers
 *
 * Local coordinate convention (exact bounding box, Y = 0 on floor):
 * - X spans [-width/2, +width/2]  (86 cm: 66 cm unit on left + 20 cm right-side duct bay)
 * - Y spans [0, height]           (172 cm: 34 cm stand + 78 cm unit + 60 cm upper EPP ducts)
 * - Z spans [-depth/2, +depth/2]  (58 cm; back at -depth/2 near rear gable wall, front faces +Z)
 */
export const atticWtwUnitPrefab: AssetPrefabDefinition = {
  prefabId: 'attic_wtw_unit',
  defaultLabel: 'WTW-Ventilatie-Unit (Brink Renovent Excellent) & Kanalen',
  defaultDimensions: {
    width: cm(
      86,
      'verified_drawing',
      'Ooms HomeDNA referentiefoto & VK-06/55.3: Brink Renovent Excellent (66 cm) + zichtbare zijkanalen (20 cm)'
    ),
    depth: cm(
      58,
      'verified_drawing',
      'Brink Renovent Excellent diepte (~56.5 cm) incl. wandspeling (58 cm)'
    ),
    height: cm(
      172,
      'verified_drawing',
      'Ooms HomeDNA referentiefoto: onderstel (34 cm) + WTW-kast (78 cm) + opgaande EPP dakkanalen (60 cm)'
    ),
  },

  build3D: ({ width, depth, height }) => {
    const group = new THREE.Group();
    const backZ = -depth / 2; // -0.29 m
    const frontZ = depth / 2; // +0.29 m

    // Soft, powdery matte architectural diorama materials matching HomeDNA Brink photo
    const shellWhiteMat = new THREE.MeshStandardMaterial({
      color: '#f2efe8',
      roughness: 0.86,
      metalness: 0.0,
    });
    const centerGreyMat = new THREE.MeshStandardMaterial({
      color: '#aeb3b8', // Signature Brink Renovent matte grey center door
      roughness: 0.84,
      metalness: 0.02,
    });
    const standWhiteMat = new THREE.MeshStandardMaterial({
      color: '#ebe8e0',
      roughness: 0.88,
      metalness: 0.02,
    });
    const eppDarkMat = new THREE.MeshStandardMaterial({
      color: '#32363c', // Matte dark-charcoal insulated EPP ductwork
      roughness: 0.90,
      metalness: 0.02,
    });
    const collarGreyMat = new THREE.MeshStandardMaterial({
      color: '#5b6169',
      roughness: 0.84,
      metalness: 0.05,
    });
    const galvDuctMat = new THREE.MeshStandardMaterial({
      color: '#bfc4ca', // Soft satin galvanized spiro transition
      roughness: 0.58,
      metalness: 0.28,
    });
    const lcdGreenMat = new THREE.MeshStandardMaterial({
      color: '#88b38c',
      emissive: '#4d7f54',
      emissiveIntensity: 0.35,
      roughness: 0.60,
      metalness: 0.0,
    });
    const buttonDarkMat = new THREE.MeshStandardMaterial({
      color: '#393e45',
      roughness: 0.82,
      metalness: 0.02,
    });
    const pvcDrainMat = new THREE.MeshStandardMaterial({
      color: '#737880',
      roughness: 0.86,
      metalness: 0.0,
    });

    // Unit sits on the local -X side (66 cm wide), leaving 20 cm on +X for the vertical silencer & ducts
    const unitW = Math.min(0.66, width * 0.767);
    const unitD = depth - 0.02; // 0.56 m (2 cm wall clearance behind)
    const standH = 0.34;
    const unitH = 0.76;
    const unitBaseY = standH;
    const unitTopY = unitBaseY + unitH; // 1.10 m
    const unitCenterX = -width / 2 + unitW / 2; // -0.10 m (spans -0.43 .. +0.23 m)
    const unitCenterZ = frontZ - unitD / 2; // +0.01 m (back at -0.27 m, front at +0.29 m)

    // =========================================================================
    // 1. POWDER-COATED WHITE 4-LEG STEEL FLOOR STAND (Y = 0.00 -> 0.34 m)
    // =========================================================================
    const legT = 0.028;
    const frameH = 0.032;
    const standX0 = unitCenterX - unitW / 2 + 0.012;
    const standX1 = unitCenterX + unitW / 2 - 0.012;
    const standZ0 = unitCenterZ - unitD / 2 + 0.018;
    const standZ1 = unitCenterZ + unitD / 2 - 0.018;

    for (const lx of [standX0 + legT / 2, standX1 - legT / 2]) {
      for (const lz of [standZ0 + legT / 2, standZ1 - legT / 2]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(legT, standH, legT), standWhiteMat);
        leg.position.set(lx, standH / 2, lz);
        group.add(leg);
      }
    }
    // Perimeter top rails of stand
    const railSpanX = standX1 - standX0;
    const railSpanZ = standZ1 - standZ0;
    for (const rz of [standZ0 + legT / 2, standZ1 - legT / 2]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(railSpanX, frameH, legT), standWhiteMat);
      rail.position.set(unitCenterX, standH - frameH / 2, rz);
      group.add(rail);
    }
    for (const rx of [standX0 + legT / 2, standX1 - legT / 2]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(legT, frameH, railSpanZ), standWhiteMat);
      rail.position.set(rx, standH - frameH / 2, unitCenterZ);
      group.add(rail);
    }

    // =========================================================================
    // 2. BRINK RENOVENT EXCELLENT MAIN CABINET (White body + Grey center door)
    // =========================================================================
    const mainBodyD = unitD - 0.006;
    const mainBody = new THREE.Mesh(
      new THREE.BoxGeometry(unitW, unitH, mainBodyD),
      shellWhiteMat
    );
    mainBody.position.set(unitCenterX, unitBaseY + unitH / 2, unitCenterZ - 0.003);
    group.add(mainBody);

    // Iconic matte-grey full-height center front panel (reaches exact frontZ)
    const centerPanelW = unitW * 0.56;
    const centerPanel = new THREE.Mesh(
      new THREE.BoxGeometry(centerPanelW, unitH - 0.012, 0.008),
      centerGreyMat
    );
    centerPanel.position.set(unitCenterX, unitBaseY + unitH / 2, frontZ - 0.004);
    group.add(centerPanel);

    // Subtle Brink bottom badge plate on center panel
    const badge = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.022, 0.003), shellWhiteMat);
    badge.position.set(unitCenterX, unitBaseY + 0.075, frontZ - 0.0005);
    group.add(badge);

    // Raised top white control module (green LCD + 4 dark round buttons, matching HomeDNA photo)
    const ctrlW = 0.23;
    const ctrlH = 0.044;
    const ctrlD = 0.065;
    const ctrlY = unitTopY + ctrlH / 2;
    const ctrlZ = frontZ - 0.065;
    const ctrlBox = new THREE.Mesh(new THREE.BoxGeometry(ctrlW, ctrlH, ctrlD), shellWhiteMat);
    ctrlBox.position.set(unitCenterX, ctrlY, ctrlZ);
    group.add(ctrlBox);

    const lcdScreen = new THREE.Mesh(new THREE.BoxGeometry(0.066, 0.024, 0.004), lcdGreenMat);
    lcdScreen.position.set(unitCenterX, ctrlY, ctrlZ + ctrlD / 2 + 0.001);
    group.add(lcdScreen);

    for (const bx of [-0.076, -0.054, 0.054, 0.076]) {
      const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.004, 12), buttonDarkMat);
      btn.rotation.x = Math.PI / 2;
      btn.position.set(unitCenterX + bx, ctrlY, ctrlZ + ctrlD / 2 + 0.001);
      group.add(btn);
    }

    // Condensate drain PVC pipe underneath unit going to rear wall
    const condPipeV = new THREE.Mesh(
      new THREE.CylinderGeometry(0.016, 0.016, 0.14, 10),
      pvcDrainMat
    );
    condPipeV.position.set(unitCenterX - unitW * 0.25, standH - 0.07, backZ + 0.06);
    group.add(condPipeV);
    const condPipeH = new THREE.Mesh(
      new THREE.CylinderGeometry(0.016, 0.016, 0.12, 10),
      pvcDrainMat
    );
    condPipeH.rotation.x = Math.PI / 2;
    condPipeH.position.set(unitCenterX - unitW * 0.25, standH - 0.14, backZ + 0.06);
    group.add(condPipeH);

    // =========================================================================
    // 3. EXPOSED EPP ROOF DUCTS (TOP) & SILENCER / FLOOR RISERS (RIGHT SIDE)
    // =========================================================================
    const ductR = 0.072; // Ø 14.4 cm insulated EPP duct (compact, crisp scale)
    const addSmoothDuct = (pts: THREE.Vector3[], radius: number, mat: THREE.Material, segs = 18) => {
      const curve = new THREE.CatmullRomCurve3(pts);
      const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, segs, radius, 14, false), mat);
      group.add(mesh);
    };

    const addDuctCollar = (x: number, y: number, z: number, radius: number, h = 0.036) => {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(radius + 0.009, radius + 0.009, h, 16), collarGreyMat);
      c.position.set(x, y, z);
      group.add(c);
    };

    // 3a. Two top vertical/angled insulated EPP ducts (intake & exhaust to roof combikap)
    //     Finish strictly vertical so the top cap lands cleanly at exact `height` (1.720 m)
    const spigot1X = unitCenterX - 0.16;
    const spigot2X = unitCenterX + 0.15;
    const spigotZ = backZ + 0.15;
    const topZ = backZ + ductR + 0.015;

    addDuctCollar(spigot1X, unitTopY + 0.018, spigotZ, ductR);
    addSmoothDuct(
      [
        new THREE.Vector3(spigot1X, unitTopY, spigotZ),
        new THREE.Vector3(spigot1X, unitTopY + 0.22, spigotZ),
        new THREE.Vector3(spigot1X + 0.10, height - 0.16, topZ),
        new THREE.Vector3(spigot1X + 0.10, height - 0.02, topZ),
      ],
      ductR,
      eppDarkMat
    );
    const cap1 = new THREE.Mesh(new THREE.CylinderGeometry(ductR, ductR, 0.02, 16), collarGreyMat);
    cap1.position.set(spigot1X + 0.10, height - 0.01, topZ);
    group.add(cap1);

    addDuctCollar(spigot2X, unitTopY + 0.018, spigotZ, ductR);
    addSmoothDuct(
      [
        new THREE.Vector3(spigot2X, unitTopY, spigotZ),
        new THREE.Vector3(spigot2X, unitTopY + 0.20, spigotZ),
        new THREE.Vector3(spigot2X - 0.02, height - 0.16, topZ),
        new THREE.Vector3(spigot2X - 0.02, height - 0.02, topZ),
      ],
      ductR,
      eppDarkMat
    );
    const cap2 = new THREE.Mesh(new THREE.CylinderGeometry(ductR, ductR, 0.02, 16), collarGreyMat);
    cap2.position.set(spigot2X - 0.02, height - 0.01, topZ);
    group.add(cap2);

    // 3b. Right-side distribution duct + acoustic silencer drum entering floor (HomeDNA Photo 2)
    const sideX = width / 2 - 0.088; // +0.342 m -> silencer outer R 0.088 reaches exact +width/2!
    const sideZ = unitCenterZ - 0.02;

    // Upper bend exiting right side of unit down into vertical acoustic silencer
    addSmoothDuct(
      [
        new THREE.Vector3(unitCenterX + unitW / 2 - 0.02, unitTopY - 0.14, sideZ),
        new THREE.Vector3(sideX, unitTopY - 0.06, sideZ),
        new THREE.Vector3(sideX, 0.84, sideZ),
      ],
      0.064,
      galvDuctMat,
      14
    );

    // Chunky dark EPP acoustic silencer drum (geluiddemper)
    const silR = 0.088;
    const silH = 0.42;
    const silY = 0.60;
    const silencer = new THREE.Mesh(new THREE.CylinderGeometry(silR, silR, silH, 18), eppDarkMat);
    silencer.position.set(sideX, silY, sideZ);
    group.add(silencer);
    addDuctCollar(sideX, silY + silH / 2, sideZ, silR - 0.008, 0.032);
    addDuctCollar(sideX, silY - silH / 2, sideZ, silR - 0.008, 0.032);

    // Lower elbow from silencer down into floor slab (flush at Y = 0.000)
    addSmoothDuct(
      [
        new THREE.Vector3(sideX, silY - silH / 2, sideZ),
        new THREE.Vector3(sideX, 0.18, sideZ),
        new THREE.Vector3(sideX - 0.02, 0.06, sideZ - 0.04),
        new THREE.Vector3(sideX - 0.02, 0.001, sideZ - 0.04),
      ],
      0.064,
      galvDuctMat,
      14
    );
    const floorCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.072, 0.076, 0.032, 16),
      collarGreyMat
    );
    floorCollar.position.set(sideX - 0.02, 0.016, sideZ - 0.04);
    group.add(floorCollar);

    // Rear wall mounting cleat ensuring exact -depth/2 back bound
    const rearCleat = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.035, 0.016), standWhiteMat);
    rearCleat.position.set(unitCenterX, unitTopY - 0.08, backZ + 0.008);
    group.add(rearCleat);

    return group;
  },
};
