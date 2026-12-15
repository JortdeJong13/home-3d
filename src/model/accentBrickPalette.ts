import * as THREE from 'three';

/**
 * Multi-Tone Dutch "Brons" Accent Brick Palette & Warm Beige Mortar ("Beige 9101")
 *
 * Calibrated directly to `Woning.jpg` and `Technische omschrijving.pdf` §25:
 * - Kaderlijst, rollaag & voordeurnis: baksteen waalformaat, kleur Brons
 * - Voegwerk: plat, iets verdiept, gestreken — Beige 9101
 *
 * Baked as linear-space vertex colors onto the 3D brick & mortar meshes (with
 * `vertexColors: true` on `window_trim_terracotta`, `exterior_arch_brick`, and
 * `exterior_arch_brick_infill`, whose `colorDay` is neutral white so Day/Night
 * tinting dims every brick and mortar joint harmoniously).
 */

export const ACCENT_BRICK_MORTAR_HEX = '#cfc0aa';

/**
 * Four tonal tiers of kiln-fired Dutch "Brons" bricks matching `Woning.jpg`:
 * - Tier 0 (~18%): Light warm dusty terracotta-sand (catches sunlight, bridges toward yellow wall)
 * - Tier 1 (~34%): Core warm terracotta-bronze
 * - Tier 2 (~28%): Roasted russet / earthy bronze-brown
 * - Tier 3 (~20%): Deep kiln-smoked bronze / burnt umber-red
 */
const ACCENT_BRICK_TIERS: ReadonlyArray<{
  weight: number;
  hexes: readonly string[];
}> = [
  { weight: 18, hexes: ['#cc9374', '#c38768'] },
  { weight: 34, hexes: ['#b36e54', '#aa654c', '#b8765c'] },
  { weight: 28, hexes: ['#96543f', '#8b4b38', '#9d5c46'] },
  { weight: 20, hexes: ['#773f30', '#6d382a'] },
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
 * Pick a deterministic kiln-fired "Brons" brick color with anti-clumping so
 * adjacent bricks never collapse into a uniform flat red bar at isometric distance.
 */
export function pickAccentBrickColor(
  seed: number,
  brickIndex: number,
  prevTier = -1
): { color: THREE.Color; tier: number } {
  // Exclude previous brick's tonal tier so neighbors always show crisp brick-to-brick contrast
  let totalWeight = 0;
  for (let t = 0; t < ACCENT_BRICK_TIERS.length; t++) {
    if (t === prevTier) continue;
    totalWeight += ACCENT_BRICK_TIERS[t].weight;
  }

  const rTier = hashInt(seed, brickIndex, 17) * totalWeight;
  let acc = 0;
  let chosenTier = 0;
  for (let t = 0; t < ACCENT_BRICK_TIERS.length; t++) {
    if (t === prevTier) continue;
    acc += ACCENT_BRICK_TIERS[t].weight;
    if (rTier <= acc) {
      chosenTier = t;
      break;
    }
  }

  const hexes = ACCENT_BRICK_TIERS[chosenTier].hexes;
  const variantIdx = Math.min(
    hexes.length - 1,
    Math.floor(hashInt(seed, brickIndex, 53) * hexes.length)
  );
  const color = new THREE.Color(hexes[variantIdx]);

  // Subtle organic per-brick brightness & kiln warmth variation in linear space
  const lumJitter = 0.94 + hashInt(seed, brickIndex, 97) * 0.12;
  const redShift = 0.98 + hashInt(seed, brickIndex, 131) * 0.04;
  color.r = Math.min(1, color.r * lumJitter * redShift);
  color.g = Math.min(1, color.g * lumJitter);
  color.b = Math.min(1, color.b * lumJitter * (2.0 - redShift));

  return { color, tier: chosenTier };
}

/**
 * Bake linear-space vertex colors onto a brick or mortar BufferGeometry with subtle
 * directional face shading so individual 3D bricks read crisply at both close and far scales.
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
    let shade = isMortar ? 0.94 : 1.0;
    if (normAttr) {
      const nx = normAttr.getX(i);
      const ny = normAttr.getY(i);
      const nz = normAttr.getZ(i);
      if (isMortar) {
        if (nz > 0.5) shade = 0.95;
        else if (ny > 0.5) shade = 0.96;
        else shade = 0.86;
      } else {
        if (ny > 0.5) shade = 1.05;
        else if (ny < -0.5) shade = 0.84;
        else if (Math.abs(nx) > 0.5) shade = 0.89;
        else if (nz < -0.5) shade = 0.85;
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
