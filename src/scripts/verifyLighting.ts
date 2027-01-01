import { GROUND_TILE_RELIEF_M } from '../model/floorTileTexture';
import * as THREE from 'three';
import { getZolderRoofUndersideY, type HouseSceneGroups } from '../geometry/houseBuilder';
import { FIXED, REVEAL, SECTION } from '../viewer/lightingSurfaces';
import { groupsBySwitch, type Circuit } from '../model/lightingPlan';
import { beamExponent, peakCandela, type Zone } from '../viewer/lightVolume';
import { applyScrollProgressToScene, FLOOR_STOPS } from '../viewer/scrollTimeline';

// Exercise the actual geometry again after mobile geometry merging.
function verifySurfaces(house: HouseSceneGroups) {
  const receivers: THREE.Mesh[] = [];
  const point = new THREE.Vector3(), anchor = new THREE.Vector3();
  house.root.traverse(obj => {
    if (!(obj instanceof THREE.Mesh) || !obj.material.defines?.HOUSE_SURFACE) return;
    const { houseSurface, position } = obj.geometry.attributes;
    if (!houseSurface || houseSurface.count !== position.count) throw new Error('Missing lighting coordinates');
    receivers.push(obj);
    for (let i = 0; i < position.count; i++) {
      if (!houseSurface.getW(i)) continue;
      point.fromBufferAttribute(position, i).applyMatrix4(obj.matrixWorld);
      anchor.fromBufferAttribute(houseSurface, i);
      if (point.distanceTo(anchor) > .00001) throw new Error('Detached lighting coordinates on ' + obj.material.name);
    }
  });

  function check(x: number, y: number, z: number, expected: number, relief = 0) {
    const ray = new THREE.Raycaster(new THREE.Vector3(x, y + .01, z), new THREE.Vector3(0, -1, 0), 0, .011 + relief);
    const hit = ray.intersectObjects(receivers, false)[0];
    const face = hit?.face;
    if (!face || [face.a, face.b, face.c].some(i =>
      (hit.object as THREE.Mesh).geometry.attributes.houseSurface.getW(i) !== expected)) {
      throw new Error('Wrong lighting surface at ' + [x, y, z]);
    }
  }
  // Opposite sides of the old hard boundary on both living room facades.
  for (const u of [.349, .351]) {
    check(u, 2.60, -.8, SECTION);
    check(1.7, 2.60, -u, SECTION);
    check(u, .522, -1.7, REVEAL);
    check(2, .522, -u, REVEAL);
  }
  check(2.975, 2.60, -5.4, SECTION);
  check(.965, 2.60, -6.77, SECTION); // Meterkast cap
  check(.965, 2.60, -7.10, SECTION); // Adjoining service chase
  check(.52, 5.45, -6.75, SECTION); // Bathroom toilet shaft
  for (const y of [2.60, 5.45, getZolderRoofUndersideY(.48, -4.03)]) {
    check(.48, y, -4.03, SECTION); // Stair corner, including the sloped attic cap
  }
  check(-3.23, 2.60, -11, SECTION);
  check(.35, 5.45, -.8, SECTION);
  check(2, .005, -2, FIXED, GROUND_TILE_RELIEF_M);

  // Both sides of each flush joint must supply the same outward normal
  // to the clearance shader, including after mobile batching.
  function checkJoint(x: number, y: number, z: number, outward: THREE.Vector3) {
    const origin = new THREE.Vector3(x, y, z).addScaledVector(outward, .01);
    const ray = new THREE.Raycaster(origin, outward.clone().negate(), 0, .011);
    const hit = ray.intersectObjects(receivers, false)[0];
    if (!hit?.face || Math.abs(hit.distance - .01) > .00001 ||
        hit.face.normal.transformDirection(hit.object.matrixWorld).dot(outward) < .999 ||
        (hit.object as THREE.Mesh).geometry.attributes.houseSurface.getW(hit.face.a) !== FIXED) {
      throw new Error('Discontinuous kitchen plaster at ' + [x, y, z]);
    }
  }
  for (const delta of [-.002, .002]) {
    checkJoint(3.01, 1.5, -7.44 + delta, new THREE.Vector3(1, 0, 0));
    for (const x of [.501, 2.909]) checkJoint(x + delta, 2.4, -8.044, new THREE.Vector3(0, 0, -1));
  }

  // Hit the narrow top faces, including both sides of the attic return.
  // These must use the same wall clearance as the adjacent floor even
  // after batching, when original mesh IDs may no longer be present.
  check(5.566, .040, -2, FIXED);
  check(5.564, 2.890, -2, FIXED);
  check(4.774, 5.740, -1.5, FIXED);
  check(5.1, 5.740, -1.981, FIXED);
  check(4.774, 5.740, -9, FIXED);
  check(5.1, 5.740, -8.479, FIXED);
  check(.95, 2.855, -7.8, FIXED);

  let frames = 0;
  house.root.traverse(obj => {
    if (!(obj instanceof THREE.Mesh) || obj.name !== 'opening_casing') return;
    if (!obj.castShadow || !obj.receiveShadow || obj.material.emissive.getHex() !== 0) {
      throw new Error('Unshaded opening frame');
    }
    frames++;
  });
  if (!frames) throw new Error('No opening frames found');

  // Probe the B13 mullions and sill bars from the garden, also after mobile batching.
  for (const side of [-1, 1]) {
    for (const [offset, y] of [[.9275, 1.2], [1.295, .025]]) {
      const ray = new THREE.Raycaster(new THREE.Vector3(2.94 + side * offset, y, -12.86),
        new THREE.Vector3(0, 0, 1), 0, .15);
      const frame = ray.intersectObjects(receivers, false)[0]?.object;
      if (!frame?.castShadow || !frame.receiveShadow) throw new Error('Unshaded garden door sidelight');
    }
  }

  // Probe unobstructed patches on each level. Only ceilings physically
  // present in the model should intercept direct overhead light.
  const { openSky } = house.lighting;
  for (const { index, progress } of FLOOR_STOPS) {
    applyScrollProgressToScene(house, progress);
    house.root.updateMatrixWorld(true);
    if (index === 0) {
      const top = new THREE.Box3().setFromObject(house.plotGroup).max.y;
      if (house.groundGroup.visible || top > house.lighting.lift.x - .25) {
        throw new Error('Empty plot still overlaps the ground-floor light field');
      }
    } else if (house.lighting.lift.x !== 0) {
      throw new Error('Ground-floor lighting did not settle with the house');
    }
    const casters: THREE.Mesh[] = [];
    house.root.traverseVisible(obj => {
      if (obj instanceof THREE.Mesh && obj.castShadow) casters.push(obj);
    });
    for (let i = 0; i < 3; i++) {
      if (openSky.getComponent(i) !== Number(index === i + 1)) throw new Error('Sky exposure at step ' + index);
      if (index <= i) continue;
      const ray = new THREE.Raycaster(new THREE.Vector3(1.67, 1 + 2.85 * i, -2), new THREE.Vector3(0, 1, 0));
      if (Boolean(ray.intersectObjects(casters, false).length) !== (index > i + 1)) {
        throw new Error('Incorrect overhead shadow on storey ' + i);
      }
    }
  }
  for (let i = 0; i < 3; i++) {
    applyScrollProgressToScene(house, FLOOR_STOPS[i + 1].progress + .14);
    const sky = openSky.getComponent(i);
    if (!(sky > 0 && sky < 1)) throw new Error('Abrupt sky transition on storey ' + i);
  }
  applyScrollProgressToScene(house, 1);
  house.root.updateMatrixWorld(true);
}

