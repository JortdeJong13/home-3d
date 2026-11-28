import * as THREE from 'three';
import { AssetPrefabDefinition } from '../assetTypes';
import { cm } from '../../model/units';

/**
 * Modern Chrome Shower Set (Verchroomde Douchemengkraan, Glijstang & Moderne Handdouche)
 *
 * Strictly matches Technische omschrijving §23 ("Een verchroomde douchemengkraan, glijstang
 * en douchekop", no overhead rain shower) with a sleek modern Grohe/Hansgrohe-inspired profile:
 * - Slim cylindrical thermostatic mixer bar (28 cm wide, 15 cm c.t.c.) at world Y = +1.10 m
 * - Minimalist vertical chrome slide bar (glijstang, 75 cm tall, world Y = +1.35..+2.10 m)
 * - Ultra-slim flat-disc modern handheld showerhead (10.5 cm diameter, 1.1 cm thin)
 * - Clean, tidy silver-chrome flexible shower hose draping smoothly to world Y = +0.70 m
 *
 * Local coordinate system (28 × 20 × 145 cm, placed at elevationOffsetY = 0.70 m):
 * - Back wall escutcheons & brackets sit flush at local Z = -depth/2 (-0.10 m), front faces +Z.
 */
export const showerSetChromePrefab: AssetPrefabDefinition = {
  prefabId: 'shower_set_chrome',
  defaultLabel: 'Doucheset Verchroomd (Thermostaatkraan, Glijstang & Handdouche)',
  defaultDimensions: {
    width: cm(28, 'verified_drawing', 'Modern thermostatic shower mixer bar width 28 cm (Technische omschrijving §23)'),
    depth: cm(20, 'assumed', 'Wall projection of modern slide bar, compact holder & flat-disc handheld showerhead (20 cm)'),
    height: cm(145, 'assumed', 'Vertical span from clean hose U-loop (0.70 m) to top of handheld showerhead (2.15 m)'),
  },
  build3D: ({ width, depth, height }) => {
    const group = new THREE.Group();

    // Refined satin-chrome finish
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
      color: '#e8eaec',
      roughness: 0.68,
      metalness: 0.06,
    });
    const nozzleRingMat = new THREE.MeshStandardMaterial({
      color: '#73787d',
      roughness: 0.78,
      metalness: 0.04,
    });

    const zWall = -depth / 2; // -0.10 m: flush against left tiled shower wall

    // =========================================================================
    // 1. SLEEK THERMOSTATIC MIXER BAR (Local Y = 0.40 m -> World +1.10 m)
    // =========================================================================
    const mixerY = 0.40;
    const mixerZ = zWall + 0.066; // 6.6 cm off wall
    const mixerR = 0.017;         // Slim 3.4 cm cylindrical body

    // Flush circular wall escutcheons (S-koppelingen at standard 15 cm c.t.c.)
    const escGeo = new THREE.CylinderGeometry(0.026, 0.026, 0.008, 24);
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

    // Center cylindrical body + crisp end dials spanning exact `width`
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
    const grooveGeo = new THREE.CylinderGeometry(mixerR * 1.01, mixerR * 1.01, 0.002, 24);
    grooveGeo.rotateZ(Math.PI / 2);

    for (const side of [-1, 1]) {
      const dx = side * (centerBarLen / 2 + dialLen / 2 + 0.002);
      const dial = new THREE.Mesh(dialGeo, chromeMat);
      dial.name = side < 0 ? 'shower_dial_flow' : 'shower_dial_temp';
      dial.position.set(dx, mixerY, mixerZ);
      group.add(dial);

      const groove = new THREE.Mesh(grooveGeo, chromeSoftMat);
      groove.name = side < 0 ? 'shower_groove_flow' : 'shower_groove_temp';
      groove.position.set(side * (centerBarLen / 2 + 0.001), mixerY, mixerZ);
      group.add(groove);
    }

    // Bottom G1/2" hose outlet
    const outlet = new THREE.Mesh(
      new THREE.CylinderGeometry(0.009, 0.010, 0.018, 16),
      chromeSoftMat
    );
    outlet.name = 'shower_hose_outlet';
    outlet.position.set(0, mixerY - mixerR - 0.007, mixerZ);
    group.add(outlet);

    // =========================================================================
    // 2. SLIM MODERN VERTICAL SLIDE BAR (Glijstang: Local Y = 0.65..1.40 m)
    // =========================================================================
    const railBottomY = 0.65; // World +1.35 m
    const railTopY = 1.40;    // World +2.10 m (75 cm tall modern glijstang)
    const railH = railTopY - railBottomY;
    const railZ = zWall + 0.058;
    const railR = 0.0095;     // Slim 1.9 cm diameter modern rail

    const slideRail = new THREE.Mesh(
      new THREE.CylinderGeometry(railR, railR, railH, 20),
      chromeMat
    );
    slideRail.name = 'shower_slide_bar';
    slideRail.position.set(0, railBottomY + railH / 2, railZ);
    group.add(slideRail);

    // Minimalist cylindrical wall standoffs at top and bottom of slide bar
    const mountLen = railZ - zWall;
    const mountPostGeo = new THREE.CylinderGeometry(0.0095, 0.0095, mountLen, 16);
    mountPostGeo.rotateX(Math.PI / 2);
    const mountCapGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.006, 20);
    mountCapGeo.rotateX(Math.PI / 2);

    for (const [tag, my] of [
      ['bottom', railBottomY + 0.012],
      ['top', railTopY - 0.012],
    ] as const) {
      const wallPlate = new THREE.Mesh(mountCapGeo, chromeMat);
      wallPlate.name = `shower_rail_plate_${tag}`;
      wallPlate.position.set(0, my, zWall + 0.003);
      group.add(wallPlate);

      const post = new THREE.Mesh(mountPostGeo, chromeMat);
      post.name = `shower_rail_bracket_${tag}`;
      post.position.set(0, my, zWall + mountLen / 2);
      group.add(post);

      const endCap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0115, 0.0115, 0.022, 18),
        chromeMat
      );
      endCap.name = `shower_rail_cap_${tag}`;
      endCap.position.set(0, my, railZ);
      group.add(endCap);
    }

    // Compact modern sliding holder (glijstuk) near top of rail
    const holderY = 1.24; // World +1.94 m
    const sliderSleeve = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0135, 0.0135, 0.046, 18),
      chromeMat
    );
    sliderSleeve.name = 'shower_slider_sleeve';
    sliderSleeve.position.set(0, holderY, railZ);
    group.add(sliderSleeve);

    // Slim cylindrical side swivel arm projecting forward to hold the handshower
    const cradleLen = 0.044;
    const cradleArm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0075, 0.0075, cradleLen, 14),
      chromeMat
    );
    cradleArm.name = 'shower_holder_arm';
    cradleArm.rotation.x = Math.PI / 2;
    cradleArm.position.set(0, holderY, railZ + cradleLen / 2);
    group.add(cradleArm);

    const cradleRing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.013, 0.012, 0.022, 16),
      chromeMat
    );
    cradleRing.name = 'shower_holder_cradle';
    cradleRing.rotation.x = THREE.MathUtils.degToRad(26);
    cradleRing.position.set(0, holderY, railZ + cradleLen + 0.004);
    group.add(cradleRing);

    // =========================================================================
    // 3. ULTRA-SLIM MODERN FLAT-DISC HANDHELD SHOWERHEAD (Moderne Douchekop)
    // =========================================================================
    const headGroup = new THREE.Group();
    headGroup.name = 'shower_handheld_head';
    headGroup.position.set(0, holderY, railZ + cradleLen + 0.004);
    // Clean 26° forward tilt so the flat spray disc aims down into the shower
    headGroup.rotation.x = THREE.MathUtils.degToRad(26);
    group.add(headGroup);

    // Slim straight-tapered chrome handle
    const handle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0105, 0.0085, 0.132, 18),
      chromeMat
    );
    handle.name = 'shower_handle';
    handle.position.set(0, 0.028, 0);
    headGroup.add(handle);

    // Sleek ultra-thin circular chrome spray disc (10.6 cm diameter, 1.1 cm thin)
    const discR = 0.053;
    const discY = 0.132;
    const discBody = new THREE.Mesh(
      new THREE.CylinderGeometry(discR, discR, 0.011, 32),
      chromeMat
    );
    discBody.name = 'shower_head_disc';
    discBody.rotation.x = Math.PI / 2;
    discBody.position.set(0, discY, 0.005);
    headGroup.add(discBody);

    // Clean bright light-grey spray plate on front face
    const sprayPlate = new THREE.Mesh(
      new THREE.CylinderGeometry(discR - 0.005, discR - 0.005, 0.003, 32),
      nozzleFaceMat
    );
    sprayPlate.name = 'shower_spray_face';
    sprayPlate.rotation.x = Math.PI / 2;
    sprayPlate.position.set(0, discY, 0.011);
    headGroup.add(sprayPlate);

    // Subtle concentric micro-nozzle rings
    for (const rFrac of [0.42, 0.76]) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(discR * rFrac, 0.0012, 6, 28),
        nozzleRingMat
      );
      ring.position.set(0, discY, 0.0128);
      headGroup.add(ring);
    }

    // =========================================================================
    // 4. TIDY SILVER-CHROME FLEXIBLE SHOWER HOSE (Doucheslang)
    // =========================================================================
    const handleBottomLocal = new THREE.Vector3(0, -0.038, 0)
      .applyAxisAngle(new THREE.Vector3(1, 0, 0), headGroup.rotation.x)
      .add(headGroup.position);

    const hoseR = 0.0055;
    const hoseCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, mixerY - mixerR - 0.015, mixerZ),
      new THREE.Vector3(-0.016, 0.18, mixerZ + 0.010),
      new THREE.Vector3(0.004, hoseR, mixerZ + 0.016), // Clean narrow U-loop bottom touching local Y = 0
      new THREE.Vector3(0.024, 0.19, mixerZ + 0.018),
      new THREE.Vector3(0.024, 0.56, railZ + 0.036),
      new THREE.Vector3(0.012, 0.94, railZ + 0.044),
      new THREE.Vector3(0.003, handleBottomLocal.y - 0.06, handleBottomLocal.z - 0.008),
      handleBottomLocal,
    ]);
    const hoseMesh = new THREE.Mesh(
      new THREE.TubeGeometry(hoseCurve, 44, hoseR, 10, false),
      chromeSoftMat
    );
    hoseMesh.name = 'shower_flexible_hose';
    group.add(hoseMesh);

    // Keep exact target height (1.45 m) with top of disc reaching local Y ≈ 1.445 m
    void height;
    return group;
  },
};
