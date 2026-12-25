import * as THREE from 'three';
import { AssetBuilderContext, AssetPrefabDefinition } from '../assetTypes';
import { cm } from '../../model/units';

/**
 * Shared procedural builder for grey PVC rainwater downspouts (Regenpijp / HWA).
 * Local origin at bottom-center; -Z sits flush against the exterior wall face,
 * +Z faces outward.
 */
function buildRainPipe3D(
  ctx: AssetBuilderContext,
  includeHopper: boolean
): THREE.Group {
  const { depth, height, getMat } = ctx;
  const group = new THREE.Group();
  const zincMat = getMat('roof_daktrim_zinc');

  const pipeRadius = 0.04; // Ø 8 cm standard Dutch HWA downspout
  const wallClearance = 0.02;
  const pipeZ = -depth / 2 + wallClearance + pipeRadius;

  const collectorHeight = includeHopper ? rainPipeHwaCollectorPrefab.defaultDimensions.height.metres : 0;
  const pipeTopY = height - collectorHeight;
  if (includeHopper) {
    const collector = buildRainPipeCollector3D({ ...ctx, height: collectorHeight });
    collector.position.y = pipeTopY;
    group.add(collector);
  }

  const pipeMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(pipeRadius, pipeRadius, pipeTopY, 20),
    getMat('rain_pipe_pvc')
  );
  pipeMesh.position.set(0, pipeTopY / 2, pipeZ);
  group.add(pipeMesh);

  // Zinc wall mounting brackets (beugels) every ~0.95 m anchoring pipe to brick wall
  const startBracketY = Math.min(0.55, pipeTopY * 0.45);
  const bracketHeights: number[] = [];
  for (let by = startBracketY; by < pipeTopY - 0.12; by += 0.95) {
    bracketHeights.push(by);
  }
  for (const by of bracketHeights) {
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(pipeRadius + 0.005, pipeRadius + 0.005, 0.022, 20),
      zincMat
    );
    collar.position.set(0, by, pipeZ);
    group.add(collar);

    const stemLen = wallClearance + pipeRadius;
    const stem = new THREE.Mesh(
      new THREE.BoxGeometry(0.018, 0.018, stemLen),
      zincMat
    );
    stem.position.set(0, by, -depth / 2 + stemLen / 2);
    group.add(stem);
  }

  return group;
}

/** Collector box and tapered outlet only, for grouping with the floor/roof it drains from. */
function buildRainPipeCollector3D({ width, depth, height, getMat }: AssetBuilderContext): THREE.Group {
  const group = new THREE.Group();
  const zincMat = getMat('roof_daktrim_zinc');
  const pipeRadius = 0.04;
  const pipeZ = -depth / 2 + 0.02 + pipeRadius;
  const hopperH = 0.11;
  const hopperW = Math.min(width * 0.9, 0.135);
  const hopperD = Math.min(depth * 0.9, 0.125);
  const hopperY = height - hopperH / 2 - 0.015;
  const hopperZ = -depth / 2 + hopperD / 2;

  const hopperBody = new THREE.Mesh(new THREE.BoxGeometry(hopperW, hopperH, hopperD), zincMat);
  hopperBody.position.set(0, hopperY, hopperZ);
  group.add(hopperBody);

  const rimH = 0.022;
  const hopperRim = new THREE.Mesh(new THREE.BoxGeometry(width, rimH, depth), zincMat);
  hopperRim.position.set(0, height - rimH / 2, 0);
  group.add(hopperRim);

  const funnelH = 0.045;
  const funnel = new THREE.Mesh(
    new THREE.CylinderGeometry(pipeRadius * 1.45, pipeRadius * 1.08, funnelH, 18),
    zincMat
  );
  funnel.position.set(0, height - hopperH - funnelH / 2 - 0.01, pipeZ);
  group.add(funnel);

  return group;
}

/**
 * Exterior PVC Rainwater Downspout & Collector Hopper (Regenpijp / HWA met vergaarbak).
 */
export const rainPipeHwaPrefab: AssetPrefabDefinition = {
  prefabId: 'rain_pipe_hwa',
  defaultLabel: 'Regenpijp (HWA)',
  defaultDimensions: {
    width: cm(15, 'user_supplied', 'HWA vergaarbak & regenpijp breedte (15 cm)'),
    depth: cm(14, 'user_supplied', 'HWA vergaarbak & regenpijp diepte vanaf gevel (14 cm)'),
    height: cm(280, 'assumed', 'Hoogte tot onderkant daktrim berging (+2.80 m)'),
  },
  build3D: (ctx) => buildRainPipe3D(ctx, true),
};

/** Top collector assembly separated so it can animate with the upper floor roof. */
export const rainPipeHwaCollectorPrefab: AssetPrefabDefinition = {
  prefabId: 'rain_pipe_hwa_collector',
  defaultLabel: 'Vergaarbak HWA (zinken collector)',
  defaultDimensions: {
    width: cm(15, 'user_supplied', 'HWA vergaarbak breedte (15 cm)'),
    depth: cm(14, 'user_supplied', 'HWA vergaarbak diepte (14 cm)'),
    height: cm(16.5, 'calculated', 'Collector-assemblage: trechter 4.5 cm + bak 11 cm + bovenrand'),
  },
  build3D: (ctx) => buildRainPipeCollector3D(ctx),
};

/**
 * Straight PVC Rainwater Downspout Section (without top collector box) for multi-floor stacking.
 */
export const rainPipeHwaSectionPrefab: AssetPrefabDefinition = {
  prefabId: 'rain_pipe_hwa_section',
  defaultLabel: 'Regenpijp (HWA) Sectie',
  defaultDimensions: {
    width: cm(15, 'user_supplied', 'Uitlijning op breedte vergaarbak (15 cm), buis Ø 8 cm'),
    depth: cm(14, 'user_supplied', 'Uitlijning op diepte vergaarbak (14 cm)'),
    height: cm(260, 'user_supplied', 'Verdiepingshoogte HWA sectie (260 cm)'),
  },
  build3D: (ctx) => buildRainPipe3D(ctx, false),
};