// Sample each closed room with all its own lamps disabled and all other
// circuits on. Include the open-plan passage and both sides of the attic.
function verifyPartitions({ lighting }: HouseSceneGroups) {
  const { field } = lighting;
  const rooms: [Zone, Circuit[], number, number, number, number][] = [
    ['ground', ['b'], .5, 2.88, -6.32, -4.05],
    ['ground', ['c'], 1.49, 2.88, -7.31, -6.5],
    ['ground', ['amber', 'd', 'e', 'f', 'g', 'h'], .5, 5.5, -3.78, -.46],
    ['ground', ['amber', 'd', 'e', 'f', 'g', 'h'], 3.07, 5.5, -7.48, -3.78],
    ['ground', ['amber', 'd', 'e', 'f', 'g', 'h'], .5, 5.5, -12.4, -7.49],
    ['first', ['m', 'n', 'allan'], .46, 5.5, -3.78, -.46],
    ['first', ['i'], .46, 3.94, -6.17, -4.02],
    ['first', ['u'], 4.13, 5.5, -6.17, -4.01],
    ['first', ['j', 'k'], .46, 2.35, -10, -6.36],
    ['first', ['l'], 2.54, 5.5, -10, -6.36],
    ['second', ['o'], 1.05, 2.88, -6.17, -4.05],
    ['second', ['p'], 1.05, 4.7, -3.8, -.46],
    ['second', ['p'], 3.15, 5.5, -6.42, -3.8],
    ['second', ['p'], 1.05, 4.7, -10, -6.42],
    ['garage', ['q'], -3.1, -.1, -13.5, -7.75],
    ['outside', ['a', 'garden', 'lantern'], -4.9, 5.7, -20.5, 4.9],
  ];
  for (const [zone, circuits, x0, x1, z0, z1] of rooms) {
    const others = new Set(lighting.night);
    for (const circuit of circuits) others.delete(circuit);
    field.compose(false, others);
    const floor = zone === 'second' ? 5.7 : zone === 'first' ? 2.85 : 0;
    let lit = false;
    for (let x = x0; x <= x1; x += .12) {
      for (let z = z0; z <= z1; z += .12) {
        for (const y of [floor + .02, floor + .9, floor + 1.72, floor + 2.54]) {
          if (field.energy(zone, x, y, z, false) !== 0) throw new Error(`Light leak in ${zone} at ${x},${y},${z}`);
          if (field.energy(zone, x, y, z) > .05) lit = true;
        }
      }
    }
    if (!lit) throw new Error('Unlit room with lamps on ' + circuits.join(','));
    if (zone === 'garage') {
      // The end of the rear facade and the side wall form one flat face
      // at X=0. Sample at the shader's 83 mm normal offset on both sides.
      for (const z of [-12.66, -12.50, -12.42, -12.26]) {
        if (field.energy(zone, -.083, 1.3, z, false) !== 0 || field.energy(zone, -.083, 1.3, z) <= .05) {
          throw new Error('Garage wall must receive light only from its own lamp at Z=' + z);
        }
      }
    }
  }
  field.compose(false, lighting.day);
}

