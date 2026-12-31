const state = {
  media: new Array(),
  clips: new Array(),
  selectedId: null,
  currentTime: 0,
  duration: 0,
  isPlaying: false,
  zoom: 60,
  snap: true,
  aspect: '16:9',
  history: new Array(),
  redoStack: new Array(),
  lastTick: 0
};

const canvas = document.getElementById('previewCanvas');
const ctx = canvas.getContext('2d');
const playhead = document.getElementById('playhead');
const ruler = document.getElementById('timelineRuler');

function saveHistory() {
  const snapshot = JSON.stringify(state.clips.map(c => ({
    ...c,
    el: null
  })));
  state.history.push(snapshot);
  if (state.history.length > 30) state.history.shift();
  state.redoStack = new Array();
}

function formatTime(sec) {
  const m = Math.floor(sec / 60).toString().padStart(2, '0');
  const s = Math.floor(sec % 60).toString().padStart(2, '0');
  const d = Math.floor((sec % 1) * 10);
  return `${m}:${s}.${d}`;
}

function updateTotalDuration() {
  let maxEnd = 0;
  state.clips.forEach(c => {
    const end = c.start + c.duration;
    if (end > maxEnd) maxEnd = end;
  });
  state.duration = maxEnd;
  document.getElementById('totalDuration').textContent = formatTime(maxEnd);
  renderRuler();
}

function renderRuler() {
  ruler.innerHTML = '';
  const totalSec = Math.max(40, Math.ceil(state.duration + 15));
  ruler.style.width = (totalSec * state.zoom) + 'px';
  document.getElementById('tracksContainer').style.width = (130 + totalSec * state.zoom) + 'px';

  for (let i = 0; i <= totalSec; i++) {
    const tick = document.createElement('div');
    tick.className = 'ruler-tick';
    tick.style.left = (i * state.zoom) + 'px';
    tick.textContent = i + 's';
    ruler.appendChild(tick);
  }
}

document.querySelectorAll('.rail-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.rail-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.drawer-tab').forEach(t => t.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById('tab-' + btn.dataset.tab).classList.add('active');
  });
});

document.querySelectorAll('.insp-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.insp-tab').forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    updateInspector();
  });
});

const fileInput = document.getElementById('fileInput');
const dropzone = document.getElementById('dropzone');

window.addEventListener('dragover', e => e.preventDefault());
window.addEventListener('drop', e => e.preventDefault());

dropzone.addEventListener('click', () => fileInput.click());
dropzone.addEventListener('dragover', e => {
  e.preventDefault();
  dropzone.classList.add('dragover');
});
dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
dropzone.addEventListener('drop', e => {
  e.preventDefault();
  dropzone.classList.remove('dragover');
  handleFiles(e.dataTransfer.files);
});
fileInput.addEventListener('change', e => handleFiles(e.target.files));

function handleFiles(files) {
  Array.from(files).forEach(file => {
    const url = URL.createObjectURL(file);
    const id = 'm_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);

    if (file.type.startsWith('video/')) {
      const vid = document.createElement('video');
      vid.src = url;
      vid.preload = 'metadata';
      vid.onloadedmetadata = () => {
        const item = { id, name: file.name, type: 'video', url, duration: vid.duration || 5, el: vid };
        state.media.push(item);
        renderMediaList();
        addClipFromMedia(item);
      };
    } else if (file.type.startsWith('image/')) {
      const img = new Image();
      img.src = url;
      img.onload = () => {
        const item = { id, name: file.name, type: 'image', url, duration: 5, el: img };
        state.media.push(item);
        renderMediaList();
        addClipFromMedia(item);
      };
    } else if (file.type.startsWith('audio/')) {
      const aud = new Audio(url);
      aud.onloadedmetadata = () => {
        const item = { id, name: file.name, type: 'audio', url, duration: aud.duration || 5, el: aud };
        state.media.push(item);
        renderMediaList();
        addClipFromMedia(item);
      };
    }
  });
}

function renderMediaList() {
  const list = document.getElementById('mediaList');
  list.innerHTML = '';
  state.media.forEach(item => {
    const card = document.createElement('div');
    card.className = 'media-item';
    const icon = item.type === 'video' ? '🎬' : item.type === 'image' ? '🖼️' : '🎵';
    card.innerHTML = `<div class="media-thumb">${icon}</div><div class="media-title">${item.name}</div>`;
    card.onclick = () => addClipFromMedia(item);
    list.appendChild(card);
  });
}

function getTrackEnd(track) {
  let end = 0;
  state.clips.filter(c => c.track === track).forEach(c => {
    if (c.start + c.duration > end) end = c.start + c.duration;
  });
  return end;
}

function addClipFromMedia(item) {
  saveHistory();
  const track = item.type === 'audio' ? 'audio' : 'video';
  const clip = {
    id: 'c_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
    track,
    type: item.type,
    name: item.name,
    mediaId: item.id,
    el: item.el,
    start: getTrackEnd(track),
    offset: 0,
    duration: item.duration,
    scale: 100,
    x: 0,
    y: 0,
    rot: 0,
    opacity: 100,
    bright: 100,
    contrast: 100,
    sat: 100,
    blur: 0,
    speed: 1,
    volume: 100,
    filter: 'none',
    transition: 'none',
    chroma: false,
    chromaColor: '#00ff00',
    chromaTol: 60
  };
  state.clips.push(clip);
  state.selectedId = clip.id;
  updateTotalDuration();
  renderTimeline();
  updateInspector();
  drawFrame();
}

function addOverlayClip(subType, text, styleType = 'normal') {
  saveHistory();
  const clip = {
    id: 'c_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
    track: 'overlay',
    type: subType,
    name: text,
    text: text,
    textStyle: styleType,
    color: '#ffffff',
    start: state.currentTime,
    offset: 0,
    duration: 4,
    scale: 100,
    x: 0,
    y: styleType === 'subtitle' ? 240 : 0,
    rot: 0,
    opacity: 100,
    bright: 100,
    contrast: 100,
    sat: 100,
    blur: 0,
    speed: 1,
    volume: 100,
    filter: 'none',
    transition: 'fade',
    chroma: false,
    chromaColor: '#00ff00',
    chromaTol: 60
  };
  state.clips.push(clip);
  state.selectedId = clip.id;
  updateTotalDuration();
  renderTimeline();
  updateInspector();
  drawFrame();
}

document.getElementById('btnAddTitle').onclick = () => addOverlayClip('text', 'Ваш заголовок', 'normal');
document.getElementById('btnAddNeon').onclick = () => addOverlayClip('text', 'НЕОН ТЕКСТ', 'neon');
document.getElementById('btnAddSubtitle').onclick = () => addOverlayClip('text', 'Субтитры к видео', 'subtitle');

document.querySelectorAll('.sticker-item').forEach(btn => {
  btn.onclick = () => addOverlayClip('sticker', btn.textContent, 'normal');
});

document.querySelectorAll('#filterPresets .preset-card').forEach(btn => {
  btn.onclick = () => {
    const clip = getSelectedClip();
    if (!clip) return;
    saveHistory();
    clip.filter = btn.dataset.filter;
    drawFrame();
  };
});

document.querySelectorAll('#transitionPresets .preset-card').forEach(btn => {
  btn.onclick = () => {
    const clip = getSelectedClip();
    if (!clip) return;
    saveHistory();
    clip.transition = btn.dataset.trans;
    drawFrame();
  };
});

