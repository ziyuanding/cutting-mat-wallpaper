/* Editor UI: state, panels, layer list, property forms, canvas interaction, export. */
(function () {
  'use strict';
  const { t, setLang, apply: applyI18n, getLang, LANGS } = CMW.i18n;
  const R = CMW.render;
  const STORAGE_KEY = 'cutting-mat-wallpaper:state:v1';

  const PRESETS = [
    { id: 'samsung-s24e510c', name: 'Samsung S24E510C · 23.5″ 1920×1080', w: 1920, h: 1080, pitch: 0.2715 },
    { id: 'fhd-21.5', name: '21.5″ 1920×1080', w: 1920, h: 1080, pitch: 0.24825 },
    { id: 'fhd-23.8', name: '23.8″ 1920×1080', w: 1920, h: 1080, pitch: 0.2745 },
    { id: 'fhd-27', name: '27″ 1920×1080', w: 1920, h: 1080, pitch: 0.3114 },
    { id: 'wuxga-24', name: '24.1″ 1920×1200', w: 1920, h: 1200, pitch: 0.27 },
    { id: 'qhd-27', name: '27″ 2560×1440', w: 2560, h: 1440, pitch: 0.2331 },
    { id: 'uwqhd-34', name: '34″ 3440×1440', w: 3440, h: 1440, pitch: 0.2325 },
    { id: 'uhd-27', name: '27″ 3840×2160', w: 3840, h: 2160, pitch: 0.1554 },
    { id: 'uhd-32', name: '31.5″ 3840×2160', w: 3840, h: 2160, pitch: 0.1816 },
  ];

  const FONTS = [
    'Georgia, "Times New Roman", serif',
    'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
    'Bahnschrift, "DIN Alternate", "Segoe UI", sans-serif',
    '"Cascadia Mono", Consolas, "SF Mono", Menlo, monospace',
    '"Palatino Linotype", Palatino, "Book Antiqua", serif',
    '"Noto Serif SC", "Source Han Serif SC", "Songti SC", SimSun, serif',
    '"Microsoft YaHei", "PingFang SC", "Noto Sans SC", sans-serif',
    '"Yu Gothic", "Hiragino Sans", "Noto Sans JP", sans-serif',
  ];

  // ---------------------------------------------------------------- state --
  function baseLayers() {
    return [
      { id: 'background', type: 'background', visible: true, color: '#181818', vignette: 0.35, grain: 2 },
      { id: 'fog', type: 'fog', visible: true, opacity: 1, intensity: 0.6, scale: 1, count: 8, tone: 'mixed', seed: 7 },
      {
        id: 'mat', type: 'mat', visible: true, opacity: 1,
        gridColor: '#4f4f4f', borderColor: '#707070', majorEvery: 0, majorColor: '#626262',
        ticks: true, halfTicks: true, labels: true, labelEvery: 5, labelSize: 11,
        tickColor: '#6a6a6a', labelColor: '#7c7c7c',
        diagonals: true, angles: '15, 30, 45, 60, 75', diagOrigin: 'bottom-left', diagColor: '#4c4c4c',
      },
    ];
  }

  function textDefaults() {
    return {
      type: 'text', visible: true, text: t('layer.defaultText'),
      fontFamily: FONTS[0], fontSize: 40, fontWeight: '400', italic: false,
      color: '#d2d2d2', opacity: 1, align: 'center', lineHeight: 1.25, letterSpacing: 0, rotation: 0,
      x: 960, y: 540,
    };
  }

  function defaultState() {
    return {
      screen: { preset: 'samsung-s24e510c', width: 1920, height: 1080, pitch: 0.2715 },
      margins: { top: 90, right: 110, bottom: 90, left: 110, linked: false },
      layers: baseLayers(),
      selected: 'mat',
      view: { zoom: 'fit', guides: true },
    };
  }

  let uidCounter = 0;
  const uid = () => `t${Date.now().toString(36)}${(uidCounter++).toString(36)}`;
  const num = (v, d) => (Number.isFinite(Number(v)) ? Number(v) : d);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  function normalize(raw) {
    const d = defaultState();
    if (!raw || typeof raw !== 'object') return d;
    const s = {
      screen: { ...d.screen, ...(raw.screen || {}) },
      margins: { ...d.margins, ...(raw.margins || {}) },
      view: { ...d.view, ...(raw.view || {}) },
      selected: raw.selected ?? d.selected,
      layers: [],
    };
    s.screen.width = clamp(Math.round(num(s.screen.width, 1920)), 100, 16384);
    s.screen.height = clamp(Math.round(num(s.screen.height, 1080)), 100, 16384);
    s.screen.pitch = clamp(num(s.screen.pitch, 0.2715), 0.01, 5);
    for (const k of ['top', 'right', 'bottom', 'left']) s.margins[k] = Math.max(0, Math.round(num(s.margins[k], 0)));

    const bases = Object.fromEntries(d.layers.map((l) => [l.type, l]));
    const seen = new Set();
    for (const l of Array.isArray(raw.layers) ? raw.layers : []) {
      if (!l || typeof l !== 'object') continue;
      if (l.type === 'text') s.layers.push({ ...textDefaults(), ...l, id: String(l.id || uid()) });
      else if (bases[l.type] && !seen.has(l.type)) {
        s.layers.push({ ...bases[l.type], ...l, id: l.type });
        seen.add(l.type);
      }
    }
    for (const l of d.layers) if (!seen.has(l.type)) s.layers.splice(l.type === 'background' ? 0 : 1, 0, { ...l });
    const bi = s.layers.findIndex((l) => l.type === 'background');
    if (bi > 0) s.layers.unshift(s.layers.splice(bi, 1)[0]);
    if (!s.layers.some((l) => l.id === s.selected)) s.selected = null;
    return s;
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return normalize(JSON.parse(raw));
    } catch (e) { /* ignore */ }
    return defaultState();
  }

  let state = loadState();
  let saveTimer = 0;
  function saveSoon() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* ignore */ }
    }, 250);
  }

  const getLayer = (id) => state.layers.find((l) => l.id === id) || null;
  const selectedLayer = () => getLayer(state.selected);

  // ------------------------------------------------------------- elements --
  const $ = (id) => document.getElementById(id);
  const canvas = $('canvas');
  const ctx = canvas.getContext('2d');
  const stage = $('stage');
  const wrap = $('canvasWrap');
  const selBox = $('selBox');
  const guideRect = $('guideRect');
  const snapV = $('snapV');
  const snapH = $('snapH');

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  let toastTimer = 0;
  function toast(msg, ms = 2600) {
    const box = $('toast');
    box.textContent = msg;
    box.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => box.classList.remove('show'), ms);
  }

  // ------------------------------------------------------------ rendering --
  let geom = R.computeGeometry(state);
  let raf = 0;
  let viewScale = 1;

  function scheduleRender() {
    if (!raf) raf = requestAnimationFrame(() => { raf = 0; renderNow(); });
  }

  function renderNow() {
    const { width: W, height: H } = state.screen;
    if (canvas.width !== W || canvas.height !== H) {
      canvas.width = W;
      canvas.height = H;
      layoutCanvas();
    }
    geom = R.renderAll(ctx, state);
    updateOverlay();
    updateInfo();
  }

  function layoutCanvas() {
    const { width: W, height: H } = state.screen;
    const dpr = window.devicePixelRatio || 1;
    let cssW;
    if (state.view.zoom === 'actual') {
      cssW = W / dpr;
    } else {
      const pad = 32;
      const sw = Math.max(50, stage.clientWidth - pad);
      const sh = Math.max(50, stage.clientHeight - pad);
      cssW = Math.min(sw, (sh * W) / H);
    }
    const cssH = (cssW * H) / W;
    canvas.style.width = `${cssW}px`;
    canvas.style.height = `${cssH}px`;
    wrap.style.width = `${cssW}px`;
    wrap.style.height = `${cssH}px`;
    viewScale = cssW / W;
    stage.classList.toggle('actual', state.view.zoom === 'actual');
    document.querySelectorAll('[data-zoom]').forEach((b) => b.classList.toggle('active', b.dataset.zoom === state.view.zoom));
    updateOverlay();
  }

  function updateOverlay() {
    const s = viewScale;
    const m = state.margins;
    const { width: W, height: H } = state.screen;
    guideRect.hidden = !state.view.guides;
    if (state.view.guides) {
      Object.assign(guideRect.style, {
        left: `${m.left * s}px`, top: `${m.top * s}px`,
        width: `${Math.max(0, W - m.left - m.right) * s}px`,
        height: `${Math.max(0, H - m.top - m.bottom) * s}px`,
      });
    }
    const l = selectedLayer();
    if (l && l.type === 'text' && l.visible) {
      const mt = R.measureTextLayer(ctx, l);
      const pad = 6;
      selBox.hidden = false;
      Object.assign(selBox.style, {
        left: `${l.x * s}px`, top: `${l.y * s}px`,
        width: `${mt.w * s + pad * 2}px`, height: `${mt.h * s + pad * 2}px`,
        transform: `translate(-50%, -50%) rotate(${l.rotation}deg)`,
      });
    } else {
      selBox.hidden = true;
    }
  }

  function updateInfo() {
    const g = geom;
    const dl = $('info');
    dl.textContent = '';
    const row = (k, v, cls) => {
      const dt = el('dt', null, k);
      const dd = el('dd', cls, v);
      dl.append(dt, dd);
    };
    row(t('info.pxPerCm'), `${g.S.toFixed(3)} px`);
    if (g.valid) {
      row(t('info.grid'), `${g.cols} × ${g.rows} cm`);
      row(t('info.matPx'), `${g.R - g.L + 1} × ${g.B - g.T + 1} px`);
    } else {
      const dd = el('p', 'warn', t('info.invalid'));
      dl.append(dd);
    }
    row(t('info.dpr'), String(Math.round((window.devicePixelRatio || 1) * 100) / 100));
  }

  // ----------------------------------------------------------- left panel --
  function fillPresets() {
    const sel = $('presetSelect');
    sel.textContent = '';
    for (const p of PRESETS) sel.append(new Option(p.name, p.id));
    sel.append(new Option(t('screen.custom'), 'custom'));
    sel.value = state.screen.preset;
  }

  function syncScreenInputs() {
    $('inpW').value = state.screen.width;
    $('inpH').value = state.screen.height;
    $('inpPitch').value = state.screen.pitch;
    $('presetSelect').value = PRESETS.some((p) => p.id === state.screen.preset) ? state.screen.preset : 'custom';
    $('mTop').value = state.margins.top;
    $('mRight').value = state.margins.right;
    $('mBottom').value = state.margins.bottom;
    $('mLeft').value = state.margins.left;
    $('chkLink').checked = !!state.margins.linked;
    $('chkGuides').checked = !!state.view.guides;
  }

  function matchPreset() {
    const s = state.screen;
    const p = PRESETS.find((p) => p.w === s.width && p.h === s.height && Math.abs(p.pitch - s.pitch) < 1e-6);
    s.preset = p ? p.id : 'custom';
    $('presetSelect').value = s.preset;
  }

  function screenChanged() {
    layoutCanvas();
    scheduleRender();
    saveSoon();
  }

  function bindLeftPanel() {
    $('presetSelect').addEventListener('change', (e) => {
      const p = PRESETS.find((p) => p.id === e.target.value);
      state.screen.preset = e.target.value;
      if (p) Object.assign(state.screen, { width: p.w, height: p.h, pitch: p.pitch });
      syncScreenInputs();
      screenChanged();
    });
    const numInput = (id, apply) => {
      $(id).addEventListener('change', (e) => {
        const v = Number(e.target.value);
        if (!Number.isFinite(v) || v <= 0) { toast(t('toast.invalidNumber')); syncScreenInputs(); return; }
        apply(v);
        matchPreset();
        syncScreenInputs();
        screenChanged();
      });
    };
    numInput('inpW', (v) => { state.screen.width = clamp(Math.round(v), 100, 16384); });
    numInput('inpH', (v) => { state.screen.height = clamp(Math.round(v), 100, 16384); });
    numInput('inpPitch', (v) => { state.screen.pitch = clamp(v, 0.01, 5); });

    $('btnDiag').addEventListener('click', () => {
      const d = Number($('inpDiag').value);
      if (!(d > 0)) { toast(t('toast.invalidNumber')); return; }
      const { width: W, height: H } = state.screen;
      state.screen.pitch = Math.round(((d * 25.4) / Math.hypot(W, H)) * 1e5) / 1e5;
      matchPreset();
      syncScreenInputs();
      screenChanged();
      toast(t('toast.calibrated', { pitch: state.screen.pitch }));
    });

    $('btnDetect').addEventListener('click', () => {
      const dpr = window.devicePixelRatio || 1;
      state.screen.width = clamp(Math.round(screen.width * dpr), 100, 16384);
      state.screen.height = clamp(Math.round(screen.height * dpr), 100, 16384);
      matchPreset();
      syncScreenInputs();
      screenChanged();
      toast(t('toast.detected', { w: state.screen.width, h: state.screen.height }));
    });

    $('btnCalib').addEventListener('click', () => {
      const L = Number($('inpMeasured').value);
      if (!(L > 0)) { toast(t('toast.invalidNumber')); return; }
      state.screen.pitch = Math.round(state.screen.pitch * (L / 10) * 1e5) / 1e5;
      $('inpMeasured').value = '';
      matchPreset();
      syncScreenInputs();
      screenChanged();
      toast(t('toast.calibrated', { pitch: state.screen.pitch }));
    });

    const sides = { mTop: 'top', mRight: 'right', mBottom: 'bottom', mLeft: 'left' };
    for (const [id, key] of Object.entries(sides)) {
      $(id).addEventListener('input', (e) => {
        const v = Number(e.target.value);
        if (!Number.isFinite(v) || v < 0) return;
        const r = Math.round(v);
        if (state.margins.linked) for (const k of Object.values(sides)) state.margins[k] = r;
        else state.margins[key] = r;
        if (state.margins.linked) for (const [i2, k2] of Object.entries(sides)) if (i2 !== id) $(i2).value = r;
        scheduleRender();
        updateOverlay();
        saveSoon();
      });
      $(id).addEventListener('change', syncScreenInputs);
    }
    $('chkLink').addEventListener('change', (e) => {
      state.margins.linked = e.target.checked;
      if (state.margins.linked) {
        const v = state.margins.top;
        Object.assign(state.margins, { top: v, right: v, bottom: v, left: v });
        syncScreenInputs();
        scheduleRender();
      }
      saveSoon();
    });

    $('btnSaveJson').addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
      download(blob, 'cutting-mat-settings.json');
    });
    $('btnLoadJson').addEventListener('click', () => $('fileJson').click());
    $('fileJson').addEventListener('change', async (e) => {
      const f = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!f) return;
      try {
        state = normalize(JSON.parse(await f.text()));
        refreshAll();
        toast(t('toast.loaded'));
      } catch (err) {
        toast(t('toast.loadFailed'));
      }
    });
    $('btnReset').addEventListener('click', () => {
      if (!confirm(t('confirm.reset'))) return;
      state = defaultState();
      refreshAll();
    });
  }

  // ---------------------------------------------------------- layer list --
  function layerName(l) {
    if (l.type !== 'text') return t(`layer.${l.type}`);
    const first = String(l.text || '').split('\n').find((s) => s.trim()) || '';
    return first.trim() || t('layer.text');
  }

  const ICONS = {
    text: '<path d="M4 5V3h12v2M10 3v14M7.5 17h5"/>',
    mat: '<rect x="2.5" y="4.5" width="15" height="11" rx="1"/><path d="M7.5 4.5v11M12.5 4.5v11M2.5 10h15"/>',
    fog: '<path d="M3 8h9M6 12h11M3 16h8M13 4h4"/>',
    background: '<rect x="3" y="3" width="14" height="14" rx="2"/>',
    eye: '<path d="M1.5 10S4.5 4.5 10 4.5 18.5 10 18.5 10 15.5 15.5 10 15.5 1.5 10 1.5 10z"/><circle cx="10" cy="10" r="2.5"/>',
    eyeOff: '<path d="M3 3l14 14M8.2 4.7A8.6 8.6 0 0 1 10 4.5c5.5 0 8.5 5.5 8.5 5.5a14 14 0 0 1-2.6 3.3M5.4 6.3A14 14 0 0 0 1.5 10s3 5.5 8.5 5.5a8 8 0 0 0 3.6-.8"/>',
    lock: '<rect x="5" y="9" width="10" height="8" rx="1.5"/><path d="M7 9V6.5a3 3 0 0 1 6 0V9"/>',
  };
  const svg = (name) => `<svg viewBox="0 0 20 20" aria-hidden="true">${ICONS[name]}</svg>`;

  function renderLayerList() {
    const ul = $('layerList');
    ul.textContent = '';
    for (let i = state.layers.length - 1; i >= 0; i--) {
      const l = state.layers[i];
      const li = el('li', 'layer-item');
      li.dataset.id = l.id;
      li.tabIndex = 0;
      li.setAttribute('role', 'option');
      li.setAttribute('aria-selected', String(l.id === state.selected));
      if (l.id === state.selected) li.classList.add('selected');
      if (!l.visible) li.classList.add('hidden-layer');

      const eye = el('button', 'icon-btn eye');
      eye.type = 'button';
      if (l.type === 'background') {
        eye.innerHTML = svg('lock');
        eye.disabled = true;
        eye.title = t('layers.locked');
      } else {
        eye.innerHTML = svg(l.visible ? 'eye' : 'eyeOff');
        eye.title = t('layers.toggle');
        eye.addEventListener('click', (e) => {
          e.stopPropagation();
          l.visible = !l.visible;
          renderLayerList();
          scheduleRender();
          saveSoon();
        });
      }
      eye.setAttribute('aria-label', eye.title);
      const icon = el('span', 'layer-icon');
      icon.innerHTML = svg(l.type);
      const name = el('span', 'layer-name', layerName(l));
      if (l.type === 'text') name.style.fontFamily = l.fontFamily;
      li.append(eye, icon, name);
      li.addEventListener('click', () => select(l.id));
      li.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(l.id); } });
      ul.append(li);
    }
    updateToolbar();
  }

  function updateToolbar() {
    const l = selectedLayer();
    const idx = l ? state.layers.indexOf(l) : -1;
    $('btnDup').disabled = !(l && l.type === 'text');
    $('btnDel').disabled = !(l && l.type === 'text');
    $('btnUp').disabled = !(l && l.type !== 'background' && idx < state.layers.length - 1);
    $('btnDown').disabled = !(l && l.type !== 'background' && idx > 1);
  }

  function select(id) {
    if (state.selected === id) return;
    state.selected = id;
    renderLayerList();
    renderProps();
    updateOverlay();
    saveSoon();
  }

  function addText() {
    const l = { ...textDefaults(), id: uid() };
    l.x = Math.round(geom.valid ? geom.cx : state.screen.width / 2);
    l.y = Math.round(geom.valid ? geom.cy : state.screen.height / 2);
    state.layers.push(l);
    state.selected = l.id;
    renderLayerList();
    renderProps();
    scheduleRender();
    saveSoon();
    const ta = document.querySelector('#props textarea');
    if (ta) { ta.focus(); ta.select(); }
  }

  function duplicate() {
    const l = selectedLayer();
    if (!l || l.type !== 'text') return;
    const c = { ...l, id: uid(), x: l.x + 20, y: l.y + 20 };
    state.layers.splice(state.layers.indexOf(l) + 1, 0, c);
    state.selected = c.id;
    renderLayerList();
    renderProps();
    scheduleRender();
    saveSoon();
  }

  function move(dir) {
    const l = selectedLayer();
    if (!l || l.type === 'background') return;
    const i = state.layers.indexOf(l);
    const j = i + dir;
    if (j < 1 || j >= state.layers.length) return;
    state.layers.splice(i, 1);
    state.layers.splice(j, 0, l);
    renderLayerList();
    scheduleRender();
    saveSoon();
  }

  function removeSelected() {
    const l = selectedLayer();
    if (!l || l.type !== 'text') return;
    state.layers.splice(state.layers.indexOf(l), 1);
    state.selected = null;
    renderLayerList();
    renderProps();
    scheduleRender();
    saveSoon();
  }

  // ------------------------------------------------------- property forms --
  const SCHEMAS = {
    background: [
      { key: 'color', type: 'color', label: 'props.color' },
      { key: 'vignette', type: 'range', min: 0, max: 1, step: 0.01, label: 'props.vignette' },
      { key: 'grain', type: 'range', min: 0, max: 12, step: 0.5, label: 'props.grain' },
      { type: 'hint', label: 'props.grainHint' },
    ],
    fog: [
      { type: 'hint', label: 'props.fogHint' },
      { key: 'intensity', type: 'range', min: 0, max: 1, step: 0.01, label: 'props.intensity' },
      { key: 'scale', type: 'range', min: 0.3, max: 2.5, step: 0.05, label: 'props.scale' },
      { key: 'count', type: 'range', min: 1, max: 30, step: 1, label: 'props.count' },
      { key: 'tone', type: 'select', label: 'props.tone', options: ['mixed', 'dark', 'light'].map((v) => [v, `tone.${v}`]) },
      { key: 'seed', type: 'seed', label: 'props.seed' },
      { key: 'opacity', type: 'range', min: 0, max: 1, step: 0.01, label: 'props.opacity' },
    ],
    mat: [
      { type: 'section', label: 'props.grid' },
      { key: 'gridColor', type: 'color', label: 'props.gridColor' },
      { key: 'borderColor', type: 'color', label: 'props.borderColor' },
      { key: 'majorEvery', type: 'number', min: 0, max: 100, step: 1, label: 'props.majorEvery' },
      { key: 'majorColor', type: 'color', label: 'props.majorColor' },
      { key: 'opacity', type: 'range', min: 0, max: 1, step: 0.01, label: 'props.opacity' },
      { type: 'section', label: 'props.ruler' },
      { key: 'ticks', type: 'checkbox', label: 'props.ticks' },
      { key: 'halfTicks', type: 'checkbox', label: 'props.halfTicks' },
      { key: 'labels', type: 'checkbox', label: 'props.labels' },
      { key: 'labelEvery', type: 'number', min: 1, max: 100, step: 1, label: 'props.labelEvery' },
      { key: 'labelSize', type: 'number', min: 6, max: 48, step: 1, label: 'props.labelSize' },
      { key: 'tickColor', type: 'color', label: 'props.tickColor' },
      { key: 'labelColor', type: 'color', label: 'props.labelColor' },
      { type: 'section', label: 'props.anglesSection' },
      { key: 'diagonals', type: 'checkbox', label: 'props.diagonals' },
      { key: 'angles', type: 'text', label: 'props.angles' },
      { key: 'diagOrigin', type: 'select', label: 'props.diagOrigin', options: ['bottom-left', 'bottom-right', 'top-left', 'top-right'].map((v) => [v, `origin.${v}`]) },
      { key: 'diagColor', type: 'color', label: 'props.diagColor' },
    ],
    text: [
      { key: 'text', type: 'textarea', label: 'props.text' },
      { key: 'fontFamily', type: 'font', label: 'props.font' },
      { key: 'fontSize', type: 'number', min: 4, max: 2000, step: 1, label: 'props.fontSize', half: true },
      { key: 'fontWeight', type: 'select', label: 'props.fontWeight', half: true, options: ['300', '400', '500', '600', '700'].map((v) => [v, `weight.${v}`]) },
      { key: 'color', type: 'color', label: 'props.color' },
      { key: 'opacity', type: 'range', min: 0, max: 1, step: 0.01, label: 'props.opacity' },
      { key: 'align', type: 'segmented', label: 'props.align', options: ['left', 'center', 'right'].map((v) => [v, `align.${v}`]) },
      { key: 'italic', type: 'checkbox', label: 'props.italic' },
      { key: 'lineHeight', type: 'number', min: 0.5, max: 4, step: 0.05, label: 'props.lineHeight', half: true },
      { key: 'letterSpacing', type: 'number', min: -50, max: 200, step: 0.5, label: 'props.letterSpacing', half: true },
      { key: 'rotation', type: 'number', min: -360, max: 360, step: 1, label: 'props.rotation' },
      { type: 'section', label: 'props.position' },
      { key: 'x', type: 'number', step: 1, label: 'props.x', half: true },
      { key: 'y', type: 'number', step: 1, label: 'props.y', half: true },
      { type: 'actions', items: [['props.centerH', 'centerH'], ['props.centerV', 'centerV'], ['props.centerMat', 'centerMat']] },
      { type: 'hint', label: 'props.textHint' },
    ],
  };

  let fieldUpdaters = [];

  function onPropChange(layer, key) {
    if (key === 'text' || key === 'fontFamily') {
      renderLayerList();
      const head = document.querySelector('#props .props-head');
      if (head) head.textContent = layerName(layer);
    }
    scheduleRender();
    saveSoon();
  }

  function textActions(action) {
    const l = selectedLayer();
    if (!l) return;
    if (action === 'centerH') l.x = Math.round(state.screen.width / 2);
    if (action === 'centerV') l.y = Math.round(state.screen.height / 2);
    if (action === 'centerMat' && geom.valid) { l.x = Math.round(geom.cx); l.y = Math.round(geom.cy); }
    refreshFields();
    scheduleRender();
    saveSoon();
  }

  let fieldSeq = 0;
  function buildField(def, layer) {
    if (def.type === 'section') return el('h3', 'section-title', t(def.label));
    if (def.type === 'hint') return el('p', 'hint', t(def.label));
    if (def.type === 'actions') {
      const row = el('div', 'btn-row');
      for (const [label, action] of def.items) {
        const b = el('button', 'btn small', t(label));
        b.type = 'button';
        b.addEventListener('click', () => textActions(action));
        row.append(b);
      }
      return row;
    }

    const id = `f-${def.key}-${fieldSeq++}`;
    const set = (v) => { layer[def.key] = v; onPropChange(layer, def.key); };
    const wrapEl = el(def.type === 'checkbox' ? 'label' : 'div', `field${def.half ? ' half' : ''}`);
    const lab = el(def.type === 'checkbox' ? 'span' : 'label', null, t(def.label));
    if (def.type !== 'checkbox') lab.htmlFor = id;

    let input;
    switch (def.type) {
      case 'color': {
        const row = el('div', 'color-row');
        input = el('input');
        input.type = 'color';
        const hex = el('input', 'hex');
        hex.type = 'text';
        hex.maxLength = 7;
        hex.spellcheck = false;
        hex.setAttribute('aria-label', t(def.label));
        input.addEventListener('input', () => { hex.value = input.value; set(input.value); });
        hex.addEventListener('change', () => {
          const v = hex.value.trim();
          if (/^#?[0-9a-f]{6}$/i.test(v)) { const c = v.startsWith('#') ? v : `#${v}`; input.value = c; set(c.toLowerCase()); }
          hex.value = layer[def.key];
        });
        fieldUpdaters.push(() => { input.value = layer[def.key]; hex.value = layer[def.key]; });
        row.append(input, hex);
        input.id = id;
        wrapEl.append(lab, row);
        return wrapEl;
      }
      case 'range': {
        const row = el('div', 'range-row');
        input = el('input');
        input.type = 'range';
        Object.assign(input, { min: def.min, max: def.max, step: def.step });
        const n = el('input', 'range-num');
        n.type = 'number';
        Object.assign(n, { min: def.min, max: def.max, step: def.step });
        n.setAttribute('aria-label', t(def.label));
        input.addEventListener('input', () => { n.value = input.value; set(Number(input.value)); });
        n.addEventListener('change', () => {
          const v = Number(n.value);
          if (Number.isFinite(v)) { const c = clamp(v, def.min, def.max); input.value = c; set(c); }
          n.value = layer[def.key];
        });
        fieldUpdaters.push(() => { input.value = layer[def.key]; n.value = layer[def.key]; });
        row.append(input, n);
        input.id = id;
        wrapEl.append(lab, row);
        return wrapEl;
      }
      case 'number': {
        input = el('input');
        input.type = 'number';
        if (def.min != null) input.min = def.min;
        if (def.max != null) input.max = def.max;
        input.step = def.step || 1;
        input.addEventListener('input', () => {
          let v = Number(input.value);
          if (input.value === '' || !Number.isFinite(v)) return;
          if (def.min != null) v = Math.max(def.min, v);
          if (def.max != null) v = Math.min(def.max, v);
          set(v);
        });
        input.addEventListener('change', () => { input.value = layer[def.key]; });
        fieldUpdaters.push(() => { if (document.activeElement !== input) input.value = layer[def.key]; });
        break;
      }
      case 'checkbox': {
        input = el('input');
        input.type = 'checkbox';
        input.addEventListener('change', () => set(input.checked));
        fieldUpdaters.push(() => { input.checked = !!layer[def.key]; });
        wrapEl.className = 'check';
        wrapEl.append(input, lab);
        input.id = id;
        return wrapEl;
      }
      case 'select': {
        input = el('select');
        for (const [v, k] of def.options) input.append(new Option(t(k), v));
        input.addEventListener('change', () => set(input.value));
        fieldUpdaters.push(() => { input.value = String(layer[def.key]); });
        break;
      }
      case 'segmented': {
        const seg = el('div', 'segmented full');
        seg.setAttribute('role', 'group');
        seg.setAttribute('aria-label', t(def.label));
        const btns = def.options.map(([v, k]) => {
          const b = el('button', null, t(k));
          b.type = 'button';
          b.addEventListener('click', () => { set(v); upd(); });
          seg.append(b);
          return [v, b];
        });
        const upd = () => btns.forEach(([v, b]) => b.classList.toggle('active', layer[def.key] === v));
        fieldUpdaters.push(upd);
        const lab2 = el('span', 'label', t(def.label));
        wrapEl.append(lab2, seg);
        return wrapEl;
      }
      case 'text':
      case 'font': {
        input = el('input');
        input.type = 'text';
        input.spellcheck = false;
        if (def.type === 'font') input.setAttribute('list', 'fontList');
        input.addEventListener('input', () => set(input.value));
        fieldUpdaters.push(() => { if (document.activeElement !== input) input.value = layer[def.key]; });
        break;
      }
      case 'textarea': {
        input = el('textarea');
        input.rows = 3;
        input.addEventListener('input', () => set(input.value));
        fieldUpdaters.push(() => { if (document.activeElement !== input) input.value = layer[def.key]; });
        break;
      }
      case 'seed': {
        const row = el('div', 'seed-row');
        input = el('input');
        input.type = 'number';
        input.step = 1;
        input.addEventListener('input', () => { const v = Math.floor(Number(input.value)); if (Number.isFinite(v)) set(v); });
        const b = el('button', 'btn small', t('props.randomize'));
        b.type = 'button';
        b.addEventListener('click', () => { const v = Math.floor(Math.random() * 1e6); input.value = v; set(v); });
        fieldUpdaters.push(() => { input.value = layer[def.key]; });
        input.id = id;
        row.append(input, b);
        wrapEl.append(lab, row);
        return wrapEl;
      }
      default:
        return el('div');
    }
    input.id = id;
    wrapEl.append(lab, input);
    return wrapEl;
  }

  function renderProps() {
    const box = $('props');
    box.textContent = '';
    fieldUpdaters = [];
    const l = selectedLayer();
    if (!l) {
      box.append(el('p', 'hint', t('props.empty')));
      return;
    }
    const head = el('div', 'props-head', layerName(l));
    box.append(head);
    const form = el('div', 'form');
    for (const def of SCHEMAS[l.type]) form.append(buildField(def, l));
    box.append(form);
    refreshFields();
  }

  function refreshFields() {
    for (const f of fieldUpdaters) f();
  }

  // ---------------------------------------------------- canvas interaction --
  function toCanvas(e) {
    const r = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * canvas.width,
      y: ((e.clientY - r.top) / r.height) * canvas.height,
    };
  }

  function hitTest(p) {
    for (let i = state.layers.length - 1; i >= 0; i--) {
      const l = state.layers[i];
      if (l.type !== 'text' || !l.visible) continue;
      const m = R.measureTextLayer(ctx, l);
      const a = (-l.rotation * Math.PI) / 180;
      const dx = p.x - l.x;
      const dy = p.y - l.y;
      const lx = dx * Math.cos(a) - dy * Math.sin(a);
      const ly = dx * Math.sin(a) + dy * Math.cos(a);
      const pad = 6 / viewScale;
      if (Math.abs(lx) <= m.w / 2 + pad && Math.abs(ly) <= m.h / 2 + pad) return l;
    }
    return null;
  }

  let drag = null;
  function bindCanvas() {
    wrap.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      const p = toCanvas(e);
      const hit = hitTest(p);
      if (!hit) { select(null); return; }
      select(hit.id);
      drag = { id: hit.id, dx: p.x - hit.x, dy: p.y - hit.y };
      wrap.setPointerCapture(e.pointerId);
      wrap.classList.add('dragging');
      e.preventDefault();
    });
    wrap.addEventListener('pointermove', (e) => {
      const p = toCanvas(e);
      if (!drag) {
        wrap.style.cursor = hitTest(p) ? 'move' : '';
        return;
      }
      const l = getLayer(drag.id);
      if (!l) return;
      let nx = p.x - drag.dx;
      let ny = p.y - drag.dy;
      let sv = null;
      let sh = null;
      if (!e.altKey) {
        const th = 8 / viewScale;
        const xs = [state.screen.width / 2];
        const ys = [state.screen.height / 2];
        if (geom.valid) { xs.push(geom.cx); ys.push(geom.cy); }
        for (const x of xs) if (Math.abs(nx - x) < th) { nx = x; sv = x; break; }
        for (const y of ys) if (Math.abs(ny - y) < th) { ny = y; sh = y; break; }
      }
      l.x = Math.round(nx);
      l.y = Math.round(ny);
      snapV.hidden = sv == null;
      snapH.hidden = sh == null;
      if (sv != null) snapV.style.left = `${sv * viewScale}px`;
      if (sh != null) snapH.style.top = `${sh * viewScale}px`;
      refreshFields();
      scheduleRender();
    });
    const end = () => {
      if (!drag) return;
      drag = null;
      snapV.hidden = snapH.hidden = true;
      wrap.classList.remove('dragging');
      saveSoon();
    };
    wrap.addEventListener('pointerup', end);
    wrap.addEventListener('pointercancel', end);
    wrap.addEventListener('dblclick', (e) => {
      const hit = hitTest(toCanvas(e));
      if (!hit) return;
      select(hit.id);
      const ta = document.querySelector('#props textarea');
      if (ta) { ta.focus(); ta.select(); }
    });

    document.addEventListener('keydown', (e) => {
      const tag = (e.target && e.target.tagName) || '';
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(tag) || (e.target && e.target.isContentEditable)) return;
      const l = selectedLayer();
      if (!l || l.type !== 'text') return;
      const step = e.shiftKey ? 10 : 1;
      const moves = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
      if (moves[e.key]) {
        e.preventDefault();
        l.x += moves[e.key][0];
        l.y += moves[e.key][1];
        refreshFields();
        scheduleRender();
        saveSoon();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        removeSelected();
      } else if (e.key === 'Escape') {
        select(null);
      }
    });
  }

  // --------------------------------------------------------- export & view --
  function download(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  function exportPng() {
    renderNow();
    const { width: W, height: H } = state.screen;
    const name = `cutting-mat-${W}x${H}.png`;
    canvas.toBlob((b) => {
      if (!b) return;
      download(b, name);
      toast(t('toast.exported', { name }));
    }, 'image/png');
  }

  function fullscreen() {
    renderNow();
    const layer = $('fsLayer');
    const fc = $('fsCanvas');
    const { width: W, height: H } = state.screen;
    const dpr = window.devicePixelRatio || 1;
    fc.width = W;
    fc.height = H;
    fc.getContext('2d').drawImage(canvas, 0, 0);
    fc.style.width = `${W / dpr}px`;
    fc.style.height = `${H / dpr}px`;
    layer.hidden = false;
    const close = () => {
      layer.hidden = true;
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    };
    layer.onclick = close;
    if (layer.requestFullscreen) layer.requestFullscreen().catch(() => {});
    toast(dpr !== 1 ? t('toast.dprWarn', { dpr }) : t('toast.fsHint'));
  }

  function bindTopbar() {
    const ls = $('langSelect');
    for (const l of LANGS) ls.append(new Option(l.name, l.code));
    ls.value = getLang();
    ls.addEventListener('change', () => {
      setLang(ls.value);
      fillPresets();
      syncScreenInputs();
      renderLayerList();
      renderProps();
      updateInfo();
    });
    document.querySelectorAll('[data-zoom]').forEach((b) => b.addEventListener('click', () => {
      state.view.zoom = b.dataset.zoom;
      layoutCanvas();
      saveSoon();
      if (state.view.zoom === 'actual' && (window.devicePixelRatio || 1) !== 1) {
        toast(t('toast.dprWarn', { dpr: window.devicePixelRatio }));
      }
    }));
    $('chkGuides').addEventListener('change', (e) => { state.view.guides = e.target.checked; updateOverlay(); saveSoon(); });
    $('btnExport').addEventListener('click', exportPng);
    $('btnFullscreen').addEventListener('click', fullscreen);
    document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) $('fsLayer').hidden = true; });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('fsLayer').hidden) $('fsLayer').hidden = true; });

    $('btnAddText').addEventListener('click', addText);
    $('btnDup').addEventListener('click', duplicate);
    $('btnUp').addEventListener('click', () => move(1));
    $('btnDown').addEventListener('click', () => move(-1));
    $('btnDel').addEventListener('click', removeSelected);
  }

  function refreshAll() {
    fillPresets();
    syncScreenInputs();
    layoutCanvas();
    renderLayerList();
    renderProps();
    scheduleRender();
    saveSoon();
  }

  // ----------------------------------------------------------------- init --
  function init() {
    applyI18n();
    const dl = $('fontList');
    for (const f of FONTS) dl.append(new Option(f));
    bindTopbar();
    bindLeftPanel();
    bindCanvas();
    refreshAll();
    renderNow();
    new ResizeObserver(() => layoutCanvas()).observe(stage);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { renderNow(); });
  }

  init();
})();
