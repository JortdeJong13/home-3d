import * as THREE from 'three';
import { AssetPrefabDefinition } from '../assetTypes';
import { cm } from '../../model/units';
import { createBrushedCopperMaterials } from './brushedCopperMaterial';

/**
 * Saqu Modulo Inloopdouche 120 × 210 cm — Geborsteld Koper (`MDW120HGBK`)
 *
 * Dimensionally & visually matched to the Saniweb product photo (`saqu_modulo_glass_1.jpg`)
 * and official installation manual (`serie_Installation1.pdf`):
 * - Glass panel (`01 MDW`): 8 mm clear tempered safety glass, 210.0 cm tall, nominal 120.0 cm depth
 *   (profileless bottom per Saqu Modulo "profielarm design" — rests cleanly on floor with clear seal)
 * - Vertical wall U-profile (`04 Aluminium wand profiel` + `03 Boven deksel`): slim 20 × 28 mm
 *   PVD brushed copper U-channel (210.0 cm tall) with flush top cap and clear sealing strip (`11`)
 * - Overhead horizontal stabilizer bar (`10 Steunbalk`, 10 × 25 mm rectangular profile): cut to 90 cm
 *   (scales cleanly to `width` so clear tiled shower width 0.892 m meets the left wall with 0 mm gap)
 * - Glass clamp (`02 Glas klem`): sleek 20 × 32 × 36 mm brushed copper saddle clamp with interior
 *   clamping screws straddling the top edge near the free outer corner of the glass
 * - Wall mounting flange (`09 Steunbalk` wall block): compact 22 × 20 × 34 mm brushed copper wall
 *   bracket mounting flush against the opposing tiled shower wall
 *
 * Local coordinate system (default 90 × 120 × 210 cm; placed at rotationDeg = 180 in 1st-floor Badkamer):
 * - X spans [-width/2, +width/2]: glass wall & U-profile outer face at -width/2, opposing wall bracket at +width/2.
 * - Y spans [0, height]: rests flush on floor at Y = 0.000 m, reaches exact Y = 2.100 m at top.
 * - Z spans [-depth/2, +depth/2]: vertical U-wall profile back sits flush at -depth/2, free glass edge at +depth/2.
 */
