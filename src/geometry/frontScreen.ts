import * as THREE from 'three';
import type { MaterialId } from '../model/materials';
import type { InteractiveDoor } from '../viewer/interactiveDoors';
import type { RegisterMeshFn } from './houseBuilder';

// Composite the window before default-order transparent objects such as the garden trees.
export const SOUTH_GLASS_ORDER = -2;

// Local to the south window, with positive Z facing the street.
export function buildFrontScreen(
  parent: THREE.Group, width: number, height: number, frameFace: number,
  getMat: (id: MaterialId) => THREE.MeshStandardMaterial,
  registerMesh: RegisterMeshFn, registerDoor?: (door: InteractiveDoor) => void,
) {
  const box = 0.085;
  const guide = 0.035;
  const hem = 0.036;
  const top = height / 2 - box;
  const bottom = -height / 2 + 0.024; // Above the sloping ceramic sill
  const z = frameFace + 0.034;
  const meta = {
    label: 'Ritsscreen zuid · klik om te bedienen',
    dimensionsLabel: `${Math.round(width * 100)} × ${Math.round(height * 100)} cm · kast 85 mm`,
    floor: 'ground', provenance: 'assumed',
    source: 'Ontwerp op kozijnmaat, ScreenDirect ritsscreen met rechte kast. E04b rechtsboven volgens 55.1. Profielen indicatief.',
  } as const;

  function part(id: string, w: number, h: number, d: number, x: number, y: number, depth: number,
    material: MaterialId = 'window_frame_cream') {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), getMat(material));
    mesh.position.set(x, y, depth);
    parent.add(mesh);
    return registerMesh(mesh, material, { ...meta, id: 'gf_screen_' + id });
  }

  const housing = part('housing', width, box, box, 0, top + box / 2, frameFace + box / 2);
  const slot = part('slot', width - 2 * guide, 0.003, 0.016, 0, top, z, 'roof_tile_anthracite');
  const guides = [-1, 1].map(side => {
    const x = side * (width - guide) / 2;
    const rail = part('rail_' + side, guide, top - bottom, 0.048, x, (top + bottom) / 2, frameFace + 0.024);
    part('zip_' + side, 0.003, top - bottom, 0.012, x - side * guide / 2, (top + bottom) / 2, z, 'roof_tile_anthracite');
    return rail;
  });

  // E04b enters the motor end inside the cassette.
  const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.06, 8), getMat('roof_tile_anthracite'));
  cable.rotation.x = Math.PI / 2;
  cable.position.set(width / 2 - 0.04, height / 2 - 0.03, frameFace + 0.03);
  parent.add(cable);
  registerMesh(cable, 'roof_tile_anthracite', { ...meta, id: 'gf_screen_e04b', label: 'Voedingskabel E04b' });

  const start = top - hem / 2;
  const end = bottom + hem / 2;
  const bar = part('bar', width - 2 * guide - 0.004, hem, 0.022, 0, start, z);
  const fabric = part('fabric', width - 2 * guide, 1, 0.001, 0, top, z, 'screen_fabric_sage');
  // The panes have different centres. Distance sorting alone can draw either
  // pane over the screen at oblique angles. Composite the cloth after both.
  fabric.renderOrder = SOUTH_GLASS_ORDER + 1;
  function lower(y: number) {
    bar.position.y = y;
    const drop = start - y;
    fabric.visible = drop > 0;
    fabric.scale.y = Math.max(0.0001, drop);
    fabric.position.y = top - drop / 2;
  }
  lower(start);
  registerDoor?.({
    id: 'gf_screen_south', label: meta.label, floor: meta.floor,
    clickOnly: true, isHovered: false, isPinned: false, pivots: [],
    triggerMeshes: [housing, slot, ...guides, bar, fabric],
    slides: [{ group: bar, axis: 'y', closedPos: start, currentPos: start, openPos: end,
      speed: (start - end) / 2.4, onUpdate: lower }],
  });
}
