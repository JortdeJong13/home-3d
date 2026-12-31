import * as THREE from 'three';
import { AssetPrefabDefinition } from '../assetTypes';
import { cm } from '../../model/units';

const MIRROR_TEX_SIZE = 256;
let cachedMirrorGlassTex: THREE.DataTexture | null = null;
let cachedOrganicHaloTex: THREE.DataTexture | null = null;
let cachedHaloKey = '';

/**
 * Exact 9-segment cubic Bézier contour extracted directly from the official Saniclass Organic
 * 140 × 93.3 cm CAD drawing (`PM-01-14093`, `saniclass_organic_140_doc_2.pdf`):
 * - Normalized `u ∈ [0, 1]` from left to right when facing the mirror front (`-X -> +X`)
 * - Normalized `v ∈ [0, 1]` from bottom to top (`0 -> height`)
 * - Counter-clockwise winding in (u, v) so ExtrudeGeometry normals point outward & front face is +Z
 */
const SANICLASS_ORGANIC_START: readonly [number, number] = [0.11040, 0.95894];
const SANICLASS_ORGANIC_BEZIERS: ReadonlyArray<
  readonly [number, number, number, number, number, number]
> = [
  [0.04583, 0.92052, 0.00259, 0.82856, 0.00023, 0.72459],
  [-0.00217, 0.61408, 0.01419, 0.50447, 0.04779, 0.40603],
  [0.10455, 0.23645, 0.20176, 0.10499, 0.32021, 0.03770],
  [0.38649, -0.00180, 0.45921, -0.01050, 0.52886, 0.01273],
  [0.70638, 0.08968, 0.85995, 0.25848, 0.96220, 0.48905],
  [0.98532, 0.53815, 0.99848, 0.59619, 1.00000, 0.65622],
  [0.99728, 0.75035, 0.95652, 0.83241, 0.89715, 0.86344],
  [0.68890, 0.97017, 0.46877, 1.01507, 0.24904, 0.99556],
  [0.20184, 0.99424, 0.15508, 0.98187, 0.11040, 0.95894],
];

/**
 * Generates (and caches) a crisp, subtle cool-silver studio glass sheen texture so frameless
 * bathroom mirrors read unmistakably as reflective architectural glass under soft diorama
 * hemisphere lighting (without turning black in the absence of a dark environment cubemap).
 */
