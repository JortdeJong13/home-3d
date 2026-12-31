import * as THREE from 'three';
import { OPENING_PREFABS } from '../geometry/componentCatalog';
import type { Circuit } from '../model/lightingPlan';
import type { WallSpec } from '../model/houseData';
import { mobileRendering } from '../model/renderProfile';

export type Zone = 'ground' | 'first' | 'second' | 'garage' | 'outside';
export interface Emitter {
  circuit: Circuit;
  kelvin: number;
  zone: Zone;
  position: THREE.Vector3;
  axis: THREE.Vector3;
  /** Flux per sample, half-power cone angle and finite reach. */
  softRadius?: number;
  lumens: number;
  halfAngle: number;
  reach: number;
}

interface Region {
  zone: Zone;
  x0: number; x1: number;
  z0: number; z1: number;
  y0: number; y1: number;
  start: number;
  layers: number;
}

// Stack independent 3D grids in one texture. Clamping to texel centres keeps
// interpolation on the correct side of each slab, even on a ceiling underside.
const width = mobileRendering ? 44 : 60;
const depth = mobileRendering ? 90 : 128;
const stride = width * depth;
const regions: Region[] = [];
let height = 0;
function region(zone: Zone, x0: number, x1: number, z0: number, z1: number,
  y0: number, y1: number, n: number) {
  const layers = mobileRendering ? Math.ceil(n * .75) : n;
  regions.push({ zone, x0, x1, z0, z1, y0, y1, layers, start: height });
  height += layers;
}
region('ground', .35, 5.62, -12.51, -.35, 0, 2.60, 19);
region('first', .35, 5.62, -10.11, -.35, 2.85, 5.45, 19);
region('second', .35, 5.62, -10.11, -.35, 5.70, 10.25, 28);
region('garage', -3.21, .27, -13.66, -7.63, 0, 2.60, 13);
region('outside', -5, 5.85, -20.63, 5, -.15, 2.65, 16);

function texture() {
  const data = new Uint8Array(stride * height * 4);
  const map = new THREE.Data3DTexture(data, width, depth, height);
  map.minFilter = map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return { map, data };
}

type Block = { min: THREE.Vector3; max: THREE.Vector3; wall: boolean };
export type FixedBlock = { box: THREE.Box3; zone: Zone };

// Hard partitions separate circuits. Use closed-door visibility for the bake.
// Furniture blocks the direct path but leaves a soft indirect component.
function blockers(r: Region, walls: WallSpec[], fixed: FixedBlock[]): Block[] {
  const result: Block[] = [];
  for (const w of walls) {
    if (w.isNeighbour || w.floor !== (r.zone === 'garage' || r.zone === 'outside' ? 'ground' : r.zone)) continue;
    const [x, z] = w.start, [u, v] = w.end;
    const pad = w.thickness / 2;
    // Wall endpoints already contain the full span, including junctions.
    // Extending a free end creates a solid shadow beyond the visible cap.
    const padX = x === u ? pad : 0;
    const padZ = z === v ? pad : 0;
    result.push({
      min: new THREE.Vector3(Math.min(x, u) - padX, w.baseY, Math.min(z, v) - padZ),
      max: new THREE.Vector3(Math.max(x, u) + padX, w.baseY + w.height, Math.max(z, v) + padZ),
      wall: true,
    });
  }
  for (const { box, zone } of fixed) {
    if (zone === r.zone) result.push({ min: box.min, max: box.max, wall: false });
  }
  return result;
}

// RGBA8 square-root encoding with headroom for lit work surfaces (~2,275 lux).
const probeScale = 40;

export function beamExponent(halfAngle: number) {
  return halfAngle >= 180 ? 0 : -Math.LN2 / Math.log(Math.cos(halfAngle * Math.PI / 180));
}

// Integrate I(θ) = I₀ cosⁿ(θ) over the forward hemisphere. Bare bulbs
// radiate into 4π sr. 56 cd per scene unit preserves the JB-80-W reference.
export function peakCandela(lumens: number, halfAngle: number) {
  return halfAngle >= 180 ? lumens / (4 * Math.PI)
    : lumens * (beamExponent(halfAngle) + 1) / (2 * Math.PI);
}

type DirectionalSample = Omit<Emitter, 'circuit' | 'kelvin' | 'lumens'>;
type Sample = DirectionalSample & ({ lumens: number } | { power: number });