document.querySelectorAll('#sfxList .preset-card').forEach(btn => {
  btn.onclick = () => {
    playSynthSfx(btn.dataset.sfx);
    saveHistory();
    const clip = {
      id: 'c_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      track: 'audio',
      type: 'sfx',
      sfxType: btn.dataset.sfx,
      name: btn.textContent.trim(),
      start: state.currentTime,
      offset: 0,
      duration: 1.5,
      volume: 100,
      speed: 1
    };
    state.clips.push(clip);
    state.selectedId = clip.id;
    updateTotalDuration();
    renderTimeline();
  };
});

function playSynthSfx(type) {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return;
  const ac = new AudioCtx();
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.connect(gain);
  gain.connect(ac.destination);
  const now = ac.currentTime;

  if (type === 'whoosh') {
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.35);
    gain.gain.setValueAtTime(0.3, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.4);
    osc.start(now);
    osc.stop(now + 0.4);
  } else if (type === 'pop') {
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.08);
    gain.gain.setValueAtTime(0.4, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.1);
    osc.start(now);
    osc.stop(now + 0.1);
  } else if (type === 'bass') {
    osc.type = 'sine';
    osc.frequency.setValueAtTime(150, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.7);
    gain.gain.setValueAtTime(0.6, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.75);
    osc.start(now);
    osc.stop(now + 0.75);
  } else {
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.setValueAtTime(1320, now + 0.12);
    gain.gain.setValueAtTime(0.3, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.5);
    osc.start(now);
    osc.stop(now + 0.5);
  }
}

function getSelectedClip() {
  return state.clips.find(c => c.id === state.selectedId) || null;
}

function renderTimeline() {
  ['overlay', 'video', 'audio'].forEach(t => {
    document.getElementById('lane-' + t).innerHTML = '';
  });

  state.clips.forEach(clip => {
    const lane = document.getElementById('lane-' + clip.track);
    if (!lane) return;
    const block = document.createElement('div');
    block.className = `clip-block ${clip.track}` + (clip.id === state.selectedId ? ' selected' : '');
    block.style.left = (clip.start * state.zoom) + 'px';
    block.style.width = Math.max(14, clip.duration * state.zoom) + 'px';
    block.textContent = clip.name;

    const hLeft = document.createElement('div');
    hLeft.className = 'clip-handle left';
    const hRight = document.createElement('div');
    hRight.className = 'clip-handle right';
    block.appendChild(hLeft);
    block.appendChild(hRight);

    block.addEventListener('mousedown', e => {
      e.stopPropagation();
      state.selectedId = clip.id;
      renderTimeline();
      updateInspector();

      const startX = e.clientX;
      const origStart = clip.start;
      const origDur = clip.duration;
      const origOffset = clip.offset;
      const mode = e.target.classList.contains('left') ? 'left' : e.target.classList.contains('right') ? 'right' : 'move';

      function onMove(ev) {
        const dx = (ev.clientX - startX) / state.zoom;
        if (mode === 'move') {
          let nextStart = Math.max(0, origStart + dx);
          if (state.snap && Math.abs(nextStart - state.currentTime) < 0.25) nextStart = state.currentTime;
          clip.start = nextStart;
        } else if (mode === 'right') {
          clip.duration = Math.max(0.3, origDur + dx);
        } else if (mode === 'left') {
          const delta = Math.min(origDur - 0.3, Math.max(-origStart, dx));
          clip.start = origStart + delta;
          clip.duration = origDur - delta;
          clip.offset = Math.max(0, origOffset + delta);
        }
        updateTotalDuration();
        renderTimeline();
        drawFrame();
      }

      function onUp() {
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
      }

      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    });

    lane.appendChild(block);
  });

  playhead.style.left = (130 + state.currentTime * state.zoom) + 'px';
}

function updateInspector() {
  const clip = getSelectedClip();
  const emptyMsg = document.getElementById('noSelectionMsg');
  const groups = ['propTransform', 'propColor', 'propSpeed', 'propChroma'];

  if (!clip) {
    emptyMsg.classList.remove('hidden');
    groups.forEach(g => document.getElementById(g).classList.add('hidden'));
    return;
  }

  emptyMsg.classList.add('hidden');
  const activeTab = document.querySelector('.insp-tab.active').dataset.itab;
  groups.forEach(g => document.getElementById(g).classList.add('hidden'));

  const map = { transform: 'propTransform', color: 'propColor', speed: 'propSpeed', chroma: 'propChroma' };
  document.getElementById(map[activeTab]).classList.remove('hidden');

  document.getElementById('inpScale').value = clip.scale || 100;
  document.getElementById('valScale').textContent = (clip.scale || 100) + '%';
  document.getElementById('inpPosX').value = clip.x || 0;
  document.getElementById('valPosX').textContent = clip.x || 0;
  document.getElementById('inpPosY').value = clip.y || 0;
  document.getElementById('valPosY').textContent = clip.y || 0;
  document.getElementById('inpRot').value = clip.rot || 0;
  document.getElementById('valRot').textContent = (clip.rot || 0) + '°';
  document.getElementById('inpOpacity').value = clip.opacity ?? 100;
  document.getElementById('valOpacity').textContent = (clip.opacity ?? 100) + '%';

  const textBlock = document.getElementById('textEditBlock');
  if (clip.type === 'text') {
    textBlock.classList.remove('hidden');
    document.getElementById('inpTextContent').value = clip.text || '';
    document.getElementById('inpTextColor').value = clip.color || '#ffffff';
  } else {
    textBlock.classList.add('hidden');
  }

  document.getElementById('inpBright').value = clip.bright ?? 100;
  document.getElementById('valBright').textContent = (clip.bright ?? 100) + '%';
  document.getElementById('inpContrast').value = clip.contrast ?? 100;
  document.getElementById('valContrast').textContent = (clip.contrast ?? 100) + '%';
  document.getElementById('inpSat').value = clip.sat ?? 100;
  document.getElementById('valSat').textContent = (clip.sat ?? 100) + '%';
  document.getElementById('inpBlur').value = clip.blur ?? 0;
  document.getElementById('valBlur').textContent = (clip.blur ?? 0) + 'px';

  document.getElementById('inpSpeed').value = clip.speed || 1;
  document.getElementById('valSpeed').textContent = (clip.speed || 1) + 'x';
  document.getElementById('inpVol').value = clip.volume ?? 100;
  document.getElementById('valVol').textContent = (clip.volume ?? 100) + '%';

  document.getElementById('inpChromaEnable').checked = !!clip.chroma;
  document.getElementById('inpChromaColor').value = clip.chromaColor || '#00ff00';
  document.getElementById('inpChromaTol').value = clip.chromaTol || 60;
  document.getElementById('valChromaTol').textContent = clip.chromaTol || 60;
}

const bindRange = (id, prop, suffix = '') => {
  document.getElementById(id).addEventListener('input', e => {
    const clip = getSelectedClip();
    if (!clip) return;
    clip[prop] = parseFloat(e.target.value);
    updateInspector();
    drawFrame();
  });
};

bindRange('inpScale', 'scale', '%');
bindRange('inpPosX', 'x');
bindRange('inpPosY', 'y');
bindRange('inpRot', 'rot', '°');
bindRange('inpOpacity', 'opacity', '%');
bindRange('inpBright', 'bright', '%');
bindRange('inpContrast', 'contrast', '%');
bindRange('inpSat', 'sat', '%');
bindRange('inpBlur', 'blur', 'px');
bindRange('inpSpeed', 'speed', 'x');
bindRange('inpVol', 'volume', '%');
bindRange('inpChromaTol', 'chromaTol');

