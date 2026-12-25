import * as THREE from 'three';
import { AssetPrefabDefinition } from '../assetTypes';
import { cm } from '../../model/units';

/**
 * Wall-Mounted Technical, Lighting, Entry & Facade Fixtures — Bouwnummer 55
 *
 * Designed to match the soft powdery matte RAL 9010 / architectural diorama style
 * of `wallOutlets.ts` and the Ooms Wonen / HomeDNA specifications:
 * 1. `room_thermostat_honeywell`  — Honeywell Round wireless dial thermostat (th, §19)
 * 2. `wtw_control_switch`         — Brink RF 3-position WTW switch in bathroom (mv, §20)
 * 3. `central_earth_point`        — Centraal aardpunt (CAP) in bathroom (VK-06 / Badkamer plan)
 * 4. `exterior_wall_lamp_front`   — Minimalist up/down exterior wall sconce at front door (a, §22.1)
 * 5. `interior_wall_lamp`         — Minimalist architectural interior wall lamp (Inloopkast u, Zolder o/p)
 * 6. `doorbell_push_button`       — Front entrance doorbell push button (§22.4, 55.1)
 * 7. `house_number_plaque`        — Architectural house number plaque "15" (§14.2)
 * 8. `facade_vent_grille`         — Louvered crawlspace & berging facade ventilation grille (§9 & §12)
 * 9. `exterior_temp_sensor`       — Weatherproof exterior temperature sensor / buitenvoeler (§19 & §20)
 *
 * Local coordinate convention (exact bounding box):
 * - X spans [-width / 2, +width / 2]
 * - Y spans [0, height]
 * - Z spans [-depth / 2, +depth / 2] (back flush on wall at -depth/2, front faces +Z)
 */

interface TechnicalPalette {
  ralWhite: THREE.MeshStandardMaterial;
  warmGrey: THREE.MeshStandardMaterial;
  bezelGrey: THREE.MeshStandardMaterial;
  lcdBg: THREE.MeshStandardMaterial;
  darkCharcoal: THREE.MeshStandardMaterial;
  satinSteel: THREE.MeshStandardMaterial;
  darkBronze: THREE.MeshStandardMaterial;
  ventGrilleFrame: THREE.MeshStandardMaterial;
  ventGrilleCavity: THREE.MeshStandardMaterial;
  ventGrilleSlat: THREE.MeshStandardMaterial;
  enamelDark: THREE.MeshStandardMaterial;
  frostedGlass: THREE.MeshStandardMaterial;
}

let cachedTechPalette: TechnicalPalette | null = null;

function getTechPalette(): TechnicalPalette {
  if (cachedTechPalette) return cachedTechPalette;
  cachedTechPalette = {
    ralWhite: new THREE.MeshStandardMaterial({
      color: '#f3f1ec',
      roughness: 0.85,
      metalness: 0.0,
    }),
    warmGrey: new THREE.MeshStandardMaterial({
      color: '#dfdcd4',
      roughness: 0.88,
      metalness: 0.0,
    }),
    bezelGrey: new THREE.MeshStandardMaterial({
      color: '#c7c3ba',
      roughness: 0.86,
      metalness: 0.02,
    }),
    lcdBg: new THREE.MeshStandardMaterial({
      color: '#b8c0b4', // Classic soft monochrome Honeywell LCD tint
      roughness: 0.72,
      metalness: 0.0,
    }),
    darkCharcoal: new THREE.MeshStandardMaterial({
      color: '#32353a',
      roughness: 0.84,
      metalness: 0.06,
    }),
    satinSteel: new THREE.MeshStandardMaterial({
      color: '#c4c9cf',
      roughness: 0.42,
      metalness: 0.50,
    }),
    darkBronze: new THREE.MeshStandardMaterial({
      color: '#3a3b3e',
      roughness: 0.78,
      metalness: 0.14,
    }),
    ventGrilleFrame: new THREE.MeshStandardMaterial({
      color: '#555b61', // Matte dark grey, softer than near-black
      roughness: 0.80,
      metalness: 0.04,
    }),
    ventGrilleCavity: new THREE.MeshStandardMaterial({
      color: '#41474d', // Keep the recessed opening darker to retain depth
      roughness: 0.86,
      metalness: 0.02,
    }),
    ventGrilleSlat: new THREE.MeshStandardMaterial({
      color: '#4d545a',
      roughness: 0.82,
      metalness: 0.04,
    }),
    enamelDark: new THREE.MeshStandardMaterial({
      color: '#2c3036',
      roughness: 0.62,
      metalness: 0.08,
    }),
    frostedGlass: new THREE.MeshStandardMaterial({
      color: '#f7f2e6',
      roughness: 0.50,
      metalness: 0.0,
    }),
  };
  return cachedTechPalette;
}

