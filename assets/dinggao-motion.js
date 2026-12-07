/**
 * WorkBailey · Dinggao (定稿) Optical & Physical Motion Engine
 * Zero-dependency ES module:
 *   1. WebGL2 Liquid Glass Floating Dock (Canvas 2D icons + WebGL2 Snell refraction & RGB dispersion)
 *   2. Magnetic Vernier Precision Scale (Flat vector ticks, 5th-tick hierarchy, edge fade, damped detents)
 *   3. Weighted Exponential-Damping Theater Stages & Viewport-Aware Video Playback
 */

const REDUCED_MOTION = window.matchMedia("(prefers-reduced-motion: reduce)");
const FINE_POINTER = window.matchMedia("(hover: hover) and (pointer: fine)");

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function formatMonoTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return "00:00.0";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  const tenths = Math.floor((seconds % 1) * 10);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}.${tenths}`;
}

/* ==========================================================================
   1. Monochrome Linear Vector Icons (Canvas 2D Layer for Liquid Glass Dock)
   ========================================================================== */

function drawDockIcon(ctx, type, cx, cy, active) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = active ? "#1652F0" : "#0B0D12";
  ctx.fillStyle = active ? "#1652F0" : "#0B0D12";
  ctx.lineWidth = 1.65;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  if (type === "home") {
    // Minimal 4-module precision grid
    const s = 6.2;
    const g = 2.4;
    const drawR = (x, y) => {
      ctx.beginPath();
      ctx.roundRect(x, y, s, s, 1.8);
      ctx.stroke();
    };
    drawR(-s - g / 2, -s - g / 2);
    drawR(g / 2, -s - g / 2);
    drawR(-s - g / 2, g / 2);
    drawR(g / 2, g / 2);
  } else if (type === "pomu") {
    // Minimal symmetrical fairy-leaf wings + crisp center spire
    ctx.beginPath();
    ctx.moveTo(0, 2);
    ctx.bezierCurveTo(-4, -9, -12, -8, -10.5, -1);
    ctx.bezierCurveTo(-9.5, 3, -4, 4, 0, 2);
    ctx.moveTo(0, 2);
    ctx.bezierCurveTo(4, -9, 12, -8, 10.5, -1);
    ctx.bezierCurveTo(9.5, 3, 4, 4, 0, 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -6.5);
    ctx.lineTo(0, 8.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -8.2, 1.35, 0, Math.PI * 2);
    ctx.fill();
  } else if (type === "today") {
    // Minimal crisp paper plane / edge-note reminder
    ctx.beginPath();
    ctx.moveTo(-9.5, 1.5);
    ctx.lineTo(10, -7.5);
    ctx.lineTo(2.8, 8.5);
    ctx.lineTo(-1.4, 2.2);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-1.4, 2.2);
    ctx.lineTo(10, -7.5);
    ctx.stroke();
  } else if (type === "demo") {
    // Minimal precision viewfinder + play mark
    ctx.beginPath();
    ctx.roundRect(-10, -8, 20, 16, 4);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-2.5, -3.5);
    ctx.lineTo(4.2, 0);
    ctx.lineTo(-2.5, 3.5);
    ctx.closePath();
    ctx.fill();
  } else if (type === "install") {
    // Precision download tray + arrow
    ctx.beginPath();
    ctx.moveTo(0, -8.5);
    ctx.lineTo(0, 3.2);
    ctx.moveTo(-4.2, -0.8);
    ctx.lineTo(0, 3.5);
    ctx.lineTo(4.2, -0.8);
    ctx.moveTo(-8.5, 5.5);
    ctx.lineTo(-8.5, 7.5);
    ctx.lineTo(8.5, 7.5);
    ctx.lineTo(8.5, 5.5);
    ctx.stroke();
  } else if (type === "github") {
    // Crisp code branch / open-source mark
    ctx.beginPath();
    ctx.arc(-5.5, -6, 2.3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-5.5, 6, 2.3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(5.5, -2.5, 2.3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-5.5, -3.7);
    ctx.lineTo(-5.5, 3.7);
    ctx.moveTo(5.5, -0.2);
    ctx.bezierCurveTo(5.5, 4.5, -5.5, 1.8, -5.5, 4.5);
    ctx.stroke();
  }

  ctx.restore();
}

/* ==========================================================================
   2. WebGL2 Liquid Glass Floating Dock
   ========================================================================== */

const GLASS_VERT = `#version 300 es
precision highp float;
in vec2 a_pos;
out vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  v_uv.y = 1.0 - v_uv.y;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

