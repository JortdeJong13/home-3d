import * as THREE from 'three';
import { AssetPrefabDefinition } from '../assetTypes';
import { cm } from '../../model/units';

const MIRROR_TEX_SIZE = 256;
let cachedMirrorGlassTex: THREE.DataTexture | null = null;

/**
 * Generates (and caches) a crisp, subtle cool-silver studio glass sheen texture so frameless
 * bathroom mirrors read unmistakably as reflective architectural glass under soft diorama
 * hemisphere lighting (without turning black in the absence of a dark environment cubemap).
 */
function getMirrorGlassTexture(): THREE.DataTexture {
  if (cachedMirrorGlassTex) return cachedMirrorGlassTex;

  const data = new Uint8Array(MIRROR_TEX_SIZE * MIRROR_TEX_SIZE * 4);
  for (let py = 0; py < MIRROR_TEX_SIZE; py++) {
    const v = py / (MIRROR_TEX_SIZE - 1); // 0 bottom -> 1 top
    for (let px = 0; px < MIRROR_TEX_SIZE; px++) {
      const u = px / (MIRROR_TEX_SIZE - 1);

      // Calm cool architectural silver-grey vertical gradient matching Maxaro photo
      let lum = 136 + v * 16 - Math.abs(u - 0.5) * 6;

      // Two whisper-soft diagonal studio reflection bands across the glass
      const diag1 = Math.abs(u * 0.85 + v * 0.65 - 0.96);
      const sheen1 = Math.exp(-Math.pow(diag1 / 0.095, 2)) * 18;
      const diag2 = Math.abs(u * 0.85 + v * 0.65 - 0.62);
      const sheen2 = Math.exp(-Math.pow(diag2 / 0.048, 2)) * 9;

      lum = Math.min(220, Math.max(105, lum + sheen1 + sheen2));

      // Subtle cool-silver mirror tint (slight blue-green silvered glass undertone)
      const idx = (py * MIRROR_TEX_SIZE + px) * 4;
      data[idx] = Math.round(lum * 0.97);
      data[idx + 1] = Math.round(lum * 0.99);
      data[idx + 2] = Math.round(lum * 1.01);
      data[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, MIRROR_TEX_SIZE, MIRROR_TEX_SIZE, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  cachedMirrorGlassTex = tex;
  return tex;
}

/**
 * Builds a flat-bottom semicircular arch 2D shape centered in X:
 * - X spans [-halfW, +halfW]
 * - Y spans [yBottom, yBottom + totalH], with semicircular arch of radius = halfW at top.
 */
function createArchShape(width: number, height: number, yBottom = 0): THREE.Shape {
  const r = width / 2;
  const archCenterY = yBottom + height - r;
  const shape = new THREE.Shape();
  shape.moveTo(-r, yBottom);
  shape.lineTo(r, yBottom);
  shape.lineTo(r, archCenterY);
  shape.absarc(0, archCenterY, r, 0, Math.PI, false);
  shape.lineTo(-r, yBottom);
  shape.closePath();
  return shape;
}

function createArchHolePath(width: number, height: number, yBottom = 0): THREE.Path {
  const r = width / 2;
  const archCenterY = yBottom + height - r;
  const path = new THREE.Path();
  path.moveTo(-r, yBottom);
  path.lineTo(r, yBottom);
  path.lineTo(r, archCenterY);
  path.absarc(0, archCenterY, r, 0, Math.PI, false);
  path.lineTo(-r, yBottom);
  path.closePath();
  return path;
}

/**
 * Normalizes UV coordinates on an arch geometry into [0, 1] × [0, 1] across width × height.
 */
function applyNormalizedArchUVs(
  geo: THREE.BufferGeometry,
  width: number,
  height: number
): void {
  const pos = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');
  if (!pos || !uv) return;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, (pos.getX(i) + width / 2) / width, pos.getY(i) / height);
  }
  uv.needsUpdate = true;
}

/**
 * Maxaro Arvolo LED Arch Bathroom Mirror (`M21-0400-83080`, 40 × 75 × 5 cm)
 *
 * Modeled faithfully after the finalized Maxaro Arvolo arch mirror with heating & indirect LED halo:
 * - Silhouette: 40.0 cm wide × 75.0 cm tall flat-bottom semicircular arch (R = 20.0 cm)
 * - Depth: 5.0 cm total wall projection (recessed 4.35 cm rear chassis + indirect warm LED halo
 *   ring + 6.5 mm frameless beveled silvered mirror glass)
 * - Warm 2800K backlit LED glow: recessed solid diffuser ring + soft feathered wall-wash glow
 *   shader that casts a subtle warm halo onto the tiled wall in Day mode and brightens in Night mode
 * - Signature Arvolo minimalist square backlit touch switch near the bottom center
 *
 * Local coordinate system (40.0 × 5.0 × 75.0 cm, placed at elevationOffsetY = 1.20 m):
 * - X spans [-0.200, +0.200 m]
 * - Y spans [0.000, +0.750 m] (bottom flat edge at Y = 0, arch apex at Y = 0.750 m)
 * - Z spans [-0.025, +0.025 m] (rear chassis flush on tiled wall at -0.025 m, mirror face at +0.025 m)
 */
export const maxaroArvoloMirrorPrefab: AssetPrefabDefinition = {
  prefabId: 'maxaro_arvolo_mirror_40x75',
  defaultLabel: 'Maxaro Arvolo Badkamerspiegel met LED Boog (40 × 75 cm)',
  defaultDimensions: {
    width: cm(40.0, 'user_supplied', 'Maxaro Arvolo M21-0400-83080 boogspiegel breedte 40.0 cm'),
    depth: cm(5.0, 'user_supplied', 'Maxaro Arvolo M21-0400-83080 totale diepte incl. LED-chassis 5.0 cm'),
    height: cm(75.0, 'user_supplied', 'Maxaro Arvolo M21-0400-83080 boogspiegel hoogte 75.0 cm'),
  },
  build3D: ({ width, depth, height, registerNightShader }) => {
    const group = new THREE.Group();
    const mirrorTex = getMirrorGlassTexture();

    const halfD = depth / 2; // 0.025 m

    // --- Materials ---
    const housingMat = new THREE.MeshStandardMaterial({
      color: '#e7e4de',
      roughness: 0.85,
      metalness: 0.04,
    });
    const ledDiffuserMat = new THREE.MeshStandardMaterial({
      color: '#fff3da',
      emissive: '#ffcf86',
      emissiveIntensity: 0.65,
      roughness: 0.36,
      metalness: 0.0,
    });
    const mirrorBackingMat = new THREE.MeshStandardMaterial({
      color: '#5a5f64',
      roughness: 0.52,
      metalness: 0.22,
    });
    const mirrorGlassMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: mirrorTex,
      roughness: 0.22,
      metalness: 0.30,
    });
    const touchSwitchMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#fff6e6',
      emissiveIntensity: 0.68,
      roughness: 0.28,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });

    // =========================================================================
    // 1. RECESSED REAR MOUNTING HOUSING / LED CHASSIS (Z: -0.025 .. +0.0185 m)
    // =========================================================================
    const housingInset = 0.024;
    const housingDepth = depth - 0.0065; // 4.35 cm deep
    const housingShape = createArchShape(
      width - 2 * housingInset,
      height - 2 * housingInset,
      housingInset
    );
    const housingGeo = new THREE.ExtrudeGeometry(housingShape, {
      depth: housingDepth,
      bevelEnabled: false,
      curveSegments: 32,
    });
    housingGeo.translate(0, 0, -halfD);
    housingGeo.computeVertexNormals();

    const housingMesh = new THREE.Mesh(housingGeo, housingMat);
    housingMesh.name = 'arvolo_rear_housing';
    group.add(housingMesh);

    // =========================================================================
    // 2. WARM INDIRECT LED DIFFUSER RING BEHIND MIRROR EDGE (Z: +0.005 .. +0.0185)
    // =========================================================================
    const ledOuterInset = 0.004;
    const ledRingShape = createArchShape(
      width - 2 * ledOuterInset,
      height - 2 * ledOuterInset,
      ledOuterInset
    );
    ledRingShape.holes.push(
      createArchHolePath(width - 2 * housingInset, height - 2 * housingInset, housingInset)
    );
    const ledRingDepth = 0.0135;
    const ledRingGeo = new THREE.ExtrudeGeometry(ledRingShape, {
      depth: ledRingDepth,
      bevelEnabled: false,
      curveSegments: 32,
    });
    ledRingGeo.translate(0, 0, -halfD + housingDepth - ledRingDepth);
    ledRingGeo.computeVertexNormals();

    const ledRingMesh = new THREE.Mesh(ledRingGeo, ledDiffuserMat);
    ledRingMesh.name = 'arvolo_led_diffuser_ring';
    group.add(ledRingMesh);

    // =========================================================================
    // 3. FRAMELESS BEVELED ARCH MIRROR GLASS (Z: +0.0185 .. +0.0250 m)
    // =========================================================================
    // 3a. Thin dark-silver edge backing (1.5 mm) creating the crisp frameless glass perimeter line
    const backingDepth = 0.0015;
    const backingGeo = new THREE.ExtrudeGeometry(createArchShape(width, height, 0), {
      depth: backingDepth,
      bevelEnabled: false,
      curveSegments: 40,
    });
    backingGeo.translate(0, 0, halfD - 0.0065);
    backingGeo.computeVertexNormals();
    const backingMesh = new THREE.Mesh(backingGeo, mirrorBackingMat);
    backingMesh.name = 'arvolo_glass_backing';
    group.add(backingMesh);

    // 3b. Beveled cool-silver mirror plate (5.0 mm, normalized to exact width × height × 0.005 m)
    const glassThick = 0.005;
    const bevel = 0.0008;
    const glassShape = createArchShape(width - 2 * bevel, height - 2 * bevel, bevel);
    const glassGeo = new THREE.ExtrudeGeometry(glassShape, {
      depth: glassThick - 2 * bevel,
      bevelEnabled: true,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 2,
      curveSegments: 40,
    });
    glassGeo.computeBoundingBox();
    const gbb = glassGeo.boundingBox!;
    glassGeo.translate(-(gbb.min.x + gbb.max.x) / 2, -gbb.min.y, -gbb.min.z);
    glassGeo.computeBoundingBox();
    const gbb2 = glassGeo.boundingBox!;
    glassGeo.scale(
      width / (gbb2.max.x - gbb2.min.x),
      height / (gbb2.max.y - gbb2.min.y),
      glassThick / (gbb2.max.z - gbb2.min.z)
    );
    glassGeo.translate(0, 0, halfD - glassThick);
    applyNormalizedArchUVs(glassGeo, width, height);
    glassGeo.computeVertexNormals();

    const glassMesh = new THREE.Mesh(glassGeo, mirrorGlassMat);
    glassMesh.name = 'arvolo_mirror_glass';
    group.add(glassMesh);

    // =========================================================================
    // 4. MINIMALIST BACKLIT SQUARE TOUCH-SWITCH ICON (bottom center per photo)
    // =========================================================================
    const btnOuter = 0.013; // 1.3 × 1.3 cm crisp square icon
    const btnInner = 0.009;
    const btnY = 0.088; // 8.8 cm above bottom edge of mirror
    const btnShape = new THREE.Shape();
    btnShape.moveTo(-btnOuter / 2, -btnOuter / 2);
    btnShape.lineTo(btnOuter / 2, -btnOuter / 2);
    btnShape.lineTo(btnOuter / 2, btnOuter / 2);
    btnShape.lineTo(-btnOuter / 2, btnOuter / 2);
    btnShape.closePath();

    const btnHole = new THREE.Path();
    btnHole.moveTo(-btnInner / 2, -btnInner / 2);
    btnHole.lineTo(-btnInner / 2, btnInner / 2);
    btnHole.lineTo(btnInner / 2, btnInner / 2);
    btnHole.lineTo(btnInner / 2, -btnInner / 2);
    btnHole.closePath();
    btnShape.holes.push(btnHole);

    const btnGeo = new THREE.ShapeGeometry(btnShape);
    const btnMesh = new THREE.Mesh(btnGeo, touchSwitchMat);
    btnMesh.name = 'arvolo_touch_switch';
    btnMesh.position.set(0, btnY, halfD - 0.0001);
    group.add(btnMesh);

    // =========================================================================
    // 5. SOFT FEATHERED WARM BACKLIT WALL-WASH HALO (Day + Night Shader)
    //    Mounted only in the main house scene (when registerNightShader is given)
    //    with userData.isLightBeam = true so physical bounding boxes stay exact.
    // =========================================================================
    if (registerNightShader) {
      const haloPad = 0.056; // 5.6 cm soft radial wall glow around the entire arch
      const planeW = width + 2 * haloPad;
      const planeH = height + 2 * haloPad;
      const haloGeo = new THREE.PlaneGeometry(planeW, planeH);
      const haloMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.NormalBlending,
        side: THREE.FrontSide,
        uniforms: {
          uHalfW: { value: width / 2 },
          uArchCenterY: { value: height - width / 2 },
          uPlaneW: { value: planeW },
          uPlaneH: { value: planeH },
          uPad: { value: haloPad },
          uNightStrength: { value: 0.0 },
        },
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uHalfW;
          uniform float uArchCenterY;
          uniform float uPlaneW;
          uniform float uPlaneH;
          uniform float uPad;
          uniform float uNightStrength;
          varying vec2 vUv;

          float sdArch(vec2 p, float r, float archY) {
            vec2 q = abs(vec2(p.x, p.y - archY * 0.5)) - vec2(r, archY * 0.5);
            float dRect = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
            float dCirc = length(vec2(p.x, p.y - archY)) - r;
            return min(dRect, dCirc);
          }

          void main() {
            // Reconstruct mirror-local (x, y) in metres
            vec2 p = vec2((vUv.x - 0.5) * uPlaneW, vUv.y * uPlaneH - uPad);
            float d = sdArch(p, uHalfW, uArchCenterY);

            // Soft backlit halo emerging right behind the mirror rim and feathering smoothly onto tiles
            float innerMask = smoothstep(-0.014, 0.002, d);
            float outerFade = pow(clamp(1.0 - max(d, 0.0) / uPad, 0.0, 1.0), 2.15);
            float halo = innerMask * outerFade;
            if (halo < 0.004) discard;

            // Warm 2800K cream-amber wall wash: subtle in Day (matching photo), cozy luminous in Night
            vec3 dayCol = vec3(1.0, 0.87, 0.66);
            vec3 nightCol = vec3(1.0, 0.80, 0.48);
            vec3 col = mix(dayCol, nightCol, uNightStrength);
            float peakAlpha = mix(0.42, 0.86, uNightStrength);
            gl_FragColor = vec4(col, halo * peakAlpha);
          }
        `,
      });

      const haloMesh = new THREE.Mesh(haloGeo, haloMat);
      haloMesh.name = 'arvolo_led_wall_halo';
      haloMesh.position.set(0, height / 2, -halfD + 0.002);
      haloMesh.renderOrder = 3;
      haloMesh.userData.isLightBeam = true;
      group.add(haloMesh);
      registerNightShader(haloMat);
    }

    return group;
  },
};
