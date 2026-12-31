import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { cm } from '../../model/units';
import type { AssetPrefabDefinition } from '../assetTypes';

const diameter = cm(10, 'assumed', 'Ronde centraaldoosplaat');
export const ceilingCover: AssetPrefabDefinition = {
  prefabId: 'ceiling_cover', defaultLabel: 'Witte afdekplaat',
  defaultDimensions: { width: diameter, depth: diameter, height: cm(.4, 'assumed', 'Dunne kunststof plaat') },
  build3D: ({ width, height }) => {
    const group = new THREE.Group();
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(width / 2, width / 2 - .001, height, 40),
      new THREE.MeshStandardMaterial({ color: 0xfaf9f6, roughness: .92 }));
    plate.position.y = height / 2;
    group.add(plate);
    return group;
  },
};

const measure = (value: number) => cm(value, 'user_supplied', 'Maatfoto hanglamp eetkamer');
export const diningPendant: AssetPrefabDefinition = {
  prefabId: 'dining_pendant', defaultLabel: 'Hanglamp champagneglas · 9 lichts',
  defaultDimensions: { width: measure(130), depth: measure(37), height: measure(130) },
  build3D: ({ getMat, registerEmitter, registerNightShader }) => {
    const group = new THREE.Group();
    const matte = (color: number) => new THREE.MeshStandardMaterial({ color, roughness: .85 });
    const champagne = matte(0xc4aa90), cord = matte(0x887361), trim = matte(0x635346);
    const glow = getMat('garden_lamp_glow');
    const uNightStrength = { value: 0 };
    registerNightShader?.({ uniforms: { uNightStrength } });
    // Approximate broad window reflections in world space without a cubemap.
    function blownGlass(tint: number, density: number) {
      return new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide,
        uniforms: { uNightStrength, tint: { value: new THREE.Color(tint) }, density: { value: density } },
        vertexShader: `
          varying vec3 vN, vEye;
          void main() {
            vec4 p = modelViewMatrix * vec4(position, 1.);
            vEye = isOrthographic ? vec3(0.,0.,1.) : -p.xyz;
            vN = normalMatrix * normal;
            gl_Position = projectionMatrix * p;
          }`,
        fragmentShader: `
          varying vec3 vN, vEye;
          uniform float density, uNightStrength;
          uniform vec3 tint;
          void main() {
            vec3 n = normalize(vN), eye = normalize(vEye);
            float edge = pow(clamp(1. - abs(dot(n, eye)), 0., 1.), 3.);
            vec3 r = reflect(-eye, n) * mat3(viewMatrix);
            vec2 pane = abs(vec2(abs(r.x) - .42, r.y + .08));
            float shine = (1. - smoothstep(.10,.16,pane.x)) *
                          (1. - smoothstep(.28,.39,pane.y)) * smoothstep(.42,.85,abs(r.z));
            shine *= .35 + .65 * smoothstep(.008,.028,pane.x);
            shine += .32 * smoothstep(.91,1.,r.y);
            float lit = clamp(uNightStrength,0.,1.);
            vec3 body = tint * (.37 + .32 * r.y) + lit * vec3(.52,.19,.035) * (.28 + edge);
            vec3 color = mix(body, vec3(1.,.96,.89), shine);
            float alpha = density + .52 * edge + .48 * shine;
            gl_FragColor = vec4(color, min(.91,alpha) * (gl_FrontFacing ? 1. : .38));
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      });
    }
    const glass = blownGlass(0xd4ac84, .125);
    const bulbGlass = blownGlass(0xffb95b, .20);
    const lip = blownGlass(0xbc926a, .38);
    const filament = new THREE.MeshStandardMaterial({
      name: 'amber_bulb', color: 0xea9c35, emissive: 0xffb343, emissiveIntensity: 0,
    });
    function add(geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number) {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(x, y, z);
      group.add(mesh);
      return mesh;
    }
    function cylinder(x: number, z: number, bottom: number, top: number, r: number, mat: THREE.Material) {
      return add(new THREE.CylinderGeometry(r, r, top - bottom, r < .005 ? 8 : 32),
        mat, x, (bottom + top) / 2, z);
    }
    // Rounded plan with a thin champagne face and inset dark backing.
    for (const [w, d, h, y, mat] of [
      [1.30, .37, .006, 1.273, champagne], [1.28, .35, .024, 1.288, trim],
    ] as const) {
      const plate = new RoundedBoxGeometry(w, .14, d, 5, .068);
      plate.scale(1, h / .14, 1);
      add(plate, mat, 0, y, 0);
    }
    for (const x of [-.35, .35]) cylinder(x, 0, 1.264, 1.27, .006, champagne);
    function suspension(x: number, z: number, top: number) {
      cylinder(x, z, top, 1.27, .0019, cord);
      for (const y of [top, 1.255]) cylinder(x, z, y, y + .015, .006, champagne);
    }
    // Heights and stagger inferred from the front elevation.
    for (const [x, z, y] of [[-.46,.115,.47], [-.23,-.115,0], [.23,-.115,.20], [.46,.115,.39]]) {
      suspension(x, z, y + .28);
      cylinder(x, z, y + .0002, y + .28, .0275, champagne);
      cylinder(x, z, y + .0001, y + .001, .025, trim);
      const lens = cylinder(x, z, y, y + .001, .022, glow);
      registerEmitter?.({ anchor: lens, offset: [0,-.006,0], lumens: 150, halfAngle: 32, reach: 2, kelvin: 2700 });
    }
    function turned(profile: number[][]) {
      const curve = new THREE.SplineCurve(profile.map(([r,y]) => new THREE.Vector2(r,y)));
      return new THREE.LatheGeometry(curve.getPoints(36), 48);
    }
    for (const [x,z,y,tall] of [[-.52,-.065,.40,0], [-.19,.065,.41,1], [0,-.065,.15,0],
      [.19,.065,.55,0], [.52,-.065,.30,1]]) {
      const h = tall ? .18 : .15;
      const top = y + h;
      suspension(x, z, top + .075);
      cylinder(x,z,top,top + .075,.020,champagne);
      cylinder(x,z,top,top + .008,.030,champagne);
      cylinder(x,z,top - .011,top,.021,trim);
      cylinder(x,z,top - .022,top - .011,.013,trim);
      for (let i = 0; i < 3; i++) {
        const ring = top - .013 - i * .0035;
        cylinder(x,z,ring - .0016,ring,.014,champagne);
      }
      const shade = turned(tall
        ? [[.047,.012],[.051,.006],[.073,.001],[.099,.008],[.114,.029],[.12,.09],
           [.115,.134],[.099,.158],[.072,.173],[.042,.179],[.021,h]]
        : [[.047,.012],[.051,.006],[.078,.001],[.098,.013],[.114,.039],[.12,.074],
           [.113,.105],[.095,.128],[.066,.143],[.038,.149],[.021,h]]);
      add(shade, glass, x,y,z);
      add(new THREE.TorusGeometry(.047,.0018,8,48),lip,x,y+.012,z).rotation.x = Math.PI / 2;
      const bulb = turned(tall
        ? [[0,0],[.012,.002],[.026,.012],[.032,.031],[.029,.05],[.017,.082],[.013,.094],[.013,.105]]
        : [[0,0],[.014,.003],[.029,.015],[.035,.035],[.029,.054],[.015,.068],[.013,.074]]);
      const base = top - (tall ? .125 : .094);
      add(bulb, bulbGlass, x,base,z);
      // Four inclined LED filaments between the thin leads and central glass stem.
      const low = base + .018, high = base + (tall ? .074 : .054);
      cylinder(x,z,low - .003,top - .02,.003,bulbGlass);
      for (let i = 0; i < 4; i++) {
        const angle = i * Math.PI / 2 + x;
        const point = (r: number, level: number) =>
          new THREE.Vector3(r * Math.cos(angle), level, r * Math.sin(angle));
        const start = point(.013, low), end = point(.007, high);
        const wire = new THREE.CatmullRomCurve3([point(.002,low), point(.009,low - .003), start]);
        add(new THREE.TubeGeometry(wire, 6, .00045, 5), trim, x,0,z);
        add(new THREE.TubeGeometry(new THREE.LineCurve3(start,end),1,.00155,8), filament,x,0,z);
        add(new THREE.TubeGeometry(new THREE.LineCurve3(end,point(.005,top - .021)),1,.0005,5),trim,x,0,z);
      }
      registerEmitter?.({ anchor: group, offset: [x,base+.04,z], lumens: 180, reach: 2.8, kelvin: 2400 });
    }
    return group;
  },
};
