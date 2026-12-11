import * as THREE from 'three';

/**
 * Shared reactive Blue-Hour / Twilight & Warm Candlelit Spill uniforms bound by reference
 * across sky, snow ground, trail ribbon, mist veils, all sprites, and Pass 2 paper tooth.
 */
export interface SharedTwilightUniforms {
  uTwilight: { value: number };
  uFogColor: { value: THREE.Color };
  uAerialMistColor: { value: THREE.Color };
  uTreePos: { value: THREE.Vector3 };
  uWarmSpillStrength: { value: number };
  uStarTime: { value: number };
  // Shared Near-Camera Depth-of-Field controls (decoupled Tree DoF vs Snow Particle Bokeh DoF)
  uTreeDofStrength: { value: number };
  uSnowDofStrength: { value: number };
  uDofFocalNear: { value: number };
  uDofNearBlurMax: { value: number };
  uDofMaxRadiusPx: { value: number };
  // Shared Sky-Stain Knock-Out uniforms for bg-mist trees (15.07.29.png translucent sky stain + opaque knockout!)
  uSkyTex: { value: THREE.Texture | null };
  uViewportPx: { value: THREE.Vector2 };
  uBgStain: { value: number };
  // Shared Camera-Level Cold-Pressed Paper Grain strength (?paperGrain=0..2, default 1.0)
  uPaperGrain: { value: number };
  // Shared Opt-In Tree Distance-LOD Hull Wash controls (?treeLod=off|on, strictly OFF by default!)
  uTreeLodEnabled: { value: number };
  uLodNear: { value: number };
  uLodFar: { value: number };
  uLodRim: { value: number };
  uLodMottle: { value: number };
  uLodStain: { value: number };
  uLodKnockout: { value: number };
  // Problem A & Problem B Live Evaluation Controls
  uGiShadowScale: { value: number };
  uCastShadowScale: { value: number };
  uClearingFogMode: { value: number }; // 0=linear, 1=bowl, 2=valley, 3=particles, 4=dissolve, 5=dissolve-ribbons
  uMistTime: { value: number };
  uMistDissolveH: { value: number };
  uMistDissolveAmt: { value: number };
  uWispRibbons: { value: number };
  // Layered-Wash LOD Background Trees orthogonal knobs (unified with uLod*!)
  uWashMerge: { value: number };
  uWashLayerStep: { value: number };
  uMoonSnowTint: { value: THREE.Color };
  uValleyMistColor: { value: THREE.Color };
  uPuffCoolColor: { value: THREE.Color };
  uPuffWarmColor: { value: THREE.Color };
  // Night Ground / Fog Match & Hero Tree Ground Light Pool Knobs (0 visual drift at defaults!)
  uGroundFogMatch: { value: number };
  uTreeGroundGlow: { value: number };
  uTreeGroundRadius: { value: number };
  uTreeGroundFalloff: { value: number };
  uTreeGroundColor: { value: THREE.Color };
  // Diegetic C6 spread atmosphere uniforms (strictly 0.0 for C1-C5 & p <= 0.55!)
  uDiegeticMistMix: { value: number };
  uDiegeticSkyMix: { value: number };
  uDiegeticPortrait: { value: number };
  uCopyQuietNdc: { value: THREE.Vector4 };
  uCopyQuietStrength: { value: number };
  uC6MobileFootstepFade: { value: number };
}

export function createSharedTwilightUniforms(treePos: THREE.Vector3): SharedTwilightUniforms {
  return {
    uTwilight: { value: 0.0 },
    uFogColor: { value: new THREE.Color(0xedf1ee) },
    uAerialMistColor: { value: new THREE.Color(0xf6f3eb) },
    uTreePos: { value: treePos.clone() },
    uWarmSpillStrength: { value: 0.88 },
    uStarTime: { value: 0.0 },
    uTreeDofStrength: { value: 0.0 },
    uSnowDofStrength: { value: 1.0 },
    uDofFocalNear: { value: 6.60 },
    uDofNearBlurMax: { value: 0.85 },
    uDofMaxRadiusPx: { value: 12.5 },
    uSkyTex: { value: null },
    uViewportPx: { value: new THREE.Vector2(1440, 900) },
    uBgStain: { value: 0.60 },
    uPaperGrain: { value: 1.0 },
    uTreeLodEnabled: { value: 0.0 },
    uLodNear: { value: 7.5 },
    uLodFar: { value: 48.0 },
    uLodRim: { value: 1.14 },
    uLodMottle: { value: 0.68 },
    uLodStain: { value: 1.20 },
    uLodKnockout: { value: 1.0 },
    uGiShadowScale: { value: 0.0 },
    uCastShadowScale: { value: 0.0 },
    uClearingFogMode: { value: 0.0 },
    uMistTime: { value: 0.0 },
    uMistDissolveH: { value: 1.0 },
    uMistDissolveAmt: { value: 1.0 },
    uWispRibbons: { value: 1.0 },
    uWashMerge: { value: 1.0 },
    uWashLayerStep: { value: 0.55 },
    uMoonSnowTint: { value: new THREE.Color(0xc5d4e8) },
    uValleyMistColor: { value: new THREE.Color(0xeef3f1) },
    uPuffCoolColor: { value: new THREE.Color(0xf6f8fa) },
    uPuffWarmColor: { value: new THREE.Color(0xfdfbf6) },
    uGroundFogMatch: { value: 0.0 },
    uTreeGroundGlow: { value: 0.0 },
    uTreeGroundRadius: { value: 1.0 },
    uTreeGroundFalloff: { value: 1.0 },
    uTreeGroundColor: { value: new THREE.Color(0xffe8be) },
    uDiegeticMistMix: { value: 0.0 },
    uDiegeticSkyMix: { value: 0.0 },
    uDiegeticPortrait: { value: 0.0 },
    uCopyQuietNdc: { value: new THREE.Vector4(2, 2, -2, -2) },
    uCopyQuietStrength: { value: 0.0 },
    uC6MobileFootstepFade: { value: 0.0 },
  };
}

/**
 * Shared GLSL helpers for Problem B Clearing Distance Fog modes (`linear` | `bowl` | `valley`):
 *  - `linear` (0): exact planar FogExp2 (`1 - exp(-(d * fogDensity)^2)`).
 *  - `bowl`   (1): 2D amphitheater clearing bowl (`notchRecess` centered at x=0.85 + rotated 2-oct
 *                  watercolor FBM snowdrift lobes ±3.6m + soft `pow(..., 1.35)` toe).
 *  - `valley` (2): analytic 3D height-attenuated ground-hugging valley mist `exp(-hAbovePool / 1.15)`
 *                  shared identically across snowfield ground & corridor/clearing sprites.
 */
const CLEARING_FOG_GLSL = /* glsl */ `
float cfHash21(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float cfNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = cfHash21(i);
  float b = cfHash21(i + vec2(1.0, 0.0));
  float c = cfHash21(i + vec2(0.0, 1.0));
  float d = cfHash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float cfFbm2(vec2 p) {
  mat2 rot = mat2(0.84, -0.54, 0.54, 0.84);
  float v = 0.62 * cfNoise(p);
  v += 0.38 * cfNoise(rot * p * 2.13 + vec2(7.3, 4.1));
  return v;
}

float evalBowlGroundFog(vec3 worldPos, float fogDepth, float fogDensity) {
  float notchRecess = 7.5 * exp(-pow((worldPos.x - 0.85) / 6.2, 2.0));
  mat2 driftRot = mat2(0.84, -0.54, 0.54, 0.84);
  float driftLobe = (cfFbm2(driftRot * (worldPos.xz * 0.11)) - 0.5) * 7.2;
  float effDepth = max(0.0, fogDepth - notchRecess + driftLobe);
  float rawBowl = 1.0 - exp(-fogDensity * fogDensity * effDepth * effDepth);
  return pow(clamp(rawBowl, 0.0, 1.0), 1.35);
}

float evalValleyMist(vec3 worldPos, float fogDepth, vec3 treePos) {
  // Analytic 3D valley basin elevation dipping along the central clearing swale & rising toward flanks
  float swaleDip = -0.35 * exp(-pow((worldPos.x - 0.85) / 7.2, 2.0));
  float basinRise = 1.0 - smoothstep(-34.0, -10.0, worldPos.z);
  float bankUndul = (cfFbm2(worldPos.xz * 0.088 + vec2(2.1, -3.7)) - 0.5) * 0.68;
  float yValley = 1.18 * basinRise + bankUndul - swaleDip * 0.28;
  float hAbovePool = max(0.0, worldPos.y - yValley);
  float heightAtten = exp(-hAbovePool / 1.15);
  float distFactor = smoothstep(8.2, 32.0, fogDepth);
  vec2 dHero = worldPos.xz - treePos.xz;
  float heroPocket = 1.0 - 0.58 * exp(-dot(dHero, dHero) / (4.9 * 4.9));
  return clamp(distFactor * heightAtten * heroPocket * 0.74, 0.0, 0.82);
}

/**
 * Shared Night Snow Tint + Clearing Ground Match + Hero Tree Ground Light Pool evaluator.
 * Used identically by snow ground, classic snow trail, and tree-base snow collars so
 * zero seam appears across any combination of Night Fog / Ground / Tree Light knobs!
 */
vec3 evalNightSnowAndTreeLight(
  vec3 baseRgb,
  vec3 worldPos,
  vec3 treePos,
  float twilight,
  vec3 moonSnowTint,
  vec3 fogColor,
  float groundFogMatch,
  float warmSpillStrength,
  float treeGroundGlow,
  float treeGroundRadius,
  float treeGroundFalloff,
  vec3 treeGroundColor
) {
  if (twilight <= 0.0001) return baseRgb;
  // Tight, cozy hero-centered elliptical light pool hugging the Christmas tree skirt (uTreePos.xz)
  vec2 dTree = worldPos.xz - treePos.xz;
  float radScale = max(0.25, treeGroundRadius);
  float rx = 3.25 * radScale;
  float rz = 2.65 * radScale;
  float normR2 = (dTree.x * dTree.x) / (rx * rx) + (dTree.y * dTree.y) / (rz * rz);
  float radial = exp(-pow(max(normR2, 1e-6), max(0.50, treeGroundFalloff)));
  float glowScale = max(0.0, treeGroundGlow);
  float baseSpill = radial * warmSpillStrength * twilight;
  float spill = clamp(baseSpill * min(glowScale, 1.35), 0.0, 1.0);

  // 1) Cool moonlit night snow tint (lifted softly inside the localized hero tree light pool)
  vec3 nightRgb = baseRgb * mix(vec3(1.0), moonSnowTint, twilight * (1.0 - spill * 0.68));

  // 2) Optional Clearing Ground Match pulls clearing-zone night snow smoothly into active night fog
  //    (keeping earlier corridor wood-walk snow brighter while letting hero tree glow shine through!)
  if (groundFogMatch > 0.0001) {
    float clearingZone = (1.0 - smoothstep(-24.5, -10.5, worldPos.z)) * smoothstep(0.25, 0.95, twilight);
    float matchW = clearingZone * groundFogMatch * (1.0 - clamp(baseSpill * glowScale * 0.65, 0.0, 0.88));
    nightRgb = mix(nightRgb, fogColor, clamp(matchW, 0.0, 1.0));
  }

  // 3) Warm incandescent light pool cast onto the snow from the hero Christmas tree lights!
  //    Uses a smooth filmic watercolor highlight shoulder so even high glow/radius preserves
  //    rich warm golden pigment & Pass 2 cold-pressed paper tooth with ZERO R=255 clipping!
  float maxC = max(0.001, max(treeGroundColor.r, max(treeGroundColor.g, treeGroundColor.b)));
  vec3 warmNorm = treeGroundColor / maxC;
  vec3 warmTarget = mix(vec3(1.0), warmNorm, 0.44) * 1.05;
  vec3 warmMult = mix(vec3(1.0), warmTarget, clamp(baseSpill * min(glowScale, 1.0) * 0.58, 0.0, 0.68));
  vec3 litRgb = nightRgb * warmMult;

  // Extra soft scattered candlelight bounce for lush golden pool over darker twilight-blue snow
  float extraGlow = max(0.0, glowScale - 1.0) * baseSpill;
  float snowDarkness = clamp(1.0 - dot(moonSnowTint, vec3(0.2126, 0.7152, 0.0722)) * 1.45, 0.0, 0.65);
  float scatterAmt = extraGlow * 0.22 + baseSpill * glowScale * snowDarkness * 0.12;
  if (scatterAmt > 0.0001) {
    vec3 bounceCol = mix(warmNorm, treeGroundColor, 0.76) * 0.96;
    // Soft asymptotic watercolor shoulder capping linear snow < 0.78 (sRGB < ~238 post-paper-tooth!)
    vec3 capLin = vec3(0.77, 0.75, 0.70);
    vec3 avail = max(vec3(0.0), capLin - litRgb);
    vec3 desiredAdd = bounceCol * scatterAmt;
    litRgb += (desiredAdd * avail) / (avail + desiredAdd + vec3(1e-4));
  }

  // Smooth filmic top-end highlight roll-off strictly under Pass-2 paper-tooth headroom (zero 255 clipping!),
  // blended smoothly from 0 at twilight=0 so there is ZERO ground darkening jump across p=28%->29%!
  vec3 kneeStart = vec3(0.68);
  vec3 kneeCap = vec3(0.79);
  vec3 over = max(vec3(0.0), litRgb - kneeStart);
  vec3 span = kneeCap - kneeStart;
  vec3 rolledRgb = min(litRgb, kneeStart) + (over * span) / (span + over + vec3(1e-4));
  float kneeWeight = smoothstep(0.0, 0.25, twilight);
  return mix(litRgb, rolledRgb, kneeWeight);
}

/**
 * Rank 1 & Rank 2 World-Anchored In-Shader Bottom-Up Wet-on-Wet Clearing Mist Dissolution:
 * Returns vec2(mistWeight, basinMask) so trees dissolve organically from the snowline upward
 * with rotated 2D (x,y) FBM wet-bloom plumes while keeping Hero Tree, Cardinal, and near
 * foreground corridor trees crystal clear!
 */
vec2 evalClearingMistDissolve(
  vec3 worldPos,
  float fogDepth,
  vec3 treePos,
  float mistTime,
  float dissolveH,
  float dissolveAmt
) {
  if (dissolveAmt <= 0.001) return vec2(0.0);
  float rearBasin = 1.0 - smoothstep(-26.5, -18.5, worldPos.z);
  float flankBasin = smoothstep(3.4, 6.8, abs(worldPos.x - 0.85))
                   * (1.0 - smoothstep(-17.5, -11.5, worldPos.z)) * 0.78;
  float basin = clamp(max(rearBasin, flankBasin), 0.0, 1.0);
  float camGuard = smoothstep(3.6, 6.8, fogDepth);
  vec2 dHero = worldPos.xz - treePos.xz;
  float heroClear = 1.0 - 0.94 * exp(-dot(dHero, dHero) / (4.5 * 4.5));
  float basinMask = clamp(basin * camGuard * heroClear * dissolveAmt, 0.0, 1.0);
  if (basinMask <= 0.001) return vec2(0.0);

  mat2 rotP = mat2(0.86, -0.51, 0.51, 0.86);
  vec2 p1 = rotP * vec2(worldPos.x * 0.21 - mistTime * 0.042, worldPos.y * 0.52 + worldPos.z * 0.08);
  vec2 p2 = vec2(worldPos.x * 0.37 + mistTime * 0.026, worldPos.y * 0.78 - worldPos.z * 0.11);
  float plumeFbm = cfFbm2(p1) * 0.65 + cfFbm2(p2) * 0.35;

  float hScale = max(0.30, dissolveH);
  float yMistTop = mix(0.85, 2.35, rearBasin) * hScale + (plumeFbm - 0.5) * 0.92 * hScale;
  float verticalMelt = 1.0 - smoothstep(-0.18, max(0.32, yMistTop), worldPos.y);
  float edgeCurl = pow(clamp(verticalMelt, 0.0, 1.0), 1.15);
  float mistWeight = clamp(basinMask * edgeCurl * 0.94, 0.0, 0.92);
  return vec2(mistWeight, basinMask);
}

/**
 * Chromatically unified mist dissolve color C_mist:
 * Matches exact local fogged ground-snow color at y = 0 (zero hard base seam!) and blends
 * smoothly up to scattered clearing mist at y >= 0.65m (clamped strictly <= ambient moonlit snow!).
 */
vec3 evalClearingMistTargetColor(
  vec3 worldPos,
  float fogDepth,
  vec3 treePos,
  float twilight,
  vec3 moonSnowTint,
  vec3 fogColor,
  vec3 valleyMistColor,
  float fogDensity,
  float groundFogMatch,
  float warmSpillStrength,
  float treeGroundGlow,
  float treeGroundRadius,
  float treeGroundFalloff,
  vec3 treeGroundColor
) {
  vec3 baseSnowLin = vec3(0.915, 0.905, 0.868);
  vec3 gndSnow = evalNightSnowAndTreeLight(
    baseSnowLin,
    worldPos,
    treePos,
    twilight,
    moonSnowTint,
    fogColor,
    groundFogMatch,
    warmSpillStrength,
    treeGroundGlow,
    treeGroundRadius,
    treeGroundFalloff,
    treeGroundColor
  );
  float bowlF = evalBowlGroundFog(worldPos, fogDepth, fogDensity * 1.02);
  vec3 localGroundCol = mix(gndSnow, fogColor, clamp(bowlF * 0.92, 0.0, 1.0));
  vec3 upperMistCol = mix(fogColor, valleyMistColor, 0.28);
  if (twilight > 0.05) {
    float snowLum = dot(localGroundCol, vec3(0.2126, 0.7152, 0.0722));
    float mistLum = dot(upperMistCol, vec3(0.2126, 0.7152, 0.0722));
    float maxAllowed = mix(max(snowLum, mistLum), snowLum * 0.97, smoothstep(0.20, 0.75, twilight));
    if (mistLum > maxAllowed && mistLum > 0.001) {
      upperMistCol *= (maxAllowed / mistLum);
    }
  }
  return mix(localGroundCol, upperMistCol, smoothstep(0.0, 0.68, max(0.0, worldPos.y)));
}
`;

/**
 * Shared GLSL root-anchored botanical wind displacement used identically by:
 * 1. Wind-eligible foliage meshes (portal arch, canopy boughs, understory shrubs, berry bush)
 * 2. GPU-synchronized 10fps 11-cardinal sprite (evaluated at exact twig perch UV -> 0.000px foot slip!)
 */
const WIND_GLSL_FN = /* glsl */ `
vec2 evalWindDisplacement(
  vec2 uv,
  vec2 windRoot,
  vec2 windAmp,
  float windFreq,
  float windPhase,
  float windPower,
  float windTime,
  float windStrength,
  vec4 windRegionMask
) {
  if (windStrength <= 0.0001) return vec2(0.0);

  float dist = clamp(length(uv - windRoot), 0.0, 1.0);
  float flex = pow(dist, windPower);

  if (windRegionMask.y > windRegionMask.x) {
    float maskU = smoothstep(windRegionMask.x, windRegionMask.x + 0.08, uv.x)
                * (1.0 - smoothstep(windRegionMask.y - 0.10, windRegionMask.y, uv.x));
    float maskV = smoothstep(windRegionMask.z, windRegionMask.z + 0.07, uv.y)
                * (1.0 - smoothstep(windRegionMask.w - 0.07, windRegionMask.w, uv.y));
    flex *= maskU * maskV;
  }

  float wave = sin(windTime * windFreq + windPhase) * 0.76
             + sin(windTime * windFreq * 1.61 + windPhase * 1.85 + 1.05) * 0.24;
  float lift = cos(windTime * windFreq * 0.86 + windPhase + 0.55);

  return vec2(wave * windAmp.x, lift * windAmp.y) * flex * windStrength;
}
`;

/**
 * Shared GLSL Blue-Hour Twilight & Warm Candlelit Tree-Spill grade helper.
 * Cools both foliage pigments AND baked Mist-2 paper interiors smoothly into luminous twilight
 * (ZERO white cutout halos!), while warming the hero spruce & nearby snow toward soft golden-cream.
 */
const TWILIGHT_GRADE_GLSL = /* glsl */ `
vec3 applyTwilightAndSpill(
  vec3 rgb,
  vec3 worldPos,
  vec3 treePos,
  float twilight,
  vec3 moonlightTint,
  float warmSpillStrength,
  float vibrancyBoost
) {
  vec3 outRgb = rgb;
  if (vibrancyBoost > 0.0001) {
    float lum = dot(outRgb, vec3(0.2126, 0.7152, 0.0722));
    outRgb = max(vec3(0.0), mix(vec3(lum), outRgb, 1.0 + vibrancyBoost));
  }
  if (twilight > 0.0001) {
    vec2 dTree = worldPos.xz - treePos.xz;
    float spill = exp(-dot(dTree, dTree) / (4.4 * 4.4)) * warmSpillStrength * twilight;
    vec3 coolGrade = mix(vec3(1.0), moonlightTint, twilight * (1.0 - spill * 0.76));
    vec3 warmGrade = mix(vec3(1.0), vec3(1.09, 1.01, 0.86), spill * 0.56);
    outRgb = outRgb * coolGrade * warmGrade;
  }
  return outRgb;
}
`;

