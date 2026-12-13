import * as THREE from 'three';

/**
 * Procedural 3D Dutch Ceramic Roof Tile Geometry (OVH — Opnieuw Verbeterde Holle pan)
 *
 * Matches the anthracite profiled ceramic tiles, stepped overlapping verge tiles (gevelpannen),
 * and stepped half-round ridge caps (nokvorsten) shown in `Woning.jpg` and specified in
 * `Technische omschrijving.pdf` ("Dakpan: Keramisch, geprofileerd, Antraciet").
 *
 * All geometry is emitted into merged BufferGeometries with smooth analytical ceramic normals
 * across each S-wave roll, crisp creased normals on course-overlap lips, and subtle per-tile
 * kiln-tone + crevice-AO vertex colors (using semantic material `roof_tile_ceramic`).
 *
 * All roof tiles belong directly to `roofGroup` (never `staggeredAssets`) so the entire pitched
 * roof drops cleanly as one unified layer during the 4 · Kap scroll assembly.
 */

export const ROOF_TILE_SPEC = {
  /** Structural roof underlayment top recessed 40 mm perpendicular below canonical h = 0 (getZolderRoofTopY) */
  underlayOffsetH: -0.040,
  /** Perpendicular base height of tile top head (v = 1) — sits 2 mm cleanly over underlayment */
  tileHeadBaseH: -0.038,
  /** Perpendicular base height of tile bottom nose (v = 0) — bold 22 mm 3D course overlap step */
  tileNoseBaseH: -0.016,
  /** Peak-to-trough height of the OVH ceramic S-wave roll (38 mm -> max crest = +0.022 m, clearing solar rails at +0.024 m) */
  waveCrestH: 0.038,
  /** Down-slope overlap length of upper course nose over lower course head */
  courseLapM: 0.022,
  /** Perpendicular clearance on each side of the diagonal Kielkeper valley centerline for the recessed Kilgoot */
  valleyClearancePerp: 0.036,
  /** Number of horizontal courses on the main Dwarskap slopes (matches 16 visible courses on Woning.jpg) */
  dwarskapCourses: 16,
  /** Number of tile columns along the 10.47 m Dwarskap roof length (~27.5 cm slightly stylized for crisp 3D legibility) */
  dwarskapColumns: 38,
  /** Number of horizontal courses on Bouwnummer 55's owned Langskap triangles (~36.0 cm course pitch) */
  langskapCourses: 19,
  /** Number of tile columns along Bouwnummer 55's 2.885 m Langskap span (~26.2 cm covering width) */
  langskapColumns: 11,
} as const;

export interface SlopeFrame {
  origin: THREE.Vector3;
  /** Horizontal unit vector along eaves */
  dirW: THREE.Vector3;
  /** Up-slope unit vector from eaves toward ridge (dirS.y > 0) */
  dirS: THREE.Vector3;
  /** Outward upward unit normal = dirW × dirS (normalH.y > 0) */
  normalH: THREE.Vector3;
}

/** 2D half-plane in slope (w, s) coordinates: a * w + b * s + c >= 0 is kept */
export interface ClipHalfPlane2D {
  a: number;
  b: number;
  c: number;
}

/** Axis-aligned cutout hole in slope (w, s) coordinates (e.g. Velux dakraam) */
export interface SlopeHole2D {
  wMin: number;
  wMax: number;
  sMin: number;
  sMax: number;
}

/**
 * Local wave-flattening zone in slope (w, s) coordinates so flat roof-penetration flashing collars
 * (Rioolontluchting, WTW combikap) seat seamlessly without tile crests poking through the collar.
 */
export interface SlopeFlattenZone2D {
  wMin: number;
  wMax: number;
  sMin: number;
  sMax: number;
  feather: number;
}

export interface TiledRoofSlopeOptions {
  frame: SlopeFrame;
  wMin: number;
  wMax: number;
  sMin: number;
  sMax: number;
  numCols: number;
  numRows: number;
  /** Optional linear boundary half-planes (e.g. diagonal Kielkeper valley cut) */
  clipHalfPlanes?: ClipHalfPlane2D[];
  /** Optional rectangular holes cut cleanly out of the tile field (e.g. Velux skylight) */
  holes?: SlopeHole2D[];
  /** Optional zones where wave crests flatten cleanly beneath pipe/vent flashing aprons */
  flattenZones?: SlopeFlattenZone2D[];
  /** Deterministic seed offset for per-tile kiln tone variation */
  seedOffset?: number;
}

interface Vec2WS {
  w: number;
  s: number;
}

interface ClippedVertex2D {
  w: number;
  s: number;
  /** True when the outgoing edge from this vertex to the next lies on a diagonal clip plane */
  edgeClipped: boolean;
}

interface GeometryAccumulator {
  positions: number[];
  normals: number[];
  colors: number[];
}

function createAccumulator(): GeometryAccumulator {
  return { positions: [], normals: [], colors: [] };
}

function buildBufferGeometry(acc: GeometryAccumulator): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(acc.positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(acc.normals, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(acc.colors, 3));
  return geo;
}