const GLASS_FRAG = `#version 300 es
precision highp float;

in vec2 v_uv;
out vec4 fragColor;

uniform sampler2D u_tex;
uniform vec2 u_res;
uniform vec2 u_lensPos;   // pixel coords (origin top-left)
uniform vec2 u_lensHalf;  // half-width, half-height in px
uniform float u_lensRad;  // corner radius in px
uniform float u_velX;     // horizontal velocity for subtle liquid stretch
uniform float u_time;

float sdRoundBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + vec2(r);
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}

vec2 calcNormal(vec2 p, vec2 b, float r) {
  const float e = 1.25;
  float dx = sdRoundBox(p + vec2(e, 0.0), b, r) - sdRoundBox(p - vec2(e, 0.0), b, r);
  float dy = sdRoundBox(p + vec2(0.0, e), b, r) - sdRoundBox(p - vec2(0.0, e), b, r);
  return normalize(vec2(dx, dy) + 1e-6);
}

void main() {
  vec2 px = v_uv * u_res;

  // Elastic liquid stretch coupled to horizontal speed (restrained & physical)
  float stretch = clamp(abs(u_velX) * 0.009, 0.0, 0.12);
  vec2 halfSize = vec2(u_lensHalf.x * (1.0 + stretch), u_lensHalf.y * (1.0 - stretch * 0.32));
  float rad = min(u_lensRad, min(halfSize.x, halfSize.y));

  vec2 p = px - u_lensPos;
  float d = sdRoundBox(p, halfSize, rad);

  // Base crisp pure-white canvas texture
  vec3 baseCol = texture(u_tex, v_uv).rgb;

  // Layer 1: Neutral physical ambient shadow under glass puck
  float dAmb = sdRoundBox(p - vec2(0.0, 7.0), halfSize * 0.97, rad);
  float ambShadow = smoothstep(24.0, -4.0, dAmb) * 0.095;

  // Layer 2: Faint cool cobalt transmissive caustic shadow
  float dTrans = sdRoundBox(p - vec2(u_velX * 0.08, 11.0), halfSize * 0.88, rad);
  float transShadow = smoothstep(28.0, -2.0, dTrans) * 0.075;

  vec3 col = baseCol;
  float outside = smoothstep(-0.5, 1.5, d);
  col = mix(col, vec3(0.04, 0.05, 0.08), ambShadow * outside);
  col = mix(col, vec3(0.09, 0.32, 0.94), transShadow * outside);

  // Inside the solid optical glass lens (anti-aliased edge)
  float mask = 1.0 - smoothstep(-1.0, 1.0, d);
  if (mask > 0.001) {
    // Crisp machined optical bevel: crystal-clear center crown so icons & text stay razor-sharp,
    // while outer curved rim exhibits authentic Snell refraction & delicate RGB chromatic dispersion
    float rimWidth = clamp(halfSize.y * 0.24, 9.0, 15.0);
    // Guard > 0.0001 to avoid GLSL ES 3.00 undefined pow(0.0, y) -> NaN on Metal/ANGLE!
    float tRim = clamp(1.0 + d / rimWidth, 0.0001, 1.0);
    float bevelCurve = tRim * tRim * sqrt(tRim);

    vec2 n = calcNormal(p, halfSize, rad);

    // Gentle central optical magnification (1.045x) + curved rim Snell refraction
    vec2 magOffset = -p * 0.045 * (1.0 - bevelCurve * 0.72);
    vec2 refractBase = -n * (bevelCurve * 13.5);

    // Chromatic dispersion: R, G, B split delicately along the curved bevel normal
    float disp = bevelCurve * 2.6;
    vec2 uvR = clamp((px + magOffset + refractBase * 0.90 - n * disp) / u_res, 0.002, 0.998);
    vec2 uvG = clamp((px + magOffset + refractBase * 1.00) / u_res, 0.002, 0.998);
    vec2 uvB = clamp((px + magOffset + refractBase * 1.11 + n * disp) / u_res, 0.002, 0.998);

    vec3 refracted;
    refracted.r = texture(u_tex, uvR).r;
    refracted.g = texture(u_tex, uvG).g;
    refracted.b = texture(u_tex, uvB).b;

    // Fresnel edge optics: pure sky specular on top rim + restrained ice-cobalt edge refraction
    float fresnel = tRim * tRim * tRim;
    float topLight = clamp(-n.y * 0.72 - n.x * 0.22 + 0.34, 0.0, 1.0);
    float bottomLight = clamp(n.y * 0.8 + 0.15, 0.0, 1.0);

    // Subtle glass crown clarity (clean crystal tint, zero cloudy gray)
    vec3 glassCol = mix(refracted, vec3(0.985, 0.993, 1.0), 0.12);

    // Crisp white upper bevel glint + delicate ice-blue to cobalt caustic on curved rim
    vec3 topSpecular = vec3(1.0) * fresnel * (0.62 * topLight + 0.10);
    vec3 iceEdge = vec3(0.35, 0.65, 1.0) * fresnel * (0.22 + 0.08 * sin(u_time * 1.1 + p.x * 0.025));

    // Delicate dark physical rim refraction line along the very outer 1.8px glass edge
    float edgeLine = smoothstep(-2.4, -0.7, d) * (1.0 - smoothstep(-0.7, 0.6, d));
    vec3 rimStroke = mix(vec3(0.06, 0.10, 0.18), vec3(0.09, 0.32, 0.94), 0.55) * edgeLine * 0.30;

    // Subtle bottom internal refraction depth
    vec3 bottomDepth = vec3(0.08, 0.16, 0.34) * fresnel * bottomLight * 0.075;

    // Subtle diagonal glass surface sheen (very restrained)
    float sheen = smoothstep(-halfSize.y, halfSize.y * 0.35, -p.y - p.x * 0.18) * 0.045;

    glassCol = glassCol + topSpecular + iceEdge + vec3(sheen) - rimStroke - bottomDepth;
    col = mix(col, clamp(glassCol, 0.0, 1.0), mask);
  }

  fragColor = vec4(col, 1.0);
}
`;

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function initLiquidGlassDock(root) {
  const wrap = root.querySelector(".liquid-dock-canvas-wrap");
  const canvas = root.querySelector(".liquid-dock-canvas");
  const links = Array.from(root.querySelectorAll(".liquid-dock-links a"));
  if (!wrap || !canvas || links.length === 0) return;

  const telemetryX = root.querySelector("[data-dock-x]");
  const activeLabel = root.querySelector("[data-dock-active]");
  const items = links.map((a, idx) => ({
    index: idx,
    label: a.dataset.label || a.textContent.trim(),
    icon: a.dataset.icon || "home",
    href: a.getAttribute("href") || "#",
    isCurrent: a.getAttribute("aria-current") === "page",
    el: a,
  }));

  wrap.style.setProperty("--dock-count", String(items.length));

  const srcCanvas = document.createElement("canvas");
  const srcCtx = srcCanvas.getContext("2d");

  const gl = canvas.getContext("webgl2", {
    alpha: false,
    antialias: true,
    powerPreference: "high-performance",
  });

  let glState = null;
  if (gl) {
    const vs = compileShader(gl, gl.VERTEX_SHADER, GLASS_VERT);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, GLASS_FRAG);
    if (vs && fs) {
      const prog = gl.createProgram();
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        const vao = gl.createVertexArray();
        gl.bindVertexArray(vao);
        const buf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.bufferData(
          gl.ARRAY_BUFFER,
          new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
          gl.STATIC_DRAW
        );
        const loc = gl.getAttribLocation(prog, "a_pos");
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

        glState = {
          prog,
          vao,
          tex,
          uTex: gl.getUniformLocation(prog, "u_tex"),
          uRes: gl.getUniformLocation(prog, "u_res"),
          uLensPos: gl.getUniformLocation(prog, "u_lensPos"),
          uLensHalf: gl.getUniformLocation(prog, "u_lensHalf"),
          uLensRad: gl.getUniformLocation(prog, "u_lensRad"),
          uVelX: gl.getUniformLocation(prog, "u_velX"),
          uTime: gl.getUniformLocation(prog, "u_time"),
        };
      }
    }
  }

  let cssW = 640;
  let cssH = 92;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  let hoveredIdx = Math.max(0, items.findIndex((i) => i.isCurrent));
  let lastPaintedIdx = -1;

  function slotCenterX(idx) {
    const padX = cssW < 420 ? 16 : 32;
    const usable = cssW - padX * 2;
    const step = usable / items.length;
    return padX + step * (idx + 0.5);
  }

  function paintSourceCanvas(highlightIdx) {
    srcCanvas.width = Math.round(cssW * dpr);
    srcCanvas.height = Math.round(cssH * dpr);
    srcCtx.save();
    srcCtx.scale(dpr, dpr);

    // Pure white stage
    srcCtx.fillStyle = "#FFFFFF";
    srcCtx.fillRect(0, 0, cssW, cssH);

    // Outer calibrated track pill
    const trackX = 6;
    const trackY = 10;
    const trackW = cssW - 12;
    const trackH = cssH - 20;

    srcCtx.beginPath();
    srcCtx.roundRect(trackX, trackY, trackW, trackH, 24);
    srcCtx.fillStyle = "#F8F9FB";
    srcCtx.fill();
    srcCtx.lineWidth = 1;
    srcCtx.strokeStyle = "rgba(11, 13, 18, 0.09)";
    srcCtx.stroke();

    // Subtle precision micro-ticks along top & bottom edges of dock (every 5th taller)
    const tickCount = Math.max(25, Math.floor(trackW / 14));
    for (let i = 0; i <= tickCount; i++) {
      const t = i / tickCount;
      const x = trackX + 26 + t * (trackW - 52);
      const isMajor = i % 5 === 0;
      const edgeFade = Math.sin(t * Math.PI);
      const alpha = (isMajor ? 0.16 : 0.07) * edgeFade;
      const len = isMajor ? 5 : 2.5;
      srcCtx.strokeStyle = `rgba(11, 13, 18, ${alpha.toFixed(3)})`;
      srcCtx.lineWidth = 1;
      srcCtx.beginPath();
      srcCtx.moveTo(x, trackY + 1);
      srcCtx.lineTo(x, trackY + 1 + len);
      srcCtx.moveTo(x, trackY + trackH - 1);
      srcCtx.lineTo(x, trackY + trackH - 1 - len);
      srcCtx.stroke();
    }

    // Monochrome linear icons + crisp typography (centered inside crystal crown)
    for (let i = 0; i < items.length; i++) {
      const cx = slotCenterX(i);
      const isActive = i === highlightIdx;
      drawDockIcon(srcCtx, items[i].icon, cx, cssH * 0.37, isActive);

      const fontSize = cssW < 380 ? 10 : 11;
      srcCtx.font = `${isActive ? 600 : 500} ${fontSize}px "Inter", -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif`;
      srcCtx.textAlign = "center";
      srcCtx.textBaseline = "middle";
      srcCtx.fillStyle = isActive ? "#0B0D12" : "#646B7A";
      srcCtx.fillText(items[i].label, cx, cssH * 0.65);

      // Single cobalt dot under active/current item
      if (isActive) {
        srcCtx.beginPath();
        srcCtx.arc(cx, trackY + trackH - 7, 2.0, 0, Math.PI * 2);
        srcCtx.fillStyle = "#1652F0";
        srcCtx.fill();
      }
    }

    srcCtx.restore();

    if (gl && glState) {
      gl.bindTexture(gl.TEXTURE_2D, glState.tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, srcCanvas);
    }
    lastPaintedIdx = highlightIdx;
  }

  function resize() {
    const rect = wrap.getBoundingClientRect();
    cssW = Math.max(260, Math.round(rect.width));
    cssH = Math.max(84, Math.round(rect.height));
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    if (gl) {
      gl.viewport(0, 0, canvas.width, canvas.height);
    }
    paintSourceCanvas(hoveredIdx);
  }

  let isPointerInside = false;
  let lastInteractMs = 0;
  let pointerTargetX = slotCenterX(hoveredIdx);
  let lensX = pointerTargetX;
  let lensVelX = 0;
  let lastFrameTime = 0;
  let visible = true;

  function updateReadout(x, idx) {
    if (telemetryX) {
      telemetryX.textContent = `${x.toFixed(1).padStart(5, "0")} px`;
    }
    if (activeLabel && items[idx]) {
      activeLabel.textContent = items[idx].label;
    }
  }

  function nearestIndex(x) {
    let best = 0;
    let bestDist = Infinity;
    for (let i = 0; i < items.length; i++) {
      const dist = Math.abs(slotCenterX(i) - x);
      if (dist < bestDist) {
        bestDist = dist;
        best = i;
      }
    }
    return best;
  }

  wrap.addEventListener("pointerenter", (e) => {
    if (REDUCED_MOTION.matches) return;
    isPointerInside = true;
    const rect = wrap.getBoundingClientRect();
    pointerTargetX = clamp(e.clientX - rect.left, 44, cssW - 44);
    lastInteractMs = performance.now();
  });

  wrap.addEventListener(
    "pointermove",
    (e) => {
      if (REDUCED_MOTION.matches) return;
      isPointerInside = true;
      const rect = wrap.getBoundingClientRect();
      pointerTargetX = clamp(e.clientX - rect.left, 44, cssW - 44);
      lastInteractMs = performance.now();
    },
    { passive: true }
  );

  wrap.addEventListener("pointerleave", () => {
    isPointerInside = false;
    lastInteractMs = performance.now();
  });

  links.forEach((a, idx) => {
    a.addEventListener("focus", () => {
      isPointerInside = true;
      pointerTargetX = slotCenterX(idx);
      lastInteractMs = performance.now();
    });
    a.addEventListener("blur", () => {
      isPointerInside = false;
      lastInteractMs = performance.now();
    });
  });

  const visObserver = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
  });
  visObserver.observe(wrap);

  function renderFallback2D() {
    const ctx2d = canvas.getContext("2d");
    if (!ctx2d) return;
    ctx2d.clearRect(0, 0, canvas.width, canvas.height);
    ctx2d.drawImage(srcCanvas, 0, 0);
    ctx2d.save();
    ctx2d.scale(dpr, dpr);
    const hw = clamp((cssW / items.length) * 0.44, 40, 56);
    const hh = 34;
    ctx2d.beginPath();
    ctx2d.roundRect(lensX - hw, cssH * 0.5 - hh, hw * 2, hh * 2, 20);
    ctx2d.strokeStyle = "rgba(22, 82, 240, 0.35)";
    ctx2d.lineWidth = 1.5;
    ctx2d.fillStyle = "rgba(96, 165, 250, 0.08)";
    ctx2d.fill();
    ctx2d.stroke();
    ctx2d.restore();
  }

  function tick(now) {
    requestAnimationFrame(tick);
    if (!visible || document.hidden) {
      lastFrameTime = now;
      return;
    }

    const dt = lastFrameTime ? Math.min(now - lastFrameTime, 40) : 16.67;
    lastFrameTime = now;
    const sec = now * 0.001;

    let targetX = pointerTargetX;
    if (REDUCED_MOTION.matches) {
      const currentIdx = Math.max(0, items.findIndex((i) => i.isCurrent));
      targetX = slotCenterX(currentIdx);
      lensX = targetX;
      lensVelX = 0;
    } else if (!isPointerInside && now - lastInteractMs > 1200) {
      // Seamless ~5.4s autonomous patrol across all icons
      const firstX = slotCenterX(0);
      const lastX = slotCenterX(items.length - 1);
      const phase = (Math.sin(sec * ((Math.PI * 2) / 5.4) - Math.PI * 0.5) + 1) * 0.5;
      targetX = lerp(firstX, lastX, phase);
    }

    // Exponential damping + weighted velocity (never snaps on fast flicks)
    const prevX = lensX;
    const alpha = 1 - Math.exp(-dt / 58);
    lensX += (targetX - lensX) * alpha;
    const instVel = ((lensX - prevX) / Math.max(dt, 1)) * 16.67;
    lensVelX = lerp(lensVelX, instVel, 1 - Math.exp(-dt / 50));

    const idx = nearestIndex(lensX);
    if (idx !== lastPaintedIdx) {
      hoveredIdx = idx;
      paintSourceCanvas(hoveredIdx);
    }

    updateReadout(lensX, hoveredIdx);

    if (gl && glState) {
      const slotW = (cssW - (cssW < 420 ? 32 : 64)) / items.length;
      const lensHalfW = clamp(slotW * 0.47, 30, 56) * dpr;
      const lensHalfH = 33.5 * dpr;

      gl.useProgram(glState.prog);
      gl.bindVertexArray(glState.vao);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, glState.tex);
      gl.uniform1i(glState.uTex, 0);
      gl.uniform2f(glState.uRes, canvas.width, canvas.height);
      gl.uniform2f(glState.uLensPos, lensX * dpr, cssH * 0.5 * dpr);
      gl.uniform2f(glState.uLensHalf, lensHalfW, lensHalfH);
      gl.uniform1f(glState.uLensRad, 22.0 * dpr);
      gl.uniform1f(glState.uVelX, lensVelX);
      gl.uniform1f(glState.uTime, sec);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    } else {
      renderFallback2D();
    }
  }

  resize();
  window.addEventListener("resize", resize);
  requestAnimationFrame(tick);
}

