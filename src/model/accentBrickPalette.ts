import * as THREE from 'three';

/**
 * Subtle Terracotta-Red Accent Brick Palette & Low-Contrast Mortar
 *
 * Keeps the window surrounds, top rollagen, and front entrance arch predominantly
 * warm terracotta red (`#b5654d`), with only the occasional slightly darker red-brown
 * brick (~18%) and a soft, close-value warm mortar (`#b4725e` shaded to `#ad6e5a`,
 * ~1.06× core brick luminance — matching `brickTexture.ts`'s gentle 1.07× mortar ratio).
 */

export const ACCENT_BRICK_MORTAR_HEX = '#b4725e';

interface AccentBrickTone {
  hex: string;
  weight: number;
  isDarkAccent?: boolean;
}

/**
 * Predominantly warm terracotta red (~82%), with occasional subtly darker red bricks (~18%):
 * - ~82% core terracotta red clustered tightly around `#b5654d` (`#b1624a`..`#b76850`)
 * - ~12% gently darker red-brown (`#a55741`)
 * -  ~6% occasional deeper red-brown accent (`#9d513c`)
 */
const ACCENT_BRICK_TONES: readonly AccentBrickTone[] = [
  { hex: '#b76850', weight: 26 },
  { hex: '#b5654d', weight: 32 },
  { hex: '#b1624a', weight: 24 },
  { hex: '#a55741', weight: 12, isDarkAccent: true },
  { hex: '#9d513c', weight: 6, isDarkAccent: true },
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
 * Pick a deterministic terracotta-red brick color: mostly warm red, with occasional
 * single darker red-brown bricks (never two dark accent bricks side-by-side).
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

  // Barely-there organic variation (±1.5%) so adjacent core red bricks stay calm and cohesive
  const lumJitter = 0.985 + hashInt(seed, brickIndex, 97) * 0.03;
  color.r = Math.min(1, color.r * lumJitter);
  color.g = Math.min(1, color.g * lumJitter);
  color.b = Math.min(1, color.b * lumJitter);

  return { color, tier: chosenSlot };
}

/**
 * Bake linear-space vertex colors onto a brick or mortar BufferGeometry with minimal,
 * soft powdery shading matching the diorama matte aesthetic.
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
    let shade = isMortar ? 0.92 : 1.0;
    if (normAttr) {
      const nx = normAttr.getX(i);
      const ny = normAttr.getY(i);
      const nz = normAttr.getZ(i);
      if (isMortar) {
        if (nz > 0.5) shade = 0.92;
        else if (ny > 0.5) shade = 0.94;
        else shade = 0.89;
      } else {
        if (ny > 0.5) shade = 1.01;
        else if (ny < -0.5) shade = 0.97;
        else if (Math.abs(nx) > 0.5) shade = 0.98;
        else if (nz < -0.5) shade = 0.97;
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
