import * as THREE from 'three';
import { AssetPrefabDefinition } from '../assetTypes';
import { cm } from '../../model/units';

const TEX_SIZE = 256;

function fract(x: number): number {
  return x - Math.floor(x);
}

function hash2(ix: number, iy: number, seed = 0): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function periodicNoise2D(x: number, y: number, px: number, py: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);

  const x0 = ((ix % px) + px) % px;
  const x1 = (x0 + 1) % px;
  const y0 = ((iy % py) + py) % py;
  const y1 = (y0 + 1) % py;

  const a = hash2(x0, y0, seed);
  const b = hash2(x1, y0, seed);
  const c = hash2(x0, y1, seed);
  const d = hash2(x1, y1, seed);

  return lerp(lerp(a, b, ux), lerp(c, d, ux), uy);
}

interface NikiTextureSet {
  fabricMap: THREE.DataTexture;
  woodMap: THREE.DataTexture;
}

let cachedTextures: NikiTextureSet | null = null;

function createDataTexture(data: Uint8Array<ArrayBuffer>, size: number): THREE.DataTexture {
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates soft, low-contrast procedural textures for the Xenos Niki dining chair:
 * - Warm off-white / light oatmeal finely woven matte polyester fabric
 * - Pale natural Scandinavian oak/beech wood grain for the tapered legs & rails
 * Uses THREE.DataTexture so it works identically in Node verification and browser.
 */
function getNikiTextures(): NikiTextureSet {
  if (cachedTextures) return cachedTextures;

  const fabricData = new Uint8Array(TEX_SIZE * TEX_SIZE * 4);
  const woodData = new Uint8Array(TEX_SIZE * TEX_SIZE * 4);

  // 1. Finely woven warm off-white / oatmeal polyester hopsack texture
  for (let py = 0; py < TEX_SIZE; py++) {
    const v = py / TEX_SIZE;
    for (let px = 0; px < TEX_SIZE; px++) {
      const u = px / TEX_SIZE;

      // Subtle orthogonal linen/hopsack weave threads
      const warp = Math.sin(u * Math.PI * 2 * 44) * 0.5 + 0.5;
      const weft = Math.sin(v * Math.PI * 2 * 44) * 0.5 + 0.5;
      const checker = ((Math.floor(u * 44) + Math.floor(v * 44)) & 1) === 0 ? warp : weft;
      const microNoise = hash2(px, py, 31) * 0.4 + periodicNoise2D(u * 12, v * 12, 12, 12, 53) * 0.6;

      // Very gentle warm oatmeal variation (#eae4da -> #dfd8cc)
      const t = checker * 0.52 + microNoise * 0.48;
      const r = Math.round(lerp(223, 236, t));
      const g = Math.round(lerp(216, 230, t));
      const b = Math.round(lerp(204, 219, t));

      const idx = (py * TEX_SIZE + px) * 4;
      fabricData[idx] = r;
      fabricData[idx + 1] = g;
      fabricData[idx + 2] = b;
      fabricData[idx + 3] = 255;
    }
  }

  // 2. Light natural oak/beech wood grain (vertical along V)
  for (let py = 0; py < TEX_SIZE; py++) {
    const v = py / TEX_SIZE;
    for (let px = 0; px < TEX_SIZE; px++) {
      const u = px / TEX_SIZE;

      const warpA = periodicNoise2D(u * 6, v * 3, 6, 3, 101);
      const warpB = periodicNoise2D(u * 14, v * 6, 14, 6, 137);
      const ringCoord = u * 11.0 + warpA * 1.4 + warpB * 0.35 + Math.sin(v * Math.PI * 2) * 0.2;
      const ringPhase = fract(ringCoord);
      const ringBand = Math.sin(ringPhase * Math.PI);
      const latewood = 1.0 - smoothstep(0.18, 0.72, ringBand);

      // Soft pale natural oak/beech (#dfc9a7 -> #d1b892)
      const r = Math.round(lerp(223, 209, latewood));
      const g = Math.round(lerp(201, 184, latewood));
      const b = Math.round(lerp(167, 146, latewood));

      const idx = (py * TEX_SIZE + px) * 4;
      woodData[idx] = r;
      woodData[idx + 1] = g;
      woodData[idx + 2] = b;
      woodData[idx + 3] = 255;
    }
  }

  cachedTextures = {
    fabricMap: createDataTexture(fabricData, TEX_SIZE),
    woodMap: createDataTexture(woodData, TEX_SIZE),
  };
  return cachedTextures;
}

/**
 * Builds a plump, softly contoured D-shaped / rounded-rectangular upholstered seat cushion
 * with gently crowned top and rounded waterfall perimeter edge.
 */
function createSeatCushionGeometry(
  seatWidth: number,
  seatDepth: number,
  seatThickness: number,
  yBottom: number,
  zFront: number
): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 44, 24);
  const pos = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');

  const halfW = seatWidth / 2;
  const halfD = seatDepth / 2;
  const halfT = seatThickness / 2;
  const zCenter = zFront - halfD;
  const yCenter = yBottom + halfT;

  for (let i = 0; i < pos.count; i++) {
    const ux = pos.getX(i);
    const uy = pos.getY(i);
    const uz = pos.getZ(i);

    // Superellipsoid shaping in XZ so corners are generously rounded like a soft squircle cushion
    const sx = Math.sign(ux) * Math.pow(Math.abs(ux), 0.72);
    const sz = Math.sign(uz) * Math.pow(Math.abs(uz), 0.72);

    // Subtle taper toward the rear (-Z) where the rear posts rise behind the cushion
    const rearFactor = Math.max(0, -sz);
    const taperX = 1.0 - 0.075 * rearFactor * rearFactor;

    const x = sx * halfW * taperX;
    const z = zCenter + sz * halfD;

    // Pillowy thickness profile: flatter underside resting on frame, softly crowned top
    const absY = Math.abs(uy);
    const yShape = uy >= 0 ? Math.pow(absY, 0.50) : -Math.pow(absY, 0.42);
    // Gentle dome crown on top center (+5 mm) and subtle waterfall dip at very front edge
    const radialXZ = Math.min(1, Math.hypot(sx, sz));
    const topCrown = uy > 0 ? (1 - radialXZ * radialXZ) * 0.005 : 0;
    const y = yCenter + yShape * halfT + topCrown;

    pos.setXYZ(i, x, y, z);
    uv.setXY(i, (x / seatWidth + 0.5) * 2.0, ((z - zCenter) / seatDepth + 0.5) * 2.0);
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the signature curved wrap-around oval/kidney padded backrest of the Xenos Niki chair.
 * Spans the exact full chair width, reaches exact top height at center-top, and touches -depth/2 at rear.
 */
function createCurvedBackrestGeometry(
  targetWidth: number,
  backHeight: number,
  thickness: number,
  yTop: number,
  zRearMost: number
): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 56, 30);
  const pos = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');

  // Cylindrical wrap radius in XZ (creates the gentle embrace curve seen in the Niki chair)
  const bendRadius = 0.345;
  const maxTheta = Math.asin(Math.min(0.95, (targetWidth * 0.5) / bendRadius));
  const halfArcLen = maxTheta * bendRadius;
  const halfH = backHeight * 0.5;
  const halfT = thickness * 0.5;
  const reclineRad = (7.0 * Math.PI) / 180; // gentle 7° ergonomic backward recline

  for (let i = 0; i < pos.count; i++) {
    const ux = pos.getX(i);
    const uy = pos.getY(i);
    const uz = pos.getZ(i);

    // Oval/pill silhouette in (arcX, localY) with fuller middle & semicircular rounded side wings
    const ax = Math.sign(ux) * Math.pow(Math.abs(ux), 0.78);
    const ay = Math.sign(uy) * Math.pow(Math.abs(uy), 0.70);
    // Slight upward arch at the center top and gentle taper toward the outer wing tips
    const wingTaper = 1.0 - 0.14 * ax * ax;
    const centerArch = (1.0 - ax * ax) * 0.008;

    const arcX = ax * halfArcLen;
    const localY = ay * halfH * wingTaper + centerArch;
    // Softly pillowed front/back thickness
    const localZ = Math.sign(uz) * Math.pow(Math.abs(uz), 0.54) * halfT;

    // Wrap along cylinder centered at (0, +bendRadius) so tips curve forward (+Z)
    const theta = arcX / bendRadius;
    const r = bendRadius - localZ;
    const bx = r * Math.sin(theta);
    const bz = bendRadius - r * Math.cos(theta);

    // Apply subtle backward recline around backrest mid-height
    const cosR = Math.cos(reclineRad);
    const sinR = Math.sin(reclineRad);
    const ry = localY * cosR - bz * sinR;
    const rz = localY * sinR + bz * cosR;

    pos.setXYZ(i, bx, ry, rz);
    uv.setXY(i, (ax + 1) * 1.3, (ay + 1) * 0.7);
  }

  // Normalize exact width, top Y, and rear-most Z so overall chair bounding box is sub-millimetre accurate
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  const curW = bb.max.x - bb.min.x;
  if (curW > 0) {
    geo.scale(targetWidth / curW, 1, 1);
  }
  geo.computeBoundingBox();
  const bb2 = geo.boundingBox!;
  geo.translate(
    -(bb2.min.x + bb2.max.x) / 2,
    yTop - bb2.max.y,
    zRearMost - bb2.min.z
  );

  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a tapered cylindrical wooden leg between two 3D points with rounded end caps.
 */
