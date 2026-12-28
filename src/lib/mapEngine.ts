import type {
  AtlasData,
  JourneyPoint,
  MapPin,
  MapStyle,
  TravelMode,
} from '../types';
import { TRAVEL_MODES } from './labels';

export const MAP_W = 128;
export const MAP_H = 96;
export const SEA_LEVEL = 0.42;

export const BIOME_NONE = 0;
export const BIOME_FOREST = 1;
export const BIOME_DESERT = 2;
export const BIOME_SNOW = 3;
export const BIOME_FARM = 4;
export const BIOME_RIVER = 5;
export const BIOME_ROAD = 6;

export type BrushTool =
  | 'raise'
  | 'lower'
  | 'mountain'
  | 'smooth'
  | 'forest'
  | 'desert'
  | 'snow'
  | 'farm'
  | 'river'
  | 'road'
  | 'erase_biome'
  | 'pin'
  | 'measure'
  | 'pan';

export interface MapFieldState {
  width: number;
  height: number;
  elevation: Float32Array;
  biomes: Uint8Array;
}

export interface DirtyRect {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface TerrainTextureBuffer {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  img: ImageData;
  width: number;
  height: number;
}

let _smoothScratch: Float32Array | null = null;

// ---------- Compact base64 serialization for localStorage ----------
export function encodeElevation(elev: Float32Array): string {
  const bytes = new Uint8Array(elev.length);
  for (let i = 0; i < elev.length; i++) {
    bytes[i] = Math.max(0, Math.min(255, Math.round(elev[i] * 255)));
  }
  return uint8ToB64(bytes);
}

export function decodeElevation(b64: string, expectedLen: number): Float32Array {
  const bytes = b64ToUint8(b64, expectedLen);
  const out = new Float32Array(expectedLen);
  for (let i = 0; i < expectedLen; i++) {
    out[i] = bytes[i] / 255;
  }
  return out;
}

export function encodeBiomes(biomes: Uint8Array): string {
  return uint8ToB64(biomes);
}

export function decodeBiomes(b64: string, expectedLen: number): Uint8Array {
  return b64ToUint8(b64, expectedLen);
}

function uint8ToB64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    const sub = bytes.subarray(i, Math.min(i + chunk, bytes.length));
    binary += String.fromCharCode(...sub);
  }
  return btoa(binary);
}

function b64ToUint8(b64: string, expectedLen: number): Uint8Array {
  try {
    const binary = atob(b64);
    const out = new Uint8Array(expectedLen);
    const n = Math.min(binary.length, expectedLen);
    for (let i = 0; i < n; i++) out[i] = binary.charCodeAt(i);
    return out;
  } catch {
    return new Uint8Array(expectedLen);
  }
}

export function atlasToFields(atlas: AtlasData): MapFieldState {
  const len = atlas.width * atlas.height;
  return {
    width: atlas.width,
    height: atlas.height,
    elevation: decodeElevation(atlas.elevationB64, len),
    biomes: decodeBiomes(atlas.biomeB64, len),
  };
}