document.getElementById('inpTextContent').addEventListener('input', e => {
  const clip = getSelectedClip();
  if (!clip) return;
  clip.text = e.target.value;
  clip.name = e.target.value || 'Текст';
  renderTimeline();
  drawFrame();
});

document.getElementById('inpTextColor').addEventListener('input', e => {
  const clip = getSelectedClip();
  if (!clip) return;
  clip.color = e.target.value;
  drawFrame();
});

document.getElementById('inpChromaEnable').addEventListener('change', e => {
  const clip = getSelectedClip();
  if (!clip) return;
  clip.chroma = e.target.checked;
  drawFrame();
});

document.getElementById('inpChromaColor').addEventListener('input', e => {
  const clip = getSelectedClip();
  if (!clip) return;
  clip.chromaColor = e.target.value;
  drawFrame();
});

function getFilterString(clip) {
  let f = `brightness(${clip.bright ?? 100}%) contrast(${clip.contrast ?? 100}%) saturate(${clip.sat ?? 100}%) blur(${clip.blur ?? 0}px)`;
  if (clip.filter === 'cinema') f += ' contrast(120%) saturate(115%) sepia(15%)';
  if (clip.filter === 'bw') f += ' grayscale(100%) contrast(125%)';
  if (clip.filter === 'warm') f += ' sepia(35%) saturate(130%)';
  if (clip.filter === 'cyber') f += ' hue-rotate(45deg) saturate(160%) contrast(120%)';
  if (clip.filter === 'vintage') f += ' sepia(50%) contrast(90%) brightness(105%)';
  return f;
}

function drawFrame() {
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const activeClips = state.clips.filter(c =>
    c.track !== 'audio' && state.currentTime >= c.start && state.currentTime <= c.start + c.duration
  );

  activeClips.sort((a, b) => (a.track === 'video' ? -1 : 1));

  activeClips.forEach(clip => {
    const localTime = (state.currentTime - clip.start) * (clip.speed || 1) + (clip.offset || 0);
    const elapsed = state.currentTime - clip.start;

    ctx.save();
    let alpha = (clip.opacity ?? 100) / 100;
    let extraScale = 1;
    let offsetX = 0;

    if (clip.transition === 'fade' && elapsed < 0.6) alpha *= (elapsed / 0.6);
    if (clip.transition === 'zoom' && elapsed < 0.6) extraScale = 0.7 + 0.3 * (elapsed / 0.6);
    if (clip.transition === 'slide' && elapsed < 0.5) offsetX = (1 - elapsed / 0.5) * canvas.width;

    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.filter = getFilterString(clip);

    const cx = canvas.width / 2 + (clip.x || 0) + offsetX;
    const cy = canvas.height / 2 + (clip.y || 0);
    const sc = ((clip.scale || 100) / 100) * extraScale;

    ctx.translate(cx, cy);
    ctx.rotate(((clip.rot || 0) * Math.PI) / 180);
    ctx.scale(sc, sc);

    if (clip.type === 'video' && clip.el) {
      if (Math.abs(clip.el.currentTime - localTime) > 0.25 && !state.isPlaying) {
        clip.el.currentTime = Math.min(clip.el.duration || 0, localTime);
      }
      const ratio = Math.min(canvas.width / (clip.el.videoWidth || 1280), canvas.height / (clip.el.videoHeight || 720));
      const w = (clip.el.videoWidth || 1280) * ratio;
      const h = (clip.el.videoHeight || 720) * ratio;
      ctx.drawImage(clip.el, -w / 2, -h / 2, w, h);
    } else if (clip.type === 'image' && clip.el) {
      const ratio = Math.min(canvas.width / clip.el.width, canvas.height / clip.el.height);
      const w = clip.el.width * ratio;
      const h = clip.el.height * ratio;
      ctx.drawImage(clip.el, -w / 2, -h / 2, w, h);
    } else if (clip.type === 'text') {
      ctx.font = 'bold 54px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (clip.textStyle === 'subtitle') {
        const metrics = ctx.measureText(clip.text);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.75)';
        ctx.fillRect(-metrics.width / 2 - 20, -36, metrics.width + 40, 72);
      }
      if (clip.textStyle === 'neon') {
        ctx.shadowColor = '#00f2fe';
        ctx.shadowBlur = 24;
      }
      ctx.fillStyle = clip.color || '#ffffff';
      ctx.fillText(clip.text, 0, 0);
    } else if (clip.type === 'sticker') {
      ctx.font = '120px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(clip.text, 0, 0);
    }

    if (clip.transition === 'flash' && elapsed < 0.25) {
      ctx.fillStyle = `rgba(255,255,255,${1 - elapsed / 0.25})`;
      ctx.fillRect(-canvas.width, -canvas.height, canvas.width * 2, canvas.height * 2);
    }

    ctx.restore();
  });

  document.getElementById('currentTime').textContent = formatTime(state.currentTime);
  playhead.style.left = (130 + state.currentTime * state.zoom) + 'px';
}

function syncMediaPlayback(play) {
  state.clips.forEach(c => {
    if (!c.el) return;
    const inRange = state.currentTime >= c.start && state.currentTime <= c.start + c.duration;
    if (play && inRange) {
      c.el.playbackRate = c.speed || 1;
      c.el.volume = Math.min(1, (c.volume ?? 100) / 100);
      const target = (state.currentTime - c.start) * (c.speed || 1) + (c.offset || 0);
      if (Math.abs(c.el.currentTime - target) > 0.3) c.el.currentTime = target;
      if (c.el.paused) c.el.play().catch(() => {});
    } else if (!c.el.paused) {
      c.el.pause();
    }
  });
}

function loop(ts) {
  if (!state.lastTick) state.lastTick = ts;
  const dt = (ts - state.lastTick) / 1000;
  state.lastTick = ts;

  if (state.isPlaying) {
    state.currentTime += dt;
    if (state.currentTime >= state.duration && state.duration > 0) {
      state.currentTime = 0;
      togglePlay(false);
    }
    syncMediaPlayback(true);
    drawFrame();
  }
  requestAnimationFrame(loop);
}

function togglePlay(force) {
  state.isPlaying = typeof force === 'boolean' ? force : !state.isPlaying;
  document.getElementById('btnPlayPause').textContent = state.isPlaying ? '⏸' : '▶';
  syncMediaPlayback(state.isPlaying);
}

document.getElementById('btnPlayPause').onclick = () => togglePlay();
document.getElementById('btnToStart').onclick = () => { state.currentTime = 0; syncMediaPlayback(state.isPlaying); drawFrame(); };
document.getElementById('btnToEnd').onclick = () => { state.currentTime = state.duration; syncMediaPlayback(false); drawFrame(); };

ruler.addEventListener('mousedown', e => {
  const rect = ruler.getBoundingClientRect();
  state.currentTime = Math.max(0, (e.clientX - rect.left) / state.zoom);
  syncMediaPlayback(state.isPlaying);
  drawFrame();
});

document.getElementById('timelineZoom').addEventListener('input', e => {
  state.zoom = parseInt(e.target.value, 10);
  renderRuler();
  renderTimeline();
});