function createTaperedSegmentMesh(
  pBottom: THREE.Vector3,
  pTop: THREE.Vector3,
  rBottom: number,
  rTop: number,
  mat: THREE.Material,
  name: string
): THREE.Mesh {
  const dir = new THREE.Vector3().subVectors(pTop, pBottom);
  const length = dir.length();
  const geo = new THREE.CylinderGeometry(rTop, rBottom, length, 20, 1);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = name;
  mesh.position.copy(pBottom).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  return mesh;
}

/**
 * Builds a continuous smooth tapered wooden stile along a 3D CatmullRomCurve3
 * (used for the continuous rear legs that extend seamlessly up into the backrest).
 */
function createTaperedCurveTubeGeometry(
  curve: THREE.CatmullRomCurve3,
  radiusAtT: (t: number) => number,
  tubularSegments = 28,
  radialSegments = 18
): THREE.BufferGeometry {
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const pt = new THREE.Vector3();
  const v = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    curve.getPointAt(t, pt);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    const r = radiusAtT(t);

    for (let j = 0; j <= radialSegments; j++) {
      const phi = (j / radialSegments) * Math.PI * 2;
      const cosP = Math.cos(phi);
      const sinP = Math.sin(phi);

      v.copy(pt)
        .addScaledVector(N, cosP * r)
        .addScaledVector(B, sinP * r);

      positions.push(v.x, v.y, v.z);
      uvs.push(j / radialSegments, t * 2.5);
    }
  }

  const stride = radialSegments + 1;
  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  // Cap bottom and top ends cleanly
  const bottomCenterIdx = positions.length / 3;
  const p0 = curve.getPointAt(0);
  positions.push(p0.x, p0.y, p0.z);
  uvs.push(0.5, 0);
  for (let j = 0; j < radialSegments; j++) {
    indices.push(bottomCenterIdx, j + 1, j);
  }

  const topCenterIdx = positions.length / 3;
  const p1 = curve.getPointAt(1);
  positions.push(p1.x, p1.y, p1.z);
  uvs.push(0.5, 1);
  const topRingStart = tubularSegments * stride;
  for (let j = 0; j < radialSegments; j++) {
    indices.push(topCenterIdx, topRingStart + j, topRingStart + j + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a rectangular/rounded wooden stretcher rail connecting two 3D points under the seat.
 */
function createStretcherRailMesh(
  pA: THREE.Vector3,
  pB: THREE.Vector3,
  railWidth: number,
  railHeight: number,
  mat: THREE.Material,
  name: string
): THREE.Mesh {
  const dir = new THREE.Vector3().subVectors(pB, pA);
  const length = dir.length();
  const geo = new THREE.BoxGeometry(railWidth, railHeight, length);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = name;
  mesh.position.copy(pA).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir.clone().normalize());
  return mesh;
}

/**
 * Xenos Eetkamerstoel Niki — Wit (Art. 623478)
 *
 * Scandinavian minimalist dining chair matching the exact Xenos product specifications & photos:
 * - Overall dimensions: 55 cm (W) × 54 cm (D) × 78 cm (H)
 * - Armless design with separate softly crowned padded seat cushion (~46.4 cm seat height)
 * - Open lumbar gap (~10.5 cm) between seat and curved wrap-around oval/kidney backrest
 * - Warm off-white / light oatmeal finely woven matte polyester upholstery
 * - Four splayed tapered round light natural oak/beech legs, continuous rear posts into backrest,
 *   and matching light-wood under-seat stretcher rails
 */
export const diningChairNikiPrefab: AssetPrefabDefinition = {
  prefabId: 'dining_chair_niki',
  defaultLabel: 'Eetkamerstoel Niki (Wit · 55 × 54 × 78 cm)',
  defaultDimensions: {
    width: cm(55, 'user_supplied', 'Xenos Eetkamerstoel Niki (623478) breedte 55 cm'),
    depth: cm(54, 'user_supplied', 'Xenos Eetkamerstoel Niki (623478) diepte 54 cm'),
    height: cm(78, 'user_supplied', 'Xenos Eetkamerstoel Niki (623478) hoogte 78 cm'),
  },
  build3D: ({ width, depth, height, hoverTurnDeg, registerInteractiveDoor }) => {
    const group = new THREE.Group();
    const { fabricMap, woodMap } = getNikiTextures();

    const fabricMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: fabricMap,
      roughness: 0.93,
      metalness: 0.0,
    });

    const woodMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: woodMap,
      roughness: 0.86,
      metalness: 0.0,
    });

    const boltMat = new THREE.MeshStandardMaterial({
      color: '#3a3835',
      roughness: 0.72,
      metalness: 0.12,
    });

    // Proportional scale factors if overridden
    const sx = width / 0.55;
    const sy = height / 0.78;
    const sz = depth / 0.54;

    const halfD = depth / 2;

    // 1. Padded Seat Cushion (Y: 0.408..0.464 m, front edge flush at +depth/2)
    const seatW = 0.465 * sx;
    const seatD = 0.432 * sz;
    const seatThick = 0.056 * sy;
    const seatBottomY = 0.408 * sy;
    const seatGeo = createSeatCushionGeometry(seatW, seatD, seatThick, seatBottomY, halfD);
    const seatMesh = new THREE.Mesh(seatGeo, fabricMat);
    seatMesh.name = 'niki_seat_cushion';
    group.add(seatMesh);

    // 2. Curved Wrap-Around Oval/Kidney Backrest (exact width, top at height, rear at -depth/2)
    const backH = 0.212 * sy;
    const backThick = 0.048 * Math.min(sx, sz);
    const backrestGeo = createCurvedBackrestGeometry(width, backH, backThick, height, -halfD);
    const backrestMesh = new THREE.Mesh(backrestGeo, fabricMat);
    backrestMesh.name = 'niki_backrest_cushion';
    group.add(backrestMesh);

    // 3. Four Tapered Round Light-Wood Legs & Continuous Rear Backrest Posts
    const legRBot = 0.0125 * Math.min(sx, sz);
    const legRTop = 0.0175 * Math.min(sx, sz);
    const railY = 0.392 * sy;

    const frontTopPts: THREE.Vector3[] = [];
    const rearRailPts: THREE.Vector3[] = [];

    for (const side of [-1, 1] as const) {
      const sideLabel = side < 0 ? 'left' : 'right';

      // Front tapered leg (splayed gently outward & forward, resting flush at Y = 0)
      const fBot = new THREE.Vector3(side * 0.212 * sx, 0.0, 0.192 * sz);
      const fTop = new THREE.Vector3(side * 0.184 * sx, 0.416 * sy, 0.162 * sz);
      group.add(
        createTaperedSegmentMesh(fBot, fTop, legRBot, legRTop, woodMat, `niki_leg_front_${sideLabel}`)
      );
      frontTopPts.push(new THREE.Vector3(side * 0.186 * sx, railY, 0.164 * sz));

      // Continuous rear leg + rising backrest post (smooth bent Scandinavian stile)
      const rearCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.204 * sx, 0.0, -0.232 * sz),
        new THREE.Vector3(side * 0.188 * sx, 0.205 * sy, -0.195 * sz),
        new THREE.Vector3(side * 0.174 * sx, 0.405 * sy, -0.168 * sz),
        new THREE.Vector3(side * 0.166 * sx, 0.568 * sy, -0.194 * sz),
        new THREE.Vector3(side * 0.160 * sx, 0.678 * sy, -0.214 * sz),
      ]);
      const rearGeo = createTaperedCurveTubeGeometry(
        rearCurve,
        (t) => {
          // Thickest at the seat-rail joint (~t = 0.55), tapering cleanly to foot (t=0) and backrest (t=1)
          if (t < 0.55) {
            return lerp(legRBot, legRTop, t / 0.55);
          }
          return lerp(legRTop, 0.0135 * Math.min(sx, sz), (t - 0.55) / 0.45);
        },
        28,
        18
      );
      const rearMesh = new THREE.Mesh(rearGeo, woodMat);
      rearMesh.name = `niki_leg_rear_post_${sideLabel}`;
      group.add(rearMesh);

      rearRailPts.push(new THREE.Vector3(side * 0.175 * sx, railY, -0.170 * sz));

      // Subtle dark rear mounting bolt heads where post meets the backrest (2 per post)
      const boltGeo = new THREE.CylinderGeometry(0.0032, 0.0032, 0.004, 10);
      boltGeo.rotateX(Math.PI / 2);
      for (const [bIdx, bY, bZ] of [
        [1, 0.618 * sy, -0.218 * sz],
        [2, 0.662 * sy, -0.226 * sz],
      ] as const) {
        const bolt = new THREE.Mesh(boltGeo, boltMat);
        bolt.name = `niki_backrest_bolt_${sideLabel}_${bIdx}`;
        bolt.position.set(side * 0.162 * sx, bY, bZ);
        group.add(bolt);
      }
    }

    // 4. Matching Light-Wood Under-Seat Frame & Crossed X-Stretcher
    const railW = 0.022 * sx;
    const railH = 0.028 * sy;
    const [fl, fr] = frontTopPts;
    const [rl, rr] = rearRailPts;

    // Perimeter rails
    group.add(createStretcherRailMesh(fl, rl, railW, railH, woodMat, 'niki_rail_left'));
    group.add(createStretcherRailMesh(fr, rr, railW, railH, woodMat, 'niki_rail_right'));
    group.add(createStretcherRailMesh(fl, fr, railW, railH, woodMat, 'niki_rail_front'));
    group.add(createStretcherRailMesh(rl, rr, railW, railH, woodMat, 'niki_rail_rear'));

    // Crossed X-stretcher under the seat cushion (visible in Xenos Niki underframe)
    const xBarW = 0.024 * sx;
    const xBarH = 0.020 * sy;
    const flX = fl.clone().setY(railY + 0.002 * sy);
    const frX = fr.clone().setY(railY + 0.002 * sy);
    const rlX = rl.clone().setY(railY + 0.002 * sy);
    const rrX = rr.clone().setY(railY + 0.002 * sy);
    group.add(createStretcherRailMesh(flX, rrX, xBarW, xBarH, woodMat, 'niki_underframe_x_1'));
    group.add(createStretcherRailMesh(frX, rlX, xBarW, xBarH, woodMat, 'niki_underframe_x_2'));

    // 5. Final precision bounding-box ground-flush & exact height normalization (Y: 0..height)
    group.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(group);
    const actualH = bb.max.y - bb.min.y;
    if (actualH > 0 && Math.abs(actualH - height) > 1e-4) {
      const yScale = height / actualH;
      group.scale.y *= yScale;
      group.position.y -= bb.min.y * yScale;
    } else if (Math.abs(bb.min.y) > 1e-4) {
      group.position.y -= bb.min.y;
    }

    if (!registerInteractiveDoor || hoverTurnDeg === undefined) return group;

    const root = new THREE.Group();
    const pullBack = 0.25;
    const turnAngle = THREE.MathUtils.degToRad(hoverTurnDeg);
    const sidewaysTravel = -Math.sign(turnAngle) * 0.05;
    // Cover both positions so the chair does not slide out from under the pointer.
    const trigger = new THREE.Mesh(
      new THREE.BoxGeometry(width + Math.abs(sidewaysTravel), height, depth + pullBack),
      new THREE.MeshBasicMaterial(),
    );
    trigger.position.set(sidewaysTravel / 2, height / 2, -pullBack / 2);
    trigger.visible = false;
    trigger.userData.isInteractiveTrigger = true;
    root.add(group, trigger);

    registerInteractiveDoor({
      hoverOnly: true,
      triggerMeshes: [trigger],
      slides: [{
        group,
        axis: 'z',
        closedPos: 0,
        openPos: -pullBack,
        currentPos: 0,
        onUpdate: (z, t) => {
          group.position.z = z;
          group.position.x = sidewaysTravel * t * t;
          group.rotation.y = turnAngle * t;
        },
      }],
    });
    return root;
  },
};
