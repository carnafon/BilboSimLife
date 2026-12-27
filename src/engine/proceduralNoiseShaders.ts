import * as THREE from 'three';

/**
 * Shared live uniforms updated once per frame in EnvironmentBuilder.update().
 * Every patched GPU shader holds direct references to these uniform objects,
 * so updating 7 scalar/vec3 values updates the entire city with 0 GC allocations.
 */
export interface ProceduralNoiseUniforms {
  uBilboTime: { value: number };
  uBilboRain: { value: number };
  uBilboNight: { value: number };
  uBilboDusk: { value: number };
  uBilboAutumn: { value: number };
  uBilboWinter: { value: number };
  uBilboSunDir: { value: THREE.Vector3 };
}

export function createProceduralNoiseUniforms(): ProceduralNoiseUniforms {
  return {
    uBilboTime: { value: 0 },
    uBilboRain: { value: 0 },
    uBilboNight: { value: 0 },
    uBilboDusk: { value: 0 },
    uBilboAutumn: { value: 0 },
    uBilboWinter: { value: 0 },
    uBilboSunDir: { value: new THREE.Vector3(0.4, 0.8, -0.3).normalize() },
  };
}

/**
 * Self-contained GLSL ES 1.00 / 3.00 procedural noise library (zero texture lookups,
 * all symbols prefixed with `bn_` to guarantee zero collisions with Three.js chunks):
 * - 2D Simplex gradient noise (`bn_snoise2`)
 * - 3D Simplex gradient noise (`bn_snoise3`)
 * - 2D Worley / Voronoi cellular noise (`bn_voronoi2` -> vec2(F1, F2 - F1))
 * - Multi-octave rotated FBM (`bn_fbm2`, `bn_fbm3`) & ridged multifractal (`bn_ridgedFbm2`)
 * - Animated Voronoi concentric raindrop impact rings (`bn_rainRipples`)
 */