/* ==========================================================================
   3. Magnetic Vernier Precision Scale (Portfolio Index + Video Scrubber)
   ========================================================================== */

function createVernierCanvasRenderer(canvas, options) {
  const ctx = canvas.getContext("2d");
  let cssW = 600;
  let cssH = 54;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);

  function resize() {
    const rect = canvas.getBoundingClientRect();
    cssW = Math.max(200, Math.round(rect.width));
    cssH = Math.max(40, Math.round(rect.height));
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
  }

  function draw(value01, opts = {}) {
    if (!ctx) return;
    const { tickCount = 60, isVideo = false, active = false } = opts;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, cssW, cssH);

    const midY = cssH * 0.54;
    const usableW = cssW - 24;
    const startX = 12;

    // For portfolio mode: ticks scroll smoothly past center needle like a physical caliper.
    // For video mode: ticks span 0..1 with progress highlight + center-weighted fade.
    if (!isVideo) {
      const spacing = Math.max(8, usableW / 48);
      const centerX = cssW * 0.5;
      // 40 logical units across range [0, 1]
      const logicalPos = value01 * 40;
      const halfSpan = Math.ceil(cssW / (2 * spacing)) + 2;
      const centerTick = Math.round(logicalPos);

      for (let t = centerTick - halfSpan; t <= centerTick + halfSpan; t++) {
        const dx = (t - logicalPos) * spacing;
        const x = centerX + dx;
        if (x < 4 || x > cssW - 4) continue;

        const normDist = Math.abs(dx) / (cssW * 0.48);
        const fade = Math.pow(clamp(1 - normDist, 0, 1), 1.65);
        if (fade < 0.02) continue;

        const isFifth = ((t % 5) + 5) % 5 === 0;
        const isTenth = ((t % 10) + 10) % 10 === 0;
        const distToNeedle = Math.abs(dx);
        const nearNeedle = clamp(1 - distToNeedle / 34, 0, 1);

        const h = isTenth ? 22 : isFifth ? 16 : 9;
        const yTop = midY - h * 0.5;

        ctx.beginPath();
        ctx.moveTo(x, yTop);
        ctx.lineTo(x, yTop + h);
        ctx.lineWidth = isFifth ? 1.45 : 1;

        if (nearNeedle > 0.35 && isFifth) {
          ctx.strokeStyle = `rgba(22, 82, 240, ${(fade * (0.55 + nearNeedle * 0.45)).toFixed(3)})`;
        } else {
          const baseAlpha = isTenth ? 0.88 : isFifth ? 0.58 : 0.24;
          ctx.strokeStyle = `rgba(11, 13, 18, ${(fade * baseAlpha).toFixed(3)})`;
        }
        ctx.stroke();

        if (isTenth && fade > 0.25) {
          ctx.font = '500 9.5px "JetBrains Mono", "SF Mono", ui-monospace, monospace';
          ctx.textAlign = "center";
          ctx.fillStyle = `rgba(82, 88, 102, ${(fade * 0.75).toFixed(3)})`;
          ctx.fillText(String(t).padStart(2, "0"), x, midY + 21);
        }
      }

      // Fixed cobalt center hairline needle
      ctx.beginPath();
      ctx.moveTo(centerX, 4);
      ctx.lineTo(centerX, cssH - 12);
      ctx.lineWidth = active ? 2 : 1.75;
      ctx.strokeStyle = "#1652F0";
      ctx.stroke();

      // Tiny cobalt triangle pointer at top
      ctx.beginPath();
      ctx.moveTo(centerX - 4, 2);
      ctx.lineTo(centerX + 4, 2);
      ctx.lineTo(centerX, 7);
      ctx.closePath();
      ctx.fillStyle = "#1652F0";
      ctx.fill();
    } else {
      // Video precision vernier timeline (0..1)
      const cursorX = startX + clamp(value01, 0, 1) * usableW;

      for (let i = 0; i <= tickCount; i++) {
        const frac = i / tickCount;
        const x = startX + frac * usableW;
        const isFifth = i % 5 === 0;
        const isTenth = i % 10 === 0;

        // Edge taper so ends feel clean and gaze stays focused on progress head
        const edgeDist = Math.min(frac, 1 - frac);
        const edgeFade = clamp(edgeDist / 0.08, 0.25, 1);
        const passed = frac <= value01;
        const nearHead = clamp(1 - Math.abs(x - cursorX) / 28, 0, 1);

        const h = (isTenth ? 20 : isFifth ? 14 : 8) + nearHead * 4;
        const yTop = midY - h * 0.5;

        ctx.beginPath();
        ctx.moveTo(x, yTop);
        ctx.lineTo(x, yTop + h);
        ctx.lineWidth = isFifth ? 1.4 : 1;

        if (passed) {
          const alpha = (isFifth ? 0.85 : 0.45) * edgeFade;
          ctx.strokeStyle = `rgba(22, 82, 240, ${alpha.toFixed(3)})`;
        } else {
          const alpha = (isTenth ? 0.42 : isFifth ? 0.28 : 0.14) * edgeFade;
          ctx.strokeStyle = `rgba(11, 13, 18, ${alpha.toFixed(3)})`;
        }
        ctx.stroke();
      }

      // Cobalt precision playhead needle
      ctx.beginPath();
      ctx.moveTo(cursorX, 5);
      ctx.lineTo(cursorX, cssH - 6);
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#1652F0";
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cursorX, 6, 3, 0, Math.PI * 2);
      ctx.fillStyle = "#1652F0";
      ctx.fill();
    }

    ctx.restore();
  }

  resize();
  window.addEventListener("resize", resize);
  return { resize, draw };
}