// The tiled divider ends at X=1.30. Its core stays dark but the first
// ceiling probe past its tip must see both Veluna panels. Check the
// diagonal transition where the near panel disappears behind the wall.
function verifyShowerShadow({ lighting }: HouseSceneGroups) {
  const { field } = lighting;
  field.compose(false, new Set<Circuit>(['j']));
  const ceiling = (x: number, z: number) => field.energy('first', x, 5.45, z, false);
  if (ceiling(1.16, -7.267) !== 0 || ceiling(1.33, -7.267) < .3) {
    throw new Error('Shower partition shadow must stop at the free end');
  }
  for (const z of [-7.42, -7.50, -7.57, -7.65]) {
    let previous = ceiling(.8, z);
    for (let x = .81; x <= 1.5; x += .01) {
      const current = ceiling(x, z);
      if (Math.abs(current - previous) > .15) throw new Error('Abrupt ceiling fill at ' + [x, z]);
      previous = current;
    }
  }
  field.compose(false, lighting.day);
}

// Side window on the landing. The last ceiling probes retain reflected
// light from circuit i even at the junction with the bathroom partition.
function verifyLandingCorner({ lighting }: HouseSceneGroups) {
  const { field } = lighting;
  field.compose(false, new Set<Circuit>(['i']));
  for (const y of [3.1, 4, 5.15, 5.45]) {
    const corner = field.energy('first', .48, y, -6.15, false);
    const nearby = field.energy('first', .7, y, -6.15, false);
    if (!nearby || corner < .65 * nearby || (y === 5.45 && corner < .15)) {
      throw new Error('Lost landing corner illumination at Y=' + y);
    }
    if (field.energy('first', .48, y, -6.45, false)) throw new Error('Landing light crossed bathroom wall');
  }
  field.compose(false, lighting.day);
}

