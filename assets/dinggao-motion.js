/**
 * WorkBailey · Dinggao (定稿) Optical & Physical Motion Engine
 * Zero-dependency ES module:
 *   1. Compact Floating WebGL2 Liquid Glass Dock (Canvas 2D icons + WebGL2 Snell refraction & RGB dispersion)
 *   2. Magnetic Vernier Precision Timeline (Video scrubber on product detail pages)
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
   1. Monochrome Linear Vector Icons (Canvas 2D Layer for Floating Glass Dock)
   ========================================================================== */

function drawDockIcon(ctx, type, cx, cy, active) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = active ? "#1652F0" : "#0B0D12";
  ctx.fillStyle = active ? "#1652F0" : "#0B0D12";
  ctx.lineWidth = 1.55;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  if (type === "home") {
    const s = 5.4;
    const g = 2.2;
    const drawR = (x, y) => {
      ctx.beginPath();
      ctx.roundRect(x, y, s, s, 1.5);
      ctx.stroke();
    };
    drawR(-s - g / 2, -s - g / 2);
    drawR(g / 2, -s - g / 2);
    drawR(-s - g / 2, g / 2);
    drawR(g / 2, g / 2);
  } else if (type === "pomu") {
    ctx.beginPath();
    ctx.moveTo(0, 1.5);
    ctx.bezierCurveTo(-3.5, -7.8, -10.5, -7, -9.2, -0.8);
    ctx.bezierCurveTo(-8.2, 2.6, -3.5, 3.4, 0, 1.5);
    ctx.moveTo(0, 1.5);
    ctx.bezierCurveTo(3.5, -7.8, 10.5, -7, 9.2, -0.8);
    ctx.bezierCurveTo(8.2, 2.6, 3.5, 3.4, 0, 1.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -5.8);
    ctx.lineTo(0, 7.2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -7.2, 1.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (type === "today") {
    ctx.beginPath();
    ctx.moveTo(-8.2, 1.2);
    ctx.lineTo(8.6, -6.5);
    ctx.lineTo(2.4, 7.2);
    ctx.lineTo(-1.2, 1.8);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-1.2, 1.8);
    ctx.lineTo(8.6, -6.5);
    ctx.stroke();
  } else if (type === "install") {
    ctx.beginPath();
    ctx.moveTo(0, -7.2);
    ctx.lineTo(0, 2.8);
    ctx.moveTo(-3.6, -0.6);
    ctx.lineTo(0, 3.0);
    ctx.lineTo(3.6, -0.6);
    ctx.moveTo(-7.2, 4.8);
    ctx.lineTo(-7.2, 6.6);
    ctx.lineTo(7.2, 6.6);
    ctx.lineTo(7.2, 4.8);
    ctx.stroke();
  } else if (type === "github") {
    ctx.beginPath();
    ctx.arc(-4.8, -5.2, 2.0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-4.8, 5.2, 2.0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(4.8, -2.0, 2.0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-4.8, -3.2);
    ctx.lineTo(-4.8, 3.2);
    ctx.moveTo(4.8, 0.0);
    ctx.bezierCurveTo(4.8, 3.8, -4.8, 1.6, -4.8, 3.8);
    ctx.stroke();
  }

  ctx.restore();
}

/* ==========================================================================
   2. Compact Floating WebGL2 Liquid Glass Dock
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
uniform vec2 u_lensPos;
uniform vec2 u_lensHalf;
uniform float u_lensRad;
uniform float u_velX;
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

  float stretch = clamp(abs(u_velX) * 0.0085, 0.0, 0.11);
  vec2 halfSize = vec2(u_lensHalf.x * (1.0 + stretch), u_lensHalf.y * (1.0 - stretch * 0.30));
  float rad = min(u_lensRad, min(halfSize.x, halfSize.y));

  vec2 p = px - u_lensPos;
  float d = sdRoundBox(p, halfSize, rad);

  vec3 baseCol = texture(u_tex, v_uv).rgb;

  // Dual-layer physical shadow under the floating glass lens
  float dAmb = sdRoundBox(p - vec2(0.0, 5.0), halfSize * 0.96, rad);
  float ambShadow = smoothstep(18.0, -3.0, dAmb) * 0.085;

  float dTrans = sdRoundBox(p - vec2(u_velX * 0.06, 8.0), halfSize * 0.88, rad);
  float transShadow = smoothstep(22.0, -2.0, dTrans) * 0.068;

  vec3 col = baseCol;
  float outside = smoothstep(-0.5, 1.5, d);
  col = mix(col, vec3(0.04, 0.05, 0.08), ambShadow * outside);
  col = mix(col, vec3(0.09, 0.32, 0.94), transShadow * outside);

  float mask = 1.0 - smoothstep(-1.0, 1.0, d);
  if (mask > 0.001) {
    float rimWidth = clamp(halfSize.y * 0.25, 8.0, 13.0);
    float tRim = clamp(1.0 + d / rimWidth, 0.0001, 1.0);
    float bevelCurve = tRim * tRim * sqrt(tRim);

    vec2 n = calcNormal(p, halfSize, rad);

    vec2 magOffset = -p * 0.042 * (1.0 - bevelCurve * 0.72);
    vec2 refractBase = -n * (bevelCurve * 12.0);

    float disp = bevelCurve * 2.3;
    vec2 uvR = clamp((px + magOffset + refractBase * 0.90 - n * disp) / u_res, 0.002, 0.998);
    vec2 uvG = clamp((px + magOffset + refractBase * 1.00) / u_res, 0.002, 0.998);
    vec2 uvB = clamp((px + magOffset + refractBase * 1.11 + n * disp) / u_res, 0.002, 0.998);

    vec3 refracted;
    refracted.r = texture(u_tex, uvR).r;
    refracted.g = texture(u_tex, uvG).g;
    refracted.b = texture(u_tex, uvB).b;

    float fresnel = tRim * tRim * tRim;
    float topLight = clamp(-n.y * 0.72 - n.x * 0.22 + 0.34, 0.0, 1.0);
    float bottomLight = clamp(n.y * 0.8 + 0.15, 0.0, 1.0);

    vec3 glassCol = mix(refracted, vec3(0.985, 0.993, 1.0), 0.11);
    vec3 topSpecular = vec3(1.0) * fresnel * (0.60 * topLight + 0.10);
    vec3 iceEdge = vec3(0.35, 0.65, 1.0) * fresnel * (0.20 + 0.07 * sin(u_time * 1.1 + p.x * 0.025));

    float edgeLine = smoothstep(-2.2, -0.6, d) * (1.0 - smoothstep(-0.6, 0.6, d));
    vec3 rimStroke = mix(vec3(0.06, 0.10, 0.18), vec3(0.09, 0.32, 0.94), 0.55) * edgeLine * 0.28;
    vec3 bottomDepth = vec3(0.08, 0.16, 0.34) * fresnel * bottomLight * 0.07;
    float sheen = smoothstep(-halfSize.y, halfSize.y * 0.35, -p.y - p.x * 0.18) * 0.04;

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

function initFloatingGlassDock(wrap) {
  const canvas = wrap.querySelector("canvas");
  const links = Array.from(wrap.querySelectorAll(".dg-floating-dock-links a"));
  if (!canvas || links.length === 0) return;

  const items = links.map((a, idx) => ({
    index: idx,
    label: a.dataset.label || a.textContent.trim(),
    icon: a.dataset.icon || "home",
    isCurrent: a.getAttribute("aria-current") === "page",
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

  let cssW = 376;
  let cssH = 68;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  const defaultIdx = Math.max(0, items.findIndex((i) => i.isCurrent));
  let hoveredIdx = defaultIdx;
  let lastPaintedIdx = -1;

  function slotCenterX(idx) {
    const padX = 12;
    const usable = cssW - padX * 2;
    const step = usable / items.length;
    return padX + step * (idx + 0.5);
  }

  function paintSourceCanvas(highlightIdx) {
    srcCanvas.width = Math.round(cssW * dpr);
    srcCanvas.height = Math.round(cssH * dpr);
    srcCtx.save();
    srcCtx.scale(dpr, dpr);

    // Pure white optical surface
    srcCtx.fillStyle = "#FFFFFF";
    srcCtx.fillRect(0, 0, cssW, cssH);

    // Subtle precision micro-ticks along top & bottom edges (every 5th taller)
    const tickCount = 30;
    for (let i = 0; i <= tickCount; i++) {
      const t = i / tickCount;
      const x = 18 + t * (cssW - 36);
      const isMajor = i % 5 === 0;
      const fade = Math.sin(t * Math.PI);
      const alpha = (isMajor ? 0.14 : 0.05) * fade;
      const len = isMajor ? 4 : 2;
      srcCtx.strokeStyle = `rgba(11, 13, 18, ${alpha.toFixed(3)})`;
      srcCtx.lineWidth = 1;
      srcCtx.beginPath();
      srcCtx.moveTo(x, 0.5);
      srcCtx.lineTo(x, 0.5 + len);
      srcCtx.moveTo(x, cssH - 0.5);
      srcCtx.lineTo(x, cssH - 0.5 - len);
      srcCtx.stroke();
    }

    for (let i = 0; i < items.length; i++) {
      const cx = slotCenterX(i);
      const isActive = i === highlightIdx;
      drawDockIcon(srcCtx, items[i].icon, cx, cssH * 0.36, isActive);

      srcCtx.font = `${isActive ? 600 : 500} 10.5px "Inter", -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif`;
      srcCtx.textAlign = "center";
      srcCtx.textBaseline = "middle";
      srcCtx.fillStyle = isActive ? "#0B0D12" : "#646B7A";
      srcCtx.fillText(items[i].label, cx, cssH * 0.69);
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
    cssW = Math.max(240, Math.round(rect.width));
    cssH = Math.max(58, Math.round(rect.height));
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    if (gl) gl.viewport(0, 0, canvas.width, canvas.height);
    paintSourceCanvas(hoveredIdx);
  }

  let isPointerInside = false;
  let lastInteractMs = 0;
  let pointerTargetX = slotCenterX(defaultIdx);
  let lensX = pointerTargetX;
  let lensVelX = 0;
  let lastFrameTime = 0;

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
    pointerTargetX = clamp(e.clientX - rect.left, 36, cssW - 36);
    lastInteractMs = performance.now();
  });

  wrap.addEventListener(
    "pointermove",
    (e) => {
      if (REDUCED_MOTION.matches) return;
      isPointerInside = true;
      const rect = wrap.getBoundingClientRect();
      pointerTargetX = clamp(e.clientX - rect.left, 36, cssW - 36);
      lastInteractMs = performance.now();
    },
    { passive: true }
  );

  wrap.addEventListener("pointerleave", () => {
    isPointerInside = false;
    pointerTargetX = slotCenterX(defaultIdx);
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
      pointerTargetX = slotCenterX(defaultIdx);
      lastInteractMs = performance.now();
    });
  });

  function renderFallback2D() {
    const ctx2d = canvas.getContext("2d");
    if (!ctx2d) return;
    ctx2d.clearRect(0, 0, canvas.width, canvas.height);
    ctx2d.drawImage(srcCanvas, 0, 0);
  }

  function tick(now) {
    requestAnimationFrame(tick);
    if (document.hidden) {
      lastFrameTime = now;
      return;
    }

    const dt = lastTimeDelta(now);
    const sec = now * 0.001;

    // Rest quietly on the active page when idle (with ultra-subtle physical breath),
    // and smoothly follow cursor with exponential damping on interaction.
    let targetX = pointerTargetX;
    if (REDUCED_MOTION.matches) {
      targetX = slotCenterX(defaultIdx);
      lensX = targetX;
      lensVelX = 0;
    } else if (!isPointerInside && now - lastInteractMs > 800) {
      targetX = slotCenterX(defaultIdx) + Math.sin(sec * ((Math.PI * 2) / 5.2)) * 2.2;
    }

    const prevX = lensX;
    const alpha = 1 - Math.exp(-dt / 52);
    lensX += (targetX - lensX) * alpha;
    const instVel = ((lensX - prevX) / Math.max(dt, 1)) * 16.67;
    lensVelX = lerp(lensVelX, instVel, 1 - Math.exp(-dt / 48));

    const idx = nearestIndex(lensX);
    if (idx !== lastPaintedIdx) {
      hoveredIdx = idx;
      paintSourceCanvas(hoveredIdx);
    }

    if (gl && glState) {
      const slotW = (cssW - 24) / items.length;
      const lensHalfW = clamp(slotW * 0.48, 34, 46) * dpr;
      const lensHalfH = (cssH * 0.42) * dpr;

      gl.useProgram(glState.prog);
      gl.bindVertexArray(glState.vao);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, glState.tex);
      gl.uniform1i(glState.uTex, 0);
      gl.uniform2f(glState.uRes, canvas.width, canvas.height);
      gl.uniform2f(glState.uLensPos, lensX * dpr, cssH * 0.5 * dpr);
      gl.uniform2f(glState.uLensHalf, lensHalfW, lensHalfH);
      gl.uniform1f(glState.uLensRad, 16.0 * dpr);
      gl.uniform1f(glState.uVelX, lensVelX);
      gl.uniform1f(glState.uTime, sec);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    } else {
      renderFallback2D();
    }
  }

  function lastTimeDelta(now) {
    const dt = lastFrameTime ? Math.min(now - lastFrameTime, 40) : 16.67;
    lastFrameTime = now;
    return dt;
  }

  resize();
  window.addEventListener("resize", resize);
  requestAnimationFrame(tick);
}

/* ==========================================================================
   3. Magnetic Vernier Precision Timeline (Product Detail Video Scrubber)
   ========================================================================== */

function createVernierTimeline(canvas) {
  const ctx = canvas.getContext("2d");
  let cssW = 500;
  let cssH = 44;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);

  function resize() {
    const rect = canvas.getBoundingClientRect();
    cssW = Math.max(180, Math.round(rect.width));
    cssH = Math.max(36, Math.round(rect.height));
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
  }

  function draw(value01) {
    if (!ctx) return;
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, cssW, cssH);

    const tickCount = 60;
    const midY = cssH * 0.52;
    const startX = 10;
    const usableW = cssW - 20;
    const cursorX = startX + clamp(value01, 0, 1) * usableW;

    for (let i = 0; i <= tickCount; i++) {
      const frac = i / tickCount;
      const x = startX + frac * usableW;
      const isFifth = i % 5 === 0;
      const isTenth = i % 10 === 0;

      const edgeDist = Math.min(frac, 1 - frac);
      const edgeFade = clamp(edgeDist / 0.08, 0.25, 1);
      const passed = frac <= value01;
      const nearHead = clamp(1 - Math.abs(x - cursorX) / 24, 0, 1);

      const h = (isTenth ? 18 : isFifth ? 13 : 7) + nearHead * 3.5;
      const yTop = midY - h * 0.5;

      ctx.beginPath();
      ctx.moveTo(x, yTop);
      ctx.lineTo(x, yTop + h);
      ctx.lineWidth = isFifth ? 1.35 : 1;

      if (passed) {
        const alpha = (isFifth ? 0.88 : 0.48) * edgeFade;
        ctx.strokeStyle = `rgba(22, 82, 240, ${alpha.toFixed(3)})`;
      } else {
        const alpha = (isTenth ? 0.44 : isFifth ? 0.28 : 0.14) * edgeFade;
        ctx.strokeStyle = `rgba(11, 13, 18, ${alpha.toFixed(3)})`;
      }
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.moveTo(cursorX, 4);
    ctx.lineTo(cursorX, cssH - 4);
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#1652F0";
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cursorX, 5, 2.8, 0, Math.PI * 2);
    ctx.fillStyle = "#1652F0";
    ctx.fill();

    ctx.restore();
  }

  resize();
  window.addEventListener("resize", resize);
  return { draw };
}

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

  const renderer = createVernierTimeline(canvas);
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
    const frac = clamp((clientX - rect.left - 10) / Math.max(rect.width - 20, 1), 0, 1);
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

  canvasWrap.addEventListener("pointerup", () => { dragging = false; });
  canvasWrap.addEventListener("pointercancel", () => { dragging = false; });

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
  video.addEventListener("webkitbeginfullscreen", () => { video.controls = true; });
  video.addEventListener("webkitendfullscreen", () => { video.controls = false; });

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

    renderer.draw(displayFrac);
  }

  requestAnimationFrame(tick);
}

/* ==========================================================================
   4. Weighted Exponential-Damping Theater Stages & Viewport-Aware Previews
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

  function reset() { kick(0, 0, 0); }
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

document.querySelectorAll("[data-floating-dock]").forEach(initFloatingGlassDock);
document.querySelectorAll("[data-vernier-player]").forEach(initVernierVideoPlayer);
document.querySelectorAll("[data-damped-stage]").forEach(initDampedStage);
initViewportPreviews();