function initPortfolioVernier(root) {
  const wrap = root.querySelector(".vernier-canvas-wrap");
  const canvas = root.querySelector(".vernier-canvas");
  const readout = root.querySelector("[data-vernier-readout]");
  const unit = root.querySelector("[data-vernier-unit]");
  const buttons = Array.from(root.querySelectorAll("[data-vernier-stop]"));
  if (!wrap || !canvas) return;

  const cards = [
    document.getElementById("pomu"),
    document.getElementById("todaycn"),
  ].filter(Boolean);

  const labels = [
    { code: "01.00", text: "POMU · v0.50" },
    { code: "02.00", text: "今日待办 · v1.1" },
  ];

  const renderer = createVernierCanvasRenderer(canvas);
  let targetVal = 0;
  let currentVal = 0;
  let dragging = false;
  let dragStartX = 0;
  let dragStartVal = 0;
  let lastTime = 0;
  let activeStop = 0;

  function syncStopUI(val) {
    const idx = val < 0.5 ? 0 : 1;
    if (readout) {
      readout.textContent = (1 + clamp(val, 0, 1)).toFixed(2).padStart(5, "0");
    }
    if (unit && labels[idx]) {
      unit.textContent = labels[idx].text;
    }
    if (idx !== activeStop) {
      activeStop = idx;
      buttons.forEach((b, i) => b.classList.toggle("is-active", i === idx));
      cards.forEach((c, i) => c.classList.toggle("is-highlighted", i === idx));
    }
  }

  buttons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const stopVal = Number(btn.dataset.vernierStop || 0);
      targetVal = clamp(stopVal, 0, 1);
      const targetId = btn.dataset.scrollTarget;
      if (targetId) {
        const el = document.getElementById(targetId);
        if (el) el.scrollIntoView({ behavior: REDUCED_MOTION.matches ? "auto" : "smooth", block: "center" });
      }
    });
  });

  wrap.addEventListener("pointerdown", (e) => {
    dragging = true;
    dragStartX = e.clientX;
    dragStartVal = targetVal;
    wrap.setPointerCapture(e.pointerId);
  });

  wrap.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    const dx = e.clientX - dragStartX;
    targetVal = clamp(dragStartVal - dx / 260, 0, 1);
  });

  function endDrag() {
    if (!dragging) return;
    dragging = false;
    // Magnetic detent snap to 0 or 1
    targetVal = targetVal < 0.5 ? 0 : 1;
  }

  wrap.addEventListener("pointerup", endDrag);
  wrap.addEventListener("pointercancel", endDrag);

  // Sync vernier subtly when user hovers over product cards
  cards.forEach((card, idx) => {
    card.addEventListener("pointerenter", () => {
      if (!dragging) targetVal = idx;
    });
  });

  // Initialize first highlight
  if (cards[0]) cards[0].classList.add("is-highlighted");
  if (buttons[0]) buttons[0].classList.add("is-active");

  function tick(now) {
    requestAnimationFrame(tick);
    const dt = lastTime ? Math.min(now - lastTime, 48) : 16.67;
    lastTime = now;

    if (REDUCED_MOTION.matches) {
      currentVal = targetVal;
    } else {
      const alpha = 1 - Math.exp(-dt / 72);
      currentVal += (targetVal - currentVal) * alpha;
    }

    renderer.draw(currentVal, { isVideo: false, active: dragging });
    syncStopUI(currentVal);
  }

  requestAnimationFrame(tick);
}