function getMirrorGlassTexture(): THREE.DataTexture {
  if (cachedMirrorGlassTex) return cachedMirrorGlassTex;

  const data = new Uint8Array(MIRROR_TEX_SIZE * MIRROR_TEX_SIZE * 4);
  for (let py = 0; py < MIRROR_TEX_SIZE; py++) {
    const v = py / (MIRROR_TEX_SIZE - 1); // 0 bottom -> 1 top
    for (let px = 0; px < MIRROR_TEX_SIZE; px++) {
      const u = px / (MIRROR_TEX_SIZE - 1);

      // Calm cool architectural silver-grey vertical gradient
      let lum = 136 + v * 16 - Math.abs(u - 0.5) * 6;

      // Two whisper-soft diagonal studio reflection bands across the glass
      const diag1 = Math.abs(u * 0.82 + v * 0.68 - 0.95);
      const sheen1 = Math.exp(-Math.pow(diag1 / 0.095, 2)) * 18;
      const diag2 = Math.abs(u * 0.82 + v * 0.68 - 0.60);
      const sheen2 = Math.exp(-Math.pow(diag2 / 0.048, 2)) * 9;

      lum = Math.min(220, Math.max(105, lum + sheen1 + sheen2));

      // Subtle cool-silver mirror tint (slight blue-green silvered glass undertone)
      const idx = (py * MIRROR_TEX_SIZE + px) * 4;
      data[idx] = Math.round(lum * 0.97);
      data[idx + 1] = Math.round(lum * 0.99);
      data[idx + 2] = Math.round(lum * 1.01);
      data[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, MIRROR_TEX_SIZE, MIRROR_TEX_SIZE, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  cachedMirrorGlassTex = tex;
  return tex;
}

/**
 * Evaluates the 9-segment Saniclass Organic cubic Bézier contour into a closed CCW polyline
 * (last point omitted since polygon wraps seamlessly) normalized to exact [0, 1] × [0, 1].
 */
function sampleNormalizedOrganicContour(samplesPerSeg: number): Array<[number, number]> {
  const raw: Array<[number, number]> = [];
  let p0u = SANICLASS_ORGANIC_START[0];
  let p0v = SANICLASS_ORGANIC_START[1];

  for (const [c1u, c1v, c2u, c2v, eu, ev] of SANICLASS_ORGANIC_BEZIERS) {
    for (let s = 0; s < samplesPerSeg; s++) {
      const t = s / samplesPerSeg;
      const mt = 1 - t;
      const b0 = mt * mt * mt;
      const b1 = 3 * mt * mt * t;
      const b2 = 3 * mt * t * t;
      const b3 = t * t * t;
      const u = b0 * p0u + b1 * c1u + b2 * c2u + b3 * eu;
      const v = b0 * p0v + b1 * c1v + b2 * c2v + b3 * ev;
      raw.push([u, v]);
    }
    p0u = eu;
    p0v = ev;
  }

  let minU = Infinity;
  let maxU = -Infinity;
  let minV = Infinity;
  let maxV = -Infinity;
  for (const [u, v] of raw) {
    if (u < minU) minU = u;
    if (u > maxU) maxU = u;
    if (v < minV) minV = v;
    if (v > maxV) maxV = v;
  }

  const spanU = maxU - minU;
  const spanV = maxV - minV;
  return raw.map(([u, v]) => [(u - minU) / spanU, (v - minV) / spanV]);
}

function toMetricContour(
  normPts: ReadonlyArray<[number, number]>,
  width: number,
  height: number
): THREE.Vector2[] {
  return normPts.map(([u, v]) => new THREE.Vector2((u - 0.5) * width, v * height));
}

/**
 * Computes a clean, uniform inward normal offset of a smooth CCW 2D closed polygon.
 */
function offsetContourInward(pts: ReadonlyArray<THREE.Vector2>, inset: number): THREE.Vector2[] {
  const n = pts.length;
  const out: THREE.Vector2[] = [];
  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n];
    const curr = pts[i];
    const next = pts[(i + 1) % n];

    const e1x = curr.x - prev.x;
    const e1y = curr.y - prev.y;
    const len1 = Math.hypot(e1x, e1y) || 1;
    // Left-hand inward normal for CCW polygon
    const n1x = -e1y / len1;
    const n1y = e1x / len1;

    const e2x = next.x - curr.x;
    const e2y = next.y - curr.y;
    const len2 = Math.hypot(e2x, e2y) || 1;
    const n2x = -e2y / len2;
    const n2y = e2x / len2;

    let ax = n1x + n2x;
    let ay = n1y + n2y;
    const alen = Math.hypot(ax, ay) || 1;
    ax /= alen;
    ay /= alen;

    const miter = Math.min(1.5, 1 / Math.max(0.65, ax * n1x + ay * n1y));
    out.push(new THREE.Vector2(curr.x + ax * inset * miter, curr.y + ay * inset * miter));
  }
  return out;
}

function createShapeFromContour(pts: ReadonlyArray<THREE.Vector2>): THREE.Shape {
  const shape = new THREE.Shape();
  shape.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) {
    shape.lineTo(pts[i].x, pts[i].y);
  }
  shape.closePath();
  return shape;
}

function createHoleFromContour(pts: ReadonlyArray<THREE.Vector2>): THREE.Path {
  const path = new THREE.Path();
  path.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) {
    path.lineTo(pts[i].x, pts[i].y);
  }
  path.closePath();
  return path;
}