const NEAR_DOF_GLSL = /* glsl */ `
vec4 sampleSpriteWithNearDof(
  sampler2D mapTex,
  vec2 uv,
  float viewDepth,
  float dofStrength,
  float dofEnabled,
  float focalNear,
  float nearBlurMax,
  float maxRadiusPx
) {
  // Always compute screen-space UV Jacobian in uniform control flow for Metal GLSL compliance,
  // and pass explicit (duvDx, duvDy) via textureGrad() inside the loop so 2x2 helper-lane
  // derivatives on triangle edges NEVER spike to the 1x1 coarsest mipmap!
  vec2 duvDx = clamp(dFdx(uv), vec2(-0.025), vec2(0.025));
  vec2 duvDy = clamp(dFdy(uv), vec2(-0.025), vec2(0.025));

  if (dofStrength <= 0.001 || dofEnabled < 0.5 || viewDepth >= focalNear) {
    return textureGrad(mapTex, uv, duvDx, duvDy);
  }

  float normNear = clamp((focalNear - viewDepth) / max(0.25, focalNear - nearBlurMax), 0.0, 1.0);
  float blurT = pow(normNear, 0.78) * dofStrength;
  float radiusPx = blurT * maxRadiusPx;
  if (radiusPx < 0.35) {
    return textureGrad(mapTex, uv, duvDx, duvDy);
  }

  vec4 center = textureGrad(mapTex, uv, duvDx, duvDy);
  float cWeight = 1.10;
  float cRgbW = cWeight * center.a * smoothstep(0.025, 0.14, center.a);
  vec3 rgbSum = center.rgb * cRgbW;
  float rgbWSum = cRgbW;
  float aSum = center.a * cWeight;
  float aWSum = cWeight;

  // Dual-ring circular screen-space bokeh gather (6 inner r=0.48 + 10 outer r=0.94)
  // Clamped component-wise to [-0.015, +0.015] UV to prevent quad-border clipping,
  // with alpha-decontaminated RGB weighting so silhouettes blur halo-free!
  const float PI2 = 6.28318530718;
  for (int i = 0; i < 6; i++) {
    float ang = float(i) * (PI2 / 6.0) + 0.26;
    vec2 dPx = vec2(cos(ang), sin(ang)) * (radiusPx * 0.48);
    vec2 dUv = clamp(duvDx * dPx.x + duvDy * dPx.y, vec2(-0.015), vec2(0.015));
    vec2 sUv = clamp(uv + dUv, vec2(0.002), vec2(0.998));
    vec4 s = textureGrad(mapTex, sUv, duvDx, duvDy);
    float w = 1.0;
    float rw = w * s.a * smoothstep(0.025, 0.14, s.a);
    rgbSum += s.rgb * rw;
    rgbWSum += rw;
    aSum += s.a * w;
    aWSum += w;
  }

  for (int j = 0; j < 10; j++) {
    float ang = float(j) * (PI2 / 10.0) + 0.11;
    vec2 dPx = vec2(cos(ang), sin(ang)) * (radiusPx * 0.94);
    vec2 dUv = clamp(duvDx * dPx.x + duvDy * dPx.y, vec2(-0.015), vec2(0.015));
    vec2 sUv = clamp(uv + dUv, vec2(0.002), vec2(0.998));
    vec4 s = textureGrad(mapTex, sUv, duvDx, duvDy);
    float w = 0.80;
    float rw = w * s.a * smoothstep(0.025, 0.14, s.a);
    rgbSum += s.rgb * rw;
    rgbWSum += rw;
    aSum += s.a * w;
    aWSum += w;
  }

  float outA = aSum / max(aWSum, 1e-4);
  vec3 outRgb = rgbWSum > 1e-4 ? (rgbSum / rgbWSum) : center.rgb;
  return vec4(outRgb, outA);
}
`;

export interface WindWarpParams {
  rootUv: [number, number];
  ampWorld: [number, number];
  freq: number;
  phase: number;
  power?: number;
  regionMask?: [number, number, number, number];
  opacity?: number;
  fogColor?: number;
  fogDensity?: number;
  enableNearFade?: boolean;
  enableDof?: boolean;
  moonlightTint?: number;
}

/**
 * Continuous Solar-Elevation Watercolor Dusk Sky Shader (3 Styles via uSkyMode: 0=procedural, 1=wash, 2=proc-wash):
 *  - ZERO fine/stretched grain in the sky layer! Crisp 1-2px cold-pressed cotton grain is applied uniformly
 *    at the camera level in Pass 2 (`uPaperGrain`) so sky & background conifers sit on the exact same sheet!
 *  - uSkyMode = 1 (wash): smooth large-scale wet-on-wet macro washes from sky-wash-field.png (R + B only, G dropped!).
 *  - uSkyMode = 2 (proc-wash): smooth, organic multi-scale procedural wet-on-wet watercolor cloud veil,
 *    arching Prussian-blue wings, soft blooms & subtle capillary edges (inspired by 773c415e.jpg with ZERO
 *    grid/tile second-order artifacts and ZERO baked stars!).
 *  - uSkyMode = 0 (procedural): pure clean continuous solar-elevation watercolor gradient.
 *  - All 3 styles share the exact same continuous palette, smooth dusk curve, transient Belt of Venus
 *    (strictly 0 for t >= 0.85), whisper-subtle neutral #E5E4DA clearing horizon breath at 100%,
 *    spattered gouache starfield (toggleable via uStarMaskScale for starless skyOnlyTarget capture!),
 *    and coplanar 4-pointed Star of Bethlehem (0.000px parallax drift!).
 */
export function createTwilightSkyMaterial(
  daySkyMap: THREE.Texture,
  washFieldMap: THREE.Texture,
  shared: SharedTwilightUniforms,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: daySkyMap },
      uWashField: { value: washFieldMap },
      uSkyMode: { value: 2.0 }, // 0 = procedural, 1 = wash, 2 = proc-wash (default!)
      uStarMaskScale: { value: 1.0 }, // set 0.0 during skyOnlyTarget pass so stars never bleed through distant trees!
      uTwilight: shared.uTwilight,
      uFogColor: shared.uFogColor,
      uStarTime: shared.uStarTime,
      // Coplanar 4-Pointed Star of Bethlehem rendered in exact same sky UV space as pinprick starfield
      // -> mathematically 0.000px relative drift under mouse parallax & camera movement!
      uBethStarUv: { value: new THREE.Vector2(0.422, 0.454) },
      uBethStarOpacity: { value: 0.0 },
      uBethStarRadiusM: { value: 2.35 },
      uSkySizeM: { value: new THREE.Vector2(196.0, 66.0) },
      uDiegeticMistMix: shared.uDiegeticMistMix,
      uDiegeticSkyMix: shared.uDiegeticSkyMix,
      uDiegeticPortrait: shared.uDiegeticPortrait,
      uCopyQuietNdc: shared.uCopyQuietNdc,
      uCopyQuietStrength: shared.uCopyQuietStrength,
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec4 vClipPos;
      void main() {
        vUv = uv;
        vec4 clipPos = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        vClipPos = clipPos;
        gl_Position = clipPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform sampler2D uWashField;
      uniform float uSkyMode;
      uniform float uStarMaskScale;
      uniform float uTwilight;
      uniform vec3 uFogColor;
      uniform float uStarTime;
      uniform vec2 uBethStarUv;
      uniform float uBethStarOpacity;
      uniform float uBethStarRadiusM;
      uniform vec2 uSkySizeM;
      uniform float uDiegeticMistMix;
      uniform float uDiegeticSkyMix;
      uniform float uDiegeticPortrait;
      uniform vec4 uCopyQuietNdc;
      uniform float uCopyQuietStrength;
      varying vec2 vUv;
      varying vec4 vClipPos;

      float hash21(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * 0.1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }

      vec2 hash22(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.xx + p3.yz) * p3.zy) * 2.0 - 1.0;
      }

      // Smooth Perlin-style gradient noise (ZERO axis-aligned grid blobs or second-order banding!)
      float gradNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
        float a = dot(hash22(i + vec2(0.0, 0.0)), f - vec2(0.0, 0.0));
        float b = dot(hash22(i + vec2(1.0, 0.0)), f - vec2(1.0, 0.0));
        float c = dot(hash22(i + vec2(0.0, 1.0)), f - vec2(0.0, 1.0));
        float d = dot(hash22(i + vec2(1.0, 1.0)), f - vec2(1.0, 1.0));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }

      // Rotated non-repeating multi-octave watercolor cloud wash fBM (smooth macro-to-meso scales only!)
      float washFbm(vec2 p) {
        float v = 0.0;
        float amp = 0.52;
        mat2 rot = mat2(0.766, -0.643, 0.643, 0.766);
        for (int i = 0; i < 4; i++) {
          v += amp * gradNoise(p);
          p = rot * p * 2.07 + vec2(13.7, 7.9);
          amp *= 0.48;
        }
        return v;
      }

      vec3 srgbToLinear(vec3 c) {
        vec3 lo = c / 12.92;
        vec3 hi = pow((c + 0.055) / 1.055, vec3(2.4));
        return mix(lo, hi, step(vec3(0.04045), c));
      }

      float starLayer(vec2 uv, vec2 grid, float thresh, float radius, float t) {
        vec2 g = uv * grid;
        vec2 baseId = floor(g);
        vec2 f = fract(g) - 0.5;
        float total = 0.0;

        // 3x3 neighbor evaluation with early-out (>90% skipped!) so peak-twinkle soft halos
        // decay smoothly to 0 across cell boundaries with ZERO rectangular square clipping!
        for (int oy = -1; oy <= 1; oy++) {
          for (int ox = -1; ox <= 1; ox++) {
            vec2 off = vec2(float(ox), float(oy));
            vec2 id = baseId + off;
            float h = hash21(id);
            if (h < thresh) continue;
            vec2 jitter = vec2(hash21(id + 17.3), hash21(id + 43.1)) - 0.5;
            vec2 d = f - off - jitter * 0.58;
            float r2 = dot(d, d);
            if (r2 > 0.42) continue;

            // Organic atmospheric dual-harmonic twinkle: every star gets its own deterministic
            // phase & slow irregular frequency (~0.62-2.38 rad/s + incommensurate harmonic beat)
            // so the starfield shimmers gently like wet gouache starlight (never synchronized disco!).
            float phase1 = hash21(id + 91.7) * 6.28318;
            float phase2 = hash21(id + 211.3) * 6.28318;
            float speed1 = 0.62 + hash21(id + 13.4) * 1.76;
            float speed2 = speed1 * (1.618 + hash21(id + 57.9) * 0.54);
            float wave = 0.66 * sin(t * speed1 + phase1) + 0.34 * sin(t * speed2 + phase2);

            float amp = smoothstep(thresh, 1.0, h) * 0.85 + 0.15;
            // Bright winter stars breathe across ~0.44x..1.20x with a crisp peak glint & soft gouache halo;
            // faint pinpricks shimmer quietly (~0.60x..1.10x) so the night sky feels gently alive.
            float depth = mix(0.25, 0.38, amp);
            float twinkle = 0.82 + depth * wave;
            float glint = pow(max(0.0, wave), 2.0) * smoothstep(0.46, 0.96, amp);

            float radBreath = radius * (1.0 + 0.16 * wave * amp);
            float core = exp(-r2 / (radBreath * radBreath));
            float haloPulse = smoothstep(0.06, 0.96, wave) * smoothstep(0.40, 0.92, amp);
            float softHalo = exp(-r2 / (radius * radius * 5.8)) * (0.28 * haloPulse + 0.14 * glint);
            float support = 1.0 - smoothstep(0.20, 0.42, r2);
            float val = (core * (twinkle + 0.16 * glint) + softHalo) * amp * support;
            total = min(1.28, total + val);
          }
        }
        return total;
      }

      void main() {
        vec3 daySkyLin = texture2D(uMap, vUv).rgb;

        // Wide frustum-safe wash UV (MirroredRepeatWrapping -> ZERO clamp-streaks on any aspect ratio!)
        // and unclamped zenith elevation e so 390x844 mobile top (vUv.y up to 0.71) stays silky & organic!
        vec2 washUv = vec2((vUv.x - 0.27) / 0.48, (vUv.y - 0.24) / 0.50);
        float e = max(0.0, (vUv.y - 0.260) / 0.335);
        float xClear = (vUv.x - 0.508) / 0.165;

        float t = clamp(uTwilight, 0.0, 1.0);
        // Smoother daylight -> Rose-Gold Dusk -> Blue Hour -> Starlit Night transition curve!
        float t1 = smoothstep(0.00, 0.40, t);
        float t2 = smoothstep(0.36, 0.68, t);
        float t3 = smoothstep(0.66, 1.00, t);

        // Extract macro watercolor cloud wash & soft bloom edge (ZERO stretched micro-grain in sky layer!)
        float macroFlow = 0.0;
        float bloomEdge = 0.0;
        float washActive = step(0.5, uSkyMode);
        float eW = e;

        if (uSkyMode > 0.5 && uSkyMode < 1.5) {
          // Mode 1 (?sky=wash): smooth large-scale wet-on-wet channels ONLY (R macroFlow + B soft bloom; G grain removed!)
          vec3 wf = texture2D(uWashField, washUv).rgb - 0.5;
          macroFlow = wf.r;
          bloomEdge = wf.b * 0.75;
          float warpAmp = mix(0.065, 0.115, t1);
          eW = max(0.0, e + macroFlow * warpAmp + bloomEdge * warpAmp * 0.26);
        } else if (uSkyMode >= 1.5) {
          // Mode 2 (?sky=proc-wash): organic multi-scale procedural wet-on-wet watercolor clouds & arching blue veil
          // Inspired by Background_sky_wash_scene_773c415e.jpg (ZERO grid patterning, ZERO stretched grain, ZERO baked stars!)
          vec2 pBase = vec2(xClear * 0.85, e * 1.35) + vec2(2.3, 1.1);
          vec2 qWarp = vec2(
            washFbm(pBase * 0.82 + vec2(0.0, 0.0)),
            washFbm(pBase * 0.82 + vec2(4.7, -2.3))
          );
          // Broad diagonal sweeping cloud veil + delicate secondary wet bloom curl
          float sweep = washFbm(vec2(pBase.x * 0.92 + pBase.y * 0.32, pBase.y * 1.05 - pBase.x * 0.18) + qWarp * 0.95);
          float softBloom = washFbm(pBase * 2.15 + qWarp * 1.45 + vec2(-3.1, 6.4));
          // Arching Prussian upper-corner veil framing the luminous center horizon dome
          float cornerArch = smoothstep(0.35, 1.95, abs(xClear)) * smoothstep(0.18, 0.88, e) * 0.26;
          macroFlow = clamp(sweep * 0.78 + softBloom * 0.26 + cornerArch, -0.45, 0.45);
          // Gentle capillary backrun edge along cloud wash transitions (smooth, never noisy!)
          float ridgeRaw = abs(sweep - washFbm(vec2(pBase.x * 0.92 + pBase.y * 0.32, pBase.y * 1.05 - pBase.x * 0.18) + qWarp * 0.95 + vec2(0.16, 0.11)));
          bloomEdge = clamp((ridgeRaw - 0.07) * 2.1 + softBloom * 0.25, -0.35, 0.42);
          float warpAmp = mix(0.085, 0.155, t1);
          eW = max(0.0, e + macroFlow * warpAmp + bloomEdge * warpAmp * 0.22);
        }

        // Continuous sRGB watercolor pigments matched directly to 01-dusk, 02-blue-hour & 03-starfield-night:
        //  Zenith: #DCE7EE -> #4F5E84 -> #3E5782 -> #26436C (pure Prussian-indigo, zero purple!)
        vec3 zDay   = vec3(0.863, 0.906, 0.933);
        vec3 zDusk  = vec3(0.310, 0.369, 0.518);
        vec3 zBlue  = vec3(0.243, 0.341, 0.510);
        vec3 zNight = vec3(0.149, 0.263, 0.424);
        vec3 zenithSrgb = mix(mix(mix(zDay, zDusk, t1), zBlue, t2), zNight, t3);

        //  Mid sky: #F1F1EA -> #8E96B3 -> #7E94B5 -> #6885A7 (pure cerulean-slate, ZERO purple at t=1.0!)
        vec3 mDay   = vec3(0.945, 0.945, 0.918);
        vec3 mDusk  = vec3(0.557, 0.588, 0.702);
        vec3 mBlue  = vec3(0.494, 0.580, 0.710);
        vec3 mNight = vec3(0.408, 0.522, 0.655);
        vec3 midSrgb = mix(mix(mix(mDay, mDusk, t1), mBlue, t2), mNight, t3);

        //  Setting solar paper-reserve dome: #F7F3E8 -> #FCE5C2 -> #F4DFC2 -> quiet #E5E4DA pearl-ivory breath
        vec3 hDay   = vec3(0.969, 0.953, 0.910);
        vec3 hDusk  = vec3(0.988, 0.898, 0.761);
        vec3 hBlue  = vec3(0.957, 0.875, 0.761);
        vec3 hNight = vec3(0.898, 0.894, 0.855);
        vec3 horSrgb = mix(mix(mix(hDay, hDusk, t1), hBlue, t2), hNight, t3);

        // Descending atmospheric zenith dome (sinks lower and richer as solar elevation drops)
        float midToZenith = smoothstep(mix(0.46, 0.24, t3), mix(1.06, 0.94, t3), eW);
        vec3 deepZenith = zenithSrgb * mix(vec3(1.0), vec3(0.84, 0.89, 0.96), smoothstep(0.85, 1.38, eW) * t1);
        vec3 skySrgb = mix(midSrgb, deepZenith, midToZenith);

        // Gentle flank atmospheric deepening framing the central clearing gap
        float flankCool = smoothstep(0.65, 2.25, abs(xClear)) * 0.14 * t1;
        skySrgb = mix(skySrgb, zenithSrgb, flankCool);

        // Transient Belt of Venus rose-mauve anti-twilight arch:
        // Strictly 0.000 for t >= 0.85 so 100% Starlit Night stays 100% pure Prussian-cerulean!
        float venusAmp = smoothstep(0.06, 0.36, t) * (1.0 - smoothstep(0.52, 0.85, t));
        if (venusAmp > 0.001) {
          float eVenus = eW - 0.34 + 0.055 * clamp(xClear * xClear, 0.0, 2.2);
          float venusBand = exp(-pow(eVenus / 0.19, 2.0)) * venusAmp * 0.64;
          vec3 venusSrgb = vec3(0.776, 0.627, 0.682);
          skySrgb = mix(skySrgb, venusSrgb, venusBand);
        }

        // Setting radial peach-apricot solar paper-reserve dome nestled behind the clearing gap
        // Retains a whisper-subtle neutral pearl-ivory low horizon breath inside the clearing notch at 100%!
        float solarRadiusY = mix(0.35, 0.23, t3);
        float solarDome = exp(-pow(xClear / 1.12, 2.0)) * exp(-pow(max(0.0, eW - 0.03) / solarRadiusY, 2.0));
        float horizonGlow = exp(-pow(eW / mix(0.36, 0.19, t3), 2.0));
        float solarWeight = clamp(
          horizonGlow * mix(0.66, 0.20, t3) + solarDome * mix(0.78, 0.56, t3),
          0.0,
          1.0
        );
        skySrgb = mix(skySrgb, horSrgb, solarWeight);

        // Paper-relative Beer-Lambert / Kubelka-Munk macro watercolor glaze (wash & proc-wash modes):
        // Smooth macro pigment pooling + subtle soft wet-bloom edges ONLY (ZERO oversized grain blobs!).
        if (washActive > 0.5) {
          vec3 paperSrgb = vec3(0.969, 0.953, 0.910); // #F7F3E8
          vec3 tRel = clamp(skySrgb / paperSrgb, vec3(0.04), vec3(1.0));
          float pigMask = smoothstep(0.03, 0.36, eW) * mix(0.40, 1.0, t1);
          float concGain = uSkyMode >= 1.5 ? 0.56 : 0.46;
          float pigmentConc = clamp(
            1.0 + (macroFlow * concGain + bloomEdge * 0.16) * pigMask,
            0.62,
            1.46
          );
          vec3 glazedSrgb = paperSrgb * pow(tRel, vec3(pigmentConc));
          // Subtle wet-edge capillary tide darkening along macro cloud bloom transitions
          float backrun = max(0.0, bloomEdge) * pigMask * (uSkyMode >= 1.5 ? 0.085 : 0.065);
          glazedSrgb *= (1.0 - backrun);
          skySrgb = glazedSrgb;
        }

        vec3 skyLin = srgbToLinear(clamp(skySrgb, 0.0, 1.0));
        // Smooth velvety blend from crisp daylight sky-wash-day.png at t=0 into continuous dusk progression
        vec3 rgb = mix(daySkyLin, skyLin, smoothstep(0.0, 0.20, t));

        // Lock lowest horizon edge gently to uFogColor (preserving central valley pearl-ivory clearing breath!)
        float valleyBreathKeep = 1.0 - solarDome * 0.42;
        float horizonFogLock = (1.0 - smoothstep(0.0, 0.075, e)) * valleyBreathKeep;
        rgb = mix(rgb, uFogColor, horizonFogLock * 0.62);

        // Diegetic C6 D1 (Six Seeds Silver-Hour / Luminous Winter-Dawn Watercolor Clearing):
        // Replaces any artificial white spotlight or flat mobile band with ONE cohesive, organic
        // winter-dawn sky wash (#EEF3F4 -> #DCE7EE -> #B8CBE0) with warm #F4EBD9 treeline horizon glow
        // and a gentle broad cool twilight wash (#7E9BB9 -> #9EB7D0) deepening naturally over the upper-right crown!
        float d1StarFade = 0.0;
        if (uDiegeticMistMix > 0.001) {
          float rightSweep = smoothstep(0.35, 0.65, vUv.x + macroFlow * 0.065) * (1.0 - uDiegeticPortrait);
          float dawnElev = smoothstep(0.06, 0.92, eW);
          // Warm watercolor horizon paper reserve (#F4EBD9) melting smoothly into luminous winter mist (#EEF3F4 / #DCE7EE)
          vec3 d1HorSrgb = vec3(0.957, 0.922, 0.851);
          vec3 d1LeftMid = vec3(0.933, 0.953, 0.957);  // #EEF3F4 luminous winter-dawn mist
          vec3 d1LeftZen = vec3(0.847, 0.894, 0.929);  // #D8E4ED soft silver-blue top (zero dark clash!)
          vec3 d1RightMid = vec3(0.722, 0.796, 0.878); // #B8CBE0 soft misty periwinkle-silver
          vec3 d1RightZen = vec3(0.494, 0.608, 0.725); // #7E9BB9 serene cool twilight crown behind tree & Star
          vec3 d1Mid = mix(d1LeftMid, d1RightMid, rightSweep);
          vec3 d1Zen = mix(d1LeftZen, d1RightZen, rightSweep);
          // Mobile portrait: natural vertical silver-dawn sky gradient all the way to zenith (ZERO upside-down header bar!)
          vec3 d1MobMid = vec3(0.914, 0.941, 0.953);   // #E9F0F3
          vec3 d1MobZen = vec3(0.835, 0.886, 0.925);   // #D5E2EC
          vec3 d1UseMid = mix(d1Mid, d1MobMid, uDiegeticPortrait);
          vec3 d1UseZen = mix(d1Zen, d1MobZen, uDiegeticPortrait);
          vec3 d1SkySrgb = mix(d1UseMid, d1UseZen, dawnElev);
          // Organic wet-on-wet watercolor horizon warmth hugging the treeline
          float d1WarmHor = exp(-pow(eW / 0.34, 2.0)) * (0.58 + 0.16 * (1.0 - rightSweep));
          d1SkySrgb = mix(d1SkySrgb, d1HorSrgb, clamp(d1WarmHor, 0.0, 0.72));
          // Subtle wet-on-wet cloud pigment drift across the silver-hour sky
          d1SkySrgb *= (1.0 - macroFlow * 0.045 * dawnElev);
          rgb = mix(rgb, srgbToLinear(clamp(d1SkySrgb, 0.0, 1.0)), uDiegeticMistMix);
          // Faint dawn stars only whisper in the upper-right cool crown; fade cleanly across pale silver mist!
          d1StarFade = uDiegeticMistMix * (1.0 - rightSweep * dawnElev * 0.32);
        }

        // Diegetic C6 D2/D3 (Low Horizon / High Starlit Sky): deepen left twilight sky smoothly into
        // serene Prussian-indigo night sky with wide wet-on-wet feather so ivory & gold typography read natively!
        float d2StarCalm = 0.0;
        if (uDiegeticSkyMix > 0.001) {
          float d2Desk = 1.0 - smoothstep(0.445, 0.560, vUv.x + macroFlow * 0.028);
          float d2Mob = smoothstep(0.445, 0.585, vUv.y + macroFlow * 0.024);
          float d2Mask = mix(d2Desk, d2Mob, uDiegeticPortrait) * uDiegeticSkyMix * smoothstep(0.35, 0.90, t);
          vec3 d2SkySrgb = mix(vec3(0.145, 0.245, 0.402), vec3(0.095, 0.180, 0.324), smoothstep(0.12, 0.72, eW));
          float d2Blend = d2Mask * smoothstep(-0.02, 0.34, eW + macroFlow * 0.08) * 0.84;
          rgb = mix(rgb, srgbToLinear(d2SkySrgb), clamp(d2Blend, 0.0, 0.86));
          d2StarCalm = d2Mask * 0.42;
        }

        // Feathered screen-space quiet mask over D2 & mobile C6c white sky copy (fragment-divided NDC -> zero warp!)
        float quietStarMask = 0.0;
        if (uCopyQuietStrength > 0.001) {
          vec2 fragNdc = vClipPos.xy / max(0.0001, vClipPos.w);
          float qx = smoothstep(uCopyQuietNdc.x - 0.10, uCopyQuietNdc.x + 0.03, fragNdc.x)
                   * (1.0 - smoothstep(uCopyQuietNdc.z - 0.03, uCopyQuietNdc.z + 0.10, fragNdc.x));
          float qy = smoothstep(uCopyQuietNdc.y - 0.14, uCopyQuietNdc.y + 0.04, fragNdc.y)
                   * (1.0 - smoothstep(uCopyQuietNdc.w - 0.04, uCopyQuietNdc.w + 0.14, fragNdc.y));
          quietStarMask = qx * qy * uCopyQuietStrength * 0.94;
        }

        // Delicate spattered gouache starfield emerging cleanly across unclamped upper elevation e (t >= 0.50)
        // Masked to 0 during skyOnlyTarget pass so distant bg-mist trees never leak stars!
        float starMask = smoothstep(0.22, 0.68, e) * smoothstep(0.50, 0.94, t) * uStarMaskScale * (1.0 - d1StarFade) * (1.0 - max(d2StarCalm, quietStarMask));
        if (starMask > 0.001) {
          float s1 = starLayer(vUv, vec2(96.0, 34.0), 0.905, 0.068, uStarTime);
          float s2 = starLayer(vUv + vec2(0.37, 0.19), vec2(158.0, 56.0), 0.918, 0.056, uStarTime * 0.82);
          float s3 = starLayer(vUv + vec2(0.71, 0.53), vec2(228.0, 82.0), 0.932, 0.048, uStarTime * 0.64);
          float stars = clamp(s1 * 1.05 + s2 * 0.72 + s3 * 0.45, 0.0, 1.0) * starMask;
          vec3 starCol = vec3(0.995, 0.988, 0.955);
          rgb = mix(rgb, starCol, stars * 0.94);
        }

        // Subtle, poetic 4-pointed Star of Bethlehem baked into the EXACT SAME sky UV plane as the starfield
        // -> ZERO relative drift under mouse parallax or camera travel!
        if (uBethStarOpacity > 0.002) {
          vec2 dMeters = (vUv - uBethStarUv) * uSkySizeM;
          vec2 p = vec2(dMeters.x / uBethStarRadiusM, dMeters.y / (uBethStarRadiusM * 1.18));
          float r = length(p);
          if (r < 1.0) {
            // Slow restrained ~5.8s atmospheric breath (~10-13% ray length & core shimmer, strictly coplanar!)
            float slowWave = 0.72 * sin(uStarTime * 1.08) + 0.28 * sin(uStarTime * 1.73 + 1.15);
            float coreBreath = 1.0 + 0.11 * slowWave;
            float rayScale = 1.0 + 0.12 * slowWave;
            vec2 pRay = p / rayScale;
            float core = exp(-r * r * (240.0 / (1.0 + 0.16 * slowWave)));
            float yStretch = pRay.y < 0.0 ? 2.75 : 3.20;
            float vRay = exp(-abs(pRay.x) * 56.0) * exp(-abs(pRay.y) * yStretch) * (1.0 - smoothstep(0.04, 0.96, abs(pRay.y)));
            float hRay = exp(-abs(pRay.y) * 58.0) * exp(-abs(pRay.x) * 4.10) * (1.0 - smoothstep(0.04, 0.86, abs(pRay.x)));
            vec2 dDiag = vec2(pRay.x + pRay.y, pRay.x - pRay.y) * 0.7071;
            float diag = (exp(-abs(dDiag.x) * 60.0) + exp(-abs(dDiag.y) * 60.0)) * exp(-length(pRay) * 8.2) * 0.30;
            float halo = (exp(-r * r * 16.0) * 0.36 + exp(-r * r * 5.2) * 0.14) * (1.0 + 0.13 * slowWave);

            float rays = clamp((vRay + hRay) * 0.85 + diag, 0.0, 1.0);
            float intensity = clamp(core * 1.15 + rays * 0.88 + halo, 0.0, 1.0) * coreBreath;
            float starAlpha = clamp(intensity * uBethStarOpacity, 0.0, 0.96);
            vec3 starColor = mix(vec3(0.796, 0.855, 0.941), vec3(0.965, 0.941, 0.863), clamp(rays * 1.2 + core * 0.6, 0.0, 1.0));
            starColor = mix(starColor, vec3(1.0, 0.992, 0.961), clamp(core * 1.2, 0.0, 1.0));
            rgb = mix(rgb, starColor, starAlpha);
          }
        }

        gl_FragColor = vec4(rgb, 1.0);
        #include <colorspace_fragment>
      }
    `,
    depthTest: false,
    depthWrite: false,
    fog: false,
  });
}

/**
 * Twilight-Aware Watercolor Snow Ground Plane Shader:
 *  - Grades snowfield toward luminous moonlit snow (#C8D6E6) in Blue-Hour twilight (keeping crimson cardinal crisp!)
 *  - Casts a warm radial candlelit pool (#FFF1D0) on the snow collar beneath the hero Christmas tree!
 */
export function createTwilightGroundMaterial(
  groundMap: THREE.Texture,
  shared: SharedTwilightUniforms,
  fogDensity: number,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: groundMap },
      uTwilight: shared.uTwilight,
      uFogColor: shared.uFogColor,
      uFogDensity: { value: fogDensity },
      uTreePos: shared.uTreePos,
      uWarmSpillStrength: shared.uWarmSpillStrength,
      uMoonSnowTint: shared.uMoonSnowTint,
      uClearingFogMode: shared.uClearingFogMode,
      uValleyMistColor: shared.uValleyMistColor,
      uGroundFogMatch: shared.uGroundFogMatch,
      uTreeGroundGlow: shared.uTreeGroundGlow,
      uTreeGroundRadius: shared.uTreeGroundRadius,
      uTreeGroundFalloff: shared.uTreeGroundFalloff,
      uTreeGroundColor: shared.uTreeGroundColor,
      uDiegeticMistMix: shared.uDiegeticMistMix,
      uDiegeticSkyMix: shared.uDiegeticSkyMix,
      uDiegeticPortrait: shared.uDiegeticPortrait,
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying float vFogDepth;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        vec4 mvPosition = viewMatrix * worldPos;
        vFogDepth = -mvPosition.z;
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform float uTwilight;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform vec3 uTreePos;
      uniform float uWarmSpillStrength;
      uniform vec3 uMoonSnowTint;
      uniform float uClearingFogMode;
      uniform vec3 uValleyMistColor;
      uniform float uGroundFogMatch;
      uniform float uTreeGroundGlow;
      uniform float uTreeGroundRadius;
      uniform float uTreeGroundFalloff;
      uniform vec3 uTreeGroundColor;
      uniform float uDiegeticMistMix;
      uniform float uDiegeticSkyMix;
      uniform float uDiegeticPortrait;
      varying vec2 vUv;
      varying float vFogDepth;
      varying vec3 vWorldPos;

      ${CLEARING_FOG_GLSL}

      void main() {
        vec3 rgb = texture2D(uMap, vUv).rgb;

        // In bowl / valley modes, softly lift & neutralize snow-ground.png's baked 1D -24m
        // horizon darkening so no flat baked horizontal seam fights the 2D bowl or 3D valley mist!
        if (uClearingFogMode > 0.5) {
          float bakedHorizon = 1.0 - smoothstep(-40.0, -22.5, vWorldPos.z);
          float driftVar = (cfFbm2(vWorldPos.xz * 0.14 + vec2(3.1, 6.7)) - 0.5) * 0.08;
          vec3 freshSnowLin = vec3(0.935, 0.922, 0.878) * (1.0 + driftVar);
          rgb = mix(rgb, max(rgb, freshSnowLin), bakedHorizon * 0.78);
        }

        rgb = evalNightSnowAndTreeLight(
          rgb,
          vWorldPos,
          uTreePos,
          uTwilight,
          uMoonSnowTint,
          uFogColor,
          uGroundFogMatch,
          uWarmSpillStrength,
          uTreeGroundGlow,
          uTreeGroundRadius,
          uTreeGroundFalloff,
          uTreeGroundColor
        );

        if (uClearingFogMode < 0.5) {
          float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
          rgb = mix(rgb, uFogColor, clamp(fogFactor, 0.0, 1.0));
        } else if (uClearingFogMode < 1.5) {
          float bowlFog = evalBowlGroundFog(vWorldPos, vFogDepth, uFogDensity);
          vec3 bowlMistCol = mix(uFogColor, uValleyMistColor, 0.42 + 0.25 * uTwilight);
          rgb = mix(rgb, bowlMistCol, bowlFog);
        } else if (uClearingFogMode < 2.5) {
          float baseFog = (1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth)) * 0.48;
          float vMist = evalValleyMist(vWorldPos, vFogDepth, uTreePos);
          rgb = mix(rgb, uFogColor, clamp(baseFog, 0.0, 1.0));
          rgb = mix(rgb, uValleyMistColor, vMist);
        } else {
          // particles (Mist Puffs): smooth organic amphitheater ground dissolve directly into active uFogColor
          // so zero baked horizontal line sits under the overlapping watercolor mist-cloud puffs!
          float puffGroundFog = evalBowlGroundFog(vWorldPos, vFogDepth, uFogDensity * 1.04);
          rgb = mix(rgb, uFogColor, clamp(puffGroundFog * 0.92, 0.0, 1.0));
        }

        // Diegetic C6 D1 (Silver-Hour Watercolor Clearing): unify the clearing snow smoothly into luminous
        // winter-dawn snow (#ECF1F4) so zero diagonal seam divides left vs right while the tree light pool glows softly!
        if (uDiegeticMistMix > 0.001) {
          float d1LeftWeight = mix(0.68, 0.92, 1.0 - smoothstep(-3.0, 2.2, vWorldPos.x));
          float d1GroundW = mix(d1LeftWeight, 0.78, uDiegeticPortrait) * uDiegeticMistMix;
          vec3 d1PaperSnowLin = vec3(0.842, 0.868, 0.890);
          rgb = mix(rgb, max(rgb, d1PaperSnowLin), clamp(d1GroundW, 0.0, 0.92));
        }

        gl_FragColor = vec4(rgb, 1.0);
        #include <colorspace_fragment>
      }
    `,
    depthTest: false,
    depthWrite: false,
  });
}