/** Deterministic integer hash in [0, 1) for subtle organic kiln-fired ceramic variation */
function hashTile(col: number, row: number, seed: number): number {
  let n = Math.imul(col, 374761393) + Math.imul(row, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Cross-sectional stations across one OVH ceramic tile width u ∈ [0, 1].
 * 7 segments give a deep, plump curved ceramic roll with crisp overhang relief.
 */
const WAVE_STATIONS_U = [0.0, 0.14, 0.30, 0.46, 0.62, 0.77, 0.90, 1.0];

/**
 * Longitudinal stations along one tile course v ∈ [0, 1]:
 * splitting at v = 0.78 isolates the tight under-lip contact shadow right beneath
 * the upper course's overhanging 22 mm nose instead of washing it across the whole tile.
 */
const COURSE_STATIONS_V = [0.0, 0.78, 1.0];

/**
 * Evaluate the C1-smooth Dutch OVH ceramic roof tile cross-section at normalized tile width u ∈ [0, 1]:
 * - u ∈ [0.00, 0.46]: deep concave water pan / trough (goot)
 * - u ∈ [0.46, 0.77]: sweeping steep S-inflection rising into the plump rounded roll crest (wel, +38 mm)
 * - u ∈ [0.77, 1.00]: full arched convex roll curving down to a crisp 15 mm interlocking side lip
 */
function evalOvhWave(uRaw: number): { h: number; dhdu: number; ao: number } {
  const u = clamp(uRaw, 0, 1);

  if (u <= 0.46) {
    const t = (u - 0.23) / 0.23; // [-1, 1]
    const h = 0.005 * t * t;
    const dhdu = (0.010 * t) / 0.23;
    // Tight crevice shadow on left edge deeply tucked beneath adjacent tile's 15 mm overhanging roll
    const ao = 0.60 + 0.34 * smoothstep(0.0, 0.26, u);
    return { h, dhdu, ao };
  }

  if (u <= 0.77) {
    const L = 0.31;
    const t = (u - 0.46) / L;
    const h0 = 0.005;
    const h1 = ROOF_TILE_SPEC.waveCrestH; // 0.038
    const m0 = (0.010 / 0.23) * L; // Exact C1 slope match
    const t2 = t * t;
    const t3 = t2 * t;
    const h = (2 * t3 - 3 * t2 + 1) * h0 + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * h1;
    const dhdu = ((6 * t2 - 6 * t) * h0 + (3 * t2 - 4 * t + 1) * m0 + (-6 * t2 + 6 * t) * h1) / L;
    const ao = 0.94 + 0.16 * t; // Crisp sunlit ceramic crown up to 1.10
    return { h, dhdu, ao };
  }

  const L = 0.23;
  const t = (u - 0.77) / L;
  const h = ROOF_TILE_SPEC.waveCrestH - 0.018 * t * t; // 0.038 down to 0.020 (15 mm overlap lip over 0.005)
  const dhdu = (-0.036 * t) / L;
  const ao = 1.10 - 0.28 * t * t;
  return { h, dhdu, ao };
}

/** Compute smooth flattening factor in [0, 1] for roof-penetration flashing collar zones */
function evalFlattenFactor(w: number, s: number, zones?: SlopeFlattenZone2D[]): number {
  if (!zones || zones.length === 0) return 0;
  let maxF = 0;
  for (const z of zones) {
    const fw =
      smoothstep(z.wMin - z.feather, z.wMin, w) * (1 - smoothstep(z.wMax, z.wMax + z.feather, w));
    if (fw <= 0) continue;
    const fs =
      smoothstep(z.sMin - z.feather, z.sMin, s) * (1 - smoothstep(z.sMax, z.sMax + z.feather, s));
    const f = fw * fs;
    if (f > maxF) maxF = f;
  }
  return maxF;
}

/** Subtract axis-aligned rectangular holes from an axis-aligned rectangle [w0, w1] × [s0, s1] */
function subtractHolesFromRect(
  w0: number,
  w1: number,
  s0: number,
  s1: number,
  holes?: SlopeHole2D[]
): Array<[number, number, number, number]> {
  let rects: Array<[number, number, number, number]> = [[w0, w1, s0, s1]];
  if (!holes || holes.length === 0) return rects;

  for (const h of holes) {
    const next: Array<[number, number, number, number]> = [];
    for (const [rw0, rw1, rs0, rs1] of rects) {
      if (rw1 <= h.wMin + 1e-6 || rw0 >= h.wMax - 1e-6 || rs1 <= h.sMin + 1e-6 || rs0 >= h.sMax - 1e-6) {
        next.push([rw0, rw1, rs0, rs1]);
        continue;
      }
      // Left strip
      if (rw0 < h.wMin - 1e-6) next.push([rw0, h.wMin, rs0, rs1]);
      // Right strip
      if (rw1 > h.wMax + 1e-6) next.push([h.wMax, rw1, rs0, rs1]);
      // Middle X overlap split below/above hole
      const mw0 = Math.max(rw0, h.wMin);
      const mw1 = Math.min(rw1, h.wMax);
      if (mw1 > mw0 + 1e-6) {
        if (rs0 < h.sMin - 1e-6) next.push([mw0, mw1, rs0, h.sMin]);
        if (rs1 > h.sMax + 1e-6) next.push([mw0, mw1, h.sMax, rs1]);
      }
    }
    rects = next;
    if (rects.length === 0) break;
  }
  return rects;
}

/** Sutherland-Hodgman 2D polygon clipping against a single half-plane a*w + b*s + c >= 0 */
function clipPolygonHalfPlane(poly: ClippedVertex2D[], hp: ClipHalfPlane2D): ClippedVertex2D[] {
  if (poly.length < 3) return [];
  const out: ClippedVertex2D[] = [];
  const EPS = 1e-6;

  const evalDist = (p: Vec2WS) => hp.a * p.w + hp.b * p.s + hp.c;

  for (let i = 0; i < poly.length; i++) {
    const curr = poly[i];
    const next = poly[(i + 1) % poly.length];
    const dCurr = evalDist(curr);
    const dNext = evalDist(next);
    const inCurr = dCurr >= -EPS;
    const inNext = dNext >= -EPS;

    if (inCurr && inNext) {
      out.push({ w: next.w, s: next.s, edgeClipped: next.edgeClipped });
    } else if (inCurr && !inNext) {
      const denom = dCurr - dNext;
      const t = Math.abs(denom) > 1e-9 ? clamp(dCurr / denom, 0, 1) : 0;
      const iw = curr.w + (next.w - curr.w) * t;
      const is = curr.s + (next.s - curr.s) * t;
      // Outgoing edge from this intersection vertex will run along the clip plane to the re-entry vertex
      out.push({ w: iw, s: is, edgeClipped: true });
    } else if (!inCurr && inNext) {
      const denom = dCurr - dNext;
      const t = Math.abs(denom) > 1e-9 ? clamp(dCurr / denom, 0, 1) : 0;
      const iw = curr.w + (next.w - curr.w) * t;
      const is = curr.s + (next.s - curr.s) * t;
      out.push({ w: iw, s: is, edgeClipped: curr.edgeClipped });
      out.push({ w: next.w, s: next.s, edgeClipped: next.edgeClipped });
    }
  }

  // Deduplicate tiny near-zero edges while preserving clipped flag
  const cleaned: ClippedVertex2D[] = [];
  for (let i = 0; i < out.length; i++) {
    const prev = out[(i - 1 + out.length) % out.length];
    const cur = out[i];
    if (Math.hypot(cur.w - prev.w, cur.s - prev.s) > 1e-5) {
      cleaned.push(cur);
    }
  }
  return cleaned.length >= 3 ? cleaned : [];
}

function pushVertex(
  acc: GeometryAccumulator,
  x: number,
  y: number,
  z: number,
  nx: number,
  ny: number,
  nz: number,
  r: number,
  g: number,
  b: number
) {
  acc.positions.push(x, y, z);
  acc.normals.push(nx, ny, nz);
  acc.colors.push(r, g, b);
}

/**
 * Push a flat-shaded outward quad (a, b, c, d) with automatic cross-product normal and uniform vertex color.
 */
function pushFlatQuad(
  acc: GeometryAccumulator,
  a: [number, number, number],
  b: [number, number, number],
  c: [number, number, number],
  d: [number, number, number],
  shade: number
) {
  const e1x = b[0] - a[0];
  const e1y = b[1] - a[1];
  const e1z = b[2] - a[2];
  const e2x = d[0] - a[0];
  const e2y = d[1] - a[1];
  const e2z = d[2] - a[2];
  let nx = e1y * e2z - e1z * e2y;
  let ny = e1z * e2x - e1x * e2z;
  let nz = e1x * e2y - e1y * e2x;
  const len = Math.hypot(nx, ny, nz);
  if (len < 1e-8) return;
  nx /= len;
  ny /= len;
  nz /= len;

  pushVertex(acc, a[0], a[1], a[2], nx, ny, nz, shade, shade, shade);
  pushVertex(acc, b[0], b[1], b[2], nx, ny, nz, shade, shade, shade);
  pushVertex(acc, c[0], c[1], c[2], nx, ny, nz, shade, shade, shade);

  pushVertex(acc, a[0], a[1], a[2], nx, ny, nz, shade, shade, shade);
  pushVertex(acc, c[0], c[1], c[2], nx, ny, nz, shade, shade, shade);
  pushVertex(acc, d[0], d[1], d[2], nx, ny, nz, shade, shade, shade);
}

/**
 * Build a merged 3D ceramic dakpannen BufferGeometry for a single pitched roof slope.
 * Handles exact 2D polygon clipping against diagonal Kielkeper valleys, clean rectangular cutouts
 * around Velux skylights, and smooth wave flattening underneath vent/pipe flashing collars.
 */
export function buildTiledRoofSlopeGeometry(opts: TiledRoofSlopeOptions): THREE.BufferGeometry {
  const {
    frame,
    wMin,
    wMax,
    sMin,
    sMax,
    numCols,
    numRows,
    clipHalfPlanes,
    holes,
    flattenZones,
    seedOffset = 0,
  } = opts;

  const acc = createAccumulator();
  const { origin, dirW, dirS, normalH } = frame;
  const ox = origin.x;
  const oy = origin.y;
  const oz = origin.z;

  const tileW = (wMax - wMin) / numCols;
  const coursePitch = (sMax - sMin) / numRows;

  const toWorld = (w: number, s: number, h: number): [number, number, number] => [
    ox + w * dirW.x + s * dirS.x + h * normalH.x,
    oy + w * dirW.y + s * dirS.y + h * normalH.y,
    oz + w * dirW.z + s * dirS.z + h * normalH.z,
  ];

  for (let row = 0; row < numRows; row++) {
    const sCourseTop = sMin + (row + 1) * coursePitch;
    // Row 0 starts cleanly at eaves drip line sMin; upper courses lap 18 mm down over lower tile head
    const sCourseBot = row === 0 ? sMin : sMin + row * coursePitch - ROOF_TILE_SPEC.courseLapM;
    const tileLen = sCourseTop - sCourseBot;
    const dhds = (ROOF_TILE_SPEC.tileHeadBaseH - ROOF_TILE_SPEC.tileNoseBaseH) / tileLen;

    for (let col = 0; col < numCols; col++) {
      const tileW0 = wMin + col * tileW;
      const tileW1 = tileW0 + tileW;

      // Subtle deterministic kiln-fired ceramic tone per tile (±5%)
      const kilnTone = 0.95 + hashTile(col, row, 41 + seedOffset) * 0.10;

      const evalTilePoint = (w: number, s: number) => {
        const u = clamp((w - tileW0) / tileW, 0, 1);
        const v = clamp((s - sCourseBot) / tileLen, 0, 1);
        const prof = evalOvhWave(u);
        const flatF = evalFlattenFactor(w, s, flattenZones);

        const baseH =
          ROOF_TILE_SPEC.tileNoseBaseH + (ROOF_TILE_SPEC.tileHeadBaseH - ROOF_TILE_SPEC.tileNoseBaseH) * v;
        const rawH = baseH + prof.h;
        const targetFlatH = -0.008;
        const h = rawH + (targetFlatH - rawH) * flatF;

        const dhdw = (prof.dhdu / tileW) * (1 - flatF);
        const effDhds = dhds * (1 - flatF);

        // Exact analytical ceramic surface normal: normalize(normalH - (dh/dw)*dirW - (dh/ds)*dirS)
        let nx = normalH.x - dhdw * dirW.x - effDhds * dirS.x;
        let ny = normalH.y - dhdw * dirW.y - effDhds * dirS.y;
        let nz = normalH.z - dhdw * dirW.z - effDhds * dirS.z;
        const nLen = Math.hypot(nx, ny, nz) || 1;
        nx /= nLen;
        ny /= nLen;
        nz /= nLen;

        // Crisp physical course-overlap ambient occlusion:
        // bright proud bottom nose (1.06 -> 0.97 across exposed 78%), then plunging into a tight
        // shadow band (0.97 -> 0.50) directly underneath the upper course's overhanging 22 mm lip!
        const courseAo =
          v <= 0.78
            ? 1.06 - (0.09 * v) / 0.78
            : 0.97 - (0.47 * (v - 0.78)) / 0.22;
        const waveAo = prof.ao + (0.92 - prof.ao) * flatF;
        const shade = clamp(kilnTone * courseAo * waveAo, 0.42, 1.14);

        return {
          pos: toWorld(w, s, h),
          norm: [nx, ny, nz] as [number, number, number],
          h,
          shade,
          flatF,
        };
      };

      // Emit each cross-section wave segment across u ∈ [0, 1] and course strip v ∈ [0, 0.78, 1.0]
      for (let vSeg = 0; vSeg < COURSE_STATIONS_V.length - 1; vSeg++) {
        const subS0 = sCourseBot + COURSE_STATIONS_V[vSeg] * tileLen;
        const subS1 = sCourseBot + COURSE_STATIONS_V[vSeg + 1] * tileLen;

        for (let seg = 0; seg < WAVE_STATIONS_U.length - 1; seg++) {
          const segW0 = tileW0 + WAVE_STATIONS_U[seg] * tileW;
          const segW1 = tileW0 + WAVE_STATIONS_U[seg + 1] * tileW;
          const isRightmostSeg = seg === WAVE_STATIONS_U.length - 2;

          // 1. Subtract rectangular holes (e.g. Velux skylight)
          const subRects = subtractHolesFromRect(segW0, segW1, subS0, subS1, holes);

          for (const [rw0, rw1, rs0, rs1] of subRects) {
            // Initial CCW quad in (w, s)
            let poly: ClippedVertex2D[] = [
              { w: rw0, s: rs0, edgeClipped: false },
              { w: rw1, s: rs0, edgeClipped: false },
              { w: rw1, s: rs1, edgeClipped: false },
              { w: rw0, s: rs1, edgeClipped: false },
            ];

            // 2. Clip against any diagonal Kielkeper valley half-planes
            if (clipHalfPlanes) {
              for (const hp of clipHalfPlanes) {
                poly = clipPolygonHalfPlane(poly, hp);
                if (poly.length < 3) break;
              }
            }
            if (poly.length < 3) continue;

            // Evaluate exact 3D position, smooth normal, and ceramic shade at each clipped vertex
            const evals = poly.map((pt) => evalTilePoint(pt.w, pt.s));

            // 3. Emit top smooth ceramic surface (convex fan triangulation)
            for (let i = 1; i < evals.length - 1; i++) {
              const v0 = evals[0];
              const v1 = evals[i];
              const v2 = evals[i + 1];
              pushVertex(acc, v0.pos[0], v0.pos[1], v0.pos[2], v0.norm[0], v0.norm[1], v0.norm[2], v0.shade, v0.shade, v0.shade);
              pushVertex(acc, v1.pos[0], v1.pos[1], v1.pos[2], v1.norm[0], v1.norm[1], v1.norm[2], v1.shade, v1.shade, v1.shade);
              pushVertex(acc, v2.pos[0], v2.pos[1], v2.pos[2], v2.norm[0], v2.norm[1], v2.norm[2], v2.shade, v2.shade, v2.shade);
            }

            // 4. Emit bold vertical 3D ceramic edges:
            //    - Exposed 22 mm bottom nose lip (on s == sCourseBot)
            //    - Right interlocking roll step (on w == tileW1, 15 mm drop onto next tile's left trough)
            //    - Diagonal Kielkeper cut edge skirt (solid ceramic closure down to Kilgoot)
            for (let i = 0; i < poly.length; i++) {
              const p0 = poly[i];
              const p1 = poly[(i + 1) % poly.length];
              const e0 = evals[i];
              const e1 = evals[(i + 1) % poly.length];

              const isNoseEdge =
                vSeg === 0 &&
                Math.abs(p0.s - sCourseBot) < 1e-4 &&
                Math.abs(p1.s - sCourseBot) < 1e-4 &&
                p1.w > p0.w + 1e-5;

              const isRightInterlockEdge =
                isRightmostSeg &&
                Math.abs(p0.w - tileW1) < 1e-4 &&
                Math.abs(p1.w - tileW1) < 1e-4 &&
                p1.s > p0.s + 1e-5;

              if (isNoseEdge) {
                // Bold 23 mm ceramic overlap lip (row 0 clamped cleanly above bakgoot at -0.034 m)
                const drop = 0.023;
                const minFloorH = row === 0 ? -0.034 : ROOF_TILE_SPEC.underlayOffsetH;
                const hBot0 = Math.max(minFloorH, e0.h - drop * (1 - e0.flatF * 0.75));
                const hBot1 = Math.max(minFloorH, e1.h - drop * (1 - e1.flatF * 0.75));
                if (e0.h - hBot0 > 1e-4 || e1.h - hBot1 > 1e-4) {
                  const b0 = toWorld(p0.w, p0.s, hBot0);
                  const b1 = toWorld(p1.w, p1.s, hBot1);
                  pushFlatQuad(acc, e0.pos, b0, b1, e1.pos, clamp(kilnTone * 0.45, 0.38, 0.56));
                }
              } else if (p0.edgeClipped) {
                // Diagonal Kielkeper cut edge: close solid ceramic thickness cleanly down to Kilgoot
                const b0 = toWorld(p0.w, p0.s, ROOF_TILE_SPEC.underlayOffsetH);
                const b1 = toWorld(p1.w, p1.s, ROOF_TILE_SPEC.underlayOffsetH);
                pushFlatQuad(acc, e0.pos, b0, b1, e1.pos, clamp(kilnTone * 0.52, 0.44, 0.62));
              } else if (isRightInterlockEdge) {
                // Crisp 15.5 mm ceramic interlock roll drop (h = 0.020 down to neighbor's u=0 at 0.005)
                const drop = 0.0155 * (1 - Math.max(e0.flatF, e1.flatF));
                if (drop > 1e-4) {
                  const b0 = toWorld(p0.w, p0.s, Math.max(ROOF_TILE_SPEC.underlayOffsetH, e0.h - drop));
                  const b1 = toWorld(p1.w, p1.s, Math.max(ROOF_TILE_SPEC.underlayOffsetH, e1.h - drop));
                  pushFlatQuad(acc, e0.pos, b0, b1, e1.pos, clamp(kilnTone * 0.48, 0.40, 0.58));
                }
              }
            }
          }
        }
      }
    }
  }

  return buildBufferGeometry(acc);
}

export interface SteppedGevelpannenOptions {
  leftTileEdgeX: number;
  yTileEdge: number;
  rightPartyX: number;
  yEavesTop: number;
  ridgeX: number;
  yRidge: number;
  gutterTopY: number;
  frontGableZ: number;
  rearGableZ: number;
  courses: number;
}

/**
 * Build stepped overlapping 3D ceramic verge tiles (Gevelpannen / Kantpannen) climbing all 4
 * gable edges (Front-Left, Front-Right, Rear-Left, Rear-Right) in exact lockstep with the 16
 * main Dwarskap tile courses, vertically mitered cleanly at X = ridgeX beneath the ridge end caps.
 */
export function buildSteppedGevelpannenGeometry(opts: SteppedGevelpannenOptions): THREE.BufferGeometry {
  const {
    leftTileEdgeX,
    yTileEdge,
    rightPartyX,
    yEavesTop,
    ridgeX,
    yRidge,
    gutterTopY,
    frontGableZ,
    rearGableZ,
    courses,
  } = opts;

  const acc = createAccumulator();
  const minSkirtY = gutterTopY + 0.006; // Strictly clears bakgoot top (6.120 m)

  interface VergeSide {
    eavesX: number;
    eavesY: number;
    zGable: number;
    zOutSign: 1 | -1;
    seed: number;
  }

  const sides: VergeSide[] = [
    { eavesX: leftTileEdgeX, eavesY: yTileEdge, zGable: frontGableZ, zOutSign: 1, seed: 101 },
    { eavesX: rightPartyX, eavesY: yEavesTop, zGable: frontGableZ, zOutSign: 1, seed: 202 },
    { eavesX: leftTileEdgeX, eavesY: yTileEdge, zGable: rearGableZ, zOutSign: -1, seed: 303 },
    { eavesX: rightPartyX, eavesY: yEavesTop, zGable: rearGableZ, zOutSign: -1, seed: 404 },
  ];

  // Closed 7-point ceramic L-profile wrapping smoothly over the gable brick corner and top field tiles:
  // (dzOut: metres outward from brick face, dh: metres perpendicular above canonical slope plane,
  //  skirtDropY: optional fixed vertical drop below canonical yTop for outer fascia skirt)
  interface VergeProfStation {
    dzOut: number;
    dh: number;
    useVertDrop?: boolean;
    vertDrop?: number;
    ao: number;
  }

  const PROFILE: VergeProfStation[] = [
    { dzOut: -0.100, dh: 0.016, ao: 0.84 }, // Inner edge overlapping cleanly onto field tile waves
    { dzOut: -0.042, dh: 0.034, ao: 1.08 }, // Raised rounded ceramic return crest
    { dzOut: 0.056, dh: 0.032, ao: 1.10 },  // Outer top corner before bevel
    { dzOut: 0.070, dh: 0.014, ao: 1.00 },  // Softly rounded ceramic shoulder
    { dzOut: 0.070, dh: 0.0, useVertDrop: true, vertDrop: 0.132, ao: 0.90 }, // Outer skirt lower face
    { dzOut: 0.005, dh: 0.0, useVertDrop: true, vertDrop: 0.132, ao: 0.62 }, // Skirt underside clear of brick
    { dzOut: 0.005, dh: 0.008, ao: 0.65 },  // Inner gable pocket above roof shell
  ];

  const N = PROFILE.length;

  for (const side of sides) {
    const dxTotal = ridgeX - side.eavesX;
    const dyTotal = yRidge - side.eavesY;
    const slopeLen = Math.hypot(dxTotal, dyTotal);
    const sx = dxTotal / slopeLen;
    const sy = dyTotal / slopeLen;
    // Outward upward slope normal in XY: perpendicular to (sx, sy) with ny > 0
    const nxSlope = side.eavesX < ridgeX ? -sy : sy;
    const nySlope = Math.abs(sx);

    const pitch = slopeLen / courses;
    const lap = 0.022;

    // Determine whether the extruded profile loop winds clockwise or CCW in world space
    // so all faces strictly point outward.
    const evalStationPoint = (
      s: number,
      st: VergeProfStation,
      stepH: number,
      stepZ: number,
      clampAtRidge: boolean
    ): [number, number, number] => {
      let bx = side.eavesX + sx * s;
      let by = side.eavesY + sy * s;
      const z = side.zGable + side.zOutSign * (st.dzOut + (st.dzOut > 0.01 ? stepZ : 0));

      let x: number;
      let y: number;
      if (st.useVertDrop) {
        x = bx;
        y = Math.max(minSkirtY, by - (st.vertDrop ?? 0.125));
      } else {
        const hEff = st.dh + stepH;
        x = bx + nxSlope * hEff;
        y = by + nySlope * hEff;
      }

      // Clean vertical miter at X = ridgeX so left & right verge halves meet cleanly beneath ridge cap,
      // and keep right eaves flush with rightPartyX (+5 mm) so gevelpan meets neighbour gutter cleanly.
      if (clampAtRidge) {
        if (side.eavesX < ridgeX && x > ridgeX) {
          x = ridgeX;
          y = st.useVertDrop ? yRidge - (st.vertDrop ?? 0.125) : yRidge + (st.dh + stepH) / nySlope;
        } else if (side.eavesX > ridgeX && x < ridgeX) {
          x = ridgeX;
          y = st.useVertDrop ? yRidge - (st.vertDrop ?? 0.125) : yRidge + (st.dh + stepH) / nySlope;
        }
      }
      if (side.eavesX > ridgeX && x > side.eavesX + 0.005) {
        x = side.eavesX + 0.005;
      }
      return [x, y, z];
    };

    for (let r = 0; r < courses; r++) {
      const sBot = r === 0 ? 0 : r * pitch - lap;
      const isTopCourse = r === courses - 1;
      // Extend top course slightly past slopeLen so every station crosses X = ridgeX and miters flush
      const sTop = isTopCourse ? slopeLen + 0.08 : (r + 1) * pitch;
      const kilnTone = 0.96 + hashTile(r, side.zOutSign > 0 ? 1 : 2, side.seed) * 0.08;

      // Bold stepped outward tilt at bottom nose so each gevelpan casts a crisp overlap shadow like Woning.jpg
      const botPts = PROFILE.map((st) => evalStationPoint(sBot, st, 0.018, 0.014, isTopCourse));
      const topPts = PROFILE.map((st) => evalStationPoint(sTop, st, 0.000, 0.000, isTopCourse));

      // Determine exact outward winding once from the convex top outer face (station 1 -> 2)
      const refE1x = botPts[2][0] - botPts[1][0];
      const refE1y = botPts[2][1] - botPts[1][1];
      const refE1z = botPts[2][2] - botPts[1][2];
      const refE2x = topPts[1][0] - botPts[1][0];
      const refE2y = topPts[1][1] - botPts[1][1];
      const refE2z = topPts[1][2] - botPts[1][2];
      const refNx = refE1y * refE2z - refE1z * refE2y;
      const refNy = refE1z * refE2x - refE1x * refE2z;
      const useForwardWinding = refNx * nxSlope + refNy * nySlope >= 0;

      for (let i = 0; i < N; i++) {
        const j = (i + 1) % N;
        const a = botPts[i];
        const b = botPts[j];
        const c = topPts[j];
        const d = topPts[i];

        const avgAo = (PROFILE[i].ao + PROFILE[j].ao) * 0.5;
        const shadeBot = clamp(kilnTone * avgAo * 1.05, 0.56, 1.14);
        const shadeTop = clamp(kilnTone * avgAo * (isTopCourse ? 0.94 : 0.64), 0.42, 1.04);

        const q0 = a;
        const q1 = useForwardWinding ? b : d;
        const q2 = c;
        const q3 = useForwardWinding ? d : b;
        const s0 = shadeBot;
        const s1 = useForwardWinding ? shadeBot : shadeTop;
        const s2 = shadeTop;
        const s3 = useForwardWinding ? shadeTop : shadeBot;

        const e1x = q1[0] - q0[0];
        const e1y = q1[1] - q0[1];
        const e1z = q1[2] - q0[2];
        const e2x = q3[0] - q0[0];
        const e2y = q3[1] - q0[1];
        const e2z = q3[2] - q0[2];
        let nx = e1y * e2z - e1z * e2y;
        let ny = e1z * e2x - e1x * e2z;
        let nz = e1x * e2y - e1y * e2x;
        const nLen = Math.hypot(nx, ny, nz);
        if (nLen < 1e-8) continue;
        nx /= nLen;
        ny /= nLen;
        nz /= nLen;

        pushVertex(acc, q0[0], q0[1], q0[2], nx, ny, nz, s0, s0, s0);
        pushVertex(acc, q1[0], q1[1], q1[2], nx, ny, nz, s1, s1, s1);
        pushVertex(acc, q2[0], q2[1], q2[2], nx, ny, nz, s2, s2, s2);
        pushVertex(acc, q0[0], q0[1], q0[2], nx, ny, nz, s0, s0, s0);
        pushVertex(acc, q2[0], q2[1], q2[2], nx, ny, nz, s2, s2, s2);
        pushVertex(acc, q3[0], q3[1], q3[2], nx, ny, nz, s3, s3, s3);
      }

      // Close bottom stepped nose cap cleanly by partitioning the L-profile into two convex polygons:
      // Piece A (top wing pentagon): [0, 1, 2, 3, 6], Piece B (vertical skirt quad): [3, 4, 5, 6]
      const noseShade = clamp(kilnTone * 0.45, 0.38, 0.54);
      const pushNoseTri = (p0: [number, number, number], p1: [number, number, number], p2: [number, number, number]) => {
        const e1x = p1[0] - p0[0];
        const e1y = p1[1] - p0[1];
        const e1z = p1[2] - p0[2];
        const e2x = p2[0] - p0[0];
        const e2y = p2[1] - p0[1];
        const e2z = p2[2] - p0[2];
        let nx = e1y * e2z - e1z * e2y;
        let ny = e1z * e2x - e1x * e2z;
        let nz = e1x * e2y - e1y * e2x;
        const nLen = Math.hypot(nx, ny, nz);
        if (nLen < 1e-8) return;
        nx /= nLen;
        ny /= nLen;
        nz /= nLen;
        if (nx * -sx + ny * -sy >= 0) {
          pushVertex(acc, p0[0], p0[1], p0[2], nx, ny, nz, noseShade, noseShade, noseShade);
          pushVertex(acc, p1[0], p1[1], p1[2], nx, ny, nz, noseShade, noseShade, noseShade);
          pushVertex(acc, p2[0], p2[1], p2[2], nx, ny, nz, noseShade, noseShade, noseShade);
        } else {
          pushVertex(acc, p0[0], p0[1], p0[2], -nx, -ny, -nz, noseShade, noseShade, noseShade);
          pushVertex(acc, p2[0], p2[1], p2[2], -nx, -ny, -nz, noseShade, noseShade, noseShade);
          pushVertex(acc, p1[0], p1[1], p1[2], -nx, -ny, -nz, noseShade, noseShade, noseShade);
        }
      };

      // Top wing convex pentagon [0, 1, 2, 3, 6]
      pushNoseTri(botPts[0], botPts[1], botPts[2]);
      pushNoseTri(botPts[0], botPts[2], botPts[3]);
      pushNoseTri(botPts[0], botPts[3], botPts[6]);
      // Vertical outer skirt convex quad [3, 4, 5, 6]
      pushNoseTri(botPts[3], botPts[4], botPts[5]);
      pushNoseTri(botPts[3], botPts[5], botPts[6]);
    }
  }

  return buildBufferGeometry(acc);
}

export interface SteppedNokvorstenRun {
  axis: 'x' | 'z';
  startCoord: number;
  endCoord: number;
  fixedCoord: number;
  yCenter: number;
  count: number;
  capStartDome?: boolean;
  capEndDome?: boolean;
  seedOffset?: number;
}

/**
 * Build stepped overlapping half-round ceramic ridge caps (Nokvorsten) with tapered overlapping
 * bell collars and smooth domed gable end-caps (Beginvorst / Eindvorst), matching Woning.jpg.
 */
export function buildSteppedNokvorstenGeometry(runs: SteppedNokvorstenRun[]): THREE.BufferGeometry {
  const acc = createAccumulator();
  const ARC_SEGS = 12;
  const ARC_HALF_ANGLE = (104 * Math.PI) / 180; // Extends 14° past horizontal to hug tile crests tightly
  const R_TAIL = 0.088;
  const R_BELL = 0.114;
  const R_INNER = 0.084;
  const LAP = 0.030;

  for (const run of runs) {
    const minC = Math.min(run.startCoord, run.endCoord);
    const maxC = Math.max(run.startCoord, run.endCoord);
    const totalLen = maxC - minC;
    const pitch = totalLen / run.count;
    const seed = run.seedOffset ?? 0;

    const toWorld = (along: number, side: number, up: number): [number, number, number] =>
      run.axis === 'z'
        ? [run.fixedCoord + side, run.yCenter + up, along]
        : [along, run.yCenter + up, run.fixedCoord + side];

    const toNorm = (along: number, side: number, up: number): [number, number, number] =>
      run.axis === 'z' ? [side, up, along] : [along, up, side];

    // Push a smooth curved barrel segment with outward-verified winding
    const pushOutwardSmoothQuad = (
      p00: [number, number, number],
      n00: [number, number, number],
      s00: number,
      p10: [number, number, number],
      n10: [number, number, number],
      s10: number,
      p11: [number, number, number],
      n11: [number, number, number],
      s11: number,
      p01: [number, number, number],
      n01: [number, number, number],
      s01: number
    ) => {
      const e1x = p10[0] - p00[0];
      const e1y = p10[1] - p00[1];
      const e1z = p10[2] - p00[2];
      const e2x = p01[0] - p00[0];
      const e2y = p01[1] - p00[1];
      const e2z = p01[2] - p00[2];
      const fnx = e1y * e2z - e1z * e2y;
      const fny = e1z * e2x - e1x * e2z;
      const fnz = e1x * e2y - e1y * e2x;
      const dot = fnx * n00[0] + fny * n00[1] + fnz * n00[2];

      if (dot >= 0) {
        pushVertex(acc, p00[0], p00[1], p00[2], n00[0], n00[1], n00[2], s00, s00, s00);
        pushVertex(acc, p10[0], p10[1], p10[2], n10[0], n10[1], n10[2], s10, s10, s10);
        pushVertex(acc, p11[0], p11[1], p11[2], n11[0], n11[1], n11[2], s11, s11, s11);

        pushVertex(acc, p00[0], p00[1], p00[2], n00[0], n00[1], n00[2], s00, s00, s00);
        pushVertex(acc, p11[0], p11[1], p11[2], n11[0], n11[1], n11[2], s11, s11, s11);
        pushVertex(acc, p01[0], p01[1], p01[2], n01[0], n01[1], n01[2], s01, s01, s01);
      } else {
        pushVertex(acc, p00[0], p00[1], p00[2], n00[0], n00[1], n00[2], s00, s00, s00);
        pushVertex(acc, p01[0], p01[1], p01[2], n01[0], n01[1], n01[2], s01, s01, s01);
        pushVertex(acc, p11[0], p11[1], p11[2], n11[0], n11[1], n11[2], s11, s11, s11);

        pushVertex(acc, p00[0], p00[1], p00[2], n00[0], n00[1], n00[2], s00, s00, s00);
        pushVertex(acc, p11[0], p11[1], p11[2], n11[0], n11[1], n11[2], s11, s11, s11);
        pushVertex(acc, p10[0], p10[1], p10[2], n10[0], n10[1], n10[2], s10, s10, s10);
      }
    };

    for (let i = 0; i < run.count; i++) {
      const cTail = minC + i * pitch;
      const cBell = i === run.count - 1 ? maxC : minC + (i + 1) * pitch + LAP;
      const len = cBell - cTail;
      const slopeTan = (R_BELL - R_TAIL) / len;
      const kilnTone = 0.96 + hashTile(i, run.axis === 'z' ? 1 : 2, 501 + seed) * 0.08;

      for (let a = 0; a < ARC_SEGS; a++) {
        const ang0 = -ARC_HALF_ANGLE + (a / ARC_SEGS) * (ARC_HALF_ANGLE * 2);
        const ang1 = -ARC_HALF_ANGLE + ((a + 1) / ARC_SEGS) * (ARC_HALF_ANGLE * 2);
        const s0 = Math.sin(ang0);
        const c0 = Math.cos(ang0);
        const s1 = Math.sin(ang1);
        const c1 = Math.cos(ang1);

        const pTail0 = toWorld(cTail, R_TAIL * s0, R_TAIL * c0);
        const pTail1 = toWorld(cTail, R_TAIL * s1, R_TAIL * c1);
        const pBell0 = toWorld(cBell, R_BELL * s0, R_BELL * c0);
        const pBell1 = toWorld(cBell, R_BELL * s1, R_BELL * c1);

        const nLen = Math.hypot(1, slopeTan);
        const n0 = toNorm(-slopeTan / nLen, s0 / nLen, c0 / nLen);
        const n1 = toNorm(-slopeTan / nLen, s1 / nLen, c1 / nLen);

        const crownAo0 = 0.74 + 0.34 * clamp(c0, 0, 1);
        const crownAo1 = 0.74 + 0.34 * clamp(c1, 0, 1);
        const shadeTail0 = clamp(kilnTone * crownAo0 * 0.68, 0.46, 1.06);
        const shadeTail1 = clamp(kilnTone * crownAo1 * 0.68, 0.46, 1.06);
        const shadeBell0 = clamp(kilnTone * crownAo0 * 1.04, 0.64, 1.12);
        const shadeBell1 = clamp(kilnTone * crownAo1 * 1.04, 0.64, 1.12);

        pushOutwardSmoothQuad(
          pTail0, n0, shadeTail0,
          pTail1, n1, shadeTail1,
          pBell1, n1, shadeBell1,
          pBell0, n0, shadeBell0
        );

        // Stepped bell collar ring at cBell facing +along (skip on domed end cap)
        if (!(i === run.count - 1 && run.capEndDome)) {
          const pIn0 = toWorld(cBell, R_INNER * s0, R_INNER * c0);
          const pIn1 = toWorld(cBell, R_INNER * s1, R_INNER * c1);
          const collarNorm = toNorm(1, 0, 0);
          const collarShade = clamp(kilnTone * 0.46, 0.38, 0.56);
          pushOutwardSmoothQuad(
            pBell0, collarNorm, collarShade,
            pBell1, collarNorm, collarShade,
            pIn1, collarNorm, collarShade,
            pIn0, collarNorm, collarShade
          );
        }
      }
    }

    // Smooth domed Beginvorst / Eindvorst caps at exposed gable ends
    const addEndDome = (cEnd: number, dirSign: 1 | -1, radius: number) => {
      const LAT_SEGS = 4;
      const domeDepth = 0.020;
      const capTone = 0.98;
      const tipPos = toWorld(cEnd + dirSign * domeDepth, 0, 0);
      const tipNorm = toNorm(dirSign, 0, 0);

      for (let lat = 0; lat < LAT_SEGS; lat++) {
        const t0 = lat / LAT_SEGS;
        const t1 = (lat + 1) / LAT_SEGS;
        const r0 = radius * Math.cos(t0 * (Math.PI / 2));
        const r1 = radius * Math.cos(t1 * (Math.PI / 2));
        const d0 = dirSign * domeDepth * Math.sin(t0 * (Math.PI / 2));
        const d1 = dirSign * domeDepth * Math.sin(t1 * (Math.PI / 2));

        const nA0 = Math.sin(t0 * (Math.PI / 2)) * dirSign;
        const nR0 = Math.cos(t0 * (Math.PI / 2));
        const nA1 = Math.sin(t1 * (Math.PI / 2)) * dirSign;
        const nR1 = Math.cos(t1 * (Math.PI / 2));

        for (let a = 0; a < ARC_SEGS; a++) {
          const ang0 = -ARC_HALF_ANGLE + (a / ARC_SEGS) * (ARC_HALF_ANGLE * 2);
          const ang1 = -ARC_HALF_ANGLE + ((a + 1) / ARC_SEGS) * (ARC_HALF_ANGLE * 2);
          const s0 = Math.sin(ang0);
          const c0 = Math.cos(ang0);
          const s1 = Math.sin(ang1);
          const c1 = Math.cos(ang1);

          const p00 = toWorld(cEnd + d0, r0 * s0, r0 * c0);
          const p10 = toWorld(cEnd + d0, r0 * s1, r0 * c1);
          const n00 = toNorm(nA0, nR0 * s0, nR0 * c0);
          const n10 = toNorm(nA0, nR0 * s1, nR0 * c1);

          if (lat === LAT_SEGS - 1) {
            // Single clean non-degenerate cap triangle at dome apex
            const e1x = p10[0] - p00[0];
            const e1y = p10[1] - p00[1];
            const e1z = p10[2] - p00[2];
            const e2x = tipPos[0] - p00[0];
            const e2y = tipPos[1] - p00[1];
            const e2z = tipPos[2] - p00[2];
            const fnx = e1y * e2z - e1z * e2y;
            const fny = e1z * e2x - e1x * e2z;
            const fnz = e1x * e2y - e1y * e2x;
            const dot = fnx * tipNorm[0] + fny * tipNorm[1] + fnz * tipNorm[2];
            if (dot >= 0) {
              pushVertex(acc, p00[0], p00[1], p00[2], n00[0], n00[1], n00[2], capTone, capTone, capTone);
              pushVertex(acc, p10[0], p10[1], p10[2], n10[0], n10[1], n10[2], capTone, capTone, capTone);
              pushVertex(acc, tipPos[0], tipPos[1], tipPos[2], tipNorm[0], tipNorm[1], tipNorm[2], capTone, capTone, capTone);
            } else {
              pushVertex(acc, p00[0], p00[1], p00[2], n00[0], n00[1], n00[2], capTone, capTone, capTone);
              pushVertex(acc, tipPos[0], tipPos[1], tipPos[2], tipNorm[0], tipNorm[1], tipNorm[2], capTone, capTone, capTone);
              pushVertex(acc, p10[0], p10[1], p10[2], n10[0], n10[1], n10[2], capTone, capTone, capTone);
            }
          } else {
            const p11 = toWorld(cEnd + d1, r1 * s1, r1 * c1);
            const p01 = toWorld(cEnd + d1, r1 * s0, r1 * c0);
            const n11 = toNorm(nA1, nR1 * s1, nR1 * c1);
            const n01 = toNorm(nA1, nR1 * s0, nR1 * c0);

            pushOutwardSmoothQuad(
              p00, n00, capTone,
              p10, n10, capTone,
              p11, n11, capTone,
              p01, n01, capTone
            );
          }
        }
      }
    };

    if (run.capStartDome) addEndDome(minC, -1, R_TAIL);
    if (run.capEndDome) addEndDome(maxC, 1, R_BELL);
  }

  return buildBufferGeometry(acc);
}

/**
 * Build a crisp folded V-profile Kilgoot (valley flashing) seated cleanly in the concave crease
 * between Bouwnummer 55's Right Dwarskap wings and Langskap triangles along both Kielkepers.
 */
export function buildKilgootValleyGeometry(
  topPt: [number, number, number],
  botPt: [number, number, number],
  dwarsNormal: THREE.Vector3,
  langsNormal: THREE.Vector3
): THREE.BufferGeometry {
  const topV = new THREE.Vector3(...topPt);
  const botV = new THREE.Vector3(...botPt);
  const valleyDir = new THREE.Vector3().subVectors(topV, botV).normalize();

  // Wing outward directions along each roof plane away from the valley centerline
  const dwarsWingDir = new THREE.Vector3().crossVectors(dwarsNormal, valleyDir).normalize();
  // Ensure dwarsWingDir points away from Langskap (opposite langsNormal projection)
  if (dwarsWingDir.dot(langsNormal) < 0) dwarsWingDir.negate();

  const langsWingDir = new THREE.Vector3().crossVectors(langsNormal, valleyDir).normalize();
  if (langsWingDir.dot(dwarsNormal) < 0) langsWingDir.negate();

  const wingWidth = 0.115; // Tucks ~8 cm cleanly underneath the diagonally clipped tile edges
  const hLift = ROOF_TILE_SPEC.underlayOffsetH + 0.004; // -0.016 m: sits 4 mm above underlayment
  // Exact offset along (dwarsNormal + langsNormal) so perpendicular distance to BOTH slopes equals hLift
  const creaseCoeff = hLift / (1 + dwarsNormal.dot(langsNormal));

  const seamTop = topV
    .clone()
    .addScaledVector(dwarsNormal, creaseCoeff)
    .addScaledVector(langsNormal, creaseCoeff);
  const seamBot = botV
    .clone()
    .addScaledVector(dwarsNormal, creaseCoeff)
    .addScaledVector(langsNormal, creaseCoeff);

  const dTopOuter = seamTop.clone().addScaledVector(dwarsWingDir, wingWidth);
  const dBotOuter = seamBot.clone().addScaledVector(dwarsWingDir, wingWidth);
  const lTopOuter = seamTop.clone().addScaledVector(langsWingDir, wingWidth);
  const lBotOuter = seamBot.clone().addScaledVector(langsWingDir, wingWidth);

  const positions: number[] = [];
  const pushOrientedQuad = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, refN: THREE.Vector3) => {
    const e1 = new THREE.Vector3().subVectors(b, a);
    const e2 = new THREE.Vector3().subVectors(d, a);
    const n = new THREE.Vector3().crossVectors(e1, e2);
    if (n.dot(refN) >= 0) {
      positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, a.x, a.y, a.z, c.x, c.y, c.z, d.x, d.y, d.z);
    } else {
      positions.push(a.x, a.y, a.z, d.x, d.y, d.z, c.x, c.y, c.z, a.x, a.y, a.z, c.x, c.y, c.z, b.x, b.y, b.z);
    }
  };

  pushOrientedQuad(seamBot, dBotOuter, dTopOuter, seamTop, dwarsNormal);
  pushOrientedQuad(seamBot, lBotOuter, lTopOuter, seamTop, langsNormal);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}