function verifyRapidSwitching({ lighting }: HouseSceneGroups) {
  const { field, rockers } = lighting;
  const maps = [field.day.data, field.night.data, field.contact.data, lighting.moving.pixels];
  const original = maps.map(m => m.slice());
  const keys = rockers.map(k => [k.mesh.rotation.x, k.mesh.position.z]);
  // Reverse each paddle before it has finished its travel.
  for (const rocker of rockers) {
    for (let press = 0; press < 4; press++) {
      lighting.toggle({ circuit: rocker.circuit, rocker });
      lighting.update(.025);
      if (lighting.strength(rocker.circuit) !== press % 2) throw new Error('Dropped repeat press ' + rocker.circuit);
    }
  }
  // Interrupt the 145 ms press while switching between day and evening.
  // Two passes return both presets and both ends of a two-way switch to rest.
  for (let pass = 0; pass < 2; pass++) {
    for (const mode of [0, 1]) {
      lighting.setDayNight(mode, 1);
      for (const rocker of rockers) {
        const { circuit } = rocker;
        const previous = lighting.strength(circuit);
        lighting.toggle({ circuit, rocker });
        lighting.update(.012);
        if (lighting.strength(circuit) !== 1 - previous) throw new Error('Lost press on ' + circuit);
      }
    }
  }
  lighting.update(.2);
  if (lighting.update(.016) || rockers.some(({ mesh }, i) =>
    mesh.rotation.x !== keys[i][0] || mesh.position.z !== keys[i][1])) throw new Error('Rocker did not settle');
  if (maps.some((map, i) => map.some((v, j) => v !== original[i][j]))) {
    throw new Error('Rapid toggling left stale light, colour or contact data');
  }
}