/**
 * Twilight-Aware Continuous Watercolor Snow-Trail Ribbon Shader (vertexColors + FogExp2 + Moonlight + Warm Spill).
 */
export function createTwilightTrailMaterial(
  trailMap: THREE.Texture,
  shared: SharedTwilightUniforms,
  fogDensity: number,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: trailMap },
      uOpacity: { value: 0.96 },
      uTwilight: shared.uTwilight,
      uFogColor: shared.uFogColor,
      uFogDensity: { value: fogDensity },
      uTreePos: shared.uTreePos,
      uWarmSpillStrength: shared.uWarmSpillStrength,
      uMoonSnowTint: shared.uMoonSnowTint,
      uGroundFogMatch: shared.uGroundFogMatch,
      uTreeGroundGlow: shared.uTreeGroundGlow,
      uTreeGroundRadius: shared.uTreeGroundRadius,
      uTreeGroundFalloff: shared.uTreeGroundFalloff,
      uTreeGroundColor: shared.uTreeGroundColor,
    },
    vertexShader: /* glsl */ `
      attribute vec3 color;
      varying vec2 vUv;
      varying vec3 vColor;
      varying float vFogDepth;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vColor = color;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        vec4 mvPosition = viewMatrix * worldPos;
        vFogDepth = -mvPosition.z;
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform float uOpacity;
      uniform float uTwilight;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform vec3 uTreePos;
      uniform float uWarmSpillStrength;
      uniform vec3 uMoonSnowTint;
      uniform float uGroundFogMatch;
      uniform float uTreeGroundGlow;
      uniform float uTreeGroundRadius;
      uniform float uTreeGroundFalloff;
      uniform vec3 uTreeGroundColor;
      varying vec2 vUv;
      varying vec3 vColor;
      varying float vFogDepth;
      varying vec3 vWorldPos;

      ${CLEARING_FOG_GLSL}

      void main() {
        vec4 tex = texture2D(uMap, vUv);
        float a = tex.a * uOpacity;
        if (a < 0.004) discard;
        vec3 rgb = tex.rgb * vColor;
        vec3 trailTint = uMoonSnowTint * vec3(0.89, 0.92, 0.95);
        rgb = evalNightSnowAndTreeLight(
          rgb,
          vWorldPos,
          uTreePos,
          uTwilight,
          trailTint,
          uFogColor,
          uGroundFogMatch,
          uWarmSpillStrength,
          uTreeGroundGlow,
          uTreeGroundRadius,
          uTreeGroundFalloff,
          uTreeGroundColor
        );
        float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
        rgb = mix(rgb, uFogColor, clamp(fogFactor, 0.0, 1.0));
        gl_FragColor = vec4(rgb, a);
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

/**
 * Unified Optical-Multiply Watercolor Footstep InstancedMesh Shader
 * Unifying Mode 1 (`Soft Puddles`) and Mode 5 (`Crisp Splash`) via 5 orthogonal uniforms:
 *  - uFsCurve   (0..1): Soft Puddle boosted/clamped glaze <-> Crisp Splash Beer-Lambert exp(-sigma)
 *  - uFsRim     (0..1): Uniform 360deg soft rim <-> noise-gated one-sided directional capillary pool
 *  - uFsTint    (0..1): Muted grey-slate <-> luminous periwinkle-slate (B - R ≈ +12..+18)
 *  - uFsCadence (0..1): grazing Z-stretch 1.85x <-> 1.65x (paired with instance dual-track variance)
 *  - uFsFade    (0..1): Deep clearing dissolve (-26.0..-20.8m) <-> earlier airy dissolve (-22.2..-17.5m)
 * Pure Painter's Order (depthTest: false, depthWrite: false, renderOrder = 3.65).
 */
export function createFootstepMaterial(
  atlasTex: THREE.Texture,
  shared: SharedTwilightUniforms,
  fogDensity: number,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.ZeroFactor,
    blendDst: THREE.SrcColorFactor,
    uniforms: {
      uMap: { value: atlasTex },
      uCamPos: { value: new THREE.Vector3() },
      uViewportAspect: { value: 1.6 },
      uGlobalOpacity: { value: 1.0 },
      uFsCurve: { value: 0.0 },
      uFsRim: { value: 0.15 },
      uFsTint: { value: 0.0 },
      uFsCadence: { value: 0.0 },
      uFsFade: { value: 0.0 },
      uTwilight: shared.uTwilight,
      uTreePos: shared.uTreePos,
      uWarmSpillStrength: shared.uWarmSpillStrength,
      uTreeGroundGlow: shared.uTreeGroundGlow,
      uTreeGroundRadius: shared.uTreeGroundRadius,
      uTreeGroundFalloff: shared.uTreeGroundFalloff,
      uFogColor: shared.uFogColor,
      uFogDensity: { value: fogDensity },
      uC6MobileFootstepFade: shared.uC6MobileFootstepFade,
    },
    vertexShader: /* glsl */ `
      attribute vec4 aTileRect;      // u0, v0, du (negative for mirrorX), dv
      attribute vec4 aInstanceMeta;  // baseOpacity, yawRad, worldZ, isSatellite

      varying vec2 vAtlasUv;
      varying float vAlpha;
      varying float vFogDepth;
      varying vec3 vWorldPos;

      uniform vec3 uCamPos;
      uniform float uViewportAspect;
      uniform float uFsCadence;
      uniform float uFsFade;
      uniform float uC6MobileFootstepFade;

      void main() {
        vec3 centerWorld = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        float dist = length(centerWorld.xz - uCamPos.xz);

        // Restrain close foreground splash scale on narrow portrait mobile (< 0.85 aspect)
        float mobileFactor = mix(0.62, 1.0, smoothstep(0.45, 1.15, uViewportAspect));
        float nearMobileScale = mix(mobileFactor, 1.0, smoothstep(2.4, 6.8, dist));

        // Distance-adaptive Z-elongation: 1.85x far at cadence=0 -> 1.65x far at cadence=1
        // Satellite droplets stay compact & rounded (less directional stretch)
        float stretchGain = mix(0.85, 0.65, uFsCadence) * mix(1.0, 0.35, aInstanceMeta.w);
        float zStretch = (1.0 + stretchGain * smoothstep(4.5, 15.5, dist)) * nearMobileScale;
        float xStretch = (1.0 + 0.14 * smoothstep(5.5, 15.5, dist)) * nearMobileScale;

        vec3 localPos = position;
        localPos.x *= xStretch;
        localPos.z *= zStretch;

        vec4 wp = modelMatrix * instanceMatrix * vec4(localPos, 1.0);
        vWorldPos = wp.xyz;
        vec4 mvPosition = viewMatrix * wp;
        vFogDepth = -mvPosition.z;
        vAtlasUv = aTileRect.xy + uv * aTileRect.zw;

        // Parametric clearing dissolve: Deep (-26.0..-20.8m) at uFsFade=0 -> Earlier airy (-23.4..-18.6m) at uFsFade=1
        float farEndZ   = mix(-26.0, -23.4, uFsFade);
        float farStartZ = mix(-20.8, -18.6, uFsFade);
        float farFade   = smoothstep(farEndZ, farStartZ, centerWorld.z);

        float nearStart = mix(-0.35, -0.85, uFsFade);
        float nearEnd   = mix(0.75, 0.35, uFsFade);
        float nearFade  = 1.0 - smoothstep(nearStart, nearEnd, centerWorld.z - uCamPos.z);

        vAlpha = aInstanceMeta.x * farFade * nearFade;
        vec4 clipPos = projectionMatrix * mvPosition;
        // On portrait mobile C6* spreads, fade footprints gently before they enter the bottom Six Seeds note zone!
        if (uC6MobileFootstepFade > 0.001) {
          float ndcY = clipPos.y / max(0.0001, clipPos.w);
          float mobileNoteClear = smoothstep(-0.62, -0.44, ndcY);
          vAlpha *= mix(1.0, mobileNoteClear, uC6MobileFootstepFade);
        }
        gl_Position = clipPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform float uGlobalOpacity;
      uniform float uFsCurve;
      uniform float uFsRim;
      uniform float uFsTint;
      uniform float uTwilight;
      uniform vec3 uTreePos;
      uniform float uWarmSpillStrength;
      uniform float uTreeGroundGlow;
      uniform float uTreeGroundRadius;
      uniform float uTreeGroundFalloff;
      uniform float uFogDensity;

      varying vec2 vAtlasUv;
      varying float vAlpha;
      varying float vFogDepth;
      varying vec3 vWorldPos;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float valueNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }

      float fbm4(vec2 p) {
        float v = 0.0;
        float amp = 0.52;
        mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
        for (int i = 0; i < 4; i++) {
          v += amp * valueNoise(p);
          p = rot * p * 2.04 + vec2(13.7, 7.3);
          amp *= 0.48;
        }
        return v;
      }

      vec3 srgbToLinear(vec3 c) {
        vec3 lo = c / 12.92;
        vec3 hi = pow((c + 0.055) / 1.055, vec3(2.4));
        return mix(lo, hi, step(vec3(0.04045), c));
      }

      void main() {
        vec4 tex = texture2D(uMap, vAtlasUv);
        if (tex.a < 0.005 || vAlpha < 0.004) discard;

        // Capillary rim pooling: blends from uniform 360deg Mode 1 rim -> noise-gated 1-sided Mode 5 pool!
        float rawRim = clamp((0.81 - tex.r) / 0.24, 0.0, 1.0);
        float dirPoolMask = smoothstep(0.36, 0.74, fbm4(vWorldPos.xz * 4.4 + vec2(3.7, -2.1)));
        float dirMix = smoothstep(0.15, 0.85, uFsRim);
        float rimMask = mix(1.0, dirPoolMask, dirMix);
        float rimWeight = clamp(rawRim * rimMask * mix(0.75, 1.25, uFsRim), 0.0, 1.35);

        float t = clamp(uTwilight, 0.0, 1.0);
        float tDusk = smoothstep(0.0, 0.40, t);
        float tNight = smoothstep(0.40, 1.0, t);

        // Mode 1 muted grey-slate pigments (sRGB reflectance + Beer-Lambert equivalent sigma)
        vec3 m1DayInt   = vec3(0.710, 0.762, 0.798);
        vec3 m1DayRim   = vec3(0.485, 0.565, 0.625);
        vec3 m1DuskInt  = vec3(0.615, 0.658, 0.758);
        vec3 m1DuskRim  = vec3(0.425, 0.482, 0.612);
        vec3 m1NightInt = vec3(0.515, 0.605, 0.745);
        vec3 m1NightRim = vec3(0.355, 0.455, 0.618);
        vec3 m1IntCol = mix(mix(m1DayInt, m1DuskInt, tDusk), m1NightInt, tNight);
        vec3 m1RimCol = mix(mix(m1DayRim, m1DuskRim, tDusk), m1NightRim, tNight);

        // Mode 5 cleaner luminous periwinkle-slate Beer-Lambert optical density (B - R ≈ +12..+18)
        vec3 m5SigmaStep = mix(
          mix(vec3(0.260, 0.190, 0.095), vec3(0.320, 0.235, 0.122), tDusk),
          vec3(0.380, 0.280, 0.150),
          tNight
        );
        vec3 m5SigmaCrease = mix(
          mix(vec3(0.640, 0.510, 0.360), vec3(0.640, 0.495, 0.320), tDusk),
          vec3(0.640, 0.480, 0.280),
          tNight
        );

        vec3 m1SigmaStep = mix(
          mix(vec3(0.310, 0.245, 0.195), vec3(0.390, 0.315, 0.220), tDusk),
          vec3(0.470, 0.360, 0.235),
          tNight
        );
        vec3 m1SigmaCrease = mix(
          mix(vec3(0.660, 0.540, 0.440), vec3(0.680, 0.545, 0.400), tDusk),
          vec3(0.710, 0.560, 0.395),
          tNight
        );

        // Blend pigment palette orthogonally via uFsTint (0=Muted Slate <-> 1=Periwinkle-Slate)
        vec3 m5IntCol = exp(-m5SigmaStep * 1.18);
        vec3 m5RimCol = exp(-m5SigmaCrease * 1.12);
        vec3 interiorCol = mix(m1IntCol, m5IntCol, uFsTint);
        vec3 rimCol      = mix(m1RimCol, m5RimCol, uFsTint);
        vec3 sigmaStep   = mix(m1SigmaStep, m5SigmaStep, uFsTint);
        vec3 sigmaCrease = mix(m1SigmaCrease, m5SigmaCrease, uFsTint);

        // Subtle warm honey-gold clearing spill beside the glowing hero spruce in twilight
        // Strictly scales optical absorption BEFORE exp(-absorb) so faded far footsteps stay
        // mathematically vec3(1.0) multiply identity -> ZERO stray yellow quad hotspots on snow!
        float spill = 0.0;
        if (t > 0.001 && uTreeGroundGlow > 0.001) {
          vec2 dTree = vWorldPos.xz - uTreePos.xz;
          float rxFs = 3.35 * max(0.25, uTreeGroundRadius);
          float rzFs = 2.75 * max(0.25, uTreeGroundRadius);
          float normR2 = (dTree.x * dTree.x) / (rxFs * rxFs) + (dTree.y * dTree.y) / (rzFs * rzFs);
          spill = clamp(exp(-pow(max(normR2, 1e-6), max(0.50, uTreeGroundFalloff))) * uWarmSpillStrength * t * uTreeGroundGlow, 0.0, 1.2);
        }

        float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
        float fogAtten = 1.0 - fogFactor * 0.68;

        // Model 1 (uFsCurve = 0): boosted + clamped glaze -> uniform soft watercolor puddles
        vec3 pigmentTintM1 = mix(interiorCol, rimCol, clamp(rimWeight, 0.0, 1.0));
        if (spill > 0.001) {
          pigmentTintM1 = mix(pigmentTintM1, clamp(pigmentTintM1 * vec3(1.08, 1.02, 0.90), 0.0, 1.0), spill * 0.45);
        }
        float glazeM1 = clamp(tex.a * 1.76 * vAlpha * uGlobalOpacity * fogAtten, 0.0, 0.70);
        vec3 stainM1 = mix(vec3(1.0), pigmentTintM1, glazeM1);

        // Model 5 (uFsCurve = 1): unclamped Beer-Lambert exp(-sigma) -> luminous white-paper centers + crisp 1-sided capillary rim!
        if (spill > 0.001) {
          vec3 warmSigma = mix(vec3(1.0), vec3(0.84, 0.94, 1.12), clamp(spill * 0.45, 0.0, 0.55));
          sigmaStep *= warmSigma;
          sigmaCrease *= warmSigma;
        }
        float fillVal = pow(tex.a, 1.15) * 1.48 * vAlpha * uGlobalOpacity * fogAtten;
        float rimVal  = tex.a * rawRim * rimMask * mix(0.95, 2.85, uFsRim) * vAlpha * uGlobalOpacity * fogAtten;
        vec3 absorb = fillVal * 1.18 * sigmaStep + rimVal * 1.05 * sigmaCrease;
        vec3 stainM5 = exp(-absorb);

        vec3 stainSrgb = mix(stainM1, stainM5, uFsCurve);

        // Convert optical stain to linear RGB so Dst_lin * stainLin matches sRGB optical Multiply!
        gl_FragColor = vec4(srgbToLinear(stainSrgb), 1.0);
      }
    `,
  });
}

/**
 * Superset Static Sprite ShaderMaterial:
 *  - ZERO near-camera ghost fade for opaque corridor conifers (`enableNearFade = false`;
 *    emergency lens-clip dissolve strictly behind near-clip exit [0.20..0.45m]!)
 *  - RGB-only aerial mist lift toward shared twilight-aware uAerialMistColor (keeps alpha 100% solid!)
 *  - Shared Blue-Hour moonlight grading + warm candlelit tree spill + optional hero vibrancy lift
 */
export function createStaticSpriteMaterial(
  map: THREE.Texture,
  shared: SharedTwilightUniforms,
  opts: {
    opacity?: number;
    fogDensity?: number;
    enableNearFade?: boolean;
    enableDof?: boolean;
    isBgMist?: boolean;
    hullMap?: THREE.Texture | null;
    isConifer?: boolean;
    aerialMist?: number;
    moonlightTint?: number;
    vibrancyBoost?: number;
    isHeroTree?: boolean;
    heroTwilightScale?: number;
    isSnowdrift?: boolean;
  } = {},
): THREE.ShaderMaterial {
  const hasHull = Boolean(opts.hullMap);
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: map },
      uHullMap: { value: opts.hullMap ?? map },
      uHasHull: { value: hasHull ? 1.0 : 0.0 },
      uIsConifer: { value: (opts.isConifer ?? true) ? 1.0 : 0.0 },
      uTreeLodEnabled: shared.uTreeLodEnabled,
      uLodNear: shared.uLodNear,
      uLodFar: shared.uLodFar,
      uLodRim: shared.uLodRim,
      uLodMottle: shared.uLodMottle,
      uLodStain: shared.uLodStain,
      uLodKnockout: shared.uLodKnockout,
      uClearingFogMode: shared.uClearingFogMode,
      uValleyMistColor: shared.uValleyMistColor,
      uMistTime: shared.uMistTime,
      uMistDissolveH: shared.uMistDissolveH,
      uMistDissolveAmt: shared.uMistDissolveAmt,
      uMoonSnowTint: shared.uMoonSnowTint,
      uGroundFogMatch: shared.uGroundFogMatch,
      uTreeGroundGlow: shared.uTreeGroundGlow,
      uTreeGroundRadius: shared.uTreeGroundRadius,
      uTreeGroundFalloff: shared.uTreeGroundFalloff,
      uTreeGroundColor: shared.uTreeGroundColor,
      uOpacity: { value: opts.opacity ?? 1.0 },
      uFogColor: shared.uFogColor,
      uFogDensity: { value: opts.fogDensity ?? 0.0110 },
      uNearFadeEnabled: { value: (opts.enableNearFade ?? false) ? 1.0 : 0.0 },
      uDofEnabled: { value: (opts.enableDof ?? true) ? 1.0 : 0.0 },
      uTreeDofStrength: shared.uTreeDofStrength,
      uDofFocalNear: shared.uDofFocalNear,
      uDofNearBlurMax: shared.uDofNearBlurMax,
      uDofMaxRadiusPx: shared.uDofMaxRadiusPx,
      uIsBgMist: { value: opts.isBgMist ? 1.0 : 0.0 },
      uSkyTex: shared.uSkyTex,
      uViewportPx: shared.uViewportPx,
      uBgStain: shared.uBgStain,
      uAerialMist: { value: opts.aerialMist ?? 0.0 },
      uAerialMistColor: shared.uAerialMistColor,
      uTwilight: shared.uTwilight,
      uTreePos: shared.uTreePos,
      uWarmSpillStrength: shared.uWarmSpillStrength,
      uMoonlightTint: { value: new THREE.Color(opts.moonlightTint ?? 0x8ea7c4) },
      uVibrancyBoost: { value: opts.vibrancyBoost ?? 0.0 },
      uIsHeroTree: { value: opts.isHeroTree ? 1.0 : 0.0 },
      uHeroTwilightScale: { value: opts.heroTwilightScale ?? 0.45 },
      uIsSnowdrift: { value: opts.isSnowdrift ? 1.0 : 0.0 },
      uDiegeticMistMix: shared.uDiegeticMistMix,
      uDiegeticSkyMix: shared.uDiegeticSkyMix,
      uDiegeticPortrait: shared.uDiegeticPortrait,
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying float vFogDepth;
      varying vec3 vWorldPos;
      varying vec2 vOriginXZ;
      void main() {
        vUv = uv;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        vOriginXZ = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xz;
        vec4 mvPosition = viewMatrix * worldPos;
        vFogDepth = -mvPosition.z;
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform sampler2D uHullMap;
      uniform float uHasHull;
      uniform float uIsConifer;
      uniform float uTreeLodEnabled;
      uniform float uLodNear;
      uniform float uLodFar;
      uniform float uLodRim;
      uniform float uLodMottle;
      uniform float uLodStain;
      uniform float uLodKnockout;
      uniform float uClearingFogMode;
      uniform vec3 uValleyMistColor;
      uniform float uMistTime;
      uniform float uMistDissolveH;
      uniform float uMistDissolveAmt;
      uniform vec3 uMoonSnowTint;
      uniform float uGroundFogMatch;
      uniform float uTreeGroundGlow;
      uniform float uTreeGroundRadius;
      uniform float uTreeGroundFalloff;
      uniform vec3 uTreeGroundColor;
      uniform float uOpacity;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform float uNearFadeEnabled;
      uniform float uDofEnabled;
      uniform float uTreeDofStrength;
      uniform float uDofFocalNear;
      uniform float uDofNearBlurMax;
      uniform float uDofMaxRadiusPx;
      uniform float uIsBgMist;
      uniform sampler2D uSkyTex;
      uniform vec2 uViewportPx;
      uniform float uBgStain;
      uniform float uAerialMist;
      uniform vec3 uAerialMistColor;
      uniform float uTwilight;
      uniform vec3 uTreePos;
      uniform float uWarmSpillStrength;
      uniform vec3 uMoonlightTint;
      uniform float uVibrancyBoost;
      uniform float uIsHeroTree;
      uniform float uHeroTwilightScale;
      uniform float uIsSnowdrift;
      uniform float uDiegeticMistMix;
      uniform float uDiegeticSkyMix;
      uniform float uDiegeticPortrait;
      varying vec2 vUv;
      varying float vFogDepth;
      varying vec3 vWorldPos;
      varying vec2 vOriginXZ;

      ${TWILIGHT_GRADE_GLSL}
      ${NEAR_DOF_GLSL}
      ${CLEARING_FOG_GLSL}

      float lodHash21(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * 0.1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }

      float lodValueNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
        float a = lodHash21(i);
        float b = lodHash21(i + vec2(1.0, 0.0));
        float c = lodHash21(i + vec2(0.0, 1.0));
        float d = lodHash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }

      float lodFbm3(vec2 p) {
        float v = 0.0;
        float amp = 0.54;
        mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
        for (int i = 0; i < 3; i++) {
          v += amp * lodValueNoise(p);
          p = rot * p * 2.07 + vec2(13.1, 7.7);
          amp *= 0.48;
        }
        return v;
      }

      vec3 lodLinearToSrgb(vec3 c) {
        vec3 cl = max(c, vec3(0.0));
        vec3 lo = cl * 12.92;
        vec3 hi = 1.055 * pow(cl, vec3(1.0 / 2.4)) - 0.055;
        return mix(lo, hi, step(vec3(0.0031308), cl));
      }

      vec3 lodSrgbToLinear(vec3 c) {
        vec3 cl = clamp(c, 0.0, 1.0);
        vec3 lo = cl / 12.92;
        vec3 hi = pow((cl + 0.055) / 1.055, vec3(2.4));
        return mix(lo, hi, step(vec3(0.04045), cl));
      }

      vec4 sampleLodDetailSoftened(sampler2D mapTex, vec2 uv, vec2 duvDx, vec2 duvDy, float softenAmt) {
        vec4 c = textureGrad(mapTex, uv, duvDx, duvDy);
        if (softenAmt <= 0.02) return c;
        float radiusPx = softenAmt * 3.8;
        float cw = smoothstep(0.02, 0.14, c.a);
        vec3 rgbSum = c.rgb * cw;
        float wSum = cw;
        float aSum = c.a;
        const float PI2 = 6.28318530718;
        for (int i = 0; i < 6; i++) {
          float ang = float(i) * (PI2 / 6.0) + 0.35;
          vec2 dPx = vec2(cos(ang), sin(ang)) * radiusPx;
          vec2 dUv = clamp(duvDx * dPx.x + duvDy * dPx.y, vec2(-0.018), vec2(0.018));
          vec2 sUv = clamp(uv + dUv, vec2(0.001), vec2(0.999));
          vec4 s = textureGrad(mapTex, sUv, duvDx, duvDy);
          float rw = smoothstep(0.02, 0.14, s.a);
          rgbSum += s.rgb * rw;
          wSum += rw;
          aSum += s.a;
        }
        return vec4(wSum > 1e-4 ? (rgbSum / wSum) : c.rgb, aSum / 7.0);
      }

      void main() {
        // Uniform-flow derivatives shared safely by DoF gather, Tree-LOD hull SDF & bg-mist rim!
        vec2 duvDxBase = clamp(dFdx(vUv), vec2(-0.025), vec2(0.025));
        vec2 duvDyBase = clamp(dFdy(vUv), vec2(-0.025), vec2(0.025));

        vec4 tex = sampleSpriteWithNearDof(
          uMap,
          vUv,
          vFogDepth,
          uTreeDofStrength,
          uDofEnabled,
          uDofFocalNear,
          uDofNearBlurMax,
          uDofMaxRadiusPx
        );
        // Emergency lens clip strictly < 0.45m (ZERO visible in-frustum conifer ghost fading!)
        float nearFade = mix(1.0, smoothstep(0.20, 0.45, vFogDepth), uNearFadeEnabled);

        // Opt-In Tree Distance-LOD Hull Wash (?treeLod=on ONLY; strictly skipped when uTreeLodEnabled = 0 or Hero Tree!)
        // Must run before detail-only alpha discard so morphological hull closes inter-bough gaps cleanly!
        if (uTreeLodEnabled > 0.5 && uHasHull > 0.5 && uIsHeroTree < 0.5) {
          float lod = smoothstep(uLodNear, max(uLodNear + 0.5, uLodFar), vFogDepth);
          if (lod > 0.002) {
            vec3 hull = textureGrad(uHullMap, vUv, duvDxBase, duvDyBase).rgb;
            float hullAlpha = hull.r;
            float inwardDist = hull.g;
            float depthPool = hull.b;

            float softenAmt = smoothstep(0.05, 0.72, lod) * (1.0 - smoothstep(0.88, 1.0, lod));
            vec4 detailTex = softenAmt > 0.02
              ? sampleLodDetailSoftened(uMap, vUv, duvDxBase, duvDyBase, softenAmt)
              : tex;
            float detailAlpha = detailTex.a;
            if (max(detailAlpha, hullAlpha) < 0.006) discard;

            float t = clamp(uTwilight, 0.0, 1.0);
            float t1 = smoothstep(0.00, 0.36, t);
            float t2 = smoothstep(0.36, 0.68, t);
            float t3 = smoothstep(0.68, 1.00, t);

            // 1. Midground/clearing cutout graded identically to non-LOD path (including bg-mist sky stain!)
            //    so crossing lod = 0 -> lod > 0 is 100% C0-continuous with zero brightness pop.
            vec3 detailLin = applyTwilightAndSpill(
              detailTex.rgb,
              vWorldPos,
              uTreePos,
              uTwilight,
              uMoonlightTint,
              uWarmSpillStrength,
              uVibrancyBoost
            );
            detailLin = mix(detailLin, uAerialMistColor, clamp(uAerialMist, 0.0, 0.85));
            vec2 screenUv = clamp(gl_FragCoord.xy / max(uViewportPx, vec2(1.0)), vec2(0.001), vec2(0.999));
            vec3 skyTexLin = texture2D(uSkyTex, screenUv).rgb;
            if (uIsBgMist > 0.5 && uBgStain > 0.001) {
              vec3 paperLinD = vec3(0.93, 0.915, 0.855);
              vec3 rawTransD = clamp(detailTex.rgb / paperLinD, vec3(0.16), vec3(1.0));
              vec3 richTransD = pow(rawTransD, vec3(1.32));
              float stainStrD = mix(1.00, 0.68, clamp(uAerialMist * 1.45, 0.0, 1.0));
              vec3 stainPigD = mix(vec3(1.0), richTransD, stainStrD);
              vec3 coolPigD = mix(vec3(1.0), vec3(0.84, 0.90, 1.03), uTwilight * 0.42);
              detailLin = mix(detailLin, skyTexLin * stainPigD * coolPigD, uBgStain);
            }
            vec3 detailMoodSrgb = lodLinearToSrgb(detailLin);
            float midContrastSoften = smoothstep(0.04, 0.62, lod);
            vec3 softSnowWash = mix(
              mix(mix(vec3(0.66, 0.73, 0.81), vec3(0.58, 0.55, 0.72), t1), vec3(0.42, 0.53, 0.70), t2),
              vec3(0.32, 0.44, 0.62),
              t3
            );
            detailMoodSrgb = mix(detailMoodSrgb, mix(detailMoodSrgb, softSnowWash, 0.58), midContrastSoften);

            // 2. Procedural Watercolor Hull Wash + Capillary Wet-Edge Rim + Live Starless Sky-Stain Knock-Out
            vec3 backdropSrgb = lodLinearToSrgb(skyTexLin);

            float instSeed = lodHash21(floor(vOriginXZ * 10.0) * 0.1 + vec2(3.7, 9.1)) * 17.0 + 1.0;
            vec2 nUv = vUv * vec2(6.5, 12.5) + vec2(instSeed * 3.1, instSeed * 7.4);
            float mMacro = lodFbm3(nUv);
            float mFine = lodFbm3(vUv * vec2(22.0, 42.0) + vec2(instSeed * 5.7));
            float mEdgeBreak = lodFbm3(vUv * vec2(18.0, 32.0) + vec2(instSeed * 11.3));
            float mottleVal = (mMacro - 0.5) * 0.48 + (mFine - 0.5) * 0.24;
            float effDepth = clamp(depthPool + mottleVal * uLodMottle, 0.03, 1.0);

            float fwG = max(fwidth(inwardDist), 0.0022);
            float rimWidth = clamp(fwG * 2.20, 0.025, 0.130);
            float crispRim = exp(-pow(max(0.0, inwardDist - 0.010) / rimWidth, 2.0));
            float softPoolBand = exp(-pow(max(0.0, inwardDist - 0.025) / (rimWidth * 2.8), 2.0)) * 0.30;
            float rimBreak = clamp(0.62 + 0.56 * (mEdgeBreak - 0.5), 0.26, 1.15);
            float groundTaper = smoothstep(0.015, 0.145, vUv.y);
            float rimAmt = clamp((crispRim * 0.86 + softPoolBand) * rimBreak * groundTaper * uLodRim, 0.0, 1.35);

            // Rank 1 & Rank 2 In-Shader Bottom-Up Wet-on-Wet Dissolution:
            // Dissolves Tree-LOD capillary rim cleanly inside clearing mist so zero cardboard rim slices across snow!
            vec2 dissolveLod = uClearingFogMode >= 3.5
              ? evalClearingMistDissolve(vWorldPos, vFogDepth, uTreePos, uMistTime, uMistDissolveH, uMistDissolveAmt)
              : vec2(0.0);
            if (dissolveLod.x > 0.001) {
              rimAmt *= (1.0 - dissolveLod.x * 0.88);
            }

            vec3 pigLight = mix(
              mix(mix(vec3(0.755, 0.805, 0.875), vec3(0.640, 0.585, 0.795), t1), vec3(0.515, 0.615, 0.785), t2),
              vec3(0.465, 0.585, 0.775),
              t3
            );
            vec3 pigDeep = mix(
              mix(mix(vec3(0.505, 0.585, 0.720), vec3(0.430, 0.405, 0.635), t1), vec3(0.325, 0.438, 0.635), t2),
              vec3(0.285, 0.405, 0.605),
              t3
            );
            vec3 pigRim = mix(
              mix(mix(vec3(0.335, 0.422, 0.580), vec3(0.285, 0.275, 0.485), t1), vec3(0.195, 0.298, 0.485), t2),
              vec3(0.175, 0.282, 0.472),
              t3
            );

            float kindScale = mix(0.88, 1.0, uIsConifer);
            vec3 bodyPigment = mix(pigLight, pigDeep, smoothstep(0.12, 0.92, effDepth));
            float distLighten = smoothstep(18.0, 96.0, vFogDepth) * 0.42;
            bodyPigment = mix(bodyPigment, vec3(0.86, 0.89, 0.94), distLighten * 0.56);

            vec3 stainPigment = mix(bodyPigment, pigRim, clamp(rimAmt * 0.54, 0.0, 0.88));
            float stainBoost = max(0.0, uLodStain - 1.0) * 0.48;
            float stainDensity = clamp(
              (0.66 + 0.26 * effDepth + rimAmt * 0.22 - distLighten * 0.40 + stainBoost) * kindScale,
              0.26,
              1.0
            );
            vec3 skyStained = backdropSrgb * mix(vec3(1.0), stainPigment, stainDensity);

            vec3 flatRefSky = mix(
              mix(mix(vec3(0.78, 0.83, 0.89), vec3(0.62, 0.61, 0.74), t1), vec3(0.42, 0.52, 0.68), t2),
              vec3(0.32, 0.44, 0.62),
              t3
            );
            vec3 opaqueFlat = flatRefSky * mix(vec3(1.0), stainPigment, stainDensity * 0.72);
            vec3 washSrgb = mix(opaqueFlat, skyStained, clamp(uLodStain, 0.0, 1.0));
            if (uIsBgMist > 0.5 && uAerialMist > 0.001) {
              washSrgb = mix(washSrgb, lodLinearToSrgb(uAerialMistColor), clamp(uAerialMist, 0.0, 0.85) * 0.45);
            }

            // 3. Organic Distance-LOD Morph (detail -> hull-wash)
            float morphBias = (depthPool - 0.5) * 0.22 + (mMacro - 0.5) * 0.14 * uLodMottle;
            float morphWindow = smoothstep(0.05, 0.30, lod) * (1.0 - smoothstep(0.72, 0.98, lod));
            float morphT = smoothstep(0.02, 0.98, clamp(pow(lod, 1.05) + morphBias * morphWindow, 0.0, 1.0));
            float gapFill = smoothstep(0.08, 0.90, lod);

            vec3 detailInHull = mix(
              detailMoodSrgb,
              mix(washSrgb, detailMoodSrgb, smoothstep(0.06, 0.58, detailAlpha)),
              smoothstep(0.02, 0.20, lod)
            );
            vec3 finalSrgb = mix(detailInHull, washSrgb, morphT);
            float featherSpan = mix(0.042, 0.095, uIsBgMist);
            float snowSeatFeather = mix(1.0, smoothstep(0.0, featherSpan, vUv.y), smoothstep(0.45, 1.0, lod));
            float targetWashAlpha = mix(hullAlpha * 0.52, hullAlpha, uLodKnockout) * snowSeatFeather;
            float outAlpha = mix(detailAlpha, targetWashAlpha, gapFill) * uOpacity * nearFade;
            if (outAlpha < 0.008) discard;

            vec3 lodRgbLin = lodSrgbToLinear(finalSrgb);
            float detailFogScale = (uIsBgMist > 0.5 && uBgStain > 0.001) ? mix(1.0, 0.34, uBgStain) : 1.0;
            float lodFogFactor = (1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth)) * mix(detailFogScale, 0.38, morphT);
            lodRgbLin = mix(lodRgbLin, uFogColor, clamp(lodFogFactor, 0.0, 1.0));
            if (uClearingFogMode >= 1.5 && uClearingFogMode < 2.5) {
              float vMistLod = evalValleyMist(vWorldPos, vFogDepth, uTreePos);
              lodRgbLin = mix(lodRgbLin, uValleyMistColor, vMistLod);
            } else if (uClearingFogMode >= 3.5 && dissolveLod.x > 0.001) {
              vec3 dMistCol = evalClearingMistTargetColor(
                vWorldPos,
                vFogDepth,
                uTreePos,
                uTwilight,
                uMoonSnowTint,
                uFogColor,
                uValleyMistColor,
                uFogDensity,
                uGroundFogMatch,
                uWarmSpillStrength,
                uTreeGroundGlow,
                uTreeGroundRadius,
                uTreeGroundFalloff,
                uTreeGroundColor
              );
              lodRgbLin = mix(lodRgbLin, dMistCol, dissolveLod.x);
              float rootMeltLod = mix(1.0, smoothstep(-0.04, 0.42, vWorldPos.y), clamp(dissolveLod.y * 0.82, 0.0, 0.85));
              outAlpha *= rootMeltLod;
            }
            gl_FragColor = vec4(lodRgbLin, clamp(outAlpha, 0.0, 1.0));
            #include <colorspace_fragment>
            return;
          }
        }

        float a = tex.a * uOpacity * nearFade;
        if (a < 0.006) discard;

        vec3 graded = tex.rgb;
        if (uIsHeroTree > 0.5) {
          // Hero Christmas tree + ornaments + topper receive the EXACT same ambient forest twilight tint,
          // scaled by uHeroTwilightScale (?heroTwilight=0..1) with subtle radial internal light-glow warmth
          // (outer snow-dusted tips kiss cool moonlight while light-wrapped interior stays softly warmer!).
          if (uVibrancyBoost > 0.0001) {
            float lum = dot(graded, vec3(0.2126, 0.7152, 0.0722));
            graded = max(vec3(0.0), mix(vec3(lum), graded, 1.0 + uVibrancyBoost));
          }
          if (uTwilight > 0.0001) {
            // World-space radial distance from the lit core of the spruce (works seamlessly across tree, ornaments & topper!)
            vec2 relCore = vec2(vWorldPos.x - uTreePos.x, (vWorldPos.y - 2.15) * 0.78);
            float coreGlow = exp(-dot(relCore, relCore) / (1.85 * 1.85));
            // Outer tips get full scaled twilight; lit interior softens cool tint gently when uHeroTwilightScale < 1
            float rimMod = mix(0.84, 1.12, 1.0 - coreGlow);
            float effTw = clamp(uTwilight * uHeroTwilightScale * mix(rimMod, 1.0, smoothstep(0.85, 1.0, uHeroTwilightScale)), 0.0, 1.0);
            vec3 coolGrade = mix(vec3(1.0), uMoonlightTint, effTw);
            // Gentle internal warm candlelit glow fading smoothly to 0 as heroTwilight -> 1.0
            float internalWarm = coreGlow * uTwilight * (1.0 - uHeroTwilightScale) * uHeroTwilightScale * 0.65;
            vec3 warmGrade = mix(vec3(1.0), vec3(1.07, 1.01, 0.89), internalWarm);
            graded = graded * coolGrade * warmGrade;
          }
        } else if (uIsSnowdrift > 0.5) {
          // Neutralize excess cool cyan-blue tint on snow pixels & match base white to
          // snow-ground.png's warm paper albedo (0.935, 0.922, 0.878) BEFORE evalNightSnowAndTreeLight,
          // preventing cool-cyan double-tinting at dusk/night while preserving warm botanicals & bark!
          vec3 driftBase = tex.rgb;
          float pxLum = dot(driftBase, vec3(0.2126, 0.7152, 0.0722));
          float warmChroma = max(driftBase.r - driftBase.b, 0.0);
          float snowMask = (1.0 - smoothstep(0.015, 0.08, warmChroma)) * smoothstep(0.28, 0.62, pxLum);
          float rgAvg = 0.5 * (driftBase.r + driftBase.g);
          float coolExcess = max(0.0, driftBase.b - rgAvg);
          float coolDamp = mix(0.55, 0.78, clamp(uTwilight, 0.0, 1.0));
          vec3 deCyan = vec3(
            driftBase.r + coolExcess * 0.24 * coolDamp,
            driftBase.g + coolExcess * 0.14 * coolDamp,
            driftBase.b - coolExcess * coolDamp
          );
          vec3 warmPaperScale = vec3(0.935, 0.922, 0.878);
          vec3 paperMatched = deCyan * mix(vec3(1.0), warmPaperScale, smoothstep(0.52, 0.90, pxLum));
          driftBase = mix(driftBase, paperMatched, snowMask);
          graded = evalNightSnowAndTreeLight(
            driftBase,
            vWorldPos,
            uTreePos,
            uTwilight,
            uMoonSnowTint,
            uFogColor,
            uGroundFogMatch,
            uWarmSpillStrength,
            uTreeGroundGlow,
            uTreeGroundRadius,
            uTreeGroundFalloff,
            uTreeGroundColor
          );
        } else {
          // Grade surrounding woodland sprites into Blue-Hour moonlight + warm candlelit spill
          graded = applyTwilightAndSpill(
            tex.rgb,
            vWorldPos,
            uTreePos,
            uTwilight,
            uMoonlightTint,
            uWarmSpillStrength,
            uVibrancyBoost
          );
        }
        // Permanently locked Mist-2 RGB-only aerial perspective lift (alpha stays 100% solid!)
        vec3 baseRgb = mix(graded, uAerialMistColor, clamp(uAerialMist, 0.0, 0.85));
        float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);

        // Translucent Sky-Stain Knock-Out for distant bg-mist wash trees (15.07.29.png):
        // Optical Multiply stain directly over the starless live skyOnlyTarget + delicate capillary
        // wet-edge rim along outer silhouette, outputting SOLID alpha so rear trees are 100% knocked out!
        if (uIsBgMist > 0.5 && uBgStain > 0.001) {
          vec2 screenUv = clamp(gl_FragCoord.xy / max(uViewportPx, vec2(1.0)), vec2(0.0), vec2(1.0));
          vec3 skyCol = texture2D(uSkyTex, screenUv).rgb;

          // Optical pigment transmittance relative to cold-pressed paper (linear space)
          vec3 paperLin = vec3(0.93, 0.915, 0.855);
          vec3 rawTrans = clamp(tex.rgb / paperLin, vec3(0.16), vec3(1.0));
          // Optical stain richness matching 15.07.29.png: distant pines read as distinct translucent
          // watercolor wash silhouettes glowing with live sky color behind them (while solid alpha knocks out rear trees!)
          vec3 richTrans = pow(rawTrans, vec3(1.32));
          float stainStrength = mix(1.00, 0.68, clamp(uAerialMist * 1.45, 0.0, 1.0));
          vec3 stainPigment = mix(vec3(1.0), richTrans, stainStrength);

          // Delicate ~1.8px watercolor capillary wet-edge rim hugging the outer silhouette (15.07.29.png!)
          float aN = textureGrad(uMap, clamp(vUv + duvDyBase * 1.85, vec2(0.002), vec2(0.998)), duvDxBase, duvDyBase).a;
          float aS = textureGrad(uMap, clamp(vUv - duvDyBase * 1.85, vec2(0.002), vec2(0.998)), duvDxBase, duvDyBase).a;
          float aE = textureGrad(uMap, clamp(vUv + duvDxBase * 1.85, vec2(0.002), vec2(0.998)), duvDxBase, duvDyBase).a;
          float aW = textureGrad(uMap, clamp(vUv - duvDxBase * 1.85, vec2(0.002), vec2(0.998)), duvDxBase, duvDyBase).a;
          float minNeighA = min(min(aN, aS), min(aE, aW));
          float wetEdge = clamp((tex.a - minNeighA) * smoothstep(0.16, 0.62, tex.a), 0.0, 1.0);
          stainPigment = pow(stainPigment, vec3(1.0 + wetEdge * 0.72));

          // Keep dusk peach-apricot glowing warmly through the pine silhouette; cool gently into Prussian night!
          vec3 coolPigment = mix(vec3(1.0), vec3(0.84, 0.90, 1.03), uTwilight * 0.42);
          vec3 stainedRgb = skyCol * stainPigment * coolPigment;
          baseRgb = mix(baseRgb, stainedRgb, uBgStain);
          fogFactor *= mix(1.0, 0.34, uBgStain);
        }

        vec3 rgb = mix(baseRgb, uFogColor, clamp(fogFactor, 0.0, 1.0));
        // Analytic 3D valley mist OR Rank 1/2 bottom-up wet-on-wet clearing mist dissolution (hard-bypassed on Hero Tree!)
        if (uIsHeroTree < 0.5) {
          if (uClearingFogMode >= 1.5 && uClearingFogMode < 2.5) {
            float vMist = evalValleyMist(vWorldPos, vFogDepth, uTreePos);
            rgb = mix(rgb, uValleyMistColor, vMist);
          } else if (uClearingFogMode >= 3.5) {
            vec2 dStd = evalClearingMistDissolve(vWorldPos, vFogDepth, uTreePos, uMistTime, uMistDissolveH, uMistDissolveAmt);
            if (dStd.x > 0.001) {
              vec3 dCol = evalClearingMistTargetColor(
                vWorldPos,
                vFogDepth,
                uTreePos,
                uTwilight,
                uMoonSnowTint,
                uFogColor,
                uValleyMistColor,
                uFogDensity,
                uGroundFogMatch,
                uWarmSpillStrength,
                uTreeGroundGlow,
                uTreeGroundRadius,
                uTreeGroundFalloff,
                uTreeGroundColor
              );
              rgb = mix(rgb, dCol, dStd.x);
              float rootMelt = mix(1.0, smoothstep(-0.04, 0.42, vWorldPos.y), clamp(dStd.y * 0.82, 0.0, 0.85));
              a *= rootMelt;
            }
          }
        }
        if (uIsSnowdrift > 0.5) {
          // Confine alpha feathering strictly to outer lateral & bottom contact perimeter
          // so upper snow domes & root/rock cores stay 100% opaque (zero X-ray trunk bleed!)
          // while outer snow skirts dissolve seamlessly into snow-ground.png!
          float latMelt = smoothstep(0.0, 0.14, vUv.x) * (1.0 - smoothstep(0.86, 1.0, vUv.x));
          float botMelt = smoothstep(0.0, 0.24, vUv.y);
          a *= latMelt * botMelt;
        }
        if (uIsHeroTree < 0.5 && uIsSnowdrift < 0.5 && (uDiegeticMistMix > 0.001 || uDiegeticSkyMix > 0.001)) {
          float deskOnly = 1.0 - uDiegeticPortrait;
          float nearLeftClear = (1.0 - smoothstep(-2.6, -0.6, vWorldPos.x))
            * smoothstep(-21.5, -18.5, vWorldPos.z)
            * (1.0 - smoothstep(-11.5, -9.0, vWorldPos.z))
            * deskOnly;
          if (uDiegeticMistMix > 0.001) {
            // D1 Silver-Hour Mist: clear peeking foreground corridor foliage while keeping distant left pine spires
            // subtly readable as soft wet-on-wet sage-blue winter watercolor washes (#A8BBC8, ~28-34% atmospheric stain)!
            a *= (1.0 - nearLeftClear * uDiegeticMistMix);
            float farLeftMist = (1.0 - smoothstep(-3.2, 0.4, vWorldPos.x)) * (1.0 - smoothstep(-22.5, -19.5, vWorldPos.z)) * deskOnly * uDiegeticMistMix;
            float farAllMist = (1.0 - smoothstep(-22.5, -19.5, vWorldPos.z)) * uDiegeticMistMix;
            vec3 sageSpireLin = vec3(0.415, 0.515, 0.595); // #A8BBC8 washed-out sage-blue watercolor stain
            rgb = mix(rgb, sageSpireLin, max(farLeftMist * 0.72, farAllMist * 0.28));
            a *= (1.0 - farLeftMist * 0.68);
          }
          if (uDiegeticSkyMix > 0.001) {
            // D2/D3 Sky: clear peeking near-left foliage & softly melt left-rim silhouettes into twilight horizon mist!
            a *= (1.0 - nearLeftClear * uDiegeticSkyMix);
            float farLeftSky = (1.0 - smoothstep(-3.4, 0.2, vWorldPos.x)) * (1.0 - smoothstep(-22.5, -19.5, vWorldPos.z)) * deskOnly * uDiegeticSkyMix;
            float ridgeCeil = 2.05 + cfFbm2(vWorldPos.xz * 0.18 + vec2(1.7, -2.3)) * 1.15;
            float highTrim = smoothstep(0.65, ridgeCeil, vWorldPos.y) * farLeftSky;
            a *= (1.0 - highTrim * 0.92);
            // Gently cool remaining low left horizon ridge into twilight Prussian dusk so it sits softly beneath text
            rgb = mix(rgb, vec3(0.135, 0.210, 0.335), farLeftSky * 0.42);
          }
          if (a < 0.006) discard;
        }
        gl_FragColor = vec4(rgb, a);
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

export function createWindSpriteMaterial(
  map: THREE.Texture,
  shared: SharedTwilightUniforms,
  params: WindWarpParams,
): THREE.ShaderMaterial {
  const region = params.regionMask ?? [0, 0, 0, 0];
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: map },
      uOpacity: { value: params.opacity ?? 1.0 },
      uWindRoot: { value: new THREE.Vector2(params.rootUv[0], params.rootUv[1]) },
      uWindAmp: { value: new THREE.Vector2(params.ampWorld[0], params.ampWorld[1]) },
      uWindFreq: { value: params.freq },
      uWindPhase: { value: params.phase },
      uWindPower: { value: params.power ?? 1.6 },
      uWindTime: { value: 0 },
      uWindStrength: { value: 1.0 },
      uWindRegionMask: { value: new THREE.Vector4(region[0], region[1], region[2], region[3]) },
      uFogColor: shared.uFogColor,
      uFogDensity: { value: params.fogDensity ?? 0.0110 },
      uNearFadeEnabled: { value: (params.enableNearFade ?? false) ? 1.0 : 0.0 },
      uDofEnabled: { value: (params.enableDof ?? true) ? 1.0 : 0.0 },
      uTreeDofStrength: shared.uTreeDofStrength,
      uDofFocalNear: shared.uDofFocalNear,
      uDofNearBlurMax: shared.uDofNearBlurMax,
      uDofMaxRadiusPx: shared.uDofMaxRadiusPx,
      uTwilight: shared.uTwilight,
      uTreePos: shared.uTreePos,
      uWarmSpillStrength: shared.uWarmSpillStrength,
      uMoonlightTint: { value: new THREE.Color(params.moonlightTint ?? 0x94acc8) },
      uClearingFogMode: shared.uClearingFogMode,
      uValleyMistColor: shared.uValleyMistColor,
      uMistTime: shared.uMistTime,
      uMistDissolveH: shared.uMistDissolveH,
      uMistDissolveAmt: shared.uMistDissolveAmt,
      uMoonSnowTint: shared.uMoonSnowTint,
      uGroundFogMatch: shared.uGroundFogMatch,
      uTreeGroundGlow: shared.uTreeGroundGlow,
      uTreeGroundRadius: shared.uTreeGroundRadius,
      uTreeGroundFalloff: shared.uTreeGroundFalloff,
      uTreeGroundColor: shared.uTreeGroundColor,
      uDiegeticMistMix: shared.uDiegeticMistMix,
      uDiegeticSkyMix: shared.uDiegeticSkyMix,
      uDiegeticPortrait: shared.uDiegeticPortrait,
    },
    vertexShader: /* glsl */ `
      uniform vec2 uWindRoot;
      uniform vec2 uWindAmp;
      uniform float uWindFreq;
      uniform float uWindPhase;
      uniform float uWindPower;
      uniform float uWindTime;
      uniform float uWindStrength;
      uniform vec4 uWindRegionMask;

      varying vec2 vUv;
      varying float vFogDepth;
      varying vec3 vWorldPos;

      ${WIND_GLSL_FN}

      void main() {
        vUv = uv;
        vec3 pos = position;
        vec2 disp = evalWindDisplacement(
          uv,
          uWindRoot,
          uWindAmp,
          uWindFreq,
          uWindPhase,
          uWindPower,
          uWindTime,
          uWindStrength,
          uWindRegionMask
        );
        pos.x += disp.x;
        pos.y += disp.y;

        vec4 worldPos = modelMatrix * vec4(pos, 1.0);
        vWorldPos = worldPos.xyz;
        vec4 mvPosition = viewMatrix * worldPos;
        vFogDepth = -mvPosition.z;
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform float uOpacity;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform float uNearFadeEnabled;
      uniform float uDofEnabled;
      uniform float uTreeDofStrength;
      uniform float uDofFocalNear;
      uniform float uDofNearBlurMax;
      uniform float uDofMaxRadiusPx;
      uniform float uTwilight;
      uniform vec3 uTreePos;
      uniform float uWarmSpillStrength;
      uniform vec3 uMoonlightTint;
      uniform float uClearingFogMode;
      uniform vec3 uValleyMistColor;
      uniform float uMistTime;
      uniform float uMistDissolveH;
      uniform float uMistDissolveAmt;
      uniform vec3 uMoonSnowTint;
      uniform float uGroundFogMatch;
      uniform float uTreeGroundGlow;
      uniform float uTreeGroundRadius;
      uniform float uTreeGroundFalloff;
      uniform vec3 uTreeGroundColor;
      uniform float uDiegeticMistMix;
      uniform float uDiegeticSkyMix;
      uniform float uDiegeticPortrait;

      varying vec2 vUv;
      varying float vFogDepth;
      varying vec3 vWorldPos;

      ${TWILIGHT_GRADE_GLSL}
      ${NEAR_DOF_GLSL}
      ${CLEARING_FOG_GLSL}

      void main() {
        vec4 tex = sampleSpriteWithNearDof(
          uMap,
          vUv,
          vFogDepth,
          uTreeDofStrength,
          uDofEnabled,
          uDofFocalNear,
          uDofNearBlurMax,
          uDofMaxRadiusPx
        );
        float nearFade = mix(1.0, smoothstep(0.20, 0.45, vFogDepth), uNearFadeEnabled);
        float a = tex.a * uOpacity * nearFade;
        if (a < 0.006) discard;

        vec3 graded = applyTwilightAndSpill(
          tex.rgb,
          vWorldPos,
          uTreePos,
          uTwilight,
          uMoonlightTint,
          uWarmSpillStrength,
          0.0
        );
        float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
        vec3 rgb = mix(graded, uFogColor, clamp(fogFactor, 0.0, 1.0));
        if (uClearingFogMode >= 1.5 && uClearingFogMode < 2.5) {
          float vMist = evalValleyMist(vWorldPos, vFogDepth, uTreePos) * 0.72;
          rgb = mix(rgb, uValleyMistColor, vMist);
        } else if (uClearingFogMode >= 3.5) {
          vec2 dWind = evalClearingMistDissolve(vWorldPos, vFogDepth, uTreePos, uMistTime, uMistDissolveH, uMistDissolveAmt);
          if (dWind.x > 0.001) {
            vec3 dColW = evalClearingMistTargetColor(
              vWorldPos,
              vFogDepth,
              uTreePos,
              uTwilight,
              uMoonSnowTint,
              uFogColor,
              uValleyMistColor,
              uFogDensity,
              uGroundFogMatch,
              uWarmSpillStrength,
              uTreeGroundGlow,
              uTreeGroundRadius,
              uTreeGroundFalloff,
              uTreeGroundColor
            );
            rgb = mix(rgb, dColW, dWind.x * 0.78);
            float rootMeltW = mix(1.0, smoothstep(-0.04, 0.36, vWorldPos.y), clamp(dWind.y * 0.65, 0.0, 0.75));
            a *= rootMeltW;
          }
        }
        if (uDiegeticMistMix > 0.001 || uDiegeticSkyMix > 0.001) {
          float deskOnlyW = 1.0 - uDiegeticPortrait;
          float nearLeftW = (1.0 - smoothstep(-2.6, -0.6, vWorldPos.x))
            * smoothstep(-21.5, -18.5, vWorldPos.z)
            * (1.0 - smoothstep(-11.5, -9.0, vWorldPos.z))
            * deskOnlyW;
          a *= (1.0 - nearLeftW * max(uDiegeticMistMix, uDiegeticSkyMix));
          if (a < 0.006) discard;
        }
        gl_FragColor = vec4(rgb, a);
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

export function createCardinalCelMaterial(
  sheetMap: THREE.Texture,
  shared: SharedTwilightUniforms,
  perchUv: [number, number],
  berryWind: WindWarpParams,
): THREE.ShaderMaterial {
  const region = berryWind.regionMask ?? [0, 0, 0, 0];
  return new THREE.ShaderMaterial({
    uniforms: {
      uSheet: { value: sheetMap },
      uFrameIndex: { value: 0 },
      uFrameCount: { value: 4.0 },
      uOpacity: { value: 1.0 },
      uPerchUv: { value: new THREE.Vector2(perchUv[0], perchUv[1]) },
      uWindRoot: { value: new THREE.Vector2(berryWind.rootUv[0], berryWind.rootUv[1]) },
      uWindAmp: { value: new THREE.Vector2(berryWind.ampWorld[0], berryWind.ampWorld[1]) },
      uWindFreq: { value: berryWind.freq },
      uWindPhase: { value: berryWind.phase },
      uWindPower: { value: berryWind.power ?? 1.6 },
      uWindTime: { value: 0 },
      uWindStrength: { value: 1.0 },
      uWindRegionMask: { value: new THREE.Vector4(region[0], region[1], region[2], region[3]) },
      uFogColor: shared.uFogColor,
      uFogDensity: { value: berryWind.fogDensity ?? 0.0110 },
      uTwilight: shared.uTwilight,
      uTreePos: shared.uTreePos,
      uWarmSpillStrength: shared.uWarmSpillStrength,
      // Gentle moonlight tint preserving crisp crimson cardinal legibility in Blue-Hour twilight!
      uMoonlightTint: { value: new THREE.Color(0xc2cede) },
    },
    vertexShader: /* glsl */ `
      uniform vec2 uPerchUv;
      uniform vec2 uWindRoot;
      uniform vec2 uWindAmp;
      uniform float uWindFreq;
      uniform float uWindPhase;
      uniform float uWindPower;
      uniform float uWindTime;
      uniform float uWindStrength;
      uniform vec4 uWindRegionMask;

      varying vec2 vUv;
      varying float vFogDepth;
      varying vec3 vWorldPos;

      ${WIND_GLSL_FN}

      void main() {
        vUv = uv;
        vec3 pos = position;
        vec2 perchDisp = evalWindDisplacement(
          uPerchUv,
          uWindRoot,
          uWindAmp,
          uWindFreq,
          uWindPhase,
          uWindPower,
          uWindTime,
          uWindStrength,
          uWindRegionMask
        );
        pos.x += perchDisp.x;
        pos.y += perchDisp.y;

        vec4 worldPos = modelMatrix * vec4(pos, 1.0);
        vWorldPos = worldPos.xyz;
        vec4 mvPosition = viewMatrix * worldPos;
        vFogDepth = -mvPosition.z;
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uSheet;
      uniform float uFrameIndex;
      uniform float uFrameCount;
      uniform float uOpacity;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform float uTwilight;
      uniform vec3 uTreePos;
      uniform float uWarmSpillStrength;
      uniform vec3 uMoonlightTint;

      varying vec2 vUv;
      varying float vFogDepth;
      varying vec3 vWorldPos;

      ${TWILIGHT_GRADE_GLSL}

      void main() {
        float pad = 0.002;
        float uLocal = clamp(vUv.x, pad, 1.0 - pad);
        vec2 atlasUv = vec2((uFrameIndex + uLocal) / uFrameCount, vUv.y);
        vec4 tex = texture2D(uSheet, atlasUv);
        float a = tex.a * uOpacity;
        if (a < 0.008) discard;

        vec3 graded = applyTwilightAndSpill(
          tex.rgb,
          vWorldPos,
          uTreePos,
          uTwilight,
          uMoonlightTint,
          uWarmSpillStrength,
          0.0
        );
        float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
        vec3 rgb = mix(graded, uFogColor, clamp(fogFactor, 0.0, 1.0));
        gl_FragColor = vec4(rgb, a);
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

export function createSoftMultiplyShadowMaterial(
  maskTex: THREE.Texture,
  colorHex: number,
  strength: number,
  giScaleUniform?: { value: number },
  castScaleUniform?: { value: number },
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMask: { value: maskTex },
      uShadowColor: { value: new THREE.Color(colorHex) },
      uStrength: { value: strength },
      uGiScale: giScaleUniform ?? { value: 1.0 },
      uCastScale: castScaleUniform ?? { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMask;
      uniform vec3 uShadowColor;
      uniform float uStrength;
      uniform float uGiScale;
      uniform float uCastScale;
      varying vec2 vUv;
      void main() {
        // Gently soften GI occlusion when layered with directional Cast Shadows so overlap stays luminous periwinkle!
        float overlapEase = mix(1.0, 0.78, smoothstep(0.0, 1.0, uCastScale));
        float m = clamp(texture2D(uMask, vUv).r * uStrength * uGiScale * overlapEase, 0.0, 0.76);
        vec3 mult = mix(vec3(1.0), uShadowColor, m);
        gl_FragColor = vec4(mult, 1.0);
      }
    `,
    transparent: true,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.ZeroFactor,
    blendDst: THREE.SrcColorFactor,
    blendEquationAlpha: THREE.AddEquation,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
    depthTest: false,
    depthWrite: false,
    fog: false,
  });
}

export function createMultiplyTextureMaterial(
  shadowTex: THREE.Texture,
  strength = 0.94,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: shadowTex },
      uStrength: { value: strength },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform float uStrength;
      varying vec2 vUv;
      void main() {
        vec4 tex = texture2D(uMap, vUv);
        float a = clamp(tex.a * uStrength, 0.0, 1.0);
        vec3 col = mix(vec3(1.0), tex.rgb * vec3(0.95, 0.97, 1.02), a);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
    transparent: true,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.ZeroFactor,
    blendDst: THREE.SrcColorFactor,
    blendEquationAlpha: THREE.AddEquation,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
    depthTest: false,
    depthWrite: false,
    fog: false,
  });
}