// Cache the horizontal part of the slab intersection once per vertical column.
function bakeEmitter(r: Region, source: Sample, blocks: Block[], field: Float32Array, diffuse?: Float32Array) {
  const { position: p, axis, reach, halfAngle } = source;
  const exponent = beamExponent(halfAngle);
  // Window samples retain their separate daylight scale. Electric light uses
  // one exposure for all fixtures. Diffuse fill follows flux, not peak candela.
  const electric = 'lumens' in source;
  const power = electric ? peakCandela(source.lumens, halfAngle) / 56 : source.power;
  const fill = electric ? source.lumens / 100 : power;
  // The opposing lenses of a sconce are closer than one vertical grid
  // interval. Resolve their near field as a soft source to avoid a band
  // where two nearly opposite directions would cancel between probes.
  // The Rodigo wall wash is resolved per fragment near the two openings.
  const wallWash = 'circuit' in source && (source.circuit === 'u' || source.circuit === 'o');
  const radiusSq = (source.softRadius ?? 0) ** 2;
  const vertical = new Float32Array(r.layers);
  const dy = (r.y1 - r.y0) / (r.layers - 1);
  for (let k = 0; k < depth; k++) {
    const z = r.z0 + k * (r.z1 - r.z0) / (depth - 1);
    const dz = z - p.z;
    if (Math.abs(dz) > reach) continue;
    for (let i = 0; i < width; i++) {
      const x = r.x0 + i * (r.x1 - r.x0) / (width - 1);
      const dx = x - p.x;
      const flat = dx * dx + dz * dz;
      if (flat >= reach * reach) continue;
      vertical.fill(1);
      const ix = 1 / (dx || 1e-8), iz = 1 / (dz || 1e-8);
      let hidden = false;
      for (const { min, max, wall } of blocks) {
        const a = (min.x - p.x) * ix, b = (max.x - p.x) * ix;
        const c = (min.z - p.z) * iz, d = (max.z - p.z) * iz;
        const enter = Math.max(.001, Math.min(a, b), Math.min(c, d));
        const exit = Math.min(1, Math.max(a, b), Math.max(c, d));
        if (enter >= exit) continue;
        // Project the block's y interval onto the receiver column.
        const low = p.y + (min.y - p.y) / (min.y < p.y ? enter : exit);
        const high = p.y + (max.y - p.y) / (max.y > p.y ? enter : exit);
        if (low <= r.y0 && high >= r.y1 && wall) { hidden = true; break; }
        for (let j = Math.max(0, Math.ceil((low - r.y0) / dy)); j < r.layers && r.y0 + j * dy <= high; j++) {
          vertical[j] = wall ? 0 : Math.min(.13, vertical[j]);
        }
      }
      if (hidden) continue;
      for (let j = 0; j < r.layers; j++) {
        const visibility = vertical[j];
        if (!visibility) continue;
        const y = r.y0 + j * dy;
        const ry = y - p.y;
        const d2 = flat + ry * ry;
        if (d2 >= reach * reach) continue;
        const inv = 1 / Math.sqrt(d2 + .003);
        const cosine = (dx * axis.x + ry * axis.y + dz * axis.z) * inv;
        const cone = exponent ? Math.pow(Math.max(0, cosine), exponent) : 1;
        // Keep inverse-square falloff across the useful beam. Taper only
        // near the finite sampling boundary, soften close to the lens.
        const fraction = d2 / (reach * reach);
        const fade = electric ? 1 - THREE.MathUtils.smoothstep(fraction, .49, 1)
          : (1 - fraction ** 2) ** 2;
        const near = radiusSq ? radiusSq / (radiusSq + d2) : 0;
        // Retain diffuse bounce throughout. Crossfade the direct beam back
        // into the probe field away from the mounting wall and the rims.
        const baked = wallWash ? THREE.MathUtils.smoothstep(d2 + 9 * dx * dx, .28, 1.15) : 1;
        const direct = baked * visibility * cone * power * fade / (electric ? Math.max(d2, .09) : d2 + .22) * (1 - near);
        const scatter = baked * near * visibility * power * fade * .42 / (1 + 15 * flat);
        // Residual diffuse light from surfaces outside the main beam.
        const bounce = r.zone === 'outside' ? 0 :
          .038 * fill * fade / (1 + flat * .48 + (y - r.y0) ** 2 * .23);
        const index = (i + k * width + j * stride) * 4;
        field[index] -= dx * inv * direct;
        field[index + 1] -= ry * inv * direct;
        field[index + 2] -= dz * inv * direct;
        field[index + 3] += direct + scatter;
        if (diffuse) diffuse[index / 4] += bounce;
        else field[index + 3] += bounce;
      }
    }
  }
}

// A partition clips direct rays sharply. Reflected fill should vary more
// slowly, even when only one of several lamps on a circuit is visible.
// Exchange energy only between already lit probes, never into dark rooms.
function softenFill(fill: Float32Array, field: Float32Array, scratch: Float32Array) {
  for (let base = 0; base < fill.length; base += stride) {
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 0; i < stride; i++) {
        const at = base + i;
        const v = fill[at];
        if (!v) {
          scratch[i] = 0;
          continue;
        }
        // At an opaque edge reflect the missing neighbour back to itself.
        const left = i % width ? fill[at - 1] : 0;
        const right = (i + 1) % width ? fill[at + 1] : 0;
        const back = i >= width ? fill[at - width] : 0;
        const front = i < stride - width ? fill[at + width] : 0;
        scratch[i] = .2 * (v + (left || v) + (right || v) + (back || v) + (front || v));
      }
      fill.set(scratch, base);
    }
  }
  for (let i = 0; i < fill.length; i++) field[i * 4 + 3] += fill[i];
}

