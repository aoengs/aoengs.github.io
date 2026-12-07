const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const motionScenes = document.querySelectorAll("[data-motion-scene]");

function followPointer(scene) {
  let goalX = 0;
  let goalY = 0;
  let goalGlow = 0;
  let x = 0;
  let y = 0;
  let glow = 0;
  let frame = 0;
  let lastTime = 0;

  function render(time) {
    const elapsed = lastTime ? Math.min(time - lastTime, 48) : 16;
    lastTime = time;
    const easing = 1 - Math.exp(-elapsed / 80);
    x += (goalX - x) * easing;
    y += (goalY - y) * easing;
    glow += (goalGlow - glow) * easing;

    const moving = Math.max(Math.abs(goalX - x), Math.abs(goalY - y), Math.abs(goalGlow - glow)) > 0.003;
    if (!moving) {
      x = goalX;
      y = goalY;
      glow = goalGlow;
    }

    scene.style.setProperty("--scene-x", x.toFixed(4));
    scene.style.setProperty("--scene-y", y.toFixed(4));
    scene.style.setProperty("--scene-glow", glow.toFixed(4));

    frame = moving ? requestAnimationFrame(render) : 0;
    if (!frame) lastTime = 0;
  }

  function update(nextX, nextY, nextGlow) {
    goalX = nextX;
    goalY = nextY;
    goalGlow = nextGlow;
    if (!frame) frame = requestAnimationFrame(render);
  }

  scene.addEventListener("pointermove", event => {
    if (reducedMotion.matches || !finePointer.matches || event.pointerType === "touch") return;
    const rect = scene.getBoundingClientRect();
    const relativeX = 2 * (event.clientX - rect.left) / rect.width - 1;
    const relativeY = 2 * (event.clientY - rect.top) / rect.height - 1;
    update(relativeX, relativeY, 1);
  }, { passive: true });

  function reset() {
    if (reducedMotion.matches || !finePointer.matches) {
      cancelAnimationFrame(frame);
      frame = 0;
      lastTime = 0;
      goalX = goalY = goalGlow = x = y = glow = 0;
      scene.style.removeProperty("--scene-x");
      scene.style.removeProperty("--scene-y");
      scene.style.removeProperty("--scene-glow");
      return;
    }

    update(0, 0, 0);
  }

  scene.addEventListener("pointerleave", reset);
  scene.addEventListener("pointercancel", reset);
  finePointer.addEventListener("change", reset);
  reducedMotion.addEventListener("change", reset);
}

const firstView = new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    entry.target.classList.add("scene-in-view");
    firstView.unobserve(entry.target);
  }
}, { threshold: 0.25 });

for (const scene of motionScenes) {
  followPointer(scene);
  if (scene.classList.contains("pomu-stage")) firstView.observe(scene);
}

for (const preview of document.querySelectorAll(".project-preview")) {
  // Pause previews outside the viewport or when motion is disabled.
  preview.autoplay = false;
  let inView = false;

  function syncPlayback() {
    if (inView && !document.hidden && !reducedMotion.matches) {
      if (preview.paused) preview.play().catch(() => {});
    } else {
      preview.pause();
    }
  }

  const visibility = new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    syncPlayback();
  });
  visibility.observe(preview);
  document.addEventListener("visibilitychange", syncPlayback);
  reducedMotion.addEventListener("change", syncPlayback);
}
