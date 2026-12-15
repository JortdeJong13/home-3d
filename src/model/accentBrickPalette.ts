import * as THREE from 'three';

/**
 * Soft Multi-Tone Dutch "Brons" Accent Brick Palette & Muted Warm Mortar
 *
 * Calibrated to both `Woning.jpg` and the soft powdery matte diorama aesthetic
 * of `src/model/brickTexture.ts`:
 * - Gentle, natural terracotta-bronze brick variation centered around `#b26b52`
 *   (no harsh dark speckles or forced light/dark checkerboard stripes)
 * - Soft muted beige-taupe mortar (`#ac907c`) close in value to the bricks so
 *   joints read cleanly as masonry without high-contrast lines from afar.
 */

export const ACCENT_BRICK_MORTAR_HEX = '#ac907c';

interface AccentBrickTone {
  hex: string;
  weight: number;
}

/**
 * Weighted Dutch "Brons" brick tones mirroring `brickTexture.ts`'s gentle distribution:
 * - ~18% softly lighter warm dusty terracotta
 * - ~54% core warm terracotta-bronze
 * - ~20% gently deeper muted russet
 * -  ~8% subtle kiln-fired bronze accent
 */
const ACCENT_BRICK_TONES: readonly AccentBrickTone[] = [
  // Gently lighter warm dusty terracotta (~18%)
  { hex: '#c38067', weight: 8 },
  { hex: '#bd7960', weight: 10 },
  // Core warm terracotta-bronze (~54%)
  { hex: '#b77158', weight: 18 },
  { hex: '#b26b52', weight: 18 },
  { hex: '#ac654d', weight: 18 },
  // Gently deeper muted russet (~20%)
  { hex: '#a45e47', weight: 12 },
  { hex: '#9f5943', weight: 8 },
  // Subtle kiln-fired bronze accent (~8%)
  { hex: '#99543f', weight: 8 },
];

const TOTAL_TONE_WEIGHT = ACCENT_BRICK_TONES.reduce((sum, t) => sum + t.weight, 0);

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
 * Pick a soft, deterministic Dutch "Brons" brick color with gentle organic variation.
 * Avoids repeating the exact same palette slot back-to-back without forcing harsh jumps.
 */
export function pickAccentBrickColor(
  seed: number,
  brickIndex: number,
  prevSlot = -1
): { color: THREE.Color; tier: number } {
  let totalWeight = TOTAL_TONE_WEIGHT;
  if (prevSlot >= 0 && prevSlot < ACCENT_BRICK_TONES.length) {
    totalWeight -= ACCENT_BRICK_TONES[prevSlot].weight;
  }

  const rTone = hashInt(seed, brickIndex, 17) * totalWeight;
  let acc = 0;
  let chosenSlot = 0;
  for (let i = 0; i < ACCENT_BRICK_TONES.length; i++) {
    if (i === prevSlot) continue;
    acc += ACCENT_BRICK_TONES[i].weight;
    if (rTone <= acc) {
      chosenSlot = i;
      break;
    }
  }

  const color = new THREE.Color(ACCENT_BRICK_TONES[chosenSlot].hex);

  // Subtle organic per-brick tint (matching brickTexture.ts's 0.98..1.02 softness)
  const lumJitter = 0.97 + hashInt(seed, brickIndex, 97) * 0.06;
  const warmth = 0.99 + hashInt(seed, brickIndex, 131) * 0.02;
  color.r = Math.min(1, color.r * lumJitter * warmth);
  color.g = Math.min(1, color.g * lumJitter);
  color.b = Math.min(1, color.b * lumJitter * (2.0 - warmth));

  return { color, tier: chosenSlot };
}

/**
 * Bake linear-space vertex colors onto a brick or mortar BufferGeometry with very gentle
 * directional face shading so bricks keep the soft powdery matte diorama aesthetic.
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
    let shade = isMortar ? 0.90 : 1.0;
    if (normAttr) {
      const nx = normAttr.getX(i);
      const ny = normAttr.getY(i);
      const nz = normAttr.getZ(i);
      if (isMortar) {
        if (nz > 0.5) shade = 0.90;
        else if (ny > 0.5) shade = 0.92;
        else shade = 0.85;
      } else {
        if (ny > 0.5) shade = 1.02;
        else if (ny < -0.5) shade = 0.94;
        else if (Math.abs(nx) > 0.5) shade = 0.96;
        else if (nz < -0.5) shade = 0.94;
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