// Feed reflected light into the first air layer above floors and furniture.
// Spread it sideways as it rises so a table cannot project its exact outline
// onto the ceiling. Only propagate within the emitter's visible region.
function bounceUp(r: Region, blocks: Block[], field: Float32Array) {
  if (r.zone === 'outside') return;
  const dy = (r.y1 - r.y0) / (r.layers - 1);
  const surface = new Uint8Array(stride).fill(1);
  for (const { min, max, wall } of blocks) {
    if (wall) continue;
    const sx = (width - 1) / (r.x1 - r.x0), sz = (depth - 1) / (r.z1 - r.z0);
    const x0 = Math.max(0, Math.ceil((min.x - r.x0) * sx));
    const x1 = Math.min(width - 1, Math.floor((max.x - r.x0) * sx));
    const z0 = Math.max(0, Math.ceil((min.z - r.z0) * sz));
    const z1 = Math.min(depth - 1, Math.floor((max.z - r.z0) * sz));
    const level = Math.floor((max.y - r.y0) / dy) + 1;
    for (let z = z0; z <= z1; z++) {
      for (let i = z * width + x0; i <= z * width + x1; i++) surface[i] = Math.max(surface[i], level);
    }
  }
  let prev = new Float32Array(stride), next = new Float32Array(stride);
  const attenuation = Math.exp(-.59 * dy);
  for (let j = 1; j < r.layers; j++) {
    for (let i = 0; i < stride; i++) {
      const at = (i + j * stride) * 4;
      if (j < surface[i] || !field[at + 3]) {
        next[i] = 0;
        continue;
      }
      // At the edge of a lit region a missing neighbour used to absorb
      // the entire lateral flux on every layer. Return part of it locally,
      // as diffuse reflection, without lighting any probe across the wall.
      const reflected = .8 * prev[i];
      const sides = ((i % width && prev[i - 1]) || reflected)
        + (((i + 1) % width && prev[i + 1]) || reflected)
        + ((i >= width && prev[i - width]) || reflected)
        + ((i < stride - width && prev[i + width]) || reflected);
      const energy = j === surface[i] ? Math.min(1.25, .31 * Math.max(0, field[at + 1]))
        : attenuation * (.4 * prev[i] + .15 * sides);
      next[i] = energy;
      field[at + 1] -= .38 * energy;
      field[at + 3] += energy;
    }
    const tmp = prev;
    prev = next;
    next = tmp;
  }
}

// The sun remains a live shadow caster. A separate low-frequency daylight
// term estimates diffuse sky exposure through actual glazed openings.
function bakeSky(r: Region, walls: WallSpec[], blocks: Block[], field: Float32Array,
  sky: Uint8Array, skylight: THREE.Vector3) {
  if (r.zone === 'outside' || r.zone === 'garage') return;
  for (const w of walls) {
    if (!w.isExterior || w.isNeighbour || w.floor !== r.zone) continue;
    const along = new THREE.Vector3(w.end[0] - w.start[0], 0, w.end[1] - w.start[1]).normalize();
    const axis = new THREE.Vector3(along.z, 0, -along.x);
    for (const opening of w.openings ?? []) {
      if (!opening.id.includes('_win_') && opening.id !== 'gf_door_rear_garden') continue;
      const spec = OPENING_PREFABS[opening.prefabId];
      const size = opening.widthOverride ?? spec.width;
      const h = opening.heightOverride ?? spec.height;
      const y = w.baseY + (opening.sillHeightOverride ?? spec.sillHeight) + h / 2;
      const samples = Math.ceil(size / .95);
      for (let i = 0; i < samples; i++) {
        const position = new THREE.Vector3(w.start[0], y, w.start[1])
          .addScaledVector(along, opening.offsetAlongWall + size * ((i + .5) / samples - .5))
          .addScaledVector(axis, w.thickness / 2 + .06);
        bakeEmitter(r, { zone: r.zone, position, power: size * h / samples, axis, reach: 6, halfAngle: 75 }, blocks, field);
      }
    }
  }
  if (r.zone === 'second') {
    bakeEmitter(r, {
      zone: r.zone, position: skylight, power: 1.75, axis: new THREE.Vector3(.84, -.54, 0),
      reach: 5, halfAngle: 72
    }, blocks, field);
  }
  for (let i = 0; i < field.length / 4; i++) {
    sky[4 * (r.start * stride + i) + 1] = Math.round(255 * (1 - Math.exp(-field[4 * i + 3])));
  }
}