function verifyPhotometry({ lighting: { sources, field, day } }: HouseSceneGroups) {
  // Totals after splitting linear diffusers, shades and two-sided fixtures.
  const flux: Record<Circuit, number> = {
    a: 500, b: 2062.5, c: 412, d: 1050, e: 1050, f: 1500, g: 1500, h: 1880,
    i: 1500, j: 3000, k: 450, l: 1500, m: 921, n: 921, o: 800, p: 8320,
    q: 5520, u: 800, amber: 900, allan: 500, lantern: 80, garden: 960,
  };
  for (const [id, expected] of Object.entries(flux)) {
    const total = sources.filter(s => s.circuit === id).reduce((sum, s) => sum + s.lumens, 0);
    if (total !== expected) throw new Error(id + ' emitted ' + total + ' lm, expected ' + expected);
  }
  // The wall shader mirrors each upper rim across the centre of its shade.
  for (const [circuit, rim, wallX] of [['u', field.closetWash, 5.57], ['o', field.landingWash, 2.94]] as const) {
    const pair = sources.filter(s => s.circuit === circuit);
    if (pair.length !== 2 || rim.w <= 0 || Math.abs(rim.x + .042 - wallX) > .001 ||
        pair.some(s => s.lumens !== 400 || s.kelvin !== 2700 || Math.abs(s.axis.y) < .999 ||
          Math.abs(s.position.y - rim.y + (s.axis.y < 0 ? .20 : 0)) > .001 ||
          Math.hypot(s.position.x - rim.x, s.position.z - rim.z) > .001)) {
      throw new Error('Misaligned Rodigo wall wash on ' + circuit);
    }
  }
  field.compose(false, new Set<Circuit>(['o']));
  if (!field.washSwitches.equals(new THREE.Vector4(0, 1, 1, 1))) throw new Error('Wall wash switch isolation');
  field.compose(false, day);
  const garage = sources.filter(s => s.circuit === 'q');
  if (garage.length !== 5 || garage.some(s => s.kelvin !== 4000 || s.halfAngle !== 55 ||
      s.axis.y > -.999 || s.lumens !== 1104)) throw new Error('Incorrect LEDVANCE batten output');
  const attic = sources.filter(s => s.circuit === 'p');
  for (const z of [-2.13, -8.21]) {
    const heads = attic.filter(s => Math.abs(s.position.z - z) < .15);
    if (heads.length !== 4 || heads.some(s => s.axis.y > -.95 || s.lumens !== 1040 ||
        s.kelvin !== 3000 || s.halfAngle !== 60)) throw new Error('Attic GU10 aim or output at ' + z);
  }
  const panels = sources.filter(s => ['f', 'i', 'j'].includes(s.circuit));
  if (panels.length !== 4 || panels.some(s => s.lumens !== 1500 || s.kelvin !== 3000 || s.halfAngle !== 60)) {
    throw new Error('Inconsistent Veluna Edge output');
  }
  const spots = sources.filter(s => ['c'].includes(s.circuit));
  if (spots.length !== 1 || spots.some(s => s.lumens !== 412 || s.halfAngle !== 35 || s.kelvin !== 2700)) {
    throw new Error('Inconsistent JB-80-W output');
  }
  if (Math.abs(peakCandela(4 * Math.PI, 180) - 1) > 1e-6 ||
      Math.abs(peakCandela(Math.PI, 60) - 1) > 1e-6) throw new Error('Incorrect beam normalization');

  // Unobstructed direct lux on horizontal planes, independent of display exposure.
  function direct(circuit: Circuit, x: number, y: number, z: number) {
    let lux = 0;
    for (const s of sources) {
      if (s.circuit !== circuit) continue;
      const ray = new THREE.Vector3(x, y, z).sub(s.position);
      const d2 = ray.lengthSq();
      const cosine = Math.max(0, ray.normalize().dot(s.axis));
      lux += peakCandela(s.lumens, s.halfAngle) * cosine ** beamExponent(s.halfAngle)
        * Math.max(0, -ray.y) / d2;
    }
    return Math.round(lux);
  }
  const desk = direct('l', 3.86, 3.65, -8.08);
  const island = direct('h', 1.94, .97, -10.24);
  const end = direct('h', 1.94, .97, -9.14);
  if (!(desk >= 40 && desk <= 44 && island > 400 && island < 800 && end > 0 && end < island)) throw new Error('Unexpected direct lux');
  const baked = field.energy('first', 3.86, 3.65, -8.08) * 56;
  // The field includes diffuse fill proportional to flux, substantial for an omnidirectional bulb.
  if (baked < desk || Math.abs(baked - 75) > 15) throw new Error('Unexpected office light field including fill');
  console.log(`  ✓ ${sources.length} samples, ${Object.keys(flux).length} circuits. Direct lux below Annelot: ${desk}, island centre: ${island}, 1.1 m off centre: ${end}`);
}

