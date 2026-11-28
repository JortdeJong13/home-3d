import * as THREE from 'three';
import { AssetPrefabDefinition } from '../assetTypes';
import { cm } from '../../model/units';

/**
 * Architectural Outdoor Uplight Spotlight ("Tuinspot / Prikspot")
 * Compact matte-anthracite adjustable uplight on a ground collar & U-yoke bracket,
 * tilted upward (~68° elevation / 22° forward toward +Z) to wash facades, bolbomen
 * canopies, and flowering borders with warm upward light in Night mode.
 *
 * When instantiated inside the main house scene (where `registerNightLight` /
 * `registerNightShader` are provided), it also mounts a coaxial Three.js SpotLight
 * and a velvety soft Night-only volumetric upward beam cone.
 */
export const gardenUplightSpotPrefab: AssetPrefabDefinition = {
  prefabId: 'garden_uplight_spot',
  defaultLabel: 'Tuinspot Opwaarts (Grondspot / Prikspot)',
  defaultDimensions: {
    width: cm(10, 'user_supplied', 'Garden uplight spotlight yoke & thumb-screw width 10 cm'),
    depth: cm(12, 'user_supplied', 'Garden uplight spotlight tilted housing depth 12 cm'),
    height: cm(18, 'user_supplied', 'Garden uplight spotlight total height 18 cm'),
  },
  build3D: ({ getMat, registerNightLight, registerNightShader }) => {
    const group = new THREE.Group();

    const bodyMat = new THREE.MeshStandardMaterial({
      color: '#262a31',
      roughness: 0.70,
      metalness: 0.28,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: '#3c424d',
      roughness: 0.50,
      metalness: 0.42,
    });
    const snootMat = new THREE.MeshStandardMaterial({
      color: '#1e2228',
      roughness: 0.78,
      metalness: 0.22,
      side: THREE.DoubleSide,
    });
    const glowMat = getMat('garden_lamp_glow');

    // 1. Ground spike collar / base disc resting flush at Y = 0
    const baseH = 0.014;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.036, baseH, 16), bodyMat);
    base.position.y = baseH / 2;
    group.add(base);

    // Slim vertical mounting stem
    const stemH = 0.034;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.009, stemH, 12), bodyMat);
    stem.position.y = baseH + stemH / 2;
    group.add(stem);

    // 2. U-shaped swivel yoke bracket ("beugel") with side thumb-screws
    const yokeBaseY = baseH + stemH; // 0.048 m
    const yokeCrossH = 0.008;
    const yokeSpanX = 0.086;
    const yokeDepthZ = 0.016;
    const yokeCross = new THREE.Mesh(new THREE.BoxGeometry(yokeSpanX, yokeCrossH, yokeDepthZ), bodyMat);
    yokeCross.position.y = yokeBaseY + yokeCrossH / 2;
    group.add(yokeCross);

    const armH = 0.056;
    const armThick = 0.007;
    const armY = yokeBaseY + yokeCrossH + armH / 2;
    const pivotY = 0.104;
    for (const sx of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(armThick, armH, yokeDepthZ), bodyMat);
      arm.position.set(sx * (yokeSpanX / 2 - armThick / 2), armY, 0);
      group.add(arm);

      // Metallic adjustment thumb-screw knob
      const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.009, 12), trimMat);
      knob.rotation.z = Math.PI / 2;
      knob.position.set(sx * (yokeSpanX / 2 + 0.0025), pivotY, 0);
      group.add(knob);
    }

    // 3. Tilted cylindrical spotlight housing ("spotkop")
    // Tilted 22° from vertical toward +Z (shining up at 68° elevation toward facade/tree/hedge)
    const headGroup = new THREE.Group();
    headGroup.position.set(0, pivotY, 0);
    headGroup.rotation.x = THREE.MathUtils.degToRad(22);
    group.add(headGroup);

    // Rear heat-sink cap with two subtle cooling fin rings
    const rearCap = new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.027, 0.016, 18), bodyMat);
    rearCap.position.y = -0.036;
    headGroup.add(rearCap);

    for (const finY of [-0.031, -0.022]) {
      const fin = new THREE.Mesh(new THREE.CylinderGeometry(0.0335, 0.0335, 0.003, 18), trimMat);
      fin.position.y = finY;
      headGroup.add(fin);
    }

    // Main cylindrical body
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.062, 20), bodyMat);
    body.position.y = 0.003;
    headGroup.add(body);

    // Metallic front bezel trim ring
    const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.0345, 0.033, 0.008, 20), trimMat);
    bezel.position.y = 0.038;
    headGroup.add(bezel);

    // Recessed warm LED diffuser lens (glows warmly in Night mode via shared garden_lamp_glow)
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.0275, 0.0275, 0.005, 18), glowMat);
    lens.position.y = 0.0375;
    headGroup.add(lens);

    // Subtle open glare-shield snoot / hood around the lens
    const snootH = 0.022;
    const snoot = new THREE.Mesh(new THREE.CylinderGeometry(0.0345, 0.0345, snootH, 20, 1, true), snootMat);
    snoot.position.y = 0.042 + snootH / 2;
    headGroup.add(snoot);

    // 4. Night-mode real coaxial SpotLight + soft volumetric upward beam cone
    if (registerNightLight) {
      const spot = new THREE.SpotLight('#ffd28e', 0, 4.6, Math.PI / 4.2, 0.68, 1.55);
      spot.position.set(0, 0.048, 0);
      spot.castShadow = false;
      spot.userData = { maxNightIntensity: 3.8 };
      spot.target.position.set(0, 2.4, 0);
      headGroup.add(spot);
      headGroup.add(spot.target);
      registerNightLight(spot);
    }

    if (registerNightShader) {
      const beamH = 1.35;
      const beamGeo = new THREE.CylinderGeometry(0.42, 0.028, beamH, 24, 1, true);
      const beamMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        uniforms: {
          uColor: { value: new THREE.Color('#ffd48a') },
          uNightStrength: { value: 0.0 },
        },
        vertexShader: `
          varying vec2 vUv;
          varying vec3 vViewNormal;
          varying vec3 vViewDir;
          void main() {
            vUv = uv;
            vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
            vViewNormal = normalize(normalMatrix * normal);
            vViewDir = normalize(-mvPos.xyz);
            gl_Position = projectionMatrix * mvPos;
          }
        `,
        fragmentShader: `
          uniform vec3 uColor;
          uniform float uNightStrength;
          varying vec2 vUv;
          varying vec3 vViewNormal;
          varying vec3 vViewDir;
          void main() {
            if (uNightStrength < 0.005) discard;
            // vUv.y = 0 at lens (bottom), 1 at top of upward cone
            float baseSoft = smoothstep(0.0, 0.06, vUv.y);
            float heightFade = pow(clamp(1.0 - vUv.y, 0.0, 1.0), 1.9);
            float edgeFade = pow(abs(dot(normalize(vViewNormal), normalize(vViewDir))), 1.5);
            float alpha = uNightStrength * 0.22 * baseSoft * heightFade * edgeFade;
            gl_FragColor = vec4(uColor, alpha);
          }
        `,
      });
      const beamMesh = new THREE.Mesh(beamGeo, beamMat);
      beamMesh.position.y = 0.040 + beamH / 2;
      beamMesh.renderOrder = 4;
      beamMesh.userData.isLightBeam = true;
      headGroup.add(beamMesh);
      registerNightShader(beamMat);
    }

    return group;
  },
};
