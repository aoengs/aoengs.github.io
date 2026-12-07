const demo = document.querySelector(".showcase");
const video = demo.querySelector(".demo-video");
const controls = demo.querySelector(".demo-controls");
const toggle = demo.querySelector(".demo-toggle");
const label = demo.querySelector(".demo-toggle-label");
const seek = demo.querySelector(".demo-seek");
const time = demo.querySelector(".demo-time");
const enlarge = demo.querySelector(".demo-enlarge");
const status = demo.querySelector(".demo-status");

function formatTime(value) {
  const seconds = Math.floor(value);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function updateControls() {
  const hasDuration = Number.isFinite(video.duration);
  seek.disabled = !hasDuration;
  seek.max = hasDuration ? video.duration : 0;
  seek.value = video.currentTime;
  seek.setAttribute("aria-valuetext", formatTime(video.currentTime));
  time.textContent = hasDuration
    ? `${formatTime(video.currentTime)} / ${formatTime(video.duration)}`
    : "0:00";

  if (video.ended) {
    toggle.dataset.state = "replay";
    label.textContent = "重新播放";
  } else if (video.paused) {
    toggle.dataset.state = "play";
    label.textContent = video.currentTime > 0 ? "继续播放" : "播放演示";
  } else {
    toggle.dataset.state = "pause";
    label.textContent = "暂停演示";
  }
}

toggle.addEventListener("click", async () => {
  if (!video.paused) {
    video.pause();
    return;
  }

  if (video.ended) video.currentTime = 0;
  try {
    await video.play();
    status.hidden = true;
  } catch {
    status.hidden = false;
  }
});

seek.addEventListener("input", () => {
  video.currentTime = Number(seek.value);
});

enlarge.addEventListener("click", async (event) => {
  if (document.fullscreenEnabled && video.requestFullscreen) {
    event.preventDefault();
    try {
      await video.requestFullscreen();
    } catch {
      window.location.assign(enlarge.href);
    }
  } else if (video.webkitSupportsFullscreen && video.webkitEnterFullscreen) {
    event.preventDefault();
    video.webkitEnterFullscreen();
  }
});

document.addEventListener("fullscreenchange", () => {
  video.controls = document.fullscreenElement === video;
});
video.addEventListener("webkitbeginfullscreen", () => { video.controls = true; });
video.addEventListener("webkitendfullscreen", () => { video.controls = false; });

for (const event of ["loadedmetadata", "durationchange", "timeupdate", "play", "pause", "ended"]) {
  video.addEventListener(event, updateControls);
}
video.addEventListener("error", () => {
  status.hidden = false;
  toggle.disabled = true;
});

video.controls = false;
controls.hidden = false;
updateControls();

if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
  video.play().catch(() => {
    // Browsers can require a click even for muted playback.
    updateControls();
  });
}