export function verifyLighting(house: HouseSceneGroups) {
  const lighting = house.lighting;
  const { field } = lighting;
  applyScrollProgressToScene(house, 1);
  house.root.updateMatrixWorld(true);
  lighting.setDayNight(1, 1);
  lighting.update(1);
  verifyPhotometry(house);
  verifySurfaces(house);
  verifyPartitions(house);
  verifyShowerShadow(house);
  verifyLandingCorner(house);
  verifyRapidSwitching(house);
  const energy = () => field.energy('ground', 2.19, .12, -6.91);
  const before = energy();
  // Sample just above both seats, across the former rectangular shell shadow.
  for (const x of [1.7, 2.5, 3.2]) {
    const seat = field.energy('ground', x, .56, -2);
    const front = field.energy('ground', x, .56, -2.15);
    if (seat < 1 || seat < .55 * front) throw new Error('Ava shell shadows open seating at X=' + x);
  }
  if (field.energy('ground', 2.85, .45, -2.78) < 2) throw new Error('Coffee table too dim');
  if (before < .2) throw new Error('Toilet spotlight missing');
  for (const id of ['interior_wall_plaster', 'interior_wall_light_greige', 'floor_ground_tile', 'floor_berging_coating',
    'floor_upper_oak', 'door_interior_white', 'window_glass_day'] as const) {
    if (house.materialMap.get(id)!.emissive.getHex() !== 0) throw new Error('Self-lit finish ' + id);
  }
  for (const groups of groupsBySwitch.values()) {
    for (const c of groups) {
      if (!lighting.sources.some(s => s.circuit === c)) throw new Error('Missing source ' + c);
    }
  }
  if (field.skyExposure('ground', 2, 1.3, -1) < .7 || field.skyExposure('ground', 2.19, 1.3, -6.91) > .01 ||
    field.skyExposure('first', 4, 4, -9.6) < .6 || field.skyExposure('second', 3, 8, -9.6) < .05) {
    throw new Error('Window exposure missing or crossing a partition');
  }
  // Check that the actual material hooks feed the same volume into the shader
  // used by floor surfaces and moving items while leaving the roof skin alone.
  for (const id of ['interior_wall_plaster', 'floor_ground_tile', 'slab_sprayed_ceiling',
    'interior_skirting_white', 'wall_tile_bathroom', 'floor_bathroom_shower_tile', 'attic_roof_board', 'roof_tile_ceramic'] as const) {
    const mat = house.materialMap.get(id)!;
    const shader = { ...THREE.ShaderLib.standard, uniforms: {} } as Parameters<typeof mat.onBeforeCompile>[0];
    mat.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
    const receives = shader.uniforms.uNightField?.value === field.night.map &&
      shader.uniforms.uOpenSky?.value === lighting.openSky &&
      shader.fragmentShader.includes('texture(uNightField, huv)');
    // A partition end must not push the final lookup into the facade.
    if (receives) {
      const correction = shader.fragmentShader.indexOf('wallClearance(p, n.xz, storey)');
      const limit = shader.fragmentShader.indexOf('query.xz = clamp', correction);
      const lookup = shader.fragmentShader.indexOf('uv_first(query)');
      if (correction < 0 || limit < correction || limit > lookup) throw new Error('Unprotected wall junction on ' + id);
    }
    if (receives && !shader.vertexShader.includes('vHouseSurface = houseSurface;')) throw new Error('Missing surface shader on ' + id);
    if (receives !== (id !== 'roof_tile_ceramic')) throw new Error('Incorrect light shader on ' + id);
  }
  const lenses = new Map<Circuit, Set<THREE.MeshStandardMaterial>>();
  for (const { mesh } of house.meshRegistry) {
    const circuit = mesh.userData.lightGroup;
    const mat = mesh.material;
    if (!circuit || !(mat instanceof THREE.MeshStandardMaterial) ||
      !['fixture_lens', 'mirror_led', 'amber_bulb'].includes(mat.name)) continue;
    if (!lenses.has(circuit)) lenses.set(circuit, new Set());
    lenses.get(circuit)!.add(mat);
  }
  function checkLenses(off?: Circuit) {
    for (const [circuit, materials] of lenses) {
      for (const mat of materials) {
        if ((mat.emissiveIntensity === 0) !== (circuit === off)) throw new Error('Incorrect lens state ' + circuit);
      }
    }
  }
  const stacy = house.meshRegistry.some(e => e.mesh.userData.id === 'gf_hal_stacy');
  for (const circuit of ['d', 'e']) {
    const spots = lighting.sources.filter(s => s.circuit === circuit);
    if (spots.length !== 3) {
      throw new Error('Expected three living room spots on ' + circuit);
    }
    const targets = spots.map(({ position, axis }) => {
      if (axis.y >= 0) throw new Error('Upward living room spot');
      return position.clone().addScaledVector(axis, (.45 - position.y) / axis.y);
    });
    const inward = targets.filter(p => circuit === 'd' ? p.x > 1.62 : p.x < 4.29);
    if (inward.length !== 2 || !inward.some(p => Math.hypot(p.x - 2.85, p.z + 2.78) < .25) ||
        !inward.some(p => p.z < -3.1)) throw new Error('Check table and rug beams on ' + circuit);
  }
  if (stacy && lighting.sources.filter(s => s.circuit === 'b').length !== 5) throw new Error('Stacy needs five bulbs');
  if (lighting.sources.filter(s => s.circuit === 'garden').length !== 8) throw new Error('Garden lights missing');
  for (const key of lighting.rockers) {
    const { mesh, circuit } = key;
    const c = mesh.getWorldPosition(new THREE.Vector3());
    const dir = new THREE.Vector3(0, 0, 1).transformDirection(mesh.parent!.matrixWorld);
    const ray = new THREE.Raycaster(c.clone().addScaledVector(dir, .4), dir.negate());
    const hit = lighting.pick(ray);
    const index = FLOOR_STOPS.find(stop => stop.id === mesh.userData.floor)!.index;
    if (!hit || hit.rocker !== key || lighting.pick(ray, index)?.rocker !== key) {
      throw new Error('Cannot reach rocker ' + circuit);
    }
    if (mesh.userData.id.endsWith('_combo')) {
      const socket = new THREE.Raycaster(ray.ray.origin.clone(), ray.ray.direction);
      if (mesh.userData.id === 'gf_wcd_hal_toilet_combo') {
        socket.ray.origin.x += .071; // right-hand socket in the horizontal frame
      } else {
        socket.ray.origin.y -= .07;
      }
      if (lighting.pick(socket, index)) throw new Error('Outlet toggles a light ' + circuit);
    }
    const start = mesh.rotation.x;
    lighting.toggle(hit);
    lighting.update(.06);
    if (mesh.rotation.x === start || !lighting.update(.15) || lighting.strength(circuit) !== 0) {
      throw new Error('Switch did not animate and turn off ' + circuit);
    }
    if (circuit === 'c' && energy() !== 0) throw new Error('Light crosses toilet wall or slab');
    checkLenses(circuit);
    const pilot = mesh.getObjectByName('switch_pilot') as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> | undefined;
    if (circuit === 'u' && (!pilot || pilot.material.emissiveIntensity !== 0)) throw new Error('Pilot stayed on');
    lighting.toggle(hit);
    lighting.update(1);
    if (pilot && !pilot.material.emissiveIntensity) throw new Error('Pilot stayed off');
    if (mesh.rotation.x !== start || !lighting.strength(circuit)) throw new Error('Switch failed to return ' + circuit);
  }
  for (const circuit of ['amber', 'allan', 'lantern'] as const) {
    const target = lighting.sources.find(s => s.circuit === circuit)!.position;
    const dir = circuit === 'lantern' ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    const ray = new THREE.Raycaster(target.clone().addScaledVector(dir, .6), dir.negate());
    const hit = lighting.pick(ray);
    if (hit?.circuit !== circuit) throw new Error('Cannot click lamp ' + circuit);
    lighting.toggle(hit);
    checkLenses(circuit);
    lighting.toggle(hit);
    checkLenses();
  }
  for (const circuit of ['i', 'o', 'q'] as const) {
    const [a, b] = lighting.rockers.filter(r => r.circuit === circuit);
    for (const key of [a, b, a, b]) {
      lighting.toggle({ circuit, rocker: key });
      if (circuit === 'q') {
        for (const z of [-8.2, -10.65, -13.1]) {
          const level = field.energy('garage', -1.6, .12, z);
          if (key === b ? level < .3 : level !== 0) throw new Error('Berging light at ' + z + ': ' + level);
        }
      }
      if (lighting.night.has(circuit) !== (key === b)) throw new Error('Two-way switch ' + circuit);
    }
  }
  lighting.setDayNight(0, 1);
  for (const { circuit } of lighting.sources) {
    if (lighting.strength(circuit) !== 0 || !lighting.night.has(circuit)) throw new Error('Wrong daylight preset ' + circuit);
  }
  const kitchen = lighting.rockers.find(key => key.circuit === 'h')!;
  const islandDay = () => field.energy('ground', 1.94, 1.08, -10.24, false);
  const upstairsDay = () => field.energy('first', 1.94, 3, -9, false);
  const island = islandDay(), upstairs = upstairsDay();
  lighting.toggle({ circuit: kitchen.circuit, rocker: kitchen });
  if (island !== 0 || islandDay() <= island || upstairsDay() !== upstairs) throw new Error('Day override missing or crossing slab');
  lighting.setDayNight(.5, 1);
  if (lighting.strength('h') !== 1 || lighting.strength('garden') !== .5) throw new Error('Incorrect dusk blend');
  lighting.setDayNight(0, 1);
  lighting.toggle({ circuit: kitchen.circuit, rocker: kitchen });
  lighting.setDayNight(1, 1);
  lighting.update(1);
  if (energy() !== before || islandDay() !== island || lighting.update(.01)) throw new Error('Lighting did not settle');
  house.root.traverse(m => {
    if (m instanceof THREE.PointLight || m instanceof THREE.SpotLight) throw new Error('Unbounded local light');
  });
  // With a single lamp on, spill must stop immediately when the lamp is
  // switched off, even if the door has stopped moving in its open position.
  lighting.setDayNight(0, 1);
  const pixels = lighting.moving.pixels;
  const baseline = pixels.slice();
  const movingCases: [string, Circuit?][] = [
    ['gf_eetkamer_stoel_links_voor'], ['gf_keuken_eiland_drawer_cook_lower'],
    ['gf_door_hall_to_living', 'b'], ['gf_door_toilet', 'c'],
    ['ff_door_bedroom2', 'n'], ['ff_door_kast', 'u'], ['ff_door_badkamer', 'j'],
    ['ff_door_kantoor', 'l'], ['sf_door_overloop_to_zolder', 'o'],
  ];
  for (const [id, circuit] of movingCases) {
    const door = house.doorManager.getDoors().find(d => d.id === id)!;
    const floor = ['ground', 'first', 'second'].indexOf(door.floor);
    const toggle = () => {
      if (circuit) lighting.toggle({ circuit, rocker: lighting.rockers.find(k => k.circuit === circuit)! });
    };
    toggle();
    for (const open of [true, false]) {
      door.isHovered = open;
      for (let step = 0; step < 30; step++) house.doorManager.update(.1);
      lighting.moving.update();
      for (let layer = 0; layer < 3; layer++) {
        const start = layer * pixels.length / 3;
        const end = start + pixels.length / 3;
        let furniture = false, leaf = false, spill = false;
        for (let i = start; i < end; i += 4) {
          furniture ||= pixels[i] !== baseline[i];
          leaf ||= pixels[i + 3] !== baseline[i + 3];
          spill ||= pixels[i + 1] > 0;
        }
        const moved = open && layer === floor;
        const doorMoved = moved && !!circuit;
        if (furniture !== (moved && !circuit) || leaf !== doorMoved || spill !== doorMoved) {
          throw new Error('Moving light failed for ' + id);
        }
      }
      if (open && circuit) {
        toggle();
        if (pixels.some((v, i) => i % 4 === 1 && v)) throw new Error('Residual light at ' + id);
        toggle();
      }
    }
    toggle();
  }
  lighting.setDayNight(1, 1);
  lighting.update(1);
  console.log('  ✓ Casing shadows, open floors, day presets, closed rooms, rapid switching, outlets, two-way controls, lamps, moving contacts and seven doorways');
}