/* ==========================================================================
   4. Precision Video Player with Magnetic Vernier Timeline (/pomu/ & /todaycn/)
   ========================================================================== */

function initVernierVideoPlayer(player) {
  const video = player.querySelector(".dg-player-video");
  const canvasWrap = player.querySelector(".vernier-canvas-wrap");
  const canvas = player.querySelector(".vernier-canvas");
  const toggleBtn = player.querySelector("[data-player-toggle]");
  const toggleLabel = player.querySelector("[data-player-label]");
  const timeCurrent = player.querySelector("[data-player-current]");
  const timeTotal = player.querySelector("[data-player-total]");
  const fullscreenBtn = player.querySelector("[data-player-fullscreen]");
  const statusEl = player.querySelector(".dg-demo-status");

  if (!video || !canvas || !canvasWrap) return;

  const renderer = createVernierCanvasRenderer(canvas);
  let dragging = false;
  let displayFrac = 0;
  let lastTime = 0;

  function syncPlayState() {
    if (!toggleBtn || !toggleLabel) return;
    if (video.ended) {
      toggleBtn.dataset.state = "replay";
      toggleLabel.textContent = "重新播放";
    } else if (video.paused) {
      toggleBtn.dataset.state = "play";
      toggleLabel.textContent = video.currentTime > 0 ? "继续播放" : "播放演示";
    } else {
      toggleBtn.dataset.state = "pause";
      toggleLabel.textContent = "暂停演示";
    }
  }

  function syncTimeText() {
    const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
    if (timeCurrent) timeCurrent.textContent = formatMonoTime(video.currentTime);
    if (timeTotal) timeTotal.textContent = `/ ${formatMonoTime(dur)}`;
  }

  function scrubToClientX(clientX) {
    const dur = video.duration;
    if (!Number.isFinite(dur) || dur <= 0) return;
    const rect = canvasWrap.getBoundingClientRect();
    const frac = clamp((clientX - rect.left - 12) / Math.max(rect.width - 24, 1), 0, 1);
    video.currentTime = frac * dur;
    syncTimeText();
  }

  canvasWrap.addEventListener("pointerdown", (e) => {
    dragging = true;
    canvasWrap.setPointerCapture(e.pointerId);
    scrubToClientX(e.clientX);
  });

  canvasWrap.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    scrubToClientX(e.clientX);
  });

  canvasWrap.addEventListener("pointerup", () => {
    dragging = false;
  });
  canvasWrap.addEventListener("pointercancel", () => {
    dragging = false;
  });

  if (toggleBtn) {
    toggleBtn.addEventListener("click", async () => {
      if (!video.paused) {
        video.pause();
        return;
      }
      if (video.ended) video.currentTime = 0;
      try {
        await video.play();
        if (statusEl) statusEl.hidden = true;
      } catch {
        if (statusEl) statusEl.hidden = false;
      }
    });
  }

  if (fullscreenBtn) {
    fullscreenBtn.addEventListener("click", async (e) => {
      if (document.fullscreenEnabled && video.requestFullscreen) {
        e.preventDefault();
        try {
          await video.requestFullscreen();
        } catch {
          window.location.assign(fullscreenBtn.href);
        }
      } else if (video.webkitSupportsFullscreen && video.webkitEnterFullscreen) {
        e.preventDefault();
        video.webkitEnterFullscreen();
      }
    });
  }

  document.addEventListener("fullscreenchange", () => {
    video.controls = document.fullscreenElement === video;
  });
  video.addEventListener("webkitbeginfullscreen", () => {
    video.controls = true;
  });
  video.addEventListener("webkitendfullscreen", () => {
    video.controls = false;
  });

  ["loadedmetadata", "durationchange", "timeupdate", "play", "pause", "ended"].forEach((ev) => {
    video.addEventListener(ev, () => {
      syncPlayState();
      syncTimeText();
    });
  });

  video.addEventListener("error", () => {
    if (statusEl) statusEl.hidden = false;
    if (toggleBtn) toggleBtn.disabled = true;
  });

  video.controls = false;
  syncPlayState();
  syncTimeText();

  if (player.dataset.autoplay === "true" && !REDUCED_MOTION.matches) {
    video.play().catch(() => syncPlayState());
  }

  function tick(now) {
    requestAnimationFrame(tick);
    const dt = lastTime ? Math.min(now - lastTime, 48) : 16.67;
    lastTime = now;
    const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
    const targetFrac = dur > 0 ? clamp(video.currentTime / dur, 0, 1) : 0;

    if (REDUCED_MOTION.matches || dragging) {
      displayFrac = targetFrac;
    } else {
      displayFrac += (targetFrac - displayFrac) * (1 - Math.exp(-dt / 45));
    }

    renderer.draw(displayFrac, { tickCount: 60, isVideo: true, active: dragging });
  }

  requestAnimationFrame(tick);
}