function bakeContact(r: Region, blocks: Block[], ao: Uint8Array) {
  const sx = (r.x1 - r.x0) / (width - 1), sz = (r.z1 - r.z0) / (depth - 1), sy = (r.y1 - r.y0) / (r.layers - 1);
  for (const { min, max, wall } of blocks) {
    const radius = wall ? .32 : .26;
    for (let k = Math.max(0, Math.floor((min.z - radius - r.z0) / sz)); k < depth; k++) {
      const z = r.z0 + k * sz;
      if (z > max.z + radius) break;
      const dz = Math.max(0, min.z - z, z - max.z);
      for (let i = Math.max(0, Math.floor((min.x - radius - r.x0) / sx)); i < width; i++) {
        const x = r.x0 + i * sx;
        if (x > max.x + radius) break;
        const dx = Math.max(0, min.x - x, x - max.x);
        for (let j = 0; j < r.layers; j++) {
          const y = r.y0 + j * sy;
          const dy = Math.max(0, min.y - y, y - max.y);
          const f = 1 - Math.sqrt(dx * dx + dy * dy + dz * dz) / radius;
          if (f <= 0) continue;
          const idx = 4 * (i + k * width + (j + r.start) * stride);
          ao[idx] = Math.max(ao[idx], Math.round((wall ? 60 : 120) * f * f));
        }
      }
    }
  }
}

interface Contribution {
  circuit: Circuit;
  region: Region;
  tint: number;
  offsets: Uint32Array;
  probes: Float32Array;
}

// Sparse lists make switching independent of the number of scene meshes.
function compact(circuit: Circuit, r: Region, field: Float32Array, kelvin: number): Contribution {
  let n = 0;
  for (let i = 3; i < field.length; i += 4) if (field[i] > .002) n++;
  const offsets = new Uint32Array(n), probes = new Float32Array(n * 4);
  for (let i = 0, t = 0; i < field.length; i += 4) {
    if (field[i + 3] <= .002) continue;
    offsets[t] = i + 4 * r.start * stride;
    for (let c = 0; c < 4; c++) probes[t * 4 + c] = field[i + c];
    t++;
  }
  const tint = THREE.MathUtils.clamp((kelvin - 2000) / 2000, 0, 1);
  return { circuit, offsets, probes, region: r, tint };
}

export class LightVolume {
  readonly corners: string;
  // Upper rim in assembled coordinates and peak intensity for each Rodigo.
  readonly closetWash = new THREE.Vector4(0, 0, 0, 0);
  readonly landingWash = new THREE.Vector4(0, 0, 0, 0);
  readonly washSwitches = new THREE.Vector4(0, 0, 0, 0);
  readonly day = texture();
  readonly night = texture();
  // R contact, G diffuse daylight, B/A intensity-weighted day/night tint.
  readonly contact = texture();
  private fields: Contribution[] = [];
  private scratch = new Float32Array(stride * Math.max(...regions.map(r => r.layers)) * 5);

  constructor(walls: WallSpec[]) {
    this.corners = cornerShader(walls);
  }

  *bake(sources: Emitter[], walls: WallSpec[], fixed: FixedBlock[], skylight: THREE.Vector3) {
    for (const s of sources) {
      if ((s.circuit === 'u' || s.circuit === 'o') && s.axis.y > .99) {
        const rim = s.circuit === 'u' ? this.closetWash : this.landingWash;
        rim.set(s.position.x, s.position.y, s.position.z, peakCandela(s.lumens, s.halfAngle) / 56);
      }
    }
    for (const r of regions) {
      const blocks = blockers(r, walls, fixed);
      bakeContact(r, blocks, this.contact.data);
      yield;
      const local = sources.filter(s => s.zone === r.zone);
      const field = new Float32Array(stride * r.layers * 4);
      bakeSky(r, walls, blocks, field, this.contact.data, skylight);
      const batches = new Map<string, Emitter[]>();
      for (const source of local) {
        const key = source.circuit + source.kelvin;
        const batch = batches.get(key) ?? [];
        batch.push(source);
        batches.set(key, batch);
      }
      const fill = new Float32Array(stride * r.layers);
      const layer = new Float32Array(stride);
      for (const batch of batches.values()) {
        yield;
        field.fill(0);
        fill.fill(0);
        for (const s of batch) bakeEmitter(r, s, blocks, field, fill);
        if (r.zone !== 'outside') softenFill(fill, field, layer);
        bounceUp(r, blocks, field);
        const contribution = compact(batch[0].circuit, r, field, batch[0].kelvin);
        if (!contribution.offsets.length) throw new Error('Fully obstructed circuit ' + contribution.circuit);
        this.fields.push(contribution);
      }
    }
  }