export const saquModuloShowerGlassPrefab: AssetPrefabDefinition = {
  prefabId: 'saqu_modulo_shower_glass',
  defaultLabel: 'Saqu Modulo Inloopdouche Glaswand 120 × 210 cm (Geborsteld Koper)',
  defaultDimensions: {
    width: cm(
      90,
      'user_supplied',
      'Saqu Modulo stabilisatiestang ingekort op 90 cm douchebreedte (origineel 118.5 cm in handleiding)'
    ),
    depth: cm(
      120,
      'user_supplied',
      'Saqu Modulo MDW120HGBK inloopdouche 120 × 210 cm nominaal langs douchezone'
    ),
    height: cm(
      210,
      'user_supplied',
      'Saqu Modulo MDW120HGBK extra hoge glaswand 210 cm'
    ),
  },
  build3D: ({ width, depth, height }) => {
    const group = new THREE.Group();
    const { primary: copperMat, accent: copperSatinMat, seam: copperScrewMat } =
      createBrushedCopperMaterials();

    // Clear 8 mm architectural safety glass — low opacity so shower set & 15×15 cm tiles stay crisp
    const clearGlassMat = new THREE.MeshStandardMaterial({
      color: '#d8ecef',
      roughness: 0.08,
      metalness: 0.08,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    });

    // Subtle emerald-tinted polished tempered glass edge highlight (signature 8 mm glass edge)
    const polishedEdgeMat = new THREE.MeshStandardMaterial({
      color: '#9bc2c8',
      roughness: 0.16,
      metalness: 0.10,
      transparent: true,
      opacity: 0.54,
      depthWrite: false,
    });

    // Translucent clear silicone / sealing strip (part 11 Lekstrip + floor bead)
    const clearSealMat = new THREE.MeshStandardMaterial({
      color: '#e6eeef',
      roughness: 0.35,
      metalness: 0.0,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });

    const halfW = width / 2;
    const halfD = depth / 2;

    // =========================================================================
    // 1. VERTICAL BRUSHED COPPER WALL U-PROFILE (04 + 03 Top Cap + 11 Seal)
    //    Outer X face flush at -halfW, back Z face flush at -halfD
    // =========================================================================
    const profW = 0.020;    // 20 mm across glass thickness
    const profD = 0.028;    // 28 mm projection along glass from divider wall
    const profWallT = 0.0045;
    const topCapH = 0.005;
    const bodyH = height - topCapH;
    const glassX = -halfW + profW / 2; // Glass centered inside the 20 mm U-profile
    const glassT = 0.008;              // Exact 8 mm tempered safety glass

    // U-profile back web (flush at Z = -halfD)
    const profBack = new THREE.Mesh(
      new THREE.BoxGeometry(profW, bodyH, profWallT),
      copperMat
    );
    profBack.name = 'saqu_wall_profile_back';
    profBack.position.set(glassX, bodyH / 2, -halfD + profWallT / 2);
    group.add(profBack);

    // U-profile outer (-X) & inner (+X) cheeks gripping the 8 mm glass
    const cheekD = profD - profWallT;
    const cheekW = (profW - glassT) / 2; // 6 mm side cheek
    for (const [tag, side] of [
      ['outer', -1],
      ['inner', 1],
    ] as const) {
      const cheek = new THREE.Mesh(
        new THREE.BoxGeometry(cheekW, bodyH, cheekD),
        copperMat
      );
      cheek.name = `saqu_wall_profile_cheek_${tag}`;
      cheek.position.set(
        glassX + side * (glassT / 2 + cheekW / 2),
        bodyH / 2,
        -halfD + profWallT + cheekD / 2
      );
      group.add(cheek);
    }

    // Flush brushed copper top end-cap (03 Boven deksel) reaching exact Y = height (2.100 m)
    const profTopCap = new THREE.Mesh(
      new THREE.BoxGeometry(profW, topCapH, profD),
      copperMat
    );
    profTopCap.name = 'saqu_wall_profile_top_cap';
    profTopCap.position.set(glassX, height - topCapH / 2, -halfD + profD / 2);
    group.add(profTopCap);

    // Slim vertical translucent sealing gasket (11 Lekstrip) emerging cleanly from U-profile mouth
    const gasket = new THREE.Mesh(
      new THREE.BoxGeometry(glassT + 0.003, bodyH - 0.004, 0.004),
      clearSealMat
    );
    gasket.name = 'saqu_vertical_seal_strip';
    gasket.position.set(glassX, bodyH / 2, -halfD + profD + 0.002);
    group.add(gasket);

    // =========================================================================
    // 2. 8 MM CLEAR TEMPERED SAFETY GLASS PANEL (01 MDW, Profileless Bottom)
    //    Spans Z from inside U-profile (-halfD + 0.012) to exact free edge (+halfD)
    // =========================================================================
    const glassZStart = -halfD + 0.012;
    const glassZEnd = halfD;
    const glassSpanZ = glassZEnd - glassZStart;
    const glassCenterZ = (glassZStart + glassZEnd) / 2;

    const glassPane = new THREE.Mesh(
      new THREE.BoxGeometry(glassT, height - 0.004, glassSpanZ - 0.004),
      clearGlassMat
    );
    glassPane.name = 'saqu_glass_panel_8mm';
    glassPane.position.set(glassX, (height - 0.004) / 2, glassCenterZ - 0.002);
    group.add(glassPane);

    // Crisp polished 8 mm tempered glass edges (top edge & free vertical outer edge)
    const edgeRimT = 0.004;
    const topEdge = new THREE.Mesh(
      new THREE.BoxGeometry(glassT + 0.0006, edgeRimT, glassSpanZ - profD + 0.012),
      polishedEdgeMat
    );
    topEdge.name = 'saqu_glass_polished_top_edge';
    topEdge.position.set(
      glassX,
      height - edgeRimT / 2,
      (-halfD + profD + glassZEnd) / 2
    );
    group.add(topEdge);

    const freeVertEdge = new THREE.Mesh(
      new THREE.BoxGeometry(glassT + 0.0006, height - edgeRimT, edgeRimT),
      polishedEdgeMat
    );
    freeVertEdge.name = 'saqu_glass_polished_free_edge';
    freeVertEdge.position.set(glassX, (height - edgeRimT) / 2, glassZEnd - edgeRimT / 2);
    group.add(freeVertEdge);

    // Minimalist hairline clear silicone floor seal (no chunky bottom metal track)
    const floorSeal = new THREE.Mesh(
      new THREE.BoxGeometry(glassT + 0.003, 0.0025, glassSpanZ - profD + 0.012),
      clearSealMat
    );
    floorSeal.name = 'saqu_floor_silicone_seal';
    floorSeal.position.set(glassX, 0.00125, (-halfD + profD + glassZEnd) / 2);
    group.add(floorSeal);

    // =========================================================================
    // 3. HORIZONTAL BRUSHED COPPER STABILIZER BAR (10 Steunbalk: 10 × 25 mm)
    //    + GLASS CLAMP (02) + OPPOSING WALL MOUNT BRACKET (09)
    //    Spans across X from glass clamp (-halfW) to opposing shower wall (+halfW)
    // =========================================================================
    const stabZ = halfD - 0.050; // 5.0 cm inset from free outer glass edge (per manual & photo)
    const clampH = 0.032;        // 32 mm tall sleek rectangular saddle clamp
    const clampD = 0.036;        // 36 mm along glass
    const clampW = profW;        // 20 mm wide across glass (flush with -halfW outer plane)
    const stabY = height - 0.012; // Bar center 1.2 cm below top of glass (2.088 m)

    // Glass clamp (02 Glas klem) straddling top edge of the 8 mm glass
    const clampBody = new THREE.Mesh(
      new THREE.BoxGeometry(clampW, clampH, clampD),
      copperMat
    );
    clampBody.name = 'saqu_stabilizer_glass_clamp';
    clampBody.position.set(glassX, height - clampH / 2, stabZ);
    group.add(clampBody);

    // Two subtle recessed clamping grub-screws on the shower-side (+X) face of clamp 02 (manual p. 8f/9e)
    const screwGeo = new THREE.CylinderGeometry(0.0025, 0.0025, 0.0016, 12);
    screwGeo.rotateZ(Math.PI / 2);
    for (const dz of [-0.009, 0.009]) {
      const screw = new THREE.Mesh(screwGeo, copperScrewMat);
      screw.name = dz < 0 ? 'saqu_clamp_screw_a' : 'saqu_clamp_screw_b';
      screw.position.set(glassX + clampW / 2 + 0.0005, height - clampH + 0.008, stabZ + dz);
      group.add(screw);
    }

    // Wall mounting bracket / flange (09 Steunbalk) sitting flush against opposing tiled wall (+halfW)
    const wallBracketProj = 0.022;
    const wallBracketH = 0.020;
    const wallBracketD = 0.034;
    const wallBracket = new THREE.Mesh(
      new THREE.BoxGeometry(wallBracketProj, wallBracketH, wallBracketD),
      copperMat
    );
    wallBracket.name = 'saqu_stabilizer_wall_bracket';
    wallBracket.position.set(halfW - wallBracketProj / 2, stabY, stabZ);
    group.add(wallBracket);

    // Thin flush cover plate ring right against wall face (+halfW)
    const wallBackPlate = new THREE.Mesh(
      new THREE.BoxGeometry(0.003, wallBracketH + 0.003, wallBracketD + 0.003),
      copperSatinMat
    );
    wallBackPlate.name = 'saqu_stabilizer_wall_plate';
    wallBackPlate.position.set(halfW - 0.0015, stabY, stabZ);
    group.add(wallBackPlate);

    // Horizontal rectangular stabilizer bar (exact 10 × 25 mm profile from manual p. 3)
    const barStartX = glassX + clampW / 2 - 0.002;
    const barEndX = halfW - wallBracketProj + 0.002;
    const barSpanX = Math.max(0.05, barEndX - barStartX);
    const barH = 0.010; // Exact 10 mm vertical height
    const barD = 0.025; // Exact 25 mm horizontal depth

    const stabBar = new THREE.Mesh(
      new THREE.BoxGeometry(barSpanX, barH, barD),
      copperMat
    );
    stabBar.name = 'saqu_stabilizer_bar_90cm';
    stabBar.position.set((barStartX + barEndX) / 2, stabY, stabZ);
    group.add(stabBar);

    return group;
  },
};
