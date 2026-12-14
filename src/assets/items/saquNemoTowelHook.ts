import * as THREE from 'three';
import { AssetPrefabDefinition } from '../assetTypes';
import { cm } from '../../model/units';
import { createBrushedCopperMaterials } from './brushedCopperMaterial';

/**
 * Saqu Nemo Brushed Copper Round Wall Towel Hook (Ø 5.5 × 4.0 cm)
 *
 * Minimalist cylindrical PVD brushed-copper wall peg sharing the exact satin brushed-copper
 * material system (`brushedCopperMaterial.ts`) with the Fortifura Calvi shower set,
 * Saqu Modulo shower screen, and Maxaro Radius faucets.
 *
 * Local coordinate system (5.5 × 4.0 × 5.5 cm):
 * - X spans [-0.0275, +0.0275 m] (Ø 5.5 cm wall rosette)
 * - Y spans [0.000, +0.055 m] (horizontal axis at Y = 0.0275 m)
 * - Z spans [-0.020, +0.020 m] (rosette back flush on tiled wall at -0.020 m, flat cap front at +0.020 m)
 */
export const saquNemoTowelHookPrefab: AssetPrefabDefinition = {
  prefabId: 'saqu_nemo_towel_hook_copper',
  defaultLabel: 'Saqu Nemo Handdoekhaak Geborsteld Koper (Ø 5,5 × 4 cm)',
  defaultDimensions: {
    width: cm(5.5, 'user_supplied', 'Saqu Nemo ronde handdoekhaak diameter Ø 5.5 cm'),
    depth: cm(4.0, 'user_supplied', 'Saqu Nemo handdoekhaak totale diepte vanaf wand 4.0 cm'),
    height: cm(5.5, 'user_supplied', 'Saqu Nemo ronde handdoekhaak diameter Ø 5.5 cm'),
  },
  build3D: ({ width, depth, height }) => {
    const group = new THREE.Group();
    const { primary: copperMat, accent: copperAccentMat, seam: copperSeamMat } =
      createBrushedCopperMaterials();

    const baseR = Math.min(width, height) / 2; // 0.0275 m (Ø 5.5 cm)
    const centerY = height / 2;                // 0.0275 m
    const zWall = -depth / 2;                  // -0.020 m

    // 1. Flush cylindrical wall rosette (Ø 5.5 cm × 0.6 cm) with delicate chamfered rim
    const rosetteT = 0.006;
    const rosetteGeo = new THREE.CylinderGeometry(baseR * 0.96, baseR, rosetteT, 28);
    rosetteGeo.rotateX(Math.PI / 2);
    const rosette = new THREE.Mesh(rosetteGeo, copperMat);
    rosette.name = 'saqu_nemo_wall_rosette';
    rosette.position.set(0, centerY, zWall + rosetteT / 2);
    group.add(rosette);

    // Subtle recessed dark-copper hairline shadow collar
    const seamT = 0.0012;
    const seamGeo = new THREE.CylinderGeometry(baseR * 0.49, baseR * 0.49, seamT, 22);
    seamGeo.rotateX(Math.PI / 2);
    const seam = new THREE.Mesh(seamGeo, copperSeamMat);
    seam.name = 'saqu_nemo_collar_seam';
    seam.position.set(0, centerY, zWall + rosetteT + seamT / 2);
    group.add(seam);

    // 2. Recessed cylindrical towel-loop stem (Ø 2.5 cm × 2.18 cm)
    const neckR = 0.0125;
    const headT = 0.011;
    const neckLen = Math.max(0.008, depth - rosetteT - seamT - headT);
    const neckGeo = new THREE.CylinderGeometry(neckR, neckR, neckLen, 24);
    neckGeo.rotateX(Math.PI / 2);
    const neck = new THREE.Mesh(neckGeo, copperAccentMat);
    neck.name = 'saqu_nemo_neck';
    neck.position.set(0, centerY, zWall + rosetteT + seamT + neckLen / 2);
    group.add(neck);

    // 3. Minimalist cylindrical front peg cap (Ø 3.4 cm × 1.1 cm) hitting exact Z = +depth/2
    const headR = 0.017;
    const headBevelT = 0.0015;
    const headBodyT = headT - headBevelT;
    const headStartZ = depth / 2 - headT;

    const headBodyGeo = new THREE.CylinderGeometry(headR, headR, headBodyT, 28);
    headBodyGeo.rotateX(Math.PI / 2);
    const headBody = new THREE.Mesh(headBodyGeo, copperMat);
    headBody.name = 'saqu_nemo_head';
    headBody.position.set(0, centerY, headStartZ + headBodyT / 2);
    group.add(headBody);

    const headFrontBevelGeo = new THREE.CylinderGeometry(headR * 0.93, headR, headBevelT, 28);
    headFrontBevelGeo.rotateX(Math.PI / 2);
    const headFront = new THREE.Mesh(headFrontBevelGeo, copperMat);
    headFront.name = 'saqu_nemo_head_face';
    headFront.position.set(0, centerY, depth / 2 - headBevelT / 2);
    group.add(headFront);

    return group;
  },
};
