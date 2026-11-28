import * as THREE from 'three';
import { AssetPrefabDefinition } from '../assetTypes';
import { cm } from '../../model/units';

/**
 * Generates a subtle procedural warm oiled-oak wood grain DataTexture
 * matching the project's soft matte architectural diorama aesthetic.
 */
function createWarmOakTexture(): THREE.DataTexture {
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const grain =
        Math.sin((y * 0.42 + Math.sin(x * 0.11) * 2.4)) * 0.5 +
        Math.sin(y * 1.15 + x * 0.05) * 0.25 +
        ((Math.imul(x * 374761393 + y * 668265263, 1274126177) >>> 24) / 255 - 0.5) * 0.25;
      const tone = 1.0 + grain * 0.065;
      const idx = (y * size + x) * 4;
      data[idx] = Math.min(255, Math.max(0, Math.round(186 * tone)));
      data[idx + 1] = Math.min(255, Math.max(0, Math.round(142 * tone)));
      data[idx + 2] = Math.min(255, Math.max(0, Math.round(97 * tone)));
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds a single quarter-circle shelf slab with its 90° corner at (-r/2, -r/2)
 * and its curved front arc facing (+X, +Z), spanning X in [-r/2, +r/2], Z in [-r/2, +r/2].
 */
function createQuarterCircleShelfGeo(radius: number, thickness: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  // In 2D XY: corner at (0, 0), straight along +X to (radius, 0), arc to (0, radius), back to (0, 0)
  shape.moveTo(0, 0);
  shape.lineTo(radius, 0);
  shape.absarc(0, 0, radius, 0, Math.PI / 2, false);
  shape.lineTo(0, 0);
  shape.closePath();

  const bevel = 0.002;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.004, thickness - 2 * bevel),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 28,
  });

  // Rotate +90° around X: shape +Y -> +Z, extrude +Z -> -Y
  geo.rotateX(Math.PI / 2);
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  // Align back-left corner to (-radius/2, 0, -radius/2)
  geo.translate(-radius / 2 - bb.min.x, -bb.min.y, -radius / 2 - bb.min.z);

  // Normalize scale to exact radius × thickness × radius
  geo.computeBoundingBox();
  const bb2 = geo.boundingBox!;
  const sx = radius / (bb2.max.x - bb2.min.x);
  const sy = thickness / (bb2.max.y - bb2.min.y);
  const sz = radius / (bb2.max.z - bb2.min.z);
  geo.translate(radius / 2, 0, radius / 2);
  geo.scale(sx, sy, sz);
  geo.translate(-radius / 2, 0, -radius / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a single softly rounded folded terry bath towel slab using ExtrudeGeometry
 * with generous rounded bevels so stacked towels look plush and tactile.
 */
function createFoldedTowelGeo(w: number, h: number, d: number): THREE.BufferGeometry {
  const r = Math.min(0.014, w * 0.12, d * 0.12);
  const hw = w / 2 - r;
  const hd = d / 2 - r;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hd - r);
  shape.lineTo(hw, -hd - r);
  shape.quadraticCurveTo(hw + r, -hd - r, hw + r, -hd);
  shape.lineTo(hw + r, hd);
  shape.quadraticCurveTo(hw + r, hd + r, hw, hd + r);
  shape.lineTo(-hw, hd + r);
  shape.quadraticCurveTo(-hw - r, hd + r, -hw - r, hd);
  shape.lineTo(-hw - r, -hd);
  shape.quadraticCurveTo(-hw - r, -hd - r, -hw, -hd - r);

  const bevel = Math.min(0.008, h * 0.34);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.004, h - 2 * bevel),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel * 0.85,
    bevelSegments: 3,
    curveSegments: 10,
  });

  geo.rotateX(Math.PI / 2);
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  geo.translate(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Wooden 4-Tier Quarter-Circle Bathroom Corner Shelf with Folded White Towels
 * (Houten Badkamer Hoekrek met 4 Planken & Opgevouwen Handdoeken)
 *
 * Local coordinate system (38 × 38 × 112 cm):
 * - 90° corner apex sits at (-width/2, -depth/2) so the two straight back edges align
 *   flush along the left (-X) and rear (-Z) tiled bathroom walls when rotationDeg = 0.
 * - Curved quarter-circle shelves & folded white towel stacks face diagonally (+X, +Z)
 *   into the bathroom.
 */
export const bathroomCornerShelfPrefab: AssetPrefabDefinition = {
  prefabId: 'bathroom_corner_shelf',
  defaultLabel: 'Houten Hoekrek Badkamer met Handdoeken (26 × 26 × 110 cm)',
  defaultDimensions: {
    width: cm(26, 'user_supplied', 'Slender 4-tier wooden quarter-circle corner shelf sized tightly to a folded Dutch bath towel (~23 × 22 cm)'),
    depth: cm(26, 'user_supplied', 'Slender 4-tier wooden quarter-circle corner shelf sized tightly to a folded Dutch bath towel (~23 × 22 cm)'),
    height: cm(110, 'user_supplied', 'User reference photo: 4-tier wooden corner towel shelf with top open frame rails (110 cm tall)'),
  },
  build3D: ({ width, depth, height }) => {
    const group = new THREE.Group();
    const r = Math.min(width, depth);
    const halfW = width / 2;
    const halfD = depth / 2;

    const oakTex = createWarmOakTexture();
    const woodMat = new THREE.MeshStandardMaterial({
      map: oakTex,
      roughness: 0.78,
      metalness: 0.0,
    });
    const towelLightMat = new THREE.MeshStandardMaterial({
      color: '#f4f3ef',
      roughness: 0.94,
      metalness: 0.0,
    });
    const towelSoftMat = new THREE.MeshStandardMaterial({
      color: '#ecebe6',
      roughness: 0.95,
      metalness: 0.0,
    });

    // =========================================================================
    // 1. WOODEN FRAME (2 rear-corner posts, 2 front outer legs, 2 top side rails)
    // =========================================================================
    const postSize = 0.016; // 1.6 × 1.6 cm slender square oak posts
    const halfP = postSize / 2;

    // Two adjacent vertical posts forming the 90° rear corner (as seen in reference photo)
    const rearPostGeo = new THREE.BoxGeometry(postSize, height, postSize);
    const rearPostA = new THREE.Mesh(rearPostGeo, woodMat);
    rearPostA.name = 'corner_shelf_post_rear_left';
    rearPostA.position.set(-halfW + halfP, height / 2, -halfD + halfP);
    group.add(rearPostA);

    // Front-left vertical leg along the left wall (X = -halfW, Z = +halfD - halfP)
    const legGeo = new THREE.BoxGeometry(postSize, height, postSize);
    const frontLeftLeg = new THREE.Mesh(legGeo, woodMat);
    frontLeftLeg.name = 'corner_shelf_leg_front_left';
    frontLeftLeg.position.set(-halfW + halfP, height / 2, halfD - halfP);
    group.add(frontLeftLeg);

    // Front-right vertical leg along the rear wall (X = +halfW - halfP, Z = -halfD)
    const frontRightLeg = new THREE.Mesh(legGeo, woodMat);
    frontRightLeg.name = 'corner_shelf_leg_front_right';
    frontRightLeg.position.set(halfW - halfP, height / 2, -halfD + halfP);
    group.add(frontRightLeg);

    // Two top horizontal frame rails forming the open upper handles above the 4th shelf
    const railH = postSize;
    const leftTopRail = new THREE.Mesh(
      new THREE.BoxGeometry(postSize, railH, depth - 2 * postSize),
      woodMat
    );
    leftTopRail.name = 'corner_shelf_top_rail_left';
    leftTopRail.position.set(-halfW + halfP, height - railH / 2, 0);
    group.add(leftTopRail);

    const rearTopRail = new THREE.Mesh(
      new THREE.BoxGeometry(width - 2 * postSize, railH, postSize),
      woodMat
    );
    rearTopRail.name = 'corner_shelf_top_rail_rear';
    rearTopRail.position.set(0, height - railH / 2, -halfD + halfP);
    group.add(rearTopRail);

    // Subtle secondary vertical inner corner stile matching the double-frame corner in photo
    const cornerInnerStile = new THREE.Mesh(
      new THREE.BoxGeometry(postSize * 0.72, height - railH, postSize * 0.72),
      woodMat
    );
    cornerInnerStile.name = 'corner_shelf_inner_corner_stile';
    cornerInnerStile.position.set(-halfW + postSize + postSize * 0.28, (height - railH) / 2, -halfD + postSize * 0.45);
    group.add(cornerInnerStile);

    // =========================================================================
    // 2. FOUR QUARTER-CIRCLE WOODEN SHELVES
    // =========================================================================
    const shelfThick = 0.014;
    const shelfRadius = r - 0.003;
    const shelfGeo = createQuarterCircleShelfGeo(shelfRadius, shelfThick);
    const shelfHeights = [0.080, 0.345, 0.610, 0.875]; // Top open handle rises 22.5 cm above 4th shelf

    for (let i = 0; i < shelfHeights.length; i++) {
      const shelf = new THREE.Mesh(shelfGeo, woodMat);
      shelf.name = `corner_shelf_tier_${i + 1}`;
      shelf.position.set(0, shelfHeights[i], 0);
      group.add(shelf);
    }

    // =========================================================================
    // 3. FOUR NEAT STACKS OF FOLDED WHITE BATH TOWELS (on all 4 tiers!)
    //    Sized to real folded Dutch bath towels (~23 × 22 cm, e.g. 70×140 folded
    //    in 3×6 or 50×100 folded in 2×4), filling the 26 × 26 cm shelves snugly.
    // =========================================================================
    const stackSpecs: Array<{ tierIdx: number; layers: number; yawJitterDeg: number }> = [
      { tierIdx: 0, layers: 4, yawJitterDeg: -1.0 },
      { tierIdx: 1, layers: 4, yawJitterDeg: 1.2 },
      { tierIdx: 2, layers: 4, yawJitterDeg: -0.7 },
      { tierIdx: 3, layers: 3, yawJitterDeg: 0.9 }, // Top shelf stack sits neatly inside the open top frame
    ];

    const towelW = r - postSize - 0.012; // ~23.2 cm along rear wall (snug fit inside 26 cm shelf)
    const towelD = r - postSize - 0.020; // ~22.4 cm along left wall
    const towelH = 0.036;                // ~3.6 cm plush folded layer
    const towelGeo = createFoldedTowelGeo(towelW, towelH, towelD);

    // Tucked snugly into the 90° corner right against the rear posts, filling the shelf width
    const stackCenterX = -halfW + postSize + 0.004 + towelW / 2;
    const stackCenterZ = -halfD + postSize + 0.004 + towelD / 2;

    for (const spec of stackSpecs) {
      const baseY = shelfHeights[spec.tierIdx] + shelfThick;
      const stackGroup = new THREE.Group();
      stackGroup.name = `corner_shelf_towel_stack_${spec.tierIdx + 1}`;
      stackGroup.position.set(stackCenterX, baseY, stackCenterZ);
      stackGroup.rotation.y = THREE.MathUtils.degToRad(spec.yawJitterDeg);

      for (let l = 0; l < spec.layers; l++) {
        const mat = l % 2 === 0 ? towelLightMat : towelSoftMat;
        const towel = new THREE.Mesh(towelGeo, mat);
        towel.name = `towel_${spec.tierIdx + 1}_${l + 1}`;
        // Slight organic horizontal shift & tiny yaw per folded towel so stack reads naturally
        const jitterX = ((spec.tierIdx * 7 + l * 13) % 5 - 2) * 0.0016;
        const jitterZ = ((spec.tierIdx * 11 + l * 5) % 5 - 2) * 0.0016;
        towel.position.set(jitterX, l * (towelH - 0.002), jitterZ);
        towel.rotation.y = THREE.MathUtils.degToRad(((l % 3) - 1) * 1.1);
        stackGroup.add(towel);
      }

      group.add(stackGroup);
    }

    return group;
  },
};
