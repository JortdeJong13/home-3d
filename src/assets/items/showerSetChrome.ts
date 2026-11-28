import * as THREE from 'three';
import { AssetPrefabDefinition } from '../assetTypes';
import { cm } from '../../model/units';

/**
 * Modern Chrome Rainfall Shower Column (Regendoucheset: Thermostaatkraan, Stijgbuis,
 * Regendouchekop & Slanke Handdouche)
 *
 * Based on Technische omschrijving §23 (Sanitair — Badruimte) & Tekening 55.2:
 * - Mounted on the left tiled shower wall (X = 0.414 m), centered in the 0.90 × 1.20 m
 *   shower zone (Z = -7.886 m), facing +X (rotationDeg: 90).
 *
 * Local coordinate system (28 × 44 × 156 cm, placed at elevationOffsetY = 0.70 m):
 * - Back wall rosettes & brackets sit flush at local Z = -depth/2 (-0.22 m), front faces +Z.
 * - Local Y = 0.00 m (world +0.70 m): bottom of neat curved shower hose
 * - Local Y = 0.40 m (world +1.10 m): slim modern thermostatic mixer bar (15 cm c.t.c.)
 * - Local Y = 0.78 m (world +1.48 m): slim stick handheld shower on sliding riser bracket
 * - Local Y = 1.48 m (world +2.18 m): ultra-slim 24 cm circular overhead rainfall disc
 * - Local Y = 1.56 m (world +2.26 m): top of smooth 90° curved overhead riser arm
 */