export interface MovingMistVeilParams {
  opacity: number;
  crestHeight: number;
  driftSpeed: number;
  counterSpeed: number;
  phase: number;
  colorCool?: number;
  colorWarm?: number;
}

/**
 * Animated Watercolor Mist Veil Material (3-veil Mist-2 layer + Twilight-aware cool/warm tint):
 *  - Stationary UV-anchored outer envelope -> ZERO sliding rectangle borders!
 *  - Dual-octave domain-warped FBM watercolor mist lobes advect smoothly across lower distant trunks
 *  - Locked cleanly to uTime = 0 under prefers-reduced-motion: reduce!
 */
export function createMovingMistVeilMaterial(
  params: MovingMistVeilParams,
  shared?: SharedTwilightUniforms,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0.0 },
      uOpacity: { value: params.opacity },
      uCrestHeight: { value: params.crestHeight },
      uDriftSpeed: { value: params.driftSpeed },
      uCounterSpeed: { value: params.counterSpeed },
      uPhase: { value: params.phase },
      uColorCool: { value: new THREE.Color(params.colorCool ?? 0xf6f8fa) },
      uColorWarm: { value: new THREE.Color(params.colorWarm ?? 0xfdfbf6) },
      uClearingFogMode: shared ? shared.uClearingFogMode : { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uOpacity;
      uniform float uCrestHeight;
      uniform float uDriftSpeed;
      uniform float uCounterSpeed;
      uniform float uPhase;
      uniform vec3 uColorCool;
      uniform vec3 uColorWarm;
      uniform float uClearingFogMode;

      varying vec2 vUv;

      float hash21(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * 0.1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }

      float valueNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }

      float fbm3(vec2 p) {
        float v = 0.0;
        float a = 0.54;
        mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
        for (int i = 0; i < 3; i++) {
          v += a * valueNoise(p);
          p = rot * p * 2.04 + vec2(17.1, 11.3);
          a *= 0.48;
        }
        return v;
      }

      float fbm2(vec2 p) {
        float v = 0.62 * valueNoise(p);
        v += 0.38 * valueNoise(p * 2.13 + vec2(9.2, 5.7));
        return v;
      }

      void main() {
        float horizEnv = smoothstep(0.0, 0.14, vUv.x) * (1.0 - smoothstep(0.86, 1.0, vUv.x));
        float skyCap = 1.0 - smoothstep(0.76, 0.95, vUv.y);
        if (horizEnv * skyCap < 0.002) discard;

        float t = uTime;
        vec2 pMacro = vec2(
          vUv.x * 5.0 - t * uDriftSpeed,
          vUv.y * 1.9 - t * abs(uDriftSpeed) * 0.14
        ) + vec2(uPhase, uPhase * 0.37);

        float macroLobe = fbm3(pMacro);
        vec2 warp = vec2(
          fbm2(pMacro * 1.18 + vec2(4.1, 1.7)),
          fbm2(pMacro * 1.18 + vec2(-2.9, 5.3))
        ) - 0.5;

        vec2 pDetail = vec2(
          vUv.x * 8.8 + t * uCounterSpeed,
          vUv.y * 3.1 - t * abs(uDriftSpeed) * 0.22
        ) + warp * 0.74 + vec2(uPhase * 1.9, 2.7);
        float detailLobe = fbm3(pDetail);

        // In linear mode (0), preserve exact verbatim ba1255b botRise!
        // In bowl / valley mode (>= 0.5), replace flat bottom rise with wide FBM-undulated snowbank
        // contour + central-clearing bowl attenuation so zero flat horizontal billboard line appears!
        float botRise = smoothstep(0.0, 0.10, vUv.y);
        float bowlAtten = 1.0;
        if (uClearingFogMode >= 0.5) {
          float botContour = 0.08 + 0.16 * macroLobe + 0.08 * detailLobe
                           + 0.05 * sin(vUv.x * 8.2 + uPhase * 1.3);
          botRise = smoothstep(botContour - 0.06, botContour + 0.26, vUv.y);
          float centerBowl = exp(-pow((vUv.x - 0.50) / 0.22, 2.0));
          bowlAtten = 1.0 - centerBowl * (1.0 - smoothstep(0.08, 0.58, vUv.y)) * 0.46;
        }
        if (botRise < 0.002) discard;

        float grain = fbm2(vec2(vUv.x * 24.0 - t * uDriftSpeed * 0.30, vUv.y * 9.5));

        float valley = uCrestHeight - 0.04 * exp(-pow((vUv.x - 0.5) / 0.25, 2.0));
        float wave = 0.095 * sin(vUv.x * 9.4 - t * uDriftSpeed * 1.85 + uPhase)
                   + 0.062 * cos(vUv.x * 18.2 + t * uCounterSpeed * 1.45 + uPhase * 1.7);
        float crest = valley + wave + (macroLobe - 0.5) * 0.34 + (detailLobe - 0.5) * 0.22;

        float topFade = 1.0 - smoothstep(crest - 0.25, crest + 0.18, vUv.y);
        float wisps = exp(-pow((vUv.y - (crest - 0.02)) / 0.16, 2.0))
                    * smoothstep(0.34, 0.78, detailLobe) * 0.56;

        float combinedLobe = macroLobe * 0.58 + detailLobe * 0.42;
        float pillow = 0.52 + 0.48 * smoothstep(0.20, 0.78, combinedLobe) + (grain - 0.5) * 0.08;

        float alpha = clamp((botRise * topFade * pillow + wisps * botRise) * horizEnv * skyCap * bowlAtten * uOpacity, 0.0, 0.92);
        if (alpha < 0.004) discard;

        vec3 col = mix(uColorCool, uColorWarm, smoothstep(0.08, 0.68, vUv.y));
        col += vec3((grain - 0.5) * 0.012);
        gl_FragColor = vec4(col, alpha);
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    fog: false,
    side: THREE.DoubleSide,
  });
}

