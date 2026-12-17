import * as THREE from 'three';
import { AssetPrefabDefinition } from '../assetTypes';
import { cm } from '../../model/units';

/**
 * Helper: Creates a rounded-rectangle 2D THREE.Shape in XY centered on X = 0
 * spanning X in [minX, maxX] and Y in [minY, maxY] with corner radius `r`.
 */
function createRoundedRectShape(
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  r: number
): THREE.Shape {
  const rad = Math.min(r, (maxX - minX) * 0.45, (maxY - minY) * 0.45);
  const s = new THREE.Shape();
  s.moveTo(minX + rad, minY);
  s.lineTo(maxX - rad, minY);
  s.quadraticCurveTo(maxX, minY, maxX, minY + rad);
  s.lineTo(maxX, maxY - rad);
  s.quadraticCurveTo(maxX, maxY, maxX - rad, maxY);
  s.lineTo(minX + rad, maxY);
  s.quadraticCurveTo(minX, maxY, minX, maxY - rad);
  s.lineTo(minX, minY + rad);
  s.quadraticCurveTo(minX, minY, minX + rad, minY);
  s.closePath();
  return s;
}

/**
 * Helper: Creates a clockwise rounded-rectangle hole Path for `ExtrudeGeometry`.
 */
function createRoundedRectHole(
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  r: number
): THREE.Path {
  const rad = Math.min(r, (maxX - minX) * 0.45, (maxY - minY) * 0.45);
  const p = new THREE.Path();
  // Clockwise winding for hole
  p.moveTo(minX + rad, minY);
  p.quadraticCurveTo(minX, minY, minX, minY + rad);
  p.lineTo(minX, maxY - rad);
  p.quadraticCurveTo(minX, maxY, minX + rad, maxY);
  p.lineTo(maxX - rad, maxY);
  p.quadraticCurveTo(maxX, maxY, maxX, maxY - rad);
  p.lineTo(maxX, minY + rad);
  p.quadraticCurveTo(maxX, minY, maxX - rad, minY);
  p.lineTo(minX + rad, minY);
  p.closePath();
  return p;
}

/**
 * Helper: Extrudes a horizontal slab (with optional hole) aligned so:
 * - X spans [minX, maxX]
 * - Y spans [yBottom, yBottom + thickness]
 * - Z spans [zBack, zBack + depthProj]
 */
function createHorizontalExtrusion(
  shape: THREE.Shape,
  targetW: number,
  targetD: number,
  thickness: number,
  bevel: number,
  centerX: number,
  zBack: number,
  yBottom: number
): THREE.BufferGeometry {
  const b = Math.min(bevel, thickness * 0.35, targetW * 0.08, targetD * 0.08);
  const coreThick = Math.max(0.002, thickness - 2 * b);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: coreThick,
    bevelEnabled: b > 0.0004,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments: 3,
    curveSegments: 20,
  });

  // Rotate +90° around X: shape +Y -> +Z (forward projection), extrude +Z -> -Y
  geo.rotateX(Math.PI / 2);
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  const curW = bb.max.x - bb.min.x;
  const curH = bb.max.y - bb.min.y;
  const curD = bb.max.z - bb.min.z;

  // Normalize to exact target dimensions around local origin before placing
  const cx = (bb.min.x + bb.max.x) / 2;
  geo.translate(-cx, -bb.min.y, -bb.min.z);
  const sx = curW > 0 ? targetW / curW : 1;
  const sy = curH > 0 ? thickness / curH : 1;
  const sz = curD > 0 ? targetD / curD : 1;
  if (Math.abs(sx - 1) > 1e-5 || Math.abs(sy - 1) > 1e-5 || Math.abs(sz - 1) > 1e-5) {
    geo.scale(sx, sy, sz);
  }
  geo.translate(centerX, yBottom, zBack);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Geberit Renova Plan Compact Hand Basin / Toilet Fontein (40 × 25 cm)
 *
 * Designed per Technische omschrijving §23 (Sanitair · Toiletruimte),
 * Verkooptekening VK-06, and Tekening woonwensen 55.1:
 * - "Geberit Renova Plan: Een wit geglazuurde fontein met overstort en kunststof
 *    afvoer wit met wandbuis en een verchroomde fonteinkraan."
 *
 * Exact Canonical Dimensions (40.0 × 25.0 × 41.0 cm full assembly):
 * - Width (X):  40.0 cm  [-0.200 .. +0.200 m]
 * - Depth (Z):  25.0 cm  [-0.125 .. +0.125 m] (back flat against tiled wall at -0.125 m)
 * - Height (Y): 41.0 cm  [ 0.000 .. +0.410 m]:
 *     • Y = 0.000 .. 0.125 m (12.5 cm): White plastic bottle trap (bekersifon), wall pipe
 *       (wandbuis + rozet), and chrome angle stop valve (hoekstopkraan + aanvoerbuis)
 *     • Y = 0.125 .. 0.275 m (15.0 cm): Geberit Renova Plan 40 × 25 × 15 cm glazed white
 *       ceramic basin with right-side tap ledge, recessed rectangular bowl, chrome drain
 *       plug, and visible chrome-ringed overflow (overstort)
 *     • Y = 0.275 .. 0.410 m (13.5 cm): Slim chrome cold-water fonteinkraan mounted on the
 *       right tap deck, angled cleanly toward the bowl drain
 *
 * When mounted with `elevationOffsetY = 0.625 m`, the basin rim sits at standard Dutch
 * mounting height `Y = 0.900 m` (ceramic body `0.750..0.900 m`, faucet top `1.035 m`,
 * trap bottom `0.625 m`).
 */
