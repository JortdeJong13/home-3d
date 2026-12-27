import * as THREE from 'three';
import { cm } from '../../model/units';
import { AssetPrefabDefinition } from '../assetTypes';

// Closed contours in the 960 px frontal reference, with the origin at top left.
type Outline = [number, number][];
function contour(points: Outline) {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, y]) => new THREE.Vector3(x, -y, 0)), true);
  return curve.getPoints(points.length * 5).slice(0, -1).map(p => new THREE.Vector2(p.x, p.y));
}

// ExtrudeGeometry uses the original XY coordinates as its face UVs.
function embossed(bronze: boolean) {
  const size = 256;
  const pixels = new Uint8Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const wave = y + 9 * Math.sin(x * .063 + y * .025) + 4 * Math.sin(x * .12);
      const relief = bronze
        ? Math.sin(wave * .78) + .35 * Math.sin(wave * 1.56)
        : Math.sin(x * .56 + Math.sin(y * .32) + 2 * Math.sin((x + y) * .19))
          + .55 * Math.cos(y * .71 - x * .37);
      pixels[y * size + x] = 128 + 80 * relief;
    }
  }
  const bumpMap = new THREE.DataTexture(pixels, size, size, THREE.RedFormat);
  bumpMap.repeat.setScalar(1 / size);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.magFilter = THREE.LinearFilter;
  bumpMap.minFilter = THREE.LinearMipmapLinearFilter;
  bumpMap.generateMipmaps = bumpMap.needsUpdate = true;
  return new THREE.MeshStandardMaterial({
    color: bronze ? 0xd7ac7e : 0xbcb8aa, roughness: .84, metalness: .05, bumpMap, bumpScale: .65,
  });
}