/**
 * Pass 2 Camera-Level Cold-Pressed Cotton Paper Grain Shader (matching 15.04.25.png!):
 *  - Tiles dual-octave counter-rotated paper-tooth.png at crisp 1-2px CSS cold-press tooth scale
 *    uniformly across sky, translucent background trees, mist, and foreground conifers so every layer
 *    feels painted onto the exact same physical sheet of 300gsm cold-press watercolor stock!
 *  - Controlled live via Studio Paper Grain knob (?paperGrain=0..2, default 1.00).
 */
export function createStationaryPaperPostMaterial(
  sceneTexture: THREE.Texture,
  paperToothTexture: THREE.Texture,
  shared: SharedTwilightUniforms,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uSceneTex: { value: sceneTexture },
      uPaperTex: { value: paperToothTexture },
      uDpr: { value: 1.0 },
      uPaperGrain: shared.uPaperGrain,
      uTwilight: shared.uTwilight,
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uSceneTex;
      uniform sampler2D uPaperTex;
      uniform float uDpr;
      uniform float uPaperGrain;
      uniform float uTwilight;
      varying vec2 vUv;

      vec3 linearToSrgb(vec3 c) {
        vec3 clamped = max(c, vec3(0.0));
        vec3 lo = clamped * 12.92;
        vec3 hi = 1.055 * pow(clamped, vec3(1.0 / 2.4)) - 0.055;
        return mix(lo, hi, step(vec3(0.0031308), clamped));
      }

      void main() {
        vec3 sceneSrgb = linearToSrgb(texture2D(uSceneTex, vUv).rgb);
        if (uPaperGrain <= 0.001) {
          gl_FragColor = vec4(clamp(sceneSrgb, 0.0, 1.0), 1.0);
          return;
        }

        // Crisp 1-2px fine cold-pressed cotton paper tooth (dual counter-rotated octaves -> zero tile repeat!)
        vec2 cssPx = gl_FragCoord.xy / max(1.0, uDpr);
        vec2 uvFine = cssPx / 148.0;
        mat2 rot37 = mat2(0.7986, -0.6018, 0.6018, 0.7986);
        vec2 uvMicro = (rot37 * cssPx) / 82.0 + vec2(0.37, 0.61);

        float gFine = dot(texture2D(uPaperTex, uvFine).rgb, vec3(0.299, 0.587, 0.114));
        float gMicro = dot(texture2D(uPaperTex, uvMicro).rgb, vec3(0.299, 0.587, 0.114));
        // Zero-mean tooth signal (~[-0.85..+0.70]) so varying Paper Grain preserves exact mean exposure!
        float tooth = ((gFine * 0.58 + gMicro * 0.42) - 0.975) * 28.0;

        float luma = dot(sceneSrgb, vec3(0.299, 0.587, 0.114));
        // Uniform crisp 1-2px cold-press paper tooth across sky + bg trees + foreground washes (matching 15.04.25.png!)
        float washPresence = mix(0.42, 1.0, 1.0 - smoothstep(0.34, 0.96, luma));
        float grainAmp = 0.165 * uPaperGrain * washPresence;

        // Subtle pigment granulation in paper valleys + fine raised cotton dimple highlights (zero exposure shift!)
        vec3 modulated = sceneSrgb * (1.0 + tooth * grainAmp);
        vec3 paperFiber = vec3(1.0, 0.992, 0.974);
        vec3 finalSrgb = modulated * mix(vec3(1.0), paperFiber, max(0.0, -tooth) * grainAmp * 0.45);

        gl_FragColor = vec4(clamp(finalSrgb, 0.0, 1.0), 1.0);
      }
    `,
    depthTest: false,
    depthWrite: false,
  });
}

/**
 * Pass 0 Dedicated NON-MSAA 16-bit RG linear view-depth encoding (`viewZ / 60.0`):
 * Completely immune to Apple Silicon Metal/ANGLE MSAA TBDR tile corruption!
 */
const PACK_LINEAR_DEPTH_GLSL = /* glsl */ `
vec4 packLinearDepth(float viewZ) {
  float d = clamp(viewZ / 60.0, 0.0, 0.9999);
  float scaled = d * 255.0;
  float hi = floor(scaled) / 255.0;
  float lo = fract(scaled);
  return vec4(hi, lo, 0.0, 1.0);
}
`;

export function createLinearDepthStaticMaterial(
  map: THREE.Texture,
  alphaCutoff = 0.60,
  dof?: { shared: SharedTwilightUniforms; enabled: boolean },
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: map },
      uAlphaCutoff: { value: alphaCutoff },
      uDofEnabled: { value: dof?.enabled ? 1.0 : 0.0 },
      uTreeDofStrength: dof ? dof.shared.uTreeDofStrength : { value: 0.0 },
      uDofFocalNear: dof ? dof.shared.uDofFocalNear : { value: 6.60 },
      uDofNearBlurMax: dof ? dof.shared.uDofNearBlurMax : { value: 0.85 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying float vViewZ;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vViewZ = -mv.z;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform float uAlphaCutoff;
      uniform float uDofEnabled;
      uniform float uTreeDofStrength;
      uniform float uDofFocalNear;
      uniform float uDofNearBlurMax;
      varying vec2 vUv;
      varying float vViewZ;
      ${PACK_LINEAR_DEPTH_GLSL}
      void main() {
        float effCutoff = uAlphaCutoff;
        if (uDofEnabled > 0.5 && uTreeDofStrength > 0.001 && vViewZ < uDofFocalNear) {
          float normNear = clamp((uDofFocalNear - vViewZ) / max(0.25, uDofFocalNear - uDofNearBlurMax), 0.0, 1.0);
          float blurT = pow(normNear, 0.78) * uTreeDofStrength;
          effCutoff = mix(uAlphaCutoff, 0.92, clamp(blurT, 0.0, 1.0));
        }
        if (texture2D(uMap, vUv).a < effCutoff) discard;
        gl_FragColor = packLinearDepth(vViewZ);
      }
    `,
    colorWrite: true,
    depthWrite: true,
    depthTest: true,
    side: THREE.DoubleSide,
  });
}