export const toiletFonteinRenovaPlanPrefab: AssetPrefabDefinition = {
  prefabId: 'toilet_fontein_renova_plan',
  defaultLabel: 'Fontein Geberit Renova Plan (40 × 25 cm · Chroom Kraan & Sifon)',
  defaultDimensions: {
    width: cm(40.0, 'verified_drawing', 'Geberit Renova Plan fontein (art. 272140000) & Tekening 55.1: 40 cm breed'),
    depth: cm(25.0, 'verified_drawing', 'Geberit Renova Plan fontein (art. 272140000): 25 cm sprong'),
    height: cm(
      41.0,
      'calculated',
      'Totale assemblagehoogte: 12.5 cm bekersifon onderzijde + 15.0 cm keramische fontein + 13.5 cm verchroomde fonteinkraan'
    ),
  },
  build3D: ({ width, depth, height }) => {
    const group = new THREE.Group();

    // Materials matching wallHungToilet.ts (same Geberit white ceramic suite) & diorama palette
    const ceramicMat = new THREE.MeshStandardMaterial({
      color: '#fafaf7',
      roughness: 0.28,
      metalness: 0.02,
    });
    const ceramicInnerMat = new THREE.MeshStandardMaterial({
      color: '#f4f4f0',
      roughness: 0.30,
      metalness: 0.02,
    });
    const pvcWhiteMat = new THREE.MeshStandardMaterial({
      color: '#f0efeb',
      roughness: 0.62,
      metalness: 0.0,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: '#cfd4d8',
      roughness: 0.30,
      metalness: 0.44,
    });
    const darkHoleMat = new THREE.MeshStandardMaterial({
      color: '#32353a',
      roughness: 0.90,
      metalness: 0.02,
    });

    const zBack = -depth / 2; // -0.125 m (flush on tiled rear wall)
    const basinBottomY = 0.125;
    const basinH = 0.150;
    const basinRimY = basinBottomY + basinH; // 0.275 m
    const faucetTopY = height;               // 0.410 m

    // =========================================================================
    // 1. GEBERIT RENOVA PLAN CERAMIC BASIN (40.0 × 25.0 × 15.0 cm)
    //    Crisp architectural rectangle with subtle lower chamfer, right tap deck,
    //    and recessed rectangular hand-washing bowl on the left-center.
    // =========================================================================

    // Bowl opening coordinates in local X and Z-from-back (0..depth)
    const bowlMinX = -width / 2 + 0.028;     // -0.172 m (2.8 cm left rim)
    const bowlMaxX = width / 2 - 0.108;      // +0.092 m (10.8 cm right tap deck)
    const bowlMinD = 0.036;                  // 3.6 cm back rim behind bowl
    const bowlMaxD = depth - 0.028;          // 22.2 cm (2.8 cm front rim)
    const bowlCenterX = (bowlMinX + bowlMaxX) / 2; // -0.040 m
    const bowlCenterZ = zBack + (bowlMinD + bowlMaxD) / 2; // -0.125 + 0.129 = +0.004 m
    const bowlW = bowlMaxX - bowlMinX;       // 0.264 m
    const bowlD = bowlMaxD - bowlMinD;       // 0.186 m

    // 1a. Upper hollow ceramic wall & rim (Y: 0.165 .. 0.275 m, 11.0 cm tall)
    const upperWallBottomY = basinBottomY + 0.040;
    const upperWallH = basinRimY - upperWallBottomY; // 0.110 m
    const upperOuter = createRoundedRectShape(-width / 2, width / 2, 0, depth, 0.010);
    upperOuter.holes.push(createRoundedRectHole(bowlMinX, bowlMaxX, bowlMinD, bowlMaxD, 0.026));
    const upperWallGeo = createHorizontalExtrusion(
      upperOuter,
      width,
      depth,
      upperWallH,
      0.004,
      0,
      zBack,
      upperWallBottomY
    );
    const upperWallMesh = new THREE.Mesh(upperWallGeo, ceramicMat);
    upperWallMesh.name = 'fontein_ceramic_upper';
    group.add(upperWallMesh);

    // 1b. Lower tapered ceramic base / bowl bottom body (Y: 0.125 .. 0.168 m)
    //     Slightly inset on front & sides (6 mm) to replicate Geberit's subtle floating shadow line
    const lowerBaseW = width - 0.012;
    const lowerBaseD = depth - 0.008;
    const lowerOuter = createRoundedRectShape(-lowerBaseW / 2, lowerBaseW / 2, 0, lowerBaseD, 0.012);
    const lowerBaseGeo = createHorizontalExtrusion(
      lowerOuter,
      lowerBaseW,
      lowerBaseD,
      0.044,
      0.006,
      0,
      zBack,
      basinBottomY
    );
    const lowerBaseMesh = new THREE.Mesh(lowerBaseGeo, ceramicMat);
    lowerBaseMesh.name = 'fontein_ceramic_lower';
    group.add(lowerBaseMesh);

    // 1c. Gently sloped porcelain basin floor (slightly recessed to drain center)
    const floorShape = createRoundedRectShape(-bowlW / 2, bowlW / 2, 0, bowlD, 0.022);
    const floorGeo = createHorizontalExtrusion(
      floorShape,
      bowlW + 0.006,
      bowlD + 0.006,
      0.014,
      0.002,
      bowlCenterX,
      zBack + bowlMinD - 0.003,
      upperWallBottomY - 0.004
    );
    const floorMesh = new THREE.Mesh(floorGeo, ceramicInnerMat);
    floorMesh.name = 'fontein_bowl_floor';
    group.add(floorMesh);

    // 1d. Chrome basin drain plug (afvoerplug Ø 4.6 cm) centered in bowl
    const drainY = upperWallBottomY + 0.010;
    const drainOuter = new THREE.Mesh(
      new THREE.CylinderGeometry(0.023, 0.021, 0.003, 24),
      chromeMat
    );
    drainOuter.name = 'fontein_drain_flange';
    drainOuter.position.set(bowlCenterX, drainY + 0.0015, bowlCenterZ);
    group.add(drainOuter);

    const drainCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.016, 0.016, 0.004, 24),
      chromeMat
    );
    drainCap.name = 'fontein_drain_cap';
    drainCap.position.set(bowlCenterX, drainY + 0.0035, bowlCenterZ);
    group.add(drainCap);

    // 1e. Visible chrome-ringed overflow (overstort) on inner rear wall of the bowl
    const overflowY = basinRimY - 0.036;
    const overflowZ = zBack + bowlMinD + 0.001;
    const overflowRingGeo = new THREE.TorusGeometry(0.0095, 0.0022, 10, 20);
    const overflowRing = new THREE.Mesh(overflowRingGeo, chromeMat);
    overflowRing.name = 'fontein_overflow_ring';
    overflowRing.position.set(bowlCenterX, overflowY, overflowZ);
    group.add(overflowRing);

    const overflowHoleGeo = new THREE.CylinderGeometry(0.0082, 0.0082, 0.004, 18);
    overflowHoleGeo.rotateX(Math.PI / 2);
    const overflowHole = new THREE.Mesh(overflowHoleGeo, darkHoleMat);
    overflowHole.name = 'fontein_overflow_hole';
    overflowHole.position.set(bowlCenterX, overflowY, overflowZ - 0.001);
    group.add(overflowHole);

    // =========================================================================
    // 2. VERCHROOMDE FONTEINKRAAN (RIGHT TAP DECK · Y: 0.275 .. 0.410 m)
    //    Sleek modern cold-water toilet tap angled cleanly toward the basin center.
    // =========================================================================
    const tapX = width / 2 - 0.054; // +0.146 m (centered on 10.8 cm right tap deck)
    const tapZ = zBack + 0.072;     // -0.053 m (set back cleanly on deck)
    const tapYaw = -Math.PI * 0.36; // Spout points diagonally -X/+Z toward bowl center

    const faucetGroup = new THREE.Group();
    faucetGroup.name = 'fontein_chrome_faucet';
    faucetGroup.position.set(tapX, basinRimY, tapZ);
    faucetGroup.rotation.y = tapYaw;
    group.add(faucetGroup);

    const faucetTotalH = faucetTopY - basinRimY; // 0.135 m
    // Base escutcheon ring
    const tapBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.020, 0.022, 0.008, 22),
      chromeMat
    );
    tapBase.position.set(0, 0.004, 0);
    faucetGroup.add(tapBase);

    // Main vertical cylindrical faucet body (Ø 3.2 cm)
    const bodyH = faucetTotalH - 0.008; // 0.127 m (hits exact faucetTopY = 0.410 m)
    const tapBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.016, 0.0165, bodyH, 22),
      chromeMat
    );
    tapBody.position.set(0, 0.008 + bodyH / 2, 0);
    faucetGroup.add(tapBody);

    // Slight top chamfered cap (flush with faucetTotalH)
    const tapCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0145, 0.016, 0.005, 22),
      chromeMat
    );
    tapCap.position.set(0, faucetTotalH - 0.0025, 0);
    faucetGroup.add(tapCap);

    // Slim angled cylindrical spout extending toward bowl center (+Z in faucetGroup)
    const spoutLen = 0.095;
    const spoutY = faucetTotalH - 0.024;
    const spoutGeo = new THREE.CylinderGeometry(0.0075, 0.0085, spoutLen, 18);
    spoutGeo.rotateX(Math.PI / 2 - 0.14); // Gentle 8° upward architectural tilt
    const spout = new THREE.Mesh(spoutGeo, chromeMat);
    spout.position.set(0, spoutY + 0.005, spoutLen / 2 + 0.006);
    faucetGroup.add(spout);

    // Aerator / perlator nozzle tip pointing down into bowl
    const tip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.008, 0.0072, 0.012, 16),
      chromeMat
    );
    tip.position.set(0, spoutY + 0.006, spoutLen + 0.004);
    faucetGroup.add(tip);

    // Minimalist cold-water side lever handle (on outer right side of faucet body)
    const handleHub = new THREE.Mesh(
      new THREE.CylinderGeometry(0.010, 0.010, 0.014, 16),
      chromeMat
    );
    handleHub.rotation.z = Math.PI / 2;
    handleHub.position.set(0.018, faucetTotalH - 0.032, 0);
    faucetGroup.add(handleHub);

    const handleLever = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0036, 0.0042, 0.044, 14),
      chromeMat
    );
    handleLever.rotation.x = Math.PI / 2 - 0.25;
    handleLever.position.set(0.022, faucetTotalH - 0.026, 0.018);
    faucetGroup.add(handleLever);

    // =========================================================================
    // 3. KUNSTSTOF AFVOER WIT MET WANDBUIS (WHITE PVC BOTTLE TRAP · Y: 0.000..0.125 m)
    //    Per Technische omschrijving §23: "kunststof afvoer wit met wandbuis".
    // =========================================================================
    const trapCupH = 0.088;
    const trapCupR = 0.029;
    const trapBottomCapH = 0.008;

    // 3a. Bottom removable cleanout cap hitting exact local Y = 0.000 m
    const trapCap = new THREE.Mesh(
      new THREE.CylinderGeometry(trapCupR * 0.94, trapCupR * 0.86, trapBottomCapH, 22),
      pvcWhiteMat
    );
    trapCap.name = 'fontein_siphon_cap';
    trapCap.position.set(bowlCenterX, trapBottomCapH / 2, bowlCenterZ);
    group.add(trapCap);

    // 3b. Cylindrical bottle trap body (Y: 0.008 .. 0.096 m)
    const trapBody = new THREE.Mesh(
      new THREE.CylinderGeometry(trapCupR, trapCupR, trapCupH, 24),
      pvcWhiteMat
    );
    trapBody.name = 'fontein_siphon_body';
    trapBody.position.set(bowlCenterX, trapBottomCapH + trapCupH / 2, bowlCenterZ);
    group.add(trapBody);

    // Upper union nut collar
    const unionNut = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.024, 0.014, 18),
      pvcWhiteMat
    );
    unionNut.position.set(bowlCenterX, trapBottomCapH + trapCupH + 0.007, bowlCenterZ);
    group.add(unionNut);

    // 3c. Vertical Ø 32 mm drain tailpiece up to basin underside (Y: 0.096 .. 0.130 m)
    const tailH = basinBottomY - (trapBottomCapH + trapCupH) + 0.006;
    const tailpiece = new THREE.Mesh(
      new THREE.CylinderGeometry(0.016, 0.016, tailH, 18),
      pvcWhiteMat
    );
    tailpiece.name = 'fontein_siphon_tailpiece';
    tailpiece.position.set(bowlCenterX, trapBottomCapH + trapCupH + tailH / 2, bowlCenterZ);
    group.add(tailpiece);

    // 3d. Horizontal Ø 32 mm white wall pipe (wandbuis) running cleanly into the rear wall
    const wallPipeY = 0.068;
    const wallPipeLen = bowlCenterZ - zBack; // 0.129 m
    const wallPipeGeo = new THREE.CylinderGeometry(0.016, 0.016, wallPipeLen, 18);
    wallPipeGeo.rotateX(Math.PI / 2);
    const wallPipe = new THREE.Mesh(wallPipeGeo, pvcWhiteMat);
    wallPipe.name = 'fontein_siphon_wall_pipe';
    wallPipe.position.set(bowlCenterX, wallPipeY, zBack + wallPipeLen / 2);
    group.add(wallPipe);

    // White PVC wall escutcheon rosette (rozet Ø 6.4 cm) flush at zBack
    const wallRosetteT = 0.010;
    const wallRosetteGeo = new THREE.CylinderGeometry(0.022, 0.032, wallRosetteT, 24);
    wallRosetteGeo.rotateX(Math.PI / 2);
    const wallRosette = new THREE.Mesh(wallRosetteGeo, pvcWhiteMat);
    wallRosette.name = 'fontein_siphon_wall_rosette';
    wallRosette.position.set(bowlCenterX, wallPipeY, zBack + wallRosetteT / 2);
    group.add(wallRosette);

    // =========================================================================
    // 4. SUBTLE CHROME COLD-WATER ANGLE VALVE (HOEKSTOPKRAAN) + SUPPLY TUBE
    // =========================================================================
    const valveX = tapX - 0.010;
    const valveY = 0.056;
    const valveRosetteGeo = new THREE.CylinderGeometry(0.018, 0.023, 0.008, 18);
    valveRosetteGeo.rotateX(Math.PI / 2);
    const valveRosette = new THREE.Mesh(valveRosetteGeo, chromeMat);
    valveRosette.name = 'fontein_angle_valve_rosette';
    valveRosette.position.set(valveX, valveY, zBack + 0.004);
    group.add(valveRosette);

    const valveBodyLen = 0.044;
    const valveBodyGeo = new THREE.CylinderGeometry(0.009, 0.009, valveBodyLen, 14);
    valveBodyGeo.rotateX(Math.PI / 2);
    const valveBody = new THREE.Mesh(valveBodyGeo, chromeMat);
    valveBody.position.set(valveX, valveY, zBack + valveBodyLen / 2);
    group.add(valveBody);

    // Small chrome shut-off knob on front of angle valve
    const valveKnobGeo = new THREE.CylinderGeometry(0.011, 0.010, 0.014, 14);
    valveKnobGeo.rotateX(Math.PI / 2);
    const valveKnob = new THREE.Mesh(valveKnobGeo, chromeMat);
    valveKnob.position.set(valveX, valveY, zBack + valveBodyLen + 0.007);
    group.add(valveKnob);

    // Slim Ø 10 mm chrome supply riser from angle valve into underside of tap deck
    const riserH = basinBottomY - valveY + 0.006;
    const riser = new THREE.Mesh(
      new THREE.CylinderGeometry(0.005, 0.005, riserH, 12),
      chromeMat
    );
    riser.name = 'fontein_supply_riser';
    riser.position.set(valveX, valveY + riserH / 2, zBack + 0.032);
    group.add(riser);

    return group;
  },
};
