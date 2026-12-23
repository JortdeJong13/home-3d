import { projectFabricUVs } from '../fabricUVs';
import * as THREE from 'three';
import { AssetPrefabDefinition } from '../assetTypes';
import { cm } from '../../model/units';

const TEX_SIZE = 512;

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

interface UpholsteryTextures {
  boucleMap: THREE.DataTexture;
  boucleBumpMap: THREE.DataTexture;
}

let cachedTextures: UpholsteryTextures | null = null;

function createDataTexture(
  data: Uint8Array<ArrayBuffer>,
  size: number,
  isColor: boolean
): THREE.DataTexture {
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 1); // UVs are scaled directly in real-world metres
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

// Seamless melange with pale yarn curls on a burnt orange woven ground.
function getUpholsteryTextures(): UpholsteryTextures {
  if (cachedTextures) return cachedTextures;

  const totalPx = TEX_SIZE * TEX_SIZE;
  const rBuf = new Float32Array(totalPx);
  const gBuf = new Float32Array(totalPx);
  const bBuf = new Float32Array(totalPx);
  const hBuf = new Float32Array(totalPx);

  // Woven ground
  for (let py = 0; py < TEX_SIZE; py++) {
    for (let px = 0; px < TEX_SIZE; px++) {
      const idx = py * TEX_SIZE + px;
      const warp = Math.sin((px / TEX_SIZE) * Math.PI * 2 * 128) * 0.5 + 0.5;
      const weft = Math.sin((py / TEX_SIZE) * Math.PI * 2 * 128) * 0.5 + 0.5;
      const weave = (((px >> 1) + (py >> 1)) & 1) === 0 ? warp : weft;
      const micro = hash2(px, py, 13);
      const t = weave * 0.55 + micro * 0.45;
      rBuf[idx] = lerp(132, 166, t);
      gBuf[idx] = lerp(86, 118, t);
      bBuf[idx] = lerp(53, 78, t);
      hBuf[idx] = lerp(85, 128, t);
    }
  }

  // Helper to stamp a soft, seamless periodic curved bouclé yarn loop / nub onto the 512×512 tile
  const stampLoop = (
    cx: number,
    cy: number,
    angle: number,
    arcLen: number,
    radius: number,
    thickness: number,
    col: [number, number, number],
    heightVal: number,
    alpha: number
  ) => {
    const steps = Math.max(4, Math.ceil(arcLen * 1.4));
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const radCeil = Math.ceil(thickness + 1);

    for (let s = 0; s <= steps; s++) {
      const f = s / steps - 0.5; // -0.5 .. +0.5
      // Gently curved short yarn curl
      const lx = f * arcLen;
      const ly = Math.sin(f * Math.PI) * radius;
      const sx = cx + lx * cosA - ly * sinA;
      const sy = cy + lx * sinA + ly * cosA;
      // Soft taper at ends of each yarn loop
      const endFade = 1 - 0.35 * (2 * f) * (2 * f);
      const rEff = thickness * endFade;

      const x0 = Math.floor(sx - radCeil);
      const x1 = Math.ceil(sx + radCeil);
      const y0 = Math.floor(sy - radCeil);
      const y1 = Math.ceil(sy + radCeil);

      for (let yy = y0; yy <= y1; yy++) {
        const wy = ((yy % TEX_SIZE) + TEX_SIZE) % TEX_SIZE;
        const dy = yy - sy;
        for (let xx = x0; xx <= x1; xx++) {
          const dist = Math.hypot(xx - sx, dy);
          if (dist >= rEff) continue;
          const wx = ((xx % TEX_SIZE) + TEX_SIZE) % TEX_SIZE;
          const profile = 1 - dist / rEff;
          const w = smoothstep(0, 1, profile) * alpha;
          const idx = wy * TEX_SIZE + wx;
          // Subtle shading across yarn cross-section for plump 3D thread look
          const crownShade = lerp(0.88, 1.06, profile);
          rBuf[idx] = lerp(rBuf[idx], col[0] * crownShade, w);
          gBuf[idx] = lerp(gBuf[idx], col[1] * crownShade, w);
          bBuf[idx] = lerp(bBuf[idx], col[2] * crownShade, w);
          hBuf[idx] = lerp(hBuf[idx], heightVal * lerp(0.85, 1.0, profile), w);
        }
      }
    }
  };

  // 2. Stratified uniform grid of interlocking yarn curls
  // Pass A: rust and terracotta loops
  const gridA = 72;
  const cellA = TEX_SIZE / gridA;
  for (let gy = 0; gy < gridA; gy++) {
    for (let gx = 0; gx < gridA; gx++) {
      const cx = (gx + hash2(gx, gy, 101)) * cellA;
      const cy = (gy + hash2(gx, gy, 103)) * cellA;
      const ang = hash2(gx, gy, 107) * Math.PI * 2;
      const pick = hash2(gx, gy, 109);

      let col: [number, number, number];
      let hVal: number;
      if (pick < 0.34) {
        // Shadow yarn
        col = [103, 62, 38];
        hVal = 148;
      } else if (pick < 0.72) {
        // Rust-red yarn
        col = [176, 113, 70];
        hVal = 186;
      } else {
        // Light terracotta yarn
        col = [205, 151, 103];
        hVal = 212;
      }
      const arcLen = lerp(2.4, 4.4, hash2(gx, gy, 113));
      const curveR = lerp(1.2, 2.4, hash2(gx, gy, 127)) * (hash2(gx, gy, 131) > 0.5 ? 1 : -1);
      const thick = lerp(2.3, 3.4, hash2(gx, gy, 137));
      stampLoop(cx, cy, ang, arcLen, curveR, thick, col, hVal, 0.88);
    }
  }

  // Pass B: lighter loops
  const gridB = 48;
  const cellB = TEX_SIZE / gridB;
  for (let gy = 0; gy < gridB; gy++) {
    for (let gx = 0; gx < gridB; gx++) {
      const density = hash2(gx, gy, 211);
      if (density > 0.82) continue;

      const cx = (gx + hash2(gx, gy, 223)) * cellB;
      const cy = (gy + hash2(gx, gy, 227)) * cellB;
      const ang = hash2(gx, gy, 229) * Math.PI * 2;
      const tone = hash2(gx, gy, 233);
      // Oatmeal and cream highlights
      const col: [number, number, number] = [
        lerp(224, 249, tone),
        lerp(190, 228, tone),
        lerp(153, 200, tone),
      ];
      const arcLen = lerp(2.0, 3.6, hash2(gx, gy, 239));
      const curveR = lerp(1.0, 2.1, hash2(gx, gy, 241)) * (hash2(gx, gy, 251) > 0.5 ? 1 : -1);
      const thick = lerp(2.7, 3.8, hash2(gx, gy, 257));
      stampLoop(cx, cy, ang, arcLen, curveR, thick, col, 236, 0.97);
    }
  }

  const colorData = new Uint8Array(totalPx * 4);
  const bumpData = new Uint8Array(totalPx * 4);
  for (let i = 0; i < totalPx; i++) {
    const idx = i * 4;
    colorData[idx] = Math.max(0, Math.min(255, Math.round(rBuf[i])));
    colorData[idx + 1] = Math.max(0, Math.min(255, Math.round(gBuf[i])));
    colorData[idx + 2] = Math.max(0, Math.min(255, Math.round(bBuf[i])));
    colorData[idx + 3] = 255;

    const bv = Math.max(0, Math.min(255, Math.round(hBuf[i])));
    bumpData[idx] = bv;
    bumpData[idx + 1] = bv;
    bumpData[idx + 2] = bv;
    bumpData[idx + 3] = 255;
  }

  cachedTextures = {
    boucleMap: createDataTexture(colorData, TEX_SIZE, true),
    boucleBumpMap: createDataTexture(bumpData, TEX_SIZE, false),
  };
  return cachedTextures;
}