export function createLinearDepthWindMaterial(
  sourceMat: THREE.ShaderMaterial,
  alphaCutoff = 0.60,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: sourceMat.uniforms.uMap,
      uWindRoot: sourceMat.uniforms.uWindRoot,
      uWindAmp: sourceMat.uniforms.uWindAmp,
      uWindFreq: sourceMat.uniforms.uWindFreq,
      uWindPhase: sourceMat.uniforms.uWindPhase,
      uWindPower: sourceMat.uniforms.uWindPower,
      uWindTime: sourceMat.uniforms.uWindTime,
      uWindStrength: sourceMat.uniforms.uWindStrength,
      uWindRegionMask: sourceMat.uniforms.uWindRegionMask,
      uAlphaCutoff: { value: alphaCutoff },
      uDofEnabled: sourceMat.uniforms.uDofEnabled ?? { value: 0.0 },
      uTreeDofStrength: sourceMat.uniforms.uTreeDofStrength ?? { value: 0.0 },
      uDofFocalNear: sourceMat.uniforms.uDofFocalNear ?? { value: 6.60 },
      uDofNearBlurMax: sourceMat.uniforms.uDofNearBlurMax ?? { value: 0.85 },
    },
    vertexShader: /* glsl */ `
      uniform vec2 uWindRoot;
      uniform vec2 uWindAmp;
      uniform float uWindFreq;
      uniform float uWindPhase;
      uniform float uWindPower;
      uniform float uWindTime;
      uniform float uWindStrength;
      uniform vec4 uWindRegionMask;

      varying vec2 vUv;
      varying float vViewZ;

      ${WIND_GLSL_FN}

      void main() {
        vUv = uv;
        vec3 pos = position;
        vec2 disp = evalWindDisplacement(
          uv,
          uWindRoot,
          uWindAmp,
          uWindFreq,
          uWindPhase,
          uWindPower,
          uWindTime,
          uWindStrength,
          uWindRegionMask
        );
        pos.x += disp.x;
        pos.y += disp.y;
        vec4 mv = modelViewMatrix * vec4(pos, 1.0);
        vViewZ = -mv.z;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform float uAlphaCutoff;
      uniform float uDofEnabled;
      uniform float uTreeDofStrength;
      uniform float uDofFocalNear;
      uniform float uDofNearBlurMax;
      varying vec2 vUv;
      varying float vViewZ;
      ${PACK_LINEAR_DEPTH_GLSL}
      void main() {
        float effCutoff = uAlphaCutoff;
        if (uDofEnabled > 0.5 && uTreeDofStrength > 0.001 && vViewZ < uDofFocalNear) {
          float normNear = clamp((uDofFocalNear - vViewZ) / max(0.25, uDofFocalNear - uDofNearBlurMax), 0.0, 1.0);
          float blurT = pow(normNear, 0.78) * uTreeDofStrength;
          effCutoff = mix(uAlphaCutoff, 0.92, clamp(blurT, 0.0, 1.0));
        }
        if (texture2D(uMap, vUv).a < effCutoff) discard;
        gl_FragColor = packLinearDepth(vViewZ);
      }
    `,
    colorWrite: true,
    depthWrite: true,
    depthTest: true,
    side: THREE.DoubleSide,
  });
}

export function createLinearDepthCardinalMaterial(
  sourceMat: THREE.ShaderMaterial,
  alphaCutoff = 0.60,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uSheet: sourceMat.uniforms.uSheet,
      uFrameIndex: sourceMat.uniforms.uFrameIndex,
      uFrameCount: sourceMat.uniforms.uFrameCount,
      uPerchUv: sourceMat.uniforms.uPerchUv,
      uWindRoot: sourceMat.uniforms.uWindRoot,
      uWindAmp: sourceMat.uniforms.uWindAmp,
      uWindFreq: sourceMat.uniforms.uWindFreq,
      uWindPhase: sourceMat.uniforms.uWindPhase,
      uWindPower: sourceMat.uniforms.uWindPower,
      uWindTime: sourceMat.uniforms.uWindTime,
      uWindStrength: sourceMat.uniforms.uWindStrength,
      uWindRegionMask: sourceMat.uniforms.uWindRegionMask,
      uAlphaCutoff: { value: alphaCutoff },
    },
    vertexShader: /* glsl */ `
      uniform vec2 uPerchUv;
      uniform vec2 uWindRoot;
      uniform vec2 uWindAmp;
      uniform float uWindFreq;
      uniform float uWindPhase;
      uniform float uWindPower;
      uniform float uWindTime;
      uniform float uWindStrength;
      uniform vec4 uWindRegionMask;

      varying vec2 vUv;
      varying float vViewZ;

      ${WIND_GLSL_FN}

      void main() {
        vUv = uv;
        vec3 pos = position;
        vec2 perchDisp = evalWindDisplacement(
          uPerchUv,
          uWindRoot,
          uWindAmp,
          uWindFreq,
          uWindPhase,
          uWindPower,
          uWindTime,
          uWindStrength,
          uWindRegionMask
        );
        pos.x += perchDisp.x;
        pos.y += perchDisp.y;
        vec4 mv = modelViewMatrix * vec4(pos, 1.0);
        vViewZ = -mv.z;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uSheet;
      uniform float uFrameIndex;
      uniform float uFrameCount;
      uniform float uAlphaCutoff;
      varying vec2 vUv;
      varying float vViewZ;
      ${PACK_LINEAR_DEPTH_GLSL}
      void main() {
        float pad = 0.002;
        float uLocal = clamp(vUv.x, pad, 1.0 - pad);
        vec2 atlasUv = vec2((uFrameIndex + uLocal) / uFrameCount, vUv.y);
        if (texture2D(uSheet, atlasUv).a < uAlphaCutoff) discard;
        gl_FragColor = packLinearDepth(vViewZ);
      }
    `,
    colorWrite: true,
    depthWrite: true,
    depthTest: true,
    side: THREE.DoubleSide,
  });
}

/**
 * Problem A: Beer-Lambert Optical-Multiply Watercolor Cast-Shadow InstancedMesh Material
 * (?castShadow=0..2, renderOrder = 3.45).
 * Reads linear 4-channel `trunk-shadows-atlas.png`:
 *  - R: granulated watercolor wash body density (with authentic unpainted paper islands)
 *  - G: capillary wet-edge rim pooling
 *  - B: fine cold-press paper granulation modulation
 *  - A: feathered silhouette mask
 * Outputs linear RGB multiply transmittance (1.0 = transparent paper snow) responding to
 * uTwilight, uTreePos warm clearing spill, and FogExp2 / clearing bowl fog!
 */