  compose(night: boolean, enabled: ReadonlySet<Circuit>, changed?: Circuit) {
    const index = night ? 2 : 0;
    this.washSwitches.setComponent(index, Number(enabled.has('u')));
    this.washSwitches.setComponent(index + 1, Number(enabled.has('o')));
    const dest = night ? this.night : this.day;
    const sum = this.scratch;
    for (const r of regions) {
      if (changed && !this.fields.some(f => f.circuit === changed && f.region === r)) continue;
      const base = r.start * stride * 4;
      const count = r.layers * stride;
      sum.fill(0, 0, count * 5);
      for (const { circuit, offsets, probes, region, tint } of this.fields) {
        if (region !== r || !enabled.has(circuit)) continue;
        for (let i = 0; i < offsets.length; i++) {
          const at = (offsets[i] - base) / 4 * 5;
          for (let c = 0; c < 4; c++) sum[at + c] += probes[4 * i + c];
          sum[at + 4] += probes[4 * i + 3] * tint;
        }
      }
      // RGB stores the mean incoming direction (shorter for diffuse light).
      // Alpha stores square-root irradiance to retain dim tails in RGBA8.
      const pixels = dest.data;
      for (let j = 0; j < count; j++) {
        const i = j * 5, out = base + j * 4;
        const e = sum[i + 3];
        const scale = e > 0 ? 127 / e : 0;
        pixels[out] = Math.round(128 + scale * sum[i]);
        pixels[out + 1] = Math.round(128 + scale * sum[i + 1]);
        pixels[out + 2] = Math.round(128 + scale * sum[i + 2]);
        pixels[out + 3] = Math.min(255, Math.round(probeScale * Math.sqrt(e)));
        this.contact.data[out + (night ? 3 : 2)] = e ? Math.round(255 * sum[i + 4] / e) : 89;
      }
    }
    this.contact.map.needsUpdate = dest.map.needsUpdate = true;
  }

  // Out-of-bounds samples (e.g. beyond the front door) have no indoor light.
  private probe(zone: Zone, x: number, y: number, z: number) {
    const r = regions.find(r => r.zone === zone)!;
    if (x < r.x0 || x > r.x1 || z < r.z0 || z > r.z1 || y < r.y0 || y > r.y1) return -1;
    const i = Math.round((x - r.x0) * (width - 1) / (r.x1 - r.x0));
    const k = Math.round((z - r.z0) * (depth - 1) / (r.z1 - r.z0));
    const j = Math.round((y - r.y0) * (r.layers - 1) / (r.y1 - r.y0));
    return (i + k * width + (j + r.start) * stride) * 4;
  }

  energy(zone: Zone, x: number, y: number, z: number, night = true) {
    const at = this.probe(zone, x, y, z);
    return at < 0 ? 0 : ((night ? this.night : this.day).data[at + 3] / probeScale) ** 2;
  }

  skyExposure(zone: Zone, x: number, y: number, z: number) {
    const at = this.probe(zone, x, y, z);
    return at < 0 ? 0 : this.contact.data[at + 1] / 255;
  }
}

// Fixed surfaces carry assembled coordinates. Moving parts use their current
// position. Both paths sample the same calibrated irradiance and visibility.
const vector = (a: number, b: number, c: number) => `vec3(${a.toFixed(7)},${b.toFixed(7)},${c.toFixed(7)})`;
const transforms = regions.map(r => {
  const scale = vector((width - 1) / (r.x1 - r.x0), (depth - 1) / (r.z1 - r.z0), (r.layers - 1) / (r.y1 - r.y0));
  return `
vec3 uv_${r.zone}(vec3 p) {
  vec3 lo = ${vector(r.x0, r.z0, r.y0)};
  vec3 hi = ${vector(r.x1, r.z1, r.y1)};
  return ((clamp(p.xzy, lo, hi) - lo) * ${scale} + ${vector(.5, .5, r.start + .5)}) / ${vector(width, depth, height)};
}`;
}).join('\n');

