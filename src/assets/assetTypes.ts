import * as THREE from 'three';
import { Dimension, ProvenanceType } from '../model/units';
import { MaterialId } from '../model/materials';
import { FloorLayerId } from '../model/houseData';
import { InteractiveDoorPivot, InteractiveDoorSlide } from '../viewer/interactiveDoors';

/**
 * Target Dimensions for an Asset in Canonical Metres.
 * Every asset builder MUST construct its geometry to fit these exact dimensions:
 * - X spans [-width/2, +width/2]
 * - Y spans [0, height] (Y = 0 rests flush on the floor slab)
 * - Z spans [-depth/2, +depth/2] (+Z is the front of the asset when rotationDeg = 0)
 */
export interface AssetDimensions {
  width: Dimension;  // X-axis size at 0° rotation
  depth: Dimension;  // Z-axis size at 0° rotation
  height: Dimension; // Y-axis vertical height from floor
}

export interface InteractiveDoorRegistration {
  onClick?: (hit: THREE.Intersection) => void;
  clickOnly?: boolean;
  hoverOnly?: boolean;
  /** Optional suffix if an asset has multiple interactive doors or sliding drawers (e.g. 'left', 'drawer_tl') */
  subId?: string;
  pivots?: InteractiveDoorPivot[];
  slides?: InteractiveDoorSlide[];
  triggerMeshes: THREE.Object3D[];
}

export type NightShader = Pick<THREE.ShaderMaterial, 'uniforms'>;

// Source relative to an existing fixture part. Position and direction are
// resolved once, after mounting and before the scroll animation starts.
export interface FixtureEmitter {
  anchor: THREE.Object3D;
  offset?: [number, number, number];
  axis?: [number, number, number]; // local down by default
  softRadius?: number; // near-field diffusion radius in metres for paired wall lenses
  halfAngle?: number; // degrees at half power, omitted for omnidirectional light
  lumens: number; // emitted flux assigned to this sample, after shade losses
  reach: number;
  kelvin?: number;
}

export interface AssetBuilderContext {
  /** Exact target width (X), depth (Z), and height (Y) in metres */
  width: number;
  depth: number;
  height: number;
  hoverTurnDeg?: number;
  /** In a shared frame only the centre switch builds the faceplate. */
  switchFrame?: 'centre' | 'insert';
  /** Retrieve a shared scene material by semantic MaterialId (or create a custom diorama material) */
  getMat: (id: MaterialId) => THREE.MeshStandardMaterial;
  /**
   * Optional hook to register hover-to-open / click-to-pin hinged doors on furniture assets
   * (e.g. wardrobes, kitchen cabinets, refrigerators). Mark invisible trigger meshes with
   * `mesh.userData.isInteractiveTrigger = true` so they are excluded from shadow and mesh registration.
   */
  registerInteractiveDoor?: (registration: InteractiveDoorRegistration) => void;
  /** Supplied when the asset is placed in the house. */
  floor?: FloorLayerId;
  registerEmitter?: (source: FixtureEmitter) => void;
  /** Drive a lens or halo's uNightStrength or uNightFactor with its circuit. */
  registerNightShader?: (material: NightShader) => void;
}

export interface AssetPrefabDefinition {
  prefabId: string;
  defaultLabel: string;
  defaultDimensions: AssetDimensions;
  /**
   * Procedural 3D builder returning a THREE.Group with origin (0, 0, 0) at bottom-center.
   */
  build3D: (ctx: AssetBuilderContext) => THREE.Group;
}

export interface PlacedAssetSpec {
  id: string;
  prefabId: string;
  label?: string;
  /** Which floor layer this object belongs to (moves with that floor during scroll!) */
  floor: FloorLayerId;
  /** World X and Z coordinates (in metres) of the asset's center point */
  positionXZ: [number, number];
  /** Optional vertical offset from the layer datum. Use FLOOR_FINISH_TOP for furniture on tile or oak. */
  elevationOffsetY?: number;
  /** Rotation around the vertical Y axis in degrees (counter-clockwise from +Z) */
  rotationDeg?: number;
  /** Signed turn around Y while the asset is hovered. */
  hoverTurnDeg?: number;
  /** In a shared frame only the centre switch builds the faceplate. */
  switchFrame?: 'centre' | 'insert';
  /** Optional instance-specific dimension overrides */
  dimensionsOverride?: Partial<AssetDimensions>;
  /**
   * When true, this asset is part of the fixed floor construction (e.g. built-in meterkast):
   * it is added directly to the floor group with category `'construction'` and moves in lockstep
   * with its floor rather than dropping in as a staggered secondary/furniture asset.
   */
  partOfFloor?: boolean;
  /** Keep the room datum and lights on floor, mounting the fixture on the layer above. */
  ceilingMounted?: boolean;
  /** Seat the top face against the ceiling or local roof slope. */
  flushToCeiling?: boolean;
  /** Share the drop timing of the supporting furniture. */
  staggerWith?: string;
  provenance?: ProvenanceType;
  source?: string;
}