export function createTrunkShadowInstancedMaterial(
  atlasTex: THREE.Texture,
  shared: SharedTwilightUniforms,
  fogDensity: number,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uAtlas: { value: atlasTex },
      uTwilight: shared.uTwilight,
      uTreePos: shared.uTreePos,
      uWarmSpillStrength: shared.uWarmSpillStrength,
      uTreeGroundGlow: shared.uTreeGroundGlow,
      uTreeGroundRadius: shared.uTreeGroundRadius,
      uTreeGroundFalloff: shared.uTreeGroundFalloff,
      uGiShadowScale: shared.uGiShadowScale,
      uCastShadowScale: shared.uCastShadowScale,
      uFogDensity: { value: fogDensity },
      uClearingFogMode: shared.uClearingFogMode,
    },
    vertexShader: /* glsl */ `
      attribute vec4 aTileRect;
      attribute vec4 aShadowMeta; // x=strength, y=seed, z=isSpruce, w=unused
      varying vec2 vAtlasUv;
      varying float vFogDepth;
      varying vec3 vWorldPos;
      varying vec4 vMeta;

      void main() {
        vMeta = aShadowMeta;
        vec2 innerUv = mix(vec2(0.015), vec2(0.985), uv);
        vAtlasUv = aTileRect.xy + innerUv * aTileRect.zw;
        vec4 worldPos = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        vec4 mvPosition = viewMatrix * worldPos;
        vFogDepth = -mvPosition.z;
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uAtlas;
      uniform float uTwilight;
      uniform vec3 uTreePos;
      uniform float uWarmSpillStrength;
      uniform float uTreeGroundGlow;
      uniform float uTreeGroundRadius;
      uniform float uTreeGroundFalloff;
      uniform float uGiShadowScale;
      uniform float uCastShadowScale;
      uniform float uFogDensity;
      uniform float uClearingFogMode;

      varying vec2 vAtlasUv;
      varying float vFogDepth;
      varying vec3 vWorldPos;
      varying vec4 vMeta;

      ${CLEARING_FOG_GLSL}

      vec3 tsSrgbToLin(vec3 c) {
        vec3 cl = clamp(c, 0.0, 1.0);
        vec3 lo = cl / 12.92;
        vec3 hi = pow((cl + 0.055) / 1.055, vec3(2.4));
        return mix(lo, hi, step(vec3(0.04045), cl));
      }

      void main() {
        float castScale = max(0.0, uCastShadowScale);
        if (castScale <= 0.001) discard;
        vec4 samp = texture2D(uAtlas, vAtlasUv);
        float mask = samp.a;
        if (mask < 0.012) discard;

        float bodyDens = samp.r;
        float rimPool = samp.g;
        float fineGran = samp.b;

        // Luminous watercolor periwinkle-slate cast pigment (calibrated so GI=1 + Cast=1 stays clean blue, never muddy!)
        float t = clamp(uTwilight, 0.0, 1.0);
        float t1 = smoothstep(0.0, 0.42, t);
        float t2 = smoothstep(0.42, 1.0, t);
        vec3 dayPig = vec3(0.66, 0.73, 0.86);   // luminous watercolor periwinkle-slate
        vec3 duskPig = vec3(0.62, 0.61, 0.78);  // rose-dusk periwinkle wash
        vec3 nightPig = vec3(0.55, 0.65, 0.82); // moonlit Prussian blue-slate
        vec3 washSrgb = mix(mix(dayPig, duskPig, t1), nightPig, t2);
        vec3 rimSrgb = washSrgb * vec3(0.80, 0.84, 0.93);

        // Warm clearing tree glow subtly softens & warms nearby shadow transmittance
        vec2 dTree = vWorldPos.xz - uTreePos.xz;
        float rSh = 5.2 * max(0.25, uTreeGroundRadius);
        float normR2 = dot(dTree, dTree) / (rSh * rSh);
        float spill = clamp(exp(-pow(max(normR2, 1e-6), max(0.50, uTreeGroundFalloff))) * uWarmSpillStrength * t * max(0.0, uTreeGroundGlow), 0.0, 1.4);
        washSrgb = mix(washSrgb, vec3(0.72, 0.69, 0.66), clamp(spill * 0.35, 0.0, 0.65));

        // Calibrated Beer-Lambert optical thickness: avoids muddy stacking where spruce cast overlaps GI
        float overlapEase = 1.0 - smoothstep(0.0, 1.0, uGiShadowScale) * (0.14 + 0.14 * vMeta.z);
        float strength = clamp(vMeta.x, 0.22, 1.20);
        float granMod = 0.88 + 0.24 * fineGran;
        float optDepth = (bodyDens * 0.76 + rimPool * 0.44) * strength * granMod * castScale * overlapEase;
        float absorb = 1.0 - exp(-optDepth * 1.48);

        // Dissolve distant shadows cleanly toward multiply identity (1.0) matching ground fog!
        float fogFade = uClearingFogMode < 0.5
          ? (1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth))
          : (uClearingFogMode < 1.5 || uClearingFogMode >= 2.5)
            ? evalBowlGroundFog(vWorldPos, vFogDepth, uFogDensity)
            : clamp(
                (1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth)) * 0.50 +
                evalValleyMist(vWorldPos, vFogDepth, uTreePos) * 0.75,
                0.0,
                1.0
              );
        float maxCap = mix(0.58, 0.78, smoothstep(1.0, 2.0, castScale));
        float effAbsorb = clamp(absorb * mask * (1.0 - fogFade * 0.82), 0.0, maxCap);

        vec3 tintSrgb = mix(washSrgb, rimSrgb, clamp(rimPool * 1.20, 0.0, 1.0));
        vec3 multSrgb = mix(vec3(1.0), tintSrgb, effAbsorb);
        gl_FragColor = vec4(tsSrgbToLin(multSrgb), 1.0);
      }
    `,
    transparent: true,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.ZeroFactor,
    blendDst: THREE.SrcColorFactor,
    blendEquationAlpha: THREE.AddEquation,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
    depthTest: false,
    depthWrite: false,
    fog: false,
    side: THREE.DoubleSide,
  });
}

/**
 * Problem B: Soft Watercolor Mist-Cloud Puff InstancedMesh Material (?clearingFog=particles).
 * Renders 4 depth-interleaved Painter's-Order tiers (~72 large overlapping FBM watercolor cloud puffs)
 * that generously veil midground & Tree-LOD clearing tree bases with ZERO linear horizontal sheet edge,
 * ZERO oval/quad borders, subtle cold-pressed granulation, chromatic unity with active Night Fog knobs,
 * gentle hero tree candlelight kiss, and strict reduced-motion lock (uTime = 0).
 */
export function createMistPuffInstancedMaterial(
  shared: SharedTwilightUniforms,
  fogDensity: number,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0.0 },
      uTwilight: shared.uTwilight,
      uFogColor: shared.uFogColor,
      uFogDensity: { value: fogDensity },
      uPuffCoolColor: shared.uPuffCoolColor,
      uPuffWarmColor: shared.uPuffWarmColor,
      uMoonSnowTint: shared.uMoonSnowTint,
      uTreePos: shared.uTreePos,
      uTreeGroundGlow: shared.uTreeGroundGlow,
      uTreeGroundColor: shared.uTreeGroundColor,
    },
    vertexShader: /* glsl */ `
      attribute vec4 aPuffMeta; // x=seed, y=baseOpacity, z=driftSpeed, w=tierNorm (0=deep..1=nearFlank)
      uniform float uTime;

      varying vec2 vUv;
      varying vec4 vMeta;
      varying vec3 vWorldPos;
      varying float vFogDepth;

      void main() {
        vUv = uv;
        vMeta = aPuffMeta;
        vec4 worldPos = modelMatrix * instanceMatrix * vec4(position, 1.0);
        // Gentle oscillatory watercolor mist breath/drift along X (strictly 0 when uTime = 0!)
        float driftX = sin(uTime * aPuffMeta.z + aPuffMeta.x * 6.28318) * 0.58
                     + cos(uTime * aPuffMeta.z * 0.63 + aPuffMeta.x * 11.4) * 0.24;
        float driftY = sin(uTime * aPuffMeta.z * 0.52 + aPuffMeta.x * 9.1) * 0.08;
        worldPos.x += driftX * step(0.0001, abs(uTime));
        worldPos.y += driftY * step(0.0001, abs(uTime));

        vWorldPos = worldPos.xyz;
        vec4 mvPos = viewMatrix * worldPos;
        vFogDepth = -mvPos.z;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uTwilight;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform vec3 uPuffCoolColor;
      uniform vec3 uPuffWarmColor;
      uniform vec3 uMoonSnowTint;
      uniform vec3 uTreePos;
      uniform float uTreeGroundGlow;
      uniform vec3 uTreeGroundColor;

      varying vec2 vUv;
      varying vec4 vMeta;
      varying vec3 vWorldPos;
      varying float vFogDepth;

      float mpHash(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * 0.1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }

      float mpNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
        float a = mpHash(i);
        float b = mpHash(i + vec2(1.0, 0.0));
        float c = mpHash(i + vec2(0.0, 1.0));
        float d = mpHash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }

      float mpFbm3(vec2 p) {
        float v = 0.0;
        float a = 0.54;
        mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
        for (int i = 0; i < 3; i++) {
          v += a * mpNoise(p);
          p = rot * p * 2.04 + vec2(13.7, 9.2);
          a *= 0.48;
        }
        return v;
      }

      float mpFbm2(vec2 p) {
        return 0.62 * mpNoise(p) + 0.38 * mpNoise(p * 2.17 + vec2(5.1, 8.3));
      }

      void main() {
        // Strict wide 4-side zero-border safety envelope so quad edges are 100% invisible!
        float edgeX = smoothstep(0.0, 0.24, vUv.x) * smoothstep(1.0, 0.76, vUv.x);
        float edgeY = smoothstep(0.0, 0.22, vUv.y) * smoothstep(1.0, 0.78, vUv.y);
        float edgeSafe = edgeX * edgeY;
        if (edgeSafe < 0.002) discard;

        float seed = vMeta.x * 19.7;
        float t = uTime * vMeta.z;

        // Dual-octave domain-warped watercolor cloud lobes (unique per puff via seed!)
        vec2 pMacro = vec2(vUv.x * 2.8 - t * 0.22, vUv.y * 2.1 - t * 0.06) + vec2(seed, seed * 0.53);
        float macroLobe = mpFbm3(pMacro);
        vec2 warp = vec2(
          mpFbm2(pMacro * 1.25 + vec2(3.7, 1.9)),
          mpFbm2(pMacro * 1.25 + vec2(-2.4, 5.1))
        ) - 0.5;
        vec2 pDetail = vec2(vUv.x * 5.2 + t * 0.16, vUv.y * 3.8) + warp * 0.85 + vec2(seed * 1.7, 4.3);
        float detailLobe = mpFbm3(pDetail);
        float grain = mpFbm2(vec2(vUv.x * 16.0, vUv.y * 10.0) + vec2(seed * 2.3, 1.1));

        // Irregular organic radial cloud silhouette (breaks any oval/pill shape!)
        vec2 c = (vUv - vec2(0.50, 0.44)) * vec2(2.0, 2.05);
        vec2 cWarped = c + (warp * 0.65) + vec2((macroLobe - 0.5) * 0.42, (detailLobe - 0.5) * 0.34);
        float r2 = dot(cWarped, cWarped);
        float cloudCore = exp(-r2 * 2.25);

        // Organic billowing crest + soft undulating lower skirt (ZERO flat bottom line!)
        float billowDensity = 0.52 + 0.58 * smoothstep(0.22, 0.82, macroLobe * 0.58 + detailLobe * 0.42);
        float wispFringe = exp(-r2 * 1.35) * smoothstep(0.38, 0.82, detailLobe) * 0.34;
        float botUndul = smoothstep(0.02, 0.32, vUv.y + (macroLobe - 0.5) * 0.24 + (detailLobe - 0.5) * 0.14);

        float alpha = clamp((cloudCore * billowDensity + wispFringe) * botUndul * edgeSafe * vMeta.y, 0.0, 0.44);
        if (alpha < 0.004) discard;

        // Chromatic unity with active Night Fog Color/Value & Day/Dusk palette!
        float heightT = smoothstep(0.10, 0.78, vUv.y + (macroLobe - 0.5) * 0.18);
        vec3 puffCol = mix(uPuffCoolColor, uPuffWarmColor, heightT);
        // Strong integration with active uFogColor so mist clouds fuse organically with horizon & snow
        puffCol = mix(uFogColor, puffCol, 0.34 + 0.28 * heightT);

        // Gentle warm candlelight kiss strictly on mist puffs right behind the glowing hero Christmas tree
        if (uTwilight > 0.001 && uTreeGroundGlow > 0.001) {
          vec2 dTree = vWorldPos.xz - uTreePos.xz;
          float heroWarm = exp(-dot(dTree, dTree) / (5.8 * 5.8)) * uTwilight * min(uTreeGroundGlow, 1.8);
          puffCol = mix(puffCol, max(puffCol, uTreeGroundColor * 0.58), clamp(heroWarm * 0.12, 0.0, 0.18));
        }

        // Strict dusk & night luminance ceiling: mist puffs NEVER glow brighter than the ambient
        // moonlit snow floor below (eliminates inverted bright-over-dark smoke bars in Dusk & Night!)
        if (uTwilight > 0.05) {
          vec3 ambientSnowLin = vec3(0.89, 0.89, 0.86) * mix(vec3(1.0), uMoonSnowTint, uTwilight);
          float snowLum = dot(ambientSnowLin, vec3(0.2126, 0.7152, 0.0722));
          float fogLum = dot(uFogColor, vec3(0.2126, 0.7152, 0.0722));
          float ceilLum = mix(max(snowLum, fogLum) * 1.02, min(snowLum * 0.90, max(fogLum * 1.04, snowLum * 0.62)), smoothstep(0.18, 0.75, uTwilight));
          float puffLum = dot(puffCol, vec3(0.2126, 0.7152, 0.0722));
          if (puffLum > ceilLum && puffLum > 0.001) {
            puffCol *= (ceilLum / puffLum);
          }
        }

        // Delicate cold-pressed watercolor granulation micro-texture inside cloud body
        puffCol += vec3((grain - 0.5) * 0.010);

        gl_FragColor = vec4(puffCol, alpha);
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    fog: false,
    side: THREE.DoubleSide,
  });
}

/**
 * PART 1 Pass B.1 — Layered-Wash Band Union Silhouette Material (?bgTrees=lod-wash).
 * Renders normal midground tree sprites of one depth band (0=Far Ridge, 1=Mid-Back, 2=Near-Back)
 * into a non-MSAA RGBA8 offscreen FBO using WebGL2 `THREE.MaxEquation` (union blending!).
 * Channel packing:
 *  - R: per-tree inward-SDF rim hint (used ONLY when uWashMerge < 1.0; strictly ignored at 1.0!)
 *  - G: real 2K snow-cap highlight luminance mask (preserves painted snow-on-boughs on Band 2!)
 *  - B: normalized local crown height vUv.y (0=snowline base -> 1=pointed spire crown)
 *  - A: merged union silhouette coverage (hull-fused on Band 0/1, articulated on Band 2)
 */
export function createWashBandSilhouetteMaterial(
  map: THREE.Texture,
  hullMap: THREE.Texture | null,
  shared: SharedTwilightUniforms,
  bandIndex: 0 | 1 | 2,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: map },
      uHullMap: { value: hullMap ?? map },
      uHasHull: { value: hullMap ? 1.0 : 0.0 },
      uBandIndex: { value: bandIndex },
      uWashMerge: shared.uWashMerge,
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform sampler2D uHullMap;
      uniform float uHasHull;
      uniform float uBandIndex;
      uniform float uWashMerge;
      varying vec2 vUv;

      void main() {
        vec4 tex = texture2D(uMap, vUv);
        vec3 hull = uHasHull > 0.5 ? texture2D(uHullMap, vUv).rgb : vec3(tex.a, 0.5, 0.5);
        // Band 0 & Band 1 use fuller morphological hull fusion for fluid continuous watercolor washes;
        // Band 2 preserves crisp hand-painted evergreen needle tips while fusing overlapping neighbor skirts!
        float hullWeight = uBandIndex < 0.5 ? 0.92 : (uBandIndex < 1.5 ? 0.80 : 0.34);
        float cov = mix(tex.a, max(tex.a * 0.85, hull.r), hullWeight * clamp(uWashMerge, 0.0, 1.0));
        if (cov < 0.015) discard;

        // Soft gate so transparent border fringes never pollute MaxEquation neighbor values!
        float gate = smoothstep(0.015, 0.14, cov);
        float perTreeRim = (1.0 - smoothstep(0.0, 0.24, hull.g)) * gate;
        float texLuma = dot(tex.rgb, vec3(0.2126, 0.7152, 0.0722));
        float snowMask = smoothstep(0.46, 0.84, texLuma) * smoothstep(0.22, 0.72, tex.a) * gate;
        float crownH = clamp(vUv.y, 0.0, 1.0) * gate;

        gl_FragColor = vec4(perTreeRim, snowMask, crownH, cov);
      }
    `,
    transparent: true,
    blending: THREE.CustomBlending,
    blendEquation: THREE.MaxEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    blendEquationAlpha: THREE.MaxEquation,
    blendSrcAlpha: THREE.OneFactor,
    blendDstAlpha: THREE.OneFactor,
    depthTest: false,
    depthWrite: false,
    fog: false,
    side: THREE.DoubleSide,
  });
}

/**
 * PART 1 Pass B.2 — Unified Band Watercolor Wash Composite Material (?bgTrees=lod-wash).
 * Composites ONE merged background wash band onto Pass 1 at its exact Painter's Order slot:
 *  - 8-tap finite-difference outer-silhouette capillary rim on merged band alpha (ZERO internal
 *    overlap seams between trees in the SAME layer when uWashMerge = 1.0!)
 *  - Continuous world-anchored wet-on-wet watercolor mottling & granulation across the whole band
 *  - Reference-matched chromatic palette across Day -> Golden Hour/Dusk (warm backlit apricot-gold
 *    crowns dipping into cool dusty lavender-violet bases!) -> Starlit Night (distinct stepped
 *    periwinkle / Prussian-slate / deep indigo value planes with snow-cap detail on Band 2!)
 *  - Integrates starless live skyOnlyTarget + Rank 1/2 clearing mist dissolution + valley/bowl fog!
 */
