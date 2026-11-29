import * as THREE from 'three';

const FOLD_DISPLACEMENT_GLSL = /* glsl */ `
  // Smooth organic 3D wave folding function calibrated to produce sweeping
  // inward caustic ribbon folds inside a crisp circular orb perimeter.
  vec3 computeOrbFoldOffset(vec3 dir, float t, vec2 pointer) {
    vec3 p = dir;
    p.x += pointer.x * 0.22;
    p.y += pointer.y * 0.22;
    p = normalize(p);

    float w1 = sin(p.x * 2.4 + p.y * 1.85 + t * 0.34) * cos(p.z * 2.2 - t * 0.26);
    float w2 = sin(p.y * 3.6 - p.z * 2.7 + t * 0.42) * cos(p.x * 3.0 + t * 0.21);
    float w3 = cos(p.z * 4.5 + p.x * 3.1 - t * 0.36) * sin(p.y * 2.3 + t * 0.29);

    // Sweeping inward folds across the upper and side lobes matching the reference orb
    float combined = w1 * 0.56 + w2 * 0.30 + w3 * 0.14;
    float inward = -pow(max(0.0, combined + 0.32), 1.4) * 0.28;

    vec3 tangentA = normalize(cross(dir, abs(dir.y) > 0.92 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0)));
    vec3 tangentB = normalize(cross(dir, tangentA));
    vec3 shear = tangentA * (w2 * 0.085) + tangentB * (w3 * 0.072);

    return dir * inward + shear;
  }
`;