document.getElementById('aspectRatio').addEventListener('change', e => {
  const map = {
    '16:9': new Array(1280, 720),
    '9:16': new Array(720, 1280),
    '1:1': new Array(1080, 1080),
    '4:5': new Array(864, 1080)
  };
  const dims = map[e.target.value];
  canvas.width = dims.at(0);
  canvas.height = dims.at(1);
  drawFrame();
});

document.getElementById('btnSplit').onclick = () => {
  const clip = getSelectedClip();
  if (!clip) return;
  if (state.currentTime <= clip.start + 0.1 || state.currentTime >= clip.start + clip.duration - 0.1) return;
  saveHistory();
  const cutPoint = state.currentTime - clip.start;
  const secondHalf = {
    ...clip,
    id: 'c_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
    start: state.currentTime,
    offset: (clip.offset || 0) + cutPoint * (clip.speed || 1),
    duration: clip.duration - cutPoint
  };
  clip.duration = cutPoint;
  state.clips.push(secondHalf);
  state.selectedId = secondHalf.id;
  renderTimeline();
  updateInspector();
};

document.getElementById('btnDuplicate').onclick = () => {
  const clip = getSelectedClip();
  if (!clip) return;
  saveHistory();
  const copy = {
    ...clip,
    id: 'c_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
    start: clip.start + clip.duration
  };
  state.clips.push(copy);
  state.selectedId = copy.id;
  updateTotalDuration();
  renderTimeline();
  drawFrame();
};

document.getElementById('btnDelete').onclick = () => {
  if (!state.selectedId) return;
  saveHistory();
  state.clips = state.clips.filter(c => c.id !== state.selectedId);
  state.selectedId = null;
  updateTotalDuration();
  renderTimeline();
  updateInspector();
  drawFrame();
};

document.getElementById('btnSnap').onclick = e => {
  state.snap = !state.snap;
  e.target.textContent = `🧲 Магнит: ${state.snap ? 'ВКЛ' : 'ВЫКЛ'}`;
  e.target.classList.toggle('active', state.snap);
};

document.getElementById('btnFullscreen').onclick = () => {
  if (canvas.requestFullscreen) canvas.requestFullscreen();
};

const exportModal = document.getElementById('exportModal');
document.getElementById('btnOpenExport').onclick = () => exportModal.classList.remove('hidden');
document.getElementById('btnCloseExport').onclick = () => exportModal.classList.add('hidden');

document.getElementById('btnStartExport').onclick = () => {
  if (state.duration <= 0) return;
  const fps = parseInt(document.getElementById('exportFps').value, 10);
  const progressBox = document.getElementById('exportProgressBox');
  const bar = document.getElementById('exportBar');
  const statusText = document.getElementById('exportStatusText');

  progressBox.classList.remove('hidden');
  const stream = canvas.captureStream(fps);
  const recorder = new MediaRecorder(stream, { mimeType: 'video/webm' });
  const chunks = new Array();

  recorder.ondataavailable = e => { if (e.data.size > 0) chunks.push(e.data); };
  recorder.onstop = () => {
    const blob = new Blob(chunks, { type: 'video/webm' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = (document.getElementById('projectName').value || 'ClipForge_Video') + '.webm';
    a.click();
    progressBox.classList.add('hidden');
    exportModal.classList.add('hidden');
    togglePlay(false);
  };

  state.currentTime = 0;
  recorder.start();
  togglePlay(true);

  const timer = setInterval(() => {
    const pct = Math.min(100, Math.round((state.currentTime / state.duration) * 100));
    bar.style.width = pct + '%';
    statusText.textContent = `Рендеринг кадров: ${pct}%`;
    if (!state.isPlaying || state.currentTime >= state.duration) {
      clearInterval(timer);
      if (recorder.state !== 'inactive') recorder.stop();
    }
  }, 100);
};

renderRuler();
drawFrame();
requestAnimationFrame(loop);

// === ПРОКАЧКА ЗВУКА, ФИЛЬТРОВ, СКОРОСТИ И ХРОМАКЕЯ ===

const audioPanel = document.getElementById('tab-audio');
if (audioPanel && !document.getElementById('musicPackList')) {
  const musicTitle = document.createElement('h3');
  musicTitle.textContent = 'Фоновые биты и мелодии';
  musicTitle.style.marginTop = '16px';
  const musicList = document.createElement('div');
  musicList.className = 'preset-list';
  musicList.id = 'musicPackList';
  musicList.innerHTML = `
    <button class="preset-card" data-beat="lofi">🎧 Lo-Fi Chill (15 сек)</button>
    <button class="preset-card" data-beat="phonk">🔥 Phonk Bass (15 сек)</button>
    <button class="preset-card" data-beat="cyber">⚡ Synthwave Arp (15 сек)</button>
  `;
  audioPanel.appendChild(musicTitle);
  audioPanel.appendChild(musicList);

  musicList.querySelectorAll('.preset-card').forEach(btn => {
    btn.onclick = () => {
      const beatType = btn.dataset.beat;
      const wavUrl = generateProceduralBeat(beatType, 15);
      const aud = new Audio(wavUrl);
      const id = 'm_' + Date.now();
      const item = { id, name: btn.textContent.trim(), type: 'audio', url: wavUrl, duration: 15, el: aud };
      state.media.push(item);
      renderMediaList();
      addClipFromMedia(item);
    };
  });
}

function generateProceduralBeat(type, seconds) {
  const sampleRate = 22050;
  const totalSamples = sampleRate * seconds;
  const buffer = new ArrayBuffer(44 + totalSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (off, str) => { for (let i = 0; i < str.length; i++) view.setUint8(off + i, str.charCodeAt(i)); };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + totalSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, totalSamples * 2, true);

  const notes = type === 'phonk' ? new Array(55, 55, 65.4, 49) : type === 'cyber' ? new Array(110, 130.8, 164.8, 146.8) : new Array(174.6, 164.8, 146.8, 130.8);

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    const beatPos = (t * 2) % 1;
    const step = Math.floor(t * 2) % notes.length;
    const freq = notes.at(step);
    let sample = 0;

    if (type === 'phonk') {
      const kick = Math.exp(-beatPos * 12) * Math.sin(2 * Math.PI * (120 - beatPos * 80) * t);
      const bass = Math.tanh(Math.sin(2 * Math.PI * freq * t) * 2.5) * 0.4;
      sample = kick * 0.6 + bass;
    } else if (type === 'cyber') {
      const arp = Math.sin(2 * Math.PI * freq * 2 * t) * Math.exp(-((t * 4) % 1) * 5);
      const pad = Math.sin(2 * Math.PI * freq * t) * 0.3;
      sample = arp * 0.4 + pad;
    } else {
      const chord = Math.sin(2 * Math.PI * freq * t) + 0.5 * Math.sin(2 * Math.PI * freq * 1.5 * t);
      const hat = ((i * 1103515245 + 12345) % 100 / 100 - 0.5) * Math.exp(-((t * 4) % 1) * 25) * 0.2;
      sample = chord * 0.25 + hat;
    }

    const clamped = Math.max(-1, Math.min(1, sample));
    view.setInt16(44 + i * 2, clamped * 32767, true);
  }

  return URL.createObjectURL(new Blob(new Array(buffer), { type: 'audio/wav' }));
}

document.querySelectorAll('#sfxList .preset-card').forEach(btn => {
  btn.onclick = () => {
    const sfxType = btn.dataset.sfx;
    const wavUrl = generateSfxWav(sfxType);
    const aud = new Audio(wavUrl);
    aud.play().catch(() => {});
    const item = { id: 'm_' + Date.now(), name: btn.textContent.trim(), type: 'audio', url: wavUrl, duration: 1.2, el: aud };
    state.media.push(item);
    renderMediaList();
    addClipFromMedia(item);
  };
});

function generateSfxWav(type) {
  const sampleRate = 22050;
  const seconds = 1.2;
  const totalSamples = Math.floor(sampleRate * seconds);
  const buffer = new ArrayBuffer(44 + totalSamples * 2);
  const view = new DataView(buffer);
  const writeStr = (off, str) => { for (let i = 0; i < str.length; i++) view.setUint8(off + i, str.charCodeAt(i)); };
  writeStr(0, 'RIFF'); view.setUint32(4, 36 + totalSamples * 2, true); writeStr(8, 'WAVE');
  writeStr(12, 'fmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true); view.setUint32(28, sampleRate * 2, true); view.setUint16(32, 2, true);
  view.setUint16(34, 16, true); writeStr(36, 'data'); view.setUint32(40, totalSamples * 2, true);

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    let s = 0;
    if (type === 'whoosh') s = (((i * 9301 + 49297) % 233280) / 233280 - 0.5) * Math.sin(Math.PI * Math.min(1, t / 0.8)) * 0.7;
    else if (type === 'pop') s = Math.sin(2 * Math.PI * (350 + t * 1800) * t) * Math.exp(-t * 28) * 0.8;
    else if (type === 'bass') s = Math.sin(2 * Math.PI * Math.max(35, 140 - t * 130) * t) * Math.exp(-t * 4) * 0.9;
    else s = (Math.sin(2 * Math.PI * 880 * t) + Math.sin(2 * Math.PI * 1320 * t)) * Math.exp(-t * 6) * 0.4;
    view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 32767, true);
  }
  return URL.createObjectURL(new Blob(new Array(buffer), { type: 'audio/wav' }));
}