export function createWashBandCompositeMaterial(
  bandTex: THREE.Texture,
  shared: SharedTwilightUniforms,
  bandIndex: 0 | 1 | 2,
  bandZ: number,
  fogDensity: number,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uBandTex: { value: bandTex },
      uSkyTex: shared.uSkyTex,
      uViewportPx: shared.uViewportPx,
      uInvProjView: { value: new THREE.Matrix4() },
      uCamPos: { value: new THREE.Vector3() },
      uBandIndex: { value: bandIndex },
      uBandZ: { value: bandZ },
      uFogDensity: { value: fogDensity },
      uTwilight: shared.uTwilight,
      uFogColor: shared.uFogColor,
      uValleyMistColor: shared.uValleyMistColor,
      uMoonSnowTint: shared.uMoonSnowTint,
      uClearingFogMode: shared.uClearingFogMode,
      uMistTime: shared.uMistTime,
      uMistDissolveH: shared.uMistDissolveH,
      uMistDissolveAmt: shared.uMistDissolveAmt,
      uTreePos: shared.uTreePos,
      uGroundFogMatch: shared.uGroundFogMatch,
      uWarmSpillStrength: shared.uWarmSpillStrength,
      uTreeGroundGlow: shared.uTreeGroundGlow,
      uTreeGroundRadius: shared.uTreeGroundRadius,
      uTreeGroundFalloff: shared.uTreeGroundFalloff,
      uTreeGroundColor: shared.uTreeGroundColor,
      uBgStain: shared.uBgStain,
      uLodNear: shared.uLodNear,
      uLodFar: shared.uLodFar,
      uLodRim: shared.uLodRim,
      uLodMottle: shared.uLodMottle,
      uLodStain: shared.uLodStain,
      uLodKnockout: shared.uLodKnockout,
      uWashMerge: shared.uWashMerge,
      uWashLayerStep: shared.uWashLayerStep,
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uBandTex;
      uniform sampler2D uSkyTex;
      uniform vec2 uViewportPx;
      uniform mat4 uInvProjView;
      uniform vec3 uCamPos;
      uniform float uBandIndex;
      uniform float uBandZ;
      uniform float uFogDensity;
      uniform float uTwilight;
      uniform vec3 uFogColor;
      uniform vec3 uValleyMistColor;
      uniform vec3 uMoonSnowTint;
      uniform float uClearingFogMode;
      uniform float uMistTime;
      uniform float uMistDissolveH;
      uniform float uMistDissolveAmt;
      uniform vec3 uTreePos;
      uniform float uGroundFogMatch;
      uniform float uWarmSpillStrength;
      uniform float uTreeGroundGlow;
      uniform float uTreeGroundRadius;
      uniform float uTreeGroundFalloff;
      uniform vec3 uTreeGroundColor;
      uniform float uBgStain;
      uniform float uLodNear;
      uniform float uLodFar;
      uniform float uLodRim;
      uniform float uLodMottle;
      uniform float uLodStain;
      uniform float uLodKnockout;
      uniform float uWashMerge;
      uniform float uWashLayerStep;
      varying vec2 vUv;

      ${CLEARING_FOG_GLSL}

      vec3 wbLinearToSrgb(vec3 c) {
        vec3 cl = max(c, vec3(0.0));
        vec3 lo = cl * 12.92;
        vec3 hi = 1.055 * pow(cl, vec3(1.0 / 2.4)) - 0.055;
        return mix(lo, hi, step(vec3(0.0031308), cl));
      }

      vec3 wbSrgbToLinear(vec3 c) {
        vec3 cl = clamp(c, 0.0, 1.0);
        vec3 lo = cl / 12.92;
        vec3 hi = pow((cl + 0.055) / 1.055, vec3(2.4));
        return mix(lo, hi, step(vec3(0.04045), cl));
      }

      float wbFbm3(vec2 p) {
        float v = 0.0;
        float a = 0.54;
        mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
        for (int i = 0; i < 3; i++) {
          v += a * cfNoise(p);
          p = rot * p * 2.07 + vec2(11.3, 6.7);
          a *= 0.48;
        }
        return v;
      }

      void main() {
        vec4 band = texture2D(uBandTex, vUv);
        float alpha = band.a;
        if (alpha < 0.008) discard;

        // Reconstruct true 3D world position on this band's depth plane (z = uBandZ)
        // so wet-on-wet mottling, snowline fade & clearing mist stay 100% world-anchored!
        vec4 ndcNear = vec4(vUv * 2.0 - 1.0, -1.0, 1.0);
        vec4 ndcFar  = vec4(vUv * 2.0 - 1.0,  1.0, 1.0);
        vec4 wNear = uInvProjView * ndcNear; wNear /= max(abs(wNear.w), 1e-5) * sign(wNear.w);
        vec4 wFar  = uInvProjView * ndcFar;  wFar  /= max(abs(wFar.w), 1e-5) * sign(wFar.w);
        vec3 rayDir = normalize(wFar.xyz - wNear.xyz);
        float denom = abs(rayDir.z) < 1e-4 ? -1.0 : rayDir.z;
        float tPlane = clamp((uBandZ - uCamPos.z) / denom, 2.0, 90.0);
        vec3 worldPos = uCamPos + rayDir * tPlane;
        float fogDepth = max(2.0, abs(worldPos.z - uCamPos.z));

        float perTreeHint = band.r;
        float snowDetail = band.g;
        float crownH = clamp(band.b, 0.0, 1.0);

        // 8-tap outer-silhouette capillary perimeter detection strictly on MERGED band alpha!
        // (Zero internal overlap seams between same-layer trees when uWashMerge = 1.0!)
        vec2 texel = 1.0 / max(uViewportPx, vec2(1.0));
        float r1 = mix(1.6, 2.4, uBandIndex * 0.5);
        float r2 = r1 * 2.15;
        float minN1 = 1.0;
        float minN2 = 1.0;
        for (int i = 0; i < 8; i++) {
          float ang = float(i) * 0.78539816;
          vec2 dir = vec2(cos(ang), sin(ang));
          minN1 = min(minN1, texture2D(uBandTex, clamp(vUv + dir * texel * r1, vec2(0.001), vec2(0.999))).a);
          minN2 = min(minN2, texture2D(uBandTex, clamp(vUv + dir * texel * r2, vec2(0.001), vec2(0.999))).a);
        }
        float outerCrisp = clamp((alpha - minN1) * 1.45, 0.0, 1.0);
        float outerSoft  = clamp((alpha - minN2) * 0.85, 0.0, 1.0);
        float mergedOuterRim = clamp((outerCrisp * 0.78 + outerSoft * 0.42) * smoothstep(0.14, 0.65, alpha), 0.0, 1.0);
        // Optional per-tree internal rim reappears smoothly only if user lowers uWashMerge < 1.0
        float rimSignal = mix(max(mergedOuterRim, perTreeHint * 0.75), mergedOuterRim, clamp(uWashMerge, 0.0, 1.0));

        // Continuous world-anchored wet-on-wet watercolor mottling across the ENTIRE merged band!
        vec2 mPos = worldPos.xy * vec2(0.24, 0.34) + vec2(uBandIndex * 4.7, -uBandIndex * 2.3);
        float mMacro = wbFbm3(mPos);
        float mFine  = wbFbm3(mPos * 2.65 + vec2(9.1, -4.3));
        float mEdge  = wbFbm3(worldPos.xy * 1.15 + vec2(uBandIndex * 7.3, 2.1));
        float mottleVal = ((mMacro - 0.5) * 0.62 + (mFine - 0.5) * 0.38) * uLodMottle;

        // Select band weights early (bIndex = 0, 1, 2) for rim & palette modulation
        float isB1 = smoothstep(0.2, 0.8, uBandIndex) * (1.0 - smoothstep(1.2, 1.8, uBandIndex));
        float isB2 = smoothstep(1.2, 1.8, uBandIndex);
        float isB0 = 1.0 - isB1 - isB2;

        // Band-modulated outer rim driven directly by unified uLodRim!
        float bandRimScale = 1.0 - isB2 * 0.44;
        float groundRimTaper = smoothstep(0.25, 1.35, worldPos.y);
        float rimAmt = clamp(
          rimSignal * (0.68 + 0.52 * (mEdge - 0.5)) * groundRimTaper * bandRimScale * 0.72 * clamp(uLodRim, 0.0, 1.6),
          0.0,
          1.35
        );

        // Rank 1 & Rank 2 Clearing Mist Dissolution weight (computed early so rim dissolves wet-in-wet!)
        vec2 dissolveW = uClearingFogMode >= 3.5
          ? evalClearingMistDissolve(worldPos, fogDepth, uTreePos, uMistTime, uMistDissolveH, uMistDissolveAmt)
          : vec2(0.0);
        if (dissolveW.x > 0.001) {
          rimAmt *= (1.0 - dissolveW.x * 0.88);
        }

        // Unified Day (authentic daytime sage-green & snow conifer palette!) -> Golden Hour / Dusk -> Starlit Night!
        float t = clamp(uTwilight, 0.0, 1.0);
        float duskBell = smoothstep(0.05, 0.40, t) * (1.0 - smoothstep(0.54, 0.90, t));
        float tNight = smoothstep(0.46, 0.98, t);
        // Unified uLodStain drives both sky-stain translucency & backlit Golden Hour warmth!
        float duskWarm = clamp(duskBell * (0.58 + 0.38 * clamp(uLodStain, 0.0, 1.6)), 0.0, 1.35);

        // Band 0 (Far Horizon Ridge):
        //  Day: pale airy sunlit winter sage-mist harmonizing with daytime #EDF1EE clearing!
        //  Dusk: soft backlit peach-blush horizon mist -> misty rose-lavender foot (01-dusk-2k.jpg!)
        //  Night: airy silver-periwinkle mist framing central valley notch
        vec3 b0DayTop   = vec3(0.798, 0.838, 0.822);
        vec3 b0DayBot   = vec3(0.765, 0.810, 0.800);
        vec3 b0DuskTop  = vec3(0.892, 0.812, 0.745);
        vec3 b0DuskBot  = vec3(0.795, 0.742, 0.762);
        vec3 b0NightTop = vec3(0.685, 0.755, 0.855);
        vec3 b0NightBot = vec3(0.585, 0.675, 0.795);

        // Band 1 (Mid-Back Treeline):
        //  Day: smooth mid-recession pale misty sage (bridges Band 2 -> Band 0 with zero style cliff!)
        //  Dusk: cool dusty mauve / lavender-taupe silhouettes against warm peach sky (01-dusk-2k.jpg!)
        //  Night: distinctly deeper dusty Prussian-slate blue
        vec3 b1DayTop   = vec3(0.678, 0.736, 0.702);
        vec3 b1DayBot   = vec3(0.638, 0.700, 0.682);
        vec3 b1DuskTop  = vec3(0.762, 0.702, 0.718);
        vec3 b1DuskBot  = vec3(0.588, 0.576, 0.662);
        vec3 b1NightTop = vec3(0.470, 0.575, 0.705);
        vec3 b1NightBot = vec3(0.335, 0.450, 0.595);

        // Band 2 (Near-Back Clearing Shoulder):
        //  Day: lifted pale misty sage so flanks recede gently behind the hero spruce without rivaling it!
        //  Dusk: cool muted dusk slate-sage crowns -> grounded twilight-indigo bases
        //  Night: deep twilight slate pine with moonlit snow-on-bough highlights
        vec3 b2DayTop   = vec3(0.568, 0.645, 0.602);
        vec3 b2DayBot   = vec3(0.528, 0.608, 0.578);
        vec3 b2DuskTop  = vec3(0.542, 0.552, 0.606);
        vec3 b2DuskBot  = vec3(0.422, 0.462, 0.552);
        vec3 b2NightTop = vec3(0.315, 0.425, 0.555);
        vec3 b2NightBot = vec3(0.245, 0.350, 0.480);

        vec3 dayTop   = b0DayTop * isB0   + b1DayTop * isB1   + b2DayTop * isB2;
        vec3 dayBot   = b0DayBot * isB0   + b1DayBot * isB1   + b2DayBot * isB2;
        vec3 duskTop  = b0DuskTop * isB0  + b1DuskTop * isB1  + b2DuskTop * isB2;
        vec3 duskBot  = b0DuskBot * isB0  + b1DuskBot * isB1  + b2DuskBot * isB2;
        vec3 nightTop = b0NightTop * isB0 + b1NightTop * isB1 + b2NightTop * isB2;
        vec3 nightBot = b0NightBot * isB0 + b1NightBot * isB1 + b2NightBot * isB2;

        // Vertical crown-to-base gradient: sunlit/airy spire tops -> cooler grounded bases!
        float vGrad = smoothstep(0.08, 0.84, crownH + (mMacro - 0.5) * 0.16);
        vec3 colDay   = mix(dayBot, dayTop, vGrad);
        vec3 colDusk  = mix(duskBot, duskTop, pow(vGrad, 0.85));
        vec3 colNight = mix(nightBot, nightTop, vGrad);

        // Adapt night band colors harmoniously to user's active Night Fog Color / Value / Soft Moonlit!
        vec3 fogSrgb = wbLinearToSrgb(uFogColor);
        vec3 refNightFog = vec3(0.561, 0.655, 0.776); // #8fa7c6
        vec3 fogRatio = clamp(fogSrgb / max(refNightFog, vec3(0.08)), vec3(0.55), vec3(1.55));
        float fogTrack = isB0 * 0.85 + isB1 * 0.58 + isB2 * 0.32;
        colNight = clamp(colNight * mix(vec3(1.0), fogRatio, fogTrack), vec3(0.05), vec3(0.95));

        // Continuous Day -> Golden Hour / Dusk -> Starlit Night mix
        vec3 baseWashSrgb = mix(colDay, colNight, smoothstep(0.15, 0.92, t));
        float warmFactor = clamp(duskWarm * (isB0 * 0.98 + isB1 * 0.92 + isB2 * 0.74), 0.0, 1.0);
        baseWashSrgb = mix(baseWashSrgb, colDusk, warmFactor);

        // Layer Contrast Separation knob (?washLayerStep=0..1, def 0.55)
        // Gentler Band 2 daytime drop so Band 2 -> Band 1 -> Band 0 stays a silky continuous recession!
        float stepDelta = (uWashLayerStep - 0.55) * 0.42;
        float b2Drop = mix(0.025, 0.06, tNight);
        float bandLift = isB0 * (0.075 + stepDelta * 0.85) - isB2 * (b2Drop + stepDelta * 0.72);
        baseWashSrgb = clamp(baseWashSrgb + vec3(bandLift), vec3(0.04), vec3(0.98));

        // Starless live sky translucency driven by unified uLodStain (slightly richer in Daylight for soft wet-on-wet!)
        vec3 skyLin = texture2D(uSkyTex, clamp(vUv, vec2(0.001), vec2(0.999))).rgb;
        vec3 skySrgb = wbLinearToSrgb(skyLin);
        float b1StainW = mix(0.36, 0.28, tNight);
        float b2StainW = mix(0.24, 0.14, tNight);
        float stainMix = clamp((isB0 * 0.44 + isB1 * b1StainW + isB2 * b2StainW) * clamp(uLodStain, 0.0, 1.6) * 0.85, 0.0, 0.68);
        vec3 paperRef = vec3(0.95, 0.94, 0.91);
        vec3 transPig = clamp(baseWashSrgb / paperRef, vec3(0.10), vec3(1.0));
        vec3 skyStained = skySrgb * pow(transPig, vec3(mix(0.82, 1.16, isB1 * 0.5 + isB2)));
        vec3 washSrgb = mix(baseWashSrgb, skyStained, stainMix);

        // Continuous world-anchored wet-on-wet watercolor pigment pooling + gentle mid-band granulation!
        float mGran = wbFbm3(worldPos.xy * 1.95 + vec2(uBandIndex * 5.3, -3.7));
        float granMod = (mGran - 0.5) * (isB1 * 0.16 + isB2 * 0.12) * clamp(uLodMottle, 0.0, 1.5);
        washSrgb *= (1.0 - mottleVal * 0.22 - granMod);

        // Real 2K snow-on-bough highlight articulation (softer in Daytime so Band 2 never rivals the hero spruce!)
        float bandDistLod = smoothstep(uLodNear, max(uLodNear + 0.5, uLodFar), fogDepth);
        float b2SnowW = mix(mix(0.42, 0.30, bandDistLod), mix(0.72, 0.52, bandDistLod), tNight);
        float snowArtic = snowDetail * (isB2 * b2SnowW + isB1 * mix(0.14, 0.20, tNight)) * (1.0 - dissolveW.x * 0.85);
        if (snowArtic > 0.002) {
          vec3 snowLitDay   = vec3(0.896, 0.908, 0.888); // soft misty winter ivory-sage (zero harsh contrast!)
          vec3 snowLitDusk  = mix(vec3(0.805, 0.785, 0.825), vec3(0.935, 0.865, 0.795), vGrad);
          vec3 snowLitNight = mix(vec3(0.560, 0.660, 0.790), vec3(0.710, 0.790, 0.890), vGrad);
          vec3 snowCapCol = mix(mix(snowLitDay, snowLitNight, tNight), snowLitDusk, clamp(duskWarm * 0.85, 0.0, 1.0));
          washSrgb = mix(washSrgb, snowCapCol, clamp(snowArtic, 0.0, 0.76));
        }

        // Merged outer-silhouette capillary wet-edge rim + backlit golden-peach spire rim at Golden Hour!
        vec3 rimDarkMult = mix(
          mix(vec3(0.84, 0.87, 0.85), vec3(0.76, 0.71, 0.79), clamp(duskWarm * 0.8, 0.0, 1.0)),
          vec3(0.68, 0.75, 0.86),
          tNight
        );
        washSrgb = mix(washSrgb, washSrgb * rimDarkMult, clamp(rimAmt * 0.58, 0.0, 0.76));
        // Subtle warm peach backlit sky-wrap kissing upper dusk spire rims (01-dusk-2k.jpg!)
        float duskBacklitRim = clamp(
          rimSignal * smoothstep(0.32, 0.88, vGrad) * duskWarm * (isB0 * 0.72 + isB1 * 0.62 + isB2 * 0.26) * (1.0 - dissolveW.x * 0.85),
          0.0,
          0.55
        );
        washSrgb = mix(washSrgb, vec3(0.965, 0.848, 0.718), duskBacklitRim);

        // Convert to linear for unified scene fog + mist dissolution
        vec3 rgbLin = wbSrgbToLinear(washSrgb);

        // Soft inherent snowline seat + Clearing Fog dissolution (driven cleanly by uMistDissolveAmt & uLodStain!)
        float baseSeatStrength = uClearingFogMode >= 3.5
          ? clamp(0.45 + 0.35 * uMistDissolveAmt, 0.15, 0.95)
          : 0.62;
        float baseMistH = mix(1.48, 1.05, isB2) * (0.50 + 0.72 * baseSeatStrength);
        float baseUndul = (cfFbm2(vec2(worldPos.x * 0.18 + uBandIndex * 3.1, uBandZ * 0.12)) - 0.5) * 0.45;
        float baseMistW = (1.0 - smoothstep(-0.10, max(0.30, baseMistH + baseUndul), worldPos.y))
                        * baseSeatStrength * (isB0 * 0.80 + isB1 * 0.68 + isB2 * 0.56);
        vec3 baseTargetCol = evalClearingMistTargetColor(
          worldPos,
          fogDepth,
          uTreePos,
          uTwilight,
          uMoonSnowTint,
          uFogColor,
          uValleyMistColor,
          uFogDensity,
          uGroundFogMatch,
          uWarmSpillStrength,
          uTreeGroundGlow,
          uTreeGroundRadius,
          uTreeGroundFalloff,
          uTreeGroundColor
        );
        rgbLin = mix(rgbLin, baseTargetCol, clamp(baseMistW, 0.0, 0.86));

        // Active Clearing Fog integration (Valley / Dissolve / Dissolve-Ribbons!)
        if (uClearingFogMode >= 1.5 && uClearingFogMode < 2.5) {
          float vMistB = evalValleyMist(worldPos, fogDepth, uTreePos);
          rgbLin = mix(rgbLin, uValleyMistColor, vMistB * (isB0 * 0.65 + isB1 * 0.80 + isB2 * 0.90));
        } else if (uClearingFogMode >= 3.5 && dissolveW.x > 0.001) {
          rgbLin = mix(rgbLin, baseTargetCol, dissolveW.x * (isB0 * 0.75 + isB1 * 0.88 + isB2 * 0.96));
        }

        // Gentle wet-in-wet bottom alpha feather across lowest 0..0.44m so ZERO cut base edge appears!
        float baseAlphaFeather = mix(
          1.0,
          smoothstep(-0.08, 0.44, worldPos.y),
          clamp(baseSeatStrength * 0.72 + dissolveW.y * 0.45, 0.0, 0.92)
        );
        // Unified uLodKnockout toggles opaque rear knockout vs translucent watercolor layering!
        float bandMaxAlpha = mix(mix(0.68, 0.84, isB2), mix(0.94, 0.98, isB2), uLodKnockout);
        float outAlpha = clamp(alpha * bandMaxAlpha * baseAlphaFeather, 0.0, 1.0);
        if (outAlpha < 0.006) discard;

        gl_FragColor = vec4(rgbLin, outAlpha);
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    fog: false,
  });
}

export interface StratiformRibbonParams {
  opacity: number;
  driftSpeed: number;
  counterSpeed: number;
  phase: number;
}

/**
 * PART 2 Rank 1 Layer 2 — Individually Z-Sorted Ultra-Wide (10:1) Stratiform Eroded Wisp Ribbon Material
 * (?clearingFog=dissolve-ribbons, scaled by ?wispRibbons=0..2):
 *  - Anisotropic dual-UV counter-scrolling alpha-erosion (4.5x horizontally stretched FBM!)
 *  - Airy 0.09..0.18 luminous scatter opacity, zero quad edges, chromatically unified with active
 *    Day/Dusk/Night fog & Soft Moonlit (clamped <= ambient moonlit snow!), and frozen at uMistTime = 0!
 */
export function createStratiformRibbonMaterial(
  shared: SharedTwilightUniforms,
  params: StratiformRibbonParams,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMistTime: shared.uMistTime,
      uWispRibbons: shared.uWispRibbons,
      uTwilight: shared.uTwilight,
      uFogColor: shared.uFogColor,
      uPuffCoolColor: shared.uPuffCoolColor,
      uPuffWarmColor: shared.uPuffWarmColor,
      uMoonSnowTint: shared.uMoonSnowTint,
      uOpacity: { value: params.opacity },
      uDriftSpeed: { value: params.driftSpeed },
      uCounterSpeed: { value: params.counterSpeed },
      uPhase: { value: params.phase },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uMistTime;
      uniform float uWispRibbons;
      uniform float uTwilight;
      uniform vec3 uFogColor;
      uniform vec3 uPuffCoolColor;
      uniform vec3 uPuffWarmColor;
      uniform vec3 uMoonSnowTint;
      uniform float uOpacity;
      uniform float uDriftSpeed;
      uniform float uCounterSpeed;
      uniform float uPhase;
      varying vec2 vUv;

      float srHash(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * 0.1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }

      float srNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
        float a = srHash(i);
        float b = srHash(i + vec2(1.0, 0.0));
        float c = srHash(i + vec2(0.0, 1.0));
        float d = srHash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }

      float srFbm3(vec2 p) {
        float v = 0.0;
        float a = 0.54;
        mat2 rot = mat2(0.84, -0.54, 0.54, 0.84);
        for (int i = 0; i < 3; i++) {
          v += a * srNoise(p);
          p = rot * p * 2.05 + vec2(11.7, 5.9);
          a *= 0.48;
        }
        return v;
      }

      void main() {
        if (uWispRibbons <= 0.001) discard;
        // Wide 4-side zero-border safety envelope so ribbon quad boundaries are 100% invisible!
        float envX = smoothstep(0.0, 0.22, vUv.x) * smoothstep(1.0, 0.78, vUv.x);
        float envY = smoothstep(0.0, 0.30, vUv.y) * smoothstep(1.0, 0.70, vUv.y);
        float env = envX * envY;
        if (env < 0.002) discard;

        // Anisotropic 4.5x horizontally stretched dual-UV counter-scrolling stratiform erosion!
        float t = uMistTime;
        vec2 uvA = vec2(vUv.x * 2.6 - t * uDriftSpeed, vUv.y * 11.7) + vec2(uPhase, uPhase * 0.41);
        vec2 uvB = vec2(vUv.x * 4.4 + t * uCounterSpeed, vUv.y * 19.8) + vec2(uPhase * 1.7 + 3.1, 2.4);
        float streakA = srFbm3(uvA);
        float streakB = srFbm3(uvB + vec2((streakA - 0.5) * 0.65, (streakA - 0.5) * 0.35));

        // Soft undulating horizontal mist filament eroded organically into wispy gossamer strands
        float coreBand = exp(-pow((vUv.y - (0.46 + (streakA - 0.5) * 0.22)) / 0.27, 2.0));
        float erosion = smoothstep(0.22, 0.68, streakA * 0.58 + streakB * 0.42);
        float alpha = clamp(coreBand * erosion * env * uOpacity * uWispRibbons, 0.0, 0.50);
        if (alpha < 0.004) discard;

        vec3 col = mix(uPuffCoolColor, uPuffWarmColor, smoothstep(0.16, 0.82, vUv.y));
        col = mix(uFogColor, col, 0.54);

        // Strict dusk/night luminance cap <= ambient moonlit snow (zero glowing smoke stripes!)
        if (uTwilight > 0.05) {
          vec3 ambientSnowLin = vec3(0.89, 0.89, 0.86) * mix(vec3(1.0), uMoonSnowTint, uTwilight);
          float snowLum = dot(ambientSnowLin, vec3(0.2126, 0.7152, 0.0722));
          float fogLum = dot(uFogColor, vec3(0.2126, 0.7152, 0.0722));
          float ceilLum = mix(max(snowLum, fogLum) * 1.04, min(snowLum * 0.96, max(fogLum * 1.12, snowLum * 0.74)), smoothstep(0.18, 0.75, uTwilight));
          float curLum = dot(col, vec3(0.2126, 0.7152, 0.0722));
          if (curLum > ceilLum && curLum > 0.001) {
            col *= (ceilLum / curLum);
          }
        }

        gl_FragColor = vec4(col, alpha);
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    fog: false,
    side: THREE.DoubleSide,
  });
}

/**
 * Batched InstancedMesh camera-facing billboard shader for Hero Tree fairy lights
 * (replaces 86 individual THREE.Sprite draw calls with 2 draw calls: 1 halo batch + 1 core batch!).
 *  - aBulbPosScale: xyz = local position inside HeroLights group, w = world billboard size
 *  - aBulbMeta:     x = opacity [0..1], y = horizontal atlas tile slot [0..uAtlasCount-1]
 */
export function createFairyLightInstancedMaterial(
  map: THREE.Texture,
  opts: {
    atlasCount: number;
    additive?: boolean;
  },
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: map },
      uAtlasCount: { value: Math.max(1, opts.atlasCount) },
    },
    vertexShader: /* glsl */ `
      attribute vec4 aBulbPosScale;
      attribute vec2 aBulbMeta;
      varying vec2 vUv;
      varying float vOpacity;
      varying float vTexSlot;

      void main() {
        vUv = uv;
        vOpacity = aBulbMeta.x;
        vTexSlot = aBulbMeta.y;
        vec4 mvPos = modelViewMatrix * vec4(aBulbPosScale.xyz, 1.0);
        // Exact THREE.Sprite camera-aligned screen-facing billboard offset (PlaneGeometry(1,1) -> [-0.5,+0.5])
        mvPos.xy += position.xy * aBulbPosScale.w;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform float uAtlasCount;
      varying vec2 vUv;
      varying float vOpacity;
      varying float vTexSlot;

      void main() {
        if (vOpacity <= 0.001) discard;
        vec2 sampleUv = uAtlasCount > 1.5
          ? vec2((vTexSlot + clamp(vUv.x, 0.01, 0.99)) / uAtlasCount, vUv.y)
          : vUv;
        vec4 tex = texture2D(uMap, sampleUv);
        float outA = tex.a * vOpacity;
        if (outA <= 0.002) discard;
        gl_FragColor = vec4(tex.rgb, outA);
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    blending: opts.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    depthTest: false,
    depthWrite: false,
    fog: false,
  });
}