// Trilinear filtering reaches one cell beyond the query. Move fixed
// receivers into air on both axes, including ceilings around wall ends.
function cornerShader(walls: WallSpec[]) {
  const floors = regions.slice(0, 3).map((r, level) => {
    const cellX = (r.x1 - r.x0) / (width - 1);
    const cellZ = (r.z1 - r.z0) / (depth - 1);
    const rules = blockers(r, walls.filter(w => !w.isExterior), [])
      .filter(({ min, max }) => min.x < 5.57 && max.x > .4 && min.z < -.4 && max.z > r.z0)
      .map(({ min, max }) => `contactEdge(point, outward, ${vector(min.x, min.y, min.z)}, ${vector(max.x, max.y, max.z)}, cell, shift);`);
    return `if (storey == ${level}.0) {
      vec2 cell = vec2(${cellX.toFixed(7)}, ${cellZ.toFixed(7)});
      ${rules.join('\n')}
    }`;
  });
  return `
void contactEdge(vec3 point, vec2 outward, vec3 lo, vec3 hi, vec2 cell, inout vec2 shift) {
  if (point.y < lo.y - .001 || point.y > hi.y + .001) return;
  vec2 gap = max(lo.xz - point.xz, point.xz - hi.xz) / cell;
  if (max(gap.x, gap.y) >= 2.) return;
  // Test lateral overlap one cell out along the receiving normal. Flush
  // wall ends (e.g. hall and kitchen niche) then give no sideways push.
  // A perpendicular wall still spans that point at an inside corner.
  vec2 overlapGap = max((lo.xz - point.xz) / cell - outward,
                        (point.xz - hi.xz) / cell + outward);
  // Fade each correction around the cap and into the wall core so the
  // sampling position stays continuous when passing the end of a wall.
  vec2 inset = cell * (1. - smoothstep(vec2(0.), vec2(2.), gap))
    * smoothstep(vec2(-.25), vec2(0.), gap)
    * (1. - smoothstep(vec2(0.), vec2(1.), overlapGap.yx));
  vec2 delta = sign(point.xz - .5 * (lo.xz + hi.xz)) * inset;
  shift = mix(shift, delta, greaterThan(inset, abs(shift)));
}
vec2 wallClearance(vec3 point, vec2 outward, float storey) {
  vec2 shift = vec2(0.);
  ${floors.join('\n')}
  return shift;
}
`;
}