/**
 * Normalizes UV coordinates on an organic mirror geometry into [0, 1] × [0, 1] across width × height.
 */
function applyNormalizedMirrorUVs(
  geo: THREE.BufferGeometry,
  width: number,
  height: number
): void {
  const pos = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');
  if (!pos || !uv) return;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, (pos.getX(i) + width / 2) / width, pos.getY(i) / height);
  }
  uv.needsUpdate = true;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Precomputes (and caches) a smooth feathered backlit wall-wash halo alpha map strictly following
 * the exact 9-segment Saniclass Organic silhouette using exact 2D polygon signed distance.
 */
function getOrganicHaloTexture(
  contourPts: ReadonlyArray<THREE.Vector2>,
  width: number,
  height: number,
  haloPad: number
): THREE.DataTexture {
  const key = `${width.toFixed(4)}_${height.toFixed(4)}_${haloPad.toFixed(4)}`;
  if (cachedOrganicHaloTex && cachedHaloKey === key) {
    return cachedOrganicHaloTex;
  }

  const texW = 192;
  const texH = 128;
  const planeW = width + 2 * haloPad;
  const planeH = height + 2 * haloPad;
  const n = contourPts.length;

  // Pre-extract flat segment arrays for fast inner loop
  const ax = new Float32Array(n);
  const ay = new Float32Array(n);
  const bx = new Float32Array(n);
  const by = new Float32Array(n);
  const edx = new Float32Array(n);
  const edy = new Float32Array(n);
  const invLen2 = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = contourPts[i];
    const b = contourPts[(i + 1) % n];
    ax[i] = a.x;
    ay[i] = a.y;
    bx[i] = b.x;
    by[i] = b.y;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    edx[i] = dx;
    edy[i] = dy;
    const l2 = dx * dx + dy * dy;
    invLen2[i] = l2 > 1e-12 ? 1 / l2 : 0;
  }

  const data = new Uint8Array(texW * texH * 4);
  for (let py = 0; py < texH; py++) {
    const v = (py + 0.5) / texH;
    const y = v * planeH - haloPad;
    for (let px = 0; px < texW; px++) {
      const u = (px + 0.5) / texW;
      const x = (u - 0.5) * planeW;

      let minDist2 = Infinity;
      let inside = false;
      for (let i = 0; i < n; i++) {
        const pxA = x - ax[i];
        const pyA = y - ay[i];
        let t = (pxA * edx[i] + pyA * edy[i]) * invLen2[i];
        if (t < 0) t = 0;
        else if (t > 1) t = 1;
        const cx = pxA - edx[i] * t;
        const cy = pyA - edy[i] * t;
        const d2 = cx * cx + cy * cy;
        if (d2 < minDist2) minDist2 = d2;

        // Ray-casting parity check for signed distance
        if (ay[i] > y !== by[i] > y) {
          const xInt = ax[i] + ((y - ay[i]) * edx[i]) / edy[i];
          if (x < xInt) inside = !inside;
        }
      }

      const signedDist = (inside ? -1 : 1) * Math.sqrt(minDist2);
      const innerMask = smoothstep(-0.018, 0.002, signedDist);
      const outerFade = Math.pow(Math.max(0, 1 - Math.max(signedDist, 0) / haloPad), 2.15);
      const halo = innerMask * outerFade;

      const byte = Math.round(Math.min(1, Math.max(0, halo)) * 255);
      const idx = (py * texW + px) * 4;
      data[idx] = byte;
      data[idx + 1] = byte;
      data[idx + 2] = byte;
      data[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, texW, texH, THREE.RGBAFormat);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;

  cachedOrganicHaloTex = tex;
  cachedHaloKey = key;
  return tex;
}

/**
 * Saniclass Organic LED Bathroom Mirror (`PM-01-14093`, 140.0 × 93.3 × 3.4 cm)
 *
 * Modeled faithfully after the finalized Saniclass Organic mirror with indirect dimmable LED
 * backlighting, IR wave sensor, and integrated mirror demister:
 * - Silhouette: Exact 9-segment cubic Bézier organic pebble contour from official CAD drawing
 *   (`saniclass_organic_140_doc_2.pdf`): fuller high rounded lobe on left (`u = 0`), tapered
 *   upward-sweeping lobe on right (`u = 1`).
 * - Depth: Exact 3.4 cm total wall projection (`30 mm` recessed rear chassis inset ~20 mm from the
 *   perimeter + continuous indirect warm LED diffuser strip + `4 mm` frameless beveled silvered glass).
 * - Subtle twin-dot IR wave sensor mark near bottom (`u = 0.4550, v = 0.1522`).
 * - Soft feathered warm indirect LED wall-wash halo shader following the exact organic contour,
 *   driven by the separate mirror lighting circuit.
 *
 * Local coordinate system (140.0 × 3.4 × 93.3 cm, placed at elevationOffsetY = 1.167 m):
 * - X spans [-0.700, +0.700 m] (exact 140.0 cm)
 * - Y spans [0.000, +0.933 m] (bottom at Y = 0 -> top at Y = 0.933 m; +1.167..+2.100 m mounted)
 * - Z spans [-0.017, +0.017 m] (rear chassis flush on tiled wall at -0.017 m, mirror face at +0.017 m)
 */
export const saniclassOrganicMirrorPrefab: AssetPrefabDefinition = {
  prefabId: 'saniclass_organic_mirror_140x93',
  defaultLabel: 'Saniclass Organic Badkamerspiegel met Indirecte LED & Verwarming (140 × 93,3 cm)',
  defaultDimensions: {
    width: cm(140.0, 'user_supplied', 'Saniclass Organic PM-01-14093 spiegel breedte 140.0 cm'),
    depth: cm(3.4, 'user_supplied', 'Saniclass Organic PM-01-14093 totale diepte incl. 30 mm chassis + 4 mm glas = 3.4 cm'),
    height: cm(93.3, 'user_supplied', 'Saniclass Organic PM-01-14093 spiegel hoogte 93.3 cm'),
  },
  build3D: ({ width, depth, height, registerNightShader, registerEmitter }) => {
    const group = new THREE.Group();
    const mirrorTex = getMirrorGlassTexture();
    for (const x of [-.35, 0, .35]) {
      registerEmitter?.({ anchor: group, offset: [x * width, height / 2, .075],
        lumens: 450 / 3, reach: 2.1, kelvin: 3000 });
    }

    const halfD = depth / 2; // 0.017 m
    const glassTotalT = 0.004; // 4 mm frameless mirror glass plate per CAD drawing
    const backingT = 0.001; // 1 mm dark silvered edge backing
    const frontGlassT = glassTotalT - backingT; // 3 mm beveled mirror glass
    const housingDepth = depth - glassTotalT; // 30 mm recessed rear chassis

    // Sample smooth organic contour (18 subdivisions per Bézier = 162 crisp segments)
    const normPts = sampleNormalizedOrganicContour(18);
    const outerContour = toMetricContour(normPts, width, height);

    // --- Materials ---
    const housingMat = new THREE.MeshStandardMaterial({
      color: '#4b5156',
      roughness: 0.78,
      metalness: 0.16,
    });
    const ledDiffuserMat = new THREE.MeshStandardMaterial({
      color: '#fff4df',
      emissive: '#ffd28c',
      emissiveIntensity: 0.68,
      roughness: 0.36,
      metalness: 0.0,
    });
    ledDiffuserMat.name = 'mirror_led';
    const mirrorBackingMat = new THREE.MeshStandardMaterial({
      color: '#5a5f64',
      roughness: 0.52,
      metalness: 0.22,
    });
    const mirrorGlassMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: mirrorTex,
      roughness: 0.22,
      metalness: 0.30,
    });
    const irSensorDotMat = new THREE.MeshStandardMaterial({
      color: '#cfd4d8',
      emissive: '#e8eef2',
      emissiveIntensity: 0.25,
      roughness: 0.32,
      metalness: 0.05,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });

    // =========================================================================
    // 1. RECESSED REAR ALUMINUM CHASSIS (30 mm deep, inset ~28 mm from rim)
    //    Flush against the tiled bathroom wall at Z = -0.017 m .. +0.013 m
    // =========================================================================
    const ledOuterInset = 0.019; // ~20 mm perimeter recess matching CAD BACK VIEW
    const chassisInset = 0.030;  // 11 mm continuous LED diffuser strip around chassis
    const chassisContour = offsetContourInward(outerContour, chassisInset);
    const chassisGeo = new THREE.ExtrudeGeometry(createShapeFromContour(chassisContour), {
      depth: housingDepth,
      bevelEnabled: false,
      steps: 1,
    });
    chassisGeo.translate(0, 0, -halfD);
    chassisGeo.computeVertexNormals();

    const chassisMesh = new THREE.Mesh(chassisGeo, housingMat);
    chassisMesh.name = 'saniclass_organic_rear_chassis';
    group.add(chassisMesh);

    // =========================================================================
    // 2. CONTINUOUS INDIRECT WARM LED DIFFUSER BAND AROUND RECESSED PERIMETER
    // =========================================================================
    const ledOuterContour = offsetContourInward(outerContour, ledOuterInset);
    const ledRingShape = createShapeFromContour(ledOuterContour);
    ledRingShape.holes.push(createHoleFromContour(chassisContour));
    const ledDepth = 0.016; // Tucked smoothly inside the 30 mm rear gap
    const ledRingGeo = new THREE.ExtrudeGeometry(ledRingShape, {
      depth: ledDepth,
      bevelEnabled: false,
      steps: 1,
    });
    ledRingGeo.translate(0, 0, halfD - glassTotalT - ledDepth);
    ledRingGeo.computeVertexNormals();

    const ledRingMesh = new THREE.Mesh(ledRingGeo, ledDiffuserMat);
    ledRingMesh.name = 'saniclass_organic_led_strip';
    group.add(ledRingMesh);

    // =========================================================================
    // 3. 4 MM FRAMELESS BEVELED ORGANIC MIRROR GLASS (Z: +0.013 .. +0.017 m)
    // =========================================================================
    // 3a. Thin dark-silver edge backing (1.0 mm) creating the crisp frameless glass perimeter line
    const backingGeo = new THREE.ExtrudeGeometry(createShapeFromContour(outerContour), {
      depth: backingT,
      bevelEnabled: false,
      steps: 1,
    });
    backingGeo.computeBoundingBox();
    const bbb = backingGeo.boundingBox!;
    backingGeo.translate(-(bbb.min.x + bbb.max.x) / 2, -bbb.min.y, -bbb.min.z);
    backingGeo.computeBoundingBox();
    const bbb2 = backingGeo.boundingBox!;
    backingGeo.scale(
      width / (bbb2.max.x - bbb2.min.x),
      height / (bbb2.max.y - bbb2.min.y),
      backingT / (bbb2.max.z - bbb2.min.z)
    );
    backingGeo.translate(0, 0, halfD - glassTotalT);
    backingGeo.computeVertexNormals();

    const backingMesh = new THREE.Mesh(backingGeo, mirrorBackingMat);
    backingMesh.name = 'saniclass_organic_glass_backing';
    group.add(backingMesh);

    // 3b. Beveled cool-silver mirror plate (3.0 mm, normalized to exact width × height × 0.003 m)
    const bevel = 0.0006;
    const glassContour = offsetContourInward(outerContour, bevel);
    const glassGeo = new THREE.ExtrudeGeometry(createShapeFromContour(glassContour), {
      depth: frontGlassT - 2 * bevel,
      bevelEnabled: true,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 2,
      steps: 1,
    });
    glassGeo.computeBoundingBox();
    const gbb = glassGeo.boundingBox!;
    glassGeo.translate(-(gbb.min.x + gbb.max.x) / 2, -gbb.min.y, -gbb.min.z);
    glassGeo.computeBoundingBox();
    const gbb2 = glassGeo.boundingBox!;
    glassGeo.scale(
      width / (gbb2.max.x - gbb2.min.x),
      height / (gbb2.max.y - gbb2.min.y),
      frontGlassT / (gbb2.max.z - gbb2.min.z)
    );
    glassGeo.translate(0, 0, halfD - frontGlassT);
    applyNormalizedMirrorUVs(glassGeo, width, height);
    glassGeo.computeVertexNormals();

    const glassMesh = new THREE.Mesh(glassGeo, mirrorGlassMat);
    glassMesh.name = 'saniclass_organic_mirror_glass';
    group.add(glassMesh);

    // =========================================================================
    // 4. SUBTLE TWIN-DOT IR WAVE SENSOR MARK (u = 0.4550, v = 0.1522 per CAD)
    // =========================================================================
    const irX = (0.4550 - 0.5) * width;
    const irY = 0.1522 * height;
    const dotGeo = new THREE.CircleGeometry(0.0020, 16);
    for (const [tag, dx] of [
      ['left', -0.0042],
      ['right', 0.0042],
    ] as const) {
      const dotMesh = new THREE.Mesh(dotGeo, irSensorDotMat);
      dotMesh.name = `saniclass_organic_ir_dot_${tag}`;
      dotMesh.position.set(irX + dx, irY, halfD - 0.0001);
      group.add(dotMesh);
    }

    // =========================================================================
    // 5. SOFT FEATHERED WARM BACKLIT WALL-WASH HALO (Day + Night Shader)
    //    Mounted only in the main house scene (when registerNightShader is given)
    //    with userData.isLightBeam = true so physical bounding boxes stay exact.
    // =========================================================================
    if (registerNightShader) {
      const haloPad = 0.075; // 7.5 cm dreamy feathered warm wall-wash around the organic contour
      const planeW = width + 2 * haloPad;
      const planeH = height + 2 * haloPad;
      const sdfNormPts = sampleNormalizedOrganicContour(10); // 90 smooth segments for exact SDF
      const sdfContour = toMetricContour(sdfNormPts, width, height);
      const haloMap = getOrganicHaloTexture(sdfContour, width, height, haloPad);

      const haloGeo = new THREE.PlaneGeometry(planeW, planeH);
      const haloMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.NormalBlending,
        side: THREE.FrontSide,
        uniforms: {
          uHaloMap: { value: haloMap },
          uNightStrength: { value: 0.0 },
        },
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform sampler2D uHaloMap;
          uniform float uNightStrength;
          varying vec2 vUv;

          void main() {
            float halo = texture2D(uHaloMap, vUv).r;
            if (halo < 0.004) discard;

            // Warm 2800K-3000K cream-amber backlit wall wash: soft in Day, luminous cozy in Night
            vec3 dayCol = vec3(1.0, 0.90, 0.72);
            vec3 nightCol = vec3(1.0, 0.81, 0.50);
            vec3 col = mix(dayCol, nightCol, uNightStrength);
            float peakAlpha = 0.86 * uNightStrength;
            gl_FragColor = vec4(col, halo * peakAlpha);
          }
        `,
      });

      const haloMesh = new THREE.Mesh(haloGeo, haloMat);
      haloMesh.name = 'saniclass_organic_led_wall_halo';
      haloMesh.position.set(0, height / 2, -halfD + 0.002);
      haloMesh.renderOrder = 3;
      haloMesh.userData.isLightBeam = true;
      group.add(haloMesh);
      registerNightShader(haloMat);
    }

    return group;
  },
};
