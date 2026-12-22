import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

function texture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext('2d')!);
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

// An equirectangular light tent reflects the evening sky, horizon, and two strip lights.
function studio() {
  const map = texture(1024, 512, (c) => {
    const grad = c.createLinearGradient(0, 0, 0, 512);
    for (const [p, col] of [
      [0, '#22232a'],
      [0.21, '#978c7e'],
      [0.32, '#ece7d8'],
      [0.39, '#fff8ed'],
      [0.44, '#82776e'],
      [0.5, '#141619'],
      [0.56, '#f2d4ab'],
      [0.59, '#665243'],
      [0.7, '#211e1d'],
      [0.86, '#191e22'],
      [1, '#d1cfc0'],
    ] as const)
      grad.addColorStop(p, col);
    c.fillStyle = grad;
    c.fillRect(0, 0, 1024, 512);
    c.fillStyle = '#fff4da';
    c.fillRect(49, 98, 117, 209);
    c.fillRect(689, 89, 36, 178);
    c.fillStyle = '#211f1e';
    c.fillRect(430, 96, 210, 217);
    c.fillStyle = '#ede8e3';
    c.fillRect(487, 60, 18, 312);
    c.fillRect(840, 30, 100, 218);
  });
  map.mapping = T.EquirectangularReflectionMapping;
  return map;
}

