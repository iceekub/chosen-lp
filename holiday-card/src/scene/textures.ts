import * as THREE from 'three';

const LAYER_URLS_RAW = import.meta.glob<string>('../assets/layers/*.webp', {
  eager: true,
  query: '?url',
  import: 'default',
});

const HULL_URLS_RAW = import.meta.glob<string>('../assets/hulls/*-hull.webp', {
  eager: true,
  query: '?url',
  import: 'default',
});

const LAYER_URL_BY_KEY: Record<string, string> = {};
for (const [path, url] of Object.entries(LAYER_URLS_RAW)) {
  const filename = path.split('/').pop() ?? '';
  const key = filename.replace(/\.webp$/i, '');
  if (key) LAYER_URL_BY_KEY[key] = url;
}

const HULL_URL_BY_KEY: Record<string, string> = {};
for (const [path, url] of Object.entries(HULL_URLS_RAW)) {
  const filename = path.split('/').pop() ?? '';
  const key = filename.replace(/-hull\.webp$/i, '');
  if (key) HULL_URL_BY_KEY[key] = url;
}

export interface SceneTextures {
  layers: Record<string, THREE.Texture>;
  hulls: Record<string, THREE.Texture>;
  fallbackHull: THREE.DataTexture;
  transparentFallback: THREE.DataTexture;
  hasLayerUrl: (key: string) => boolean;
  hasHullUrl: (key: string) => boolean;
  ensureLayers: (
    keys: Iterable<string>,
    onLoaded?: (tex: THREE.Texture) => void,
  ) => Promise<boolean>;
  ensureHulls: (
    keys: Iterable<string>,
    onLoaded?: (tex: THREE.Texture) => void,
  ) => Promise<boolean>;
  multiplyShadowMask: THREE.CanvasTexture;
  fairyCoreGlow: THREE.CanvasTexture;
  fairyHaloAtlas: THREE.CanvasTexture;
  starCoreGlow: THREE.CanvasTexture;
  starHaloGlow: THREE.CanvasTexture;
  treeAmbientGlow: THREE.CanvasTexture;
  snowflakeSoft: THREE.CanvasTexture;
}