// ---------- Deterministic PRNG & value noise ----------
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2D(x: number, y: number, seed: number): number {
  let h = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  h = (h ^ (h >> 13)) * 1274126177;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

function valueNoise(x: number, y: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = smoothstep(xf);
  const v = smoothstep(yf);
  const a = hash2D(xi, yi, seed);
  const b = hash2D(xi + 1, yi, seed);
  const c = hash2D(xi, yi + 1, seed);
  const d = hash2D(xi + 1, yi + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbm(x: number, y: number, seed: number, octaves = 5): number {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    val += amp * valueNoise(x * freq, y * freq, seed + i * 97);
    norm += amp;
    amp *= 0.5;
    freq *= 2.02;
  }
  return val / norm;
}

/** Create a completely clean, blank water canvas ready to paint from scratch */
export function generateBlankMap(): MapFieldState {
  const width = MAP_W;
  const height = MAP_H;
  const elevation = new Float32Array(width * height);
  const biomes = new Uint8Array(width * height);
  elevation.fill(0.18);
  return { width, height, elevation, biomes };
}

/** Generate a convincing archipelago or continent heightmap + biomes */
export function generateArchipelagoMap(seed: number): MapFieldState {
  const width = MAP_W;
  const height = MAP_H;
  const elevation = new Float32Array(width * height);
  const biomes = new Uint8Array(width * height);
  const rng = mulberry32(seed);

  // Place 4–6 main landmass lobes so archipelagos look natural & varied
  const isDefaultSeed = seed === 202604;
  const centers = isDefaultSeed
    ? [
        // Main western island (Kerta Raya / Bandar Sura)
        { cx: 0.28, cy: 0.54, rx: 0.20, ry: 0.28, w: 0.96 },
        // Northern volcanic ridge island (Puncak Langit)
        { cx: 0.52, cy: 0.26, rx: 0.16, ry: 0.15, w: 0.88 },
        // Eastern crescent archipelago (Nusa Rawa / Tanjung Barat)
        { cx: 0.72, cy: 0.55, rx: 0.18, ry: 0.24, w: 0.92 },
        // Southern coral islet
        { cx: 0.50, cy: 0.74, rx: 0.11, ry: 0.10, w: 0.68 },
      ]
    : Array.from({ length: 4 + Math.floor(rng() * 3) }, () => ({
        cx: 0.18 + rng() * 0.64,
        cy: 0.20 + rng() * 0.60,
        rx: 0.11 + rng() * 0.14,
        ry: 0.11 + rng() * 0.16,
        w: 0.65 + rng() * 0.35,
      }));

  for (let y = 0; y < height; y++) {
    const ny = y / (height - 1);
    for (let x = 0; x < width; x++) {
      const nx = x / (width - 1);
      let lobe = 0;
      for (const c of centers) {
        const dx = (nx - c.cx) / c.rx;
        const dy = (ny - c.cy) / c.ry;
        const d2 = dx * dx + dy * dy;
        const influence = Math.max(0, 1 - d2 * 0.78) * c.w;
        lobe = Math.max(lobe, influence);
      }

      const baseNoise = fbm(nx * 5.2, ny * 4.1, seed, 5);
      const ridge = 1 - Math.abs(fbm(nx * 7.5 + 3.1, ny * 6.0 - 1.7, seed + 311, 3) * 2 - 1);

      let h = lobe * 0.72 + baseNoise * 0.44 + (lobe > 0.52 ? ridge * 0.19 : 0) - 0.24;

      // Soft ocean border margin
      const edgeX = Math.min(nx, 1 - nx);
      const edgeY = Math.min(ny, 1 - ny);
      const edge = Math.min(edgeX, edgeY);
      if (edge < 0.08) {
        h *= edge / 0.08;
      }

      h = Math.max(0.02, Math.min(1, h));
      const idx = y * width + x;
      elevation[idx] = h;

      // Paint natural initial biomes on land
      if (h > SEA_LEVEL + 0.03) {
        const moist = fbm(nx * 6.2 + 12, ny * 5.1 - 8, seed + 701, 3);
        if (h > 0.80) {
          biomes[idx] = BIOME_SNOW;
        } else if (moist > 0.54 && h < 0.72) {
          biomes[idx] = BIOME_FOREST;
        } else if (moist < 0.36 && ny > 0.45 && h < 0.64) {
          biomes[idx] = BIOME_DESERT;
        } else if (moist > 0.44 && h < 0.56) {
          biomes[idx] = BIOME_FARM;
        }
      }
    }
  }

  // Paint a couple of gentle rivers from high ridges to sea
  const riverStarts = isDefaultSeed
    ? [
        { x: Math.round(width * 0.27), y: Math.round(height * 0.46) },
        { x: Math.round(width * 0.73), y: Math.round(height * 0.49) },
      ]
    : [
        {
          x: Math.round(width * (0.25 + rng() * 0.5)),
          y: Math.round(height * (0.25 + rng() * 0.5)),
        },
      ];

  for (const start of riverStarts) {
    let cx = start.x;
    let cy = start.y;
    for (let step = 0; step < 36; step++) {
      const idx = cy * width + cx;
      if (elevation[idx] <= SEA_LEVEL) break;
      biomes[idx] = BIOME_RIVER;
      let bestX = cx;
      let bestY = cy;
      let bestH = elevation[idx] + 0.02;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx < 1 || ny < 1 || nx >= width - 1 || ny >= height - 1) continue;
          const nh = elevation[ny * width + nx];
          if (nh < bestH && biomes[ny * width + nx] !== BIOME_RIVER) {
            bestH = nh;
            bestX = nx;
            bestY = ny;
          }
        }
      }
      if (bestX === cx && bestY === cy) break;
      cx = bestX;
      cy = bestY;
    }
  }

  // Add a subtle connecting road across the main western island for default seed
  if (isDefaultSeed) {
    carveRoad(elevation, biomes, width, height, 0.22, 0.62, 0.34, 0.47);
    carveRoad(elevation, biomes, width, height, 0.66, 0.59, 0.78, 0.49);
  }

  return { width, height, elevation, biomes };
}

function carveRoad(
  elev: Float32Array,
  biomes: Uint8Array,
  w: number,
  h: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number
) {
  const steps = 40;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const gx = Math.round((x0 + (x1 - x0) * t) * (w - 1));
    const gy = Math.round((y0 + (y1 - y0) * t + Math.sin(t * Math.PI) * 0.02) * (h - 1));
    const idx = gy * w + gx;
    if (elev[idx] > SEA_LEVEL + 0.01) biomes[idx] = BIOME_ROAD;
  }
}