const sketch = 'Maatschets wanddecoratie (± 2 cm)';
export const abstractWallArt: AssetPrefabDefinition = {
  prefabId: 'abstract_wall_art',
  defaultLabel: 'Wanddecoratie in zwart, brons en zilver',
  defaultDimensions: {
    width: cm(115, 'user_supplied', sketch),
    height: cm(48, 'user_supplied', sketch),
    depth: cm(5, 'assumed', 'Laagafstand geschat uit de sfeerfoto'),
  },
  build3D({ width, height, depth }) {
    const group = new THREE.Group();
    const black = new THREE.MeshStandardMaterial({ color: 0x242729, roughness: .86 });
    function plate(material: THREE.Material, z: number, outline: Outline, holes: Outline[] = []) {
      const shape = new THREE.Shape(contour(outline));
      shape.holes = holes.map(loop => new THREE.Path(contour(loop)));
      const geometry = new THREE.ExtrudeGeometry(shape, {
        depth: 2, bevelEnabled: false,
      });
      geometry.translate(0, 0, z);
      group.add(new THREE.Mesh(geometry, material));
    }
    function wire(path: Outline, z: number, radius = 1.35, closed = true) {
      const curve = new THREE.CatmullRomCurve3(path.map(([x, y]) => new THREE.Vector3(x, -y, z)), closed);
      group.add(new THREE.Mesh(new THREE.TubeGeometry(curve, path.length * 8, radius, 8, closed), black));
    }
    wire([[58,475],[947,488]], 3, 3, false);
    wire([[13,514],[904,527]], 3, 3, false);
    plate(embossed(true), 6, [
      [116,494],[128,435],[177,442],[240,404],[278,426],[323,507],[313,578],
      [247,567],[181,599],[160,579],[168,533],
    ]);
    plate(embossed(false), 6, [
      [548,443],[560,399],[604,380],[662,418],[730,382],[793,446],[852,455],
      [839,533],[805,568],[751,555],[705,594],[649,579],[598,593],[554,568],
    ]);

    // Fine overlapping loops stand proud of the two embossed panels.
    wire([[323,378],[278,351],[229,366],[194,424],[155,474],[166,515],[200,530],
      [251,524],[301,560],[349,570],[390,538],[388,459]], 14, 2);
    wire([[329,459],[264,415],[184,451],[114,507],[111,557],[155,596],[242,610],
      [308,637],[352,626],[376,588]], 18);
    wire([[557,521],[609,448],[683,369],[728,375],[774,438],[815,508],[792,580],
      [703,596],[616,623],[566,584]], 14);
    wire([[563,519],[580,459],[625,441],[663,417],[715,427],[777,432],[800,469],
      [786,507],[745,552],[709,619],[662,629],[604,600],[568,582]], 18, 1.8);
    wire([[560,626],[599,571],[597,515],[618,484],[661,484],[690,524],[744,568],
      [739,617],[687,647],[636,680],[591,662]], 22);

    // Pierced black sheet. The central motif is 45 cm high within the 48 cm frame.
    plate(black, 38, [
      [262,441],[275,399],[306,374],[358,381],[361,338],[380,304],[420,282],
      [464,284],[500,280],[522,296],[536,353],[534,417],[575,454],[566,500],
      [592,551],[580,580],[547,577],[528,622],[489,627],[455,662],[431,657],
      [408,631],[388,624],[366,592],[359,546],[318,532],[282,497],
    ], [
      [[394,407],[373,364],[385,319],[417,294],[456,294],[499,291],[519,309],
        [528,356],[504,334],[450,327],[407,336],[381,358],[388,388]],
      [[390,417],[359,396],[336,404],[298,397],[277,425],[287,473],[324,517],
        [350,529],[320,500],[312,462],[326,433],[354,415]],
      [[369,478],[353,461],[364,438],[409,434],[416,423],[404,379],[423,360],
        [451,370],[481,373],[501,413],[516,443],[492,402],[466,376],[435,378],
        [416,398],[421,432],[402,443],[380,445],[366,459]],
      [[398,400],[386,372],[399,349],[433,341],[455,339],[490,341],[496,351],
        [474,344],[454,345],[441,342],[418,347],[399,355],[391,375]],
      [[396,380],[407,359],[443,346],[487,354],[503,371],[511,401],[531,437],
        [532,485],[524,440],[498,399],[482,364],[449,362],[421,354],[406,368]],
      [[426,428],[425,395],[444,380],[465,383],[481,396],[459,389],[441,396]],
      [[461,445],[475,426],[491,428],[501,449],[503,480],[491,448],[480,441]],
      [[407,478],[416,461],[455,455],[427,467],[417,478]],
      [[427,438],[413,448],[392,467],[397,518],[408,518],[412,533],[428,560],
        [442,570],[451,568],[461,557],[447,562],[436,554],[433,538],[415,519],
        [414,486],[402,479],[407,458]],
      [[539,436],[564,458],[555,499],[581,544],[576,570],[548,545],[526,551],
        [533,538],[561,531],[540,490]],
      [[430,587],[454,577],[493,529],[516,508],[520,489],[532,512],[523,534],
        [513,555],[481,551],[453,583]],
      [[394,579],[406,593],[434,598],[482,564],[518,568],[522,556],[520,576],
        [497,571],[478,583],[463,585],[442,619],[430,604],[405,605]],
      [[370,539],[382,573],[404,616],[430,611],[438,629],[455,621],[473,590],
        [487,590],[499,582],[520,599],[531,575],[537,590],[525,610],[499,615],
        [476,630],[455,653],[433,650],[410,626],[393,619],[376,587]],
    ]);
    // Short spacers behind the opaque lobes connect the sheet to the horizontal rods.
    for (const [x, y] of [[333,479], [452,521]]) {
      const pin = new THREE.CylinderGeometry(2.5, 2.5, 35, 8);
      pin.rotateX(Math.PI / 2);
      pin.translate(x, -y, 20.5);
      group.add(new THREE.Mesh(pin, black));
    }
    const box = new THREE.Box3().setFromObject(group, true);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    for (const mesh of group.children) mesh.position.set(-center.x, -box.min.y, -center.z);
    group.scale.set(width / size.x, height / size.y, depth / size.z);
    return group;
  },
};