function configureTexture(
  tex: THREE.Texture,
  maxAnisotropy: number,
  opts?: {
    repeatX?: boolean;
    repeatY?: boolean;
    mirrorRepeat?: boolean;
    rawSrgb?: boolean;
    noMipmaps?: boolean;
  },
): THREE.Texture {
  tex.colorSpace = opts?.rawSrgb ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.anisotropy = opts?.noMipmaps ? 1 : maxAnisotropy;
  if (opts?.noMipmaps) {
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
  } else {
    tex.minFilter = THREE.LinearMipmapLinearFilter;
  }
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = opts?.mirrorRepeat
    ? THREE.MirroredRepeatWrapping
    : opts?.repeatX
      ? THREE.RepeatWrapping
      : THREE.ClampToEdgeWrapping;
  tex.wrapT = opts?.mirrorRepeat
    ? THREE.MirroredRepeatWrapping
    : opts?.repeatY
      ? THREE.RepeatWrapping
      : THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

async function loadImageTexture(
  loader: THREE.TextureLoader,
  url: string,
  maxAnisotropy: number,
  opts?: {
    repeatX?: boolean;
    repeatY?: boolean;
    mirrorRepeat?: boolean;
    rawSrgb?: boolean;
    noMipmaps?: boolean;
  },
): Promise<THREE.Texture> {
  if (typeof createImageBitmap === 'function' && typeof fetch === 'function') {
    const resp = await fetch(url);
    if (!resp.ok) {
      throw new Error(`Failed to fetch texture ${url} (HTTP ${resp.status})`);
    }
    const blob = await resp.blob();
    const bitmap = await createImageBitmap(blob, {
      imageOrientation: 'flipY',
      premultiplyAlpha: 'none',
      colorSpaceConversion: 'none',
    });
    const w = bitmap.width;
    const h = bitmap.height;
    const tex = new THREE.Texture(bitmap);
    tex.flipY = false;
    // Immediately release CPU decoded RGBA bitmap memory (~140-195 MiB RAM!) once uploaded to WebGL!
    let released = false;
    tex.onUpdate = () => {
      if (released) return;
      released = true;
      tex.userData.uploaded = true;
      const data = tex.source.data as ImageBitmap | null;
      if (data && typeof data.close === 'function') {
        data.close();
      }
      tex.source.data = { width: w, height: h };
    };
    return configureTexture(tex, maxAnisotropy, opts);
  }

  return new Promise((resolve, reject) => {
    loader.load(
      url,
      (tex) => resolve(configureTexture(tex, maxAnisotropy, opts)),
      undefined,
      (err) => reject(err),
    );
  });
}

function createMultiplyShadowMaskTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, size, size);

  const lobes: Array<[number, number, number, number, number]> = [
    [0.5, 0.5, 0.44, 0.85, 0.36],
    [0.41, 0.53, 0.31, 0.50, 0.17],
    [0.6, 0.47, 0.28, 0.46, 0.15],
  ];

  ctx.globalCompositeOperation = 'lighter';
  for (const [cx, cy, r, a0, a1] of lobes) {
    const g = ctx.createRadialGradient(
      size * cx,
      size * cy,
      size * 0.02,
      size * cx,
      size * cy,
      size * r,
    );
    g.addColorStop(0.0, `rgba(255, 255, 255, ${a0})`);
    g.addColorStop(0.5, `rgba(255, 255, 255, ${a1})`);
    g.addColorStop(0.88, 'rgba(255, 255, 255, 0.03)');
    g.addColorStop(1.0, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  ctx.globalCompositeOperation = 'source-over';

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function createRadialGlowTexture(stops: Array<[number, string]>): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const g = ctx.createRadialGradient(
    size * 0.5,
    size * 0.5,
    0,
    size * 0.5,
    size * 0.5,
    size * 0.5,
  );
  for (const [offset, color] of stops) {
    g.addColorStop(offset, color);
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function createRadialGlowAtlas(palettes: ReadonlyArray<Array<[number, string]>>): THREE.CanvasTexture {
  const tile = 128;
  const canvas = document.createElement('canvas');
  canvas.width = tile * palettes.length;
  canvas.height = tile;
  const ctx = canvas.getContext('2d')!;

  palettes.forEach((stops, idx) => {
    const ox = idx * tile;
    const g = ctx.createRadialGradient(
      ox + tile * 0.5,
      tile * 0.5,
      0,
      ox + tile * 0.5,
      tile * 0.5,
      tile * 0.5,
    );
    for (const [offset, color] of stops) {
      g.addColorStop(offset, color);
    }
    ctx.fillStyle = g;
    ctx.fillRect(ox, 0, tile, tile);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

function createWatercolorSnowflakeTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const dabs: Array<[number, number, number, number]> = [
    [0.5, 0.5, 0.44, 0.96],
    [0.44, 0.47, 0.30, 0.62],
    [0.57, 0.54, 0.27, 0.54],
  ];
  for (const [cx, cy, r, a] of dabs) {
    const g = ctx.createRadialGradient(
      size * cx,
      size * cy,
      0,
      size * cx,
      size * cy,
      size * r,
    );
    g.addColorStop(0.0, `rgba(255, 255, 255, ${a})`);
    g.addColorStop(0.46, `rgba(255, 255, 255, ${a * 0.72})`);
    g.addColorStop(0.80, `rgba(255, 255, 255, ${a * 0.18})`);
    g.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function getLayerTextureOpts(key: string) {
  if (key === 'paper-tooth') return { repeatX: true, repeatY: true, rawSrgb: true };
  if (key === 'sky-wash-field') return { mirrorRepeat: true, rawSrgb: true };
  if (key === 'trunk-shadows-atlas') return { rawSrgb: true, noMipmaps: true };
  if (key === 'trail-ribbon-continuous') return { repeatX: false, repeatY: true };
  if (
    key === 'footstep-splash-atlas' ||
    key === 'sky-wash-day' ||
    key === 'cardinal-cel-sheet' ||
    key === 'hero-star-topper' ||
    key === 'hero-ornaments-atlas' ||
    key === 'snow-clumps-atlas'
  ) {
    return { noMipmaps: true };
  }
  return undefined;
}

export function createSceneTextures(maxAnisotropy: number): SceneTextures {
  const loader = new THREE.TextureLoader();
  const layers: Record<string, THREE.Texture> = {};
  const hulls: Record<string, THREE.Texture> = {};
  const inflightLayers = new Map<string, Promise<THREE.Texture>>();
  const inflightHulls = new Map<string, Promise<THREE.Texture>>();

  const ensureLayers = async (
    keys: Iterable<string>,
    onLoaded?: (tex: THREE.Texture) => void,
  ): Promise<boolean> => {
    const pending: Array<Promise<unknown>> = [];
    let loadedAny = false;
    for (const key of new Set(keys)) {
      if (layers[key]) continue;
      const url = LAYER_URL_BY_KEY[key];
      if (!url) continue;
      loadedAny = true;
      let p = inflightLayers.get(key);
      if (!p) {
        p = loadImageTexture(loader, url, maxAnisotropy, getLayerTextureOpts(key))
          .then((tex) => {
            layers[key] = tex;
            return tex;
          })
          .finally(() => {
            inflightLayers.delete(key);
          });
        inflightLayers.set(key, p);
      }
      pending.push(
        onLoaded
          ? p.then((tex) => {
              onLoaded(tex);
              return tex;
            })
          : p,
      );
    }
    if (pending.length > 0) {
      await Promise.all(pending);
    }
    return loadedAny;
  };

  const ensureHulls = async (
    keys: Iterable<string>,
    onLoaded?: (tex: THREE.Texture) => void,
  ): Promise<boolean> => {
    const pending: Array<Promise<unknown>> = [];
    let loadedAny = false;
    for (const key of new Set(keys)) {
      if (hulls[key]) continue;
      const url = HULL_URL_BY_KEY[key];
      if (!url) continue;
      loadedAny = true;
      let p = inflightHulls.get(key);
      if (!p) {
        p = loadImageTexture(loader, url, maxAnisotropy, { rawSrgb: true })
          .then((tex) => {
            hulls[key] = tex;
            return tex;
          })
          .finally(() => {
            inflightHulls.delete(key);
          });
        inflightHulls.set(key, p);
      }
      pending.push(
        onLoaded
          ? p.then((tex) => {
              onLoaded(tex);
              return tex;
            })
          : p,
      );
    }
    if (pending.length > 0) {
      await Promise.all(pending);
    }
    return loadedAny;
  };

  const fallbackHull = new THREE.DataTexture(new Uint8Array([0, 255, 128, 255]), 1, 1);
  fallbackHull.colorSpace = THREE.NoColorSpace;
  fallbackHull.needsUpdate = true;

  const transparentFallback = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1);
  transparentFallback.colorSpace = THREE.SRGBColorSpace;
  transparentFallback.needsUpdate = true;

  return {
    layers,
    hulls,
    fallbackHull,
    transparentFallback,
    hasLayerUrl: (key: string) => key in LAYER_URL_BY_KEY,
    hasHullUrl: (key: string) => key in HULL_URL_BY_KEY,
    ensureLayers,
    ensureHulls,
    multiplyShadowMask: createMultiplyShadowMaskTexture(),
    fairyCoreGlow: createRadialGlowTexture([
      [0.0, 'rgba(255, 247, 220, 0.98)'],
      [0.26, 'rgba(255, 236, 184, 0.82)'],
      [0.58, 'rgba(240, 200, 128, 0.24)'],
      [1.0, 'rgba(235, 194, 118, 0.0)'],
    ]),
    // 5-tile horizontal halo atlas (0: Cranberry, 1: Amber, 2: Viridian, 3: Cobalt, 4: Warm-White)
    // enables single-draw-call InstancedMesh rendering of all 43 fairy-light halos!
    fairyHaloAtlas: createRadialGlowAtlas([
      // 0: Cranberry (#D85A4A)
      [
        [0.0, 'rgba(232, 112, 92, 0.86)'],
        [0.32, 'rgba(216, 90, 74, 0.56)'],
        [0.66, 'rgba(196, 74, 62, 0.16)'],
        [1.0, 'rgba(196, 74, 62, 0.0)'],
      ],
      // 1: Amber (#E8A348)
      [
        [0.0, 'rgba(248, 196, 106, 0.86)'],
        [0.32, 'rgba(232, 163, 72, 0.56)'],
        [0.66, 'rgba(214, 142, 54, 0.16)'],
        [1.0, 'rgba(214, 142, 54, 0.0)'],
      ],
      // 2: Viridian (#4E8F68)
      [
        [0.0, 'rgba(112, 176, 134, 0.84)'],
        [0.32, 'rgba(78, 143, 104, 0.54)'],
        [0.66, 'rgba(62, 122, 88, 0.15)'],
        [1.0, 'rgba(62, 122, 88, 0.0)'],
      ],
      // 3: Cobalt (#547DB2)
      [
        [0.0, 'rgba(122, 162, 212, 0.84)'],
        [0.32, 'rgba(84, 125, 178, 0.54)'],
        [0.66, 'rgba(66, 106, 158, 0.15)'],
        [1.0, 'rgba(66, 106, 158, 0.0)'],
      ],
      // 4: Warm-White honey glow
      [
        [0.0, 'rgba(248, 222, 158, 0.68)'],
        [0.36, 'rgba(236, 196, 116, 0.34)'],
        [0.72, 'rgba(230, 186, 108, 0.09)'],
        [1.0, 'rgba(230, 186, 108, 0.0)'],
      ],
    ]),
    // Verbatim e70db2c honey-gold Star Topper inner & outer radial glow textures
    starCoreGlow: createRadialGlowTexture([
      [0.0, 'rgba(255, 248, 218, 0.96)'],
      [0.28, 'rgba(246, 220, 156, 0.78)'],
      [0.62, 'rgba(232, 188, 110, 0.26)'],
      [1.0, 'rgba(230, 186, 108, 0.0)'],
    ]),
    starHaloGlow: createRadialGlowTexture([
      [0.0, 'rgba(255, 244, 206, 0.88)'],
      [0.24, 'rgba(246, 222, 158, 0.56)'],
      [0.56, 'rgba(238, 204, 134, 0.18)'],
      [1.0, 'rgba(235, 200, 128, 0.0)'],
    ]),
    treeAmbientGlow: createRadialGlowTexture([
      [0.0, 'rgba(246, 226, 170, 0.26)'],
      [0.45, 'rgba(244, 216, 152, 0.12)'],
      [0.78, 'rgba(244, 216, 152, 0.03)'],
      [1.0, 'rgba(244, 216, 152, 0.0)'],
    ]),
    snowflakeSoft: createWatercolorSnowflakeTexture(),
  };
}