export const showerSetChromePrefab: AssetPrefabDefinition = {
  prefabId: 'shower_set_chrome',
  defaultLabel: 'Moderne Regendoucheset Verchroomd (Thermostaat, Stijgbuis & Handdouche)',
  defaultDimensions: {
    width: cm(28, 'verified_drawing', 'Modern thermostatic shower mixer bar width 28 cm (24 cm rainfall head)'),
    depth: cm(44, 'assumed', 'Overhead rainfall arm projection (32 cm to disc center + 12 cm radius = 44 cm)'),
    height: cm(156, 'assumed', 'Vertical span from hose bottom (0.70 m) to top of overhead riser arm (2.26 m)'),
  },
  build3D: ({ width, depth, height }) => {
    const group = new THREE.Group();

    // Refined satin-chrome architectural finish
    const chromeMat = new THREE.MeshStandardMaterial({
      color: '#dce0e4',
      roughness: 0.22,
      metalness: 0.62,
    });
    const chromeSoftMat = new THREE.MeshStandardMaterial({
      color: '#c2c7cc',
      roughness: 0.30,
      metalness: 0.54,
    });
    const nozzleFaceMat = new THREE.MeshStandardMaterial({
      color: '#e6e8ea',
      roughness: 0.68,
      metalness: 0.08,
    });
    const nozzleDotMat = new THREE.MeshStandardMaterial({
      color: '#6e7378',
      roughness: 0.78,
      metalness: 0.04,
    });

    const zWall = -depth / 2; // -0.22 m: flush against left tiled shower wall

    // =========================================================================
    // 1. SLEEK THERMOSTATIC MIXER BAR (Local Y = 0.40 m -> World +1.10 m)
    // =========================================================================
    const mixerY = 0.40;
    const mixerZ = zWall + 0.068; // 6.8 cm off wall
    const mixerR = 0.0175;        // Slim 3.5 cm diameter modern cylindrical body

    // Flush cylindrical wall escutcheons (S-koppelingen at standard 15 cm c.t.c.)
    const escGeo = new THREE.CylinderGeometry(0.027, 0.027, 0.008, 24);
    escGeo.rotateX(Math.PI / 2);
    const neckLen = mixerZ - (zWall + 0.008) + 0.004;
    const neckGeo = new THREE.CylinderGeometry(0.011, 0.012, neckLen, 16);
    neckGeo.rotateX(Math.PI / 2);

    for (const side of [-1, 1]) {
      const rx = side * 0.075;
      const esc = new THREE.Mesh(escGeo, chromeMat);
      esc.name = side < 0 ? 'shower_escutcheon_hot' : 'shower_escutcheon_cold';
      esc.position.set(rx, mixerY, zWall + 0.004);
      group.add(esc);

      const neck = new THREE.Mesh(neckGeo, chromeMat);
      neck.name = side < 0 ? 'shower_neck_hot' : 'shower_neck_cold';
      neck.position.set(rx, mixerY, zWall + 0.008 + neckLen / 2 - 0.002);
      group.add(neck);
    }

    // Center mixer cylinder + crisp chamfered end dials spanning exact `width`
    const dialLen = 0.038;
    const centerBarLen = width - 2 * dialLen - 0.004;
    const centerBarGeo = new THREE.CylinderGeometry(mixerR, mixerR, centerBarLen, 24);
    centerBarGeo.rotateZ(Math.PI / 2);
    const mixerBar = new THREE.Mesh(centerBarGeo, chromeMat);
    mixerBar.name = 'shower_mixer_body';
    mixerBar.position.set(0, mixerY, mixerZ);
    group.add(mixerBar);

    const dialGeo = new THREE.CylinderGeometry(mixerR * 0.96, mixerR * 0.96, dialLen, 24);
    dialGeo.rotateZ(Math.PI / 2);
    const ringGeo = new THREE.CylinderGeometry(mixerR * 1.01, mixerR * 1.01, 0.002, 24);
    ringGeo.rotateZ(Math.PI / 2);

    for (const side of [-1, 1]) {
      const dx = side * (centerBarLen / 2 + dialLen / 2 + 0.002);
      const dial = new THREE.Mesh(dialGeo, chromeMat);
      dial.name = side < 0 ? 'shower_dial_flow' : 'shower_dial_temp';
      dial.position.set(dx, mixerY, mixerZ);
      group.add(dial);

      // Subtle hairline divider groove between body and dial
      const groove = new THREE.Mesh(ringGeo, chromeSoftMat);
      groove.name = side < 0 ? 'shower_groove_flow' : 'shower_groove_temp';
      groove.position.set(side * (centerBarLen / 2 + 0.001), mixerY, mixerZ);
      group.add(groove);
    }

    // Bottom G1/2" hose outlet
    const outlet = new THREE.Mesh(
      new THREE.CylinderGeometry(0.009, 0.010, 0.020, 16),
      chromeSoftMat
    );
    outlet.name = 'shower_hose_outlet';
    outlet.position.set(0, mixerY - mixerR - 0.008, mixerZ);
    group.add(outlet);

    // =========================================================================
    // 2. CONTINUOUS CURVED RISER PIPE & OVERHEAD RAINFALL ARM
    //    Rises cleanly from mixer top (Y = 0.415) -> curves 90° forward at Y = 1.55
    //    -> drops slightly into 24 cm ultra-slim rainfall disc centered at Z = +0.10 m
    // =========================================================================
    const riserR = 0.010; // Sleek 2.0 cm diameter riser tube
    const rainCenterZ = depth / 2 - 0.12; // +0.10 m (32 cm from wall; front edge at +0.22 m = +depth/2)
    const riserTopY = height - riserR;    // 1.55 m (tube top at exact 1.56 m = height)
    const bendR = 0.075;                  // Smooth 7.5 cm bend radius

    // Build smooth composite path: vertical rise -> 90° elbow -> horizontal arm -> short downward drop
    const riserPts: THREE.Vector3[] = [
      new THREE.Vector3(0, mixerY + mixerR * 0.8, mixerZ),
      new THREE.Vector3(0, riserTopY - bendR, mixerZ),
    ];
    const elbowSegs = 10;
    for (let i = 1; i <= elbowSegs; i++) {
      const a = (i / elbowSegs) * (Math.PI / 2);
      const y = riserTopY - bendR + Math.sin(a) * bendR;
      const z = mixerZ + bendR - Math.cos(a) * bendR;
      riserPts.push(new THREE.Vector3(0, y, z));
    }
    riserPts.push(new THREE.Vector3(0, riserTopY, rainCenterZ - 0.018));
    riserPts.push(new THREE.Vector3(0, riserTopY - 0.008, rainCenterZ));
    riserPts.push(new THREE.Vector3(0, riserTopY - 0.048, rainCenterZ));

    const riserPath = new THREE.CatmullRomCurve3(riserPts, false, 'centripetal', 0.15);
    const riserMesh = new THREE.Mesh(
      new THREE.TubeGeometry(riserPath, 48, riserR, 14, false),
      chromeMat
    );
    riserMesh.name = 'shower_riser_pipe';
    group.add(riserMesh);

    // Single crisp wall-support bracket near top of vertical riser (local Y = 1.38 m)
    const supportY = riserTopY - bendR - 0.09;
    const supportLen = mixerZ - zWall;
    const supportPost = new THREE.Mesh(
      new THREE.CylinderGeometry(0.008, 0.009, supportLen, 14),
      chromeMat
    );
    supportPost.name = 'shower_riser_wall_bracket';
    supportPost.rotation.x = Math.PI / 2;
    supportPost.position.set(0, supportY, zWall + supportLen / 2);
    group.add(supportPost);

    const supportBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.016, 0.016, 0.006, 18),
      chromeMat
    );
    supportBase.name = 'shower_riser_wall_rosette';
    supportBase.rotation.x = Math.PI / 2;
    supportBase.position.set(0, supportY, zWall + 0.003);
    group.add(supportBase);

    // =========================================================================
    // 3. ULTRA-SLIM 24 CM CIRCULAR OVERHEAD RAINFALL SHOWERHEAD (Regendouchekop)
    // =========================================================================
    const rainDiscY = riserTopY - 0.060; // Local Y = 1.49 m -> World +2.19 m
    const rainR = 0.120;                 // 24 cm diameter modern rain shower disc

    // Ball-joint pivot neck
    const ballJoint = new THREE.Mesh(
      new THREE.SphereGeometry(0.014, 14, 14),
      chromeMat
    );
    ballJoint.name = 'shower_rain_ball_joint';
    ballJoint.position.set(0, rainDiscY + 0.014, rainCenterZ);
    group.add(ballJoint);

    // Ultra-slim chrome top disc (8 mm thick)
    const rainDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(rainR, rainR, 0.008, 36),
      chromeMat
    );
    rainDisc.name = 'shower_rain_head';
    rainDisc.position.set(0, rainDiscY, rainCenterZ);
    group.add(rainDisc);

    // Clean light-grey recessed spray face on underside
    const rainFace = new THREE.Mesh(
      new THREE.CylinderGeometry(rainR - 0.007, rainR - 0.007, 0.003, 36),
      nozzleFaceMat
    );
    rainFace.name = 'shower_rain_spray_face';
    rainFace.position.set(0, rainDiscY - 0.0045, rainCenterZ);
    group.add(rainFace);

    // Subtle concentric nozzle ring detail on underside
    for (const rFrac of [0.35, 0.62, 0.84]) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(rainR * rFrac, 0.0014, 6, 32),
        nozzleDotMat
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0, rainDiscY - 0.0062, rainCenterZ);
      group.add(ring);
    }

    // =========================================================================
    // 4. SLIM MODERN STICK HANDHELD SHOWER & NEAT FLEXIBLE HOSE
    // =========================================================================
    const holderY = 0.78; // Local Y = 0.78 m -> World +1.48 m (clean ergonomic height)
    const sliderSleeve = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.014, 0.044, 18),
      chromeMat
    );
    sliderSleeve.name = 'shower_hand_slider';
    sliderSleeve.position.set(0, holderY, mixerZ);
    group.add(sliderSleeve);

    // Side cradle arm to the right of the riser pipe (+X) so it never clashes with the riser
    const wandX = 0.046;
    const cradleArm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.006, 0.006, wandX, 12),
      chromeMat
    );
    cradleArm.name = 'shower_hand_cradle';
    cradleArm.rotation.z = Math.PI / 2;
    cradleArm.position.set(wandX / 2, holderY, mixerZ);
    group.add(cradleArm);

    // Modern minimalist cylindrical stick handshower (Staafhanddouche, 21 cm tall)
    const wandGroup = new THREE.Group();
    wandGroup.name = 'shower_stick_handheld';
    wandGroup.position.set(wandX, holderY + 0.045, mixerZ + 0.012);
    wandGroup.rotation.x = THREE.MathUtils.degToRad(14);
    group.add(wandGroup);

    const wandBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.010, 0.210, 18),
      chromeMat
    );
    wandBody.name = 'shower_stick_body';
    wandGroup.add(wandBody);

    // Slim recessed nozzle strip on front face of stick handshower
    const wandNozzle = new THREE.Mesh(
      new THREE.BoxGeometry(0.012, 0.088, 0.004),
      nozzleDotMat
    );
    wandNozzle.name = 'shower_stick_nozzles';
    wandNozzle.position.set(0, 0.048, 0.011);
    wandGroup.add(wandNozzle);

    // Smooth, tidy flexible shower hose curving from mixer bottom down to local Y = 0 and up to wand
    const wandBottomLocal = new THREE.Vector3(0, -0.105, 0)
      .applyAxisAngle(new THREE.Vector3(1, 0, 0), wandGroup.rotation.x)
      .add(wandGroup.position);

    const hoseR = 0.0055;
    const hoseCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, mixerY - mixerR - 0.016, mixerZ),
      new THREE.Vector3(-0.010, 0.19, mixerZ + 0.006),
      new THREE.Vector3(0.016, hoseR, mixerZ + 0.010), // Clean U-loop bottom touching local Y = 0
      new THREE.Vector3(wandX + 0.006, 0.22, mixerZ + 0.006),
      new THREE.Vector3(wandX + 0.002, 0.50, mixerZ - 0.004),
      wandBottomLocal,
    ]);
    const hoseMesh = new THREE.Mesh(
      new THREE.TubeGeometry(hoseCurve, 36, hoseR, 10, false),
      chromeSoftMat
    );
    hoseMesh.name = 'shower_flexible_hose';
    group.add(hoseMesh);

    return group;
  },
};