/**
 * Helper: creates a gentle night-activated warm glow shader material for lamps
 * (matches `gardenPathLight.ts` / `loungeLantern.ts` convention via `uNightFactor`).
 */
function createWarmNightGlowMaterial(dayHex: string, nightHex: string): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uNightFactor: { value: 0 },
      uDayColor: { value: new THREE.Color(dayHex) },
      uNightColor: { value: new THREE.Color(nightHex) },
    },
    vertexShader: `
      void main() {
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uNightFactor;
      uniform vec3 uDayColor;
      uniform vec3 uNightColor;
      void main() {
        vec3 col = mix(uDayColor, uNightColor, uNightFactor);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

// =============================================================================
// 1. HONEYWELL ROUND ROOM THERMOSTAT (`th` — Woonkamer & Slaapkamer 1 / Kantoor)
// =============================================================================
export const roomThermostatHoneywellPrefab: AssetPrefabDefinition = {
  prefabId: 'room_thermostat_honeywell',
  defaultLabel: 'Kamerthermostaat Honeywell Round (th)',
  defaultDimensions: {
    width: cm(8.2, 'verified_drawing', 'Honeywell Round diameter Ø 8.2 cm (HomeDNA referentiefoto & §19)'),
    depth: cm(2.8, 'verified_drawing', 'Honeywell Round opbouwdiepte 2.8 cm'),
    height: cm(8.2, 'verified_drawing', 'Honeywell Round diameter Ø 8.2 cm'),
  },

  build3D: ({ width, depth, height }) => {
    const group = new THREE.Group();
    const pal = getTechPalette();
    const r = Math.min(width, height) / 2;
    const cy = height / 2;
    const backZ = -depth / 2;

    // Wall backplate disc
    const baseT = depth * 0.25;
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(r * 0.90, r * 0.92, baseT, 28),
      pal.warmGrey
    );
    base.rotation.x = Math.PI / 2;
    base.position.set(0, cy, backZ + baseT / 2);
    group.add(base);

    // Main circular rotating matte-white Honeywell dial body (reaches exact ±r)
    const dialT = depth * 0.65;
    const dial = new THREE.Mesh(
      new THREE.CylinderGeometry(r, r * 0.98, dialT, 32),
      pal.ralWhite
    );
    dial.rotation.x = Math.PI / 2;
    dial.position.set(0, cy, backZ + baseT + dialT / 2);
    group.add(dial);

    // Subtle front beveled collar ring reaching exact +depth/2
    const rimT = depth - baseT - dialT;
    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(r * 0.88, r * 0.96, rimT, 32),
      pal.ralWhite
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.set(0, cy, depth / 2 - rimT / 2);
    group.add(rim);

    // Central circular monochrome LCD readout window
    const lcd = new THREE.Mesh(
      new THREE.CylinderGeometry(r * 0.56, r * 0.56, 0.002, 24),
      pal.lcdBg
    );
    lcd.rotation.x = Math.PI / 2;
    lcd.position.set(0, cy, depth / 2 - 0.0008);
    group.add(lcd);

    // Subtle dark hairline ring around LCD
    const lcdRing = new THREE.Mesh(
      new THREE.TorusGeometry(r * 0.57, 0.0014, 8, 28),
      pal.bezelGrey
    );
    lcdRing.position.set(0, cy, depth / 2 - 0.0006);
    group.add(lcdRing);

    return group;
  },
};

// =============================================================================
// 2. WTW VENTILATION CONTROL SWITCH (`mv` — Badkamer, §20)
// =============================================================================
export const wtwControlSwitchPrefab: AssetPrefabDefinition = {
  prefabId: 'wtw_control_switch',
  defaultLabel: 'WTW-Ventilatiebediening (mv · 3-standen RF)',
  defaultDimensions: {
    width: cm(8.2, 'verified_drawing', 'Standaard 8.2 × 8.2 cm schakelmateriaal afdekraam (RAL 9010)'),
    depth: cm(1.6, 'verified_drawing', 'Brink RF wandbediening diepte 1.6 cm (Technische omschrijving §20)'),
    height: cm(8.2, 'verified_drawing', 'Standaard 8.2 × 8.2 cm afdekraam'),
  },

  build3D: ({ width, depth, height }) => {
    const group = new THREE.Group();
    const pal = getTechPalette();
    const backZ = -depth / 2;

    // Outer RAL 9010 square frame
    const frameT = depth - 0.003;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(width, height, frameT), pal.ralWhite);
    frame.position.set(0, height / 2, backZ + frameT / 2);
    group.add(frame);

    // Inner recessed control pad (5.6 × 5.6 cm)
    const padZ = backZ + frameT;
    const padBorder = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.058, 0.0018), pal.bezelGrey);
    padBorder.position.set(0, height / 2, padZ + 0.0009);
    group.add(padBorder);

    const padFace = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.054, 0.0026), pal.ralWhite);
    padFace.position.set(0, height / 2, padZ + 0.0013);
    group.add(padFace);

    // 4 tactile ventilation-level button dots (1 · 2 · 3 · auto)
    const zFront = depth / 2;
    const dotGeo = new THREE.CylinderGeometry(0.0042, 0.0042, 0.0016, 12);
    dotGeo.rotateX(Math.PI / 2);
    for (const [dx, dy] of [
      [-0.013, 0.013],
      [0.013, 0.013],
      [-0.013, -0.013],
      [0.013, -0.013],
    ]) {
      const dot = new THREE.Mesh(dotGeo, pal.bezelGrey);
      dot.position.set(dx, height / 2 + dy, zFront - 0.0008);
      group.add(dot);
    }

    return group;
  },
};

// =============================================================================
// 3. CENTRAL EARTH POINT (`CAP` — Badkamer, VK-06 & Badkamer plan.html §4)
// =============================================================================
export const centralEarthPointPrefab: AssetPrefabDefinition = {
  prefabId: 'central_earth_point',
  defaultLabel: 'Centraal Aardpunt (CAP · Badkamer)',
  defaultDimensions: {
    width: cm(8.2, 'verified_drawing', 'Standaard 8.2 × 8.2 cm afdekplaat centraal aardpunt'),
    depth: cm(0.8, 'verified_drawing', 'Vlakke inbouw afdekplaat centraal aardpunt (0.8 cm)'),
    height: cm(8.2, 'verified_drawing', 'Standaard 8.2 × 8.2 cm afdekplaat'),
  },

  build3D: ({ width, depth, height }) => {
    const group = new THREE.Group();
    const pal = getTechPalette();
    const backZ = -depth / 2;

    // Clean flush satin-white/stainless cover plate
    const plateT = depth - 0.0015;
    const plate = new THREE.Mesh(new THREE.BoxGeometry(width, height, plateT), pal.ralWhite);
    plate.position.set(0, height / 2, backZ + plateT / 2);
    group.add(plate);

    // Central brushed stainless earth screw & subtle ground symbol bars
    const screw = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0038, 0.0038, 0.0015, 12),
      pal.satinSteel
    );
    screw.rotation.x = Math.PI / 2;
    screw.position.set(0, height / 2 + 0.012, depth / 2 - 0.00075);
    group.add(screw);

    // Subtle graphic earth symbol (vertical stem + 3 horizontal bars)
    const symZ = depth / 2 - 0.0006;
    const stem = new THREE.Mesh(new THREE.BoxGeometry(0.0018, 0.012, 0.0012), pal.bezelGrey);
    stem.position.set(0, height / 2 - 0.002, symZ);
    group.add(stem);
    for (const [w, dy] of [
      [0.018, -0.008],
      [0.012, -0.012],
      [0.006, -0.016],
    ]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(w, 0.0018, 0.0012), pal.bezelGrey);
      bar.position.set(0, height / 2 + dy, symZ);
      group.add(bar);
    }

    return group;
  },
};

// =============================================================================
// 4. EXTERIOR FRONT-DOOR WALL LAMP (`a` — 2.00 m+ naast voordeur, §22.1)
// =============================================================================
export const exteriorWallLampFrontPrefab: AssetPrefabDefinition = {
  prefabId: 'exterior_wall_lamp_front',
  defaultLabel: 'Buitenlamp Voordeur (a · 2,00 m+)',
  defaultDimensions: {
    width: cm(9.0, 'assumed', 'Minimalistische architectonische up/down buitenwandlamp (9 × 10.5 × 20 cm)'),
    depth: cm(10.5, 'assumed', 'Wanduitsteek buitenwandlamp naast voordeur (10.5 cm)'),
    height: cm(20.0, 'assumed', 'Hoogte buitenwandlamp (20 cm, hart op +2.00 m conform §22.1)'),
  },

  build3D: ({ width, depth, height, registerNightShader }) => {
    const group = new THREE.Group();
    const pal = getTechPalette();
    const backZ = -depth / 2;

    const glowMat = createWarmNightGlowMaterial('#e6dfd0', '#ffdc9e');
    registerNightShader?.(glowMat);

    // Slim mounting backplate flush against brick facade
    const mountD = 0.018;
    const mountPlate = new THREE.Mesh(
      new THREE.BoxGeometry(width * 0.84, height * 0.72, mountD),
      pal.darkBronze
    );
    mountPlate.position.set(0, height / 2, backZ + mountD / 2);
    group.add(mountPlate);

    // Main architectural rectangular lantern housing (reaches exact ±width/2, 0..height, +depth/2)
    const bodyD = depth - mountD - 0.008;
    const bodyZ = depth / 2 - bodyD / 2;
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(width, height - 0.012, bodyD),
      pal.darkBronze
    );
    body.position.set(0, height / 2, bodyZ);
    group.add(body);

    // Warm frosted up/down diffusers (top & bottom lenses)
    const lensW = width - 0.014;
    const lensD = bodyD - 0.014;
    const topLens = new THREE.Mesh(new THREE.BoxGeometry(lensW, 0.006, lensD), glowMat);
    topLens.position.set(0, height - 0.003, bodyZ);
    group.add(topLens);

    const botLens = new THREE.Mesh(new THREE.BoxGeometry(lensW, 0.006, lensD), glowMat);
    botLens.position.set(0, 0.003, bodyZ);
    group.add(botLens);

    // Subtle front vertical accent slit glowing softly at night
    const frontSlit = new THREE.Mesh(
      new THREE.BoxGeometry(0.010, height * 0.56, 0.003),
      glowMat
    );
    frontSlit.position.set(0, height / 2, depth / 2 - 0.001);
    group.add(frontSlit);

    return group;
  },
};

// =============================================================================
// 5. INTERIOR WALL LAMP (`u` Inloopkast & `o`/`p` Zolder wandarmaturen)
// =============================================================================
export const interiorWallLampPrefab: AssetPrefabDefinition = {
  prefabId: 'interior_wall_lamp',
  defaultLabel: 'Wandlamp / Wandlichtpunt (Mat Wit)',
  defaultDimensions: {
    width: cm(10.0, 'assumed', 'Minimalistisch rond/cilindrisch wandarmatuur (10 × 9.5 × 16 cm)'),
    depth: cm(9.5, 'assumed', 'Wanduitsteek wandarmatuur (9.5 cm)'),
    height: cm(16.0, 'assumed', 'Hoogte wandarmatuur (16 cm)'),
  },

  build3D: ({ width, depth, height, registerNightShader }) => {
    const group = new THREE.Group();
    const pal = getTechPalette();
    const backZ = -depth / 2;

    const glowMat = createWarmNightGlowMaterial('#f5f0e4', '#ffe1a8');
    registerNightShader?.(glowMat);

    // Matte-white circular wall canopy flush at backZ
    const canopyD = 0.022;
    const canopyR = width * 0.44;
    const canopy = new THREE.Mesh(
      new THREE.CylinderGeometry(canopyR, canopyR, canopyD, 22),
      pal.ralWhite
    );
    canopy.rotation.x = Math.PI / 2;
    canopy.position.set(0, height / 2, backZ + canopyD / 2);
    group.add(canopy);

    // Short horizontal arm connecting canopy to vertical cylindrical shade
    const shadeR = width / 2;
    // A circular 100 mm shade would extend through the 95 mm mounting
    // envelope. Leave space behind the diffuser for the canopy and arm.
    const shadeDepth = depth - canopyD - 0.006;
    const shadeZ = depth / 2 - shadeDepth / 2;
    const armLen = Math.max(0.01, shadeZ - (backZ + canopyD));
    const arm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.009, 0.009, armLen + 0.02, 12),
      pal.satinSteel
    );
    arm.rotation.x = Math.PI / 2;
    arm.position.set(0, height / 2, backZ + canopyD + armLen / 2);
    group.add(arm);

    // Clean vertical matte-white ceramic/plaster diffuser cylinder (exact 0..height, ±width/2, +depth/2)
    const shadeBody = new THREE.Mesh(
      new THREE.CylinderGeometry(shadeR, shadeR, height - 0.008, 24),
      pal.ralWhite
    );
    shadeBody.scale.z = shadeDepth / width;
    shadeBody.position.set(0, height / 2, shadeZ);
    group.add(shadeBody);

    // Warm frosted top & bottom glowing openings
    for (const ly of [0.002, height - 0.002]) {
      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(shadeR - 0.006, shadeR - 0.006, 0.004, 20),
        glowMat
      );
      cap.scale.z = shadeBody.scale.z;
      cap.position.set(0, ly, shadeZ);
      group.add(cap);
    }

    return group;
  },
};

// =============================================================================
// 6. FRONT-DOOR BELL PUSH BUTTON (`beldrukker` — 1.20 m+ naast voordeur, §22.4)
// =============================================================================
export const doorbellPushButtonPrefab: AssetPrefabDefinition = {
  prefabId: 'doorbell_push_button',
  defaultLabel: 'Deurbel / Beldrukker Voordeur (1,20 m+)',
  defaultDimensions: {
    width: cm(3.2, 'verified_drawing', 'Technische omschrijving §22.4 & 55.1: beldrukker naast voordeur (3.2 × 7.6 cm)'),
    depth: cm(1.6, 'verified_drawing', 'Opbouwdiepte beldrukker (1.6 cm)'),
    height: cm(7.6, 'verified_drawing', 'Hoogte beldrukker op ca. 1.20 m + vloer (7.6 cm)'),
  },

  build3D: ({ width, depth, height }) => {
    const group = new THREE.Group();
    const pal = getTechPalette();
    const backZ = -depth / 2;

    // Dark anthracite backing collar
    const baseD = depth * 0.55;
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(width, height, baseD),
      pal.darkCharcoal
    );
    base.position.set(0, height / 2, backZ + baseD / 2);
    group.add(base);

    // Brushed satin-steel vertical front plate
    const plateD = depth * 0.25;
    const plate = new THREE.Mesh(
      new THREE.BoxGeometry(width - 0.003, height - 0.003, plateD),
      pal.satinSteel
    );
    plate.position.set(0, height / 2, backZ + baseD + plateD / 2);
    group.add(plate);

    // Round tactile push button reaching exact +depth/2
    const btnD = depth - baseD - plateD;
    const btn = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0085, 0.009, btnD, 16),
      pal.ralWhite
    );
    btn.rotation.x = Math.PI / 2;
    btn.position.set(0, height / 2, depth / 2 - btnD / 2);
    group.add(btn);

    return group;
  },
};

// =============================================================================
// 7. ARCHITECTURAL HOUSE NUMBER PLAQUE ("15" — Scharwoude 15, §14.2)
// =============================================================================
export const houseNumberPlaquePrefab: AssetPrefabDefinition = {
  prefabId: 'house_number_plaque',
  defaultLabel: 'Huisnummerbordje 15 (Scharwoude 15)',
  defaultDimensions: {
    width: cm(12.0, 'verified_drawing', 'Technische omschrijving §14.2: geëmailleerd huisnummerbordje (12 × 12 cm)'),
    depth: cm(1.0, 'verified_drawing', 'Huisnummerbordje inclusief afstandhouders & reliëfcijfers (1.0 cm)'),
    height: cm(12.0, 'verified_drawing', 'Hoogte huisnummerbordje (12 cm)'),
  },

  build3D: ({ width, depth, height }) => {
    const group = new THREE.Group();
    const pal = getTechPalette();
    const backZ = -depth / 2;

    // Subtle standoff pins at back corners
    const pinD = 0.003;
    for (const sx of [-width * 0.38, width * 0.38]) {
      for (const sy of [height * 0.14, height * 0.86]) {
        const pin = new THREE.Mesh(
          new THREE.CylinderGeometry(0.003, 0.003, pinD, 10),
          pal.satinSteel
        );
        pin.rotation.x = Math.PI / 2;
        pin.position.set(sx, sy, backZ + pinD / 2);
        group.add(pin);
      }
    }

    // Dark matte-enamel square plaque
    const plateT = 0.005;
    const plateZ = backZ + pinD + plateT / 2;
    const plate = new THREE.Mesh(new THREE.BoxGeometry(width, height, plateT), pal.enamelDark);
    plate.position.set(0, height / 2, plateZ);
    group.add(plate);

    // Fine cream-white perimeter hairline border & raised "15" geometric digits (100% Node-safe 3D)
    const digitT = depth - pinD - plateT; // 0.002 m -> reaches exact +depth/2
    const digitZ = depth / 2 - digitT / 2;
    const addBar = (w: number, h: number, x: number, y: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, digitT), pal.ralWhite);
      m.position.set(x, y, digitZ);
      group.add(m);
    };

    // Subtle perimeter border frame (inset 8 mm)
    const bw = width - 0.016;
    const bh = height - 0.016;
    const bt = 0.0022;
    addBar(bw, bt, 0, height / 2 + bh / 2);
    addBar(bw, bt, 0, height / 2 - bh / 2);
    addBar(bt, bh, -bw / 2, height / 2);
    addBar(bt, bh, bw / 2, height / 2);

    // Crisp geometric "1" on left (-0.022 m)
    const st = 0.0075;
    const cy = height / 2;
    addBar(st, 0.056, -0.022, cy);
    addBar(0.013, st, -0.029, cy + 0.022);
    addBar(0.022, st, -0.022, cy - 0.0245);

    // Crisp geometric "5" on right (+0.020 m)
    const x5 = 0.020;
    const w5 = 0.030;
    addBar(w5, st, x5, cy + 0.0245);                 // Top bar
    addBar(st, 0.026, x5 - w5 / 2 + st / 2, cy + 0.012); // Upper-left stem
    addBar(w5, st, x5, cy + 0.001);                  // Middle bar
    addBar(st, 0.027, x5 + w5 / 2 - st / 2, cy - 0.012); // Lower-right stem
    addBar(w5, st, x5, cy - 0.0245);                 // Bottom bar

    return group;
  },
};

// =============================================================================
// 8. FACADE VENTILATION GRILLE (Kruipruimte & Berging gevelventilatie, §9 & §12)
// =============================================================================
export const facadeVentGrillePrefab: AssetPrefabDefinition = {
  prefabId: 'facade_vent_grille',
  defaultLabel: 'Gevelventilatierooster (Kruipruimte / Berging)',
  defaultDimensions: {
    width: cm(21.0, 'verified_drawing', 'Standaard 1-steens kruipruimte-ventilatierooster (21 × 6.5 cm, §9)'),
    depth: cm(1.8, 'verified_drawing', 'Verzonken/opbouw gevelrooster (1.8 cm)'),
    height: cm(6.5, 'verified_drawing', 'Standaard waalformaat steenhoogte rooster (6.5 cm)'),
  },

  build3D: ({ width, depth, height }) => {
    const group = new THREE.Group();
    const pal = getTechPalette();
    const backZ = -depth / 2;

    // Recessed dark cavity backing flush on backZ
    const backD = depth * 0.5;
    const back = new THREE.Mesh(
      new THREE.BoxGeometry(width - 0.006, height - 0.006, backD),
      pal.ventGrilleCavity
    );
    back.position.set(0, height / 2, backZ + backD / 2);
    group.add(back);

    // Perimeter flange frame (reaches exact ±width/2, 0..height, +depth/2)
    const rim = 0.008;
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(width, rim, depth), pal.ventGrilleFrame);
    topBar.position.set(0, height - rim / 2, 0);
    group.add(topBar);

    const botBar = new THREE.Mesh(new THREE.BoxGeometry(width, rim, depth), pal.ventGrilleFrame);
    botBar.position.set(0, rim / 2, 0);
    group.add(botBar);

    const leftBar = new THREE.Mesh(new THREE.BoxGeometry(rim, height - rim * 2, depth), pal.ventGrilleFrame);
    leftBar.position.set(-width / 2 + rim / 2, height / 2, 0);
    group.add(leftBar);

    const rightBar = new THREE.Mesh(new THREE.BoxGeometry(rim, height - rim * 2, depth), pal.ventGrilleFrame);
    rightBar.position.set(width / 2 - rim / 2, height / 2, 0);
    group.add(rightBar);

    // Angled horizontal weather louver slats
    const innerH = height - rim * 2;
    const slatCount = Math.max(3, Math.round(innerH / 0.012));
    for (let i = 0; i < slatCount; i++) {
      const sy = rim + ((i + 0.5) / slatCount) * innerH;
      const slat = new THREE.Mesh(
        new THREE.BoxGeometry(width - rim * 2, 0.0038, depth * 0.65),
        pal.ventGrilleSlat
      );
      slat.position.set(0, sy, 0.001);
      slat.rotation.x = 0.35;
      group.add(slat);
    }

    return group;
  },
};

// =============================================================================
// 9. EXTERIOR TEMPERATURE SENSOR (`buitenvoeler` — Warmtepomp / WTW, §19 & §20)
// =============================================================================
export const exteriorTempSensorPrefab: AssetPrefabDefinition = {
  prefabId: 'exterior_temp_sensor',
  defaultLabel: 'Buitenvoeler Temperatuursensor (Warmtepomp / WTW)',
  defaultDimensions: {
    width: cm(6.5, 'verified_drawing', 'Technische omschrijving §19 & §20: compacte gevel-buitenvoeler (6.5 × 4.5 × 8.5 cm)'),
    depth: cm(4.5, 'verified_drawing', 'Opbouwdiepte weerbestendige buitenvoeler (4.5 cm)'),
    height: cm(8.5, 'verified_drawing', 'Hoogte buitenvoeler incl. onderste kabelwartel (8.5 cm)'),
  },

  build3D: ({ width, depth, height }) => {
    const group = new THREE.Group();
    const pal = getTechPalette();
    const backZ = -depth / 2;

    const boxH = height - 0.015;
    const boxY = height - boxH / 2;

    // Grey mounting base
    const baseD = depth * 0.38;
    const base = new THREE.Mesh(new THREE.BoxGeometry(width * 0.96, boxH * 0.96, baseD), pal.bezelGrey);
    base.position.set(0, boxY, backZ + baseD / 2);
    group.add(base);

    // Matte off-white weatherproof sensor cover (reaches exact ±width/2, height, +depth/2)
    const coverD = depth - baseD;
    const cover = new THREE.Mesh(new THREE.BoxGeometry(width, boxH, coverD), pal.ralWhite);
    cover.position.set(0, boxY, depth / 2 - coverD / 2);
    group.add(cover);

    // Bottom cable gland reaching exact Y = 0.000
    const gland = new THREE.Mesh(
      new THREE.CylinderGeometry(0.007, 0.008, 0.015, 12),
      pal.bezelGrey
    );
    gland.position.set(0, 0.0075, backZ + baseD * 0.55);
    group.add(gland);

    return group;
  },
};