/** Paint terrain elevation or biome at normalized coordinate (nx, ny) and return dirty grid bounds */
export function applyBrushDirty(
  state: MapFieldState,
  tool: BrushTool,
  nx: number,
  ny: number,
  radiusPx: number,
  strength: number
): DirtyRect | null {
  const { width, height, elevation, biomes } = state;
  const cx = nx * (width - 1);
  const cy = ny * (height - 1);
  const r = Math.max(1.2, radiusPx);
  const r2 = r * r;

  const minX = Math.max(0, Math.floor(cx - r));
  const maxX = Math.min(width - 1, Math.ceil(cx + r));
  const minY = Math.max(0, Math.floor(cy - r));
  const maxY = Math.min(height - 1, Math.ceil(cy + r));

  let changed = false;

  // Reuse scratch buffer for smoothing (zero GC churn while dragging)
  let copy: Float32Array | null = null;
  if (tool === 'smooth') {
    if (!_smoothScratch || _smoothScratch.length !== elevation.length) {
      _smoothScratch = new Float32Array(elevation.length);
    }
    _smoothScratch.set(elevation);
    copy = _smoothScratch;
  }

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const d2 = dx * dx + dy * dy;
      if (d2 > r2) continue;
      const falloff = Math.pow(1 - Math.sqrt(d2) / r, 1.35);
      const idx = y * width + x;

      switch (tool) {
        case 'raise': {
          const next = Math.min(0.95, elevation[idx] + strength * 0.08 * falloff);
          if (Math.abs(next - elevation[idx]) > 0.0005) {
            elevation[idx] = next;
            changed = true;
          }
          break;
        }
        case 'lower': {
          const next = Math.max(0.02, elevation[idx] - strength * 0.085 * falloff);
          if (Math.abs(next - elevation[idx]) > 0.0005) {
            elevation[idx] = next;
            if (next <= SEA_LEVEL) biomes[idx] = BIOME_NONE;
            changed = true;
          }
          break;
        }
        case 'mountain': {
          const ridgeJitter = 0.65 + 0.35 * hash2D(x, y, 91);
          const next = Math.min(1, elevation[idx] + strength * 0.12 * falloff * ridgeJitter);
          if (Math.abs(next - elevation[idx]) > 0.0005) {
            elevation[idx] = next;
            changed = true;
          }
          break;
        }
        case 'smooth': {
          if (!copy) break;
          let sum = 0;
          let cnt = 0;
          for (let oy = -1; oy <= 1; oy++) {
            for (let ox = -1; ox <= 1; ox++) {
              const sx = x + ox;
              const sy = y + oy;
              if (sx >= 0 && sy >= 0 && sx < width && sy < height) {
                sum += copy[sy * width + sx];
                cnt++;
              }
            }
          }
          const avg = sum / cnt;
          const next = elevation[idx] + (avg - elevation[idx]) * falloff * strength * 0.6;
          if (Math.abs(next - elevation[idx]) > 0.0005) {
            elevation[idx] = next;
            changed = true;
          }
          break;
        }
        case 'forest':
          if (elevation[idx] > SEA_LEVEL + 0.01 && falloff > 0.25) {
            biomes[idx] = BIOME_FOREST;
            changed = true;
          }
          break;
        case 'desert':
          if (elevation[idx] > SEA_LEVEL + 0.01 && falloff > 0.25) {
            biomes[idx] = BIOME_DESERT;
            changed = true;
          }
          break;
        case 'snow':
          if (elevation[idx] > SEA_LEVEL + 0.01 && falloff > 0.25) {
            biomes[idx] = BIOME_SNOW;
            changed = true;
          }
          break;
        case 'farm':
          if (elevation[idx] > SEA_LEVEL + 0.01 && falloff > 0.25) {
            biomes[idx] = BIOME_FARM;
            changed = true;
          }
          break;
        case 'river':
          if (elevation[idx] > SEA_LEVEL && d2 <= Math.max(1.2, (r * 0.45) ** 2)) {
            biomes[idx] = BIOME_RIVER;
            changed = true;
          }
          break;
        case 'road':
          if (elevation[idx] > SEA_LEVEL && d2 <= Math.max(1.1, (r * 0.4) ** 2)) {
            biomes[idx] = BIOME_ROAD;
            changed = true;
          }
          break;
        case 'erase_biome':
          if (biomes[idx] !== BIOME_NONE && falloff > 0.2) {
            biomes[idx] = BIOME_NONE;
            changed = true;
          }
          break;
        default:
          break;
      }
    }
  }

  return changed ? { minX, minY, maxX, maxY } : null;
}

/** Paint terrain elevation or biome at normalized coordinate (nx, ny) */
export function applyBrush(
  state: MapFieldState,
  tool: BrushTool,
  nx: number,
  ny: number,
  radiusPx: number,
  strength: number
): boolean {
  return applyBrushDirty(state, tool, nx, ny, radiusPx, strength) !== null;
}

/** Sample elevation bilinearly at normalized (nx, ny) */
export function sampleElevation(state: MapFieldState, nx: number, ny: number): number {
  const gx = Math.max(0, Math.min(state.width - 1.001, nx * (state.width - 1)));
  const gy = Math.max(0, Math.min(state.height - 1.001, ny * (state.height - 1)));
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const fx = gx - x0;
  const fy = gy - y0;
  const w = state.width;
  const e00 = state.elevation[y0 * w + x0];
  const e10 = state.elevation[y0 * w + x0 + 1];
  const e01 = state.elevation[(y0 + 1) * w + x0];
  const e11 = state.elevation[(y0 + 1) * w + x0 + 1];
  return e00 * (1 - fx) * (1 - fy) + e10 * fx * (1 - fy) + e01 * (1 - fx) * fy + e11 * fx * fy;
}

export function sampleBiome(state: MapFieldState, nx: number, ny: number): number {
  const x = Math.max(0, Math.min(state.width - 1, Math.round(nx * (state.width - 1))));
  const y = Math.max(0, Math.min(state.height - 1, Math.round(ny * (state.height - 1))));
  return state.biomes[y * state.width + x];
}

// ---------- Color palettes for the 4 looks ----------
interface Palette {
  deepSea: [number, number, number];
  shallowSea: [number, number, number];
  coastFoam: [number, number, number];
  lowland: [number, number, number];
  midland: [number, number, number];
  highland: [number, number, number];
  peak: [number, number, number];
  forest: [number, number, number];
  desert: [number, number, number];
  snow: [number, number, number];
  farm: [number, number, number];
  river: [number, number, number];
  road: string;
  ink: string;
  grid: string;
  labelBg: string;
  pinFill: string;
  pinStroke: string;
  contour: string;
}

