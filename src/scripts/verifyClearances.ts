import { GROUND_TILE_RELIEF_M } from '../model/floorTileTexture';
import * as THREE from 'three';
import { getZolderRoofUndersideY, type HouseSceneGroups } from '../geometry/houseBuilder';
import { PLACED_ASSETS } from '../assets/assetRegistry';
import { getRoomFloors } from '../model/houseData';

// Run on the fully assembled scene, before mobile batching merges individual parts.
export function verifyClearances(house: HouseSceneGroups) {
  house.root.updateMatrixWorld(true);
  const doors = house.doorManager.getDoors();
  const meshes = (id: string) => {
    const matches = house.meshRegistry.filter(e => e.mesh.userData.id === id).map(e => e.mesh);
    if (!matches.length) throw new Error(`Missing geometry for ${id}`);
    return matches;
  };
  const bounds = (id: string) => meshes(id).reduce((box, m) => box.expandByObject(m, true), new THREE.Box3());
  const near = (a: number, b: number, label: string) => {
    if (!Number.isFinite(a - b) || Math.abs(a - b) > .0001) throw new Error(`${label}: ${a} vs ${b}`);
  };

  // Check the actual turf beneath every tiled room, including the extension.
  const lawn = meshes('garden_trapezoidal_lawn');
  const turfHeight = (x: number, z: number) => {
    const ray = new THREE.Raycaster(new THREE.Vector3(x, 1, z), new THREE.Vector3(0, -1, 0));
    const hit = ray.intersectObjects(lawn, false)[0];
    if (!hit) throw new Error(`Missing lawn at ${x}, ${z}`);
    return hit.point.y;
  };
  near(turfHeight(2, 1), 0, 'Front lawn level');
  near(turfHeight(2, -14), 0, 'Rear lawn level');
  for (const room of getRoomFloors()) {
    if (room.topMaterial !== 'floor_ground_tile') continue;
    const [x0, z0, x1, z1] = room.bounds;
    const grass = turfHeight((x0 + x1) / 2, (z0 + z1) / 2);
    const top = bounds(room.id).max.y;
    near(grass, 0, room.id + ' lawn level');
    near(top, .006, room.id + ' tile top');
    near(top - GROUND_TILE_RELIEF_M - grass, .001, room.id + ' minimum tile clearance');
  }

  // The party wall continues straight into B11a, including the former façade line.
  const partyFace = bounds('gf_wall_party_paint').min.x;
  const skirting = meshes('ground_skirting_boards');
  const groundTrim = bounds('ground_skirting_boards');
  near(groundTrim.min.y, .001, 'Skirting reaches tile valleys');
  near(groundTrim.max.y, .041, 'Skirting above tile crests');

  // Probe the entire front curtain span, including the two gathered ends.
  const frontTile = meshes('room_gf_woonkamer_front');
  const down = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0));
  const towardFront = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, 0, 1));
  for (let i = 0; i <= 320; i++) {
    const x = 1.01 + i * .01;
    down.ray.origin.set(x, .05, -.417);
    const [tileHit] = down.intersectObjects(frontTile);
    if (!tileHit) throw new Error('Missing floor below front curtain at X=' + x);
    for (const y of [tileHit.point.y + .0001, .0409]) {
      towardFront.ray.origin.set(x, y, -.50);
      const [hit] = towardFront.intersectObjects(skirting);
      if (!hit) throw new Error('Skirting gap below front curtain at X=' + x);
      near(hit.point.z, -.417, 'Front skirting face');
    }
  }
  for (const z of [-10, -10.24, -11, -12.4]) {
    const ray = new THREE.Raycaster(new THREE.Vector3(5, .02, z), new THREE.Vector3(1, 0, 0));
    const [hit] = ray.intersectObjects(skirting);
    if (!hit) throw new Error(`Missing party wall skirting at Z = ${z}`);
    near(partyFace - hit.point.x, .009, `Party wall skirting depth at Z = ${z}`);
  }

  for (const [layer, finish, ceiling] of [
    ['gf', 'room_gf_hal', -.25], ['ff', 'room_ff_kast', 2.60], ['sf', 'room_sf_zolder', 5.45],
  ] as const) {
    const slab = bounds(`slab_${layer}_main`);
    near(slab.min.y, ceiling, `${layer} slab underside`);
    near(slab.max.y, bounds(finish).min.y, `${layer} slab/finish seam`);
  }

  // Sample both sides of the B11a joint, under the rear facade and under the flat roof.
  const ceilingMaterial = meshes('slab_ff_main')[0].material;
  const upward = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, 1, 0), 0, .011);
  for (const x of [.55, 3, 5.4]) {
    for (const z of [-10.059, -10.061, -10.26, -10.461, -12.3]) {
      upward.ray.origin.set(x, 2.59, z);
      const [hit] = upward.intersectObject(house.firstGroup);
      if (!(hit?.object instanceof THREE.Mesh) || hit.object.material !== ceilingMaterial) {
        throw new Error(`Unexpected ceiling finish at ${x}, ${z}`);
      }
      near(hit.point.y, 2.60, 'Continuous ground-floor ceiling');
    }
  }

  for (const [prefix, wallId, room] of [
    ['gf_toilet', 'gf_toilet_tile_rear', 'room_gf_toilet'],
    ['ff_badkamer', 'ff_bath_tile_divider_toilet', 'room_ff_badkamer'],
  ]) {
    const wall = bounds(wallId);
    const brush = bounds(prefix + '_brush');
    const holder = bounds(prefix + '_holder');
    const paper = bounds(prefix + '_paper');
    const pan = bounds(prefix + '_wandcloset');
    const drop = (suffix: string) => house.staggeredAssets.find(a => a.id === prefix + suffix);
    const holderDrop = drop('_holder');
    if (!drop('_brush') || !holderDrop || drop('_paper')?.staggerRatio !== holderDrop.staggerRatio) {
      throw new Error(prefix + ' accessory drop timing');
    }
    if (prefix === 'gf_toilet') {
      near((holder.min.x + holder.max.x) / 2 - pan.max.x, .05, 'Holder centre ahead of pan');
    }
    near(brush.min.x, bounds(prefix + '_cistern_body').max.x, prefix + ' brush mounting');
    near((brush.min.z + brush.max.z) / 2 - wall.max.z, .16, prefix + ' brush centre from side wall');
    near(brush.min.y, bounds(room).max.y + .075, prefix + ' brush floor gap');
    near(holder.min.z, wall.max.z, prefix + ' holder mounting');
    near(holder.max.y - bounds(room).max.y, .6555, prefix + ' holder height');
    near(paper.min.z - wall.max.z, .030, prefix + ' paper clearance');
    if (holder.min.x < wall.min.x || holder.max.x > wall.max.x ||
        brush.max.z >= pan.min.z || brush.min.z <= wall.max.z ||
        paper.min.x <= brush.max.x || paper.max.z >= pan.min.z) {
      throw new Error(prefix + ' toilet accessory clearance');
    }
  }

  for (const [id, room] of [
    ['gf_toilet_bin', 'room_gf_toilet'],
    ['ff_badkamer_bin', 'room_ff_badkamer'],
  ]) {
    const bin = bounds(id);
    near(bin.min.y, bounds(room).max.y, id + ' floor');
    near(bin.max.y - bin.min.y, .25, id + ' height');
    const pivots = doors.find(d => d.id === id + '_lid')?.pivots;
    if (!pivots?.length) throw new Error(id + ' missing hinge');
    const envelope = bin.clone();
    for (let step = 10; step >= 0; step--) {
      const t = step / 10;
      for (const pivot of pivots) {
        pivot.onUpdate?.(pivot.openAngle * t, t);
        pivot.group.updateWorldMatrix(true, true);
      }
      envelope.union(bounds(id));
    }
    if (envelope.max.y - bin.min.y < .40) throw new Error(id + ' lid travel');
    if (id === 'gf_toilet_bin') {
      const sink = bounds('gf_toilet_fontein');
      const rearGap = envelope.min.z - bounds('gf_toilet_tile_rear').max.z;
      const sideGap = bounds('gf_toilet_tile_right').min.x - envelope.max.x;
      near(rearGap, sideGap, 'Diagonal pedal bin in corner');
      if (rearGap < .005 || rearGap > .03 || envelope.max.y >= sink.min.y ||
          bin.min.x >= sink.max.x || bin.max.z > sink.max.z) {
        throw new Error('Corner bin must clear both walls and the trap');
      }
    } else {
      near(bin.max.x - bin.min.x, .225, id + ' depth');
      near(bin.max.z - bin.min.z, .175, id + ' width');
      const vanity = bounds('ff_badkamer_wastafelmeubel');
      near(bounds('ff_bath_tile_right').min.x - bin.max.x, .01, 'Bathroom bin wall gap');
      if (envelope.min.z <= vanity.max.z || envelope.max.z >= bounds('ff_badkamer_radiator').min.z ||
          envelope.max.x >= bounds('ff_bath_tile_right').min.x || envelope.min.x < vanity.min.x) {
        throw new Error('Pedal bin must fit between vanity and radiator, clear of the aisle');
      }
    }
  }

  const atticStairWall = bounds('sf_int_overloop_right');
  near(atticStairWall.min.y, bounds('slab_sf_main').max.y, 'Attic stair wall/slab seam');
  near(atticStairWall.min.x, bounds('room_sf_overloop').max.x, 'Attic stair wall/landing alignment');

  const atticFloor = bounds('room_sf_zolder').max.y;
  const facadeZ = bounds('sf_wall_front_gable').min.z;
  const bars = bounds('sf_zolder_wandrek');
  const stairZ = bounds('sf_int_overloop_front').max.z;
  near(bars.max.z, facadeZ, 'Wall bars flush with front wall');
  near(bars.min.y, atticFloor, 'Wall bars floor contact');
  near(bars.max.y - bars.min.y, 2.30, 'Wall bars height');
  near(bars.max.x - bars.min.x, .79, 'Wall bars width');
  near(bars.max.z - bars.min.z, .51, 'Wall bars projection');
  near((bars.min.x + bars.max.x) / 2, 2.12, 'Wall bars beside window');
  if (bars.max.y >= getZolderRoofUndersideY(bars.min.x, facadeZ)) throw new Error('Wall bars intersect roof');

  const bag = bounds('sf_zolder_bokszak');
  near(bag.min.y - atticFloor, .10, 'Punching bag floor clearance');
  near((bag.min.x + bag.max.x) / 2, 2.07, 'Punching bag lateral position');
  near((bag.min.z + bag.max.z) / 2 - stairZ, .92, 'Bag centre from landing wall');
  near(bag.max.y, getZolderRoofUndersideY(2.07 + .032, bag.min.z), 'Suspension meets roof');

  if (bag.intersectsBox(bounds('sf_zolder_p_voor_marley'))) throw new Error('Bag suspension intersects spotlight');

  const mat = bounds('sf_zolder_sportmat');
  near(mat.min.y, atticFloor, 'Gym mat rests on finished floor');
  near(mat.max.y - mat.min.y, .007, 'Gym mat thickness');
  near(mat.max.x - mat.min.x, 1.83, 'Gym mat width');
  near(mat.max.z - mat.min.z, 3.05, 'Gym mat depth');
  near((mat.min.x + mat.max.x) / 2, 2.33, 'Gym mat lateral centre');
  near(mat.min.z - stairZ, facadeZ - mat.max.z, 'Gym mat centred between walls');

  // Check metadata against horizontal top triangles, including stairwell cutouts.
  for (const room of getRoomFloors()) {
    if (!room.polygon || room.id === 'room_gf_berging') continue; // Hatch is a separate insert.
    let surface = 0;
    for (const mesh of meshes(room.id)) {
      const { index, attributes } = mesh.geometry;
      const tri = new THREE.Triangle();
      const normal = new THREE.Vector3();
      for (let i = 0; i < (index ?? attributes.position).count; i += 3) {
        tri.setFromAttributeAndIndices(attributes.position, index?.getX(i) ?? i,
          index?.getX(i + 1) ?? i + 1, index?.getX(i + 2) ?? i + 2);
        for (const point of [tri.a, tri.b, tri.c]) point.applyMatrix4(mesh.matrixWorld);
        if (tri.getNormal(normal).y > .999) surface += tri.getArea();
      }
    }
    near(room.areaSqm, Number(surface.toFixed(2)), room.id + ' footprint (m²)');
  }

  // Vertical hinges preserve their bottom elevation throughout the swing.
  const clearAbove = (id: string, top: number) => {
    const door = doors.find(d => d.id === id);
    if (!door?.pivots.length) throw new Error('Missing hinge ' + id);
    for (const { group } of door.pivots) {
      const gap = new THREE.Box3().setFromObject(group, true).min.y - top;
      if (!(gap >= .0015 && gap < .025)) throw new Error(`${id} bottom gap is ${gap} m`);
    }
  };
  for (const id of ['gf_door_hall_to_living', 'gf_door_toilet', 'ff_door_bedroom2',
    'ff_door_kast', 'ff_door_badkamer', 'ff_door_kantoor', 'sf_door_overloop_to_zolder']) {
    const strip = bounds(id.replace('_door_', '_threshold_'));
    const leaf = bounds(id);
    const center = leaf.getCenter(new THREE.Vector3());
    near(center.x, strip.getCenter(new THREE.Vector3()).x, id + ' threshold X');
    near(center.z, strip.getCenter(new THREE.Vector3()).z, id + ' threshold Z');
    clearAbove(id, strip.max.y);
  }
  near(bounds('gf_threshold_hall_to_living').getSize(new THREE.Vector3()).z, .98, 'Hall floor through casing');
  near(bounds('ff_threshold_kantoor').getSize(new THREE.Vector3()).x, .98, 'Office floor through casing');
  clearAbove('ff_door_bedroom2', bounds('ff_slaapkamer_vloerkleed').max.y);
  const desk = bounds('ff_kantoor_bureau');
  const monitor = bounds('ff_kantoor_monitor');
  const top = meshes('ff_kantoor_bureau').find(mesh => mesh.name === 'office_desktop')!;
  near(desk.min.y, bounds('room_ff_kantoor').max.y, 'Desk feet on office floor');
  near(desk.max.y - desk.min.y, .75, 'Desk height');
  near(new THREE.Box3().setFromObject(top, true).getSize(new THREE.Vector3()).y, .025, 'Desktop thickness');
  near(desk.min.x - monitor.min.x, .01, 'Desk cable gap');
  const cable = bounds('ff_kantoor_monitorkabel');
  near(cable.min.x - monitor.min.x, .001, 'Cable clearance from wall');
  near(desk.min.x - cable.max.x, .001, 'Cable clearance from desktop');
  near(cable.max.z - cable.min.z, .032, 'Cable lateral bend');
  near(cable.min.y, desk.max.y - .10, 'Cable below desktop');
  near(cable.max.y, monitor.getCenter(new THREE.Vector3()).y - .065, 'Cable reaches bracket');
  near(desk.max.x - desk.min.x, .90, 'Desk depth');
  near(desk.max.z - desk.min.z, 1.80, 'Desk width');
  near(monitor.min.x, 2.48, 'Monitor mount against partition');
  near(monitor.max.x - monitor.min.x, .065, 'Monitor projection');
  near(monitor.min.y - desk.max.y, .15, 'Monitor above desktop');
  near(monitor.getCenter(new THREE.Vector3()).z, desk.getCenter(new THREE.Vector3()).z, 'Monitor alignment');
  const chair = bounds('ff_kantoor_bureaustoel');
  near(chair.min.y, desk.min.y, 'Office chair on floor');
  near(chair.max.y - chair.min.y, 1.06, 'Office chair height');
  near(desk.max.x - chair.min.x, .18, 'Front caster under desk');
  near(chair.getCenter(new THREE.Vector3()).z, monitor.getCenter(new THREE.Vector3()).z, 'Office chair alignment');
  const sling = meshes('ff_kantoor_bureaustoel').find(mesh => mesh.name === 'office_chair_sling')!;
  const seat = sling.geometry.attributes.position;
  const mid = (row: number) => new THREE.Vector3().fromBufferAttribute(seat, row * 49 + 24).applyMatrix4(sling.matrixWorld);
  near(mid(24).y - chair.min.y, .50, 'Office seat height');
  near(mid(40).x - mid(0).x, .47, 'Office seat depth facing desk');
  const roll = doors.find(d => d.id === 'ff_kantoor_bureaustoel')!;
  if (!roll.hoverOnly) throw new Error('Office chair must return on pointer exit');
  const swivel = roll.pivots[0].group;
  const carriage = swivel.parent!;
  const start = carriage.getWorldPosition(new THREE.Vector3());
  const travel = chair.clone();
  // The seat tucks under the top. Check the actual parts separately from the legs.
  const deskParts = meshes('ff_kantoor_bureau').map(part => new THREE.Box3().setFromObject(part, true));
  const chairParts = meshes('ff_kantoor_bureaustoel');
  roll.isHovered = true;
  for (let i = 0; i <= 35; i++) {
    if (i) house.doorManager.update(.02);
    carriage.updateWorldMatrix(true, true);
    const pose = new THREE.Box3();
    for (const part of chairParts) {
      const partBox = new THREE.Box3().setFromObject(part, true);
      // The continuous seat/back spans the desktop height even when the seat clears it.
      for (const box of deskParts) {
        if (!box.intersectsBox(partBox)) continue;
        const { index, attributes: { position } } = part.geometry;
        const triangle = new THREE.Triangle();
        const vertex = (v: THREE.Vector3, j: number) =>
          v.fromBufferAttribute(position, index ? index.getX(j) : j).applyMatrix4(part.matrixWorld);
        for (let j = 0; j < (index?.count ?? position.count); j += 3) {
          vertex(triangle.a, j);
          vertex(triangle.b, j + 1);
          vertex(triangle.c, j + 2);
          if (box.intersectsTriangle(triangle)) throw new Error('Office chair hits desk');
        }
      }
      pose.union(partBox);
    }
    if (pose.max.x >= 5.57 || Math.abs(pose.min.y - chair.min.y) > .0003) {
      throw new Error('Office chair hits furniture or wall, or leaves the floor');
    }
    travel.union(pose);
  }
  const end = carriage.getWorldPosition(new THREE.Vector3());
  near(end.x - start.x, .32, 'Office chair rolls away from desk');
  near(end.z - start.z, -.32 * Math.tan(THREE.MathUtils.degToRad(30)), 'Office chair arcs towards window');
  near(swivel.rotation.y, THREE.MathUtils.degToRad(34), 'Office chair swivel');
  roll.isHovered = false;
  for (let i = 0; i < 35; i++) house.doorManager.update(.02);
  carriage.updateWorldMatrix(true, true);
  near(carriage.getWorldPosition(new THREE.Vector3()).distanceTo(start), 0, 'Office chair returns');
  near(swivel.rotation.y, 0, 'Office chair faces desk again');

  const office = bounds('room_ff_kantoor');
  const windowCabinet = bounds('ff_kantoor_kast_raam');
  const doorCabinet = bounds('ff_kantoor_kast_deur');
  const plant = bounds('ff_kantoor_strelitzia');
  near(plant.min.y, office.max.y, 'Strelitzia on office floor');
  near(plant.max.y - plant.min.y, 1.536, 'Strelitzia height including pot');
  near(plant.max.x - plant.min.x, .72, 'Strelitzia width');
  near(plant.max.z - plant.min.z, .80, 'Strelitzia depth');
  if (plant.min.z <= office.min.z || plant.max.x >= office.max.x || plant.max.z >= windowCabinet.min.z ||
      plant.intersectsBox(bounds('ff_wcd_kantoor_achter_rechts')) || plant.intersectsBox(travel)) {
    throw new Error('Office plant must clear the walls, cabinets, outlet and chair');
  }
  const balcony = doors.find(d => d.id === 'ff_win_rear_kantoor')!;
  for (const { group, closedAngle, openAngle } of balcony.pivots) {
    const initial = group.rotation.y;
    for (let i = 0; i <= 18; i++) {
      group.rotation.y = THREE.MathUtils.lerp(closedAngle, openAngle, i / 18);
      if (new THREE.Box3().setFromObject(group, true).intersectsBox(plant)) {
        throw new Error('Office balcony door hits plant');
      }
    }
    group.rotation.y = initial;
    group.updateMatrixWorld(true);
  }
  near(windowCabinet.max.z, doorCabinet.min.z, 'Office cabinets side by side');
  near(office.max.z - doorCabinet.max.z, .012, 'Office cabinets against door-wall skirting');
  if (windowCabinet.min.z <= bounds('ff_wcd_kantoor_achter_rechts').max.z) {
    throw new Error('Office cabinets cover the rear outlet');
  }
  for (const [side, cabinet] of [['raam', windowCabinet], ['deur', doorCabinet]] as const) {
    near(cabinet.min.y, office.max.y, 'Office cabinet on floor');
    near(office.max.x - cabinet.max.x, .012, 'Office cabinet against skirting');
    near(cabinet.max.x - cabinet.min.x, .42, 'Office cabinet depth');
    near(cabinet.max.y - cabinet.min.y, 1.93, 'Office cabinet height');
    near(cabinet.max.z - cabinet.min.z, 1.20, 'Office cabinet width');
    const fronts = doors.filter(d => d.id.startsWith(`ff_kantoor_kast_${side}_door_`));
    if (fronts.length !== 6) throw new Error('Expected six doors per office cabinet');
    for (const door of fronts) {
      const { group, closedAngle, openAngle } = door.pivots[0];
      for (let i = 0; i <= 18; i++) {
        group.rotation.y = THREE.MathUtils.lerp(closedAngle, openAngle, i / 18);
        const leaf = new THREE.Box3().setFromObject(group, true);
        if (leaf.intersectsBox(travel) || leaf.min.z < cabinet.min.z || leaf.max.z > cabinet.max.z) {
          throw new Error(door.id + ' swings into chair travel or beyond cabinet sides');
        }
        if (i === 18) near(cabinet.min.x - leaf.min.x, .597, door.id + ' opens towards desk');
      }
      group.rotation.y = closedAngle;
      group.updateMatrixWorld(true);
    }
  }
  const officeDoor = doors.find(d => d.id === 'ff_door_kantoor')!;
  for (const { group, closedAngle, openAngle } of officeDoor.pivots) {
    const initial = group.rotation.y;
    for (let i = 0; i <= 30; i++) {
      group.rotation.y = THREE.MathUtils.lerp(closedAngle, openAngle, i / 30);
      const doorBounds = new THREE.Box3().setFromObject(group, true);
      if (doorBounds.intersectsBox(travel)) throw new Error('Office door hits chair');
      if (doorBounds.intersectsBox(desk)) {
        throw new Error('Office door hits desk');
      }
    }
    group.rotation.y = initial;
    group.updateMatrixWorld(true);
  }

  const rim = bounds('gf_hal_schoonloopmat').max.y;
  clearAbove('gf_door_entrance', rim);
  clearAbove('gf_hal_meterkast_door', rim);
  const patio = house.staggeredAssets.filter(a => a.id.startsWith('patio_tile_'));
  if (patio.length !== 14) throw new Error('Expected two rows of seven B13 tiles');
  clearAbove('gf_door_rear_garden', Math.max(...patio.map(a => new THREE.Box3().setFromObject(a.object).max.y)));
  for (const id of ['gf_door_entrance', 'gf_door_rear_garden', 'ff_win_front_french', 'ff_win_rear_kantoor']) {
    const sill = house.root.getObjectByName(id + '_exterior_sill');
    if (!(sill instanceof THREE.Mesh) || sill.material !== house.materialMap.get('threshold_anthracite_stone')) {
      throw new Error('Missing §25 anthracite sill ' + id);
    }
    clearAbove(id, new THREE.Box3().setFromObject(sill).max.y);
  }

  const tile = bounds('room_gf_woonkamer_front').max.y;
  for (const id of ['gf_ava_woonkamer', 'gf_ficus_woonkamer', 'gf_vloerlamp_woonkamer',
    'gf_dracaena', 'gf_blanket_basket', 'gf_dressoir_woonkamer', 'gf_eetkamer_eettafel']) {
    near(bounds(id).min.y, tile, id + ' base on tile');
  }
  near(bounds('gf_candle_jar').min.y, bounds('gf_salontafel_woonkamer').max.y - .025, 'Candle on tray');
  near(bounds('gf_dressoir_decor').min.y, bounds('gf_dressoir_woonkamer').max.y, 'Sideboard decor');
  near(bounds('gf_dressoir_woonkamer').max.x, bounds('gf_wcd_woonkamer_midden_rechts').min.x, 'Sideboard against outlet');

  // Test individual seats and legs. The overall chair and table boxes overlap by design.
  const legs = meshes('gf_eetkamer_eettafel').filter(m => m.name.startsWith('leg_'))
    .map(m => new THREE.Box3().setFromObject(m, true));
  const chairs = PLACED_ASSETS.filter(a => a.prefabId === 'dining_chair_niki');
  if (legs.length !== 6 || chairs.length !== 6) throw new Error('Incomplete dining set');
  for (const chair of chairs) {
    near(bounds(chair.id).min.y, tile, chair.id + ' feet on tile');
    const slide = doors.find(d => d.id === chair.id)?.slides?.[0];
    const seat = meshes(chair.id).find(m => m.name === 'niki_seat_cushion');
    if (!slide?.onUpdate || !seat) throw new Error('Missing sliding seat ' + chair.id);
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      slide.onUpdate(THREE.MathUtils.lerp(slide.closedPos, slide.openPos, t), t);
      seat.updateWorldMatrix(true, false);
      const box = new THREE.Box3().setFromObject(seat, true);
      if (legs.some(leg => leg.intersectsBox(box))) throw new Error(`${chair.id} touches a table leg at ${t}`);
    }
    slide.onUpdate(slide.closedPos, 0);
    slide.group.updateWorldMatrix(true, true);
  }
  near(bounds('back_garden_light_path_1').getSize(new THREE.Vector3()).x, .12, 'Garden light diameter');
  if (!meshes('gf_uitbouw_regenpijp_achter').some(m => m.material === house.materialMap.get('rain_pipe_pvc'))) {
    throw new Error('Expected grey PVC downpipe per §25');
  }
  // Check all four SYLTHOLM pieces against the paving and the existing accessories.
  const terrace = bounds('lounge_terrace_tile_0_0').union(bounds('lounge_terrace_tile_5_4'));
  const occupied = [bounds('back_garden_terrace_planters'), bounds('back_garden_lounge_lantern')];
  for (const [part, width, depth, height] of [
    ['sofa', 1.5, .755, .711], ['chair_left', .71, .755, .711],
    ['chair_right', .71, .755, .711], ['table', 1.003, .55, .41],
  ] as const) {
    const id = 'back_garden_lounge_' + part;
    const footprint = bounds(id);
    near(footprint.min.y, terrace.max.y, id + ' on paving');
    if (footprint.min.x < terrace.min.x || footprint.max.x > terrace.max.x ||
        footprint.min.z < terrace.min.z || footprint.max.z > terrace.max.z ||
        occupied.some(box => box.intersectsBox(footprint))) {
      throw new Error(id + ' outside lounge terrace or overlapping furniture');
    }
    occupied.push(footprint);

    // Measure the actual vertices in furniture space, including the angled chairs.
    const pieces = meshes(id);
    const inverse = pieces[0].parent!.matrixWorld.clone().invert();
    const local = new THREE.Box3();
    const point = new THREE.Vector3();
    for (const mesh of pieces) {
      const matrix = new THREE.Matrix4().multiplyMatrices(inverse, mesh.matrixWorld);
      const vertices = mesh.geometry.attributes.position;
      for (let i = 0; i < vertices.count; i++) {
        local.expandByPoint(point.fromBufferAttribute(vertices, i).applyMatrix4(matrix));
      }
    }
    near(local.min.x, -width / 2, id + ' left');
    near(local.max.x, width / 2, id + ' right');
    near(local.min.z, -depth / 2, id + ' rear');
    near(local.max.z, depth / 2, id + ' front');
    near(footprint.max.y - terrace.max.y, height, id + ' height');
    const surface = pieces.find(m => m.name === (part === 'table' ? 'tabletop_slats' : 'armrests_and_legs'));
    if (!surface) throw new Error('Missing tabletop or armrests on ' + id);
    near(new THREE.Box3().setFromObject(surface, true).max.y - terrace.max.y,
      part === 'table' ? .41 : .54, id + ' surface height');
  }
  console.log('  ✓ Slabs, floor areas, door clearances, thresholds, dining chair travel and SYLTHOLM lounge set');
}