function getTargetClip() {
  let clip = getSelectedClip();
  if (!clip) {
    clip = state.clips.find(c => c.track === 'video' && state.currentTime >= c.start && state.currentTime <= c.start + c.duration) || state.clips.find(c => c.track === 'video');
    if (clip) {
      state.selectedId = clip.id;
      renderTimeline();
      updateInspector();
    }
  }
  return clip;
}

document.querySelectorAll('#filterPresets .preset-card').forEach(btn => {
  btn.onclick = () => {
    const clip = getTargetClip();
    if (!clip) return;
    saveHistory();
    clip.filter = btn.dataset.filter;
    document.querySelectorAll('#filterPresets .preset-card').forEach(b => b.style.borderColor = '');
    btn.style.borderColor = 'var(--accent)';
    drawFrame();
  };
});

document.querySelectorAll('#transitionPresets .preset-card').forEach(btn => {
  btn.onclick = () => {
    const clip = getTargetClip();
    if (!clip) return;
    saveHistory();
    clip.transition = btn.dataset.trans;
    document.querySelectorAll('#transitionPresets .preset-card').forEach(b => b.style.borderColor = '');
    btn.style.borderColor = 'var(--accent)';
    state.currentTime = clip.start;
    drawFrame();
    if (clip.transition !== 'none') {
      togglePlay(true);
      setTimeout(() => {
        if (state.currentTime - clip.start >= 0.7) togglePlay(false);
      }, 750);
    }
  };
});

document.getElementById('inpSpeed').addEventListener('input', e => {
  const clip = getSelectedClip();
  if (!clip) return;
  const newSpeed = parseFloat(e.target.value);
  if (!clip.baseDuration) clip.baseDuration = clip.duration * (clip.speed || 1);
  clip.speed = newSpeed;
  clip.duration = Math.max(0.2, clip.baseDuration / newSpeed);
  document.getElementById('valSpeed').textContent = newSpeed + 'x';
  updateTotalDuration();
  renderTimeline();
  drawFrame();
});

const chromaCanvas = document.createElement('canvas');
const chromaCtx = chromaCanvas.getContext('2d', { willReadFrequently: true });

function applyChromaKey(sourceEl, w, h, hexColor, tolerance) {
  chromaCanvas.width = Math.max(1, Math.floor(w));
  chromaCanvas.height = Math.max(1, Math.floor(h));
  chromaCtx.clearRect(0, 0, chromaCanvas.width, chromaCanvas.height);
  chromaCtx.drawImage(sourceEl, 0, 0, chromaCanvas.width, chromaCanvas.height);

  const imgData = chromaCtx.getImageData(0, 0, chromaCanvas.width, chromaCanvas.height);
  const data = imgData.data;
  const tr = parseInt(hexColor.slice(1, 3), 16);
  const tg = parseInt(hexColor.slice(3, 5), 16);
  const tb = parseInt(hexColor.slice(5, 7), 16);
  const tolSq = tolerance * tolerance * 3;

  for (let i = 0; i < data.length; i += 4) {
    const dr = data.at(i) - tr;
    const dg = data.at(i + 1) - tg;
    const db = data.at(i + 2) - tb;
    if (dr * dr + dg * dg + db * db <= tolSq) {
      data[i + 3] = 0;
    }
  }
  chromaCtx.putImageData(imgData, 0, 0);
  return chromaCanvas;
}

drawFrame = function() {
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const activeClips = state.clips.filter(c =>
    c.track !== 'audio' && state.currentTime >= c.start && state.currentTime <= c.start + c.duration
  );

  activeClips.sort((a, b) => (a.track === 'video' ? -1 : 1));

  activeClips.forEach(clip => {
    const localTime = (state.currentTime - clip.start) * (clip.speed || 1) + (clip.offset || 0);
    const elapsed = state.currentTime - clip.start;

    ctx.save();
    let alpha = (clip.opacity ?? 100) / 100;
    let extraScale = 1;
    let offsetX = 0;

    if (clip.transition === 'fade' && elapsed < 0.7) alpha *= (elapsed / 0.7);
    if (clip.transition === 'zoom' && elapsed < 0.7) extraScale = 0.6 + 0.4 * (elapsed / 0.7);
    if (clip.transition === 'slide' && elapsed < 0.6) offsetX = (1 - elapsed / 0.6) * canvas.width;

    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.filter = getFilterString(clip);

    const cx = canvas.width / 2 + (clip.x || 0) + offsetX;
    const cy = canvas.height / 2 + (clip.y || 0);
    const sc = ((clip.scale || 100) / 100) * extraScale;

    ctx.translate(cx, cy);
    ctx.rotate(((clip.rot || 0) * Math.PI) / 180);
    ctx.scale(sc, sc);

    if (clip.type === 'video' && clip.el) {
      if (Math.abs(clip.el.currentTime - localTime) > 0.25 && !state.isPlaying) {
        clip.el.currentTime = Math.min(clip.el.duration || 0, localTime);
      }
      const ratio = Math.min(canvas.width / (clip.el.videoWidth || 1280), canvas.height / (clip.el.videoHeight || 720));
      const w = (clip.el.videoWidth || 1280) * ratio;
      const h = (clip.el.videoHeight || 720) * ratio;
      const src = clip.chroma ? applyChromaKey(clip.el, w, h, clip.chromaColor || '#00ff00', clip.chromaTol || 60) : clip.el;
      ctx.drawImage(src, -w / 2, -h / 2, w, h);
    } else if (clip.type === 'image' && clip.el) {
      const ratio = Math.min(canvas.width / clip.el.width, canvas.height / clip.el.height);
      const w = clip.el.width * ratio;
      const h = clip.el.height * ratio;
      const src = clip.chroma ? applyChromaKey(clip.el, w, h, clip.chromaColor || '#00ff00', clip.chromaTol || 60) : clip.el;
      ctx.drawImage(src, -w / 2, -h / 2, w, h);
    } else if (clip.type === 'text') {
      ctx.font = 'bold 54px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (clip.textStyle === 'subtitle') {
        const metrics = ctx.measureText(clip.text);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.75)';
        ctx.fillRect(-metrics.width / 2 - 20, -36, metrics.width + 40, 72);
      }
      if (clip.textStyle === 'neon') {
        ctx.shadowColor = '#00f2fe';
        ctx.shadowBlur = 24;
      }
      ctx.fillStyle = clip.color || '#ffffff';
      ctx.fillText(clip.text, 0, 0);
    } else if (clip.type === 'sticker') {
      ctx.font = '120px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(clip.text, 0, 0);
    }

    if (clip.transition === 'flash' && elapsed < 0.3) {
      ctx.fillStyle = `rgba(255,255,255,${1 - elapsed / 0.3})`;
      ctx.fillRect(-canvas.width, -canvas.height, canvas.width * 2, canvas.height * 2);
    }

    ctx.restore();
  });

  document.getElementById('currentTime').textContent = formatTime(state.currentTime);
  playhead.style.left = (130 + state.currentTime * state.zoom) + 'px';
};