const declarations = (corners: string) => `
uniform highp sampler3D uDayField;
uniform highp sampler3D uNightField;
uniform highp sampler3D uContactField;
uniform sampler2D uMovingLight;
uniform vec3 uLightMix;
uniform vec4 uClosetWash, uLandingWash, uWashSwitches;
uniform vec3 uLayerLift;
uniform vec3 uOpenSky;
#ifdef HOUSE_SURFACE
  varying vec4 vHouseSurface;
#endif
${transforms}
${corners}

// Decode BEFORE combining floors or switching presets. The two components
// are irradiance and irradiance times tint, so an unlit layer adds no colour.
float houseIrradiance(vec4 probe, vec3 n) {
  vec3 incoming = (probe.rgb * 255. - 128.) / 127.;
  float indirect = max(0., 1. - length(incoming));
  return pow2(probe.a * (255. / ${probeScale}.)) *
    (max(0., dot(n, incoming)) + indirect * .64 + .055);
}

// rg: lighting, b: unoccluded fraction, a: exposure to sky through openings.
vec4 sampleHouse(vec3 huv, vec3 n) {
  vec4 room = texture(uContactField, huv);
  float night = uLightMix.x;
  vec2 energy = vec2(0.);
  if (night < 1. && uLightMix.z > 0.) {
    energy += (1. - night) * houseIrradiance(texture(uDayField, huv), n) * vec2(1., room.b);
  }
  if (night > 0.) {
    energy += night * houseIrradiance(texture(uNightField, huv), n) * vec2(1., room.a);
  }
  return vec4(energy, 1. - room.r, room.g);
}

vec4 sampleStorey(vec3 p, vec3 query, vec3 n, float storey, bool reveal) {
  float rear = storey < .5 ? -12.46 : -10.06;
  // The down-beam starts just below the ceiling. Keep its underside
  // near the last probe layer, out of the spot's forward cone.
  float above = p.y - storey * 2.85;
  if (storey < 1.5 && n.y < 0.) query.y += .09 * -n.y * smoothstep(2.48, 2.60, above);
  #ifdef HOUSE_SURFACE
    if (vHouseSurface.w > .5 && vHouseSurface.w < 1.5) {
      // Measure from the actual surface. The face normal already moves a
      // vertical face into air, but does nothing for the top of a thin trim.
      // Use the larger clearance on each axis instead of adding both.
      vec2 shift = wallClearance(p, n.xz, storey);
      vec2 offset = query.xz - p.xz;
      // A partition end at a T junction must never reverse the receiving
      // face's normal and send its sample into the adjoining wall.
      vec2 extra = sign(shift) * max(vec2(0.), abs(shift) - abs(offset));
      query.xz += extra * smoothstep(vec2(-.02), vec2(0.), sign(shift) * offset);
    }
  #endif
  // Apply the envelope last, including on horizontal trim and ceilings
  // where there is no horizontal normal to protect the facade junction.
  query.xz = clamp(query.xz, vec2(.48, rear + .08), vec2(5.49, -.48));
  vec3 uv = storey < .5 ? uv_ground(query) : (storey < 1.5 ? uv_first(query) : uv_second(query));
  vec4 lit = sampleHouse(uv, n);
  // Both fittings face -X. Only the supporting face receives the near
  // beam, so the opaque shade and the adjoining room stay in shadow.
  if (storey > .5 && n.x < -.98) {
    vec4 rim = storey < 1.5 ? uClosetWash : uLandingWash;
    vec3 d = p - rim.xyz;
    if (abs(d.x - .042) < .006 && abs(d.z) < 1.1) {
      vec2 levels = mix(uWashSwitches.xy, uWashSwitches.zw, uLightMix.x);
      float level = storey < 1.5 ? levels.x : levels.y;
      // Mirror around the centre of the 20 cm shade. The opening
      // starts narrow and softens as the two beams fan out.
      float h = abs(d.y + .10) - .10;
      float spread = .064 + .86 * max(h, 0.);
      float profile = exp(-1.6 * pow2(d.z / spread)) * smoothstep(-.012, .055, h);
      float local = 1. - smoothstep(.28, 1.15, h*h + d.z*d.z + 10.*d.x*d.x);
      float wash = level * rim.w * local * profile / (.25 + 4. * h*h);
      lit.rg += wash * vec2(1., .35);
    }
  }
  float opening = storey < .5 ? uOpenSky.x : (storey < 1.5 ? uOpenSky.y : uOpenSky.z);
  lit.a = mix(lit.a, 1., opening);
  if (above < .65) {
    vec4 movingLight = texture2D(uMovingLight, vec2(p.x / 6., (storey - p.z / 13.) / 3.));
    float falloff = 1. - smoothstep(.02, .65, above);
    // Project the swinging leaf onto floors, rugs and thresholds only.
    // Keep the taller spill through open doors independent of this mask.
    float floorMask = smoothstep(.5, .9, n.y) * (1. - smoothstep(.03, .07, above));
    lit.b *= 1. - max(movingLight.r * falloff, movingLight.a * floorMask);
    lit.rg += vec2(1., .35) * mix(movingLight.g, movingLight.b, uLightMix.x) * falloff;
  }
  // Fade incident room light through the reveal towards the glass. The
  // reveal sees more sky than a wall at the same coordinate.
  if (reveal) {
    float depth = max(.4 - p.x, max(p.z + .4, rear - p.z));
    float glass = smoothstep(0., .25, depth);
    lit.a = mix(lit.a, 1., glass);
    lit.rg *= 1. - .55 * glass;
  }
  return lit;
}

// The building envelope, not the probe texture border, determines coverage.
// These weights reach zero on the exterior face, with zero derivatives at
// both ends. In a solid wall only the two end points are visible.
float coverage(vec3 p, float rear) {
  float side = min(smoothstep(0., .40, p.x), 1. - smoothstep(5.57, 5.87, p.x));
  return side * smoothstep(rear - .40, rear, p.z) * (1. - smoothstep(-.40, 0., p.z));
}

vec4 houseLight(vec3 p, vec3 n, bool reveal) {
  // Below the assembly, keep only the live sky, sun and moon lighting.
  if (p.y <= -.25) return vec4(0., 0., 1., 1.);
  vec3 query = p + n * vec3(.083, .115, .083);
  // Blend across the actual slab thickness, including the exposed stair edges.
  float upper = smoothstep(2.60, 2.85, p.y);
  float attic = smoothstep(5.45, 5.70, p.y);
  float low = p.y > 5.45 ? 1. : 0.;
  float ground = coverage(p, -12.46) * (1. - upper);
  float upstairs = coverage(p, -10.06) * upper;
  float shell = ground + upstairs;
  vec4 light = vec4(0., 0., 1., 1.);
  if (shell < 1. && p.y < 2.95) {
    float garden = (1. - smoothstep(2.45, 2.95, p.y)) * smoothstep(-.25, -.04, p.y);
    vec2 edge = min(p.xz - vec2(-5., -20.63), vec2(5.85, 5.) - p.xz);
    garden *= smoothstep(0., .20, min(edge.x, edge.y));
    if (garden > 0.) {
      vec4 outside = sampleHouse(uv_outside(query), n);
      outside.a = 1.;
      light = mix(light, outside, garden);
    }
    // The rear of the garage widens behind the extension.
    float right = .25 * (1. - smoothstep(-12.94, -12.86, p.z));
    float garage = smoothstep(-3.27, -3.19, p.x) * (1. - smoothstep(right, right + .08, p.x))
      * smoothstep(-13.72, -13.64, p.z) * (1. - smoothstep(-7.65, -7.45, p.z))
      * (1. - smoothstep(2.77, 2.85, p.y));
    if (garage > 0.) {
      vec3 g = query;
      g.xz = clamp(g.xz, vec2(-3.14, -13.58), vec2(right - .05, -7.71));
      vec4 shed = sampleHouse(uv_garage(g), n);
      shed.a = mix(shed.a, 1., uOpenSky.x);
      light = mix(light, shed, garage);
    }
  }
  if (shell > 0.) {
    // At the rear extension the upper floor has a different footprint.
    // Blend contributions, never UVs from two unrelated atlas regions.
    float t = low > .5 ? attic : upstairs / shell;
    vec4 room;
    if (t <= 0.) room = sampleStorey(p, query, n, low, reveal);
    else if (t >= 1.) room = sampleStorey(p, query, n, low + 1., reveal);
    else room = mix(sampleStorey(p, query, n, low, reveal),
                    sampleStorey(p, query, n, low + 1., reveal), t);
    light = mix(light, room, shell * smoothstep(-.23, -.025, p.y));
  }
  return light;
}
`;