const GLSL_NOISE_LIB = /* glsl */ `
vec3 bn_mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec2 bn_mod289(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 bn_mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec3 bn_permute(vec3 x) { return bn_mod289(((x * 34.0) + 1.0) * x); }
vec4 bn_permute(vec4 x) { return bn_mod289(((x * 34.0) + 1.0) * x); }
vec4 bn_taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

// 2D Simplex Noise [-1.0, 1.0]
float bn_snoise2(vec2 v) {
  const vec4 C = vec4(
    0.211324865405187,
    0.366025403784439,
    -0.577350269189626,
    0.024390243902439
  );
  vec2 i  = floor(v + dot(v, C.yy));
  vec2 x0 = v - i + dot(i, C.xx);
  vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  vec4 x12 = x0.xyxy + C.xxzz;
  x12.xy -= i1;
  i = bn_mod289(i);
  vec3 p = bn_permute(bn_permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
  vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
  m = m * m;
  m = m * m;
  vec3 x = 2.0 * fract(p * C.www) - 1.0;
  vec3 h = abs(x) - 0.5;
  vec3 ox = floor(x + 0.5);
  vec3 a0 = x - ox;
  m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
  vec3 g;
  g.x  = a0.x  * x0.x  + h.x  * x0.y;
  g.yz = a0.yz * x12.xz + h.yz * x12.yw;
  return 130.0 * dot(m, g);
}

// 3D Simplex Noise [-1.0, 1.0]
float bn_snoise3(vec3 v) {
  const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
  vec3 i  = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;
  i = bn_mod289(i);
  vec4 p = bn_permute(
    bn_permute(
      bn_permute(i.z + vec4(0.0, i1.z, i2.z, 1.0))
      + i.y + vec4(0.0, i1.y, i2.y, 1.0)
    ) + i.x + vec4(0.0, i1.x, i2.x, 1.0)
  );
  float n_ = 0.142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;
  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);
  vec4 norm = bn_taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  p0 *= norm.x;
  p1 *= norm.y;
  p2 *= norm.z;
  p3 *= norm.w;
  vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}

// Fast 2D -> 2D hash for Voronoi feature points
vec2 bn_hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

// 2D Worley / Voronoi Cellular Noise -> returns vec2(F1, F2 - F1)
vec2 bn_voronoi2(vec2 x) {
  vec2 n = floor(x);
  vec2 f = fract(x);
  float d1 = 8.0;
  float d2 = 8.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 o = bn_hash22(n + g);
      vec2 r = g + (0.12 + 0.76 * o) - f;
      float d = dot(r, r);
      if (d < d1) {
        d2 = d1;
        d1 = d;
      } else if (d < d2) {
        d2 = d;
      }
    }
  }
  float f1 = sqrt(d1);
  float f2 = sqrt(d2);
  return vec2(f1, f2 - f1);
}

// 3-octave rotated 2D Simplex FBM mapped to [0.0, 1.0]
float bn_fbm2(vec2 p) {
  const mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  float v = 0.0;
  float a = 0.54;
  for (int i = 0; i < 3; i++) {
    v += a * bn_snoise2(p);
    p = rot * p * 2.03 + vec2(17.1, 31.7);
    a *= 0.48;
  }
  return clamp(v * 0.55 + 0.5, 0.0, 1.0);
}

// 3-octave 3D Simplex FBM mapped to [0.0, 1.0]
float bn_fbm3(vec3 p) {
  float v = 0.0;
  float a = 0.54;
  for (int i = 0; i < 3; i++) {
    v += a * bn_snoise3(p);
    p = p * 2.02 + vec3(13.7, 29.3, 41.1);
    a *= 0.48;
  }
  return clamp(v * 0.55 + 0.5, 0.0, 1.0);
}

// 3-octave Ridged Multifractal Simplex FBM [0.0, 1.0] for geological cliff strata
float bn_ridgedFbm2(vec2 p) {
  const mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  float v = 0.0;
  float a = 0.56;
  for (int i = 0; i < 3; i++) {
    float r = 1.0 - abs(bn_snoise2(p));
    v += a * r * r;
    p = rot * p * 2.12 + vec2(9.2, 23.4);
    a *= 0.48;
  }
  return clamp(v, 0.0, 1.0);
}

// Expanding Voronoi concentric raindrop impact rings [0.0, 1.0]
float bn_rainRipples(vec2 p, float t) {
  vec2 n = floor(p);
  vec2 f = fract(p);
  float acc = 0.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 h = bn_hash22(n + g);
      float phase = fract(t * (0.72 + h.x * 0.48) + h.y);
      vec2 center = g + 0.18 + 0.64 * bn_hash22(n + g + vec2(floor(t * (0.72 + h.x * 0.48) + h.y) * 1.37));
      float d = length(center - f);
      float radius = phase * 0.68;
      float ring1 = smoothstep(0.055, 0.0, abs(d - radius));
      float ring2 = smoothstep(0.045, 0.0, abs(d - radius * 0.62)) * 0.55;
      float fade = (1.0 - phase) * (1.0 - phase) * smoothstep(0.0, 0.08, phase);
      acc += (ring1 + ring2) * fade;
    }
  }
  return clamp(acc, 0.0, 1.0);
}
`;

const WORLD_POS_VERT_DECL = /* glsl */ `
#include <common>
varying vec3 vNoiseWorldPos;
varying vec3 vNoiseWorldNormal;
`;

const WORLD_POS_VERT_BODY = /* glsl */ `
#include <project_vertex>
vec4 bilboWorldPos = vec4( transformed, 1.0 );
vec3 bilboWorldNorm = objectNormal;
#ifdef USE_INSTANCING
  bilboWorldPos = instanceMatrix * bilboWorldPos;
  bilboWorldNorm = mat3( instanceMatrix ) * bilboWorldNorm;
#endif
bilboWorldPos = modelMatrix * bilboWorldPos;
vNoiseWorldPos = bilboWorldPos.xyz;
vNoiseWorldNormal = normalize( mat3( modelMatrix ) * bilboWorldNorm );
`;

const SHARED_FRAG_UNIFORMS = /* glsl */ `
uniform float uBilboTime;
uniform float uBilboRain;
uniform float uBilboNight;
uniform float uBilboDusk;
uniform float uBilboAutumn;
uniform float uBilboWinter;
uniform vec3 uBilboSunDir;
varying vec3 vNoiseWorldPos;
varying vec3 vNoiseWorldNormal;
`;