drawFrame();

// === ФИКС МГНОВЕННОЙ ОСТАНОВКИ МУЗЫКИ И НЕЗАВИСИМЫХ АУДИОКЛИПОВ ===

const origAddClipFromMedia = addClipFromMedia;
addClipFromMedia = function(item) {
  let clonedItem = item;
  if (item.type === 'audio' && item.url) {
    clonedItem = { ...item, el: new Audio(item.url) };
  }
  origAddClipFromMedia(clonedItem);
};

function stopAllMediaNow() {
  state.media.forEach(m => {
    if (m.el && typeof m.el.pause === 'function') m.el.pause();
  });
  state.clips.forEach(c => {
    if (c.el && typeof c.el.pause === 'function') c.el.pause();
  });
}

syncMediaPlayback = function(play) {
  if (!play) {
    stopAllMediaNow();
    return;
  }
  state.clips.forEach(c => {
    if (!c.el) return;
    const inRange = state.currentTime >= c.start && state.currentTime <= c.start + c.duration;
    if (inRange) {
      c.el.playbackRate = c.speed || 1;
      c.el.volume = Math.min(1, (c.volume ?? 100) / 100);
      const target = (state.currentTime - c.start) * (c.speed || 1) + (c.offset || 0);
      if (Math.abs(c.el.currentTime - target) > 0.3) c.el.currentTime = target;
      if (c.el.paused) c.el.play().catch(() => {});
    } else if (!c.el.paused) {
      c.el.pause();
    }
  });
};

document.getElementById('btnToStart').onclick = () => {
  togglePlay(false);
  state.currentTime = 0;
  stopAllMediaNow();
  drawFrame();
};

document.getElementById('btnToEnd').onclick = () => {
  togglePlay(false);
  state.currentTime = state.duration;
  stopAllMediaNow();
  drawFrame();
};

// === ПЕРЕХОДЫ В ТОЧКЕ КУРСОРА (БЕГУНКА) ===

document.querySelectorAll('#transitionPresets .preset-card').forEach(btn => {
  btn.onclick = () => {
    const clip = getTargetClip();
    if (!clip) return;
    saveHistory();
    clip.transition = btn.dataset.trans;
    document.querySelectorAll('#transitionPresets .preset-card').forEach(b => b.style.borderColor = '');
    btn.style.borderColor = 'var(--accent)';

    const inside = state.currentTime > clip.start + 0.3 && state.currentTime < clip.start + clip.duration - 0.2;
    clip.transTime = inside ? state.currentTime : clip.start;
    state.currentTime = clip.transTime;

    drawFrame();
    if (clip.transition !== 'none') {
      togglePlay(true);
      setTimeout(() => {
        if (state.currentTime - clip.transTime >= 0.7) togglePlay(false);
      }, 750);
    }
  };
});

const prevDrawFrame = drawFrame;
drawFrame = function() {
  const savedStarts = new Map();
  state.clips.forEach(c => {
    if (c.transTime && c.transTime > c.start && c.transTime < c.start + c.duration) {
      savedStarts.set(c.id, c.start);
      if (state.currentTime >= c.transTime) {
        c.start = c.transTime;
      }
    }
  });

  prevDrawFrame();

  state.clips.forEach(c => {
    if (savedStarts.has(c.id)) {
      c.start = savedStarts.get(c.id);
    }
  });
};

// === ЖЕЛЕЗОБЕТОННЫЙ РУБИЛЬНИК ВСЕХ ЗВУКОВ ===

const allAudioNodes = new Array();
const OrigAudio = window.Audio;
window.Audio = function(src) {
  const a = new OrigAudio(src);
  allAudioNodes.push(a);
  return a;
};

state.media.forEach(m => { if (m.el instanceof OrigAudio) allAudioNodes.push(m.el); });
state.clips.forEach(c => { if (c.el instanceof OrigAudio) allAudioNodes.push(c.el); });

function killAllAudio() {
  allAudioNodes.forEach(a => {
    try { a.pause(); } catch (e) {}
  });
  state.clips.forEach(c => {
    if (c.el && typeof c.el.pause === 'function') {
      try { c.el.pause(); } catch (e) {}
    }
  });
}

const baseTogglePlay = togglePlay;
togglePlay = function(force) {
  baseTogglePlay(force);
  if (!state.isPlaying) {
    killAllAudio();
  }
};

document.getElementById('btnPlayPause').onclick = () => {
  togglePlay();
  if (!state.isPlaying) killAllAudio();
};

document.getElementById('btnDelete').addEventListener('click', () => {
  killAllAudio();
});

const baseSplit = document.getElementById('btnSplit').onclick;
document.getElementById('btnSplit').onclick = () => {
  baseSplit();
  state.clips.forEach(c => {
    if (c.type === 'audio' && c.el && c.el.src) {
      c.el = new Audio(c.el.src);
    }
  });
};

// === ПРОФЕССИОНАЛЬНЫЙ ЭКСПОРТ: ВСЕ РАЗРЕШЕНИЯ, БИТРЕЙТ И ЗАПИСЬ ЗВУКА ===

const resSelect = document.getElementById('exportRes');
if (resSelect) {
  resSelect.innerHTML = `
    <option value="480">480p SD (Эконом)</option>
    <option value="720">720p HD</option>
    <option value="1080" selected>1080p Full HD</option>
    <option value="1440">2K QHD (1440p)</option>
    <option value="2160">4K Ultra HD (2160p)</option>
  `;

  if (!document.getElementById('exportBitrate')) {
    const qLabel = document.createElement('label');
    qLabel.innerHTML = `Качество / Битрейт:
      <select id="exportBitrate" class="select-dark">
        <option value="2500000">Среднее (2.5 Мбит/с — лёгкий файл)</option>
        <option value="8000000" selected>Высокое (8 Мбит/с — YouTube / TikTok)</option>
        <option value="25000000">Максимальное (25 Мбит/с — Мастер-качество)</option>
      </select>`;
    resSelect.parentElement.after(qLabel);
  }
}

