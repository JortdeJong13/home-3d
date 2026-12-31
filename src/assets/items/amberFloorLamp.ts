import * as THREE from 'three';
import { cm } from '../../model/units';
import { doubleOutletGangOffset, wallOutletDoublePrefab } from './wallOutlets';
import type { AssetPrefabDefinition, PlacedAssetSpec } from '../assetTypes';

export const amberFloorLamp: AssetPrefabDefinition = {
  prefabId: 'amber_floor_lamp',
  defaultLabel: 'Vloerlamp met vijf amberkleurige glazen bollen',
  defaultDimensions: {
    width: cm(25, 'user_supplied', 'Totale breedte'),
    depth: cm(25, 'assumed', 'Ronde voet op de referentiefoto'),
    height: cm(160, 'user_supplied', 'Hoogte inclusief bovenste bol'),
  },
  build3D({ width, depth, height, registerEmitter }) {
    const lamp = new THREE.Group();
    const black = new THREE.MeshStandardMaterial({ color: 0x242123, roughness: 0.88 });
    const brass = new THREE.MeshStandardMaterial({ color: 0xb47c42, roughness: 0.85 });
    const glass = new THREE.MeshStandardMaterial({
      color: 0xe7a352, transparent: true, opacity: 0.33, depthWrite: false,
      roughness: 0.22, side: THREE.DoubleSide,
    });
    const bulb = new THREE.MeshStandardMaterial({
      color: 0xfff3d9, emissive: 0xffce81, emissiveIntensity: 1.5, roughness: 0.9,
    });

    bulb.name = 'amber_bulb';

    function cylinder(parent: THREE.Group, radius: number, bottom: number, top: number, material = black) {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, top - bottom, 48), material);
      mesh.position.y = (bottom + top) / 2;
      parent.add(mesh);
    }

    cylinder(lamp, 0.125, 0, 0.033);
    cylinder(lamp, 0.016, 0.033, 0.038);
    cylinder(lamp, 0.009, 0.038, 0.85);
    cylinder(lamp, 0.015, 0.85, 0.96);

    // Stagger the globes in depth so the front pair clears the taller stems.
    const radius = 0.05;
    const globe = new THREE.SphereGeometry(radius, 32, 24);
    const cup = new THREE.SphereGeometry(radius + 0.0005, 32, 8, 0, Math.PI * 2, Math.PI * 0.78, Math.PI * 0.22);
    const capsule = new THREE.CapsuleGeometry(0.012, 0.026, 6, 16);
    const up = new THREE.Vector3(0, 1, 0);
    for (const [x, y, z] of [
      [0.075, 1.60 - radius, -0.023],
      [-0.018, 1.454, -0.075],
      [-0.075, 1.395, -0.012],
      [-0.042, 1.331, 0.075],
      [0.055, 1.26, 0.061],
    ]) {
      const centre = new THREE.Vector3(x, y, z);
      const start = new THREE.Vector3(x, 0, z).setLength(0.009);
      start.y = 0.955;
      const control = start.clone();
      control.y += (y - start.y) * 0.64;
      const arc = new THREE.QuadraticBezierCurve3(start, control, centre);
      const axis = arc.getTangent(1);
      const end = centre.clone().addScaledVector(axis, -radius);
      const stem = new THREE.QuadraticBezierCurve3(start, control, end);
      lamp.add(new THREE.Mesh(new THREE.TubeGeometry(stem, 24, 0.003, 8, false), black));

      const head = new THREE.Group();
      head.position.copy(centre);
      head.quaternion.setFromUnitVectors(up, axis);
      head.add(new THREE.Mesh(cup, black), new THREE.Mesh(capsule, bulb));
      cylinder(head, 0.009, -0.051, -0.032);
      cylinder(head, 0.011, -0.032, -0.018, brass);
      lamp.add(head);
      registerEmitter?.({ anchor: head, lumens: 180, reach: 3.2, kelvin: 2250 });
      const shade = new THREE.Mesh(globe, glass);
      shade.position.copy(centre);
      lamp.add(shade);
    }
    lamp.scale.set(width / 0.25, height / 1.60, depth / 0.25);
    return lamp;
  },
};

// Add the lead only in the furnished room, leaving the standalone lamp dimensions intact.
export function connectAmberLamp(lamp: THREE.Group, outlet: PlacedAssetSpec) {
  const { height, depth } = wallOutletDoublePrefab.defaultDimensions;
  const socketY = (outlet.elevationOffsetY ?? 0) + height.metres / 2 - doubleOutletGangOffset(height.metres);
  const lead = new THREE.Group();
  lead.name = 'amber_lamp_power_lead';
  lead.position.set(outlet.positionXZ[0], socketY, outlet.positionXZ[1]);
  lead.rotation.y = THREE.MathUtils.degToRad(outlet.rotationDeg ?? 0);
  lead.translateZ(depth.metres / 2);
  const black = new THREE.MeshStandardMaterial({ color: 0x242123, roughness: 0.9 });
  const plug = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.019, 0.028, 32), black);
  plug.rotation.x = Math.PI / 2;
  plug.position.z = 0.0135;
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.004, 0.026, 16), black);
  grip.position.set(0, -0.022, 0.018);
  lead.add(plug, grip);

  // Local +Z points into the room. Bend down to the finished floor, then towards the base.
  const floor = lamp.position.y + 0.0025 - socketY;
  const base = lead.worldToLocal(lamp.position.clone()).setY(floor);
  const bend = new THREE.Vector3(-0.035, floor, 0.054);
  const exit = base.clone().lerp(bend, 0.123 / bend.distanceTo(base));
  const path = new THREE.CurvePath<THREE.Vector3>();
  path.add(new THREE.CubicBezierCurve3(
    new THREE.Vector3(0, -0.033, 0.018),
    new THREE.Vector3(0, -0.13, 0.018),
    new THREE.Vector3(0, floor, 0.024), bend,
  ));
  path.add(new THREE.CubicBezierCurve3(
    bend, new THREE.Vector3(-0.07, floor, 0.084),
    exit.clone().lerp(bend, 0.3), exit.clone().setY(lamp.position.y + 0.015 - socketY),
  ));
  lead.add(new THREE.Mesh(new THREE.TubeGeometry(path, 64, 0.0025, 10, false), black));
  lamp.attach(lead);
}