function bindSharedUniforms(
  shader: THREE.WebGLProgramParametersWithUniforms,
  uniforms: ProceduralNoiseUniforms,
) {
  shader.uniforms.uBilboTime = uniforms.uBilboTime;
  shader.uniforms.uBilboRain = uniforms.uBilboRain;
  shader.uniforms.uBilboNight = uniforms.uBilboNight;
  shader.uniforms.uBilboDusk = uniforms.uBilboDusk;
  shader.uniforms.uBilboAutumn = uniforms.uBilboAutumn;
  shader.uniforms.uBilboWinter = uniforms.uBilboWinter;
  shader.uniforms.uBilboSunDir = uniforms.uBilboSunDir;
}

/**
 * 1) ANTI-TILING GRASS & BASQUE MEADOW GPU SHADER
 * Eliminates visible UV repetition across the valley floor using world-space
 * domain-warped Simplex FBM + Voronoi clover clusters, wet rain hollows,
 * autumn fallen-leaf patches, and winter frost snowdrifts.
 */
export function patchGrassShader(
  mat: THREE.MeshStandardMaterial,
  uniforms: ProceduralNoiseUniforms,
) {
  mat.customProgramCacheKey = () => 'bilbo_grass_noise_v1';
  mat.onBeforeCompile = (shader) => {
    bindSharedUniforms(shader, uniforms);

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', WORLD_POS_VERT_DECL)
      .replace('#include <project_vertex>', WORLD_POS_VERT_BODY);

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\n${SHARED_FRAG_UNIFORMS}\n${GLSL_NOISE_LIB}`,
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `
        #include <color_fragment>
        vec2 gWp = vNoiseWorldPos.xz;
        // Domain-warped macro Simplex FBM breaks up any UV tiling completely
        vec2 gWarp = vec2(
          bn_snoise2(gWp * 0.026 + vec2(3.1, 7.4)),
          bn_snoise2(gWp * 0.026 + vec2(19.3, 11.8))
        ) * 5.2;
        float gMacro = bn_fbm2((gWp + gWarp) * 0.044);
        float gMed = bn_fbm2(gWp * 0.19 + gWarp * 0.15);
        vec2 gVor = bn_voronoi2(gWp * 0.28);

        // Natural Atlantic Basque meadow palette: lush emerald, sunlit warm grass & shaded clover hollows
        vec3 lushTone = vec3(0.82, 0.98, 0.78);
        vec3 sunTone = vec3(1.13, 1.08, 0.84);
        vec3 mossTone = vec3(0.74, 0.85, 0.71);
        vec3 meadowMod = mix(mossTone, lushTone, smoothstep(0.24, 0.62, gMacro));
        meadowMod = mix(meadowMod, sunTone, smoothstep(0.56, 0.88, gMacro) * 0.72);
        // Subtle Voronoi grass/clover tuft contrast
        meadowMod *= (0.92 + 0.15 * gMed) * (0.95 + 0.09 * smoothstep(0.12, 0.55, gVor.y));

        // Gentle riverfront damp lushness near La Ría banks
        float riverProx = 1.0 - smoothstep(7.0, 18.0, abs(gWp.y - 8.0));
        meadowMod *= mix(vec3(1.0), vec3(0.91, 0.97, 0.90), riverProx * 0.45);
        diffuseColor.rgb *= meadowMod;

        // Autumn organic ochre/russet fallen-leaf mottling (Linear PBR space)
        if (uBilboAutumn > 0.01) {
          float leafPatch = smoothstep(0.42, 0.76, bn_fbm2((gWp + gWarp * 0.5) * 0.095));
          vec3 autumnLeaf = mix(vec3(0.24, 0.11, 0.025), vec3(0.36, 0.18, 0.04), gVor.x);
          diffuseColor.rgb = mix(diffuseColor.rgb, autumnLeaf, leafPatch * 0.54 * uBilboAutumn);
        }

        // Winter organic snowdrift frost blanket (Linear PBR space — crisp without bloom blow-out)
        if (uBilboWinter > 0.01) {
          float drift = smoothstep(0.34, 0.74, gMacro * 0.65 + gMed * 0.35);
          vec3 snowDrift = vec3(0.56, 0.64, 0.74);
          diffuseColor.rgb = mix(diffuseColor.rgb, snowDrift, drift * 0.78 * uBilboWinter);
        }

        // Rain damp darkening inside Voronoi/FBM meadow depressions
        float gPuddle = 0.0;
        if (uBilboRain > 0.05) {
          gPuddle = smoothstep(0.56, 0.80, 1.0 - gMacro * 0.62 - gVor.x * 0.38) * uBilboRain;
          diffuseColor.rgb *= mix(1.0, 0.76, gPuddle * 0.65 + uBilboRain * 0.14);
        }
        `,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        /* glsl */ `
        #include <roughnessmap_fragment>
        if (uBilboRain > 0.05) {
          roughnessFactor = mix(roughnessFactor, 0.24, gPuddle * 0.85);
        }
        if (uBilboWinter > 0.01) {
          roughnessFactor = mix(roughnessFactor, 0.58, uBilboWinter * 0.35);
        }
        `,
      );
  };
  mat.needsUpdate = true;
}

export interface ArchNoiseOptions {
  key: string;
  /** Subtle 3D world-space tonal weathering strength (0.06..0.22) */
  weatherStrength: number;
  /** Ground-contact moisture / moss plinth darkening below y < 0.95m (0..0.32) */
  groundDamp: number;
  /** Upward-facing Voronoi rain puddle strength (0..1.0; highest on asphalt & cobble) */
  puddleStrength: number;
  /** Optional winter snow/frost dusting on upward-facing roofs (0..0.8) */
  roofFrost?: number;
  /** 3D noise spatial frequency (default 0.24) */
  scale?: number;
}

/**
 * 2) ANTI-TILING ARCHITECTURAL WEATHERING & RAIN PUDDLES GPU SHADER
 * Uses 3D world coordinates so limestone, brick, plaster, concrete, roofs,
 * asphalt avenues and cobblestone quays never exhibit repeating patterns,
 * gain realistic ground-contact humidity, winter roof frost, and Voronoi wet puddles in rain.
 */
export function patchArchitectureShader(
  mat: THREE.MeshStandardMaterial,
  uniforms: ProceduralNoiseUniforms,
  opts: ArchNoiseOptions,
) {
  const scale = (opts.scale ?? 0.24).toFixed(4);
  const weatherStr = opts.weatherStrength.toFixed(4);
  const hasGroundDamp = opts.groundDamp > 0.001;
  const hasPuddles = opts.puddleStrength > 0.001;
  const hasRoofFrost = (opts.roofFrost ?? 0) > 0.001;

  const groundDampChunk = hasGroundDamp
    ? /* glsl */ `
        // Ground-contact damp plinth & subtle Atlantic moss right above street level
        float dampHeight = 0.35 + aFbm * 0.72;
        float dampMask = (1.0 - smoothstep(0.02, dampHeight, aWp.y)) * smoothstep(-0.35, 0.04, aWp.y) * (1.0 - aUp * 0.8);
        vec3 dampTint = vec3(0.76, 0.80, 0.74);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * dampTint, dampMask * ${opts.groundDamp.toFixed(4)});
      `
    : '';

  const roofFrostChunk = hasRoofFrost
    ? /* glsl */ `
        // Winter frost & snow patches on sloped roofs
        float aSnowMask = 0.0;
        if (uBilboWinter > 0.01) {
          float roofUp = smoothstep(0.32, 0.72, vNoiseWorldNormal.y);
          float frostNoise = bn_fbm2(aWp.xz * 0.22 + vec2(4.2, 9.1));
          aSnowMask = roofUp * smoothstep(0.36, 0.74, frostNoise) * uBilboWinter * ${(opts.roofFrost ?? 0).toFixed(4)};
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.58, 0.66, 0.74), aSnowMask);
        }
      `
    : '';

  const puddleChunk = hasPuddles
    ? /* glsl */ `
        // Voronoi rainwater puddles + expanding raindrop micro-glints on roads & cobblestone quays
        float aPuddle = 0.0;
        if (uBilboRain > 0.05) {
          float pMacro = bn_fbm2(aWp.xz * 0.16 + vec2(11.3, 5.7));
          vec2 pCell = bn_voronoi2(aWp.xz * 0.32);
          float pField = pMacro * 0.62 + (1.0 - pCell.x) * 0.38;
          aPuddle = aUp * smoothstep(0.56, 0.74, pField) * uBilboRain * ${opts.puddleStrength.toFixed(4)};
          diffuseColor.rgb *= mix(1.0, 0.64, aPuddle);
          if (aPuddle > 0.25 && uBilboRain > 0.45) {
            float pRipple = bn_rainRipples(aWp.xz * 1.15, uBilboTime * 1.1);
            diffuseColor.rgb += vec3(0.07, 0.09, 0.12) * pRipple * aPuddle * (1.0 - uBilboNight * 0.55);
          }
        }
      `
    : '';

  const roughPuddleChunk = hasPuddles
    ? /* glsl */ `
        if (aPuddle > 0.001) {
          roughnessFactor = mix(roughnessFactor, 0.06, aPuddle);
        }
      `
    : '';

  const roughSnowChunk = hasRoofFrost
    ? /* glsl */ `
        if (aSnowMask > 0.01) {
          roughnessFactor = mix(roughnessFactor, 0.68, aSnowMask);
        }
      `
    : '';

  mat.customProgramCacheKey = () => `bilbo_arch_${opts.key}_v1`;
  mat.onBeforeCompile = (shader) => {
    bindSharedUniforms(shader, uniforms);

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', WORLD_POS_VERT_DECL)
      .replace('#include <project_vertex>', WORLD_POS_VERT_BODY);

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\n${SHARED_FRAG_UNIFORMS}\n${GLSL_NOISE_LIB}`,
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `
        #include <color_fragment>
        vec3 aWp = vNoiseWorldPos;
        float aUp = smoothstep(0.62, 0.92, vNoiseWorldNormal.y);
        float aFbm = bn_fbm3(aWp * ${scale});
        vec2 aVor = bn_voronoi2(aWp.xz * 0.28 + vec2(aWp.y * 0.22, -aWp.y * 0.17));

        // Seamless 3D tonal variation eliminates repetitive wall/road tiling
        float tonal = (aFbm - 0.5) * 2.0 * ${weatherStr};
        float microGrain = (aVor.y - 0.35) * 0.32 * ${weatherStr};
        diffuseColor.rgb *= (1.0 + tonal + microGrain);
        ${groundDampChunk}
        ${roofFrostChunk}
        ${puddleChunk}
        `,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        /* glsl */ `
        #include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor + (0.5 - aFbm) * 0.14 * ${weatherStr} * 3.0, 0.05, 1.0);
        ${roughPuddleChunk}
        ${roughSnowChunk}
        `,
      );
  };
  mat.needsUpdate = true;
}