function getPalette(style: MapStyle): Palette {
  switch (style) {
    case 'parchment':
      return {
        deepSea: [173, 184, 178],
        shallowSea: [208, 211, 198],
        coastFoam: [224, 214, 192],
        lowland: [229, 215, 185],
        midland: [212, 193, 156],
        highland: [176, 150, 118],
        peak: [242, 236, 224],
        forest: [148, 160, 118],
        desert: [224, 197, 145],
        snow: [243, 240, 233],
        farm: [204, 196, 146],
        river: [108, 144, 150],
        road: '#6E4C32',
        ink: '#2C2217',
        grid: 'rgba(72, 54, 34, 0.14)',
        labelBg: 'rgba(234, 224, 204, 0.85)',
        pinFill: '#8B3A26',
        pinStroke: '#F5EFE1',
        contour: 'rgba(66, 48, 30, 0.36)',
      };
    case 'topographic':
      return {
        deepSea: [28, 71, 108],
        shallowSea: [94, 158, 190],
        coastFoam: [195, 227, 238],
        lowland: [164, 199, 138],
        midland: [216, 212, 144],
        highland: [181, 136, 98],
        peak: [242, 245, 248],
        forest: [92, 146, 98],
        desert: [232, 203, 136],
        snow: [238, 244, 248],
        farm: [190, 212, 132],
        river: [56, 128, 178],
        road: '#5C3A21',
        ink: '#132836',
        grid: 'rgba(19, 40, 54, 0.16)',
        labelBg: 'rgba(255, 255, 255, 0.86)',
        pinFill: '#B83227',
        pinStroke: '#FFFFFF',
        contour: 'rgba(24, 48, 60, 0.25)',
      };
    case 'engraving':
      return {
        deepSea: [212, 212, 210],
        shallowSea: [234, 234, 231],
        coastFoam: [248, 248, 246],
        lowland: [250, 249, 246],
        midland: [238, 236, 232],
        highland: [210, 208, 204],
        peak: [252, 252, 251],
        forest: [204, 204, 199],
        desert: [241, 240, 235],
        snow: [254, 254, 254],
        farm: [228, 227, 222],
        river: [88, 88, 90],
        road: '#27272A',
        ink: '#111111',
        grid: 'rgba(24, 24, 27, 0.10)',
        labelBg: 'rgba(252, 252, 250, 0.92)',
        pinFill: '#111111',
        pinStroke: '#FFFFFF',
        contour: 'rgba(17, 17, 17, 0.42)',
      };
    case 'celestial':
      return {
        deepSea: [11, 17, 30],
        shallowSea: [26, 40, 66],
        coastFoam: [64, 92, 128],
        lowland: [34, 47, 68],
        midland: [48, 62, 86],
        highland: [74, 84, 108],
        peak: [214, 196, 152],
        forest: [29, 62, 66],
        desert: [92, 76, 56],
        snow: [192, 206, 224],
        farm: [50, 72, 76],
        river: [116, 172, 204],
        road: '#D8B46C',
        ink: '#E7D1A1',
        grid: 'rgba(229, 207, 160, 0.14)',
        labelBg: 'rgba(13, 19, 32, 0.85)',
        pinFill: '#E5B55F',
        pinStroke: '#121926',
        contour: 'rgba(229, 207, 160, 0.28)',
      };
  }
}

function lerpRGB(
  a: [number, number, number],
  b: [number, number, number],
  t: number
): [number, number, number] {
  const c = Math.max(0, Math.min(1, t));
  return [
    a[0] + (b[0] - a[0]) * c,
    a[1] + (b[1] - a[1]) * c,
    a[2] + (b[2] - a[2]) * c,
  ];
}

/** Fast inlined bilinear elevation lookup without tuple/object allocation */
function fastSampleElev(
  elev: Float32Array,
  sw: number,
  sh: number,
  nx: number,
  ny: number
): number {
  const gx = nx <= 0 ? 0 : nx >= 1 ? sw - 1.001 : nx * (sw - 1);
  const gy = ny <= 0 ? 0 : ny >= 1 ? sh - 1.001 : ny * (sh - 1);
  const x0 = gx | 0;
  const y0 = gy | 0;
  const fx = gx - x0;
  const fy = gy - y0;
  const row = y0 * sw + x0;
  const ifx = 1 - fx;
  return (
    (elev[row] * ifx + elev[row + 1] * fx) * (1 - fy) +
    (elev[row + sw] * ifx + elev[row + sw + 1] * fx) * fy
  );
}

/**
 * Updates a pixel sub-rectangle inside an existing TerrainTextureBuffer.
 * During active brush painting, only the small dirty brush region is recomputed,
 * delivering >50x faster 2D painting on mobile devices.
 */
