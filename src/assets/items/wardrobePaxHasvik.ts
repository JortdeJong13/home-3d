import * as THREE from 'three';
import { AssetPrefabDefinition } from '../assetTypes';
import { cm } from '../../model/units';

const TEX_SIZE = 256;

function hash2(ix: number, iy: number, seed = 0): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function periodicNoise2D(x: number, y: number, px: number, py: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);

  const x0 = ((ix % px) + px) % px;
  const x1 = (x0 + 1) % px;
  const y0 = ((iy % py) + py) % py;
  const y1 = (y0 + 1) % py;

  const a = hash2(x0, y0, seed);
  const b = hash2(x1, y0, seed);
  const c = hash2(x0, y1, seed);
  const d = hash2(x1, y1, seed);

  return lerp(lerp(a, b, ux), lerp(c, d, ux), uy);
}

interface PaxHasvikTextures {
  greyBeigeDoorMap: THREE.DataTexture;
  greyBeigeCarcassMap: THREE.DataTexture;
  brushedAluMap: THREE.DataTexture;
}

let cachedTextures: PaxHasvikTextures | null = null;

function createTexture(
  data: Uint8Array<ArrayBuffer>,
  repeatX = 1,
  repeatY = 1
): THREE.DataTexture {
  const tex = new THREE.DataTexture(data, TEX_SIZE, TEX_SIZE, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates ultra-subtle, powdery matte architectural finishes faithful to
 * IKEA PAX / HASVIK "grijsbeige / grijsbeige" (warm grey-beige matte acrylic paint & melamine foil)
 * paired with satin anodized aluminum sliding rails & edge profiles.
 */
function getPaxHasvikTextures(): PaxHasvikTextures {
  if (cachedTextures) return cachedTextures;

  // 1. HASVIK door matte acrylic lacquer — warm IKEA grijsbeige (#c2b8aa, tight 6-RGB micro-matte spread)
  const doorData = new Uint8Array(TEX_SIZE * TEX_SIZE * 4);
  for (let py = 0; py < TEX_SIZE; py++) {
    const v = py / TEX_SIZE;
    for (let px = 0; px < TEX_SIZE; px++) {
      const u = px / TEX_SIZE;
      const broad = periodicNoise2D(u * 4, v * 4, 4, 4, 19);
      const fine = periodicNoise2D(u * 32, v * 32, 32, 32, 53);
      const grain = hash2(px, py, 97);
      const t = broad * 0.48 + fine * 0.32 + grain * 0.20;
      const idx = (py * TEX_SIZE + px) * 4;
      doorData[idx] = Math.round(lerp(191, 198, t));
      doorData[idx + 1] = Math.round(lerp(181, 188, t));
      doorData[idx + 2] = Math.round(lerp(168, 175, t));
      doorData[idx + 3] = 255;
    }
  }

  // 2. PAX carcass grijsbeige melamine foil — slightly deeper warm stone-beige (#b9afa1)
  const carcassData = new Uint8Array(TEX_SIZE * TEX_SIZE * 4);
  for (let py = 0; py < TEX_SIZE; py++) {
    const v = py / TEX_SIZE;
    for (let px = 0; px < TEX_SIZE; px++) {
      const u = px / TEX_SIZE;
      const broad = periodicNoise2D(u * 5, v * 5, 5, 5, 31);
      const grain = hash2(px, py, 131);
      const t = broad * 0.65 + grain * 0.35;
      const idx = (py * TEX_SIZE + px) * 4;
      carcassData[idx] = Math.round(lerp(182, 189, t));
      carcassData[idx + 1] = Math.round(lerp(172, 179, t));
      carcassData[idx + 2] = Math.round(lerp(159, 166, t));
      carcassData[idx + 3] = 255;
    }
  }

  // 3. Fine satin anodized aluminum (subtle linear brushing along U)
  const aluData = new Uint8Array(TEX_SIZE * TEX_SIZE * 4);
  for (let py = 0; py < TEX_SIZE; py++) {
    const v = py / TEX_SIZE;
    for (let px = 0; px < TEX_SIZE; px++) {
      const u = px / TEX_SIZE;
      const streak = periodicNoise2D(u * 3, v * 48, 3, 48, 73);
      const fine = hash2(px, py, 163);
      const t = streak * 0.72 + fine * 0.28;
      const idx = (py * TEX_SIZE + px) * 4;
      aluData[idx] = Math.round(lerp(193, 206, t));
      aluData[idx + 1] = Math.round(lerp(194, 207, t));
      aluData[idx + 2] = Math.round(lerp(195, 208, t));
      aluData[idx + 3] = 255;
    }
  }

  cachedTextures = {
    greyBeigeDoorMap: createTexture(doorData, 1, 2),
    greyBeigeCarcassMap: createTexture(carcassData, 1, 2),
    brushedAluMap: createTexture(aluData, 1, 1),
  };
  return cachedTextures;
}

/**
 * Helper to create a softly pillowed folded garment slab for wardrobe shelves.
 */
function createFoldedGarmentMesh(
  w: number,
  h: number,
  d: number,
  material: THREE.Material
): THREE.Mesh {
  const r = Math.min(h * 0.36, 0.014);
  const shape = new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.02, d - 0.012),
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.005,
    bevelSegments: 2,
    curveSegments: 6,
  });
  geo.center();
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, material);
}