/**
 * 3) BASQUE HILLS CLIFF STRATA, FOREST BIOME & WINTER SNOWCAPS GPU SHADER
 * Transforms smooth vertex-colored valley mountains (Monte Artxanda & Pagasarri)
 * into multi-biome terrain with ridged multifractal limestone cliff faces,
 * organic woodland/heather patches, autumn russet hillsides and altitude snowcaps.
 */
export function patchHillsShader(
  mat: THREE.MeshStandardMaterial,
  uniforms: ProceduralNoiseUniforms,
) {
  mat.customProgramCacheKey = () => 'bilbo_hills_noise_v1';
  mat.onBeforeCompile = (shader) => {
    bindSharedUniforms(shader, uniforms);

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', WORLD_POS_VERT_DECL)
      .replace('#include <project_vertex>', WORLD_POS_VERT_BODY);

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\n${SHARED_FRAG_UNIFORMS}\n${GLSL_NOISE_LIB}`,
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `
        #include <color_fragment>
        vec3 hWp = vNoiseWorldPos;
        float hSlope = 1.0 - clamp(vNoiseWorldNormal.y, 0.0, 1.0);

        // Domain-warped hillside meadow & deep forest grove patches
        vec2 hWarp = vec2(bn_snoise2(hWp.xz * 0.015), bn_snoise2(hWp.xz * 0.015 + vec2(14.0, 29.0))) * 12.0;
        float hBiome = bn_fbm2((hWp.xz + hWarp) * 0.022);
        float hDetail = bn_fbm2(hWp.xz * 0.095);
        vec3 forestDark = vec3(0.74, 0.86, 0.72);
        vec3 meadowSun = vec3(1.16, 1.12, 0.88);
        diffuseColor.rgb *= mix(forestDark, meadowSun, smoothstep(0.25, 0.78, hBiome)) * (0.86 + 0.28 * hDetail);

        // Autumn russet/golden Basque oak hillsides (Linear PBR space)
        if (uBilboAutumn > 0.01) {
          float autPatch = smoothstep(0.32, 0.74, hBiome * 0.7 + hDetail * 0.3);
          vec3 autCol = mix(vec3(0.20, 0.095, 0.025), vec3(0.32, 0.14, 0.03), hDetail);
          diffuseColor.rgb = mix(diffuseColor.rgb, autCol, autPatch * 0.62 * uBilboAutumn);
        }

        // Ridged multifractal + Voronoi Cantabrian limestone cliff strata on steeper slopes (Linear PBR)
        float ridged = bn_ridgedFbm2(hWp.xz * 0.048);
        vec2 rockVor = bn_voronoi2(hWp.xz * 0.11 + vec2(0.0, hWp.y * 0.14));
        float strataBand = 0.5 + 0.5 * sin(hWp.y * 0.78 + ridged * 4.2);
        float rockMask = smoothstep(0.14, 0.36, hSlope + (ridged - 0.48) * 0.12);
        vec3 cliffLight = vec3(0.17, 0.18, 0.16);
        vec3 cliffDark = vec3(0.065, 0.075, 0.072);
        vec3 cliffCol = mix(cliffDark, cliffLight, clamp(strataBand * 0.55 + rockVor.y * 0.45, 0.0, 1.0));
        diffuseColor.rgb = mix(diffuseColor.rgb, cliffCol, rockMask * 0.84);

        // Altitude & slope-aware winter snowcaps on Pagasarri & Artxanda peaks (Linear PBR)
        float hSnowMask = 0.0;
        if (uBilboWinter > 0.01) {
          float snowLine = 11.5 + (hBiome - 0.5) * 10.0 + (hDetail - 0.5) * 4.0;
          float altSnow = smoothstep(snowLine, snowLine + 9.0, hWp.y);
          float ledgeRetention = 1.0 - smoothstep(0.26, 0.50, hSlope);
          hSnowMask = altSnow * ledgeRetention * uBilboWinter;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.60, 0.68, 0.76), hSnowMask * 0.90);
        }
        `,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        /* glsl */ `
        #include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.78, rockMask * 0.5);
        if (hSnowMask > 0.01) {
          roughnessFactor = mix(roughnessFactor, 0.55, hSnowMask);
        }
        `,
      );
  };
  mat.needsUpdate = true;
}

/**
 * 4) ANIMATED 3D VOLUMETRIC-STYLE GPU NOISE CLOUDS
 * Adds continuous 3D Simplex FBM billowing internal density, soft edge feathering,
 * and directional sunlit silver-lining / golden-hour backlit scattering.
 */
export function patchCloudShader(
  mat: THREE.MeshStandardMaterial,
  uniforms: ProceduralNoiseUniforms,
) {
  mat.customProgramCacheKey = () => 'bilbo_clouds_noise_v1';
  mat.onBeforeCompile = (shader) => {
    bindSharedUniforms(shader, uniforms);

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', WORLD_POS_VERT_DECL)
      .replace('#include <project_vertex>', WORLD_POS_VERT_BODY);

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\n${SHARED_FRAG_UNIFORMS}\n${GLSL_NOISE_LIB}`,
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `
        #include <color_fragment>
        vec3 cNorm = normalize(vNoiseWorldNormal);
        vec3 cSamplePos = vNoiseWorldPos * 0.088 - vec3(uBilboTime * 0.055, uBilboTime * 0.014, uBilboTime * 0.018);
        float cBillow = bn_fbm3(cSamplePos);
        float cFine = bn_snoise3(cSamplePos * 2.1 + vec3(7.3)) * 0.5 + 0.5;
        float cDensity = clamp(cBillow * 0.72 + cFine * 0.28, 0.0, 1.0);

        // Soft Atlantic cloud belly shading vs bright sunlit upper billows
        float topLight = smoothstep(-0.45, 0.85, cNorm.y * 0.65 + dot(cNorm, normalize(uBilboSunDir)) * 0.35);
        vec3 bellyTint = mix(vec3(0.68, 0.74, 0.82), vec3(0.46, 0.52, 0.60), uBilboRain);
        vec3 crownTint = mix(vec3(1.04, 1.03, 1.01), vec3(1.18, 0.82, 0.60), uBilboDusk * 0.85);
        diffuseColor.rgb *= mix(bellyTint, crownTint, clamp(topLight * 0.72 + cDensity * 0.35, 0.0, 1.0));

        // Soft volumetric wisp modulation on alpha
        diffuseColor.a *= smoothstep(0.14, 0.62, cDensity + 0.28);
        `,
      )
      .replace(
        '#include <emissivemap_fragment>',
        /* glsl */ `
        #include <emissivemap_fragment>
        vec3 cViewDir = normalize(vViewPosition);
        // Grazing Fresnel silver-lining & warm golden-hour forward scattering
        float cRim = pow(1.0 - abs(dot(normalize(normal), cViewDir)), 2.2);
        float cSunAlign = max(0.0, dot(normalize(vNoiseWorldNormal), normalize(uBilboSunDir)));
        vec3 rimGlowCol = mix(vec3(0.48, 0.54, 0.62), vec3(0.95, 0.52, 0.26), uBilboDusk);
        float dayLit = (1.0 - uBilboNight * 0.92) * (1.0 - uBilboRain * 0.65);
        totalEmissiveRadiance += rimGlowCol * (cRim * 0.38 + cSunAlign * 0.14) * cDensity * dayLit;
        `,
      );
  };
  mat.needsUpdate = true;
}

