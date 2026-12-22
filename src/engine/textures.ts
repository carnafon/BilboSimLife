import * as THREE from 'three';

function hash2(x: number, y: number, seed = 1337): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function tileableNoise(u: number, v: number, freq: number, seed: number): number {
  const x = u * freq;
  const y = v * freq;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);

  const ix0 = ((x0 % freq) + freq) % freq;
  const ix1 = (ix0 + 1) % freq;
  const iy0 = ((y0 % freq) + freq) % freq;
  const iy1 = (iy0 + 1) % freq;

  const n00 = hash2(ix0, iy0, seed);
  const n10 = hash2(ix1, iy0, seed);
  const n01 = hash2(ix0, iy1, seed);
  const n11 = hash2(ix1, iy1, seed);

  const nx0 = n00 * (1 - sx) + n10 * sx;
  const nx1 = n01 * (1 - sx) + n11 * sx;
  return nx0 * (1 - sy) + nx1 * sy;
}

function fbmTileable(u: number, v: number, baseFreq: number, octaves: number, seed: number): number {
  let val = 0;
  let amp = 0.5;
  let norm = 0;
  let freq = baseFreq;
  for (let i = 0; i < octaves; i++) {
    val += tileableNoise(u, v, freq, seed + i * 31) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return val / norm;
}

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function heightToNormalTexture(
  heights: Float32Array,
  size: number,
  strength: number,
  anisotropy: number,
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(size);
  const img = ctx.createImageData(size, size);
  const data = img.data;

  const at = (x: number, y: number) => {
    const ix = ((x % size) + size) % size;
    const iy = ((y % size) + size) % size;
    return heights[iy * size + ix];
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = at(x - 1, y - 1);
      const t = at(x, y - 1);
      const tr = at(x + 1, y - 1);
      const l = at(x - 1, y);
      const r = at(x + 1, y);
      const bl = at(x - 1, y + 1);
      const b = at(x, y + 1);
      const br = at(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const len = Math.hypot(dx, dy, dz);

      const idx = (y * size + x) * 4;
      data[idx] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round(((dz / len) * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = anisotropy;
  return tex;
}

function finalizeColorTex(canvas: HTMLCanvasElement, anisotropy: number, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  return tex;
}

function makeRoughnessTexture(
  values: Float32Array,
  size: number,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(size);
  const img = ctx.createImageData(size, size);
  for (let i = 0; i < size * size; i++) {
    const v = Math.max(0, Math.min(255, Math.round(values[i] * 255)));
    const idx = i * 4;
    img.data[idx] = v;
    img.data[idx + 1] = v;
    img.data[idx + 2] = v;
    img.data[idx + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  return tex;
}

export function createSoftShadowTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128);
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
  grad.addColorStop(0, 'rgba(8, 12, 20, 0.56)');
  grad.addColorStop(0.55, 'rgba(8, 12, 20, 0.28)');
  grad.addColorStop(1, 'rgba(8, 12, 20, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface PBRMaterialSet {
  limestone: THREE.MeshStandardMaterial;
  brick: THREE.MeshStandardMaterial;
  plasterCream: THREE.MeshStandardMaterial;
  plasterTerracotta: THREE.MeshStandardMaterial;
  concrete: THREE.MeshStandardMaterial;
  darkConcrete: THREE.MeshStandardMaterial;
  corrugatedSteel: THREE.MeshStandardMaterial;
  darkSteel: THREE.MeshStandardMaterial;
  whiteSteel: THREE.MeshStandardMaterial;
  roofTerracotta: THREE.MeshStandardMaterial;
  roofSlate: THREE.MeshStandardMaterial;
  asphalt: THREE.MeshStandardMaterial;
  cobble: THREE.MeshStandardMaterial;
  grass: THREE.MeshStandardMaterial;
  woodFloor: THREE.MeshStandardMaterial;
  woodWarm: THREE.MeshStandardMaterial;
  solarPanel: THREE.MeshStandardMaterial;
  windowGlass: THREE.MeshStandardMaterial;
  shopGlass: THREE.MeshPhysicalMaterial;
  waterNormals: THREE.CanvasTexture;
}

export class TextureLibrary {
  public mats: PBRMaterialSet;
  private texturesToDispose: THREE.Texture[] = [];
  private materialsToDispose: THREE.Material[] = [];

  constructor(maxAnisotropy = 8) {
    const aniso = Math.min(8, Math.max(1, maxAnisotropy));

    const limestone = this.buildMasonry(512, aniso, {
      rows: 8,
      cols: 4,
      baseRGB: [222, 211, 192],
      varRGB: [18, 16, 14],
      mortarRGB: [158, 150, 138],
      roughness: 0.86,
      normalStrength: 2.1,
      seed: 11,
    });

    const brick = this.buildMasonry(512, aniso, {
      rows: 16,
      cols: 6,
      baseRGB: [158, 78, 56],
      varRGB: [28, 18, 14],
      mortarRGB: [198, 189, 174],
      roughness: 0.88,
      normalStrength: 2.5,
      seed: 29,
    });

    const plasterCream = this.buildPlaster(384, aniso, [238, 230, 214], 0.82, 41);
    const plasterTerracotta = this.buildPlaster(384, aniso, [209, 139, 104], 0.84, 53);
    const concrete = this.buildPlaster(384, aniso, [164, 168, 172], 0.88, 67);
    const darkConcrete = this.buildPlaster(384, aniso, [104, 108, 114], 0.9, 73);

    const corrugatedSteel = this.buildCorrugatedMetal(384, aniso, [118, 130, 142], 0.42, 0.74);
    const darkSteel = this.buildCorrugatedMetal(384, aniso, [48, 56, 66], 0.4, 0.8);
    const whiteSteel = new THREE.MeshStandardMaterial({
      color: '#edf2f7',
      roughness: 0.28,
      metalness: 0.62,
      envMapIntensity: 1.25,
    });

    const roofTerracotta = this.buildRoofTiles(512, aniso, [172, 74, 48], 2.8, 91);
    const roofSlate = this.buildRoofTiles(512, aniso, [64, 74, 88], 2.1, 103);
    const asphalt = this.buildAsphalt(512, aniso);
    const cobble = this.buildCobble(512, aniso);
    const grass = this.buildGrass(512, aniso);
    const woodFloor = this.buildWoodPlanks(512, aniso, [178, 134, 88], 0.54);
    const woodWarm = this.buildWoodPlanks(384, aniso, [122, 82, 50], 0.64);
    const solarPanel = this.buildSolarPanel(384, aniso);
    const windowGlass = this.buildArchitecturalWindow(512, aniso);

    const shopGlass = new THREE.MeshPhysicalMaterial({
      color: '#a8d0e6',
      roughness: 0.08,
      metalness: 0.1,
      transmission: 0.55,
      transparent: true,
      opacity: 0.74,
      reflectivity: 0.9,
      ior: 1.5,
    });

    const waterNormals = this.buildWaterNormals(256, aniso);

    this.mats = {
      limestone,
      brick,
      plasterCream,
      plasterTerracotta,
      concrete,
      darkConcrete,
      corrugatedSteel,
      darkSteel,
      whiteSteel,
      roofTerracotta,
      roofSlate,
      asphalt,
      cobble,
      grass,
      woodFloor,
      woodWarm,
      solarPanel,
      windowGlass,
      shopGlass,
      waterNormals,
    };

    Object.values(this.mats).forEach((m) => {
      if (m instanceof THREE.Material) this.materialsToDispose.push(m);
    });
  }

  /** Adjusts glowing windows and asphalt/puddle wetness smoothly with time of day and weather */
  public updateEnvironmentMood(nightFactor: number, rainFactor: number) {
    // Warm apartment lights glow vividly at dusk & night (drives selective Bloom cleanly!)
    this.mats.windowGlass.emissiveIntensity = 0.08 + nightFactor * 1.72;
    // Wet roads, puddles, cobblestones and slate roofs turn glossy during Bilbao rain!
    this.mats.asphalt.roughness = 0.94 - rainFactor * 0.66;
    this.mats.asphalt.metalness = 0.05 + rainFactor * 0.28;
    this.mats.asphalt.envMapIntensity = 0.9 + rainFactor * 1.1;
    this.mats.cobble.roughness = 0.9 - rainFactor * 0.56;
    this.mats.cobble.envMapIntensity = 0.85 + rainFactor * 0.85;
    this.mats.roofSlate.roughness = 0.76 - rainFactor * 0.42;
    this.mats.roofTerracotta.roughness = 0.78 - rainFactor * 0.32;
  }

  private track<T extends THREE.Texture>(tex: T): T {
    this.texturesToDispose.push(tex);
    return tex;
  }

  private buildMasonry(
    size: number,
    aniso: number,
    cfg: {
      rows: number;
      cols: number;
      baseRGB: [number, number, number];
      varRGB: [number, number, number];
      mortarRGB: [number, number, number];
      roughness: number;
      normalStrength: number;
      seed: number;
    },
  ): THREE.MeshStandardMaterial {
    const [canvas, ctx] = makeCanvas(size);
    const img = ctx.createImageData(size, size);
    const heights = new Float32Array(size * size);
    const roughs = new Float32Array(size * size);
    const rowH = size / cfg.rows;
    const colW = size / cfg.cols;

    for (let y = 0; y < size; y++) {
      const row = Math.floor(y / rowH);
      const localY = (y % rowH) / rowH;
      const offset = (row % 2) * (colW * 0.5);
      for (let x = 0; x < size; x++) {
        const sx = (x + offset) % size;
        const col = Math.floor(sx / colW);
        const localX = (sx % colW) / colW;

        const isMortar = localY < 0.085 || localX < 0.042;
        const blockHash = hash2(col, row, cfg.seed);
        const grain = fbmTileable(x / size, y / size, 14, 3, cfg.seed + 5);

        let r: number, g: number, b: number, h: number, rg: number;
        if (isMortar) {
          r = cfg.mortarRGB[0] * (0.9 + grain * 0.2);
          g = cfg.mortarRGB[1] * (0.9 + grain * 0.2);
          b = cfg.mortarRGB[2] * (0.9 + grain * 0.2);
          h = 0.16 + grain * 0.1;
          rg = 0.98;
        } else {
          const shift = (blockHash - 0.5) * 2;
          const micro = (grain - 0.5) * 24;
          r = cfg.baseRGB[0] + shift * cfg.varRGB[0] + micro;
          g = cfg.baseRGB[1] + shift * cfg.varRGB[1] + micro;
          b = cfg.baseRGB[2] + shift * cfg.varRGB[2] + micro;
          h = 0.72 + blockHash * 0.14 + grain * 0.14;
          rg = 0.74 + (1 - blockHash) * 0.16 + grain * 0.08;
        }

        const idx = (y * size + x) * 4;
        img.data[idx] = Math.max(0, Math.min(255, r));
        img.data[idx + 1] = Math.max(0, Math.min(255, g));
        img.data[idx + 2] = Math.max(0, Math.min(255, b));
        img.data[idx + 3] = 255;
        heights[y * size + x] = h;
        roughs[y * size + x] = rg;
      }
    }
    ctx.putImageData(img, 0, 0);

    const map = this.track(finalizeColorTex(canvas, aniso, 2, 2));
    const normalMap = this.track(heightToNormalTexture(heights, size, cfg.normalStrength, aniso));
    normalMap.repeat.set(2, 2);
    const roughnessMap = this.track(makeRoughnessTexture(roughs, size, aniso, 2, 2));

    return new THREE.MeshStandardMaterial({
      map,
      normalMap,
      roughnessMap,
      normalScale: new THREE.Vector2(0.92, 0.92),
      roughness: cfg.roughness,
      metalness: 0.03,
    });
  }

  private buildPlaster(
    size: number,
    aniso: number,
    baseRGB: [number, number, number],
    roughness: number,
    seed: number,
  ): THREE.MeshStandardMaterial {
    const [canvas, ctx] = makeCanvas(size);
    const img = ctx.createImageData(size, size);
    const heights = new Float32Array(size * size);

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const n = fbmTileable(x / size, y / size, 8, 4, seed);
        const fine = tileableNoise(x / size, y / size, 32, seed + 17);
        const delta = (n - 0.5) * 26 + (fine - 0.5) * 10;
        const idx = (y * size + x) * 4;
        img.data[idx] = Math.max(0, Math.min(255, baseRGB[0] + delta));
        img.data[idx + 1] = Math.max(0, Math.min(255, baseRGB[1] + delta));
        img.data[idx + 2] = Math.max(0, Math.min(255, baseRGB[2] + delta));
        img.data[idx + 3] = 255;
        heights[y * size + x] = n * 0.7 + fine * 0.3;
      }
    }
    ctx.putImageData(img, 0, 0);

    const map = this.track(finalizeColorTex(canvas, aniso, 2, 2));
    const normalMap = this.track(heightToNormalTexture(heights, size, 0.9, aniso));
    normalMap.repeat.set(2, 2);

    return new THREE.MeshStandardMaterial({
      map,
      normalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness,
      metalness: 0.02,
    });
  }

  private buildCorrugatedMetal(
    size: number,
    aniso: number,
    baseRGB: [number, number, number],
    roughness: number,
    metalness: number,
  ): THREE.MeshStandardMaterial {
    const [canvas, ctx] = makeCanvas(size);
    const img = ctx.createImageData(size, size);
    const heights = new Float32Array(size * size);

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const wave = Math.sin((x / size) * Math.PI * 2 * 18) * 0.5 + 0.5;
        const grime = fbmTileable(x / size, y / size, 6, 3, 211);
        const shade = 0.85 + wave * 0.22 - (1 - grime) * 0.14;
        const idx = (y * size + x) * 4;
        img.data[idx] = Math.max(0, Math.min(255, baseRGB[0] * shade));
        img.data[idx + 1] = Math.max(0, Math.min(255, baseRGB[1] * shade));
        img.data[idx + 2] = Math.max(0, Math.min(255, baseRGB[2] * shade));
        img.data[idx + 3] = 255;
        heights[y * size + x] = wave * 0.85 + grime * 0.15;
      }
    }
    ctx.putImageData(img, 0, 0);

    const map = this.track(finalizeColorTex(canvas, aniso, 2, 2));
    const normalMap = this.track(heightToNormalTexture(heights, size, 2.6, aniso));
    normalMap.repeat.set(2, 2);

    return new THREE.MeshStandardMaterial({
      map,
      normalMap,
      roughness,
      metalness,
    });
  }

  private buildRoofTiles(
    size: number,
    aniso: number,
    baseRGB: [number, number, number],
    normalStrength: number,
    seed: number,
  ): THREE.MeshStandardMaterial {
    const [canvas, ctx] = makeCanvas(size);
    const img = ctx.createImageData(size, size);
    const heights = new Float32Array(size * size);
    const rows = 10;
    const cols = 12;

    for (let y = 0; y < size; y++) {
      const ry = (y / size) * rows;
      const rowIdx = Math.floor(ry);
      const fracY = ry - rowIdx;
      for (let x = 0; x < size; x++) {
        const rx = (x / size) * cols;
        const colIdx = Math.floor(rx);
        const fracX = rx - colIdx;

        const arch = Math.sin(fracX * Math.PI);
        const step = fracY < 0.12 ? 0.2 : 0.65 + fracY * 0.35;
        const h = arch * 0.65 + step * 0.35;
        const tileVar = (hash2(colIdx, rowIdx, seed) - 0.5) * 28;
        const moss = fbmTileable(x / size, y / size, 8, 3, seed + 13);
        const shade = 0.72 + h * 0.35;

        const idx = (y * size + x) * 4;
        img.data[idx] = Math.max(0, Math.min(255, (baseRGB[0] + tileVar) * shade));
        img.data[idx + 1] = Math.max(0, Math.min(255, (baseRGB[1] + tileVar * 0.7 + moss * 12) * shade));
        img.data[idx + 2] = Math.max(0, Math.min(255, (baseRGB[2] + tileVar * 0.5) * shade));
        img.data[idx + 3] = 255;
        heights[y * size + x] = h;
      }
    }
    ctx.putImageData(img, 0, 0);

    const map = this.track(finalizeColorTex(canvas, aniso, 2, 2));
    const normalMap = this.track(heightToNormalTexture(heights, size, normalStrength, aniso));
    normalMap.repeat.set(2, 2);

    return new THREE.MeshStandardMaterial({
      map,
      normalMap,
      roughness: 0.74,
      metalness: 0.05,
    });
  }

  private buildAsphalt(size: number, aniso: number): THREE.MeshStandardMaterial {
    const [canvas, ctx] = makeCanvas(size);
    const img = ctx.createImageData(size, size);
    const heights = new Float32Array(size * size);
    const roughs = new Float32Array(size * size);

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const v = y / size;
        const coarse = fbmTileable(u, v, 8, 4, 307);
        const puddleNoise = fbmTileable(u, v, 4, 3, 353);
        const pebble = hash2(x, y, 311);
        // Subtle puddle depression spots that turn mirror-glossy during rain
        const isPuddle = puddleNoise > 0.62;
        const puddleTint = isPuddle ? -8 : 0;
        const val = 50 + coarse * 18 + (pebble - 0.5) * 18 + puddleTint;
        const idx = (y * size + x) * 4;
        img.data[idx] = Math.max(24, Math.min(255, val));
        img.data[idx + 1] = Math.max(25, Math.min(255, val + 2));
        img.data[idx + 2] = Math.max(28, Math.min(255, val + 6));
        img.data[idx + 3] = 255;
        heights[y * size + x] = isPuddle ? 0.22 : coarse * 0.4 + pebble * 0.6;
        // Roughness map: puddles much smoother than coarse dry aggregate
        roughs[y * size + x] = isPuddle ? 0.28 : 0.78 + pebble * 0.2;
      }
    }
    ctx.putImageData(img, 0, 0);

    const map = this.track(finalizeColorTex(canvas, aniso, 2, 2));
    const normalMap = this.track(heightToNormalTexture(heights, size, 1.35, aniso));
    normalMap.repeat.set(2, 2);
    const roughnessMap = this.track(makeRoughnessTexture(roughs, size, aniso, 2, 2));

    return new THREE.MeshStandardMaterial({
      map,
      normalMap,
      roughnessMap,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughness: 0.94,
      metalness: 0.05,
    });
  }

  private buildCobble(size: number, aniso: number): THREE.MeshStandardMaterial {
    const [canvas, ctx] = makeCanvas(size);
    const img = ctx.createImageData(size, size);
    const heights = new Float32Array(size * size);
    const roughs = new Float32Array(size * size);
    const rows = 12;
    const cols = 8;

    for (let y = 0; y < size; y++) {
      const ry = (y / size) * rows;
      const row = Math.floor(ry);
      const fy = ry - row;
      for (let x = 0; x < size; x++) {
        const rx = ((x / size) * cols + (row % 2) * 0.5) % cols;
        const col = Math.floor(rx);
        const fx = rx - col;

        const edge = Math.min(fx, 1 - fx, fy, 1 - fy);
        const isGap = edge < 0.08;
        const stoneH = hash2(col, row, 409);
        const grain = fbmTileable(x / size, y / size, 14, 3, 419);

        const base = isGap ? 84 : 146 + (stoneH - 0.5) * 36 + (grain - 0.5) * 18;
        const warm = stoneH > 0.6 ? 9 : 0;
        const idx = (y * size + x) * 4;
        img.data[idx] = Math.max(0, Math.min(255, base + warm));
        img.data[idx + 1] = Math.max(0, Math.min(255, base + warm * 0.4));
        img.data[idx + 2] = Math.max(0, Math.min(255, base - 4));
        img.data[idx + 3] = 255;
        heights[y * size + x] = isGap ? 0.12 : 0.72 + Math.min(0.22, edge) + grain * 0.08;
        roughs[y * size + x] = isGap ? 0.98 : 0.58 + stoneH * 0.26;
      }
    }
    ctx.putImageData(img, 0, 0);

    const map = this.track(finalizeColorTex(canvas, aniso, 2, 2));
    const normalMap = this.track(heightToNormalTexture(heights, size, 2.3, aniso));
    normalMap.repeat.set(2, 2);
    const roughnessMap = this.track(makeRoughnessTexture(roughs, size, aniso, 2, 2));

    return new THREE.MeshStandardMaterial({
      map,
      normalMap,
      roughnessMap,
      roughness: 0.9,
      metalness: 0.05,
    });
  }

  private buildGrass(size: number, aniso: number): THREE.MeshStandardMaterial {
    const [canvas, ctx] = makeCanvas(size);
    const img = ctx.createImageData(size, size);
    const heights = new Float32Array(size * size);

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const v = y / size;
        const macro = fbmTileable(u, v, 4, 4, 503);
        const micro = fbmTileable(u, v, 18, 3, 521);
        const blade = hash2(x, y, 509);
        const idx = (y * size + x) * 4;
        // Rich organic Atlantic Basque meadow with clover & warm sunlit grass variations
        const warmSun = Math.max(0, macro - 0.55) * 32;
        img.data[idx] = Math.round(56 + macro * 30 + warmSun + (micro - 0.5) * 14 + (blade - 0.5) * 12);
        img.data[idx + 1] = Math.round(102 + macro * 38 + warmSun * 0.5 + (micro - 0.5) * 16 + (blade - 0.5) * 16);
        img.data[idx + 2] = Math.round(46 + macro * 18 + (micro - 0.5) * 10 + (blade - 0.5) * 9);
        img.data[idx + 3] = 255;
        heights[y * size + x] = macro * 0.35 + micro * 0.35 + blade * 0.3;
      }
    }
    ctx.putImageData(img, 0, 0);

    const map = this.track(finalizeColorTex(canvas, aniso, 14, 14));
    const normalMap = this.track(heightToNormalTexture(heights, size, 1.15, aniso));
    normalMap.repeat.set(14, 14);

    return new THREE.MeshStandardMaterial({
      map,
      normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.94,
      metalness: 0.0,
    });
  }

  private buildWoodPlanks(
    size: number,
    aniso: number,
    baseRGB: [number, number, number],
    roughness: number,
  ): THREE.MeshStandardMaterial {
    const [canvas, ctx] = makeCanvas(size);
    const img = ctx.createImageData(size, size);
    const heights = new Float32Array(size * size);
    const roughs = new Float32Array(size * size);
    const planks = 8;

    for (let y = 0; y < size; y++) {
      const py = (y / size) * planks;
      const pIdx = Math.floor(py);
      const fy = py - pIdx;
      const plankShift = (hash2(pIdx, 7, 601) - 0.5) * 28;
      const plankSheen = 0.62 + hash2(pIdx, 19, 607) * 0.24;
      for (let x = 0; x < size; x++) {
        const grain = fbmTileable((x / size) * 0.5, (y / size) * 4, 10, 3, 613);
        const isSeam = fy < 0.04;
        const shade = isSeam ? 0.5 : 0.86 + grain * 0.26;
        const idx = (y * size + x) * 4;
        img.data[idx] = Math.max(0, Math.min(255, (baseRGB[0] + plankShift) * shade));
        img.data[idx + 1] = Math.max(0, Math.min(255, (baseRGB[1] + plankShift * 0.8) * shade));
        img.data[idx + 2] = Math.max(0, Math.min(255, (baseRGB[2] + plankShift * 0.6) * shade));
        img.data[idx + 3] = 255;
        heights[y * size + x] = isSeam ? 0.16 : 0.74 + grain * 0.22;
        roughs[y * size + x] = isSeam ? 0.98 : plankSheen + (1 - grain) * 0.12;
      }
    }
    ctx.putImageData(img, 0, 0);

    const map = this.track(finalizeColorTex(canvas, aniso, 2, 2));
    const normalMap = this.track(heightToNormalTexture(heights, size, 1.5, aniso));
    normalMap.repeat.set(2, 2);
    const roughnessMap = this.track(makeRoughnessTexture(roughs, size, aniso, 2, 2));

    return new THREE.MeshStandardMaterial({
      map,
      normalMap,
      roughnessMap,
      roughness,
      metalness: 0.05,
    });
  }

  private buildSolarPanel(size: number, aniso: number): THREE.MeshStandardMaterial {
    const [canvas, ctx] = makeCanvas(size);
    ctx.fillStyle = '#0c1f44';
    ctx.fillRect(0, 0, size, size);

    const cols = 6;
    const rows = 10;
    const cw = size / cols;
    const rh = size / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const grad = ctx.createLinearGradient(c * cw, r * rh, (c + 1) * cw, (r + 1) * rh);
        grad.addColorStop(0, '#102a5c');
        grad.addColorStop(1, '#183d7a');
        ctx.fillStyle = grad;
        ctx.fillRect(c * cw + 2, r * rh + 2, cw - 4, rh - 4);
      }
    }
    // Silver collector busbars
    ctx.strokeStyle = 'rgba(203, 213, 225, 0.75)';
    ctx.lineWidth = 2;
    for (let c = 1; c < cols; c++) {
      ctx.beginPath();
      ctx.moveTo(c * cw, 0);
      ctx.lineTo(c * cw, size);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.9)';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, size - 6, size - 6);

    const map = this.track(finalizeColorTex(canvas, aniso, 1, 1));
    return new THREE.MeshStandardMaterial({
      map,
      roughness: 0.16,
      metalness: 0.68,
    });
  }

  private buildArchitecturalWindow(size: number, aniso: number): THREE.MeshStandardMaterial {
    const [canvas, ctx] = makeCanvas(size);
    const [eCanvas, eCtx] = makeCanvas(size);

    // Day sky reflection + subtle interior blinds/curtains
    const grad = ctx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, '#5a84a8');
    grad.addColorStop(0.45, '#3b5d7a');
    grad.addColorStop(1, '#243447');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Diagonal glass sheen
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(size * 0.65, 0);
    ctx.lineTo(size * 0.25, size);
    ctx.lineTo(0, size);
    ctx.closePath();
    ctx.fill();

    // Window mullions
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, size - 10, size - 10);
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(size / 2, 0);
    ctx.lineTo(size / 2, size);
    ctx.moveTo(0, size * 0.42);
    ctx.lineTo(size, size * 0.42);
    ctx.stroke();

    // Warm interior night emissive map
    const eGrad = eCtx.createLinearGradient(0, 0, 0, size);
    eGrad.addColorStop(0, '#ffcf87');
    eGrad.addColorStop(0.55, '#f59e42');
    eGrad.addColorStop(1, '#9c5a22');
    eCtx.fillStyle = eGrad;
    eCtx.fillRect(10, 10, size - 20, size - 20);
    // Dark frames in emissive too
    eCtx.strokeStyle = '#000000';
    eCtx.lineWidth = 10;
    eCtx.strokeRect(5, 5, size - 10, size - 10);
    eCtx.lineWidth = 7;
    eCtx.beginPath();
    eCtx.moveTo(size / 2, 0);
    eCtx.lineTo(size / 2, size);
    eCtx.moveTo(0, size * 0.42);
    eCtx.lineTo(size, size * 0.42);
    eCtx.stroke();

    const map = this.track(finalizeColorTex(canvas, aniso));
    const emissiveMap = this.track(finalizeColorTex(eCanvas, aniso));

    return new THREE.MeshStandardMaterial({
      map,
      emissive: new THREE.Color('#ffbe6b'),
      emissiveMap,
      emissiveIntensity: 0.12,
      roughness: 0.12,
      metalness: 0.42,
    });
  }

  private buildWaterNormals(size: number, aniso: number): THREE.CanvasTexture {
    const heights = new Float32Array(size * size);
    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const w1 = Math.sin((u * 4 + v * 2) * Math.PI * 2) * 0.25;
        const w2 = Math.cos((u * 3 - v * 5) * Math.PI * 2) * 0.2;
        const w3 = fbmTileable(u, v, 8, 4, 881) * 0.55;
        heights[y * size + x] = 0.5 + w1 + w2 + (w3 - 0.5);
      }
    }
    return this.track(heightToNormalTexture(heights, size, 2.2, aniso));
  }

  public dispose() {
    this.texturesToDispose.forEach((t) => t.dispose());
    this.materialsToDispose.forEach((m) => m.dispose());
  }
}

/** High-DPI realistic commercial shop signboard texture */
export function createShopSignTexture(title: string, bgHex: string, subtitle?: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 128);

  // Subtle architectural border
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 112);

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 36px Outfit, Inter, sans-serif';
  ctx.fillText(title.toUpperCase().slice(0, 22), 256, subtitle ? 50 : 64);

  if (subtitle) {
    ctx.fillStyle = 'rgba(255,255,255,0.82)';
    ctx.font = '500 20px Inter, sans-serif';
    ctx.fillText(subtitle.toUpperCase(), 256, 92);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
