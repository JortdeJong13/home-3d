export const switchPitch = 0.071; // metres between centres in a shared frame

// VK-06 with B11a and B33 (55.1–55.3). Letters identify switched groups,
// not electrical breakers. Rocker order follows the model labels, not as-built wiring.
export const switchGroups = {
  gf_sw_hal_ab: ['a', 'b'],
  gf_sw_toilet_c: ['c'],
  gf_sw_woonkamer_de: ['d', 'e'],
  gf_sw_woonkamer_f: ['f'],
  gf_sw_keuken_eetkamer_hg: ['h', 'g'],
  gf_wcd_hal_toilet_combo: ['i'],
  ff_sw_overloop_i: ['i'],
  ff_sw_badkamer_jk: ['j', 'k'],
  ff_sw_kantoor_l: ['l'],
  ff_sw_slaapkamer2_nm_b33: ['n', 'm'],
  ff_wcd_overloop_combo: ['o'],
  sf_sw_overloop_o: ['o'],
  sf_sw_zolder_p: ['p'],
  gf_sw_berging_voor_q: ['q'],
  gf_wcd_berging_achter_combo: ['q'],
  ff_sw_inloopkast_u_b33: ['u'],
} as const;

export type LightGroup = typeof switchGroups[keyof typeof switchGroups][number];

interface CeilingPoint {
  id: string;
  floor: 'ground' | 'first' | 'second';
  group: Exclude<LightGroup, 'a' | 'k' | 'o' | 'u'>;
  positionXZ: [number, number];
  /** A separate placement can be offset from its feed. null reserves an unused box. */
  fixtureId?: string | null;
}

// Indicative centres in metres. The option sheets have conflicting title blocks.
// Assume the rear h feeds the island pendant. Attic points sit just left of the ridge.
export const ceilingPoints: CeilingPoint[] = [
  { id: 'gf_hal_b', floor: 'ground', group: 'b', positionXZ: [1.67, -5.87], fixtureId: 'gf_hal_stacy' },
  { id: 'gf_toilet_c', floor: 'ground', group: 'c', positionXZ: [2.19, -6.91] },
  { id: 'gf_woonkamer_d', floor: 'ground', group: 'd', positionXZ: [1.62, -2.12], fixtureId: 'gf_woonkamer_rail_d' },
  { id: 'gf_woonkamer_e', floor: 'ground', group: 'e', positionXZ: [4.29, -2.12], fixtureId: 'gf_woonkamer_rail_e' },
  { id: 'gf_doorgang_f', floor: 'ground', group: 'f', positionXZ: [4.29, -5.78], fixtureId: 'gf_doorgang_f_veluna' },
  { id: 'gf_eetkamer_g', floor: 'ground', group: 'g', positionXZ: [4.29, -8.75], fixtureId: null },
  { id: 'gf_eetkamer_g_uitbouw', floor: 'ground', group: 'g', positionXZ: [4.29, -11.15], fixtureId: 'gf_eetkamer_hanglamp' },
  { id: 'gf_keuken_h', floor: 'ground', group: 'h', positionXZ: [1.70, -8.75], fixtureId: null },
  { id: 'gf_keuken_h_uitbouw', floor: 'ground', group: 'h', positionXZ: [1.70, -11.15], fixtureId: 'gf_keuken_hanglamp' },
  { id: 'gf_berging_q', floor: 'ground', group: 'q', positionXZ: [-1.60, -10.65], fixtureId: 'gf_berging_plafondlamp' },
  { id: 'ff_overloop_i', floor: 'first', group: 'i', positionXZ: [2.34, -5.72], fixtureId: 'ff_overloop_i_veluna' },
  { id: 'ff_badkamer_j_voor', floor: 'first', group: 'j', positionXZ: [1.67, -6.76], fixtureId: 'ff_badkamer_j_voor_veluna' },
  { id: 'ff_badkamer_j_achter', floor: 'first', group: 'j', positionXZ: [1.67, -8.57], fixtureId: 'ff_badkamer_j_achter_veluna' },
  { id: 'ff_kantoor_l', floor: 'first', group: 'l', positionXZ: [3.86, -8.08], fixtureId: 'ff_kantoor_annelot' },
  { id: 'ff_slaapkamer_m', floor: 'first', group: 'm', positionXZ: [4.27, -2.01], fixtureId: 'ff_slaapkamer_m_linnen' },
  { id: 'ff_slaapkamer_n', floor: 'first', group: 'n', positionXZ: [1.64, -2.01], fixtureId: 'ff_slaapkamer_n_linnen' },
  { id: 'sf_zolder_p_voor', floor: 'second', group: 'p', positionXZ: [2.86, -2.13], fixtureId: 'sf_zolder_p_voor_marley' },
  { id: 'sf_zolder_p_achter', floor: 'second', group: 'p', positionXZ: [2.86, -8.21], fixtureId: 'sf_zolder_p_achter_marley' },
];

export const fixtureIdFor = (point: CeilingPoint) =>
  point.fixtureId === undefined ? point.id + '_spot' : point.fixtureId;

export const groupsBySwitch: ReadonlyMap<string, readonly LightGroup[]> = new Map(Object.entries(switchGroups));
export const pointByFixture = new Map<string, CeilingPoint>();
for (const point of ceilingPoints) {
  const id = fixtureIdFor(point);
  if (id) pointByFixture.set(id, point);
}

// Free-standing lights have their own controls. Outdoor path lights follow dusk.
export type Circuit = LightGroup | 'amber' | 'allan' | 'garden' | 'lantern';
export const lightLabels: Record<Circuit, string> = {
  a: 'Buitenlamp bij de voordeur', b: 'Hal', c: 'Toilet',
  d: 'Woonkamer links', e: 'Woonkamer rechts', f: 'Doorgang woonkamer',
  g: 'Eetkamer', h: 'Keuken en kookeiland', i: 'Overloop eerste verdieping',
  j: 'Badkamerplafond', k: 'Badkamerspiegel', l: 'Kantoor',
  m: 'Slaapkamer rechts', n: 'Slaapkamer links', o: 'Overloop zolder',
  p: 'Zolder', q: 'Berging', u: 'Inloopkast',
  amber: 'Vloerlamp woonkamer', allan: 'Leeslamp slaapkamer',
  lantern: 'Tuinlantaarn', garden: 'Tuinverlichting',
};

const otherLights: ReadonlyMap<string, Circuit> = new Map([
  ['gf_buitenlamp_voordeur', 'a'],
  ['ff_badkamer_spiegel', 'k'],
  ['ff_inloopkast_wandlamp', 'u'],
  ['sf_overloop_wandlamp', 'o'],
  ['gf_vloerlamp_woonkamer', 'amber'],
  ['ff_slaapkamer_vloerlamp_allan', 'allan'],
  ['back_garden_lounge_lantern', 'lantern'],
]);

export function circuitFor(id: string, prefabId: string): Circuit | undefined {
  return pointByFixture.get(id)?.group ?? otherLights.get(id)
    ?? (prefabId === 'garden_path_light' ? 'garden' : undefined);
}