/**
 * 5) LA RÍA DEL NERVIÓN WATER SHADER ENHANCEMENT (WORLEY SPARKLE, SHORELINE FOAM & RAIN RIPPLES)
 * Patches Three.js Water's ShaderMaterial cleanly in GPU space:
 * - Animated downstream Worley ripples & sunlit water caustics
 * - Organic FBM + Voronoi lapping foam along North quay (z ≈ 2.2), South quay (z ≈ 13.8),
 *   and East Industrial Bridge stone piers (x ≈ 28, z ≈ 3.8 & 12.2)
 * - Live expanding concentric Voronoi raindrop impact rings when uBilboRain > 0.15
 */
export function patchWaterShader(
  waterMat: THREE.ShaderMaterial,
  uniforms: ProceduralNoiseUniforms,
) {
  waterMat.uniforms.uBilboTime = uniforms.uBilboTime;
  waterMat.uniforms.uBilboRain = uniforms.uBilboRain;
  waterMat.uniforms.uBilboNight = uniforms.uBilboNight;
  waterMat.uniforms.uBilboDusk = uniforms.uBilboDusk;

  const waterInjectDecl = /* glsl */ `
uniform float uBilboTime;
uniform float uBilboRain;
uniform float uBilboNight;
uniform float uBilboDusk;
${GLSL_NOISE_LIB}
void main() {
`;

  const waterInjectEffect = /* glsl */ `
  vec2 wPos = worldPosition.xz;

  // 1) Downstream-drifting Worley / Voronoi micro-caustics & depth currents
  vec2 flow1 = wPos * 0.44 + vec2(uBilboTime * 0.36, sin(uBilboTime * 0.4 + wPos.x * 0.1) * 0.18);
  vec2 flow2 = wPos * 0.72 + vec2(uBilboTime * 0.22, -uBilboTime * 0.14);
  vec2 wVor1 = bn_voronoi2(flow1);
  vec2 wVor2 = bn_voronoi2(flow2);
  float causticWeb = smoothstep(0.14, 0.0, wVor1.y) * 0.55 + smoothstep(0.12, 0.0, wVor2.y) * 0.45;
  float sparkleSun = pow(max(0.0, dot(eyeDirection, reflect(-sunDirection, surfaceNormal))), 26.0);
  float dayCalm = (1.0 - uBilboNight * 0.84) * (1.0 - uBilboRain * 0.65);

  // Subtle deep Atlantic estuary water grounding + sunlit Worley glint (Linear HDR space)
  float currentFbm = bn_fbm2(wPos * 0.14 + vec2(uBilboTime * 0.16, 0.0));
  // Ground overly bright planar mirror tint slightly into deep Nervión estuary teal
  albedo = mix(albedo, waterColor * (0.45 + 0.35 * currentFbm), 0.24);
  albedo *= mix(vec3(0.92, 0.97, 1.0), vec3(1.04, 1.03, 0.99), currentFbm);
  albedo += sunColor * causticWeb * (0.022 + sparkleSun * 0.24) * dayCalm;

  // 2) Delicate wispy Voronoi-laced shoreline foam along North Quay (z = 2.2), South Quay (z = 13.8) & East Bridge piers
  float foamNoise = bn_fbm2(wPos * 0.78 + vec2(uBilboTime * 0.32, uBilboTime * 0.08));
  float lapWave = sin(uBilboTime * 2.1 + wPos.x * 0.55 + foamNoise * 3.8) * 0.12;
  float distNorth = abs(wPos.y - 2.22);
  float distSouth = abs(wPos.y - 13.78);
  float bankDist = min(distNorth, distSouth);
  float bankBand = 1.0 - smoothstep(0.03, 0.44 + lapWave + foamNoise * 0.24, bankDist);

  // East Bridge stone piers dipping into La Ría at x = 28, z = 3.8 & 12.2
  vec2 pierRelA = (wPos - vec2(28.0, 3.8)) / vec2(3.25, 1.05);
  vec2 pierRelB = (wPos - vec2(28.0, 12.2)) / vec2(3.25, 1.05);
  float pierDist = min(length(pierRelA), length(pierRelB));
  float pierBand = 1.0 - smoothstep(0.88, 1.32 + foamNoise * 0.22, pierDist);

  float foamLace = pow(smoothstep(0.18, 0.62, wVor2.x * 0.55 + foamNoise * 0.55), 1.65);
  float foamMask = clamp(max(bankBand, pierBand * 0.85) * foamLace, 0.0, 1.0);
  // Proper Linear RGB foam luminance (no neon bloom glow!)
  vec3 foamColor = mix(vec3(0.36, 0.42, 0.46), vec3(0.09, 0.13, 0.19), uBilboNight);
  foamColor = mix(foamColor, vec3(0.42, 0.32, 0.26), uBilboDusk * 0.52);
  albedo = mix(albedo, foamColor, foamMask * 0.42);

  // 3) Live expanding Voronoi concentric raindrop impact rings during rain!
  if (uBilboRain > 0.15) {
    float rLayer1 = bn_rainRipples(wPos * 0.78, uBilboTime * 1.12);
    float rLayer2 = bn_rainRipples(wPos * 1.32 + vec2(23.7, 41.2), uBilboTime * 1.38 + 0.5);
    float rings = clamp(rLayer1 * 0.68 + rLayer2 * 0.52, 0.0, 1.0) * smoothstep(0.15, 0.85, uBilboRain);
    float distFade = 1.0 - smoothstep(35.0, 115.0, distance);
    vec3 rippleCol = mix(vec3(0.28, 0.36, 0.44), vec3(0.09, 0.13, 0.20), uBilboNight);
    albedo = mix(albedo, rippleCol, rings * distFade * 0.48);
  }

  vec3 outgoingLight = albedo;
`;

  if (
    waterMat.fragmentShader.includes('void main() {') &&
    waterMat.fragmentShader.includes('vec3 outgoingLight = albedo;')
  ) {
    waterMat.fragmentShader = waterMat.fragmentShader
      .replace('void main() {', waterInjectDecl)
      .replace('vec3 outgoingLight = albedo;', waterInjectEffect);
    waterMat.needsUpdate = true;
  }
}
