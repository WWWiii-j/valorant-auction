import { useEffect, useRef, useState } from 'react';
import styles from './LiveAuctionHud.module.css';

const VERTEX_SOURCE = `
  attribute vec2 a_pos;
  void main() {
    gl_Position = vec4(a_pos, 0.0, 1.0);
  }
`;

const FRAGMENT_SOURCE = `
  precision highp float;
  uniform vec2 u_res;
  uniform float u_time;
  uniform float u_pulse;
  uniform vec2 u_tilt;
  uniform float u_urgent;

  // Smooth Gaussian spectral sensitivity curves across 7 wavelengths (red -> violet)
  vec3 spectralWeight(float w) {
    float dr1 = (w - 0.14) / 0.23;
    float dr2 = (w - 0.92) / 0.17;
    float dg  = (w - 0.46) / 0.24;
    float db  = (w - 0.78) / 0.24;
    float r = exp(-(dr1 * dr1)) + 0.24 * exp(-(dr2 * dr2));
    float g = exp(-(dg * dg));
    float b = exp(-(db * db));
    return vec3(r, g, b);
  }

  // Smooth hue ramp for subtle rim/bloom halation matching light angle
  vec3 irisPalette(float t) {
    vec3 a = vec3(0.56, 0.54, 0.58);
    vec3 b = vec3(0.45, 0.42, 0.44);
    vec3 c = vec3(1.00, 1.00, 1.00);
    vec3 d = vec3(0.03, 0.25, 0.56);
    return clamp(a + b * cos(6.2831853 * (c * t + d)), 0.0, 1.0);
  }

  // Fine dithering noise to eliminate 8-bit banding on dark gradients
  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  // Safe ACES filmic tone map keeping hot white-gold cusps silky and chromatic fringes vivid
  vec3 acesFilm(vec3 x) {
    const float a = 2.51;
    const float b = 0.03;
    const float c = 2.43;
    const float d = 0.59;
    const float e = 0.14;
    return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
  }

  // Evaluate the internal glass optical field for a single wavelength sample
  float sampleGlassOptics(
    vec3 P0,
    vec3 N,
    vec3 rd,
    float ior,
    vec3 L,
    vec3 lRight,
    vec3 lFwd,
    vec3 L2,
    float w
  ) {
    // 1) Camera ray refracts into unit glass sphere
    vec3 T = refract(rd, N, 1.0 / ior);
    float tBack = max(0.0, -2.0 * dot(P0, T));
    vec3 P1 = normalize(P0 + T * tBack);

    // 2) Exit refraction out the back wall toward moving light environment
    vec3 T_out = refract(T, -P1, ior);

    // 3) First internal reflection off back wall (classic sphere caustic & rainbow bounce)
    vec3 R1 = reflect(T, -P1);
    float tNext = max(0.0, -2.0 * dot(P1, R1));
    vec3 P2 = normalize(P1 + R1 * tNext);

    // Project back-wall refraction hit & internal bounce into L(t)'s 3D orthonormal frame
    float u1 = dot(P1, lRight);
    float v1 = dot(P1, L);
    float f1 = dot(P1, lFwd);

    float ru = dot(R1, lRight);
    float rv = dot(R1, L);

    // Also project front-shifted interior point for crisp camera-facing caustic cusp
    vec3 qVec = normalize(mix(P0, P1, 0.52) + T * (0.14 * (w - 0.5)));
    float cx = dot(qVec, lRight);
    float cy = dot(qVec, L);
    float cf = dot(qVec, lFwd);

    // A. Primary Upper Dome Rainbow Refraction Arch
    float cosL = dot(T_out, L);
    float archDelta = cosL - (0.34 + 0.16 * (w - 0.5));
    float archBand = exp(-(archDelta * archDelta) / 0.042);

    // Secondary internal-reflection rainbow band across the dome curvature
    float cosR = dot(R1, L);
    float domeArcD = (cy - 0.24 + 0.36 * cx * cx) + 0.055 * (w - 0.5);
    float domeBand = exp(-(domeArcD * domeArcD) / 0.032) * smoothstep(-0.35, 0.28, cy);
    float reflBow = exp(-pow(max(abs(cosR - 0.52), 0.0001), 1.65) * 14.0) * smoothstep(-0.5, 0.35, N.y + 0.15);

    // B. Hot Concentrated Peach / White-Gold Pocket right near the upper pole of L(t)
    float pocketD = length(vec2(cx * 1.15, (cy - 0.50 + 0.03 * (w - 0.5)) * 1.32));
    float hotPocket = exp(-(pocketD * pocketD) * 7.8) * smoothstep(-0.2, 0.45, dot(N, L) + 0.35);

    // C. Sharp Concave Caustic Cusp (Nephroid / Cardioid Envelope)
    float apexY = 0.02 + 0.06 * L.y - 0.018 * (w - 0.5);
    float dy = cy - apexY;
    float ax = abs(cx);

    float armCurve = 0.56 * pow(max(dy, 0.0001), 1.44);
    float armDist = abs(ax - armCurve);
    float armMask = smoothstep(-0.015, 0.025, dy) * smoothstep(0.62, 0.14, dy);
    float armCore = exp(-(armDist * armDist) * 860.0) * armMask;
    float armHalo = exp(-(armDist * armDist) * 44.0) * armMask * 0.48;

    float stemY = (dy + 0.085) * 7.2;
    float stemX = cx * 24.0;
    float yStem = exp(-(stemX * stemX)) * exp(-(stemY * stemY)) * smoothstep(0.08, -0.02, dy);

    vec2 wingP = vec2(ax - 0.24, dy - 0.14 + 0.02 * (w - 0.5));
    float wingD = length(wingP * vec2(1.05, 1.42)) - 0.24;
    float wingSharp = exp(-(wingD * wingD) * 200.0) * smoothstep(-0.04, 0.12, dy) * smoothstep(0.46, 0.16, dy);
    float wingSoft = exp(-(wingD * wingD) * 22.0) * smoothstep(-0.08, 0.08, dy) * 0.30;

    float vertexD2 = dot(vec2(cx * 1.12, (dy - 0.02) * 1.38), vec2(cx * 1.12, (dy - 0.02) * 1.38));
    float cuspApex = exp(-vertexD2 * 64.0) * 1.25;
    float frontGate = smoothstep(-0.48, 0.38, cf + 0.32);

    float cuspTotal = (armCore * 1.65 + armHalo + yStem * 1.05 + wingSharp * 0.92 + wingSoft + cuspApex) * frontGate;

    // D. Crisp Twin Side Refraction Lobes (3 & 9 o'clock equator glow)
    float sideFactor = smoothstep(0.32, 0.92, abs(u1));
    float eqFactor = exp(-(v1 * v1) * 5.2);
    float lobeAngle = pow(max(abs(ru), 0.0001), 2.4);
    float sideDepth = smoothstep(-0.55, 0.65, 1.0 - abs(f1));
    float polarBoost = mix(0.65, 1.38, smoothstep(0.25, 0.92, L.y));
    float sideLobes = sideFactor * eqFactor * (0.45 + 0.85 * lobeAngle) * sideDepth * polarBoost;

    // E. Subtle Bottom Rim Internal Reflection Fringe
    float bottomEdge = smoothstep(-0.18, -0.88, P0.y) * smoothstep(0.42, 0.98, length(P0.xy));
    float bottomRay = pow(max(dot(R1, L), 0.0001), 2.6) + 0.45 * pow(max(dot(P2, L2), 0.0001), 4.0);
    float bottomFringe = bottomEdge * bottomRay * 0.62;

    // F. Subtle Secondary Counter-Orbit Glint inside sphere
    float counterHit = pow(max(dot(T_out, L2), 0.0001), 8.0) * 0.34;
    float rimRefract = pow(max(abs(rv), 0.0001), 6.0) * smoothstep(0.58, 0.98, length(P0.xy)) * 0.32;

    return archBand * 0.92
         + domeBand * 0.72
         + reflBow * 0.46
         + hotPocket * 1.15
         + cuspTotal * 1.20
         + sideLobes * 0.95
         + bottomFringe
         + counterHit
         + rimRefract;
  }

  void main() {
    float minDim = min(u_res.x, u_res.y);
    vec2 uv = (gl_FragCoord.xy - 0.5 * u_res) / (minDim * 0.5);

    // Sphere radius occupies ~68% of canvas half-size leaving clean margin for outer bloom
    float R = 0.68;
    vec2 p = uv / R;
    float r2 = dot(p, p);
    float r = sqrt(max(r2, 0.0));

    // Smooth ~8-second continuous 3D orbiting & pitching light trajectory L(t)
    // nudged gently by pointer hover / drag tilt (u_tilt)
    float phase = u_time * 0.78539816;
    float az = 0.76 * sin(phase) + 0.16 * sin(phase * 2.0) + u_tilt.x * 1.15;
    float el = clamp(0.62 + 0.38 * cos(phase) + 0.09 * sin(phase * 2.0) + u_tilt.y * 0.85, -0.75, 1.35);
    vec3 L = normalize(vec3(
      cos(el) * sin(az),
      sin(el),
      cos(el) * cos(az) - 0.42
    ));

    // Smooth orthonormal basis aligned with L(t)
    vec3 lRight = normalize(cross(L, vec3(0.0, 0.0, 1.0)));
    vec3 lFwd   = normalize(cross(lRight, L));

    // Secondary counter-orbiting rim highlight vector
    float az2 = -phase + 1.35;
    vec3 L2 = normalize(vec3(0.84 * cos(az2), -0.38 + 0.34 * sin(az2 * 0.5), 0.52));

    float pulseBoost = 1.0 + u_pulse * 0.55;
    vec3 rd = normalize(vec3(p * 0.22, -1.0));

    vec3 col = vec3(0.0);
    float alpha = 0.0;

    // Outer exponential chromatic bloom / halation bleeding softly past r = 1.0
    float outerDist = max(0.0, r - 0.985);
    float haloFalloff = exp(-outerDist * 4.4) * smoothstep(1.46, 1.02, r);
    vec2 dir2 = r > 0.0001 ? (p / r) : vec2(0.0, 1.0);
    float rimAngle = atan(dir2.y, abs(dir2.x) < 0.0001 ? 0.0001 : dir2.x);
    float lightAlign = 0.5 + 0.5 * dot(dir2, normalize(L.xy + vec2(0.0001, 0.0001)));
    vec3 outerIris = mix(
      irisPalette(rimAngle * 0.15915 + u_time * 0.08 + 0.25),
      vec3(1.0, 0.88, 0.74),
      pow(max(lightAlign, 0.0001), 3.0) * 0.55
    );
    float haloPower = (0.14 + 0.24 * lightAlign) * pulseBoost;
    col += outerIris * haloFalloff * haloPower;
    alpha = clamp(max(col.r, max(col.g, col.b)) * 1.15, 0.0, 0.92);

    // Sphere surface shading & 7-wavelength spectral ray refraction
    float sphereMask = smoothstep(1.012, 0.985, r);
    if (sphereMask > 0.001) {
      float nz = sqrt(max(0.0, 1.0 - min(r2, 1.0)));
      vec3 N = normalize(vec3(p, nz));
      vec3 P0 = N;

      vec3 specAccum = vec3(0.0);
      vec3 weightSum = vec3(0.0);
      for (int i = 0; i < 3; i++) {
        float w = float(i) * 0.5;
        float ior = mix(1.32, 1.62, w);
        vec3 wt = spectralWeight(w);
        float intensity = sampleGlassOptics(P0, N, rd, ior, L, lRight, lFwd, L2, w);
        specAccum += wt * intensity;
        weightSum += wt;
      }
      vec3 refracted = (specAccum / max(weightSum, vec3(0.0001))) * pulseBoost;

      float lumPeak = max(refracted.r, max(refracted.g, refracted.b));
      vec3 hotCoreTint = mix(vec3(1.0, 0.92, 0.80), vec3(1.0, 0.99, 0.97), smoothstep(1.1, 2.2, lumPeak));
      refracted = mix(refracted, hotCoreTint * lumPeak, smoothstep(0.95, 2.15, lumPeak) * 0.58);

      float ndv = max(dot(N, -rd), 0.0);
      float fBase = max(1.0 - ndv, 0.0001);
      float fresnel = pow(fBase, 4.0);
      float rimSharp = pow(fBase, 9.0);
      vec3 rimIris = mix(outerIris, clamp(refracted * 0.85, 0.0, 1.0), 0.45);
      vec3 rimSpecL = vec3(1.0, 0.94, 0.86) * pow(max(dot(reflect(rd, N), L), 0.0001), 22.0) * 0.72;
      vec3 rimSpecL2 = vec3(0.55, 0.86, 1.0) * pow(max(dot(reflect(rd, N), L2), 0.0001), 18.0) * 0.38;

      vec3 darkCore = vec3(0.015, 0.022, 0.035);
      float subtleBody = smoothstep(0.15, 0.95, r) * 0.03;
      vec3 inside = darkCore + vec3(subtleBody * 0.7, subtleBody * 0.85, subtleBody * 1.15);

      float wavePos = (1.0 - u_pulse) * 1.18;
      float waveD = (r - wavePos) * 7.2;
      float ripple = max(0.0, sin((r - wavePos) * 18.0)) * exp(-(waveD * waveD)) * u_pulse;
      vec3 rippleCol = irisPalette(r + u_time * 0.25) * ripple * 0.52;

      inside += refracted * 0.96;
      inside += rimIris * (fresnel * 0.78 + rimSharp * 1.15 * pulseBoost);
      inside += rimSpecL + rimSpecL2;
      inside += rippleCol;

      float ed = (r - 0.991) * 90.0;
      float edgeLine = exp(-(ed * ed));
      inside += mix(vec3(0.68, 0.84, 0.98), vec3(1.0, 0.92, 0.78), lightAlign) * edgeLine * 0.62;

      float energy = clamp(max(inside.r, max(inside.g, inside.b)), 0.0, 1.0);
      float glassAlpha = clamp(0.62 + fresnel * 0.38 + energy * 0.36 + edgeLine * 0.34, 0.0, 1.0);

      col = mix(col, inside, sphereMask);
      alpha = max(alpha, glassAlpha * sphereMask);
    }

    col = acesFilm(col * 1.12);

    // Smooth crimson shift during the final 5 seconds of bidding
    if (u_urgent > 0.001) {
      float lum = dot(col, vec3(0.299, 0.587, 0.114));
      float beat = 0.92 + 0.14 * sin(u_time * 10.0);
      vec3 crimson = mix(vec3(0.12, 0.01, 0.02), vec3(1.0, 0.16, 0.22), smoothstep(0.0, 0.72, lum));
      crimson = mix(crimson, vec3(1.0, 0.62, 0.58), smoothstep(0.68, 1.0, lum) * 0.78);
      col = mix(col, clamp(crimson * beat, 0.0, 1.0), u_urgent * 0.9);
      alpha = max(alpha, haloFalloff * u_urgent * 0.34);
    }

    col += (hash(gl_FragCoord.xy + fract(u_time * 13.7)) - 0.5) / 255.0;

    float outA = clamp(alpha, 0.0, 1.0);
    vec3 outCol = clamp(col, 0.0, outA);
    gl_FragColor = vec4(outCol, outA);
  }
`;