export function updateTerrainTextureRegion(
  buf: TerrainTextureBuffer,
  state: MapFieldState,
  style: MapStyle,
  dirty?: DirtyRect | null
): void {
  const { width: pixelW, height: pixelH, ctx, img } = buf;
  const data = img.data;
  const p = getPalette(style);
  const elev = state.elevation;
  const biomes = state.biomes;
  const sw = state.width;
  const sh = state.height;

  const xScale = (sw - 1) / (pixelW - 1);
  const yScale = (sh - 1) / (pixelH - 1);
  const eps = 1 / sw;
  const invSea = 1 / SEA_LEVEL;
  const invLand = 1 / (1 - SEA_LEVEL);
  const shadeScale = style === 'engraving' ? 0.65 : 1;
  const grainAmp = style === 'parchment' ? 9 : style === 'engraving' ? 6 : 3;
  const isCelestial = style === 'celestial';
  const isEngraving = style === 'engraving';
  const isParchment = style === 'parchment';
  const forestMix = isEngraving ? 0.45 : 0.62;
  const contourMix = isCelestial ? 0.38 : isEngraving ? 0.50 : 0.28;

  // Map dirty grid bounds to pixel bounds with 3px hill-shade margin
  let px0 = 0;
  let py0 = 0;
  let px1 = pixelW - 1;
  let py1 = pixelH - 1;
  let gx0 = 0;
  let gy0 = 0;
  let gx1 = sw - 1;
  let gy1 = sh - 1;

  if (dirty) {
    const padGrid = 2;
    gx0 = Math.max(0, dirty.minX - padGrid);
    gy0 = Math.max(0, dirty.minY - padGrid);
    gx1 = Math.min(sw - 1, dirty.maxX + padGrid);
    gy1 = Math.min(sh - 1, dirty.maxY + padGrid);
    px0 = Math.max(0, Math.floor((gx0 / (sw - 1)) * (pixelW - 1)));
    py0 = Math.max(0, Math.floor((gy0 / (sh - 1)) * (pixelH - 1)));
    px1 = Math.min(pixelW - 1, Math.ceil((gx1 / (sw - 1)) * (pixelW - 1)));
    py1 = Math.min(pixelH - 1, Math.ceil((gy1 / (sh - 1)) * (pixelH - 1)));
  }

  for (let py = py0; py <= py1; py++) {
    const ny = py / (pixelH - 1);
    const by = Math.min(sh - 1, Math.round(py * yScale)) * sw;
    const nyUp = ny - eps < 0 ? 0 : ny - eps;
    const nyDn = ny + eps > 1 ? 1 : ny + eps;
    const rowOff = py * pixelW;

    for (let px = px0; px <= px1; px++) {
      const nx = px / (pixelW - 1);
      const h = fastSampleElev(elev, sw, sh, nx, ny);

      let r = 0;
      let g = 0;
      let b = 0;

      if (h <= SEA_LEVEL) {
        const d0 = h * invSea;
        const depth = d0 < 0 ? 0 : d0 > 1 ? 1 : d0;
        const t = depth * (0.35 + 0.65 * depth);
        r = p.deepSea[0] + (p.shallowSea[0] - p.deepSea[0]) * t;
        g = p.deepSea[1] + (p.shallowSea[1] - p.deepSea[1]) * t;
        b = p.deepSea[2] + (p.shallowSea[2] - p.deepSea[2]) * t;

        if (depth > 0.9) {
          const ft = ((depth - 0.9) / 0.1) * 0.72;
          r += (p.coastFoam[0] - r) * ft;
          g += (p.coastFoam[1] - g) * ft;
          b += (p.coastFoam[2] - b) * ft;
        }
        if ((isEngraving || isParchment) && depth > 0.62) {
          if (Math.sin(depth * 56) > 0.78) {
            const k = isEngraving ? 0.75 : 0.88;
            r *= k;
            g *= k;
            b *= k;
          }
        }
      } else {
        const t = (h - SEA_LEVEL) * invLand;
        if (t < 0.34) {
          const lt = t / 0.34;
          r = p.lowland[0] + (p.midland[0] - p.lowland[0]) * lt;
          g = p.lowland[1] + (p.midland[1] - p.lowland[1]) * lt;
          b = p.lowland[2] + (p.midland[2] - p.lowland[2]) * lt;
        } else if (t < 0.74) {
          const lt = (t - 0.34) / 0.4;
          r = p.midland[0] + (p.highland[0] - p.midland[0]) * lt;
          g = p.midland[1] + (p.highland[1] - p.midland[1]) * lt;
          b = p.midland[2] + (p.highland[2] - p.midland[2]) * lt;
        } else {
          const lt = (t - 0.74) / 0.26;
          r = p.highland[0] + (p.peak[0] - p.highland[0]) * lt;
          g = p.highland[1] + (p.peak[1] - p.highland[1]) * lt;
          b = p.highland[2] + (p.peak[2] - p.highland[2]) * lt;
        }

        const bx = Math.min(sw - 1, Math.round(px * xScale));
        const biome = biomes[by + bx];
        if (biome === BIOME_FOREST) {
          r += (p.forest[0] - r) * forestMix;
          g += (p.forest[1] - g) * forestMix;
          b += (p.forest[2] - b) * forestMix;
        } else if (biome === BIOME_DESERT) {
          r += (p.desert[0] - r) * 0.7;
          g += (p.desert[1] - g) * 0.7;
          b += (p.desert[2] - b) * 0.7;
        } else if (biome === BIOME_SNOW) {
          r += (p.snow[0] - r) * 0.85;
          g += (p.snow[1] - g) * 0.85;
          b += (p.snow[2] - b) * 0.85;
        } else if (biome === BIOME_FARM) {
          r += (p.farm[0] - r) * 0.55;
          g += (p.farm[1] - g) * 0.55;
          b += (p.farm[2] - b) * 0.55;
        } else if (biome === BIOME_RIVER) {
          r = p.river[0];
          g = p.river[1];
          b = p.river[2];
        }

        const t7 = t * 7;
        const bandEdge = Math.abs(t7 - Math.round(t7));
        if (bandEdge < 0.045) {
          if (isCelestial) {
            r += (229 - r) * contourMix;
            g += (207 - g) * contourMix;
            b += (160 - b) * contourMix;
          } else {
            const k = 1 - contourMix;
            r *= k;
            g *= k;
            b *= k;
          }
        }

        if (t < 0.028) {
          if (isCelestial) {
            r += (229 - r) * 0.55;
            g += (207 - g) * 0.55;
            b += (160 - b) * 0.55;
          } else {
            const k = isEngraving ? 0.82 : 0.55;
            r += (38 - r) * k;
            g += (32 - g) * k;
            b += (24 - b) * k;
          }
        }

        const nxL = nx - eps < 0 ? 0 : nx - eps;
        const nxR = nx + eps > 1 ? 1 : nx + eps;
        const hx = fastSampleElev(elev, sw, sh, nxR, ny) - fastSampleElev(elev, sw, sh, nxL, ny);
        const hy = fastSampleElev(elev, sw, sh, nx, nyDn) - fastSampleElev(elev, sw, sh, nx, nyUp);
        const sRaw = -(hx * 3.8 + hy * 3.8);
        const shade = (sRaw < -0.22 ? -0.22 : sRaw > 0.22 ? 0.22 : sRaw) * shadeScale;
        const mul = 1 + shade;
        r *= mul;
        g *= mul;
        b *= mul;
      }

      const grain = ((((px * 374761393 + py * 668265263) ^ 19) & 0xff) / 255 - 0.5) * grainAmp;
      const off = (rowOff + px) * 4;
      const rr = r + grain;
      const gg = g + grain;
      const bb = b + grain;
      data[off] = rr < 0 ? 0 : rr > 255 ? 255 : rr;
      data[off + 1] = gg < 0 ? 0 : gg > 255 ? 255 : gg;
      data[off + 2] = bb < 0 ? 0 : bb > 255 ? 255 : bb;
      data[off + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0, px0, py0, px1 - px0 + 1, py1 - py0 + 1);

  // Paint delicate crisp road dashes & tree canopy stipples only inside dirty bounds
  const cellW = pixelW / sw;
  const cellH = pixelH / sh;
  const canopyColor = isEngraving
    ? 'rgba(25,25,25,0.45)'
    : isCelestial
    ? 'rgba(92,162,150,0.45)'
    : 'rgba(54,84,48,0.42)';
  const roadR = Math.max(1.2, cellW * 0.34);
  const forestR = Math.max(1.4, cellW * 0.42);

  ctx.save();
  ctx.beginPath();
  ctx.rect(px0, py0, px1 - px0 + 1, py1 - py0 + 1);
  ctx.clip();

  for (let gy = gy0; gy <= gy1; gy++) {
    const row = gy * sw;
    const cy = (gy + 0.5) * cellH;
    for (let gx = gx0; gx <= gx1; gx++) {
      const idx = row + gx;
      const bm = biomes[idx];
      if (bm !== BIOME_ROAD && bm !== BIOME_FOREST) continue;
      if (elev[idx] <= SEA_LEVEL) continue;
      const cx = (gx + 0.5) * cellW;
      if (bm === BIOME_ROAD) {
        ctx.fillStyle = p.road;
        ctx.globalAlpha = 0.78;
        ctx.beginPath();
        ctx.arc(cx, cy, roadR, 0, Math.PI * 2);
        ctx.fill();
      } else if ((gx + gy) % 2 === 0 && hash2D(gx, gy, 53) > 0.32) {
        ctx.fillStyle = canopyColor;
        ctx.globalAlpha = 1;
        ctx.beginPath();
        ctx.arc(cx, cy, forestR, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();
}

export function createTerrainTextureBuffer(
  state: MapFieldState,
  style: MapStyle,
  pixelW = 448,
  pixelH = 336
): TerrainTextureBuffer {
  const canvas = document.createElement('canvas');
  canvas.width = pixelW;
  canvas.height = pixelH;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(pixelW, pixelH);
  const buf: TerrainTextureBuffer = { canvas, ctx, img, width: pixelW, height: pixelH };
  updateTerrainTextureRegion(buf, state, style, null);
  return buf;
}

/**
 * Generates a crisp terrain albedo canvas (used both by 2D Atlas and as the
 * high-res PBR CanvasTexture on the 3D terrain mesh!).
 */
export function buildTerrainTextureCanvas(
  state: MapFieldState,
  style: MapStyle,
  pixelW = 448,
  pixelH = 336
): HTMLCanvasElement {
  return createTerrainTextureBuffer(state, style, pixelW, pixelH).canvas;
}

export interface RenderAtlasOptions {
  style: MapStyle;
  pins: MapPin[];
  selectedPinId?: string | null;
  hoveredPinId?: string | null;
  journeyPoints?: JourneyPoint[];
  worldWidthKm: number;
  showGrid?: boolean;
  showLabels?: boolean;
  showCompass?: boolean;
  terrainCache?: HTMLCanvasElement | null;
}

export function renderAtlasToCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  state: MapFieldState,
  opts: RenderAtlasOptions
) {
  const p = getPalette(opts.style);
  const terrainCanvas = opts.terrainCache ?? buildTerrainTextureCanvas(state, opts.style, 512, 384);

  ctx.save();
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(terrainCanvas, 0, 0, w, h);

  // Graticule / rhumb lines
  if (opts.showGrid !== false) {
    ctx.strokeStyle = p.grid;
    ctx.lineWidth = 1;
    const cols = 8;
    const rows = 6;
    for (let i = 1; i < cols; i++) {
      const x = (w / cols) * i;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let j = 1; j < rows; j++) {
      const y = (h / rows) * j;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    if (opts.style === 'parchment' || opts.style === 'celestial') {
      // Subtle nautical rhumb lines radiating from bottom-right compass
      const rx = w * 0.90;
      const ry = h * 0.84;
      ctx.save();
      ctx.strokeStyle = p.grid;
      ctx.globalAlpha = 0.6;
      for (let a = 0; a < 16; a++) {
        const ang = (a / 16) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx + Math.cos(ang) * w * 1.4, ry + Math.sin(ang) * w * 1.4);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // Journey route polyline
  if (opts.journeyPoints && opts.journeyPoints.length > 0) {
    ctx.save();
    if (opts.journeyPoints.length >= 2) {
      ctx.strokeStyle = opts.style === 'celestial' ? '#F3C776' : '#A63A24';
      ctx.lineWidth = 2.6;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      opts.journeyPoints.forEach((pt, i) => {
        const px = pt.x * w;
        const py = pt.y * h;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
      ctx.setLineDash([]);
    }
    opts.journeyPoints.forEach((pt, idx) => {
      const px = pt.x * w;
      const py = pt.y * h;
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = opts.style === 'celestial' ? '#F3C776' : '#A63A24';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(px, py, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#18181B';
      ctx.font = '600 9px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(idx + 1), px, py + 0.5);
    });
    ctx.restore();
  }

  // Place pins & crisp serif labels
  for (const pin of opts.pins) {
    const px = pin.x * w;
    const py = pin.y * h;
    const isSel = pin.id === opts.selectedPinId;
    const isHov = pin.id === opts.hoveredPinId;
    const radius = pin.kind === 'capital' ? 6.5 : pin.kind === 'fortress' ? 5.5 : 5;

    if (isSel || isHov) {
      ctx.save();
      ctx.strokeStyle = p.pinFill;
      ctx.lineWidth = 2;
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.arc(px, py, radius + 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.fillStyle = p.pinFill;
    ctx.strokeStyle = p.pinStroke;
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (pin.kind === 'capital') {
      // Star diamond for capital
      ctx.moveTo(px, py - radius - 2);
      ctx.lineTo(px + radius + 2, py);
      ctx.lineTo(px, py + radius + 2);
      ctx.lineTo(px - radius - 2, py);
      ctx.closePath();
    } else if (pin.kind === 'fortress') {
      ctx.rect(px - radius, py - radius, radius * 2, radius * 2);
    } else {
      ctx.arc(px, py, radius, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    if (opts.showLabels !== false) {
      ctx.save();
      ctx.font =
        pin.kind === 'capital'
          ? '600 13px "Fraunces", Georgia, serif'
          : '500 11.5px "Fraunces", Georgia, serif';
      const tw = ctx.measureText(pin.label).width;
      const lx = px;
      const ly = py - radius - 10;
      ctx.fillStyle = p.labelBg;
      ctx.fillRect(lx - tw / 2 - 4, ly - 8, tw + 8, 16);
      ctx.fillStyle = p.ink;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(pin.label, lx, ly);
      ctx.restore();
    }
  }

  // Compass rose (bottom-right)
  if (opts.showCompass !== false) {
    drawCompassRose(ctx, w * 0.90, h * 0.84, Math.min(w, h) * 0.068, p.ink);
  }

  // Subtle scale bar (bottom-left)
  drawScaleBar(ctx, 22, h - 22, w, opts.worldWidthKm, p.ink, p.labelBg);

  // Subtle inner frame border
  ctx.strokeStyle = p.ink;
  ctx.globalAlpha = 0.25;
  ctx.lineWidth = 1;
  ctx.strokeRect(8, 8, w - 16, h - 16);
  ctx.restore();
}

function drawCompassRose(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  ink: string
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = ink;
  ctx.fillStyle = ink;
  ctx.globalAlpha = 0.8;

  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
  ctx.stroke();

  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 2);
    // Dark half
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.lineTo(r * 0.16, 0);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fill();
    // Light half
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.lineTo(-r * 0.16, 0);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  ctx.font = '600 10px "Fraunces", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText('U', 0, -r - 3);
  ctx.restore();
}

function drawScaleBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  mapPixelW: number,
  worldWidthKm: number,
  ink: string,
  bg: string
) {
  const targetKm = worldWidthKm >= 1500 ? 250 : worldWidthKm >= 800 ? 150 : 100;
  const barPx = Math.max(48, Math.min(180, (targetKm / worldWidthKm) * mapPixelW));

  ctx.save();
  ctx.fillStyle = bg;
  ctx.fillRect(x - 6, y - 20, barPx + 12, 26);
  ctx.strokeStyle = ink;
  ctx.fillStyle = ink;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(x, y - 5);
  ctx.lineTo(x, y);
  ctx.lineTo(x + barPx, y);
  ctx.lineTo(x + barPx, y - 5);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x + barPx / 2, y);
  ctx.lineTo(x + barPx / 2, y - 4);
  ctx.stroke();
  ctx.font = '500 10px "IBM Plex Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillText(`0`, x, y - 8);
  ctx.textAlign = 'right';
  ctx.fillText(`${targetKm} km`, x + barPx, y - 8);
  ctx.restore();
}

/** Generate high-resolution book-plate PNG for printing / book layout */
export function buildBookPlateCanvas(
  atlas: AtlasData,
  state: MapFieldState,
  overrideStyle?: MapStyle
): HTMLCanvasElement {
  const style = overrideStyle ?? atlas.style;
  const p = getPalette(style);
  const out = document.createElement('canvas');
  const W = 1600;
  const H = 1120;
  out.width = W;
  out.height = H;
  const ctx = out.getContext('2d')!;

  const paperBg = style === 'celestial' ? '#0D131E' : style === 'parchment' ? '#F3ECE0' : '#FFFFFF';
  ctx.fillStyle = paperBg;
  ctx.fillRect(0, 0, W, H);

  // Outer book plate double border
  ctx.strokeStyle = p.ink;
  ctx.lineWidth = 2.5;
  ctx.strokeRect(32, 32, W - 64, H - 64);
  ctx.lineWidth = 1;
  ctx.strokeRect(40, 40, W - 80, H - 80);

  // Map frame
  const mapX = 64;
  const mapY = 126;
  const mapW = W - 128;
  const mapH = 820;

  const terrainHi = buildTerrainTextureCanvas(state, style, 1024, 768);
  ctx.save();
  ctx.translate(mapX, mapY);
  renderAtlasToCanvas(ctx, mapW, mapH, state, {
    style,
    pins: atlas.pins,
    worldWidthKm: atlas.worldWidthKm,
    showGrid: true,
    showLabels: true,
    showCompass: true,
    terrainCache: terrainHi,
  });
  ctx.restore();

  // Header title
  ctx.fillStyle = p.ink;
  ctx.textAlign = 'center';
  ctx.font = '600 38px "Fraunces", Georgia, serif';
  ctx.fillText(atlas.mapTitle, W / 2, 84);
  ctx.font = '400 16px "Plus Jakarta Sans", sans-serif';
  ctx.globalAlpha = 0.72;
  ctx.fillText(atlas.mapSubtitle, W / 2, 108);
  ctx.globalAlpha = 1;

  // Footer legend of pinned places
  ctx.textAlign = 'left';
  ctx.font = '600 12px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Indeks Lokasi', 64, 984);

  ctx.strokeStyle = p.ink;
  ctx.globalAlpha = 0.25;
  ctx.beginPath();
  ctx.moveTo(64, 994);
  ctx.lineTo(W - 64, 994);
  ctx.stroke();
  ctx.globalAlpha = 1;

  const cols = 4;
  const colW = (W - 128) / cols;
  atlas.pins.slice(0, 12).forEach((pin, idx) => {
    const c = idx % cols;
    const r = Math.floor(idx / cols);
    const lx = 64 + c * colW;
    const ly = 1020 + r * 24;
    ctx.font = '500 12px "IBM Plex Mono", monospace';
    ctx.fillStyle = p.ink;
    ctx.fillText(`${idx + 1}.`, lx, ly);
    ctx.font = '500 13px "Fraunces", Georgia, serif';
    ctx.fillText(pin.label, lx + 26, ly);
  });

  // Subtle bottom credit
  ctx.textAlign = 'right';
  ctx.font = '400 11px "IBM Plex Mono", monospace';
  ctx.globalAlpha = 0.55;
  ctx.fillText(`Skala lebar peta: ${atlas.worldWidthKm} km`, W - 64, 1072);
  ctx.globalAlpha = 1;

  return out;
}

// ---------- Terrain-aware Journey Calculator ----------
export interface JourneySegment {
  fromLabel: string;
  toLabel: string;
  distanceKm: number;
  days: number;
  dominantTerrain: string;
  hasSea: boolean;
}

export interface JourneySummary {
  totalKm: number;
  totalDays: number;
  segments: JourneySegment[];
  seaSharePct: number;
  roadSharePct: number;
}

export function calculateJourney(
  points: JourneyPoint[],
  state: MapFieldState,
  worldWidthKm: number,
  mode: TravelMode
): JourneySummary {
  if (points.length < 2) {
    return { totalKm: 0, totalDays: 0, segments: [], seaSharePct: 0, roadSharePct: 0 };
  }

  const aspect = state.height / state.width;
  const worldHeightKm = worldWidthKm * aspect;
  const baseSpeed = TRAVEL_MODES[mode].kmPerDay;

  let totalKm = 0;
  let totalDays = 0;
  let seaSamples = 0;
  let roadSamples = 0;
  let allSamples = 0;
  const segments: JourneySegment[] = [];

  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const dxKm = (b.x - a.x) * worldWidthKm;
    const dyKm = (b.y - a.y) * worldHeightKm;
    const segKm = Math.hypot(dxKm, dyKm);
    const steps = Math.max(8, Math.ceil(segKm / 8));
    const stepKm = segKm / steps;

    let segDays = 0;
    const counts = { sea: 0, road: 0, mountain: 0, forest: 0, desert: 0, plain: 0 };

    for (let s = 0; s < steps; s++) {
      const t = (s + 0.5) / steps;
      const sx = a.x + (b.x - a.x) * t;
      const sy = a.y + (b.y - a.y) * t;
      const h = sampleElevation(state, sx, sy);
      const biome = sampleBiome(state, sx, sy);
      allSamples++;

      let effectiveSpeed = baseSpeed;
      if (h <= SEA_LEVEL) {
        counts.sea++;
        seaSamples++;
        // Crossing water automatically uses boat/ship speed
        effectiveSpeed = mode === 'ship' ? baseSpeed : 92;
      } else if (biome === BIOME_ROAD) {
        counts.road++;
        roadSamples++;
        effectiveSpeed = mode === 'ship' ? 28 : baseSpeed * 1.28;
      } else if (h > 0.72) {
        counts.mountain++;
        effectiveSpeed = mode === 'ship' ? 18 : baseSpeed * 0.45;
      } else if (biome === BIOME_FOREST) {
        counts.forest++;
        effectiveSpeed = mode === 'ship' ? 24 : baseSpeed * 0.72;
      } else if (biome === BIOME_DESERT) {
        counts.desert++;
        effectiveSpeed = mode === 'ship' ? 24 : baseSpeed * 0.68;
      } else {
        counts.plain++;
        effectiveSpeed = mode === 'ship' ? 26 : baseSpeed;
      }

      segDays += stepKm / effectiveSpeed;
    }

    const dominantKey = (Object.entries(counts) as [string, number][]).sort(
      (u, v) => v[1] - u[1]
    )[0][0];
    const terrainLabelMap: Record<string, string> = {
      sea: 'Lautan',
      road: 'Jalan Raya',
      mountain: 'Pegunungan',
      forest: 'Hutan',
      desert: 'Gurun',
      plain: 'Dataran',
    };

    totalKm += segKm;
    totalDays += segDays;
    segments.push({
      fromLabel: a.label || `Titik ${i + 1}`,
      toLabel: b.label || `Titik ${i + 2}`,
      distanceKm: segKm,
      days: segDays,
      dominantTerrain: terrainLabelMap[dominantKey] || 'Dataran',
      hasSea: counts.sea > 0,
    });
  }

  return {
    totalKm,
    totalDays,
    segments,
    seaSharePct: allSamples ? Math.round((seaSamples / allSamples) * 100) : 0,
    roadSharePct: allSamples ? Math.round((roadSamples / allSamples) * 100) : 0,
  };
}