const shading = `
  vec3 hp = cameraPosition - vViewPosition * mat3(viewMatrix);
  vec3 hn = normalize(normal * mat3(viewMatrix));
  float receiver = 0.;
  #ifdef HOUSE_SURFACE
    receiver = vHouseSurface.w;
  #endif
  if (receiver < -.5) {
    // An exposed wall section represents a drawing cut, never a horizontal
    // reflector for a nearby bulb. Soft sky illumination only, no shadow seams.
    vec3 sectionSky = ambientLightColor;
    #if NUM_HEMI_LIGHTS > 0
      sectionSky += hemisphereLights[0].skyColor;
    #endif
    reflectedLight.indirectDiffuse = RECIPROCAL_PI * .80 * sectionSky;
    reflectedLight.directDiffuse = vec3(0.);
    reflectedLight.directSpecular = vec3(0.);
    reflectedLight.indirectSpecular = vec3(0.);
  } else {
    #ifdef HOUSE_SURFACE
      if (receiver > .5) hp = vHouseSurface.xyz;
      else
    #endif
    {
      if (hp.y >= 5.63 + uLayerLift.z) hp.y -= uLayerLift.z;
      else if (hp.y >= 2.78 + uLayerLift.y) hp.y -= uLayerLift.y;
      // The ground, garage and garden fields travel with the ground floor.
      // Stationary terrain falls below them as the building lifts away.
      else hp.y -= uLayerLift.x;
    }
    vec4 light = houseLight(hp, hn, receiver > 1.5);
    // Sun and moon use real shadow visibility. Only diffuse sky depends on
    // windows and exposed ceilings. Keep shaded rooms legible in daylight.
    float contact = light.b;
    float sky = mix(mix(.68, .52, uLightMix.x), 1., light.a);
    reflectedLight.indirectDiffuse *= contact * sky;
    reflectedLight.directDiffuse *= mix(1., contact, .35);
    vec3 energy = vec3(1., .48, .19) * light.r + vec3(0., .42, .59) * light.g;
    reflectedLight.indirectDiffuse += material.diffuseColor * RECIPROCAL_PI
      * energy * uLightMix.y * mix(.35, 1., contact);
  }
`;

// Preserve existing season and asset hooks. Some prefab palettes are cached
// between scene builds, so never wrap a previous volume's shader twice.
const hooks = new WeakMap<THREE.Material, { compile: THREE.Material['onBeforeCompile']; key: string }>();
export function installLightField(root: THREE.Group, field: LightVolume, mix: THREE.Vector3, lift: THREE.Vector3, openSky: THREE.Vector3, moving: THREE.DataTexture) {
  const header = declarations(field.corners);
  const ordinaryHeader = declarations('');
  const uniforms = {
    uClosetWash: { value: field.closetWash }, uLandingWash: { value: field.landingWash },
    uWashSwitches: { value: field.washSwitches },
    uMovingLight: { value: moving },
    uDayField: { value: field.day.map }, uNightField: { value: field.night.map },
    uContactField: { value: field.contact.map }, uLightMix: { value: mix }, uLayerLift: { value: lift }, uOpenSky: { value: openSky },
  };
  const materials = new Set<THREE.MeshStandardMaterial>();
  root.traverse(obj => {
    if (!(obj instanceof THREE.Mesh)) return;
    for (const mat of Array.isArray(obj.material) ? obj.material : [obj.material]) {
      if (mat instanceof THREE.MeshStandardMaterial && !mat.defines.EXTERIOR_ROOF) materials.add(mat);
    }
  });
  for (const mat of materials) {
    const original = hooks.get(mat) ?? { compile: mat.onBeforeCompile, key: mat.customProgramCacheKey() };
    hooks.set(mat, original);
    mat.customProgramCacheKey = () => original.key + '-house-surfaces-v10';
    mat.onBeforeCompile = (shader, renderer) => {
      original.compile.call(mat, shader, renderer);
      Object.assign(shader.uniforms, uniforms);
      if (mat.defines.HOUSE_SURFACE) {
        shader.vertexShader = 'attribute vec4 houseSurface;\nvarying vec4 vHouseSurface;\n' +
          shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvHouseSurface = houseSurface;');
      }
      shader.fragmentShader = shader.fragmentShader
        .replace('void main() {', (mat.defines.HOUSE_SURFACE ? header : ordinaryHeader) + '\nvoid main() {')
        .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n' + shading);
    };
  }
}