function compileShader(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

export function AuctionCoreOrb({
  pulseKey = 0,
  pulseStrength = 1,
  urgent = false,
}: {
  pulseKey?: number | string;
  pulseStrength?: number;
  urgent?: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pulseRef = useRef(0);
  const urgentRef = useRef(urgent ? 1 : 0);
  const urgentTargetRef = useRef(urgent ? 1 : 0);
  const tiltRef = useRef({ x: 0, y: 0 });
  const tiltTargetRef = useRef({ x: 0, y: 0 });
  const draggingRef = useRef(false);
  const lastPulseKeyRef = useRef(pulseKey);
  const [useFallback, setUseFallback] = useState(false);

  urgentTargetRef.current = urgent ? 1 : 0;

  const updateTiltFromPointer = (clientX: number, clientY: number, el: HTMLElement) => {
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -(((clientY - rect.top) / rect.height) * 2 - 1);
    const scale = draggingRef.current ? 1.0 : 0.65;
    tiltTargetRef.current.x = Math.max(-1, Math.min(1, nx)) * scale;
    tiltTargetRef.current.y = Math.max(-1, Math.min(1, ny)) * scale;
  };

  const triggerRipple = (strength = 0.95) => {
    pulseRef.current = Math.max(pulseRef.current, strength);
  };

  useEffect(() => {
    if (lastPulseKeyRef.current !== pulseKey) {
      lastPulseKeyRef.current = pulseKey;
      pulseRef.current = Math.max(pulseRef.current, pulseStrength);
    }
  }, [pulseKey, pulseStrength]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let gl: WebGLRenderingContext | null = null;
    try {
      gl = (canvas.getContext('webgl', {
        alpha: true,
        antialias: false,
        premultipliedAlpha: true,
        powerPreference: 'default',
      }) || canvas.getContext('experimental-webgl')) as WebGLRenderingContext | null;
    } catch {
      gl = null;
    }

    if (!gl) {
      setUseFallback(true);
      return;
    }

    let vs: WebGLShader | null = null;
    let fs: WebGLShader | null = null;
    let prog: WebGLProgram | null = null;
    let buf: WebGLBuffer | null = null;
    let uRes: WebGLUniformLocation | null = null;
    let uTime: WebGLUniformLocation | null = null;
    let uPulse: WebGLUniformLocation | null = null;
    let uTilt: WebGLUniformLocation | null = null;
    let uUrgent: WebGLUniformLocation | null = null;

    const disposeResources = () => {
      if (!gl) return;
      if (buf) { gl.deleteBuffer(buf); buf = null; }
      if (prog) { gl.deleteProgram(prog); prog = null; }
      if (vs) { gl.deleteShader(vs); vs = null; }
      if (fs) { gl.deleteShader(fs); fs = null; }
    };

    const buildResources = () => {
      if (!gl) return false;
      disposeResources();
      vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SOURCE);
      fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SOURCE);
      if (!vs || !fs) {
        disposeResources();
        return false;
      }
      prog = gl.createProgram();
      if (!prog) {
        disposeResources();
        return false;
      }
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        disposeResources();
        return false;
      }
      buf = gl.createBuffer();
      if (!buf) {
        disposeResources();
        return false;
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
        gl.STATIC_DRAW,
      );
      const posLoc = gl.getAttribLocation(prog, 'a_pos');
      uRes = gl.getUniformLocation(prog, 'u_res');
      uTime = gl.getUniformLocation(prog, 'u_time');
      uPulse = gl.getUniformLocation(prog, 'u_pulse');
      uTilt = gl.getUniformLocation(prog, 'u_tilt');
      uUrgent = gl.getUniformLocation(prog, 'u_urgent');
      gl.useProgram(prog);
      gl.enableVertexAttribArray(posLoc);
      gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);
      return true;
    };

    if (!buildResources()) {
      setUseFallback(true);
      return;
    }

    let contextLost = false;
    let rafId = 0;
    let timerId = 0;
    let simTime = 0.65;
    let lastFrame = performance.now();
    const TARGET_FRAME_MS = 1000 / 28;

    const resize = () => {
      if (!gl) return;
      const rect = canvas.getBoundingClientRect();
      // Cap resolution at max 320px — soft bloomed sphere upscales cleanly on GPU
      // while cutting fragment shader pixels dramatically on integrated/mobile GPUs.
      const cssW = Math.min(rect.width, 320);
      const cssH = Math.min(rect.height, 320);
      const w = Math.max(2, Math.round(cssW));
      const h = Math.max(2, Math.round(cssH));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
    };

    const drawFrame = () => {
      if (!gl || contextLost || !prog) return;
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform1f(uTime, simTime);
      gl.uniform1f(uPulse, pulseRef.current);
      gl.uniform2f(uTilt, tiltRef.current.x, tiltRef.current.y);
      gl.uniform1f(uUrgent, urgentRef.current);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    };

    const scheduleNext = () => {
      if (contextLost || document.hidden || timerId || rafId) return;
      timerId = window.setTimeout(() => {
        timerId = 0;
        if (!contextLost && !document.hidden) {
          rafId = requestAnimationFrame(tick);
        }
      }, TARGET_FRAME_MS);
    };

    const tick = (now: number) => {
      rafId = 0;
      if (contextLost || document.hidden) return;
      const dt = Math.min(0.08, Math.max(0.001, (now - lastFrame) * 0.001));
      lastFrame = now;
      simTime += dt;
      const ease = 1 - Math.exp(-9 * dt);
      tiltRef.current.x += (tiltTargetRef.current.x - tiltRef.current.x) * ease;
      tiltRef.current.y += (tiltTargetRef.current.y - tiltRef.current.y) * ease;
      const urgentEase = 1 - Math.exp(-5.5 * dt);
      urgentRef.current += (urgentTargetRef.current - urgentRef.current) * urgentEase;
      if (urgentRef.current < 0.002 && urgentTargetRef.current === 0) urgentRef.current = 0;
      if (urgentRef.current > 0.998 && urgentTargetRef.current === 1) urgentRef.current = 1;
      if (pulseRef.current > 0.001) {
        pulseRef.current = Math.max(0, pulseRef.current - dt * 1.9);
      }
      drawFrame();
      scheduleNext();
    };

    const startLoop = () => {
      if (!rafId && !timerId && !document.hidden && !contextLost) {
        lastFrame = performance.now();
        scheduleNext();
      }
    };

    const stopLoop = () => {
      if (timerId) {
        window.clearTimeout(timerId);
        timerId = 0;
      }
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
      stopLoop();
      setUseFallback(true);
    };

    const onContextRestored = () => {
      contextLost = false;
      if (!buildResources()) {
        setUseFallback(true);
        return;
      }
      setUseFallback(false);
      drawFrame();
      startLoop();
    };

    const onVisibilityChange = () => {
      if (document.hidden) stopLoop();
      else startLoop();
    };

    const onResize = () => {
      if (!contextLost) {
        resize();
        drawFrame();
      }
    };

    canvas.addEventListener('webglcontextlost', onContextLost);
    canvas.addEventListener('webglcontextrestored', onContextRestored);
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('resize', onResize, { passive: true });

    resize();
    drawFrame();
    startLoop();

    return () => {
      stopLoop();
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('resize', onResize);
      disposeResources();
    };
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLElement>) => {
    draggingRef.current = true;
    updateTiltFromPointer(e.clientX, e.clientY, e.currentTarget);
    triggerRipple(0.95);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (e.pointerType === 'touch' && !draggingRef.current) return;
    updateTiltFromPointer(e.clientX, e.clientY, e.currentTarget);
  };

  const handlePointerRelease = () => {
    draggingRef.current = false;
    tiltTargetRef.current.x = 0;
    tiltTargetRef.current.y = 0;
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      triggerRipple(0.95);
    }
  };

  return (
    <>
      <canvas
        ref={canvasRef}
        role="button"
        tabIndex={0}
        aria-label="Interactive Auction Core Orb — hover, drag, or tap to pulse"
        className={styles.orbCanvas}
        style={useFallback ? { display: 'none' } : undefined}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerRelease}
        onPointerCancel={handlePointerRelease}
        onPointerLeave={handlePointerRelease}
        onKeyDown={handleKeyDown}
      />
      {useFallback && (
        <div
          role="button"
          tabIndex={0}
          aria-label="Interactive Auction Core Orb"
          className={styles.orbFallback}
          style={urgent ? { boxShadow: '0 0 42px rgba(255, 70, 85, 0.65), inset 0 0 32px rgba(255, 70, 85, 0.45)', filter: 'hue-rotate(-30deg) saturate(1.8)' } : undefined}
          onClick={() => triggerRipple(0.95)}
          onKeyDown={handleKeyDown}
        />
      )}
    </>
  );
}