function envelopeMap() {
  return texture(768, 510, (c) => {
    const paper = c.createLinearGradient(0, 0, 280, 510);
    paper.addColorStop(0, '#ffffee');
    paper.addColorStop(0.62, '#ffe7bb');
    paper.addColorStop(1, '#d09763');
    c.fillStyle = paper;
    c.fillRect(0, 0, 768, 510);
    const flap = (coords: number[], a: string, b: string) => {
      c.save();
      c.beginPath();
      c.moveTo(coords[0], coords[1]);
      for (let k = 2; k < coords.length; k += 2) c.lineTo(coords[k], coords[k + 1]);
      c.closePath();
      c.shadowColor = '#682713';
      c.shadowBlur = 20;
      c.shadowOffsetY = 7;
      const g = c.createLinearGradient(0, 0, 0, 460);
      g.addColorStop(0, a);
      g.addColorStop(1, b);
      c.fillStyle = g;
      c.fill();
      c.shadowBlur = 0;
      c.shadowOffsetY = 0;
      c.lineWidth = 4;
      c.strokeStyle = '#ba773d';
      c.stroke();
      c.restore();
    };
    flap([-10, 513, 384, 158, 780, 513], '#ebad74', '#fff4d8');
    flap([-12, -8, 780, -8, 402, 304, 367, 304], '#fff9df', '#fed9a0');
    c.strokeStyle = '#dfac62';
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(10, 0);
    c.lineTo(384, 297);
    c.lineTo(758, 0);
    c.stroke();
  });
}
const tau = Math.PI * 2;
export function buildCapsule() {
  const scene = new T.Scene();
  const env = studio(),
    paper = envelopeMap();
  scene.environment = env;
  scene.environmentIntensity = 1.28;
  const rig = new T.Group();
  scene.add(rig);
  function lighting(color: number, power: number, x: number, y: number, z: number) {
    const light = new T.DirectionalLight(color, power);
    light.position.set(x, y, z);
    scene.add(light);
  }
  lighting(0xfff2d6, 2.15, -4, 6, 3);
  lighting(0xc7d9df, 1.75, 3, -3, -2);
  lighting(0xffc499, 2.25, 0, 2, -3);
  const mat = (color: number, metalness = 0.84, roughness = 0.22) =>
    new T.MeshStandardMaterial({ color, metalness, roughness });
  const gold = mat(0xb98656, 0.83, 0.27),
    rim = mat(0xe8c48d, 0.87, 0.24),
    ink = mat(0x262844, 0.72, 0.25),
    enamel = mat(0x384065, 0.64, 0.23);
  const metal = mat(0xabb1bd, 0.89, 0.25);
  const light = new T.MeshBasicMaterial({ color: 0xeac79c });
  const prism = new T.MeshPhysicalMaterial({
    color: 0xa8b0b0,
    transparent: true,
    opacity: 0.24,
    roughness: 0.11,
    metalness: 0.22,
    clearcoat: 1,
    clearcoatRoughness: 0.08,
    depthWrite: false,
  });
  const glassEdge = new T.MeshBasicMaterial({
    color: 0xffefdd,
    transparent: true,
    opacity: 0.4,
    depthWrite: false,
  });
  const tint = new T.MeshBasicMaterial({
    color: 0x343136,
    transparent: true,
    opacity: 0.44,
    side: T.BackSide,
    depthWrite: false,
  });
  const mesh = (p: T.Object3D, g: T.BufferGeometry, m: T.Material, x = 0, y = 0, z = 0) => {
    const o = new T.Mesh(g, m);
    o.position.set(x, y, z);
    p.add(o);
    return o;
  };
  const letter = new T.Group();
  rig.add(letter);
  mesh(
    letter,
    new RoundedBoxGeometry(1.18, 0.784, 0.092, 3, 0.043),
    new T.MeshStandardMaterial({
      map: paper,
      roughness: 0.72,
      emissive: 0xee9b4b,
      emissiveIntensity: 0.045,
    }),
  );
  const seal = mesh(
    letter,
    new T.CylinderGeometry(0.114, 0.124, 0.046, 32),
    mat(0xc0571e, 0.45, 0.3),
    0,
    -0.053,
    0.065,
  );
  seal.rotation.x = Math.PI / 2;
  mesh(letter, new T.TorusGeometry(0.088, 0.011, 8, 40), gold, 0, -0.053, 0.091);
  const stamp = texture(128, 128, (c) => {
    c.fillStyle = '#ebcb94';
    c.font = 'bold italic 82px Georgia';
    c.textAlign = 'center';
    c.fillText('C', 61, 91);
  });
  mesh(
    letter,
    new T.PlaneGeometry(0.17, 0.17),
    new T.MeshBasicMaterial({ map: stamp, transparent: true, depthWrite: false }),
    0,
    -0.053,
    0.094,
  );
  const caps = [-1, 1].map((sign) => {
    const half = new T.Group();
    rig.add(half);
    half.rotation.z = sign === 1 ? 0 : Math.PI;
    const ring = (x: number, r: number, w: number, m: T.Material) => {
      const o = mesh(half, new T.CylinderGeometry(r, r, w, 96), m, x);
      o.rotation.z = -Math.PI / 2;
      return o;
    };
    const hoop = (x: number, r: number, w: number, m: T.Material) => {
      const o = mesh(half, new T.TorusGeometry(r, w, 10, 96), m, x);
      o.rotation.y = Math.PI / 2;
      return o;
    };
    const profile = [
      [0.765, 1.207],
      [0.78, 1.26],
      [0.775, 1.36],
      [0.742, 1.5],
      [0.671, 1.64],
      [0.55, 1.78],
      [0.39, 1.883],
      [0.2, 1.948],
      [0, 1.968],
    ];
    const points = new T.SplineCurve(profile.map(([r, x]) => new T.Vector2(r, x))).getPoints(40);
    const dome = mesh(half, new T.LatheGeometry(points, 96), metal);
    dome.rotation.z = -Math.PI / 2;
    ring(1.228, 0.794, 0.069, ink);
    hoop(1.272, 0.779, 0.023, rim);
    hoop(1.375, 0.764, 0.013, gold);
    ring(1.12, 0.806, 0.171, enamel);
    hoop(1.19, 0.804, 0.015, rim);
    ring(1.085, 0.818, 0.055, gold);
    hoop(1.054, 0.808, 0.014, light);
    ring(0.937, 0.822, 0.195, ink);
    hoop(1.026, 0.82, 0.015, gold);
    ring(0.833, 0.829, 0.049, gold);
    hoop(0.805, 0.814, 0.022, rim);
    ring(0.791, 0.778, 0.026, light);
    hoop(0.77, 0.753, 0.018, gold);
    ring(0.774, 0.715, 0.015, ink);
    hoop(0.765, 0.63, 0.019, light);
    // The calibrated dial is one draw call per half.
    const ticks = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), rim, 80);
    const tick = new T.Object3D();
    for (let i = 0; i < 80; i++) {
      const a = (i * tau) / 80;
      const major = i % 5 === 0;
      tick.position.set(0.925, 0.824 * Math.sin(a), 0.824 * Math.cos(a));
      tick.rotation.x = -a;
      tick.scale.set(major ? 0.127 : 0.06, major ? 0.022 : 0.011, 0.008);
      tick.updateMatrix();
      ticks.setMatrixAt(i, tick.matrix);
    }
    half.add(ticks);
    // Two glass sleeves slide apart with their respective end caps.
    for (const material of [prism, tint]) {
      const tube = mesh(half, new T.CylinderGeometry(0.749, 0.749, 0.789, 96, 1, true), material, 0.394);
      tube.rotation.z = Math.PI / 2;
      tube.renderOrder = material === prism ? 4 : 0;
    }
    hoop(0.69, 0.75, 0.007, glassEdge);
    for (const angle of [0.8, 1.04, 2.1, -1.19, -0.85]) {
      const line = mesh(
        half,
        new T.CylinderGeometry(
          0.751,
          0.751,
          0.786,
          100,
          1,
          true,
          sign * angle - (sign === -1 ? (angle === 0.8 ? 0.048 : 0.009) : 0),
          angle === 0.8 ? 0.048 : 0.009,
        ),
        glassEdge,
        0.393,
      );
      line.rotation.z = Math.PI / 2;
      line.renderOrder = 5;
    }
    return half;
  });
  function animate(t: number, p: number, spin: number, tilt: number) {
    rig.position.y = 0.025 * Math.sin(t * 0.83);
    rig.rotation.set(
      tilt,
      0.29 + 0.065 * Math.sin(0.42 * t) + spin,
      0.45 + 0.016 * Math.sin(t * 0.65) - p * 0.21,
      'ZYX',
    );
    letter.rotation.set(-tilt * 0.62, -rig.rotation.y * 0.6, -0.085 - 0.145 * p + 0.035 * Math.sin(t));
    letter.position.set(0, 0.04 * Math.sin(1.36 * t) + 0.11 * p, 0.06 + 0.69 * p);
    letter.scale.setScalar(1 + p * 0.59);
    caps.forEach((cap, k) => {
      cap.position.x = (k ? 1 : -1) * 1.18 * p;
      cap.rotation.x = (k ? 1 : -1) * (0.1 * t + p * 1.4);
      for (const part of cap.children) {
        if (
          part instanceof T.Mesh &&
          (part.material === prism || part.material === tint || part.material === glassEdge)
        )
          part.rotation.x = -cap.rotation.x;
      }
    });
    rig.scale.setScalar(1 - p * 0.24);
  }
  function dispose() {
    const materials = new Set<T.Material>();
    scene.traverse((o) => {
      if (o instanceof T.Mesh || o instanceof T.Points || o instanceof T.Sprite) {
        if (!(o instanceof T.Sprite)) o.geometry.dispose();
        if (o instanceof T.InstancedMesh) o.dispose();
        materials.add(o.material);
      }
    });
    materials.forEach((m) => m.dispose());
    [env, paper, stamp].forEach((m) => m.dispose());
  }
  let lastVariant = -1;
  function setVariant(index: number) {
    if (lastVariant === index) return;
    lastVariant = index;
    const accents = [0x843429, 0x355672, 0x995129, 0x305747];
    const color = accents[index] ?? accents[0];
    enamel.color.setHex(color);
    wax.color.setHex(color);
    ink.color.setHex(color).multiplyScalar(0.42);
  }
  const wax = seal.material as T.MeshStandardMaterial;
  setVariant(0);
  return { scene, animate, dispose, setVariant };
}