/**
 * IKEA PAX / HASVIK Shallow Sliding-Door Wardrobe (`200 × 44 × 201 cm`, Grijsbeige / Grijsbeige)
 *
 * Canonical local space:
 * - X: [-width/2, +width/2]  (-1.00 .. +1.00 m) — two 100 cm shallow PAX frames side-by-side
 * - Y: [0, height]           ( 0.00 .. +2.01 m) — flush on floor slab
 * - Z: [-depth/2, +depth/2]  (-0.22 .. +0.22 m) — ~35.6 cm shallow PAX carcass + ~8.4 cm HASVIK sliding rail & doors (+Z = front)
 *
 * Interactive sliding doors:
 * - Hovering either HASVIK sliding door smoothly glides it open along X to reveal the
 *   shallow KOMPLEMENT interior (pull-out front-to-back clothes rails with forward-facing garments,
 *   shelves with folded stacks & boxes, and grijsbeige KOMPLEMENT drawers). Clicking pins a door open.
 */
export const wardrobePaxHasvikPrefab: AssetPrefabDefinition = {
  prefabId: 'wardrobe_pax_hasvik_200',
  defaultLabel: 'IKEA PAX / HASVIK Ondiepe Kledingkast Schuifdeuren (200 × 44 × 201 cm · Grijsbeige)',
  defaultDimensions: {
    width: cm(200, 'user_supplied', 'IKEA PAX / HASVIK 200 cm breed (2 × 100 cm ondiepe PAX basiselementen)'),
    depth: cm(44, 'user_supplied', 'IKEA PAX / HASVIK ondiep 44 cm diep (35 cm kast + ~8–9 cm schuifdeuren & rails)'),
    height: cm(201, 'user_supplied', 'IKEA PAX / HASVIK 201 cm hoog (ondiepe 200×44×201 cm uitvoering)'),
  },
  build3D: ({ width, depth, height, registerInteractiveDoor }) => {
    const group = new THREE.Group();
    const textures = getPaxHasvikTextures();

    // =========================================================================
    // 1. MATERIALS — Soft Architectural Diorama Finishes
    // =========================================================================
    const doorMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: textures.greyBeigeDoorMap,
      roughness: 0.84,
      metalness: 0.0,
    });

    const carcassExtMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: textures.greyBeigeDoorMap,
      roughness: 0.86,
      metalness: 0.0,
    });

    const carcassIntMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: textures.greyBeigeCarcassMap,
      roughness: 0.88,
      metalness: 0.0,
    });

    const drawerFrontMat = new THREE.MeshStandardMaterial({
      color: '#c4baac',
      roughness: 0.84,
      metalness: 0.0,
    });

    const aluminumMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: textures.brushedAluMap,
      roughness: 0.46,
      metalness: 0.36,
    });

    const trackRecessMat = new THREE.MeshStandardMaterial({
      color: '#7f8184',
      roughness: 0.72,
      metalness: 0.22,
    });

    const bumperMat = new THREE.MeshStandardMaterial({
      color: '#a39a8e',
      roughness: 0.90,
      metalness: 0.0,
    });

    const railBarMat = new THREE.MeshStandardMaterial({
      color: '#b5aca0',
      roughness: 0.56,
      metalness: 0.25,
    });

    const hangerWoodMat = new THREE.MeshStandardMaterial({
      color: '#d8c8b4',
      roughness: 0.84,
      metalness: 0.0,
    });

    const storageBoxCreamMat = new THREE.MeshStandardMaterial({
      color: '#e8e2d8',
      roughness: 0.92,
      metalness: 0.0,
    });

    const storageBoxTaupeMat = new THREE.MeshStandardMaterial({
      color: '#c8bfb2',
      roughness: 0.92,
      metalness: 0.0,
    });

    const garmentMats = [
      new THREE.MeshStandardMaterial({ color: '#ede8df', roughness: 0.92, metalness: 0.0 }), // ivory linen
      new THREE.MeshStandardMaterial({ color: '#d7ccbe', roughness: 0.92, metalness: 0.0 }), // warm sand
      new THREE.MeshStandardMaterial({ color: '#a89a8a', roughness: 0.92, metalness: 0.0 }), // taupe knit
      new THREE.MeshStandardMaterial({ color: '#8f9687', roughness: 0.92, metalness: 0.0 }), // muted sage
      new THREE.MeshStandardMaterial({ color: '#6b6762', roughness: 0.92, metalness: 0.0 }), // soft charcoal
      new THREE.MeshStandardMaterial({ color: '#7a8591', roughness: 0.92, metalness: 0.0 }), // muted denim
      new THREE.MeshStandardMaterial({ color: '#b59d84', roughness: 0.92, metalness: 0.0 }), // warm camel
    ];

    const triggerMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });

    // =========================================================================
    // 2. PROPORTIONAL DIMENSIONS (Exact W × D × H bounding box)
    // =========================================================================
    const halfW = width / 2;
    const halfD = depth / 2;

    // Shallow PAX (35.6 cm carcass + 8.4 cm HASVIK rail & doors = 44 cm) or deep PAX (57.6 + 8.4 = 66 cm)
    const doorZoneDepth = Math.min(0.084, depth * 0.24);
    const carcassDepth = depth - doorZoneDepth; // 0.356 m at 44 cm depth
    const carcassBackZ = -halfD;                // -0.220 m
    const carcassFrontZ = carcassBackZ + carcassDepth; // +0.136 m
    const carcassCenterZ = (carcassBackZ + carcassFrontZ) / 2;

    const panelT = 0.018;       // 18 mm IKEA PAX side/top/bottom panels
    const backPanelT = 0.004;   // 4 mm fiberboard back panel
    const plinthH = 0.075;      // 7.5 cm integrated PAX plinth
    const centerGap = 0.001;    // 1 mm hairline seam between the two 100 cm PAX frames
    const carcassTopY = height - 0.002; // 2.008 m (top aluminum cover strip reaches exact height = 2.010 m)

    const addBox = (
      parent: THREE.Object3D,
      name: string,
      w: number,
      h: number,
      d: number,
      x: number,
      y: number,
      z: number,
      mat: THREE.Material
    ): THREE.Mesh => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      mesh.name = name;
      mesh.position.set(x, y, z);
      parent.add(mesh);
      return mesh;
    };

    // =========================================================================
    // 3. TWIN 100 CM PAX CARCASSES (Basiselementen in Grijsbeige)
    // =========================================================================
    const baySpecs = [
      {
        tag: 'left',
        minX: -halfW,
        maxX: -centerGap / 2,
      },
      {
        tag: 'right',
        minX: centerGap / 2,
        maxX: halfW,
      },
    ];

    for (const bay of baySpecs) {
      const bayW = bay.maxX - bay.minX;
      const bayCX = (bay.minX + bay.maxX) / 2;
      const innerMinX = bay.minX + panelT;
      const innerMaxX = bay.maxX - panelT;
      const innerW = innerMaxX - innerMinX;

      // Left & right full-height side gables (reach floor Y = 0)
      addBox(
        group,
        `pax_gable_${bay.tag}_l`,
        panelT,
        carcassTopY,
        carcassDepth,
        bay.minX + panelT / 2,
        carcassTopY / 2,
        carcassCenterZ,
        bay.tag === 'left' ? carcassExtMat : carcassIntMat
      );
      addBox(
        group,
        `pax_gable_${bay.tag}_r`,
        panelT,
        carcassTopY,
        carcassDepth,
        bay.maxX - panelT / 2,
        carcassTopY / 2,
        carcassCenterZ,
        bay.tag === 'right' ? carcassExtMat : carcassIntMat
      );

      // Top panel
      addBox(
        group,
        `pax_top_${bay.tag}`,
        innerW,
        panelT,
        carcassDepth,
        bayCX,
        carcassTopY - panelT / 2,
        carcassCenterZ,
        carcassExtMat
      );

      // Bottom floor shelf above 7.5 cm plinth
      addBox(
        group,
        `pax_bottom_${bay.tag}`,
        innerW,
        panelT,
        carcassDepth,
        bayCX,
        plinthH + panelT / 2,
        carcassCenterZ,
        carcassIntMat
      );

      // Integrated recessed plinth kickplate (front & back stretchers)
      addBox(
        group,
        `pax_plinth_front_${bay.tag}`,
        innerW,
        plinthH,
        panelT,
        bayCX,
        plinthH / 2,
        carcassFrontZ - 0.018 - panelT / 2,
        carcassExtMat
      );
      addBox(
        group,
        `pax_plinth_back_${bay.tag}`,
        innerW,
        plinthH,
        panelT,
        bayCX,
        plinthH / 2,
        carcassBackZ + panelT / 2,
        carcassIntMat
      );

      // Recessed fiberboard back panel (sits 4 mm inside carcass back edges)
      const backH = carcassTopY - plinthH;
      addBox(
        group,
        `pax_back_${bay.tag}`,
        bayW - 0.008,
        backH,
        backPanelT,
        bayCX,
        plinthH + backH / 2,
        carcassBackZ + 0.004 + backPanelT / 2,
        carcassIntMat
      );
    }

    // =========================================================================
    // 4. KOMPLEMENT INTERIOR FITTINGS (Visible when Sliding Doors Open)
    // =========================================================================
    const intBackZ = carcassBackZ + 0.008;
    const shelfDepth = carcassDepth - 0.016; // 56.4 cm shelf depth
    const shelfCenterZ = intBackZ + shelfDepth / 2;
    const innerFloorY = plinthH + panelT; // 0.093 m
    const innerCeilingY = carcassTopY - panelT; // 1.990 m

    // Helper to build a grijsbeige KOMPLEMENT drawer front + box
    const addKomplementDrawer = (
      bayTag: string,
      idx: number,
      bayCX: number,
      innerW: number,
      bottomY: number,
      drawerH: number
    ) => {
      const frontW = innerW - 0.008;
      const frontT = 0.018;
      const frontZ = carcassFrontZ - 0.014 - frontT / 2;
      // Main drawer front face
      addBox(
        group,
        `komplement_drawer_front_${bayTag}_${idx}`,
        frontW,
        drawerH - 0.004,
        frontT,
        bayCX,
        bottomY + (drawerH - 0.004) / 2,
        frontZ,
        drawerFrontMat
      );
      // Signature KOMPLEMENT top recessed finger-pull shadow groove
      addBox(
        group,
        `komplement_drawer_grip_${bayTag}_${idx}`,
        frontW * 0.42,
        0.014,
        0.006,
        bayCX,
        bottomY + drawerH - 0.012,
        frontZ + frontT / 2 - 0.002,
        bumperMat
      );
      // Drawer side rails (subtle interior depth)
      const boxD = shelfDepth - 0.035;
      addBox(
        group,
        `komplement_drawer_box_${bayTag}_${idx}`,
        frontW - 0.024,
        drawerH - 0.022,
        boxD,
        bayCX,
        bottomY + (drawerH - 0.018) / 2,
        frontZ - frontT / 2 - boxD / 2,
        carcassIntMat
      );
    };

    // --- 4a. LEFT BAY: Top shelf + SKUBB boxes, Clothes Rail + Hung Garments, 2 Bottom Drawers ---
    {
      const leftInnerMinX = -halfW + panelT;
      const leftInnerMaxX = -centerGap / 2 - panelT;
      const leftInnerW = leftInnerMaxX - leftInnerMinX;
      const leftCX = (leftInnerMinX + leftInnerMaxX) / 2;

      // 2 bottom KOMPLEMENT drawers (16 cm each)
      const drawerH = 0.16;
      addKomplementDrawer('left', 0, leftCX, leftInnerW, innerFloorY + 0.004, drawerH);
      addKomplementDrawer('left', 1, leftCX, leftInnerW, innerFloorY + 0.004 + drawerH + 0.004, drawerH);

      // Shelf directly above the 2 drawers
      const lowerShelfY = innerFloorY + 2 * drawerH + 0.018;
      addBox(
        group,
        'komplement_shelf_left_low',
        leftInnerW,
        panelT,
        shelfDepth,
        leftCX,
        lowerShelfY,
        shelfCenterZ,
        carcassIntMat
      );

      // Top shelf at ~80% of height (Y = 1.62 m for 201 cm height)
      const topShelfY = Math.min(innerCeilingY - 0.34, height * 0.805);
      addBox(
        group,
        'komplement_shelf_left_top',
        leftInnerW,
        panelT,
        shelfDepth,
        leftCX,
        topShelfY,
        shelfCenterZ,
        carcassIntMat
      );

      // 2 neat SKUBB-style fabric storage boxes on top shelf
      const boxH = Math.min(0.24, innerCeilingY - (topShelfY + panelT / 2) - 0.06);
      if (boxH > 0.12) {
        const boxW = leftInnerW * 0.43;
        const boxD = shelfDepth * 0.78;
        const boxY = topShelfY + panelT / 2 + boxH / 2;
        addBox(
          group,
          'pax_storage_box_1',
          boxW,
          boxH,
          boxD,
          leftCX - leftInnerW * 0.24,
          boxY,
          shelfCenterZ + 0.02,
          storageBoxCreamMat
        );
        addBox(
          group,
          'pax_storage_box_2',
          boxW,
          boxH,
          boxD,
          leftCX + leftInnerW * 0.24,
          boxY,
          shelfCenterZ + 0.02,
          storageBoxTaupeMat
        );
      }

      // Hanging rail layout adapts automatically to shallow (35 cm -> twin front-to-back pull-out rails)
      // vs deep (58 cm -> full-width side-to-side oval rail) PAX carcasses
      const railY = topShelfY - 0.068;
      const railZ = shelfCenterZ + 0.008;
      const maxHangH = Math.max(0.35, railY - lowerShelfY - 0.14);

      if (carcassDepth < 0.45) {
        // Shallow 35 cm PAX: 2 parallel KOMPLEMENT uittrekbare kledingroedes (front-to-back)
        // with garments hanging forward-facing inside the shallow 35 cm depth
        const pullRailLen = shelfDepth - 0.045;
        const railColXs = [leftCX - leftInnerW * 0.24, leftCX + leftInnerW * 0.24];
        const garmentW = leftInnerW * 0.40; // ~38.5 cm compact shoulders parallel to X

        railColXs.forEach((rx, colIdx) => {
          // Pull-out rail bar along Z
          const pullRailGeo = new THREE.CylinderGeometry(0.009, 0.009, pullRailLen, 14);
          pullRailGeo.rotateX(Math.PI / 2);
          const pullRail = new THREE.Mesh(pullRailGeo, railBarMat);
          pullRail.name = `komplement_pullout_rail_${colIdx}`;
          pullRail.position.set(rx, railY, shelfCenterZ);
          group.add(pullRail);

          // Top mounting bracket anchored under the top shelf
          addBox(
            group,
            `komplement_pullout_mount_${colIdx}`,
            0.030,
            0.045,
            pullRailLen * 0.85,
            rx,
            topShelfY - panelT / 2 - 0.0225,
            shelfCenterZ,
            railBarMat
          );

          // 4 neatly spaced forward-facing garments per pull-out rail
          const stackSpecs =
            colIdx === 0
              ? [
                  { zFrac: 0.18, h: 0.84, matIdx: 4 },
                  { zFrac: 0.40, h: 0.78, matIdx: 0 },
                  { zFrac: 0.62, h: 0.82, matIdx: 1 },
                  { zFrac: 0.82, h: 0.76, matIdx: 3 },
                ]
              : [
                  { zFrac: 0.18, h: 0.86, matIdx: 2 },
                  { zFrac: 0.40, h: 0.75, matIdx: 0 },
                  { zFrac: 0.62, h: 0.80, matIdx: 6 },
                  { zFrac: 0.82, h: 0.72, matIdx: 5 },
                ];

          const zSpanStart = intBackZ + 0.032;
          const zSpanLen = shelfDepth - 0.068;

          stackSpecs.forEach((g, gIdx) => {
            const gz = zSpanStart + zSpanLen * g.zFrac;
            const gh = Math.min(g.h, maxHangH);
            // Slim wooden hanger bar parallel to X
            addBox(
              group,
              `pax_hanger_${colIdx}_${gIdx}`,
              garmentW * 0.90,
              0.011,
              0.010,
              rx,
              railY - 0.048,
              gz,
              hangerWoodMat
            );
            // Forward-facing hung garment slab
            const cloth = createFoldedGarmentMesh(
              garmentW,
              gh,
              0.036,
              garmentMats[g.matIdx]
            );
            cloth.name = `pax_garment_hang_${colIdx}_${gIdx}`;
            cloth.position.set(rx, railY - 0.056 - gh / 2, gz);
            group.add(cloth);
          });
        });
      } else {
        // Deep 58 cm PAX: full-width oval KOMPLEMENT clothes rail + side-to-side garments
        const railGeo = new THREE.CylinderGeometry(0.011, 0.011, leftInnerW - 0.012, 16);
        railGeo.rotateZ(Math.PI / 2);
        railGeo.scale(1, 1.35, 0.85);
        const railMesh = new THREE.Mesh(railGeo, railBarMat);
        railMesh.name = 'komplement_clothes_rail_left';
        railMesh.position.set(leftCX, railY, railZ);
        group.add(railMesh);

        for (const side of [-1, 1] as const) {
          addBox(
            group,
            `komplement_rail_bracket_${side < 0 ? 'l' : 'r'}`,
            0.012,
            0.044,
            0.032,
            side < 0 ? leftInnerMinX + 0.006 : leftInnerMaxX - 0.006,
            railY + 0.006,
            railZ,
            railBarMat
          );
        }

        const garmentSpecs = [
          { frac: 0.12, h: 0.86, thick: 0.042, depth: 0.41, matIdx: 4 },
          { frac: 0.23, h: 0.78, thick: 0.036, depth: 0.39, matIdx: 0 },
          { frac: 0.34, h: 0.82, thick: 0.038, depth: 0.40, matIdx: 1 },
          { frac: 0.46, h: 0.74, thick: 0.035, depth: 0.38, matIdx: 3 },
          { frac: 0.58, h: 0.88, thick: 0.044, depth: 0.41, matIdx: 2 },
          { frac: 0.70, h: 0.76, thick: 0.036, depth: 0.39, matIdx: 0 },
          { frac: 0.82, h: 0.84, thick: 0.040, depth: 0.40, matIdx: 6 },
          { frac: 0.91, h: 0.72, thick: 0.034, depth: 0.38, matIdx: 5 },
        ];

        garmentSpecs.forEach((g, idx) => {
          const gx = leftInnerMinX + leftInnerW * g.frac;
          const gh = Math.min(g.h, maxHangH);
          const gd = Math.min(g.depth, shelfDepth - 0.09);

          addBox(
            group,
            `pax_hanger_${idx}`,
            0.010,
            0.012,
            gd * 0.92,
            gx,
            railY - 0.055,
            railZ,
            hangerWoodMat
          );
          const cloth = createFoldedGarmentMesh(g.thick, gh, gd, garmentMats[g.matIdx]);
          cloth.name = `pax_garment_hang_${idx}`;
          cloth.position.set(gx, railY - 0.065 - gh / 2, railZ);
          group.add(cloth);
        });
      }
    }

    // --- 4b. RIGHT BAY: 4 KOMPLEMENT Shelves with Folded Clothes + 3 Bottom Drawers ---
    {
      const rightInnerMinX = centerGap / 2 + panelT;
      const rightInnerMaxX = halfW - panelT;
      const rightInnerW = rightInnerMaxX - rightInnerMinX;
      const rightCX = (rightInnerMinX + rightInnerMaxX) / 2;

      // 3 bottom KOMPLEMENT drawers (16 cm each)
      const drawerH = 0.16;
      for (let i = 0; i < 3; i++) {
        addKomplementDrawer(
          'right',
          i,
          rightCX,
          rightInnerW,
          innerFloorY + 0.004 + i * (drawerH + 0.004),
          drawerH
        );
      }

      // 4 upper KOMPLEMENT shelves evenly spaced above the 3 drawers
      const baseShelfY = innerFloorY + 3 * drawerH + 0.022; // ~0.595 m
      const topShelfY = Math.min(innerCeilingY - 0.34, height * 0.805);
      const shelfYs = [
        baseShelfY,
        lerp(baseShelfY, topShelfY, 1 / 3),
        lerp(baseShelfY, topShelfY, 2 / 3),
        topShelfY,
      ];

      shelfYs.forEach((sy, sIdx) => {
        addBox(
          group,
          `komplement_shelf_right_${sIdx}`,
          rightInnerW,
          panelT,
          shelfDepth,
          rightCX,
          sy,
          shelfCenterZ,
          carcassIntMat
        );
      });

      // Folded sweater/knitwear stacks on the shelves
      const stackColOffsets = [-rightInnerW * 0.25, rightInnerW * 0.25];
      const stackW = rightInnerW * 0.34;
      const stackD = Math.min(0.28, shelfDepth * 0.72);

      const shelfStacks: Array<{ shelfIdx: number; colIdx: number; colors: number[] }> = [
        { shelfIdx: 0, colIdx: 0, colors: [5, 5, 4] },
        { shelfIdx: 0, colIdx: 1, colors: [1, 0, 2] },
        { shelfIdx: 1, colIdx: 0, colors: [0, 1, 0, 3] },
        { shelfIdx: 1, colIdx: 1, colors: [2, 6, 1] },
        { shelfIdx: 2, colIdx: 0, colors: [3, 0, 1] },
        { shelfIdx: 2, colIdx: 1, colors: [4, 2, 0] },
      ];

      shelfStacks.forEach((st, stIdx) => {
        let curY = shelfYs[st.shelfIdx] + panelT / 2;
        const sx = rightCX + stackColOffsets[st.colIdx];
        st.colors.forEach((matIdx, layerIdx) => {
          const foldH = 0.046;
          const jitterX = ((stIdx * 7 + layerIdx * 13) % 5 - 2) * 0.004;
          const folded = createFoldedGarmentMesh(
            stackW * (1 - layerIdx * 0.025),
            foldH,
            stackD,
            garmentMats[matIdx]
          );
          folded.name = `pax_folded_${stIdx}_${layerIdx}`;
          folded.position.set(sx + jitterX, curY + foldH / 2 + 0.001, shelfCenterZ + 0.03);
          group.add(folded);
          curY += foldH + 0.002;
        });
      });

      // Single wide storage box on top right shelf
      const topBoxH = Math.min(0.24, innerCeilingY - (topShelfY + panelT / 2) - 0.06);
      if (topBoxH > 0.12) {
        addBox(
          group,
          'pax_storage_box_right',
          rightInnerW * 0.62,
          topBoxH,
          shelfDepth * 0.78,
          rightCX,
          topShelfY + panelT / 2 + topBoxH / 2,
          shelfCenterZ + 0.02,
          storageBoxCreamMat
        );
      }
    }

    // =========================================================================
    // 5. ANODIZED ALUMINUM TOP & BOTTOM SLIDING TRACKS (HASVIK Rail System)
    // =========================================================================
    const topRailH = 0.034;     // 3.4 cm top fascia + double roller track
    const bottomRailH = 0.022;  // 2.2 cm bottom floor guide rail
    // Open underside between the guide lips. The doors enter 4 mm into
    // the 6 mm recess, leaving 2 mm below the dark channel ceiling.
    const railBaseY = height - topRailH;
    const recessH = 0.006;
    const lipH = recessH + 0.002;
    const housingH = topRailH - lipH;
    const railZ = carcassFrontZ + doorZoneDepth / 2;
    addBox(group, 'hasvik_top_rail_housing', width, housingH, doorZoneDepth,
      0, height - housingH / 2, railZ, aluminumMat);
    addBox(group, 'hasvik_top_rail_channel', width, 0.002, doorZoneDepth - 0.010,
      0, railBaseY + recessH + 0.001, railZ + 0.003, trackRecessMat);
    addBox(group, 'hasvik_top_rail_rear_lip', width, lipH, 0.008,
      0, railBaseY + lipH / 2, carcassFrontZ + 0.004, aluminumMat);
    addBox(group, 'hasvik_top_rail_front_lip', width, lipH, 0.002,
      0, railBaseY + lipH / 2, halfD - 0.001, aluminumMat);

    // Bottom anodized aluminum guide rail (sits flush at Y = 0)
    addBox(
      group,
      'hasvik_bottom_rail_housing',
      width,
      bottomRailH,
      doorZoneDepth,
      0,
      bottomRailH / 2,
      carcassFrontZ + doorZoneDepth / 2,
      aluminumMat
    );
    // Twin dark floor guide grooves
    addBox(
      group,
      'hasvik_bottom_rail_groove_rear',
      width - 0.012,
      0.004,
      0.010,
      0,
      bottomRailH + 0.0005,
      carcassFrontZ + doorZoneDepth * 0.30,
      trackRecessMat
    );
    addBox(
      group,
      'hasvik_bottom_rail_groove_front',
      width - 0.012,
      0.004,
      0.010,
      0,
      bottomRailH + 0.0005,
      carcassFrontZ + doorZoneDepth * 0.78,
      trackRecessMat
    );

    // =========================================================================
    // 6. TWIN HASVIK SLIDING DOORS (Grijsbeige + Anodized Aluminum Edge Profiles)
    // =========================================================================
    const doorOverlap = 0.028; // 2.8 cm center overlap so aluminum stiles pass cleanly
    const doorW = width / 2 + doorOverlap / 2; // 1.014 m per door on 200 cm wardrobe
    const doorBottomY = bottomRailH + 0.002;   // 0.024 m
    const doorTopY = railBaseY + 0.004; // 1.980 m (tucks 4 mm up into top rail)
    const doorH = doorTopY - doorBottomY;       // 1.956 m
    const doorCY = (doorBottomY + doorTopY) / 2;
    const doorThick = 0.020; // 20 mm slab thickness

    // Rear track door (Right bay) & Front track door (Left bay)
    const rearDoorZ = carcassFrontZ + doorZoneDepth * 0.30; // +0.274 m (back +0.264, front +0.284)
    const frontDoorZ = halfD - doorThick / 2 - 0.006; // 1 mm clearance between handle and front lip

    const slideTravel = width / 2 - 0.055; // 0.945 m smooth slide distance exposing the full bay

    const buildHasvikDoor = (cfg: {
      subId: string;
      side: 'left' | 'right';
      closedCenterX: number;
      doorZ: number;
      slideDeltaX: number;
      triggerCenterX: number;
      triggerW: number;
    }) => {
      const doorGroup = new THREE.Group();
      doorGroup.name = `hasvik_sliding_door_${cfg.side}`;
      doorGroup.position.set(0, 0, 0);
      group.add(doorGroup);

      const outerEdgeSign = cfg.side === 'left' ? -1 : 1;
      const handleProfileW = 0.022; // 2.2 cm signature anodized aluminum vertical handle/edge stile
      const innerTrimW = 0.007;     // 7 mm slim anodized aluminum protective inner edge trim
      const capTrimH = 0.007;       // 7 mm top/bottom aluminum edge cap

      // Flat grijsbeige HASVIK door slab (spanning between outer handle stile and inner edge trim)
      const panelW = doorW - handleProfileW - innerTrimW;
      const panelCenterX =
        cfg.closedCenterX - outerEdgeSign * ((handleProfileW - innerTrimW) / 2);

      const doorMeshes: THREE.Object3D[] = [];

      const slab = addBox(
        doorGroup,
        `hasvik_slab_${cfg.side}`,
        panelW,
        doorH - 2 * capTrimH,
        doorThick,
        panelCenterX,
        doorCY,
        cfg.doorZ,
        doorMat
      );
      doorMeshes.push(slab);

      // Full-height anodized aluminum vertical handle profile on the outer edge
      const outerEdgeX = cfg.closedCenterX + outerEdgeSign * (doorW / 2 - handleProfileW / 2);
      const handleStile = addBox(
        doorGroup,
        `hasvik_handle_stile_${cfg.side}`,
        handleProfileW,
        doorH,
        doorThick + 0.006, // protrudes 3 mm proud in front to form crisp C-channel finger grip
        outerEdgeX,
        doorCY,
        cfg.doorZ,
        aluminumMat
      );
      doorMeshes.push(handleStile);

      // Subtle dark recessed finger-pull shadow line on the inner side of the aluminum handle profile
      const grooveX =
        cfg.closedCenterX + outerEdgeSign * (doorW / 2 - handleProfileW - 0.0015);
      addBox(
        doorGroup,
        `hasvik_handle_groove_${cfg.side}`,
        0.003,
        doorH - 2 * capTrimH,
        0.003,
        grooveX,
        doorCY,
        cfg.doorZ + doorThick / 2 + 0.001,
        trackRecessMat
      );

      // Slim anodized aluminum inner vertical edge trim
      const innerEdgeX = cfg.closedCenterX - outerEdgeSign * (doorW / 2 - innerTrimW / 2);
      const innerTrim = addBox(
        doorGroup,
        `hasvik_inner_trim_${cfg.side}`,
        innerTrimW,
        doorH,
        doorThick + 0.002,
        innerEdgeX,
        doorCY,
        cfg.doorZ,
        aluminumMat
      );
      doorMeshes.push(innerTrim);

      // Top & bottom slim aluminum door edge trims
      addBox(
        doorGroup,
        `hasvik_top_trim_${cfg.side}`,
        panelW,
        capTrimH,
        doorThick + 0.002,
        panelCenterX,
        doorTopY - capTrimH / 2,
        cfg.doorZ,
        aluminumMat
      );
      addBox(
        doorGroup,
        `hasvik_bottom_trim_${cfg.side}`,
        panelW,
        capTrimH,
        doorThick + 0.002,
        panelCenterX,
        doorBottomY + capTrimH / 2,
        cfg.doorZ,
        aluminumMat
      );

      // Soft-close brush/bumper strip along outer edge
      addBox(
        doorGroup,
        `hasvik_bumper_${cfg.side}`,
        0.003,
        doorH - 0.04,
        0.004,
        cfg.closedCenterX + outerEdgeSign * (doorW / 2 - 0.0015),
        doorCY,
        cfg.doorZ - doorThick / 2 - 0.001,
        bumperMat
      );

      // Stationary invisible doorway trigger for hover-to-open & click-to-pin
      const trigger = new THREE.Mesh(
        new THREE.BoxGeometry(cfg.triggerW, doorH, doorZoneDepth),
        triggerMat
      );
      trigger.name = `trigger_${cfg.subId}`;
      trigger.userData.isInteractiveTrigger = true;
      trigger.position.set(cfg.triggerCenterX, doorCY, carcassFrontZ + doorZoneDepth / 2);
      group.add(trigger);

      registerInteractiveDoor?.({
        subId: cfg.subId,
        pivots: [],
        slides: [
          {
            group: doorGroup,
            axis: 'x',
            closedPos: 0,
            openPos: cfg.slideDeltaX,
            currentPos: 0,
          },
        ],
        triggerMeshes: [trigger, ...doorMeshes],
      });
    };

    // Left HASVIK door (front track, slides right to open left bay)
    buildHasvikDoor({
      subId: 'door_left',
      side: 'left',
      closedCenterX: -halfW + doorW / 2, // -0.493 m
      doorZ: frontDoorZ,
      slideDeltaX: +slideTravel,
      triggerCenterX: -halfW / 2,        // -0.500 m
      triggerW: halfW - 0.015,           // 0.985 m
    });

    // Right HASVIK door (rear track, slides left to open right bay)
    buildHasvikDoor({
      subId: 'door_right',
      side: 'right',
      closedCenterX: halfW - doorW / 2,  // +0.493 m
      doorZ: rearDoorZ,
      slideDeltaX: -slideTravel,
      triggerCenterX: +halfW / 2,        // +0.500 m
      triggerW: halfW - 0.015,           // 0.985 m
    });

    return group;
  },
};
