### 2. Исправленный файл `script.js` (скопируй полностью)

```javascript
document.addEventListener("DOMContentLoaded", () => {
  const refreshIcons = () => {
    if (window.lucide) window.lucide.createIcons();
  };
  refreshIcons();

  const canvas = document.getElementById("previewCanvas");
  const ctx = canvas.getContext("2d");

  const state = {
    clips: new Array(),
    selectedClipId: null,
    currentTime: 0,
    duration: 10,
    isPlaying: false,
    pxPerSec: 80,
    snapEnabled: true,
    fps: 30,
    lastFrameTime: 0,
    isExporting: false,
    mediaRecorder: null
  };

  const TRACK_OFFSET_PX = 130;

  const easingFunctions = {
    linear: (t) => t,
    easeIn: (t) => t * t,
    easeOut: (t) => t * (2 - t),
    bezier: (t) => (t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t)
  };

  function getClipPropsAtTime(clip, localTime) {
    const base = {
      x: clip.x,
      y: clip.y,
      scale: clip.scale,
      rotation: clip.rotation,
      opacity: clip.opacity
    };

    if (!clip.keyframes || clip.keyframes.length === 0) return base;

    const sorted = [...clip.keyframes].sort((a, b) => a.time - b.time);
    if (localTime <= sorted[0].time) return { ...base, ...sorted[0].props };
    if (localTime >= sorted[sorted.length - 1].time) {
      return { ...base, ...sorted[sorted.length - 1].props };
    }

    for (let i = 0; i < sorted.length - 1; i++) {
      const k1 = sorted[i];
      const k2 = sorted[i + 1];
      if (localTime >= k1.time && localTime <= k2.time) {
        const span = k2.time - k1.time || 0.001;
        const rawT = (localTime - k1.time) / span;
        const easeFn = easingFunctions[clip.easing] || easingFunctions.linear;
        const t = easeFn(rawT);

        return {
          x: k1.props.x + (k2.props.x - k1.props.x) * t,
          y: k1.props.y + (k2.props.y - k1.props.y) * t,
          scale: k1.props.scale + (k2.props.scale - k1.props.scale) * t,
          rotation: k1.props.rotation + (k2.props.rotation - k1.props.rotation) * t,
          opacity: k1.props.opacity + (k2.props.opacity - k1.props.opacity) * t
        };
      }
    }
    return base;
  }

  function initDemoProject() {
    state.clips = [
      {
        id: "demo-bg",
        name: "Неоновый фон (Демо)",
        type: "demo",
        track: 1,
        start: 0,
        duration: 8,
        x: canvas.width / 2,
        y: canvas.height / 2,
        scale: 100,
        rotation: 0,
        opacity: 100,
        speed: 1,
        brightness: 100,
        contrast: 110,
        saturation: 120,
        temp: 0,
        vignette: 25,
        easing: "bezier",
        keyframes: new Array()
      },
      {
        id: "demo-text",
        name: "Титры ClipForge",
        type: "text",
        text: "CLIPFORGE — МОНТАЖ В БРАУЗЕРЕ",
        color: "#00d2ff",
        fontSize: 64,
        track: 2,
        start: 0.5,
        duration: 6.5,
        x: canvas.width / 2,
        y: canvas.height / 2,
        scale: 100,
        rotation: 0,
        opacity: 100,
        speed: 1,
        brightness: 100,
        contrast: 100,
        saturation: 100,
        temp: 0,
        vignette: 0,
        easing: "bezier",
        keyframes: [
          {
            time: 0,
            props: { x: canvas.width / 2, y: canvas.height / 2 + 80, scale: 70, rotation: 0, opacity: 0 }
          },
          {
            time: 1.2,
            props: { x: canvas.width / 2, y: canvas.height / 2, scale: 105, rotation: 0, opacity: 100 }
          },
          {
            time: 5.5,
            props: { x: canvas.width / 2, y: canvas.height / 2, scale: 100, rotation: 0, opacity: 100 }
          }
        ]
      }
    ];
    state.selectedClipId = "demo-text";
    state.currentTime = 1.2;
    syncUI();
  }

  const mediaInput = document.getElementById("mediaInput");
  mediaInput.addEventListener("change", (e) => handleFiles(e.target.files));

  const dropZone = document.getElementById("dropZone");
  dropZone.addEventListener("dragover", (e) => {
    e.preventDefault();
    dropZone.classList.add("dragover");
  });
  dropZone.addEventListener("dragleave", () => dropZone.classList.remove("dragover"));
  dropZone.addEventListener("drop", (e) => {
    e.preventDefault();
    dropZone.classList.remove("dragover");
    handleFiles(e.dataTransfer.files);
  });

  function handleFiles(files) {
    Array.from(files).forEach((file) => {
      const url = URL.createObjectURL(file);
      const id = "clip-" + Date.now() + "-" + Math.floor(Math.random() * 1000);

      if (file.type.startsWith("video/")) {
        const video = document.createElement("video");
        video.src = url;
        video.muted = false;
        video.playsInline = true;
        video.onloadedmetadata = () => {
          const dur = Math.min(video.duration || 5, 60);
          addClipToTimeline({
            id,
            name: file.name,
            type: "video",
            element: video,
            track: 1,
            start: state.currentTime,
            duration: dur
          });
        };
      } else if (file.type.startsWith("image/")) {
        const img = new Image();
        img.src = url;
        img.onload = () => {
          addClipToTimeline({
            id,
            name: file.name,
            type: "image",
            element: img,
            track: 1,
            start: state.currentTime,
            duration: 5
          });
        };
      } else if (file.type.startsWith("audio/")) {
        const audio = new Audio(url);
        audio.onloadedmetadata = () => {
          addClipToTimeline({
            id,
            name: file.name,
            type: "audio",
            element: audio,
            track: 0,
            start: state.currentTime,
            duration: Math.min(audio.duration || 10, 60)
          });
        };
      }
    });
  }

  function addClipToTimeline(partial) {
    const clip = {
      x: canvas.width / 2,
      y: canvas.height / 2,
      scale: 100,
      rotation: 0,
      opacity: 100,
      speed: 1,
      brightness: 100,
      contrast: 100,
      saturation: 100,
      temp: 0,
      vignette: 0,
      easing: "linear",
      keyframes: new Array(),
      ...partial
    };
    state.clips.push(clip);
    state.selectedClipId = clip.id;
    recalcTotalDuration();
    syncUI();
  }

  document.getElementById("addTextBtn").addEventListener("click", () => {
    addClipToTimeline({
      id: "text-" + Date.now(),
      name: "Новый текст",
      type: "text",
      text: "Ваш заголовок",
      color: "#ffffff",
      fontSize: 64,
      track: 2,
      start: state.currentTime,
      duration: 4
    });
  });

  document.getElementById("resetDemoBtn").addEventListener("click", initDemoProject);

  function recalcTotalDuration() {
    let maxEnd = 10;
    state.clips.forEach((c) => {
      if (c.start + c.duration > maxEnd) maxEnd = Math.ceil(c.start + c.duration + 2);
    });
    state.duration = maxEnd;
  }

  document.getElementById("aspectSelect").addEventListener("change", (e) => {
    const val = e.target.value;
    if (val === "16:9") {
      canvas.width = 1280;
      canvas.height = 720;
    } else if (val === "9:16") {
      canvas.width = 720;
      canvas.height = 1280;
    } else {
      canvas.width = 1080;
      canvas.height = 1080;
    }
    renderFrame();
  });

  function renderFrame() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const activeClips = state.clips
      .filter((c) => state.currentTime >= c.start && state.currentTime <= c.start + c.duration)
      .sort((a, b) => a.track - b.track);

    activeClips.forEach((clip) => {
      const localTime = (state.currentTime - clip.start) * clip.speed;

      if (clip.type === "audio") {
        if (clip.element) {
          clip.element.playbackRate = clip.speed;
          if (state.isPlaying && clip.element.paused) {
            clip.element.currentTime = localTime % (clip.element.duration || 1);
            clip.element.play().catch(() => {});
          } else if (!state.isPlaying && !clip.element.paused) {
            clip.element.pause();
          }
        }
        return;
      }

      const props = getClipPropsAtTime(clip, state.currentTime - clip.start);

      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, props.opacity / 100));

      const sepia = clip.temp > 0 ? clip.temp * 0.4 : 0;
      const hue = clip.temp < 0 ? clip.temp * 0.5 : 0;
      ctx.filter = `brightness(${clip.brightness}%) contrast(${clip.contrast}%) saturate(${clip.saturation}%) sepia(${sepia}%) hue-rotate(${hue}deg)`;

      ctx.translate(props.x, props.y);
      ctx.rotate((props.rotation * Math.PI) / 180);
      const s = props.scale / 100;
      ctx.scale(s, s);

      if (clip.type === "demo") {
        const grad = ctx.createLinearGradient(-640, -360, 640, 360);
        const shift = Math.sin(state.currentTime * 1.5) * 0.2;
        grad.addColorStop(0, "#0f172a");
        grad.addColorStop(Math.max(0.1, Math.min(0.9, 0.5 + shift)), "#1e1b4b");
        grad.addColorStop(1, "#090d16");
        ctx.fillStyle = grad;
        ctx.fillRect(-canvas.width / 2, -canvas.height / 2, canvas.width, canvas.height);

        ctx.strokeStyle = "rgba(0, 210, 255, 0.14)";
        ctx.lineWidth = 2;
        for (let gx = -600; gx <= 600; gx += 100) {
          ctx.beginPath();
          ctx.moveTo(gx, -400);
          ctx.lineTo(gx, 400);
          ctx.stroke();
        }
      } else if (clip.type === "video" && clip.element) {
        const v = clip.element;
        v.playbackRate = clip.speed;
        if (state.isPlaying && v.paused) {
          v.currentTime = localTime % (v.duration || 1);
          v.play().catch(() => {});
        } else if (!state.isPlaying) {
          if (!v.paused) v.pause();
          if (Math.abs(v.currentTime - localTime) > 0.08 && v.duration) {
            v.currentTime = localTime % v.duration;
          }
}
const ratio = Math.min(canvas.width / v.videoWidth, canvas.height / v.videoHeight) || 1;
const w = v.videoWidth * ratio;
const h = v.videoHeight * ratio;
ctx.drawImage(v, -w / 2, -h / 2, w, h);
} else if (clip.type === "image" && clip.element) {
const img = clip.element;
const ratio = Math.min(canvas.width / img.width, canvas.height / img.height) || 1;
const w = img.width * ratio;
const h = img.height * ratio;
ctx.drawImage(img, -w / 2, -h / 2, w, h);
} else if (clip.type === "text") {
ctx.font = 800 ${clip.fontSize}px Inter, sans-serif;
ctx.fillStyle = clip.color;
ctx.textAlign = "center";
ctx.textBaseline = "middle";
ctx.shadowColor = "rgba(0,0,0,0.8)";
ctx.shadowBlur = 14;
ctx.fillText(clip.text, 0, 0);
}
if (clip.id === state.selectedClipId && !state.isExporting) {
ctx.filter = "none";
ctx.strokeStyle = "#00d2ff";
ctx.lineWidth = 3;
ctx.setLineDash([8, 6]);
ctx.strokeRect(-220, -70, 440, 140);
}
ctx.restore();
if (clip.vignette > 0) {
const rad = ctx.createRadialGradient(
canvas.width / 2, canvas.height / 2, canvas.width * 0.25,
canvas.width / 2, canvas.height / 2, canvas.width * 0.75
);
rad.addColorStop(0, "rgba(0,0,0,0)");
rad.addColorStop(1, rgba(0,0,0,${clip.vignette / 100}));
ctx.fillStyle = rad;
ctx.fillRect(0, 0, canvas.width, canvas.height);
}
});
state.clips.forEach((c) => {
if ((c.type === "video" || c.type === "audio") && c.element) {
if (state.currentTime < c.start || state.currentTime > c.start + c.duration) {
if (!c.element.paused) c.element.pause();
}
}
});
updateTimecodeDisplay();
updatePlayheadPosition();
}
let draggingOnCanvas = false;
let dragOffset = { x: 0, y: 0 };
canvas.addEventListener("mousedown", (e) => {
const rect = canvas.getBoundingClientRect();
const scaleX = canvas.width / rect.width;
const scaleY = canvas.height / rect.height;
const mx = (e.clientX - rect.left) * scaleX;
const my = (e.clientY - rect.top) * scaleY;
const active = state.clips
.filter((c) => c.type !== "audio" && state.currentTime >= c.start && state.currentTime <= c.start + c.duration)
.sort((a, b) => b.track - a.track);
for (const clip of active) {
const props = getClipPropsAtTime(clip, state.currentTime - clip.start);
if (Math.abs(mx - props.x) < 260 && Math.abs(my - props.y) < 150) {
state.selectedClipId = clip.id;
draggingOnCanvas = true;
dragOffset.x = mx - clip.x;
dragOffset.y = my - clip.y;
syncUI();
break;
}
}
});
window.addEventListener("mousemove", (e) => {
if (!draggingOnCanvas) return;
const clip = getSelectedClip();
if (!clip) return;
const rect = canvas.getBoundingClientRect();
const scaleX = canvas.width / rect.width;
const scaleY = canvas.height / rect.height;
clip.x = Math.round((e.clientX - rect.left) * scaleX - dragOffset.x);
clip.y = Math.round((e.clientY - rect.top) * scaleY - dragOffset.y);
updateInspectorValues();
renderFrame();
});
window.addEventListener("mouseup", () => {
draggingOnCanvas = false;
});
function getSelectedClip() {
return state.clips.find((c) => c.id === state.selectedClipId) || null;
}
function updateInspectorValues() {
const clip = getSelectedClip();
const noSel = document.getElementById("noSelectionMsg");
const controls = document.getElementById("clipControls");
if (!clip) {
noSel.hidden = false;
controls.hidden = true;
return;
}
noSel.hidden = true;
controls.hidden = false;
const textSec = document.getElementById("textSection");
if (clip.type === "text") {
textSec.hidden = false;
document.getElementById("propText").value = clip.text;
document.getElementById("propTextColor").value = clip.color;
document.getElementById("propFontSize").value = clip.fontSize;
} else {
textSec.hidden = true;
}
document.getElementById("propX").value = Math.round(clip.x);
document.getElementById("propY").value = Math.round(clip.y);
document.getElementById("propScale").value = clip.scale;
document.getElementById("propRotation").value = clip.rotation;
document.getElementById("propOpacity").value = clip.opacity;
document.getElementById("valOpacity").textContent = clip.opacity + "%";
document.getElementById("propEasing").value = clip.easing;
document.getElementById("propSpeed").value = clip.speed;
document.getElementById("propSpeedNum").value = clip.speed;
document.getElementById("propBrightness").value = clip.brightness;
document.getElementById("valBrightness").textContent = clip.brightness + "%";
document.getElementById("propContrast").value = clip.contrast;
document.getElementById("valContrast").textContent = clip.contrast + "%";
document.getElementById("propSaturation").value = clip.saturation;
document.getElementById("valSaturation").textContent = clip.saturation + "%";
document.getElementById("propTemp").value = clip.temp;
document.getElementById("valTemp").textContent = clip.temp;
document.getElementById("propVignette").value = clip.vignette;
document.getElementById("valVignette").textContent = clip.vignette + "%";
renderKeyframesList(clip);
}
function bindInspectorInput(id, prop, isFloat = false) {
document.getElementById(id).addEventListener("input", (e) => {
const clip = getSelectedClip();
if (!clip) return;
clip[prop] = isFloat
? parseFloat(e.target.value)
: (e.target.type === "text" || e.target.type === "color" || e.target.tagName === "SELECT"
? e.target.value
: parseInt(e.target.value, 10));
updateInspectorValues();
renderTimeline();
renderFrame();
});
}
bindInspectorInput("propText", "text");
bindInspectorInput("propTextColor", "color");
bindInspectorInput("propFontSize", "fontSize");
bindInspectorInput("propX", "x");
bindInspectorInput("propY", "y");
bindInspectorInput("propScale", "scale");
bindInspectorInput("propRotation", "rotation");
bindInspectorInput("propOpacity", "opacity");
bindInspectorInput("propEasing", "easing");
bindInspectorInput("propSpeed", "speed", true);
bindInspectorInput("propSpeedNum", "speed", true);
bindInspectorInput("propBrightness", "brightness");
bindInspectorInput("propContrast", "contrast");
bindInspectorInput("propSaturation", "saturation");
bindInspectorInput("propTemp", "temp");
bindInspectorInput("propVignette", "vignette");
document.getElementById("addKeyframeBtn").addEventListener("click", () => {
const clip = getSelectedClip();
if (!clip) return;
const relTime = Math.max(0, Number((state.currentTime - clip.start).toFixed(2)));
clip.keyframes = clip.keyframes.filter((k) => Math.abs(k.time - relTime) > 0.05);
clip.keyframes.push({
time: relTime,
props: {
x: clip.x,
y: clip.y,
scale: clip.scale,
rotation: clip.rotation,
opacity: clip.opacity
}
});
renderKeyframesList(clip);
renderFrame();
});
function renderKeyframesList(clip) {
const list = document.getElementById("keyframeList");
list.innerHTML = "";
clip.keyframes.forEach((kf, idx) => {
const chip = document.createElement("span");
chip.className = "kf-chip";
chip.textContent = ◆ ${kf.time}с ×;
chip.title = "Нажмите, чтобы удалить ключ";
chip.onclick = () => {
clip.keyframes.splice(idx, 1);
renderKeyframesList(clip);
renderFrame();
};
list.appendChild(chip);
});
}
function renderTimeline() {
const ruler = document.getElementById("timelineRuler");
const totalWidth = Math.max(1600, state.duration * state.pxPerSec + 300);
ruler.style.width = totalWidth + "px";
document.getElementById("timelineTracks").style.width = totalWidth + "px";
ruler.innerHTML = "";
for (let sec = 0; sec <= state.duration; sec++) {
const mark = document.createElement("div");
mark.className = "ruler-mark";
mark.style.left = TRACK_OFFSET_PX + sec * state.pxPerSec + "px";
mark.textContent = sec + "s";
ruler.appendChild(mark);
}
[0, 1, 2].forEach((t) => {
const lane = document.getElementById("lane-" + t);
if (lane) lane.innerHTML = "";
});
state.clips.forEach((clip) => {
const lane = document.getElementById("lane-" + clip.track);
if (!lane) return;
const el = document.createElement("div");
el.className = clip ${clip.type} ${clip.id === state.selectedClipId ? "selected" : ""};
el.style.left = clip.start * state.pxPerSec + "px";
el.style.width = Math.max(24, clip.duration * state.pxPerSec) + "px";
el.textContent = clip.name;
const resizer = document.createElement("div");
resizer.className = "clip-resize";
el.appendChild(resizer);
el.addEventListener("mousedown", (e) => {
e.stopPropagation();
state.selectedClipId = clip.id;
syncUI();
const startX = e.clientX;
const origStart = clip.start;
const origDur = clip.duration;
const isResizing = e.target === resizer;
const onMove = (ev) => {
const deltaSec = (ev.clientX - startX) / state.pxPerSec;
if (isResizing) {
clip.duration = Math.max(0.3, Number((origDur + deltaSec).toFixed(2)));
} else {
let nextStart = Math.max(0, origStart + deltaSec);
if (state.snapEnabled) {
if (Math.abs(nextStart - state.currentTime) < 0.2) nextStart = state.currentTime;
state.clips.forEach((other) => {
if (other.id !== clip.id) {
const endOther = other.start + other.duration;
if (Math.abs(nextStart - endOther) < 0.2) nextStart = endOther;
}
});
}
clip.start = Number(nextStart.toFixed(2));
}
recalcTotalDuration();
renderTimeline();
renderFrame();
};
const onUp = () => {
window.removeEventListener("mousemove", onMove);
window.removeEventListener("mouseup", onUp);
};
window.addEventListener("mousemove", onMove);
window.addEventListener("mouseup", onUp);
});
lane.appendChild(el);
});
updatePlayheadPosition();
renderMediaList();
}
function renderMediaList() {
const list = document.getElementById("mediaList");
list.innerHTML = "";
state.clips.forEach((c) => {
const item = document.createElement("div");
item.className = "media-item";
item.innerHTML = <span class="media-item-title">${c.name}</span><span>${c.duration.toFixed(1)}с</span>;
item.onclick = () => {
state.selectedClipId = c.id;
state.currentTime = c.start;
syncUI();
};
list.appendChild(item);
});
}
document.getElementById("timelineRuler").addEventListener("mousedown", (e) => {
const rect = e.currentTarget.getBoundingClientRect();
const x = e.clientX - rect.left - TRACK_OFFSET_PX;
state.currentTime = Math.max(0, Math.min(state.duration, x / state.pxPerSec));
renderFrame();
});
function updatePlayheadPosition() {
const playhead = document.getElementById("playhead");
if (playhead) {
playhead.style.left = TRACK_OFFSET_PX + state.currentTime * state.pxPerSec + "px";
}
}
function updateTimecodeDisplay() {
const fmt = (sec) => {
const m = String(Math.floor(sec / 60)).padStart(2, "0");
const s = String(Math.floor(sec % 60)).padStart(2, "0");
const ms = String(Math.floor((sec % 1) * 100)).padStart(2, "0");
return ${m}:${s}.${ms};
};
document.getElementById("timecodeDisplay").textContent = ${fmt(state.currentTime)} / ${fmt(state.duration)};
}
function splitSelectedClip() {
const clip = getSelectedClip();
if (!clip) return;
if (state.currentTime <= clip.start + 0.1 || state.currentTime >= clip.start + clip.duration - 0.1) return;
const firstDur = Number((state.currentTime - clip.start).toFixed(2));
const secondDur = Number((clip.duration - firstDur).toFixed(2));
clip.duration = firstDur;
const copy = {
...clip,
id: "clip-" + Date.now(),
name: clip.name + " (ч.2)",
start: state.currentTime,
duration: secondDur,
keyframes: new Array()
};
state.clips.push(copy);
state.selectedClipId = copy.id;
syncUI();
}
function deleteSelectedClip() {
if (!state.selectedClipId) return;
const clip = getSelectedClip();
if (clip && clip.element && clip.element.pause) clip.element.pause();
state.clips = state.clips.filter((c) => c.id !== state.selectedClipId);
state.selectedClipId = null;
syncUI();
}
document.getElementById("splitBtn").addEventListener("click", splitSelectedClip);
document.getElementById("deleteBtn").addEventListener("click", deleteSelectedClip);
document.getElementById("snapBtn").addEventListener("click", (e) => {
state.snapEnabled = !state.snapEnabled;
e.currentTarget.classList.toggle("active", state.snapEnabled);
e.currentTarget.innerHTML = <i data-lucide="magnet"></i> Магнит: ${state.snapEnabled ? "ВКЛ" : "ВЫКЛ"};
refreshIcons();
});
document.getElementById("zoomSlider").addEventListener("input", (e) => {
state.pxPerSec = parseInt(e.target.value, 10);
renderTimeline();
});
function togglePlay() {
state.isPlaying = !state.isPlaying;
const icon = document.getElementById("playIcon");
if (icon) {
icon.setAttribute("data-lucide", state.isPlaying ? "pause" : "play");
refreshIcons();
}
if (state.isPlaying) {
state.lastFrameTime = performance.now();
requestAnimationFrame(playbackLoop);
} else {
renderFrame();
}
}
function playbackLoop(now) {
if (!state.isPlaying) return;
const dt = (now - state.lastFrameTime) / 1000;
state.lastFrameTime = now;
state.currentTime += dt;
if (state.currentTime >= state.duration) {
state.currentTime = 0;
if (state.isExporting) {
finishExport();
return;
}
}
if (state.isExporting) {
const pct = Math.min(100, Math.round((state.currentTime / state.duration) * 100));
document.getElementById("exportProgress").style.width = pct + "%";
}
renderFrame();
requestAnimationFrame(playbackLoop);
}
document.getElementById("playPauseBtn").addEventListener("click", togglePlay);
document.getElementById("stepBackBtn").addEventListener("click", () => {
state.currentTime = Math.max(0, state.currentTime - 1 / state.fps);
renderFrame();
});
document.getElementById("stepFwdBtn").addEventListener("click", () => {
state.currentTime = Math.min(state.duration, state.currentTime + 1 / state.fps);
renderFrame();
});
window.addEventListener("keydown", (e) => {
if (["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName)) return;
if (e.code === "Space") {
e.preventDefault();
togglePlay();
} else if ((e.ctrlKey || e.metaKey) && e.code === "KeyB") {
e.preventDefault();
splitSelectedClip();
} else if (e.code === "Delete" || e.code === "Backspace") {
deleteSelectedClip();
} else if (e.code === "ArrowLeft") {
state.currentTime = Math.max(0, state.currentTime - 1 / state.fps);
renderFrame();
} else if (e.code === "ArrowRight") {
state.currentTime = Math.min(state.duration, state.currentTime + 1 / state.fps);
renderFrame();
}
});
let recordedChunks = new Array();
document.getElementById("exportBtn").addEventListener("click", () => {
if (state.isExporting) return;
const modal = document.getElementById("exportModal");
modal.hidden = false;
document.getElementById("exportProgress").style.width = "0%";
state.isExporting = true;
state.currentTime = 0;
recordedChunks = new Array();
const stream = canvas.captureStream(state.fps);
const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
? "video/webm;codecs=vp9"
: "video/webm";
state.mediaRecorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 5000000 });
state.mediaRecorder.ondataavailable = (e) => {
if (e.data.size > 0) recordedChunks.push(e.data);
};
state.mediaRecorder.onstop = () => {
const blob = new Blob(recordedChunks, { type: "video/webm" });
const url = URL.createObjectURL(blob);
const a = document.createElement("a");
a.href = url;
a.download = clipforge-export-${Date.now()}.webm;
a.click();
URL.revokeObjectURL(url);
modal.hidden = true;
state.isExporting = false;
renderFrame();
};
state.mediaRecorder.start();
if (!state.isPlaying) togglePlay();
});
function finishExport() {
state.isPlaying = false;
const icon = document.getElementById("playIcon");
if (icon) {
icon.setAttribute("data-lucide", "play");
refreshIcons();
}
if (state.mediaRecorder && state.mediaRecorder.state !== "inactive") {
state.mediaRecorder.stop();
}
}
document.getElementById("cancelExportBtn").addEventListener("click", () => {
state.isExporting = false;
state.isPlaying = false;
if (state.mediaRecorder && state.mediaRecorder.state !== "inactive") {
state.mediaRecorder.stop();
}
document.getElementById("exportModal").hidden = true;
});
function syncUI() {
updateInspectorValues();
renderTimeline();
renderFrame();
}
initDemoProject();
});