const SEAT_HEIGHT = cm(42, 'user_supplied', 'Opgegeven zithoogte');
const PROFILE_WIDTH = 0.88;
const PROFILE_DEPTH = 0.94;
const PROFILE_HEIGHT = 0.74;
const TILE_METRES = 0.34;

function chairProfile(): THREE.Path {
  // Sagittal section, in (depth, height) metres. Start at the crest and
  // follow the inner back down into the seat, then return around the outside.
  const path = new THREE.Path();
  path.moveTo(-0.355, PROFILE_HEIGHT);
  path.bezierCurveTo(-0.246, 0.74, -0.196, 0.725, -0.169, 0.665);
  path.bezierCurveTo(-0.143, 0.607, -0.132, 0.521, -0.133, 0.466);
  path.bezierCurveTo(-0.134, 0.424, -0.143, 0.396, -0.118, 0.394);
  path.bezierCurveTo(-0.068, 0.390, -0.007, SEAT_HEIGHT.metres, 0.106, SEAT_HEIGHT.metres);
  path.bezierCurveTo(0.278, SEAT_HEIGHT.metres, 0.395, 0.412, 0.443, 0.339);
  path.bezierCurveTo(0.466, 0.303, 0.470, 0.271, 0.470, 0.211);
  path.bezierCurveTo(0.470, 0.093, 0.418, 0.035, 0.322, 0.025);
  path.bezierCurveTo(0.198, 0.010, -0.163, 0.014, -0.280, 0.028);
  path.bezierCurveTo(-0.386, 0.040, -0.421, 0.089, -0.441, 0.188);
  path.bezierCurveTo(-0.460, 0.283, -0.470, 0.449, -0.470, 0.552);
  path.bezierCurveTo(-0.470, 0.629, -0.461, 0.678, -0.433, 0.708);
  path.bezierCurveTo(-0.412, 0.730, -0.387, 0.74, -0.355, PROFILE_HEIGHT);
  return path;
}