export function createOuterSphereRimMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uBreath: { value: 1.0 },
      uWaveIntensity: { value: 0 },
      uActivationIntensity: { value: 0 },
    },
    vertexShader: /* glsl */ `
      uniform float uBreath;
      uniform float uWaveIntensity;
      varying vec3 vNormalView;
      varying vec3 vViewDir;

      void main() {
        vec3 scaled = position * (uBreath + uWaveIntensity * 0.055);
        vec4 mvPos = modelViewMatrix * vec4(scaled, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uWaveIntensity;
      uniform float uActivationIntensity;
      varying vec3 vNormalView;
      varying vec3 vViewDir;

      void main() {
        float ndotv = abs(dot(normalize(vNormalView), normalize(vViewDir)));
        float boost = 1.0 + uWaveIntensity * 0.9 + uActivationIntensity * 0.65;
        float rim = pow(1.0 - ndotv, 5.6) * boost;
        float softEdge = pow(1.0 - ndotv, 2.4) * (0.14 + uActivationIntensity * 0.12);
        float energy = rim + softEdge;

        vec3 amber = vec3(0.92, 0.54, 0.12);
        vec3 whiteGold = vec3(1.0, 0.94, 0.78);
        vec3 col = mix(amber, whiteGold, smoothstep(0.32, 0.95, energy));

        float alpha = clamp(energy * 0.92, 0.0, 1.0);
        if (alpha < 0.005) discard;
        gl_FragColor = vec4(col * alpha, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

export function createCausticVeilMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPointer: { value: new THREE.Vector2(0, 0) },
      uBreath: { value: 1.0 },
      uWaveIntensity: { value: 0 },
      uActivationIntensity: { value: 0 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform vec2 uPointer;
      uniform float uBreath;
      uniform float uWaveIntensity;

      varying vec3 vNormalView;
      varying vec3 vViewDir;
      varying vec3 vSphereDir;
      varying float vFoldDepth;

      ${FOLD_DISPLACEMENT_GLSL}

      void main() {
        vec3 dir = normalize(position);
        vSphereDir = dir;

        vec3 disp = computeOrbFoldOffset(dir, uTime, uPointer);
        float radius = length(position) * (uBreath + uWaveIntensity * 0.055);
        vec3 displaced = dir * radius + disp;

        // Finite-difference normal on the displaced folded silk sheet
        vec3 ortho1 = normalize(cross(dir, abs(dir.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0)));
        vec3 ortho2 = normalize(cross(dir, ortho1));
        float eps = 0.02;
        vec3 dir1 = normalize(dir + ortho1 * eps);
        vec3 dir2 = normalize(dir + ortho2 * eps);
        vec3 p1 = dir1 * radius + computeOrbFoldOffset(dir1, uTime, uPointer);
        vec3 p2 = dir2 * radius + computeOrbFoldOffset(dir2, uTime, uPointer);
        vec3 displacedNormal = normalize(cross(p1 - displaced, p2 - displaced));
        if (dot(displacedNormal, dir) < 0.0) {
          displacedNormal = -displacedNormal;
        }

        vFoldDepth = clamp(-dot(disp, dir) * 5.2, 0.0, 1.0);
        vec4 mvPos = modelViewMatrix * vec4(displaced, 1.0);
        vNormalView = normalize(normalMatrix * displacedNormal);
        vViewDir = normalize(-mvPos.xyz);

        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uWaveIntensity;
      uniform float uActivationIntensity;

      varying vec3 vNormalView;
      varying vec3 vViewDir;
      varying vec3 vSphereDir;
      varying float vFoldDepth;

      void main() {
        vec3 N = normalize(vNormalView);
        vec3 V = normalize(vViewDir);

        // Grazing caustic ridge where folded silk turns edge-on inside the sphere
        float ndotv = abs(dot(N, V));
        float caustic = pow(1.0 - ndotv, 4.2);
        float veilSheen = pow(1.0 - ndotv, 1.65) * 0.28;

        // Ultra-fine gossamer silk filament weave matching reference image
        float theta = atan(vSphereDir.z, vSphereDir.x);
        float phi = acos(clamp(vSphereDir.y, -1.0, 1.0));
        float weaveA = sin(theta * 240.0 + phi * 68.0 + uTime * 0.2);
        float weaveB = sin(phi * 260.0 - theta * 44.0 - uTime * 0.16);
        float fineSilk = 0.68 + 0.32 * smoothstep(-0.25, 0.9, weaveA * 0.5 + weaveB * 0.5);

        float luminance = (caustic * 1.15 + veilSheen * fineSilk) * (0.85 + vFoldDepth * 0.65 + uWaveIntensity * 0.85 + uActivationIntensity * 0.72);

        vec3 umberGlow = vec3(0.45, 0.17, 0.02);
        vec3 moltenAmber = vec3(0.95, 0.60, 0.15);
        vec3 whiteGold = vec3(1.0, 0.95, 0.82);

        vec3 color = mix(umberGlow, moltenAmber, smoothstep(0.04, 0.48, luminance));
        color = mix(color, whiteGold, smoothstep(0.48, 1.05, luminance));

        float alpha = clamp(luminance * 0.86, 0.0, 1.0);
        if (alpha < 0.006) discard;

        gl_FragColor = vec4(color * alpha, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
}

export function createFilamentPointsMaterial(pixelRatio: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPointer: { value: new THREE.Vector2(0, 0) },
      uBreath: { value: 1.0 },
      uPixelRatio: { value: pixelRatio },
      uWaveIntensity: { value: 0 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform vec2 uPointer;
      uniform float uBreath;
      uniform float uPixelRatio;
      uniform float uWaveIntensity;

      attribute float aSeed;
      varying float vIntensity;

      ${FOLD_DISPLACEMENT_GLSL}

      void main() {
        vec3 dir = normalize(position);
        float baseR = 1.425 * (uBreath + uWaveIntensity * 0.07);

        // Counter-phase subtle shimmer along the caustic fold lines
        vec3 disp = computeOrbFoldOffset(dir, uTime + 0.12, uPointer);
        vec3 displaced = dir * baseR + disp * 0.96;

        // Compute displaced normal to emphasize particles along grazing caustic ridges
        vec3 ortho1 = normalize(cross(dir, abs(dir.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0)));
        vec3 ortho2 = normalize(cross(dir, ortho1));
        float eps = 0.024;
        vec3 dir1 = normalize(dir + ortho1 * eps);
        vec3 dir2 = normalize(dir + ortho2 * eps);
        vec3 p1 = dir1 * baseR + computeOrbFoldOffset(dir1, uTime + 0.12, uPointer) * 0.96;
        vec3 p2 = dir2 * baseR + computeOrbFoldOffset(dir2, uTime + 0.12, uPointer) * 0.96;
        vec3 displacedNormal = normalize(cross(p1 - displaced, p2 - displaced));
        if (dot(displacedNormal, dir) < 0.0) displacedNormal = -displacedNormal;

        vec4 mvPos = modelViewMatrix * vec4(displaced, 1.0);
        vec3 viewN = normalize(normalMatrix * displacedNormal);
        vec3 viewDir = normalize(-mvPos.xyz);

        float grazing = pow(1.0 - abs(dot(viewN, viewDir)), 3.1);
        float twinkle = 0.72 + 0.28 * sin(uTime * 1.4 + aSeed * 31.4159);
        vIntensity = grazing * twinkle * (1.0 + uWaveIntensity * 0.85);

        gl_PointSize = clamp((1.15 + grazing * 1.35) * uPixelRatio * (4.8 / -mvPos.z), 1.0, 3.2);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vIntensity;

      void main() {
        vec2 uv = gl_PointCoord - vec2(0.5);
        float d = length(uv);
        if (d > 0.5) discard;

        float falloff = pow(1.0 - d * 2.0, 2.0);
        vec3 amber = vec3(0.95, 0.63, 0.16);
        vec3 brightGold = vec3(1.0, 0.94, 0.78);
        vec3 col = mix(amber, brightGold, smoothstep(0.32, 0.9, vIntensity));

        float alpha = falloff * clamp(vIntensity * 0.75, 0.01, 0.85);
        gl_FragColor = vec4(col * alpha, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

export function createInnerCoreMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPulse: { value: 1.0 },
      uWaveIntensity: { value: 0 },
      uActivationIntensity: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;

      void main() {
        vLocalPos = position;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uPulse;
      uniform float uWaveIntensity;
      uniform float uActivationIntensity;

      varying vec3 vNormalView;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;

      void main() {
        float ndotv = max(0.0, dot(normalize(vNormalView), normalize(vViewDir)));
        // Restrained glowing molten heart: visible radiant core without blowing out the dark interior
        float coreFalloff = pow(ndotv, 4.4);
        float swirl = 0.88 + 0.12 * sin(vLocalPos.x * 8.0 + uTime * 0.9) * cos(vLocalPos.y * 8.0 - uTime * 0.7);

        vec3 ember = vec3(0.65, 0.28, 0.03);
        vec3 molten = vec3(0.96, 0.65, 0.18);
        vec3 whiteGold = vec3(1.0, 0.93, 0.76);

        float energy = coreFalloff * swirl * (0.28 * uPulse + uWaveIntensity * 1.15 + uActivationIntensity * 0.85);
        vec3 color = mix(ember, molten, smoothstep(0.04, 0.35, energy));
        color = mix(color, whiteGold, smoothstep(0.45, 1.1, energy));

        gl_FragColor = vec4(color * energy, clamp(energy, 0.0, 1.0));
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

export function createCelestialHaloMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uBreath: { value: 1.0 },
      uWaveIntensity: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uBreath;
      uniform float uWaveIntensity;
      varying vec2 vUv;

      void main() {
        float d = distance(vUv, vec2(0.5)) * 2.0;
        // Soft ring corona peaking right around the orb perimeter and fading smoothly into obsidian black
        float ring = exp(-pow((d - 0.56) * 4.4, 2.0)) * 0.22;
        float ambient = exp(-d * d * 4.2) * 0.14;
        float glow = (ring + ambient) * (0.95 + (uBreath - 1.0) * 3.0 + uWaveIntensity * 1.4);

        vec3 color = mix(vec3(0.68, 0.35, 0.06), vec3(0.98, 0.74, 0.28), clamp(ring * 3.0, 0.0, 1.0));
        gl_FragColor = vec4(color * glow, clamp(glow, 0.0, 1.0));
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

export function createEnergyWaveMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uIntensity: { value: 0 },
      uProgress: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalView;
      varying vec3 vViewDir;

      void main() {
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uIntensity;
      uniform float uProgress;
      varying vec3 vNormalView;
      varying vec3 vViewDir;

      void main() {
        if (uIntensity <= 0.001) discard;
        float fresnel = pow(1.0 - abs(dot(normalize(vNormalView), normalize(vViewDir))), 2.6);
        vec3 col = mix(vec3(0.94, 0.58, 0.12), vec3(1.0, 0.94, 0.76), fresnel);
        float alpha = fresnel * uIntensity * 0.95;
        gl_FragColor = vec4(col * alpha, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
}