document.getElementById('btnStartExport').onclick = () => {
  if (state.duration <= 0) return;

  const targetH = parseInt(document.getElementById('exportRes').value, 10);
  const fps = parseInt(document.getElementById('exportFps').value, 10);
  const bitrate = parseInt(document.getElementById('exportBitrate').value, 10);

  const origW = canvas.width;
  const origH = canvas.height;
  const ratio = origW / origH;

  if (ratio >= 1) {
    canvas.height = targetH;
    canvas.width = Math.round(targetH * ratio);
  } else {
    canvas.width = targetH;
    canvas.height = Math.round(targetH / ratio);
  }

  const progressBox = document.getElementById('exportProgressBox');
  const bar = document.getElementById('exportBar');
  const statusText = document.getElementById('exportStatusText');
  progressBox.classList.remove('hidden');

  const videoStream = canvas.captureStream(fps);
  const combinedTracks = new Array(...videoStream.getVideoTracks());

  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const exportAc = new AudioCtx();
    const dest = exportAc.createMediaStreamDestination();
    state.clips.forEach(c => {
      if (c.el && !c.el._routed) {
        try {
          const src = exportAc.createMediaElementSource(c.el);
          src.connect(dest);
          src.connect(exportAc.destination);
          c.el._routed = true;
        } catch (err) {}
      }
    });
    dest.stream.getAudioTracks().forEach(t => combinedTracks.push(t));
  } catch (e) {}

  const finalStream = new MediaStream(combinedTracks);
  const useMp4 = MediaRecorder.isTypeSupported('video/mp4');
  const mime = useMp4 ? 'video/mp4' : 'video/webm';
  const ext = useMp4 ? '.mp4' : '.webm';

  const recorder = new MediaRecorder(finalStream, { mimeType: mime, videoBitsPerSecond: bitrate });
  const chunks = new Array();

  recorder.ondataavailable = e => { if (e.data.size > 0) chunks.push(e.data); };
  recorder.onstop = () => {
    canvas.width = origW;
    canvas.height = origH;
    drawFrame();

    const blob = new Blob(chunks, { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = (document.getElementById('projectName').value || 'ClipForge_Video') + '_' + targetH + 'p' + ext;
    a.click();

    progressBox.classList.add('hidden');
    exportModal.classList.add('hidden');
    togglePlay(false);
    killAllAudio();
  };

  state.currentTime = 0;
  recorder.start();
  togglePlay(true);

  const timer = setInterval(() => {
    const pct = Math.min(100, Math.round((state.currentTime / state.duration) * 100));
    bar.style.width = pct + '%';
    statusText.textContent = `Рендеринг ${targetH}p (${fps} FPS): ${pct}%`;
    if (!state.isPlaying || state.currentTime >= state.duration) {
      clearInterval(timer);
      if (recorder.state !== 'inactive') recorder.stop();
    }
  }, 100);
};

// === ПЕРЕТАСКИВАНИЕ ОБЪЕКТОВ ПО ЭКРАНУ И ГОРЯЧИЕ КЛАВИШИ ===

let isDraggingCanvas = false;
let dragStartX = 0;
let dragStartY = 0;
let origClipX = 0;
let origClipY = 0;

canvas.style.cursor = 'move';

canvas.addEventListener('mousedown', e => {
  const clip = getSelectedClip() || state.clips.find(c =>
    c.track === 'overlay' && state.currentTime >= c.start && state.currentTime <= c.start + c.duration
  );
  if (!clip) return;
  state.selectedId = clip.id;
  renderTimeline();
  updateInspector();

  isDraggingCanvas = true;
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  dragStartX = e.clientX * scaleX;
  dragStartY = e.clientY * scaleY;
  origClipX = clip.x || 0;
  origClipY = clip.y || 0;
});

window.addEventListener('mousemove', e => {
  if (!isDraggingCanvas) return;
  const clip = getSelectedClip();
  if (!clip) return;
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  clip.x = Math.round(origClipX + (e.clientX * scaleX - dragStartX));
  clip.y = Math.round(origClipY + (e.clientY * scaleY - dragStartY));
  updateInspector();
  drawFrame();
});

window.addEventListener('mouseup', () => {
  isDraggingCanvas = false;
});

window.addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT') return;
  if (e.code === 'Space') {
    e.preventDefault();
    togglePlay();
    if (!state.isPlaying) killAllAudio();
  } else if (e.code === 'KeyS') {
    e.preventDefault();
    document.getElementById('btnSplit').click();
  } else if (e.code === 'Delete' || e.code === 'Backspace') {
    e.preventDefault();
    document.getElementById('btnDelete').click();
  }
});

// === АБСОЛЮТНЫЙ КОНТРОЛЬ ЗВУКА (ПЕРЕХВАТ ВСЕХ ПЛЕЕРОВ БРАУЗЕРА) ===

const activeMediaRegistry = new Set();
const nativeMediaPlay = HTMLMediaElement.prototype.play;

HTMLMediaElement.prototype.play = function() {
  activeMediaRegistry.add(this);
  if (!state.isPlaying) {
    this.pause();
    return Promise.resolve();
  }
  return nativeMediaPlay.apply(this, arguments);
};

function forceSilenceEverything() {
  state.isPlaying = false;
  const playBtn = document.getElementById('btnPlayPause');
  if (playBtn) playBtn.textContent = '▶';

  activeMediaRegistry.forEach(mediaEl => {
    try {
      mediaEl.pause();
    } catch (e) {}
  });

  state.clips.forEach(c => {
    if (c.el && typeof c.el.pause === 'function') {
      try { c.el.pause(); } catch (e) {}
    }
  });

  state.media.forEach(m => {
    if (m.el && typeof m.el.pause === 'function') {
      try { m.el.pause(); } catch (e) {}
    }
  });
}

togglePlay = function(force) {
  const nextState = typeof force === 'boolean' ? force : !state.isPlaying;
  if (!nextState) {
    forceSilenceEverything();
    return;
  }
  state.isPlaying = true;
  document.getElementById('btnPlayPause').textContent = '⏸';
  syncMediaPlayback(true);
};

document.getElementById('btnPlayPause').onclick = () => togglePlay();
document.getElementById('btnToStart').onclick = () => {
  forceSilenceEverything();
  state.currentTime = 0;
  drawFrame();
};
document.getElementById('btnToEnd').onclick = () => {
  forceSilenceEverything();
  state.currentTime = state.duration;
  drawFrame();
};

// === РЕАЛЬНОЕ УСИЛЕНИЕ ЗВУКА ДО 200% И ПЛАВНАЯ СКОРОСТЬ ДО 4X ===

const boostAudioCtx = new (window.AudioContext || window.webkitAudioContext)();

function getVolumeBooster(mediaEl) {
  if (!mediaEl._gainNode) {
    try {
      if (boostAudioCtx.state === 'suspended') boostAudioCtx.resume();
      const source = boostAudioCtx.createMediaElementSource(mediaEl);
      const gain = boostAudioCtx.createGain();
      source.connect(gain);
      gain.connect(boostAudioCtx.destination);
      mediaEl._gainNode = gain;
    } catch (e) {}
  }
  return mediaEl._gainNode;
}