/* ==========================================================================
   5. Weighted Exponential-Damping Theater Stages & Auto-Pausing Previews
   ========================================================================== */

function initDampedStage(stage) {
  let goalX = 0;
  let goalY = 0;
  let goalActive = 0;
  let x = 0;
  let y = 0;
  let active = 0;
  let raf = 0;
  let lastTime = 0;

  function render(now) {
    const dt = lastTime ? Math.min(now - lastTime, 48) : 16.67;
    lastTime = now;
    const alpha = 1 - Math.exp(-dt / 85);

    x += (goalX - x) * alpha;
    y += (goalY - y) * alpha;
    active += (goalActive - active) * alpha;

    const moving =
      Math.max(Math.abs(goalX - x), Math.abs(goalY - y), Math.abs(goalActive - active)) > 0.002;
    if (!moving) {
      x = goalX;
      y = goalY;
      active = goalActive;
    }

    stage.style.setProperty("--tilt-x", x.toFixed(4));
    stage.style.setProperty("--tilt-y", y.toFixed(4));
    stage.style.setProperty("--tilt-active", active.toFixed(4));

    raf = moving ? requestAnimationFrame(render) : 0;
    if (!raf) lastTime = 0;
  }

  function kick(nx, ny, na) {
    goalX = nx;
    goalY = ny;
    goalActive = na;
    if (!raf) raf = requestAnimationFrame(render);
  }

  stage.addEventListener(
    "pointermove",
    (e) => {
      if (REDUCED_MOTION.matches || !FINE_POINTER.matches || e.pointerType === "touch") return;
      const rect = stage.getBoundingClientRect();
      const nx = clamp(((e.clientX - rect.left) / rect.width) * 2 - 1, -1, 1);
      const ny = clamp(((e.clientY - rect.top) / rect.height) * 2 - 1, -1, 1);
      kick(nx, ny, 1);
    },
    { passive: true }
  );

  function reset() {
    kick(0, 0, 0);
  }

  stage.addEventListener("pointerleave", reset);
  stage.addEventListener("pointercancel", reset);
}

function initViewportPreviews() {
  for (const video of document.querySelectorAll("video[data-viewport-play]")) {
    video.autoplay = false;
    let inView = false;

    function sync() {
      if (inView && !document.hidden && !REDUCED_MOTION.matches) {
        if (video.paused) video.play().catch(() => {});
      } else {
        video.pause();
      }
    }

    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      sync();
    });
    observer.observe(video);
    document.addEventListener("visibilitychange", sync);
    REDUCED_MOTION.addEventListener("change", sync);
  }
}

/* ==========================================================================
   Boot
   ========================================================================== */

document.querySelectorAll("[data-liquid-dock]").forEach(initLiquidGlassDock);
document.querySelectorAll("[data-vernier-portfolio]").forEach(initPortfolioVernier);
document.querySelectorAll("[data-vernier-player]").forEach(initVernierVideoPlayer);
document.querySelectorAll("[data-damped-stage]").forEach(initDampedStage);
initViewportPreviews();
