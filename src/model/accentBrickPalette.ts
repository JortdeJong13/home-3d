import * as THREE from 'three';

/**
 * Ultra-Subtle Terracotta-Red Accent Brick Palette & Whisper-Soft Mortar
 *
 * Keeps all window surrounds, top rollagen, and the front entrance brick arch
 * calm and predominantly warm terracotta red (`#b5654d`, ~85% of bricks within
 * ±3% linear luminance), with only the odd subtly darker red brick (~15%, max
 * ~16% linear dip) and whisper-soft close-value warm mortar so ACES Filmic tone
 * mapping never creates harsh contrast or stripy outlines.
 */

export const ACCENT_BRICK_MORTAR_HEX = '#b36851';

interface AccentBrickTone {
  hex: string;
  weight: number;
  isDarkAccent?: boolean;
}

/**
 * Predominantly core terracotta red (~85%), with occasional subtly darker red bricks (~15%):
 * - ~85% core terracotta red (`#b3634b`..`#b6674f`, within ±3% linear of `#b5654d`)
 * - ~10% subtly darker warm red (`#ae5e47`, ~0.89× linear)
 * -  ~5% occasional slightly deeper red (`#aa5b44`, ~0.84× linear)
 */
const ACCENT_BRICK_TONES: readonly AccentBrickTone[] = [
  { hex: '#b6674f', weight: 25 },
  { hex: '#b5654d', weight: 38 },
  { hex: '#b3634b', weight: 22 },
  { hex: '#ae5e47', weight: 10, isDarkAccent: true },
  { hex: '#aa5b44', weight: 5, isDarkAccent: true },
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
 * Pick a deterministic terracotta-red brick color: predominantly uniform warm red
 * with only the occasional subtly darker red brick (never two dark bricks adjacent).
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
  let chosenSlot = 1; // default to core #b5654d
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
  const count = posAttr.count;
  const colors = new Float32Array(count * 3);

  for (let i = 0; i < count; i++) {
    let shade = isMortar ? 0.97 : 1.0;
    if (normAttr) {
      const nx = normAttr.getX(i);
      const ny = normAttr.getY(i);
      const nz = normAttr.getZ(i);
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