syncMediaPlayback = function(play) {
  if (!play) {
    forceSilenceEverything();
    return;
  }
  state.clips.forEach(c => {
    if (!c.el) return;
    const inRange = state.currentTime >= c.start && state.currentTime <= c.start + c.duration;
    if (inRange) {
      const spd = c.speed || 1;
      c.el.playbackRate = spd;

      const volRatio = (c.volume ?? 100) / 100;
      const booster = getVolumeBooster(c.el);
      if (booster) {
        c.el.volume = 1;
        booster.gain.value = volRatio;
      } else {
        c.el.volume = Math.min(1, volRatio);
      }

      const target = (state.currentTime - c.start) * spd + (c.offset || 0);
      const driftLimit = Math.max(0.45, spd * 0.35);
      if (Math.abs(c.el.currentTime - target) > driftLimit) {
        c.el.currentTime = Math.min(c.el.duration || target, target);
      }
      if (c.el.paused) c.el.play().catch(() => {});
    } else if (!c.el.paused) {
      c.el.pause();
    }
  });
};

document.getElementById('inpVol').addEventListener('input', e => {
  const clip = getSelectedClip();
  if (!clip || !clip.el) return;
  const volRatio = parseFloat(e.target.value) / 100;
  const booster = getVolumeBooster(clip.el);
  if (booster) {
    clip.el.volume = 1;
    booster.gain.value = volRatio;
  }
});

// === ЧИСТЫЙ ЭКСПОРТ СО ЗВУКОМ ДЛЯ МЕДИАПЛЕЕРА WINDOWS ===

const exportAudioDest = boostAudioCtx.createMediaStreamDestination();

getVolumeBooster = function(mediaEl) {
  if (!mediaEl._gainNode) {
    try {
      if (boostAudioCtx.state === 'suspended') boostAudioCtx.resume();
      const source = boostAudioCtx.createMediaElementSource(mediaEl);
      const gain = boostAudioCtx.createGain();
      source.connect(gain);
      gain.connect(boostAudioCtx.destination);
      gain.connect(exportAudioDest);
      mediaEl._gainNode = gain;
    } catch (e) {}
  }
  return mediaEl._gainNode;
};

document.getElementById('btnStartExport').onclick = () => {
  if (state.duration <= 0) return;

  const targetH = parseInt(document.getElementById('exportRes').value, 10);
  const fps = parseInt(document.getElementById('exportFps').value, 10);
  const bitrate = parseInt(document.getElementById('exportBitrate').value, 10);

  const origW = canvas.width;
  const origH = canvas.height;
  const ratio = origW / origH;

  if (ratio >= 1) {
    canvas.height = targetH;
    canvas.width = Math.round(targetH * ratio);
  } else {
    canvas.width = targetH;
    canvas.height = Math.round(targetH / ratio);
  }

  const progressBox = document.getElementById('exportProgressBox');
  const bar = document.getElementById('exportBar');
  const statusText = document.getElementById('exportStatusText');
  progressBox.classList.remove('hidden');

  if (boostAudioCtx.state === 'suspended') boostAudioCtx.resume();
  state.clips.forEach(c => { if (c.el) getVolumeBooster(c.el); });

  const videoStream = canvas.captureStream(fps);
  const combinedTracks = new Array(...videoStream.getVideoTracks());
  exportAudioDest.stream.getAudioTracks().forEach(t => combinedTracks.push(t));

  const finalStream = new MediaStream(combinedTracks);
  const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
    ? 'video/webm;codecs=vp9,opus'
    : 'video/webm';

  const recorder = new MediaRecorder(finalStream, { mimeType: mime, videoBitsPerSecond: bitrate });
  const chunks = new Array();

  recorder.ondataavailable = e => { if (e.data.size > 0) chunks.push(e.data); };
  recorder.onstop = () => {
    canvas.width = origW;
    canvas.height = origH;
    drawFrame();

    const blob = new Blob(chunks, { type: 'video/webm' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = (document.getElementById('projectName').value || 'ClipForge_Video') + '_' + targetH + 'p.webm';
    a.click();

    progressBox.classList.add('hidden');
    exportModal.classList.add('hidden');
    forceSilenceEverything();
  };

  state.currentTime = 0;
  recorder.start();
  togglePlay(true);

  const timer = setInterval(() => {
    const pct = Math.min(100, Math.round((state.currentTime / state.duration) * 100));
    bar.style.width = pct + '%';
    statusText.textContent = `Рендеринг ${targetH}p (${fps} FPS): ${pct}%`;
    if (!state.isPlaying || state.currentTime >= state.duration) {
      clearInterval(timer);
      if (recorder.state !== 'inactive') recorder.stop();
    }
  }, 100);
};

// === ЖЕСТКАЯ ЗАЩИТА ОТ РАННЕЙ ОСТАНОВКИ РЕНДЕРА В ЛЮБОМ МАСШТАБЕ ===

document.getElementById('btnStartExport').onclick = () => {
  if (state.duration <= 0) return;

  const targetH = parseInt(document.getElementById('exportRes').value, 10);
  const fps = parseInt(document.getElementById('exportFps').value, 10);
  const bitrate = parseInt(document.getElementById('exportBitrate').value, 10);
  const totalSec = state.duration;

  const origW = canvas.width;
  const origH = canvas.height;
  const ratio = origW / origH;

  if (ratio >= 1) {
    canvas.height = targetH;
    canvas.width = Math.round(targetH * ratio);
  } else {
    canvas.width = targetH;
    canvas.height = Math.round(targetH / ratio);
  }

  const progressBox = document.getElementById('exportProgressBox');
  const bar = document.getElementById('exportBar');
  const statusText = document.getElementById('exportStatusText');
  progressBox.classList.remove('hidden');

  if (boostAudioCtx.state === 'suspended') boostAudioCtx.resume();
  state.clips.forEach(c => { if (c.el) getVolumeBooster(c.el); });

  forceSilenceEverything();
  state.currentTime = 0;
  drawFrame();

  const videoStream = canvas.captureStream(fps);
  const combinedTracks = new Array(...videoStream.getVideoTracks());
  exportAudioDest.stream.getAudioTracks().forEach(t => combinedTracks.push(t));

  const finalStream = new MediaStream(combinedTracks);
  const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
    ? 'video/webm;codecs=vp9,opus'
    : 'video/webm';

  const recorder = new MediaRecorder(finalStream, { mimeType: mime, videoBitsPerSecond: bitrate });
  const chunks = new Array();

  recorder.ondataavailable = e => { if (e.data && e.data.size > 0) chunks.push(e.data); };
  recorder.onstop = () => {
    canvas.width = origW;
    canvas.height = origH;
    drawFrame();

    const blob = new Blob(chunks, { type: 'video/webm' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = (document.getElementById('projectName').value || 'ClipForge_Video') + '_' + targetH + 'p.webm';
    a.click();

    progressBox.classList.add('hidden');
    exportModal.classList.add('hidden');
    forceSilenceEverything();
  };

  recorder.start(200);
  state.isPlaying = true;
  document.getElementById('btnPlayPause').textContent = '⏸';
  syncMediaPlayback(true);

  const exportStartWallTime = performance.now();
  const timer = setInterval(() => {
    const elapsedWall = (performance.now() - exportStartWallTime) / 1000;
    const pct = Math.min(100, Math.round((state.currentTime / totalSec) * 100));
    bar.style.width = pct + '%';
    statusText.textContent = `Рендеринг ${targetH}p (${fps} FPS): ${pct}%`;

    if (elapsedWall >= totalSec + 0.15) {
      clearInterval(timer);
      forceSilenceEverything();
      if (recorder.state !== 'inactive') recorder.stop();
    }
  }, 100);
};
