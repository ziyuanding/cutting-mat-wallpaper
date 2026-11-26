/* Rendering core: draws the wallpaper onto a 2D canvas at exact device pixels. */
(function () {
  'use strict';
  const CMW = (window.CMW = window.CMW || {});

  const LABEL_FONT = 'Bahnschrift, "DIN Alternate", "DIN Condensed", "Segoe UI", Roboto, Arial, sans-serif';
  const GAP = 12; // distance between the mat border and the ruler ticks

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** Grid geometry. Every line sits on an integer pixel, so lines stay 1px sharp,
   *  while each line is within half a pixel of its true physical position. */
  function computeGeometry(state) {
    const W = state.screen.width;
    const H = state.screen.height;
    const m = state.margins;
    const S = 10 / state.screen.pitch; // pixels per centimetre
    const availW = W - m.left - m.right;
    const availH = H - m.top - m.bottom;
    const cols = Math.max(0, Math.floor(availW / S + 1e-6));
    const rows = Math.max(0, Math.floor(availH / S + 1e-6));
    const x0 = m.left + Math.round((availW - cols * S) / 2);
    const y0 = m.top + Math.round((availH - rows * S) / 2);
    const xs = [];
    const ys = [];
    for (let i = 0; i <= cols; i++) xs.push(x0 + Math.round(i * S));
    for (let j = 0; j <= rows; j++) ys.push(y0 + Math.round(j * S));
    const L = xs[0];
    const R = xs[cols];
    const T = ys[0];
    const B = ys[rows];
    return {
      W, H, S, cols, rows, x0, y0, xs, ys, L, R, T, B,
      cx: (L + R + 1) / 2,
      cy: (T + B + 1) / 2,
      valid: cols >= 1 && rows >= 1,
    };
  }

  function drawBackground(ctx, W, H, p) {
    ctx.fillStyle = p.color;
    ctx.fillRect(0, 0, W, H);

    if (p.vignette > 0) {
      const r = Math.hypot(W, H) / 2;
      const g = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, r);
      const v = p.vignette;
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(0.45, 'rgba(0,0,0,0)');
      g.addColorStop(0.75, `rgba(0,0,0,${(v * 0.45).toFixed(4)})`);
      g.addColorStop(1, `rgba(0,0,0,${v.toFixed(4)})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }
  }

  function addGrain(ctx, W, H, amount) {
    if (!(amount > 0)) return;
    const img = ctx.getImageData(0, 0, W, H);
    const d = img.data;
    const rng = mulberry32(0x9e3779b9);
    const k = amount * 2;
    for (let i = 0; i < d.length; i += 4) {
      const n = (rng() - 0.5) * k;
      d[i] += n;
      d[i + 1] += n;
      d[i + 2] += n;
    }
    ctx.putImageData(img, 0, 0);
  }

  /** Soft, cloudy fog: overlapping elliptical gaussian blobs (dark and/or light). */
  function drawFog(ctx, W, H, p) {
    const rng = mulberry32(Math.floor(p.seed) || 1);
    const base = Math.max(W, H);
    const count = Math.max(0, Math.round(p.count));
    for (let i = 0; i < count; i++) {
      const cx = rng() * W;
      const cy = rng() * H;
      const r = (0.12 + rng() * 0.22) * base * p.scale;
      const sy = 0.5 + rng() * 0.6;
      const rot = rng() * Math.PI;
      const pick = rng();
      const strength = 0.5 + 0.5 * rng();
      let dark;
      if (p.tone === 'dark') dark = true;
      else if (p.tone === 'light') dark = false;
      else dark = pick < 0.62;
      const a = p.intensity * strength * (dark ? 0.6 : 0.07);
      const c = dark ? '0,0,0' : '255,255,255';
      if (r < 1 || a <= 0) continue;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rot);
      ctx.scale(1, sy);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
      for (let k = 0; k <= 10; k++) {
        const t = k / 10;
        const alpha = a * Math.exp(-3.2 * t * t) * (1 - t * t);
        g.addColorStop(t, `rgba(${c},${alpha.toFixed(4)})`);
      }
      ctx.fillStyle = g;
      ctx.fillRect(-r, -r, 2 * r, 2 * r);
      ctx.restore();
    }
  }

  function parseAngles(s) {
    return String(s || '')
      .split(/[,，\s]+/)
      .map(Number)
      .filter((a) => Number.isFinite(a) && a > 0 && a < 90);
  }

  function drawMat(ctx, g, p) {
    if (!g.valid) return;
    const { xs, ys, L, R, T, B, cols, rows, S, x0, y0 } = g;
    const w = R - L + 1;
    const h = B - T + 1;

    // Angle lines (anti-aliased), clipped to the mat.
    if (p.diagonals) {
      const angles = parseAngles(p.angles);
      if (angles.length) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(L, T, w, h);
        ctx.clip();
        ctx.strokeStyle = p.diagColor;
        ctx.lineWidth = 1;
        const corner = {
          'bottom-left': [L + 0.5, B + 0.5, 1, -1],
          'bottom-right': [R + 0.5, B + 0.5, -1, -1],
          'top-left': [L + 0.5, T + 0.5, 1, 1],
          'top-right': [R + 0.5, T + 0.5, -1, 1],
        }[p.diagOrigin] || [L + 0.5, B + 0.5, 1, -1];
        const len = Math.hypot(w, h) + 4;
        ctx.beginPath();
        for (const deg of angles) {
          const a = (deg * Math.PI) / 180;
          ctx.moveTo(corner[0], corner[1]);
          ctx.lineTo(corner[0] + corner[2] * Math.cos(a) * len, corner[1] + corner[3] * Math.sin(a) * len);
        }
        ctx.stroke();
        ctx.restore();
      }
    }

    // Grid lines: 1px, integer aligned.
    ctx.fillStyle = p.gridColor;
    for (let i = 1; i < cols; i++) ctx.fillRect(xs[i], T, 1, h);
    for (let j = 1; j < rows; j++) ctx.fillRect(L, ys[j], w, 1);

    const major = Math.floor(p.majorEvery);
    if (major > 0) {
      ctx.fillStyle = p.majorColor;
      for (let i = major; i < cols; i += major) ctx.fillRect(xs[i], T, 1, h);
      for (let j = major; j < rows; j += major) ctx.fillRect(L, ys[j], w, 1);
    }

    ctx.fillStyle = p.borderColor;
    ctx.fillRect(L, T, w, 1);
    ctx.fillRect(L, B, w, 1);
    ctx.fillRect(L, T, 1, h);
    ctx.fillRect(R, T, 1, h);

    const every = Math.max(1, Math.floor(p.labelEvery) || 5);

    if (p.ticks) {
      ctx.fillStyle = p.tickColor;
      for (let i = 0; i <= cols; i++) {
        const n = i % every === 0 ? 7 : 4;
        ctx.fillRect(xs[i], T - GAP - n + 1, 1, n);
        ctx.fillRect(xs[i], B + GAP, 1, n);
      }
      for (let j = 0; j <= rows; j++) {
        const n = j % every === 0 ? 7 : 4;
        ctx.fillRect(L - GAP - n + 1, ys[j], n, 1);
        ctx.fillRect(R + GAP, ys[j], n, 1);
      }
      if (p.halfTicks) {
        for (let i = 0; i < cols; i++) {
          const x = x0 + Math.round((i + 0.5) * S);
          ctx.fillRect(x, T - GAP - 1, 1, 2);
          ctx.fillRect(x, B + GAP, 1, 2);
        }
        for (let j = 0; j < rows; j++) {
          const y = y0 + Math.round((j + 0.5) * S);
          ctx.fillRect(L - GAP - 1, y, 2, 1);
          ctx.fillRect(R + GAP, y, 2, 1);
        }
      }
    }

    if (p.labels) {
      const size = Math.max(4, Number(p.labelSize) || 11);
      ctx.fillStyle = p.labelColor;
      ctx.font = `${size}px ${LABEL_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      const topY = T - GAP - 14;
      const botY = B + GAP + 9 + Math.round(size);
      for (let i = every; i <= cols; i += every) {
        ctx.fillText(String(i), xs[i] + 0.5, topY);
        ctx.fillText(String(i), xs[i] + 0.5, botY);
      }
      ctx.textBaseline = 'middle';
      for (let j = every; j <= rows; j += every) {
        ctx.textAlign = 'right';
        ctx.fillText(String(j), L - GAP - 11, ys[j] + 0.5);
        ctx.textAlign = 'left';
        ctx.fillText(String(j), R + GAP + 11, ys[j] + 0.5);
      }
    }
  }

  // ---- Text layers ---------------------------------------------------------
  const supportsLetterSpacing = (() => {
    try {
      return 'letterSpacing' in document.createElement('canvas').getContext('2d');
    } catch (e) {
      return false;
    }
  })();

  function textFont(l) {
    return `${l.italic ? 'italic ' : ''}${l.fontWeight} ${l.fontSize}px ${l.fontFamily}`;
  }

  function applyText(ctx, l) {
    ctx.font = textFont(l);
    if (supportsLetterSpacing) ctx.letterSpacing = `${Number(l.letterSpacing) || 0}px`;
  }

  function measureTextLayer(ctx, l) {
    ctx.save();
    applyText(ctx, l);
    const lines = String(l.text ?? '').split('\n');
    let w = 0;
    for (const line of lines) w = Math.max(w, ctx.measureText(line).width);
    ctx.restore();
    const lh = l.fontSize * l.lineHeight;
    return { w: Math.max(w, 4), h: Math.max(lh * lines.length, 4), lines, lh };
  }

  function drawTextLayer(ctx, l) {
    const m = measureTextLayer(ctx, l);
    ctx.save();
    ctx.globalAlpha = l.opacity;
    ctx.translate(l.x, l.y);
    ctx.rotate((l.rotation * Math.PI) / 180);
    applyText(ctx, l);
    ctx.fillStyle = l.color;
    ctx.textBaseline = 'middle';
    ctx.textAlign = l.align;
    const ox = l.align === 'left' ? -m.w / 2 : l.align === 'right' ? m.w / 2 : 0;
    m.lines.forEach((line, i) => ctx.fillText(line, ox, -m.h / 2 + m.lh * (i + 0.5)));
    ctx.restore();
    return m;
  }

  // ---- Layer compositor with per-layer caches -----------------------------
  const caches = new Map();

  function cached(id, key, W, H, draw) {
    let c = caches.get(id);
    if (!c) {
      c = { canvas: document.createElement('canvas'), key: null };
      caches.set(id, c);
    }
    if (c.key !== key) {
      c.canvas.width = W;
      c.canvas.height = H;
      const cx = c.canvas.getContext('2d', { willReadFrequently: id === 'background' });
      cx.clearRect(0, 0, W, H);
      draw(cx);
      c.key = key;
    }
    return c.canvas;
  }

  function renderAll(ctx, state) {
    const g = computeGeometry(state);
    const { W, H } = g;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, W, H);

    for (const l of state.layers) {
      if (l.type === 'background') {
        const key = JSON.stringify([W, H, l.color, l.vignette, l.grain]);
        const c = cached('background', key, W, H, (cx) => {
          drawBackground(cx, W, H, l);
          addGrain(cx, W, H, l.grain);
        });
        ctx.drawImage(c, 0, 0);
        continue;
      }
      if (!l.visible) continue;
      if (l.type === 'fog') {
        const key = JSON.stringify([W, H, l.intensity, l.scale, l.count, l.tone, l.seed]);
        const c = cached('fog', key, W, H, (cx) => drawFog(cx, W, H, l));
        ctx.globalAlpha = l.opacity;
        ctx.drawImage(c, 0, 0);
        ctx.globalAlpha = 1;
      } else if (l.type === 'mat') {
        const { id, type, visible, opacity, ...rest } = l;
        const key = JSON.stringify([W, H, g.xs, g.ys, rest]);
        const c = cached('mat', key, W, H, (cx) => drawMat(cx, g, l));
        ctx.globalAlpha = l.opacity;
        ctx.drawImage(c, 0, 0);
        ctx.globalAlpha = 1;
      } else if (l.type === 'text') {
        drawTextLayer(ctx, l);
      }
    }
    return g;
  }

  CMW.render = { computeGeometry, renderAll, measureTextLayer, parseAngles };
})();
