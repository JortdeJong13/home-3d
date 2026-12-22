import * as THREE from 'three';

// Warm, matte Brons masonry (§25). Keep the low contrast of the reference render.
export const ACCENT_BRICK_MORTAR_HEX = '#b18170';

interface AccentBrickTone {
  hex: string;
  weight: number;
  isDarkAccent?: boolean;
}

const ACCENT_BRICK_TONES: readonly AccentBrickTone[] = [
  { hex: '#b97a63', weight: 25 },
  { hex: '#b77761', weight: 38 },
  { hex: '#b37461', weight: 22 },
  { hex: '#ae7362', weight: 10, isDarkAccent: true },
  { hex: '#aa7261', weight: 5, isDarkAccent: true },
];

/** Deterministic FNV-1a string hash for stable per-opening brick seeds. */
export function hashAccentBrickSeed(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Deterministic integer hash in [0, 1). */
function hashInt(a: number, b: number, salt: number): number {
  let n = Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(salt, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/**
 * Pick a deterministic bronze brick color: predominantly uniform warm bronze
 * with only the occasional subtly darker bronze brick (never two dark bricks adjacent).
 */
export function pickAccentBrickColor(
  seed: number,
  brickIndex: number,
  prevSlot = -1
): { color: THREE.Color; tier: number } {
  const prevWasDark =
    prevSlot >= 0 && prevSlot < ACCENT_BRICK_TONES.length && Boolean(ACCENT_BRICK_TONES[prevSlot].isDarkAccent);

  let totalWeight = 0;
  for (let i = 0; i < ACCENT_BRICK_TONES.length; i++) {
    if (prevWasDark && ACCENT_BRICK_TONES[i].isDarkAccent) continue;
    totalWeight += ACCENT_BRICK_TONES[i].weight;
  }

  const rTone = hashInt(seed, brickIndex, 17) * totalWeight;
  let acc = 0;
  let chosenSlot = 1; // default to core #b77761
  for (let i = 0; i < ACCENT_BRICK_TONES.length; i++) {
    if (prevWasDark && ACCENT_BRICK_TONES[i].isDarkAccent) continue;
    acc += ACCENT_BRICK_TONES[i].weight;
    if (rTone <= acc) {
      chosenSlot = i;
      break;
    }
  }

  const color = new THREE.Color(ACCENT_BRICK_TONES[chosenSlot].hex);

  // Whisper-soft per-brick organic nuance (±0.8%)
  const lumJitter = 0.992 + hashInt(seed, brickIndex, 97) * 0.016;
  color.r = Math.min(1, color.r * lumJitter);
  color.g = Math.min(1, color.g * lumJitter);
  color.b = Math.min(1, color.b * lumJitter);

  return { color, tier: chosenSlot };
}

/**
 * Bake linear-space vertex colors onto a brick or mortar BufferGeometry with ultra-soft
 * shading matching the powdery matte diorama aesthetic.
 */
export function applyAccentBrickVertexColors(
  geo: THREE.BufferGeometry,
  baseColor: THREE.Color,
  isMortar = false
): THREE.BufferGeometry {
  const posAttr = geo.getAttribute('position');
  const normAttr = geo.getAttribute('normal');
  const uv = geo.getAttribute('uv');
  const count = posAttr.count;
  const colors = new Float32Array(count * 3);

  for (let i = 0; i < count; i++) {
    let shade = isMortar ? 0.97 : 1.0;
    if (normAttr) {
      const nx = normAttr.getX(i);
      const ny = normAttr.getY(i);
      const nz = normAttr.getZ(i);
      // Project in opening-local metres after placing each brick. The
      // arch and soldier courses then share the same 40 cm texture scale.
      if (uv) {
        const u = Math.abs(nx) > Math.max(Math.abs(ny), Math.abs(nz)) ? posAttr.getZ(i) : posAttr.getX(i);
        const v = Math.abs(ny) >= Math.abs(nx) && Math.abs(ny) > Math.abs(nz) ? posAttr.getZ(i) : posAttr.getY(i);
        uv.setXY(i, u / 0.4, v / 0.4);
      }
      if (isMortar) {
        if (nz > 0.5) shade = 0.97;
        else if (ny > 0.5) shade = 0.98;
        else shade = 0.95;
      } else {
        if (ny > 0.5) shade = 1.005;
        else if (ny < -0.5) shade = 0.985;
        else if (Math.abs(nx) > 0.5) shade = 0.99;
        else if (nz < -0.5) shade = 0.985;
        else shade = 1.0;
      }
    }
    colors[i * 3] = Math.min(1, baseColor.r * shade);
    colors[i * 3 + 1] = Math.min(1, baseColor.g * shade);
    colors[i * 3 + 2] = Math.min(1, baseColor.b * shade);
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}
