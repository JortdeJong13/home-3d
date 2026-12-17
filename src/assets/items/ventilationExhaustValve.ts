import * as THREE from 'three';
import { AssetPrefabDefinition } from '../assetTypes';
import { cm } from '../../model/units';

/**
 * Circular White Mechanical Exhaust Ventilation Valve (Afzuigventiel Ø 125 mm)
 *
 * Designed per Technische omschrijving §20 (Balansventilatie / WTW),
 * Verkooptekening VK-06, Tekening woonwensen 55.1, and the user's reference photo:
 * - Sculptural flared circular white outer collar (Ø 16.4 cm) curving smoothly
 *   inward into a deep recessed annular air-extraction throat.
 * - Centered circular white adjustable valve disc (regelconus, Ø 10.6 cm) with
 *   softly rounded front rim and dark recessed annular air gap all around.
 * - Mounted flush on wall (back at Z = -depth / 2, front facing +Z).
 *
 * Exact Canonical Bounding Box (16.4 × 3.0 × 16.4 cm):
 * - X spans [-0.082, +0.082 m] (Ø 16.4 cm outer flange)
 * - Y spans [ 0.000, +0.164 m] (axis at Y = +0.082 m)
 * - Z spans [-0.015, +0.015 m] (back flush on wall at -0.015 m, front rim at +0.015 m)
 */
export const ventilationExhaustValvePrefab: AssetPrefabDefinition = {
  prefabId: 'ventilation_exhaust_valve',
  defaultLabel: 'Afzuigventiel Rond Wit (WTW · Ø 125 / 164 mm)',
  defaultDimensions: {
    width: cm(16.4, 'user_supplied', 'Standaard rond wit Ø 125 mm afzuigventiel (buitendiameter flens 16.4 cm)'),
    depth: cm(3.0, 'user_supplied', 'Zichtbare opbouwdiepte afzuigventiel voor de wand (3.0 cm)'),
    height: cm(16.4, 'user_supplied', 'Standaard rond wit Ø 125 mm afzuigventiel (buitendiameter flens 16.4 cm)'),
  },
  build3D: ({ width, depth, height }) => {
    const group = new THREE.Group();

    // Smooth satin-matte white powder-coated steel/ABS matching reference photo & diorama aesthetic
    const valveWhiteMat = new THREE.MeshStandardMaterial({
      color: '#f5f4f0',
      roughness: 0.44,
      metalness: 0.03,
    });
    const innerConeWhiteMat = new THREE.MeshStandardMaterial({
      color: '#f2f1ed',
      roughness: 0.46,
      metalness: 0.03,
    });
    const ductShadowMat = new THREE.MeshStandardMaterial({
      color: '#2d3035',
      roughness: 0.92,
      metalness: 0.02,
    });

    const outerR = Math.min(width, height) / 2; // 0.082 m (Ø 16.4 cm)
    const centerY = height / 2;                 // 0.082 m
    const zWall = -depth / 2;                   // -0.015 m
    const zFront = depth / 2;                   // +0.015 m

    // =========================================================================
    // 1. OUTER FLARED COLLAR / BEZEL RING (LatheGeometry rotated to +Z axis)
    //    Lathe profile points are (radius, y_axis) where y_axis maps to +Z
    //    after rotateX(+PI/2): local (r, y_lathe) -> (x, y_center, y_lathe).
    // =========================================================================
    const throatR = outerR * 0.725; // ~5.95 cm radius (Ø 11.9 cm inner throat)
    const rimPeakR = outerR * 0.875;

    // Smooth curved toroidal-flange profile from wall contact -> rounded front crest -> recessed throat
    const collarProfile: THREE.Vector2[] = [
      new THREE.Vector2(outerR, zWall),
      new THREE.Vector2(outerR, zWall + depth * 0.14),
      new THREE.Vector2(outerR * 0.992, zWall + depth * 0.42),
      new THREE.Vector2(outerR * 0.968, zWall + depth * 0.72),
      new THREE.Vector2(outerR * 0.928, zWall + depth * 0.93),
      new THREE.Vector2(rimPeakR, zFront),                       // Exact front crest (+depth/2)
      new THREE.Vector2(outerR * 0.822, zWall + depth * 0.96),
      new THREE.Vector2(outerR * 0.774, zWall + depth * 0.80),
      new THREE.Vector2(outerR * 0.742, zWall + depth * 0.50),
      new THREE.Vector2(throatR, zWall + depth * 0.16),
      new THREE.Vector2(throatR, zWall + 0.001),
    ];

    const collarGeo = new THREE.LatheGeometry(collarProfile, 48);
    collarGeo.rotateX(Math.PI / 2);
    collarGeo.computeVertexNormals();
    const collarMesh = new THREE.Mesh(collarGeo, valveWhiteMat);
    collarMesh.name = 'vent_valve_outer_collar';
    collarMesh.position.set(0, centerY, 0);
    group.add(collarMesh);

    // =========================================================================
    // 2. DARK RECESSED ANNULAR AIR-EXTRACTION CAVITY (behind center disc)
    // =========================================================================
    const cavityGeo = new THREE.CylinderGeometry(throatR + 0.001, throatR + 0.001, 0.004, 36);
    cavityGeo.rotateX(Math.PI / 2);
    const cavityMesh = new THREE.Mesh(cavityGeo, ductShadowMat);
    cavityMesh.name = 'vent_valve_duct_cavity';
    cavityMesh.position.set(0, centerY, zWall + 0.003);
    group.add(cavityMesh);

    // =========================================================================
    // 3. CENTRAL CIRCULAR VALVE DISC (REGELCONUS · Ø 10.6 cm)
    //    Slightly recessed (~2.5 mm) inside the outer collar crest with a clean
    //    ~7 mm annular air-extraction gap and softly domed/rounded front edge.
    // =========================================================================
    const discR = outerR * 0.642;         // ~5.26 cm radius (Ø 10.5 cm disc, ~6.8 mm radial air gap)
    const discFrontZ = zFront - 0.0025;   // Sits subtly inside the flared bezel crest
    const discRearZ = zWall + 0.006;

    const discProfile: THREE.Vector2[] = [
      new THREE.Vector2(0.0001, discRearZ),
      new THREE.Vector2(discR * 0.42, discRearZ),
      new THREE.Vector2(discR * 0.88, discRearZ + 0.005),
      new THREE.Vector2(discR, discFrontZ - 0.0075),
      new THREE.Vector2(discR * 0.992, discFrontZ - 0.0040),
      new THREE.Vector2(discR * 0.960, discFrontZ - 0.0012),
      new THREE.Vector2(discR * 0.900, discFrontZ),
      new THREE.Vector2(0.0001, discFrontZ + 0.0006), // Ultra-subtle soft crown
    ];

    const discGeo = new THREE.LatheGeometry(discProfile, 44);
    discGeo.rotateX(Math.PI / 2);
    discGeo.computeVertexNormals();
    const discMesh = new THREE.Mesh(discGeo, innerConeWhiteMat);
    discMesh.name = 'vent_valve_center_disc';
    discMesh.position.set(0, centerY, 0);
    group.add(discMesh);

    return group;
  },
};