function createUpholstery(): THREE.BufferGeometry {
  const profile = chairProfile();
  const curveEnds = profile.getCurveLengths();
  const sectionLength = profile.getLength();
  const grooves = [
    { center: curveEnds[2], radius: 0.022, depth: 0.014, shade: 0.48 },
    // The front stitch sits flush with the upholstered nose.
    { center: curveEnds[4], radius: 0.004, depth: 0, shade: 0.10 },
    { center: curveEnds[10], radius: 0.008, depth: 0.003, shade: 0.19 },
  ];

  // Include the curve joins exactly, then add samples down both sides of each groove.
  const sectionLengths = [0, ...curveEnds];
  for (const { center, radius } of grooves) {
    for (const offset of [-1, -0.65, -0.32, 0.32, 0.65, 1]) {
      sectionLengths.push(center + radius * offset);
    }
  }
  sectionLengths.sort((a, b) => a - b);
  const samples = sectionLengths.flatMap((start, i) => {
    const end = sectionLengths[i + 1] ?? start;
    const divisions = Math.max(1, Math.ceil((end - start) / 0.009));
    return Array.from({ length: divisions }, (_, step) => lerp(start, end, step / divisions));
  });
  const section = samples.map((distance) => {
    const t = distance / sectionLength;
    const { x: z, y } = profile.getPoint(t);
    const tangent = profile.getTangent(t);
    let recess = 0;
    let shade = 0;
    for (const groove of grooves) {
      const falloff = 1 - THREE.MathUtils.smoothstep(Math.abs(distance - groove.center), 0, groove.radius);
      recess += groove.depth * falloff;
      shade += groove.shade * falloff;
    }
    return { z: z + tangent.y * recess, y: y - tangent.x * recess, shade, distance };
  });

  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const widthSegments = 88;
  const sectionSize = section.length;
  const sideY = 0.205;
  const sideZ = -0.045;

  for (let row = 0; row <= widthSegments; row++) {
    const angle = Math.PI * (row / widthSegments - 0.5);
    const across = Math.sin(angle);
    const edge = Math.abs(across);
    // Keep the seat and stitch level across the front until the corners turn.
    const seatFullness = Math.sqrt(1 - edge ** 6.5);
    const frontFullness = Math.sqrt(1 - edge ** 12);
    const backFullness = Math.sqrt(1 - edge ** 9);
    const depthFullness = Math.sqrt(1 - edge ** 2.7);
    // The top view shows the ends of the crescent about 12 cm ahead of
    // the centre of the seam. Carry that arc across the seat/back join.
    const wrap = 0.146 * Math.sin(edge * Math.PI * 0.62) ** 2;
    for (let i = 0; i < sectionSize; i++) {
      const point = section[i];
      const back = THREE.MathUtils.smoothstep(point.y, 0.42, 0.56);
      const top = THREE.MathUtils.smoothstep(point.y, sideY, 0.335);
      const verticalFullness = lerp(lerp(seatFullness, frontFullness, top), backFullness, back);
      const y = sideY + (point.y - sideY) * verticalFullness;
      const innerFace = THREE.MathUtils.smoothstep(point.z, -0.47, -0.17);
      const seatFade = 1 - THREE.MathUtils.smoothstep(point.z, -0.12, 0.32);
      const upperPanel = THREE.MathUtils.smoothstep(point.y, 0.20, 0.37);
      const z = sideZ + (point.z - sideZ + wrap * innerFace * seatFade * upperPanel) * depthFullness;
      // Only the seat/back seam draws the cloth inward. Keep the outside
      // of the back continuous above and behind the ends of the seam.
      const joinDistance = Math.abs(point.distance - curveEnds[2]);
      const flank = THREE.MathUtils.smoothstep(edge, 0.65, 0.96);
      const taper = THREE.MathUtils.smoothstep(verticalFullness, 0.16, 0.55);
      const fold = flank * taper * (1 - THREE.MathUtils.smoothstep(joinDistance, 0, 0.055));
      const inset = 0.018 * fold;
      positions.push(across * (PROFILE_WIDTH / 2 - inset), y, z);

      const contact = 1 - THREE.MathUtils.smoothstep(joinDistance, 0, 0.095);
      const seamShade = point.shade * Math.max(verticalFullness, flank * taper);
      const tone = (1 - seamShade) * (1 - 0.22 * contact * verticalFullness) * (1 - 0.21 * fold);
      colors.push(tone, tone, tone);

      if (row === 0 || i === 0) continue;
      const d = row * sectionSize + i;
      const c = d - 1;
      const b = d - sectionSize;
      const a = b - 1;
      if (row > 1) indices.push(a, b, c);
      if (row < widthSegments) indices.push(b, d, c);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  // Smooth the two ends of the closed profile before projecting the fabric.
  const normals = geometry.getAttribute('normal');
  const normal = new THREE.Vector3();
  const other = new THREE.Vector3();
  for (let row = 1; row < widthSegments; row++) {
    const first = row * sectionSize;
    const last = first + sectionSize - 1;
    normal.fromBufferAttribute(normals, first).add(other.fromBufferAttribute(normals, last)).normalize();
    normals.setXYZ(first, normal.x, normal.y, normal.z);
    normals.setXYZ(last, normal.x, normal.y, normal.z);
  }
  for (let i = 0; i < sectionSize; i++) {
    normals.setXYZ(i, -1, 0, 0);
    normals.setXYZ(widthSegments * sectionSize + i, 1, 0, 0);
  }
  return projectFabricUVs(geometry, TILE_METRES);
}

export const swivelChairBrownPrefab: AssetPrefabDefinition = {
  prefabId: 'swivel_chair_brown',
  defaultLabel: 'Draaifauteuil gebrand oranje gemêleerd · 88 × 74 × 94 cm (b × h × d)',
  defaultDimensions: {
    width: cm(88, 'user_supplied', 'Opgegeven breedte'),
    height: cm(74, 'user_supplied', 'Opgegeven hoogte'),
    depth: cm(94, 'user_supplied', 'Opgegeven diepte'),
  },
  build3D: ({ width, depth, height, hoverTurnDeg, registerInteractiveDoor }) => {
    const group = new THREE.Group();
    group.scale.set(width / PROFILE_WIDTH, height / PROFILE_HEIGHT, depth / PROFILE_DEPTH);

    const { boucleMap, boucleBumpMap } = getUpholsteryTextures();
    const upholstery = new THREE.Mesh(createUpholstery(), new THREE.MeshStandardMaterial({
      map: boucleMap,
      bumpMap: boucleBumpMap,
      bumpScale: 0.0007,
      roughness: 0.93,
      vertexColors: true,
    }));
    upholstery.name = 'chair_upholstery';
    const swivel = new THREE.Group();
    swivel.position.z = -0.047;
    upholstery.position.z = -swivel.position.z;
    swivel.add(upholstery);
    group.add(swivel);

    const footRadius = 0.352;
    const foot = new THREE.Mesh(
      new THREE.CylinderGeometry(footRadius - 0.003, footRadius, 0.031, 64),
      new THREE.MeshStandardMaterial({ color: '#27221e', roughness: 0.89 }),
    );
    foot.name = 'chair_swivel_base';
    foot.position.set(0, 0.0195, swivel.position.z);
    group.add(foot);

    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(footRadius, footRadius - 0.002, 0.004, 64),
      new THREE.MeshStandardMaterial({ color: '#60574b', roughness: 0.84, metalness: 0.08 }),
    );
    rim.name = 'chair_swivel_rim';
    rim.position.set(0, 0.002, swivel.position.z);
    group.add(rim);

    if (registerInteractiveDoor && hoverTurnDeg) {
      // Keep the resting silhouette hittable as the chair turns away from the pointer.
      const trigger = new THREE.Mesh(upholstery.geometry, upholstery.material);
      trigger.visible = false;
      trigger.userData.isInteractiveTrigger = true;
      group.add(trigger);
      registerInteractiveDoor({
        hoverOnly: true,
        triggerMeshes: [trigger, upholstery, foot, rim],
        pivots: [{
          group: swivel,
          closedAngle: 0,
          currentAngle: 0,
          openAngle: THREE.MathUtils.degToRad(hoverTurnDeg),
          durationSeconds: 1.8,
        }],
      });
    }

    return group;
  },
};
