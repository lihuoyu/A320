(function () {
  'use strict';

  const T = window.THREE;
  const DATA = window.A320_DATA;
  const TAU = Math.PI * 2;
  const DEG = Math.PI / 180;
  const C = {};

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth01(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }

  /* ------------------------------------------------------------------ */
  /* Canvas textures                                                     */
  /* ------------------------------------------------------------------ */
  function canvas2d(w, h, draw) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    draw(ctx, w, h);
    return c;
  }

  function toTexture(canvas, srgb) {
    const tex = new T.CanvasTexture(canvas);
    tex.colorSpace = srgb === false ? T.NoColorSpace : T.SRGBColorSpace;
    tex.anisotropy = Math.min(8, C.maxAniso || 4);
    tex.needsUpdate = true;
    return tex;
  }

  function rounded(ctx, x, y, w, h, r) {
    r = Math.min(r, w * .5, h * .5);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function makeWindowTexture(lit) {
    return toTexture(canvas2d(128, 192, function (ctx, w, h) {
      ctx.clearRect(0, 0, w, h);
      ctx.save();
      rounded(ctx, 12, 10, 104, 172, 38);
      ctx.fillStyle = lit ? '#f2d6a9' : '#071014';
      ctx.fill();
      const grad = lit
        ? ctx.createLinearGradient(0, 12, 0, h - 12)
        : ctx.createLinearGradient(0, 0, 0, h);
      if (lit) {
        grad.addColorStop(0, 'rgba(255,247,225,.8)');
        grad.addColorStop(.5, 'rgba(241,196,136,.35)');
        grad.addColorStop(1, 'rgba(133,70,38,.28)');
      } else {
        grad.addColorStop(0, 'rgba(128,211,228,.26)');
        grad.addColorStop(.35, 'rgba(20,48,59,.2)');
        grad.addColorStop(1, 'rgba(1,5,8,.6)');
      }
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.clip();
      ctx.strokeStyle = lit ? 'rgba(255,249,232,.35)' : 'rgba(152,226,239,.18)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(22, 28);
      ctx.lineTo(72, 164);
      ctx.stroke();
      ctx.restore();
      ctx.strokeStyle = lit ? 'rgba(234,213,183,.85)' : 'rgba(172,222,230,.5)';
      ctx.lineWidth = 4;
      rounded(ctx, 12, 10, 104, 172, 38);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(4,10,12,.65)';
      ctx.lineWidth = 7;
      rounded(ctx, 18, 16, 92, 160, 32);
      ctx.stroke();
    }), true);
  }

  function makeDoorTexture(kind) {
    return toTexture(canvas2d(256, kind === 'cargo' ? 256 : 512, function (ctx, w, h) {
      ctx.clearRect(0, 0, w, h);
      if (kind === 'cargo') {
        rounded(ctx, 22, 20, w - 44, h - 40, 18);
        ctx.fillStyle = 'rgba(196,204,204,.06)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(24,48,61,.72)';
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.strokeStyle = 'rgba(136,216,228,.35)';
        ctx.lineWidth = 1.4;
        rounded(ctx, 29, 27, w - 58, h - 54, 13);
        ctx.stroke();
        ctx.fillStyle = 'rgba(20,42,54,.65)';
        ctx.font = '500 18px "Cascadia Code", Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText('CARGO', w / 2, h / 2 + 6);
        ctx.strokeStyle = 'rgba(20,42,54,.5)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(52, 58);
        ctx.lineTo(204, 58);
        ctx.stroke();
        return;
      }
      rounded(ctx, 28, 20, w - 56, h - 40, 34);
      ctx.fillStyle = 'rgba(232,238,236,.045)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(24,48,61,.72)';
      ctx.lineWidth = 4.5;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(158,224,233,.28)';
      ctx.lineWidth = 1.3;
      rounded(ctx, 36, 28, w - 72, h - 56, 28);
      ctx.stroke();
      // door window
      rounded(ctx, 86, 65, 84, 56, 20);
      ctx.fillStyle = 'rgba(8,22,29,.86)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(179,227,234,.45)';
      ctx.lineWidth = 2;
      ctx.stroke();
      // handle and signage
      ctx.strokeStyle = 'rgba(32,55,65,.75)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(175, 182);
      ctx.lineTo(175, 220);
      ctx.stroke();
      ctx.fillStyle = 'rgba(28,52,62,.72)';
      ctx.font = '500 13px "Cascadia Code", Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('EXIT', w / 2, 390);
      ctx.strokeStyle = 'rgba(28,52,62,.22)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(52, 448);
      ctx.lineTo(204, 448);
      ctx.stroke();
    }), true);
  }

  /* 舱门 portal：门外看到的“客舱内部”示意。
     只用柔和的渐变 + 圆角剪影，避免任何硬边矩形/尖角，否则在弧面上会被读成碎片。 */
  function makePortalTexture(kind) {
    const w = 320;
    const h = kind === 'cargo' ? 300 : 560;
    return toTexture(canvas2d(w, h, function (ctx) {
      ctx.clearRect(0, 0, w, h);
      const base = ctx.createLinearGradient(0, 0, 0, h);
      base.addColorStop(0, '#04070a');
      base.addColorStop(.30, '#080d10');
      base.addColorStop(.66, '#0f1618');
      base.addColorStop(1, '#050809');
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, w, h);

      /* 柔和的中心透视光：代替原来的硬边舱壁矩形 */
      const depth = ctx.createRadialGradient(w * .5, h * .52, 6, w * .5, h * .54, w * .62);
      depth.addColorStop(0, kind === 'cargo' ? 'rgba(126,160,168,.40)' : 'rgba(220,170,116,.42)');
      depth.addColorStop(.5, kind === 'cargo' ? 'rgba(70,100,110,.16)' : 'rgba(158,112,70,.18)');
      depth.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = depth;
      ctx.fillRect(0, 0, w, h);

      if (kind === 'cargo') {
        // 货舱地板 + 集装箱剪影（圆角、低对比）
        const floor = ctx.createLinearGradient(0, h * .56, 0, h);
        floor.addColorStop(0, 'rgba(124,158,166,0)');
        floor.addColorStop(.55, 'rgba(124,158,166,.14)');
        floor.addColorStop(1, 'rgba(10,16,18,0)');
        ctx.fillStyle = floor;
        ctx.fillRect(0, h * .56, w, h * .44);
        [[.12, .40, .30, .26], [.55, .34, .33, .32]].forEach(function (b) {
          ctx.fillStyle = 'rgba(18,26,30,.86)';
          rounded(ctx, w * b[0], h * b[1], w * b[2], h * b[3], 10);
          ctx.fill();
          ctx.strokeStyle = 'rgba(150,186,192,.20)';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.fillStyle = 'rgba(176,206,212,.07)';
          rounded(ctx, w * b[0], h * b[1], w * b[2], h * .06, 8);
          ctx.fill();
        });
      } else {
        /* 顶部行李架：一条横向暗带 + 下沿灯条，两侧圆角收口 */
        const bins = ctx.createLinearGradient(0, h * .04, 0, h * .30);
        bins.addColorStop(0, 'rgba(8,12,14,.96)');
        bins.addColorStop(.72, 'rgba(12,18,20,.92)');
        bins.addColorStop(1, 'rgba(26,32,34,.55)');
        ctx.fillStyle = bins;
        rounded(ctx, w * .02, h * .03, w * .96, h * .25, 16);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,214,168,.16)';
        ctx.fillRect(w * .06, h * .268, w * .88, h * .008);

        /* 舷窗：行李架下沿一排柔光小窗（低亮度，不刺眼） */
        [[.10, .085], [.235, .085], [.60, .085], [.735, .085]].forEach(function (wd) {
          ctx.fillStyle = 'rgba(255,236,206,.28)';
          rounded(ctx, w * wd[0], h * .315, w * wd[1], h * .05, 8);
          ctx.fill();
          ctx.fillStyle = 'rgba(20,26,28,.55)';
          rounded(ctx, w * wd[0], h * .352, w * wd[1], h * .012, 6);
          ctx.fill();
        });

        /* 座椅：左右各 3 列，圆角靠背 + 一条很淡的头枕高光，底部收进阴影 */
        const seats = [.015, .145, .275, .565, .695, .825];
        seats.forEach(function (sx) {
          const grad = ctx.createLinearGradient(0, h * .54, 0, h * .88);
          grad.addColorStop(0, 'rgba(30,25,21,.92)');
          grad.addColorStop(.55, 'rgba(17,14,12,.96)');
          grad.addColorStop(1, 'rgba(8,7,6,.98)');
          ctx.fillStyle = grad;
          rounded(ctx, w * sx, h * .545, w * .128, h * .30, 11);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,206,158,.09)';
          rounded(ctx, w * sx, h * .552, w * .128, h * .045, 8);
          ctx.fill();
        });

        /* 过道：中间一条柔和的竖向暖光，越靠地面越亮（地毯反光） */
        const aisle = ctx.createLinearGradient(0, h * .30, 0, h);
        aisle.addColorStop(0, 'rgba(255,206,150,.03)');
        aisle.addColorStop(.62, 'rgba(255,206,150,.10)');
        aisle.addColorStop(.88, 'rgba(255,202,146,.26)');
        aisle.addColorStop(1, 'rgba(120,84,48,.10)');
        ctx.fillStyle = aisle;
        rounded(ctx, w * .418, h * .30, w * .164, h * .68, 26);
        ctx.fill();
      }

      /* 四边暗角：让平面读成“门洞进深”，同时藏住 UV 边界 */
      const band = Math.round(w * .16);
      const edge = function (x0, y0, x1, y1) {
        const g = ctx.createLinearGradient(x0, y0, x1, y1);
        g.addColorStop(0, 'rgba(0,0,0,.92)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        return g;
      };
      ctx.fillStyle = edge(0, 0, 0, band);
      ctx.fillRect(0, 0, w, band);
      ctx.fillStyle = edge(0, h, 0, h - band);
      ctx.fillRect(0, h - band, w, band);
      ctx.fillStyle = edge(0, 0, band, 0);
      ctx.fillRect(0, 0, band, h);
      ctx.fillStyle = edge(w, 0, w - band, 0);
      ctx.fillRect(w - band, 0, band, h);
    }), true);
  }

  function makeSpillTexture() {
    return toTexture(canvas2d(128, 128, function (ctx, w, h) {
      ctx.clearRect(0, 0, w, h);
      const g = ctx.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
      g.addColorStop(0, 'rgba(255,205,150,.85)');
      g.addColorStop(.45, 'rgba(255,180,120,.26)');
      g.addColorStop(1, 'rgba(255,170,110,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }), true);
  }

  function textTexture(lines, opts) {
    opts = opts || {};
    const w = opts.w || 512;
    const h = opts.h || 128;
    return toTexture(canvas2d(w, h, function (ctx) {
      ctx.clearRect(0, 0, w, h);
      ctx.textAlign = opts.align || 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = opts.color || '#163349';
      ctx.font = (opts.weight || 600) + ' ' + (opts.size || 48) + 'px ' + (opts.font || '"Segoe UI", "Helvetica Neue", sans-serif');
      if (opts.letter) {
        let total = 0;
        for (let i = 0; i < lines.length; i++) total += ctx.measureText(lines[i]).width + (i ? opts.letter : 0);
        let x = opts.align === 'left' ? 0 : (w - total) / 2;
        for (let i = 0; i < lines.length; i++) {
          ctx.fillText(lines[i], x, h / 2);
          x += ctx.measureText(lines[i]).width + opts.letter;
        }
      } else {
        const lineHeight = opts.lineHeight || h / (lines.length + 1);
        lines.forEach(function (line, i) {
          const x = opts.align === 'left' ? 0 : opts.align === 'right' ? w : w / 2;
          ctx.fillText(line, x, h / 2 + (i - (lines.length - 1) / 2) * lineHeight);
        });
      }
      if (opts.underline) {
        ctx.strokeStyle = opts.lineColor || opts.color || '#163349';
        ctx.lineWidth = opts.underline;
        ctx.beginPath();
        ctx.moveTo(w * .2, h * .8);
        ctx.lineTo(w * .8, h * .8);
        ctx.stroke();
      }
    }), true);
  }

  function makeTailTexture() {
    return toTexture(canvas2d(512, 512, function (ctx, w, h) {
      ctx.clearRect(0, 0, w, h);
      // white chevron / wing mark
      ctx.save();
      ctx.translate(w * .5, h * .47);
      ctx.fillStyle = 'rgba(246,252,251,.96)';
      ctx.beginPath();
      ctx.moveTo(-120, 70);
      ctx.bezierCurveTo(-40, 20, 38, -22, 128, -82);
      ctx.lineTo(120, -12);
      ctx.bezierCurveTo(49, 18, -14, 44, -86, 92);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-120, 116);
      ctx.bezierCurveTo(-38, 65, 39, 25, 128, -34);
      ctx.lineTo(126, 30);
      ctx.bezierCurveTo(48, 73, -22, 100, -86, 138);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = 'rgba(250,254,253,.97)';
      ctx.font = '700 106px "Segoe UI", "Helvetica Neue", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('A320', w * .46, h * .71);
      ctx.font = '600 38px "Segoe UI", "Helvetica Neue", sans-serif';
      ctx.fillText('neo', w * .83, h * .71);
      ctx.font = '500 15px "Cascadia Code", Consolas, monospace';
      ctx.fillStyle = 'rgba(235,252,251,.72)';
      ctx.fillText('A I R F R A M E   L A B', w * .5, h * .86);
    }), true);
  }

  function makeEngineTexture() {
    return toTexture(canvas2d(512, 128, function (ctx, w, h) {
      ctx.clearRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(21,48,64,.8)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(36, 94);
      ctx.lineTo(476, 94);
      ctx.stroke();
      ctx.fillStyle = 'rgba(21,48,64,.9)';
      ctx.font = '600 46px "Cascadia Code", Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('LEAP-1A', w * .5, 64);
    }), true);
  }

  function makeSafetyFlagTexture() {
    return toTexture(canvas2d(512, 160, function (ctx, w, h) {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#c83c34';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(255,245,235,.9)';
      ctx.lineWidth = 6;
      ctx.strokeRect(9, 9, w - 18, h - 18);
      ctx.fillStyle = '#fff7ef';
      ctx.textAlign = 'center';
      ctx.font = '700 46px "Segoe UI", "Helvetica Neue", sans-serif';
      ctx.fillText('REMOVE', w * .5, 66);
      ctx.font = '700 34px "Segoe UI", "Helvetica Neue", sans-serif';
      ctx.fillText('BEFORE FLIGHT', w * .5, 112);
      ctx.font = '500 13px "Cascadia Code", Consolas, monospace';
      ctx.fillStyle = 'rgba(255,245,235,.72)';
      ctx.fillText('SAFETY PIN', w * .5, 140);
    }), true);
  }

  function makeCheckTexture() {
    return toTexture(canvas2d(256, 64, function (ctx, w, h) {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(238,252,251,.94)';
      ctx.font = '500 28px "Cascadia Code", Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('F-WLAB', w * .5, 43);
    }), true);
  }

  /* 整流罩螺旋标记：锥面 UV 的 u 绕圈、v 沿母线，一条从上到下的斜带绕上去就读成螺旋。
     带子从根部粗（16 px）收到尖端细（3 px），接缝留在根部、转动时看不出。 */
  function makeSpinnerTexture() {
    return toTexture(canvas2d(256, 256, function (ctx, w, h) {
      ctx.fillStyle = '#e9eff2';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#1b272e';
      const n = 40;
      for (let i = 0; i < n; i++) {
        const t0 = i / n, t1 = (i + 1) / n;
        const x0 = t0 * w, x1 = t1 * w;
        const y0 = h * (.95 - t0 * .90), y1 = h * (.95 - t1 * .90);
        const w0 = lerp(26, 7, t0), w1 = lerp(26, 7, t1);
        ctx.beginPath();
        ctx.moveTo(x0, y0 - w0 * .5);
        ctx.lineTo(x1, y1 - w1 * .5);
        ctx.lineTo(x1, y1 + w1 * .5);
        ctx.lineTo(x0, y0 + w0 * .5);
        ctx.closePath();
        ctx.fill();
      }
    }), true);
  }

  /* 让贴图按世界尺寸平铺：UV 已经在几何里按米铺好，这里只需要打开 wrap。 */
  function tileTex(tex, rx, ry) {
    tex.wrapS = T.RepeatWrapping;
    tex.wrapT = T.RepeatWrapping;
    tex.repeat.set(rx == null ? 1 : rx, ry == null ? 1 : ry);
    return tex;
  }

  /* 蒙皮面板线 + 铆钉。一个贴片对应 1 m 见方：
     - 水平线 = 机身框（周向一圈，每 0.5 m 一道）
     - 竖直线 = 纵向对缝（蒙皮板搭接缝）
     - 每条缝两侧各一行铆钉，带一个左上高光点，读成"凸头铆钉"而不是"黑点"
     底色保持接近纯白，靠 multiply 把机身颜色压暗一点点到线里，
     所以远看仍是干净的蒙皮，近看才浮出结构分缝。 */
  function makeSkinPanelTexture() {
    const S = 1024;
    return toTexture(canvas2d(S, S, function (ctx, w, h) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);

      /* 极淡的斑驳：大面积纯白会显得像塑料，这里用很低的透明度打散 */
      for (let i = 0; i < 240; i++) {
        const x = Math.random() * w, y = Math.random() * h;
        const r = 20 + Math.random() * 100;
        const a = .010 + Math.random() * .016;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, 'rgba(122,138,146,' + a.toFixed(4) + ')');
        g.addColorStop(1, 'rgba(122,138,146,0)');
        ctx.fillStyle = g;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
      }

      /* 缝线的画法：先一条暗线，再在旁侧 1 px 补一条很淡的亮线。
         蒙皮是大面积高光白，只有"暗 + 亮"成对出现，色调映射之后才留得住，
         否则会被高光整片吃掉，近看还是纯白。 */
      const rule = function (horizontal, at, thick, alpha, hi) {
        ctx.beginPath();
        ctx.strokeStyle = 'rgba(58,72,80,' + alpha + ')';
        ctx.lineWidth = thick;
        if (horizontal) { ctx.moveTo(0, at); ctx.lineTo(w, at); }
        else { ctx.moveTo(at, 0); ctx.lineTo(at, h); }
        ctx.stroke();
        ctx.beginPath();
        ctx.strokeStyle = 'rgba(255,255,255,' + hi + ')';
        ctx.lineWidth = thick * .55;
        if (horizontal) { ctx.moveTo(0, at + thick * .9); ctx.lineTo(w, at + thick * .9); }
        else { ctx.moveTo(at + thick * .9, 0); ctx.lineTo(at + thick * .9, h); }
        ctx.stroke();
      };

      /* 框线：v = 0 与 0.5，两圈/贴片（对应 0.5 m 框距） */
      rule(true, .5, 3.0, .70, .46);
      rule(true, h * .5, 3.0, .70, .46);
      /* 纵向对缝：u = 0 与 0.5 */
      rule(false, .5, 2.6, .62, .40);
      rule(false, w * .5, 2.6, .62, .40);
      /* 长桁：比缝更细更淡，只做"有东西"的暗示 */
      rule(false, w * .25, 1.4, .24, .2);
      rule(false, w * .75, 1.4, .24, .2);

      const rivet = function (x, y) {
        ctx.beginPath();
        ctx.fillStyle = 'rgba(64,78,88,.62)';
        ctx.arc(x, y, 2.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.fillStyle = 'rgba(255,255,255,.6)';
        ctx.arc(x - .9, y - .9, 1.3, 0, Math.PI * 2);
        ctx.fill();
      };
      const row = function (horizontal, at, phase, pitch) {
        for (let t = phase; t < (horizontal ? w : h); t += pitch) {
          if (horizontal) rivet(t, at); else rivet(at, t);
        }
      };
      /* 每条缝两侧各一行，第二行错开半格，读起来像真铆接 */
      [.5, h * .5].forEach(function (y) {
        row(true, y - 7, 4, 22);
        row(true, y + 7, 15, 22);
      });
      [.5, w * .5].forEach(function (x) {
        row(false, x - 7, 4, 22);
        row(false, x + 7, 15, 22);
      });
    }));
  }

  /* 机翼表面：UV 是 (绕翼型的周长 u, 展向 s)。
     所以"翼肋"在贴图里是水平线，"梁/操纵面分缝"是竖直线。
     展向 15 m 用一张贴图，每隔 ~32 px 一道翼肋 ≈ 0.47 m 一根。 */
  function makeWingPanelTexture() {
    const S = 1024;
    return toTexture(canvas2d(S, S, function (ctx, w, h) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);

      /* 翼肋：水平线 + 铆钉 */
      const ribs = 22;
      for (let i = 0; i <= ribs; i++) {
        const y = h * i / ribs;
        ctx.strokeStyle = 'rgba(98,112,120,.22)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, y); ctx.lineTo(w, y);
        ctx.stroke();
        for (let t = 3; t < w; t += 26) {
          ctx.beginPath();
          ctx.fillStyle = 'rgba(88,102,110,.26)';
          ctx.arc(t, y - 6, 2.1, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      /* 前后梁位置（前梁 ~20% 弦、后梁 ~72% 弦）：竖线 */
      [.055, .30, .52].forEach(function (u) {
        ctx.strokeStyle = 'rgba(96,110,118,.26)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(w * u, 0); ctx.lineTo(w * u, h);
        ctx.stroke();
      });
      /* 翼上表面几条纵向加强条，让大平板不至于太空 */
      [.12, .40, .62].forEach(function (u) {
        ctx.strokeStyle = 'rgba(110,124,131,.10)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(w * u, 0); ctx.lineTo(w * u, h);
        ctx.stroke();
      });
    }));
  }

  /* 检修口盖：一圈细边 + 四角快卸扣，中间留空让蒙皮透出来，
     所以贴上去只是"分缝"，不会变成一块补丁。 */
  function makeHatchTexture() {
    return toTexture(canvas2d(256, 192, function (ctx, w, h) {
      ctx.clearRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(58,72,80,.55)';
      ctx.lineWidth = 5;
      rounded(ctx, 6, 6, w - 12, h - 12, 10);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,.35)';
      ctx.lineWidth = 2;
      rounded(ctx, 9, 9, w - 18, h - 18, 8);
      ctx.stroke();
      [[22, 22], [w - 22, 22], [22, h - 22], [w - 22, h - 22]].forEach(function (p) {
        ctx.beginPath();
        ctx.fillStyle = 'rgba(58,72,80,.6)';
        ctx.arc(p[0], p[1], 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.fillStyle = 'rgba(255,255,255,.6)';
        ctx.arc(p[0] - 1.4, p[1] - 1.4, 2, 0, Math.PI * 2);
        ctx.fill();
      });
    }));
  }

  /* 漆面"橘皮"：极低幅度的灰度斑驳，只当 roughnessMap 用。
     全均匀的表面在低粗糙度下反光过于干净，像注塑件；真机漆面有一层
     喷涂橘皮，高光边缘会轻微抖动 —— 这点抖动就是"金属"和"塑料"的分界。
     幅度压到 ±8%：再高就成脏污了。 */
  function makeMottleTexture() {
    return toTexture(canvas2d(512, 512, function (ctx, w, h) {
      ctx.fillStyle = '#eaeaea';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 900; i++) {
        const x = Math.random() * w, y = Math.random() * h;
        const r = 8 + Math.random() * 46;
        const v = Math.floor(214 + Math.random() * 44);
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, 'rgba(' + v + ',' + v + ',' + v + ',.5)');
        g.addColorStop(1, 'rgba(' + v + ',' + v + ',' + v + ',0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      /* 拉丝：一层极细的水平纹，让高光沿展向轻微拉长 */
      for (let i = 0; i < 420; i++) {
        const y = Math.random() * h;
        ctx.strokeStyle = 'rgba(255,255,255,' + (.05 + Math.random() * .07) + ')';
        ctx.lineWidth = .6 + Math.random() * 1.4;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y + (Math.random() - .5) * 3);
        ctx.stroke();
      }
    }), false);
  }

  function buildTextures() {
    return {
      skinPanel: makeSkinPanelTexture(),
      wingPanel: makeWingPanelTexture(),
      mottle: makeMottleTexture(),
      hatch: makeHatchTexture(),
      windowDark: makeWindowTexture(false),
      windowLit: makeWindowTexture(true),
      doorPax: makeDoorTexture('pax'),
      doorExit: makeDoorTexture('exit'),
      doorCargo: makeDoorTexture('cargo'),
      portalPax: makePortalTexture('pax'),
      portalCargo: makePortalTexture('cargo'),
      spill: makeSpillTexture(),
      a320: textTexture(['A320neo'], { w: 640, h: 128, size: 62, color: '#0c293b' }),
      airframe: textTexture(['AIRFRAME LAB'], { w: 640, h: 96, size: 31, color: '#f4fbfb', font: '"Cascadia Code", Consolas, monospace' }),
      registration: makeCheckTexture(),
      noseMark: textTexture(['NEO / 01'], { w: 320, h: 80, size: 21, color: '#27586b', font: '"Cascadia Code", Consolas, monospace' }),
      tail: makeTailTexture(),
      engine: makeEngineTexture(),
      spinner: makeSpinnerTexture(),
      safetyFlag: makeSafetyFlagTexture(),
      puff: makePuffTexture(),
      glow: makeGlowTexture(),
      logoWash: makeLogoWashTexture()
    };
  }

  /* 灯具光晕：球体只有 5 cm，五十米外就是一个像素点，看不出"在发光"。
     外挂一层放大的加色精灵，才是远处能看见的那团光。
     中心不做纯白死心 —— 真灯在镜头里是"亮核 + 快衰减的晕"，纯白心会让
     叠加混合后的边缘出现一圈硬边。 */
  function makeGlowTexture() {
    return toTexture(canvas2d(128, 128, function (ctx, w, h) {
      const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      g.addColorStop(0, 'rgba(255,255,255,.98)');
      g.addColorStop(.10, 'rgba(255,255,255,.86)');
      g.addColorStop(.26, 'rgba(255,255,255,.40)');
      g.addColorStop(.52, 'rgba(255,255,255,.11)');
      g.addColorStop(.78, 'rgba(255,255,255,.025)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }), true);
  }

  /* LOGO 灯在垂尾上的光斑：上窄下宽的柔和锥形，边缘完全发散，
     直接盖在垂尾蒙皮上（加色混合），读起来是"灯从下面照上去"。
     做成上面急收、下面散开的形状，而不是一团圆形光斑 —— 圆形光斑
     贴在垂尾上会被读成"垂尾上有个洞"。 */
  function makeLogoWashTexture() {
    return toTexture(canvas2d(64, 256, function (ctx, w, h) {
      ctx.clearRect(0, 0, w, h);
      const g = ctx.createLinearGradient(0, h, 0, 0);
      g.addColorStop(0, 'rgba(255,242,222,.62)');
      g.addColorStop(.42, 'rgba(255,238,214,.26)');
      g.addColorStop(.82, 'rgba(255,234,208,.06)');
      g.addColorStop(1, 'rgba(255,232,204,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(w * .5, 0);
      ctx.lineTo(w * .98, h);
      ctx.lineTo(w * .02, h);
      ctx.closePath();
      ctx.fill();
    }), true);
  }

  /* 反推气流粒子用的圆形柔光点：中心不透明、边缘完全淡出，叠加混合时不出现硬边方块 */
  function makePuffTexture() {
    return toTexture(canvas2d(64, 64, function (ctx, w, h) {
      const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(.34, 'rgba(196,240,255,.78)');
      g.addColorStop(.72, 'rgba(120,196,255,.22)');
      g.addColorStop(1, 'rgba(90,170,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }), true);
  }

  /* ------------------------------------------------------------------ */
  /* Materials                                                           */
  /* ------------------------------------------------------------------ */
  function buildMaterials() {
    const tex = C.tex;
    /* 喷漆铝板：底色还是那层浅灰，金属感靠"低粗糙度 + 清漆"把环境里的
       灯板拉成一条条高光。metalness 不能高 —— 纯金属会吃掉漫反射，浅灰在
       暗棚里会直接变成一块黑镜；0.22 既能保住固有色，又让高光带上基色的冷调。
       roughnessMap 用一张很淡的斑驳图：完全均匀的镜面看起来像塑料，
       真机漆面有一层"橘皮"，高光边缘会轻微抖动，这点抖动是金属的指纹。 */
    const mottle = function (rep) {
      if (!tex.mottle) return null;
      const t = tex.mottle.clone();
      t.wrapS = T.RepeatWrapping;
      t.wrapT = T.RepeatWrapping;
      t.repeat.set(rep == null ? .22 : rep, rep == null ? .22 : rep);
      t.needsUpdate = true;
      return t;
    };
    const painted = function (color, o) {
      const cfg = {
        /* 0.34 是试出来的一组：低于 0.25 读成"白塑料"，高于 0.55 就成裸铝，
           白色涂装会整体发灰。0.34 保得住固有色，同时让高光带上冷调。
           roughness 压到 .17 才拉得出灯条的形状；清漆层再加一层很利的高光，
           这层高光是"漆下面有金属"的直接证据。 */
        color: color, metalness: .34, roughness: .17,
        clearcoat: .9, clearcoatRoughness: .07,
        envMapIntensity: 1.25, roughnessMap: mottle()
      };
      Object.keys(o || {}).forEach(function (k) { cfg[k] = o[k]; });
      return new T.MeshPhysicalMaterial(cfg);
    };
    return {
      shell: painted(0xd5dbdd, { side: T.FrontSide }),
      shellNose: painted(0xc8d0d2, { side: T.FrontSide }),
      /* 机身蒙皮：带面板线贴图的一层。UV 在 makeShellGeometry 里按米铺，
         所以分段之间线条连续。贴图很淡，只负责"近看不空"。 */
      skin: painted(0xd5dbdd, { side: T.FrontSide, map: tileTex(tex.skinPanel) }),
      skinNose: painted(0xc8d0d2, { side: T.FrontSide, map: tileTex(tex.skinPanel) }),
      /* 机翼蒙皮：UV 是 (绕翼型 u, 展向 s)，用另一张以翼肋为主的贴图 */
      wingSkin: painted(0xd5dbdd, { side: T.FrontSide, map: tileTex(tex.wingPanel), roughness: .175 }),
      /* 前缘缝翼：比蒙皮略冷、略亮，收起时靠 4 mm 外扩的接缝就能分辨出来 */
      slat: painted(0xdadfe1, { side: T.DoubleSide, roughness: .15 }),
      slatSeam: new T.MeshStandardMaterial({ color: 0x8d979b, metalness: .42, roughness: .46, envMapIntensity: 1.0 }),
      /* 折流门：比流道内壁亮一档，展开时 4 片花瓣的轮廓才不会被读成一个黑洞 */
      blockerDoor: new T.MeshStandardMaterial({
        color: 0x5a6c74, metalness: .48, roughness: .46, envMapIntensity: .9, side: T.DoubleSide
      }),
      /* 机腹深蓝涂装：同样是漆，但比白蒙皮更"深"，清漆层更厚，所以高光更利 */
      belly: painted(0x102a42, {
        metalness: .34, roughness: .30, clearcoat: .55, clearcoatRoughness: .10,
        envMapIntensity: .95, side: T.DoubleSide, roughnessMap: mottle(.16)
      }),
      stripe: painted(0x173b55, { metalness: .34, roughness: .28, side: T.DoubleSide }),
      ice: new T.MeshBasicMaterial({ color: 0x7ce9f3, side: T.DoubleSide }),
      coral: painted(0xf26f4d, {
        metalness: .16, roughness: .34, clearcoat: .5, clearcoatRoughness: .14,
        envMapIntensity: .9, emissive: 0x2a0b05, emissiveIntensity: .30, side: T.FrontSide
      }),
      coralSoft: painted(0xd56d55, { metalness: .18, roughness: .40, side: T.DoubleSide }),
      metal: new T.MeshStandardMaterial({ color: 0x9da8ac, metalness: .94, roughness: .21, envMapIntensity: 1.15 }),
      chrome: new T.MeshStandardMaterial({ color: 0xd9e0e2, metalness: .96, roughness: .10, envMapIntensity: 1.5 }),
      darkMetal: new T.MeshStandardMaterial({ color: 0x303b40, metalness: .88, roughness: .28, envMapIntensity: 1.10 }),
      exhaust: new T.MeshStandardMaterial({ color: 0x4e5557, metalness: .92, roughness: .24, envMapIntensity: 1.1, side: T.DoubleSide }),
      black: new T.MeshStandardMaterial({ color: 0x080c0e, metalness: .45, roughness: .44, envMapIntensity: .8 }),
      tire: new T.MeshStandardMaterial({ color: 0x111517, metalness: .05, roughness: .82, side: T.DoubleSide }),
      hub: new T.MeshStandardMaterial({ color: 0x9aa4a6, metalness: .86, roughness: .26, envMapIntensity: 1.1 }),
      /* 玻璃是电介质，不是金属。原来 metalness=.95 配近黑底色 = 一块黑镜子：
         金属的反射会被基色相乘，底色近黑就把所有反射都吃掉了，六块风挡
         在黑棚里读成六个破洞。改成 metalness 0 + 全清漆 + 高 env 强度，
         反射强度由菲涅耳接管（正面 4%、掠射 100%），暗棚里也能映出灯条。 */
      glass: new T.MeshPhysicalMaterial({
        color: 0x0d2029, metalness: 0, roughness: .22,
        clearcoat: 1, clearcoatRoughness: .14,
        reflectivity: .62,
        /* 舱内不是纯黑，给一点很暗的蓝自发光当作"天光透进来" */
        emissive: 0x0f2836, emissiveIntensity: .72,
        envMapIntensity: 1.1, side: T.DoubleSide
      }),
      /* 风挡窗框：不用 chrome —— 白色蒙皮上亮镀铬几乎看不见，
         这里用略深的阳极氧化铝，靠明度差把 6 块玻璃分开 */
      glassFrame: new T.MeshStandardMaterial({
        color: 0x93a0a4, metalness: .84, roughness: .26, envMapIntensity: 1.25, side: T.DoubleSide
      }),
      bulkhead: new T.MeshStandardMaterial({ color: 0x6b767a, metalness: .38, roughness: .55, side: T.DoubleSide }),
      /* 起落架舱内壁：比 black 稍亮，开舱后是"看不透的深腔"而不是一块黑洞 */
      bayInterior: new T.MeshStandardMaterial({ color: 0x2b3438, metalness: .32, roughness: .74, side: T.DoubleSide }),
      bayRib: new T.MeshStandardMaterial({ color: 0x44545b, metalness: .46, roughness: .52, side: T.DoubleSide }),
      /* 起落架舱门：与蒙皮同色，收起后不会读成一块深色补丁 */
      gearDoor: painted(0xd6dcde, { side: T.DoubleSide, roughness: .18 }),
      panel: new T.MeshStandardMaterial({ color: 0x8a9698, metalness: .42, roughness: .46, envMapIntensity: .95, side: T.DoubleSide }),
      doorTrim: new T.MeshStandardMaterial({ color: 0x2c3d45, metalness: .62, roughness: .36, envMapIntensity: 1.0, side: T.DoubleSide }),
      doorInner: new T.MeshStandardMaterial({ color: 0x39464c, metalness: .28, roughness: .66, side: T.DoubleSide }),
      /* portal 比蒙皮高出 23 mm（蒙皮分段处的外凸可达 9 mm、最外面的涂装线在 20 mm），
         并用 polygonOffset 稳压深度。这里必须写深度：涂装线是 transparent，
         会在不透明物体之后绘制，只靠画面顺序压不住，只有写深度才能真正挡住它们。 */
      portalPax: new T.MeshBasicMaterial({
        map: tex.portalPax, side: T.DoubleSide, toneMapped: false,
        depthWrite: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
      }),
      portalCargo: new T.MeshBasicMaterial({
        map: tex.portalCargo, side: T.DoubleSide, toneMapped: false,
        depthWrite: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
      }),
      doorSpill: new T.MeshBasicMaterial({
        map: tex.spill, transparent: true, opacity: 0, depthWrite: false,
        blending: T.AdditiveBlending, side: T.DoubleSide, toneMapped: false
      }),
      lampLens: new T.MeshStandardMaterial({ color: 0xfff4d6, emissive: 0xffe6a6, emissiveIntensity: 1.35, metalness: .1, roughness: .28 }),
      control: painted(0xb7c5c9, { roughness: .34, side: T.DoubleSide }),
      windowDark: new T.MeshBasicMaterial({ map: tex.windowDark, transparent: true, depthWrite: false, side: T.DoubleSide, toneMapped: false }),
      windowLit: new T.MeshBasicMaterial({ map: tex.windowLit, transparent: true, depthWrite: false, side: T.DoubleSide, toneMapped: false }),
      cabinFloor: new T.MeshStandardMaterial({ color: 0x5f6b6c, metalness: .18, roughness: .66 }),
      cabinCarpet: new T.MeshStandardMaterial({ color: 0x1a3540, metalness: .05, roughness: .9 }),
      seat: new T.MeshStandardMaterial({ color: 0x1e4256, metalness: .08, roughness: .72 }),
      seatLight: new T.MeshStandardMaterial({ color: 0xc86e58, metalness: .08, roughness: .66 }),
      bin: new T.MeshStandardMaterial({ color: 0x9fa9a8, metalness: .12, roughness: .58 }),
      panelDark: new T.MeshStandardMaterial({ color: 0x4b5659, metalness: .3, roughness: .62 }),
      shade: new T.MeshStandardMaterial({ color: 0xd8dcd8, metalness: .06, roughness: .78, side: T.DoubleSide }),
      seatArm: new T.MeshStandardMaterial({ color: 0x2b4d5f, metalness: .12, roughness: .66 }),
      belt: new T.MeshStandardMaterial({ color: 0xb9c3c1, metalness: .1, roughness: .7 }),
      plaque: new T.MeshStandardMaterial({ color: 0xe7d9bd, metalness: .05, roughness: .6, emissive: 0x2a1f10, emissiveIntensity: .3 }),
      cabinWall: new T.MeshStandardMaterial({ color: 0xb3bab8, metalness: .1, roughness: .7 }),
      cargoWall: new T.MeshStandardMaterial({ color: 0x7d898b, metalness: .2, roughness: .65 }),
      cargoBox: new T.MeshStandardMaterial({ color: 0xaab1b2, metalness: .35, roughness: .5 }),
      cockpit: new T.MeshStandardMaterial({ color: 0x26343a, metalness: .25, roughness: .55 }),
      cockpitDark: new T.MeshStandardMaterial({ color: 0x1a2429, metalness: .3, roughness: .62 }),
      gsePlate: new T.MeshStandardMaterial({ color: 0x8b9497, metalness: .42, roughness: .58 }),
      gseYellow: new T.MeshStandardMaterial({ color: 0xc0a45c, metalness: .24, roughness: .6 }),
      gseGray: new T.MeshStandardMaterial({ color: 0x596367, metalness: .45, roughness: .58 }),
      gseDark: new T.MeshStandardMaterial({ color: 0x2b3134, metalness: .3, roughness: .68 }),
      gseRubber: new T.MeshStandardMaterial({ color: 0x14171a, metalness: .05, roughness: .88 }),
      gseOrange: new T.MeshStandardMaterial({ color: 0xb85f38, metalness: .12, roughness: .66 }),
      uld: new T.MeshStandardMaterial({ color: 0x8b969a, metalness: .55, roughness: .48 }),
      hydGreen: new T.MeshStandardMaterial({ color: 0x63d58a, metalness: .48, roughness: .34, emissive: 0x0c3a1b, emissiveIntensity: .45, transparent: true, opacity: .9, depthTest: false, depthWrite: false }),
      hydBlue: new T.MeshStandardMaterial({ color: 0x63a9ef, metalness: .48, roughness: .34, emissive: 0x0a2449, emissiveIntensity: .45, transparent: true, opacity: .9, depthTest: false, depthWrite: false }),
      hydYellow: new T.MeshStandardMaterial({ color: 0xf1c45b, metalness: .48, roughness: .34, emissive: 0x4a3309, emissiveIntensity: .45, transparent: true, opacity: .9, depthTest: false, depthWrite: false }),
      hydSteel: new T.MeshStandardMaterial({ color: 0xb6c4c7, metalness: .7, roughness: .3, transparent: true, opacity: .82, depthTest: false, depthWrite: false }),
      hydDark: new T.MeshStandardMaterial({ color: 0x4c626b, metalness: .5, roughness: .38, transparent: true, opacity: .8, depthTest: false, depthWrite: false }),
      compressor: new T.MeshStandardMaterial({ color: 0xa8b2b4, metalness: .94, roughness: .22, envMapIntensity: 1.15 }),
      compressorDark: new T.MeshStandardMaterial({ color: 0x59686d, metalness: .85, roughness: .38 }),
      blade: new T.MeshStandardMaterial({ color: 0x788486, metalness: .56, roughness: .44, envMapIntensity: .8 }),
      stator: new T.MeshStandardMaterial({ color: 0x727f83, metalness: .78, roughness: .42 }),
      hotMetal: new T.MeshStandardMaterial({ color: 0xb17b52, metalness: .82, roughness: .38, emissive: 0x1e0b04, emissiveIntensity: .32 }),
      hotStator: new T.MeshStandardMaterial({ color: 0x8f684d, metalness: .8, roughness: .42 }),
      combustorShell: new T.MeshStandardMaterial({ color: 0x59615f, metalness: .82, roughness: .36, transparent: true, opacity: .34, side: T.DoubleSide, depthWrite: false }),
      flame: new T.MeshBasicMaterial({ color: 0xff8a3d, toneMapped: false }),
      shaft: new T.MeshStandardMaterial({ color: 0x899398, metalness: .97, roughness: .14, envMapIntensity: 1.3 }),
      shaftDark: new T.MeshStandardMaterial({ color: 0x3b4549, metalness: .9, roughness: .28 }),
      casing: new T.MeshStandardMaterial({ color: 0x74807f, metalness: .80, roughness: .40, envMapIntensity: 1.05, side: T.DoubleSide }),
      casingDark: new T.MeshStandardMaterial({ color: 0x49545a, metalness: .84, roughness: .38, envMapIntensity: 1.0, side: T.DoubleSide }),
      liner: new T.MeshStandardMaterial({ color: 0x8a6c50, metalness: .5, roughness: .6, side: T.DoubleSide }),
      gearSteel: new T.MeshStandardMaterial({ color: 0xa9b4b8, metalness: .84, roughness: .22, envMapIntensity: 1.15 }),
      /* 发动机外部：风扇叶片用顶点色（复材灰黑 + 钛前缘），短舱与核心分开取值 */
      fanBlade: new T.MeshStandardMaterial({ color: 0x2a3237, metalness: .52, roughness: .34, envMapIntensity: .9 }),
      fanBladeEdge: new T.MeshStandardMaterial({ color: 0xa8b3b8, metalness: .92, roughness: .18, envMapIntensity: 1.2, side: T.DoubleSide }),
      fanPlate: new T.MeshStandardMaterial({ color: 0x2a3134, metalness: .5, roughness: .45 }),
      inletLip: new T.MeshStandardMaterial({ color: 0xdae1e4, metalness: .96, roughness: .12, envMapIntensity: 1.4 }),
      cowlShell: painted(0xe9eef0, { side: T.FrontSide }),
      cowlInner: new T.MeshStandardMaterial({ color: 0x7c878b, metalness: .34, roughness: .60, side: T.DoubleSide }),
      cowlSeam: new T.MeshStandardMaterial({ color: 0x39454a, metalness: .45, roughness: .44, side: T.DoubleSide }),
      coreCowl: new T.MeshStandardMaterial({ color: 0x6e767a, metalness: .62, roughness: .42, envMapIntensity: 1.0 }),
      ductDark: new T.MeshStandardMaterial({ color: 0x2b353a, metalness: .3, roughness: .72, side: T.DoubleSide }),
      accessAlu: new T.MeshStandardMaterial({ color: 0xb4bcc0, metalness: .72, roughness: .32, envMapIntensity: 1.05 }),
      accessDark: new T.MeshStandardMaterial({ color: 0x596366, metalness: .55, roughness: .48 }),
      /* 天线整流罩：随蒙皮喷漆的浅灰复材 */
      antenna: painted(0xc9d1d3, { roughness: .38 }),
      pipeSteel: new T.MeshStandardMaterial({ color: 0xc6ced2, metalness: .92, roughness: .18, envMapIntensity: 1.2 }),
      pipeFuel: new T.MeshStandardMaterial({ color: 0x9aa6ac, metalness: .68, roughness: .34, envMapIntensity: 1.0 }),
      fanCase: new T.MeshStandardMaterial({ color: 0x8e9a9d, metalness: .78, roughness: .30, envMapIntensity: 1.1 }),
      spinner: new T.MeshStandardMaterial({ map: C.tex ? C.tex.spinner : null, color: 0xdfe6e9, metalness: .70, roughness: .26, envMapIntensity: 1.2 }),
      /* 反推叶栅：低金属度高粗糙，才不会像镜子一样把天空反射成白色 */
      cascadeSteel: new T.MeshStandardMaterial({ color: 0xccd4d7, metalness: .44, roughness: .38, envMapIntensity: .95 }),
      cascadeDuct: new T.MeshBasicMaterial({ color: 0x0e1417, toneMapped: false }),
      cascadeRing: new T.MeshBasicMaterial({ color: 0x1b2427, toneMapped: false }),
      gearAnodized: new T.MeshStandardMaterial({ color: 0x3b4d5c, metalness: .72, roughness: .30, envMapIntensity: 1.1 }),
      gearBarrel: new T.MeshStandardMaterial({ color: 0x76838d, metalness: .76, roughness: .28, envMapIntensity: 1.15 }),
      gearZinc: new T.MeshStandardMaterial({ color: 0xc2a05c, metalness: .78, roughness: .30, envMapIntensity: 1.15 }),
      gearHydraulic: new T.MeshStandardMaterial({ color: 0xc9503a, metalness: .28, roughness: .40, envMapIntensity: .9, side: T.DoubleSide }),
      gearHose: new T.MeshStandardMaterial({ color: 0x2b3238, metalness: .3, roughness: .62 }),
      tireGroove: new T.MeshStandardMaterial({ color: 0x0a0d0e, metalness: .04, roughness: .92 }),
      pinRed: new T.MeshStandardMaterial({ color: 0xe14b3e, metalness: .25, roughness: .5, emissive: 0x320b07, emissiveIntensity: .35 }),
      safetyFlag: new T.MeshBasicMaterial({ map: C.tex ? C.tex.safetyFlag : null, side: T.DoubleSide, toneMapped: false }),
      screen: new T.MeshBasicMaterial({ color: 0x7fe3ee }),
      warm: new T.MeshBasicMaterial({ color: 0xffc477 }),
      navRed: new T.MeshBasicMaterial({ color: 0xff3e30, toneMapped: false }),
      navGreen: new T.MeshBasicMaterial({ color: 0x5dff9c, toneMapped: false }),
      navWhite: new T.MeshBasicMaterial({ color: 0xf2ffff, toneMapped: false })
    };
  }

  /* ------------------------------------------------------------------ */
  /* Fuselage profile / loft helpers                                     */
  /* ------------------------------------------------------------------ */
  function setupProfile() {
    C.profile = [
      { z: -18.90, rx: .105, ry: .105, cy: 5.83 },
      { z: -18.72, rx: .21, ry: .22, cy: 5.82 },
      { z: -18.50, rx: .33, ry: .37, cy: 5.81 },
      { z: -18.20, rx: .50, ry: .56, cy: 5.79 },
      { z: -17.86, rx: .67, ry: .77, cy: 5.75 },
      { z: -17.46, rx: .83, ry: .94, cy: 5.70 },
      { z: -17.10, rx: .96, ry: 1.06, cy: 5.65 },
      { z: -16.45, rx: 1.30, ry: 1.38, cy: 5.52 },
      { z: -15.75, rx: 1.57, ry: 1.63, cy: 5.34 },
      { z: -14.90, rx: 1.79, ry: 1.84, cy: 5.12 },
      { z: -13.60, rx: 1.95, ry: 1.97, cy: 4.80 },
      { z: -11.50, rx: 1.985, ry: 1.99, cy: 4.58 },
      { z: -8.00, rx: 1.985, ry: 1.985, cy: 4.46 },
      { z: 0, rx: 1.985, ry: 1.985, cy: 4.44 },
      { z: 8.00, rx: 1.985, ry: 1.985, cy: 4.44 },
      { z: 12.00, rx: 1.975, ry: 1.98, cy: 4.43 },
      { z: 14.00, rx: 1.92, ry: 1.94, cy: 4.41 },
      { z: 15.30, rx: 1.80, ry: 1.84, cy: 4.38 },
      { z: 16.20, rx: 1.61, ry: 1.68, cy: 4.35 },
      { z: 16.90, rx: 1.35, ry: 1.44, cy: 4.32 },
      { z: 17.55, rx: 1.04, ry: 1.14, cy: 4.30 },
      { z: 18.10, rx: .68, ry: .79, cy: 4.28 },
      { z: 18.48, rx: .34, ry: .43, cy: 4.27 },
      { z: 18.68, rx: .12, ry: .16, cy: 4.27 },
      { z: 18.73, rx: .02, ry: .03, cy: 4.27 }
    ];
  }

  function profileAt(z) {
    const p = C.profile;
    if (z <= p[0].z) return p[0];
    if (z >= p[p.length - 1].z) return p[p.length - 1];
    for (let i = 0; i < p.length - 1; i++) {
      if (z <= p[i + 1].z) {
        const t = smooth01((z - p[i].z) / (p[i + 1].z - p[i].z));
        return {
          z: z,
          rx: lerp(p[i].rx, p[i + 1].rx, t),
          ry: lerp(p[i].ry, p[i + 1].ry, t),
          cy: lerp(p[i].cy, p[i + 1].cy, t)
        };
      }
    }
    return p[p.length - 1];
  }

  function sideX(z, y) {
    const p = profileAt(z);
    const q = clamp((y - p.cy) / p.ry, -.999, .999);
    return p.rx * Math.sqrt(1 - q * q);
  }

  /* 壳体环向分段。Build 07 从 44 提到 64：44 段时机身肩部的高光能看出折面，
     而且腹部开洞（起落架舱）需要更细的角度网格，洞口边才不会呈锯齿。 */
  const SHELL_RADIAL = 64;
  const SHELL_STEP = TAU / SHELL_RADIAL;

  /* 把给定的角度范围吸附到壳体网格线上，返回 [a0,a1]；
     开洞和门板都必须用吸附后的值，否则门盖不住洞、洞边会出现半格。 */
  function snapShellAngles(a0, a1) {
    const j0 = Math.floor(a0 / SHELL_STEP + 1e-6);
    const j1 = Math.ceil(a1 / SHELL_STEP - 1e-6);
    return [j0 * SHELL_STEP, j1 * SHELL_STEP];
  }

  /* cuts: [{ z0, z1, a0, a1 }] —— 位于腹部（开口朝下）的四边形整格剔除，
     形成真正的起落架舱开口。角度按椭圆参数角计，270° 为正下方。

     UV 改成按世界尺寸铺（u = 弧长/贴片、v = z/贴片），面板线因此不会随分段
     长度被拉伸，相邻两段接缝处也能对上。周向贴片数取"整数圈"，接缝落在
     整数个贴片上；并为接缝复制一列顶点（j = radial），否则最后一列四边形
     会横跨整张贴图被拉成一片糊。 */
  function makeShellGeometry(z0, z1, cuts) {
    const rings = Math.max(8, Math.round((z1 - z0) / .55));
    const radial = SHELL_RADIAL;
    const positions = [];
    const uvs = [];
    const indices = [];
    const PITCH = 1.0;
    /* 参考周长用段中点，避免鼻锥段半径变化把贴片数带偏 */
    const pm = profileAt((z0 + z1) * .5);
    const perimeter = Math.PI * (3 * (pm.rx + pm.ry) - Math.sqrt((3 * pm.rx + pm.ry) * (pm.rx + 3 * pm.ry)));
    const tiles = Math.max(6, Math.round(perimeter / PITCH));
    const arcs = new Float64Array(radial + 1);
    for (let i = 0; i <= rings; i++) {
      const z = lerp(z0, z1, i / rings);
      const p = profileAt(z);
      /* 逐格累计弦长作为 u，比用角度更贴合椭圆截面 */
      arcs[0] = 0;
      let px = p.rx, py = p.cy;
      for (let j = 1; j <= radial; j++) {
        const a = j / radial * TAU;
        const x = Math.cos(a) * p.rx, y = p.cy + Math.sin(a) * p.ry;
        arcs[j] = arcs[j - 1] + Math.hypot(x - px, y - py);
        px = x; py = y;
      }
      const total = arcs[radial] || 1;
      for (let j = 0; j <= radial; j++) {
        const a = j / radial * TAU;
        positions.push(Math.cos(a) * p.rx, p.cy + Math.sin(a) * p.ry, z);
        uvs.push(arcs[j] / total * tiles, z / PITCH);
      }
    }
    const inCut = function (z, a) {
      if (!cuts) return false;
      for (let k = 0; k < cuts.length; k++) {
        const c = cuts[k];
        if (z < c.z0 || z > c.z1) continue;
        let aa = a % TAU;
        if (aa < 0) aa += TAU;
        let a0 = c.a0 % TAU, a1 = c.a1 % TAU;
        if (a0 < 0) a0 += TAU;
        if (a1 < 0) a1 += TAU;
        if (a0 <= a1) { if (aa >= a0 && aa <= a1) return true; }
        else if (aa >= a0 || aa <= a1) return true;
      }
      return false;
    };
    const row = radial + 1;
    for (let i = 0; i < rings; i++) {
      for (let j = 0; j < radial; j++) {
        const zc = lerp(z0, z1, (i + .5) / rings);
        if (inCut(zc, (j + .5) / radial * TAU)) continue;
        const a = i * row + j;
        const b = a + 1;
        const c = (i + 1) * row + j;
        const d = c + 1;
        /* 绕序 a→b→c：b 是 +θ 方向、c 是 +z 方向，叉乘得径向朝外。
           反过来写会让整圈蒙皮法线朝内 —— FrontSide 下近侧面被剔除、
           只剩远端内壁"冒充"外表面，凡远端有洞（起落架舱口）就露出破洞。 */
        indices.push(a, b, c, b, d, c);
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  function makeCapGeometry(z) {
    const p = profileAt(z);
    const radial = 44;
    const pos = [0, p.cy, z];
    for (let j = 0; j < radial; j++) {
      const a = j / radial * TAU;
      pos.push(Math.cos(a) * p.rx, p.cy + Math.sin(a) * p.ry, z);
    }
    const idx = [];
    for (let j = 0; j < radial; j++) {
      idx.push(0, 1 + j, 1 + ((j + 1) % radial));
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  function makeBandGeometry(z0, z1, th0, th1, offset, cuts) {
    const zs = Math.max(6, Math.round((z1 - z0) / .6));
    const ts = 30;
    const pos = [];
    const uvs = [];
    const idx = [];
    for (let i = 0; i <= zs; i++) {
      const z = lerp(z0, z1, i / zs);
      const p = profileAt(z);
      for (let j = 0; j <= ts; j++) {
        const a = lerp(th0, th1, j / ts);
        pos.push(Math.cos(a) * (p.rx + offset), p.cy + Math.sin(a) * (p.ry + offset), z);
        uvs.push(j / ts, i / zs);
      }
    }
    const cutHere = function (zc, a) {
      if (!cuts) return false;
      for (let k = 0; k < cuts.length; k++) {
        const c = cuts[k];
        if (zc < c.z0 || zc > c.z1) continue;
        if (a >= c.a0 && a <= c.a1) return true;
      }
      return false;
    };
    for (let i = 0; i < zs; i++) {
      for (let j = 0; j < ts; j++) {
        const zc = lerp(z0, z1, (i + .5) / zs);
        const ac = lerp(th0, th1, (j + .5) / ts);
        if (cutHere(zc, ac)) continue;
        const a = i * (ts + 1) + j;
        const b = a + 1;
        const c = a + ts + 1;
        const d = c + 1;
        /* 同 makeShellGeometry：a→b→c 才是"径向朝外"的绕序 */
        idx.push(a, b, c, b, d, c);
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  function addXrayMesh(group, mesh) {
    mesh.userData.xrayFade = true;
    group.add(mesh);
    return mesh;
  }

  function makeSeamRing(z, color, opacity) {
    const p = profileAt(z);
    const pts = [];
    for (let j = 0; j < 72; j++) {
      const a = j / 72 * TAU;
      pts.push(new T.Vector3(Math.cos(a) * (p.rx + .015), p.cy + Math.sin(a) * (p.ry + .015), z));
    }
    const geo = new T.BufferGeometry().setFromPoints(pts);
    const mat = new T.LineBasicMaterial({ color: color || 0x213944, transparent: true, opacity: opacity == null ? .45 : opacity });
    const line = new T.LineLoop(geo, mat);
    line.userData.xrayFade = true;
    return line;
  }

  function addRecessedBulkhead(group, z) {
    /* 舱体范围内的隔框会在起落架舱里横插一道墙，这里直接跳过 */
    if (z > NOSE_BAY.z0 - .06 && z < NOSE_BAY.z1 + .06) return null;
    const geo = makeCapGeometry(z);
    const mesh = new T.Mesh(geo, C.mats.bulkhead);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.userData.bulkhead = true;
    mesh.userData.noShadow = true;
    mesh.userData.noPick = true;
    mesh.visible = false;
    group.add(mesh);
    C.bulkheads.push(mesh);
    return mesh;
  }

  function addBellyBand(group, z0, z1, cuts) {
    const geo = makeBandGeometry(z0, z1, 199 * DEG, 341 * DEG, .012, cuts);
    const mesh = new T.Mesh(geo, C.mats.belly);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    addXrayMesh(group, mesh);
  }

  /* 起落架舱开口：角度吸附到壳体网格线（270° 为正下方），
     前起落架向前收进腹部，主起落架向内侧收进翼身整流罩。 */
  const NOSE_BAY = {
    z0: 9.00, z1: 12.22,
    a0: 45 * (TAU / 64), a1: 51 * (TAU / 64)
  };
  /* 主门从前段 9.86 开始，耳轴（9.36）到 9.86 这 0.5 m 是腿的出口，
     由后段那对小门负责盖住。 */
  const NOSE_DOOR_Z0 = 9.86;

  function addSideStripe(group, z0, z1) {
    [1, -1].forEach(function (side) {
      const zs = Math.max(8, Math.round((z1 - z0) / .3));
      const rows = 4;
      const positions = [];
      const indices = [];
      /* 色带必须逐点贴着椭圆剖面走。原来整条带子取同一个 x，
         上下两条边就扎进蒙皮里，露出来的是锯齿状的相交线。 */
      for (let i = 0; i <= zs; i++) {
        const z = lerp(z0, z1, i / zs);
        const p = profileAt(z);
        for (let j = 0; j <= rows; j++) {
          const y = lerp(p.cy - .105, p.cy + .115, j / rows);
          positions.push(side * (sideX(z, y) + .014), y, z);
        }
      }
      for (let i = 0; i < zs; i++) {
        for (let j = 0; j < rows; j++) {
          const a = i * (rows + 1) + j;
          const b = a + 1;
          const c = a + rows + 1;
          const d = c + 1;
          if (side > 0) indices.push(a, c, b, b, c, d);
          else indices.push(a, b, c, b, d, c);
        }
      }
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      const mesh = new T.Mesh(geo, C.mats.stripe);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      addXrayMesh(group, mesh);
      // thin technical accent line
      const accentPos = [];
      for (let i = 0; i <= zs; i++) {
        const z = lerp(z0, z1, i / zs);
        const p = profileAt(z);
        const y = p.cy + .145;
        const x = side * (sideX(z, y) + .02);
        accentPos.push(x, y, z);
      }
      const accentGeo = new T.BufferGeometry().setFromPoints(accentPos.map(function (v, i, arr) {
        return i % 3 === 0 ? new T.Vector3(arr[i], arr[i + 1], arr[i + 2]) : null;
      }).filter(Boolean));
      const accent = new T.Line(accentGeo, new T.LineBasicMaterial({ color: 0x8ce8f2, transparent: true, opacity: .72 }));
      accent.userData.xrayFade = true;
      group.add(accent);
      const coralPos = [];
      for (let i = 0; i <= zs; i++) {
        const z = lerp(z0, z1, i / zs);
        const p = profileAt(z);
        const y = p.cy - .14;
        const x = side * (sideX(z, y) + .018);
        coralPos.push(new T.Vector3(x, y, z));
      }
      const coralLine = new T.Line(new T.BufferGeometry().setFromPoints(coralPos), new T.LineBasicMaterial({ color: 0xef7655, transparent: true, opacity: .5 }));
      coralLine.userData.xrayFade = true;
      group.add(coralLine);
    });
  }

  function addSideDecal(group, texture, z, y, width, height, sides, opacity) {
    const geo = new T.PlaneGeometry(width, height);
    (sides || [1, -1]).forEach(function (side) {
      const mat = new T.MeshBasicMaterial({
        map: texture, transparent: true, opacity: opacity == null ? 1 : opacity,
        side: T.DoubleSide, depthWrite: false, toneMapped: false
      });
      const mesh = new T.Mesh(geo, mat);
      mesh.position.set(side * (sideX(z, y) + .025), y, z);
      mesh.rotation.y = side * Math.PI / 2;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.userData.xrayFade = true;
      mesh.userData.noShadow = true;
      mesh.userData.noPick = true;
      group.add(mesh);
    });
  }

  function addDoor(group, texture, z, y, width, height, sides, kind) {
    addCurvedDecal(group, texture, z, y, width, height, sides, .95);
    (sides || [1, -1]).forEach(function (side) {
      addDoorHardware(group, side, z, y, width, height, kind || 'pax');
    });
  }

  /* 曲面贴花：沿 (z, y) 采样机身侧壁，平面贴花在机身肩部会悬空 */
  function addCurvedDecal(group, texture, z, y, width, height, sides, opacity) {
    const nz = 10;
    const ny = 16;
    const z0 = z - width / 2, z1 = z + width / 2;
    const y0 = y - height / 2, y1 = y + height / 2;
    (sides || [1, -1]).forEach(function (side) {
      const pos = [];
      const uvs = [];
      const idx = [];
      for (let j = 0; j <= ny; j++) {
        const yy = lerp(y0, y1, j / ny);
        for (let i = 0; i <= nz; i++) {
          const zz = lerp(z0, z1, i / nz);
          pos.push(side * (sideX(zz, yy) + .022), yy, zz);
          const u = side > 0 ? (z1 - zz) / width : (zz - z0) / width;
          uvs.push(u, (yy - y0) / height);
        }
      }
      for (let j = 0; j < ny; j++) {
        for (let i = 0; i < nz; i++) {
          const a = j * (nz + 1) + i;
          const b = a + 1;
          const c = a + nz + 1;
          const d = c + 1;
          idx.push(a, c, b, b, c, d);
        }
      }
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      const mat = new T.MeshBasicMaterial({
        map: texture, transparent: true, opacity: opacity == null ? 1 : opacity,
        side: T.DoubleSide, depthWrite: false, toneMapped: false
      });
      const mesh = new T.Mesh(geo, mat);
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.userData.xrayFade = true;
      mesh.userData.noShadow = true;
      mesh.userData.noPick = true;
      group.add(mesh);
    });
  }

  function appendBox(pos, idx, cx, cy, cz, sx, sy, sz) {
    const hx = sx / 2, hy = sy / 2, hz = sz / 2;
    const base = pos.length / 3;
    [[-hx, -hy, -hz], [hx, -hy, -hz], [hx, hy, -hz], [-hx, hy, -hz],
      [-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz]].forEach(function (v) {
      pos.push(cx + v[0], cy + v[1], cz + v[2]);
    });
    [[0, 1, 2], [0, 2, 3], [5, 4, 7], [5, 7, 6], [4, 0, 3], [4, 3, 7],
      [1, 5, 6], [1, 6, 2], [3, 2, 6], [3, 6, 7], [4, 5, 1], [4, 1, 0]].forEach(function (f) {
      idx.push(base + f[0], base + f[1], base + f[2]);
    });
  }

  /* 门外框 / 门缝 / 铰链：贴着蒙皮的细条带，不遮挡原有门贴图 */
  const DOOR_INNER = { pax: [.40, .455], exit: [.40, .455], cargo: [.42, .43] };

  /* 蒙皮外法线（解析求导）：机身上半部半径收紧，只沿 +x 偏移会让门框陷进去 */
  function skinOffsetPoint(z, y, side, off) {
    const p = profileAt(z);
    const q = clamp((y - p.cy) / p.ry, -.999, .999);
    const s = p.rx * Math.sqrt(1 - q * q);
    const dsdy = -p.rx * q / Math.max(.08, Math.sqrt(1 - q * q)) / p.ry;
    const len = Math.sqrt(1 + dsdy * dsdy);
    return [side * (s + off / len), y - dsdy * off / len, z];
  }

  /* 连续闭合的门框环带：四角斜切，避免正交条带在角上重叠或断角 */
  function addDoorFrameRing(pos, idx, side, z, y, hz, hy, off, bar, chamfer) {
    const loop = [];
    const seg = function (zA, yA, zB, yB) {
      const n = Math.max(1, Math.round(Math.hypot(zB - zA, yB - yA) / .08));
      for (let i = 0; i < n; i++) loop.push([lerp(zA, zB, i / n), lerp(yA, yB, i / n)]);
    };
    const c = chamfer;
    const z0 = z - hz, z1 = z + hz, y0 = y - hy, y1 = y + hy;
    seg(z0 + c, y0, z1 - c, y0);           // 下沿
    seg(z1 - c, y0, z1, y0 + c);           // 右下斜切
    seg(z1, y0 + c, z1, y1 - c);           // 后沿
    seg(z1, y1 - c, z1 - c, y1);           // 右上斜切
    seg(z1 - c, y1, z0 + c, y1);           // 上沿
    seg(z0 + c, y1, z0, y1 - c);           // 左上斜切
    seg(z0, y1 - c, z0, y0 + c);           // 前沿
    seg(z0, y0 + c, z0 + c, y0);           // 左下斜切

    const N = loop.length;
    const base = pos.length / 3;
    for (let i = 0; i < N; i++) {
      const prev = loop[(i - 1 + N) % N];
      const next = loop[(i + 1) % N];
      const cur = loop[i];
      let tz = next[0] - prev[0];
      let ty = next[1] - prev[1];
      const tl = Math.hypot(tz, ty) || 1;
      tz /= tl; ty /= tl;
      // 逆时针环的外法线 = (ty, -tz)
      const nz = ty, ny = -tz;
      const a = skinOffsetPoint(cur[0] + nz * bar, cur[1] + ny * bar, side, off);
      const b = skinOffsetPoint(cur[0] - nz * bar, cur[1] - ny * bar, side, off);
      pos.push(a[0], a[1], a[2], b[0], b[1], b[2]);
    }
    for (let i = 0; i < N; i++) {
      const a = base + i * 2;
      const b = base + ((i + 1) % N) * 2;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }

  function addDoorHardware(group, side, z, y, w, h, kind) {
    const k = DOOR_INNER[kind] || DOOR_INNER.pax;
    const hz = w * k[0];
    const hy = h * k[1];
    const off = .016;
    const bar = .008;
    const pos = [];
    const idx = [];

    addDoorFrameRing(pos, idx, side, z, y, hz, hy, off, bar, .05);

    // 两个铰链块，贴在前缘（乘客门 / 货舱门都按前缘铰接）
    [y + hy * .58, y - hy * .58].forEach(function (yy) {
      const zz = z + hz - .028;
      const px = skinOffsetPoint(zz, yy, side, .006);
      appendBox(pos, idx, px[0], yy, zz, .034, .09, .044);
    });

    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const trim = new T.Mesh(geo, C.mats.doorTrim);
    trim.castShadow = false;
    trim.receiveShadow = false;
    trim.userData.xrayFade = true;
    trim.userData.noShadow = true;
    trim.userData.noPick = true;
    group.add(trim);

    // 手柄：浅凹槽座 + 细拉杆，整体外凸不超过 3 cm
    const handleY = kind === 'cargo' ? y - hy * .62 : y - h * .06;
    const handleZ = kind === 'cargo' ? z : z - hz + .16;
    const hp = skinOffsetPoint(handleZ, handleY, side, .012);
    const seat = new T.Mesh(new T.BoxGeometry(.018, kind === 'cargo' ? .12 : .17, kind === 'cargo' ? .17 : .075), C.mats.doorTrim);
    seat.position.set(hp[0], handleY, handleZ);
    seat.castShadow = false;
    seat.receiveShadow = false;
    seat.userData.xrayFade = true;
    seat.userData.noShadow = true;
    seat.userData.noPick = true;
    group.add(seat);

    const lp = skinOffsetPoint(handleZ, handleY, side, .024);
    const lever = new T.Mesh(new T.BoxGeometry(.012, kind === 'cargo' ? .032 : .03, kind === 'cargo' ? .12 : .085), C.mats.chrome);
    lever.position.set(lp[0], handleY, handleZ);
    lever.castShadow = false;
    lever.receiveShadow = false;
    lever.userData.xrayFade = true;
    lever.userData.noShadow = true;
    lever.userData.noPick = true;
    group.add(lever);
  }

  /* ------------------------------------------------------------------ */
  /* Operable doors                                                      */
  /* ------------------------------------------------------------------ */
  const DOOR_SPECS = [
    { id: 'pax-fwd-l', door: 'pax', side: -1, z: 12.15, y: 4.86, w: 1.02, h: 1.9, label: '前客门 · 左', en: 'FWD PAX DOOR / L' },
    { id: 'pax-fwd-r', door: 'pax', side: 1, z: 12.15, y: 4.86, w: 1.02, h: 1.9, label: '前客门 · 右', en: 'FWD PAX DOOR / R' },
    { id: 'pax-aft-l', door: 'pax', side: -1, z: -12.15, y: 4.9, w: 1.02, h: 1.9, label: '后客门 · 左', en: 'AFT PAX DOOR / L' },
    { id: 'pax-aft-r', door: 'pax', side: 1, z: -12.15, y: 4.9, w: 1.02, h: 1.9, label: '后客门 · 右', en: 'AFT PAX DOOR / R' },
    { id: 'cargo-fwd', door: 'cargo', side: 1, z: 8.0, y: 2.95, w: 1.15, h: .98, label: '前货舱门', en: 'FWD CARGO DOOR' },
    { id: 'cargo-aft', door: 'cargo', side: 1, z: -9.35, y: 2.95, w: 1.18, h: .98, label: '后货舱门', en: 'AFT CARGO DOOR' }
  ];
  const DOOR_BY_ID = {};
  DOOR_SPECS.forEach(function (d) { DOOR_BY_ID[d.id] = d; });

  /* 沿机身曲面采样的四边形网格：门板内外表面、portal 都用它 */
  function doorGridGeometry(z, y, w, h, side, off, nz, ny, flip, withUv) {
    const pos = [];
    const uv = [];
    const idx = [];
    for (let j = 0; j <= ny; j++) {
      const yy = y - h / 2 + h * j / ny;
      for (let i = 0; i <= nz; i++) {
        const zz = z - w / 2 + w * i / nz;
        pos.push(side * (sideX(zz, yy) + off), yy, zz);
        uv.push(side > 0 ? 1 - i / nz : i / nz, j / ny);
      }
    }
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nz; i++) {
        const a = j * (nz + 1) + i;
        const b = a + 1;
        const c = a + nz + 1;
        const d = c + 1;
        if (flip) idx.push(a, b, c, b, d, c);
        else idx.push(a, c, b, b, c, d);
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    if (withUv) geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  /**
   * 可操作舱门：静态门框留在机身，门板 + 铰链 + 把手挂在绕铰链轴旋转的 pivot 上。
   * portal 是深色内凹面 + 暖光溢出，不切割蒙皮。
   */
  function addOperableDoor(parent, def) {
    const side = def.side;
    const kind = def.door;
    const z = def.z, y = def.y, w = def.w, h = def.h;
    const k = DOOR_INNER[kind] || DOOR_INNER.pax;
    const hz = w * k[0];
    const hy = h * k[1];

    /* 1. 静态门框 */
    const fpos = [];
    const fidx = [];
    addDoorFrameRing(fpos, fidx, side, z, y, hz, hy, .016, .008, .05);
    const frameGeo = new T.BufferGeometry();
    frameGeo.setAttribute('position', new T.Float32BufferAttribute(fpos, 3));
    frameGeo.setIndex(fidx);
    frameGeo.computeVertexNormals();
    const frame = new T.Mesh(frameGeo, C.mats.doorTrim);
    frame.userData.xrayFade = true;
    frame.userData.noShadow = true;
    frame.userData.noPick = true;
    parent.add(frame);

    /* 2. portal：贴在蒙皮上的暗面 + 暖光外溢，门关闭时被门板完全遮住 */
    const portal = new T.Group();
    /* 略小于门板内缘：门板抬到 .030 后，portal 不会在门缝处漏出一圈亮边 */
    const pw = 2 * hz * .96;
    const ph = 2 * hy * .96;
    const portalMesh = new T.Mesh(
      doorGridGeometry(z, y, pw, ph, side, .023, 6, 10, false, true),
      kind === 'cargo' ? C.mats.portalCargo : C.mats.portalPax
    );
    portalMesh.userData.noShadow = true;
    portalMesh.userData.noPick = true;
    portalMesh.renderOrder = 3;
    portal.add(portalMesh);

    /* 暖光外溢也做成贴曲面的网格，平面版会在机身弧面上被切出碎片 */
    const spillGeo = doorGridGeometry(z, y, pw * 1.52, ph * 1.30, side, .029, 6, 8, false, true);
    const spillMat = C.mats.doorSpill.clone();
    /* 货舱外溢用冷色，避免暖光把货舱染成棕色 */
    if (kind === 'cargo') spillMat.color.set(0x8fb8c4);
    const spill = new T.Mesh(spillGeo, spillMat);
    spill.userData.noShadow = true;
    spill.userData.noPick = true;
    spill.renderOrder = 4;
    portal.add(spill);

    portal.visible = false;
    parent.add(portal);

    /* 3. 门板：绕铰链旋转 */
    let hinge;
    let axis;
    let sign;
    let angle;
    if (kind === 'cargo') {
      const yTop = y + hy - .012;
      hinge = new T.Vector3(side * (sideX(z, yTop) + .012), yTop, z);
      axis = 'z';
      sign = side;
      angle = 1.60;
    } else {
      const zFwd = z + hz - .012;
      hinge = new T.Vector3(side * (sideX(zFwd, y) + .012), y, zFwd);
      axis = 'y';
      sign = -side;
      angle = 1.26;
    }

    const pivot = new T.Group();
    pivot.position.copy(hinge);
    parent.add(pivot);

    const iw = 2 * hz - .03;
    const ih = 2 * hy - .03;

    /* 门板抬到 34 mm：压住 23 mm 的 portal（portal 又要压住 14–20 mm 的涂装线） */
    const outerGeo = doorGridGeometry(z, y, iw, ih, side, .034, 6, 10, false, true);
    outerGeo.translate(-hinge.x, -hinge.y, -hinge.z);
    /* 货舱门落在深色机腹色带里，门板底色要跟蒙皮一致，否则像贴了一块浅色板 */
    const outer = new T.Mesh(outerGeo, kind === 'cargo' ? C.mats.belly : C.mats.shell);
    outer.userData.xrayFade = true;
    outer.userData.receiveShade = true;
    pivot.add(outer);

    const innerGeo = doorGridGeometry(z, y, iw, ih, side, .002, 6, 10, true, false);
    innerGeo.translate(-hinge.x, -hinge.y, -hinge.z);
    const inner = new T.Mesh(innerGeo, C.mats.doorInner);
    inner.userData.xrayFade = true;
    inner.userData.noShadow = true;
    pivot.add(inner);

    const decalGeo = doorGridGeometry(z, y, iw, ih, side, .038, 6, 10, false, true);
    decalGeo.translate(-hinge.x, -hinge.y, -hinge.z);
    const decalMat = new T.MeshBasicMaterial({
      map: C.tex[kind === 'cargo' ? 'doorCargo' : 'doorPax'],
      transparent: true, opacity: .95, side: T.DoubleSide, depthWrite: false, toneMapped: false
    });
    const decal = new T.Mesh(decalGeo, decalMat);
    decal.userData.xrayFade = true;
    decal.userData.noShadow = true;
    decal.userData.noPick = true;
    pivot.add(decal);

    /* 4. 铰链 / 把手跟着门板走 */
    const hpos = [];
    const hidx = [];
    const local = function (p) { return [p[0] - hinge.x, p[1] - hinge.y, p[2] - hinge.z]; };
    if (kind === 'cargo') {
      [z - hz * .52, z + hz * .52].forEach(function (zz) {
        const px = skinOffsetPoint(zz, y + hy - .03, side, .028);
        appendBox(hpos, hidx, px[0] - hinge.x, px[1] - hinge.y, px[2] - hinge.z, .09, .05, .07);
      });
    } else {
      [y + hy * .58, y - hy * .58].forEach(function (yy) {
        const zz = z + hz - .035;
        const px = skinOffsetPoint(zz, yy, side, .028);
        const lp = local(px);
        appendBox(hpos, hidx, lp[0], lp[1], lp[2], .034, .09, .044);
      });
    }
    const hgeo = new T.BufferGeometry();
    hgeo.setAttribute('position', new T.Float32BufferAttribute(hpos, 3));
    hgeo.setIndex(hidx);
    hgeo.computeVertexNormals();
    const hinges = new T.Mesh(hgeo, C.mats.doorTrim);
    hinges.userData.xrayFade = true;
    hinges.userData.noShadow = true;
    pivot.add(hinges);

    const handleY = kind === 'cargo' ? y - hy + .14 : y - h * .06;
    const handleZ = kind === 'cargo' ? z : z - hz + .16;
    const hp = skinOffsetPoint(handleZ, handleY, side, .032);
    const hlp = local(hp);
    const seat = new T.Mesh(
      new T.BoxGeometry(.018, kind === 'cargo' ? .12 : .17, kind === 'cargo' ? .17 : .075),
      C.mats.doorTrim
    );
    seat.position.set(hlp[0], hlp[1], hlp[2]);
    seat.userData.xrayFade = true;
    seat.userData.noShadow = true;
    pivot.add(seat);

    const lp2 = local(skinOffsetPoint(handleZ, handleY, side, .044));
    const lever = new T.Mesh(
      new T.BoxGeometry(.012, kind === 'cargo' ? .032 : .03, kind === 'cargo' ? .12 : .085),
      C.mats.chrome
    );
    lever.position.set(lp2[0], lp2[1], lp2[2]);
    lever.userData.xrayFade = true;
    lever.userData.noShadow = true;
    pivot.add(lever);

    /* -------- 客舱门：内侧滑梯包（slide bustle）--------
       真机的滑梯包在门板内侧下部，随门一起外摆；包盖分缝、压力表、
       释放手柄与橙色标牌都能在开舱后看到。 */
    if (kind === 'pax') {
      const sp = skinOffsetPoint(z, y - hy + .32, side, -.13);
      const lp = local(sp);
      const pack = new T.Mesh(new T.BoxGeometry(.16, .30, w * .62), C.mats.bin);
      pack.position.set(lp[0], lp[1], lp[2]);
      pack.castShadow = false;
      pack.userData.xrayFade = true;
      pack.userData.noShadow = true;
      pivot.add(pack);
      const lid = new T.Mesh(new T.BoxGeometry(.024, .265, w * .58), C.mats.panel);
      lid.position.set(lp[0] - side * .092, lp[1], lp[2]);
      lid.userData.xrayFade = true;
      lid.userData.noShadow = true;
      pivot.add(lid);
      /* 包盖上的橙色滑梯标牌 + 压力表 + 释放手柄 */
      const label = new T.Mesh(new T.BoxGeometry(.010, .075, w * .30), C.mats.coral);
      label.position.set(lp[0] - side * .108, lp[1] + .075, lp[2]);
      label.userData.noShadow = true;
      pivot.add(label);
      const dial = new T.Mesh(new T.CircleGeometry(.032, 12), C.mats.chrome);
      dial.rotation.y = side * Math.PI / 2;
      dial.position.set(lp[0] - side * .112, lp[1] - .065, lp[2] - w * .17);
      dial.userData.noShadow = true;
      pivot.add(dial);
      const armHandle = new T.Mesh(new T.BoxGeometry(.018, .026, .11), C.mats.coralSoft);
      armHandle.position.set(lp[0] - side * .112, lp[1] - .085, lp[2] + w * .18);
      armHandle.userData.noShadow = true;
      pivot.add(armHandle);
      [-1, 1].forEach(function (s) {
        const strap = new T.Mesh(new T.BoxGeometry(.028, .31, .025), C.mats.darkMetal);
        strap.position.set(lp[0], lp[1], lp[2] + s * w * .28);
        strap.userData.noShadow = true;
        pivot.add(strap);
      });
    }

    /* -------- 门槛（sill）：静态，不随门转 --------
       门槛板 + 两条导轨 + 密封条，开门后能看到客舱地板与外界的过渡。 */
    {
      const sillPt = skinOffsetPoint(z, y - hy - .012, side, .030);
      const sill = new T.Mesh(new T.BoxGeometry(.20, .045, w * 1.02), C.mats.doorTrim);
      sill.position.set(sillPt[0], sillPt[1], sillPt[2]);
      sill.userData.xrayFade = true;
      sill.userData.noShadow = true;
      sill.userData.noPick = true;
      parent.add(sill);
      [-1, 1].forEach(function (s) {
        const rail = new T.Mesh(new T.BoxGeometry(.10, .018, w * .96), C.mats.accessAlu);
        rail.position.set(sillPt[0] - side * .035, sillPt[1] + .030, sillPt[2] + s * w * .22);
        rail.userData.noShadow = true;
        rail.userData.noPick = true;
        parent.add(rail);
      });
      const seal = new T.Mesh(new T.BoxGeometry(.030, .026, w * .98), C.mats.black);
      seal.position.set(sillPt[0] + side * .085, sillPt[1] + .032, sillPt[2]);
      seal.userData.noShadow = true;
      seal.userData.noPick = true;
      parent.add(seal);
    }

    const item = {
      id: def.id,
      label: def.label,
      en: def.en,
      kind: kind,
      side: side,
      pivot: pivot,
      portal: portal,
      spill: spill,
      axis: axis,
      sign: sign,
      angle: angle,
      open: 0,
      target: 0
    };
    // Make the door itself clickable in 3D, not only through the DOORS panel.
    frame.userData.doorId = def.id;
    pivot.traverse(function (o) { if (o.isMesh) o.userData.doorId = def.id; });
    portal.traverse(function (o) { if (o.isMesh) o.userData.doorId = def.id; });
    // A larger invisible target makes the door easy to hit from outside.
    const hit = new T.Mesh(
      new T.PlaneGeometry(iw * 1.04, ih * 1.04),
      new T.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, side: T.DoubleSide })
    );
    hit.position.set(side * (sideX(z, y) + .050), y, z);
    hit.rotation.y = side * Math.PI / 2;
    hit.userData.doorId = def.id;
    hit.userData.doorHit = true;
    hit.userData.noShadow = true;
    parent.add(hit);
    C.doors.items[def.id] = item;
    C.doors.list.push(item);
    return item;
  }

  /* 门开合：0..1 线性趋近 + smoothstep，约 1.2 s 全行程 */
  function updateDoors(dt) {
    if (!C.doors) return false;
    let moving = false;
    C.doors.list.forEach(function (d) {
      if (Math.abs(d.target - d.open) > 1e-4) {
        const step = (dt || .016) / 1.2;
        d.open = d.open + clamp(d.target - d.open, -step, step);
        if (Math.abs(d.target - d.open) < step) d.open = d.target;
        moving = true;
      }
      const a = smooth01(d.open);
      if (d.axis === 'y') d.pivot.rotation.y = d.sign * d.angle * a;
      else d.pivot.rotation.z = d.sign * d.angle * a;
      d.portal.visible = d.open > .006;
      if (d.spill && d.spill.material) {
        d.spill.material.opacity = .42 * a;
        d.spill.visible = d.open > .02;
      }
    });
    return moving;
  }

  /* 静电放电刷：细锥杆，贴在后缘指向后方 */
  function addWickBetween(group, a, b) {
    const dir = new T.Vector3().subVectors(b, a);
    const len = dir.length();
    if (len < .01) return;
    const mesh = new T.Mesh(new T.CylinderGeometry(.006, .014, len, 5), C.mats.darkMetal);
    mesh.position.copy(a).addScaledVector(dir, .5);
    mesh.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir.clone().normalize());
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.userData.xrayFade = true;
    mesh.userData.noShadow = true;
    mesh.userData.noPick = true;
    group.add(mesh);
    return mesh;
  }

  function addWick(group, x, y, z, len) {
    return addWickBetween(group,
      new T.Vector3(x, y, z),
      new T.Vector3(x, y - .015, z - len));
  }

  /* ------------------------------------------------------------------ */
  /* 外部灯                                                              */
  /* ------------------------------------------------------------------ */
  /* 灯体是一个 5~6 cm 的球，五十米外还不到一个像素 —— 能读出"这里有个灯
     在亮"，全靠外面那层加色聚焦的静灵。精灵用 depthTest（默认开）：
     被翼面/机身挡住时要真的被挡住，灯不能透过机翼发光。 */
  function addLightUnit(parent, cfg) {
    const node = new T.Group();
    node.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
    node.userData.noPick = true;

    const r = cfg.r || .058;
    const body = new T.Mesh(new T.SphereGeometry(r, 10, 8), cfg.mat || C.mats.navWhite);
    body.castShadow = false;
    body.receiveShadow = false;
    body.userData.noPick = true;
    body.userData.xrayFade = true;
    node.add(body);

    const glow = new T.Sprite(new T.SpriteMaterial({
      map: C.tex.glow,
      color: cfg.tint === undefined ? 0xffffff : cfg.tint,
      blending: T.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      toneMapped: false
    }));
    glow.scale.setScalar(cfg.glow || .62);
    glow.userData.noPick = true;
    node.add(glow);

    parent.add(node);

    const rec = {
      node: node, body: body, glow: glow,
      kind: cfg.kind || 'nav', phase: cfg.phase || 0,
      glowSize: cfg.glow || .62,
      dim: cfg.dim || 1
    };
    C.navLights.push(rec);
    return rec;
  }

  /* 着陆灯/滑行灯的光锥：真机在雾里能看见一道锥。这里做得很淡
     （不透明度 3~5%），只在机头前方留下一片"空气被照亮"的痕迹；
     做浓了会变成两支手电筒，比没有更假。 */
  function addLightCone(parent, cfg) {
    const len = cfg.len, rad = cfg.rad;
    const holder = new T.Group();
    holder.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
    holder.rotation.x = cfg.tilt || 0;
    holder.userData.noPick = true;

    const cone = new T.Mesh(
      new T.ConeGeometry(rad, len, 20, 1, true),
      new T.MeshBasicMaterial({
        color: cfg.color || 0xfff0d6,
        transparent: true,
        opacity: cfg.opacity || .045,
        blending: T.AdditiveBlending,
        depthWrite: false,
        side: T.DoubleSide,
        toneMapped: false
      })
    );
    /* 默认圆锥尖端在局部 +y、底在 -y。绕 x 转 90° 后 +y 变 -z，
       再沿 z 平移半个长度，尖端就落在灯口、底面向 +z 张开。 */
    cone.rotation.x = Math.PI / 2;
    cone.position.z = len * .5;
    cone.userData.noPick = true;
    holder.add(cone);
    parent.add(holder);
    /* 记下基准不透明度：夜航时要把光锥调亮，白天要压到几乎看不见 */
    if (C.navCones) C.navCones.push({ cone: cone, base: cfg.opacity || .045 });
    return { holder: holder, cone: cone };
  }

  function addWindows(group, zPositions, y) {
    const dark = [];
    const lit = [];
    const dummy = new T.Object3D();
    zPositions.forEach(function (z, idx) {
      [1, -1].forEach(function (side) {
        const x = side * (sideX(z, y) + .027);
        const item = { x: x, y: y, z: z, ry: side * Math.PI / 2 };
        /* 亮窗比例：夜航时「客舱亮着灯」是整架飞机最像客机的一处细节。
           原来只有 1/19 亮，夜里看像「漏了几扇」；这里提到 1/5，
           再用一个不规则判据错开，避免出现等间距的规律。 */
        if ((idx * 7 + (side > 0 ? 3 : 0)) % 5 === 2) lit.push(item);
        else dark.push(item);
      });
    });
    [{ list: dark, mat: C.mats.windowDark }, { list: lit, mat: C.mats.windowLit }].forEach(function (entry) {
      if (!entry.list.length) return;
      const inst = new T.InstancedMesh(C.windowGeo, entry.mat, entry.list.length);
      entry.list.forEach(function (item, i) {
        dummy.position.set(item.x, item.y, item.z);
        dummy.rotation.set(0, item.ry, 0);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      });
      inst.instanceMatrix.needsUpdate = true;
      inst.castShadow = false;
      inst.receiveShadow = false;
      inst.userData.xrayFade = true;
      inst.userData.noShadow = true;
      inst.userData.noPick = true;
      inst.frustumCulled = true;
      group.add(inst);
    });
  }

  /* 检修口盖：一排贴花，位置避开门、窗与色带 */
  function addHatches(group, list) {
    list.forEach(function (h) {
      addCurvedDecal(group, C.tex.hatch, h[0], h[1], h[2], h[3], [1, -1], .85);
    });
  }

  function addAntenna(group, z, y, sx, sy, sz) {
    const geo = new T.BoxGeometry(sx, sy, sz);
    const mesh = new T.Mesh(geo, C.mats.darkMetal);
    mesh.position.set(0, y, z);
    mesh.rotation.x = -.16;
    mesh.castShadow = true;
    group.add(mesh);
  }

  /* ------------------------------------------------------------------ */
  /* Exterior fittings: blades, domes, sensors, drains                    */
  /* ------------------------------------------------------------------ */
  function topOf(z) { const p = profileAt(z); return p.cy + p.ry; }
  function bottomOf(z) { const p = profileAt(z); return p.cy - p.ry; }

  function fitTag(obj) {
    obj.castShadow = false;
    obj.receiveShadow = false;
    obj.userData.xrayFade = true;
    obj.userData.noShadow = true;
    obj.userData.noPick = true;
    return obj;
  }

  /* 刀形天线：一片竖起的薄翼，前缘后掠。dir = 1 朝上 / -1 朝下。
     形状建在局部 XY 平面（X = 机身轴向），挤出厚度在局部 Z，
     整体绕 Y 转 90° 后，X 变成 -Z（后掠朝机尾），Z 变成横向厚度。 */
  function addBladeAntenna(group, z, dir, rootChord, tipChord, height, sweep) {
    const r = rootChord * .5, t = tipChord * .5;
    const shape = new T.Shape();
    shape.moveTo(-r, 0);
    shape.lineTo(r, 0);
    shape.lineTo(t + sweep, height * dir);
    shape.lineTo(-t + sweep, height * dir);
    shape.closePath();
    const geo = new T.ExtrudeGeometry(shape, { depth: .026, bevelEnabled: false, curveSegments: 1 });
    geo.translate(0, 0, -.013);
    /* 刀形天线真机是随蒙皮一起喷漆的浅灰，用深色会在白蒙皮上读成一块黑斑 */
    const mesh = fitTag(new T.Mesh(geo, C.mats.antenna));
    mesh.rotation.y = Math.PI / 2;
    mesh.position.set(0, dir > 0 ? topOf(z) - .014 : bottomOf(z) + .014, z);
    group.add(mesh);

    const pad = fitTag(new T.Mesh(new T.BoxGeometry(.14, .028, rootChord * .78), C.mats.accessDark));
    pad.position.set(0, dir > 0 ? topOf(z) - .022 : bottomOf(z) + .022, z);
    group.add(pad);
    return mesh;
  }

  /* 卫通罩：压扁的半球 + 一圈底座。 */
  function addSatcomDome(group, z, radius, height) {
    const dome = fitTag(new T.Mesh(
      new T.SphereGeometry(radius, 22, 10, 0, TAU, 0, Math.PI * .5),
      C.mats.cowlShell
    ));
    dome.scale.y = height / radius;
    dome.position.set(0, topOf(z) - .008, z);
    group.add(dome);

    const ring = fitTag(new T.Mesh(new T.CylinderGeometry(radius * 1.02, radius * 1.08, .05, 22), C.mats.accessAlu));
    ring.position.set(0, topOf(z) - .03, z);
    group.add(ring);

    /* 罩体上的一道分缝，避免读成一个鸡蛋 */
    const seam = fitTag(new T.Mesh(new T.TorusGeometry(radius * .72, .008, 6, 24), C.mats.accessDark));
    seam.rotation.x = Math.PI / 2;
    seam.position.set(0, topOf(z) + height * .34, z);
    group.add(seam);
  }

  /* 小型平板天线（GPS / 卫星电视 / 应答机）：矮圆柱 + 方形底座 */
  function addFlatAntenna(group, z, dir, size, height, mat) {
    const plate = fitTag(new T.Mesh(new T.BoxGeometry(size, .03, size * 1.1), mat || C.mats.accessAlu));
    plate.position.set(0, dir > 0 ? topOf(z) - .012 : bottomOf(z) + .012, z);
    group.add(plate);
    const cap = fitTag(new T.Mesh(new T.CylinderGeometry(size * .42, size * .46, height, 16), C.mats.cowlShell));
    cap.position.set(0, dir > 0 ? topOf(z) + height * .5 - .016 : bottomOf(z) - height * .5 + .016, z);
    group.add(cap);
  }

  /* 静压孔：贴着蒙皮的一小块薄板，上面两个细孔。
     真机是齐平的，这里只做 6 mm 的薄板 + 两个深色小点，近看才不会像贴纸。 */
  function addStaticPort(group, side, z, y) {
    const plate = fitTag(new T.Mesh(new T.BoxGeometry(.008, .072, .135), C.mats.accessAlu));
    plate.position.set(side * (sideX(z, y) + .003), y, z);
    group.add(plate);
    [-.024, .024].forEach(function (dz) {
      const hole = fitTag(new T.Mesh(new T.CircleGeometry(.0085, 10), C.mats.black));
      hole.position.set(side * (sideX(z, y) + .0085), y, z + dz);
      hole.rotation.y = side * Math.PI / 2;
      group.add(hole);
    });
  }

  /* 迎角传感器（AoA vane）：法兰座 + 转轴 + 一片前伸的桨叶 + 尾端配重。
     之前是"底座 + 叶片 + 叶尖"三块分开摆，侧看出来是两个黑三角；
     现在桨叶做成一整片，轮廓连续，才读得出是"会转的叶片"。 */
  function addAoAVane(group, side, z, y) {
    const sx = sideX(z, y);
    const flange = fitTag(new T.Mesh(new T.CylinderGeometry(.056, .06, .02, 16), C.mats.accessAlu));
    flange.rotation.z = Math.PI / 2;
    flange.position.set(side * (sx + .008), y, z);
    group.add(flange);

    const shaft = fitTag(new T.Mesh(new T.CylinderGeometry(.026, .03, .07, 12), C.mats.accessDark));
    shaft.rotation.z = Math.PI / 2;
    shaft.position.set(side * (sx + .045), y, z);
    group.add(shaft);

    const vane = fitTag(new T.Mesh(new T.BoxGeometry(.014, .058, .2), C.mats.accessAlu));
    vane.position.set(side * (sx + .072), y + .006, z + .066);
    vane.rotation.x = -.1;
    group.add(vane);

    const weight = fitTag(new T.Mesh(new T.BoxGeometry(.018, .04, .05), C.mats.accessDark));
    weight.position.set(side * (sx + .072), y + .002, z - .046);
    weight.rotation.x = -.1;
    group.add(weight);
  }

  /* 总温探头（TAT）：一根前伸的细杆 + 头部。 */
  function addTATProbe(group, side, z, y) {
    const rod = fitTag(new T.Mesh(new T.CylinderGeometry(.014, .017, .17, 10), C.mats.chrome));
    rod.rotation.x = Math.PI / 2;
    rod.position.set(side * (sideX(z, y) + .035), y, z + .07);
    group.add(rod);
    const head = fitTag(new T.Mesh(new T.CylinderGeometry(.024, .02, .05, 10), C.mats.chrome));
    head.rotation.x = Math.PI / 2;
    head.position.set(side * (sideX(z, y) + .035), y, z + .155);
    group.add(head);
    const mount = fitTag(new T.Mesh(new T.BoxGeometry(.05, .06, .05), C.mats.accessDark));
    mount.position.set(side * (sideX(z, y) + .006), y, z + .005);
    group.add(mount);
  }

  /* 排水桅杆：机腹下几片朝后的薄鳍，真机上能看到一排。 */
  function addDrainMast(group, z, height) {
    const shape = new T.Shape();
    shape.moveTo(-.09, 0);
    shape.lineTo(.09, 0);
    shape.lineTo(.02, -height);
    shape.lineTo(-.05, -height * .92);
    shape.closePath();
    const geo = new T.ExtrudeGeometry(shape, { depth: .022, bevelEnabled: false, curveSegments: 1 });
    geo.translate(0, 0, -.011);
    const mesh = fitTag(new T.Mesh(geo, C.mats.bayRib));
    mesh.rotation.y = Math.PI / 2;
    mesh.position.set(0, bottomOf(z) - .004, z);
    group.add(mesh);
  }

  /* 单点加油口盖：机腹右侧翼根附近的一块方形口盖 + 三个小圆盖 */
  function addRefuelPanel(group, side, z, y) {
    const plate = fitTag(new T.Mesh(new T.BoxGeometry(.016, .42, .5), C.mats.accessAlu));
    plate.position.set(side * (sideX(z, y) + .005), y, z);
    group.add(plate);
    /* 口盖分缝 */
    const seam = fitTag(new T.Mesh(new T.BoxGeometry(.02, .3, .03), C.mats.accessDark));
    seam.position.set(side * (sideX(z, y) + .012), y + .05, z);
    group.add(seam);
    [[-.13, .12], [.13, .12], [.02, -.1]].forEach(function (o) {
      const cap = fitTag(new T.Mesh(new T.CylinderGeometry(.045, .045, .02, 14), C.mats.accessDark));
      cap.rotation.z = Math.PI / 2;
      cap.position.set(side * (sideX(z, y) + .018), y + o[1], z + o[0]);
      group.add(cap);
    });
  }

  /* ------------------------------------------------------------------ */
  /* Internal structure: frames / stringers / ribs / spars                */
  /* ------------------------------------------------------------------ */
  /* 一圈框：贴着蒙皮内侧的矩形截面环。insetOut 是外表面相对蒙皮的偏移
     （负值 = 往内），insetIn 是内表面；halfT 是框在 z 方向的半厚。 */
  function ringBandGeometry(z, insetOut, insetIn, halfT) {
    const radial = 44;
    const pos = [];
    const idx = [];
    const p = profileAt(z);
    for (let j = 0; j <= radial; j++) {
      const a = j / radial * TAU;
      const co = Math.cos(a), si = Math.sin(a);
      const xo = co * (p.rx + insetOut), yo = p.cy + si * (p.ry + insetOut);
      const xi = co * (p.rx + insetIn), yi = p.cy + si * (p.ry + insetIn);
      pos.push(xo, yo, z - halfT);
      pos.push(xo, yo, z + halfT);
      pos.push(xi, yi, z + halfT);
      pos.push(xi, yi, z - halfT);
    }
    for (let j = 0; j < radial; j++) {
      const a = j * 4, b = (j + 1) * 4;
      idx.push(a, b, a + 1, a + 1, b, b + 1);          // 外表面
      idx.push(a + 2, a + 3, b + 2, b + 2, a + 3, b + 3); // 内表面
      idx.push(a + 1, b + 1, a + 2, a + 2, b + 1, b + 2); // 前侧面
      idx.push(a + 3, a, b + 3, b + 3, a, b);           // 后侧面
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  /* 长桁：沿机身纵向贴在蒙皮内侧的窄条。一圈 count 根，切向宽 2*halfW。 */
  function stringerGeometry(z0, z1, count, offset, halfW) {
    const pos = [];
    const idx = [];
    const steps = Math.max(6, Math.round((z1 - z0) / .6));
    let base = 0;
    for (let k = 0; k < count; k++) {
      const a = (k + .5) / count * TAU;
      const co = Math.cos(a), si = Math.sin(a);
      const tx = -si, ty = co;
      for (let i = 0; i <= steps; i++) {
        const z = lerp(z0, z1, i / steps);
        const p = profileAt(z);
        const x = co * (p.rx + offset), y = p.cy + si * (p.ry + offset);
        pos.push(x + tx * halfW, y + ty * halfW, z);
        pos.push(x - tx * halfW, y - ty * halfW, z);
      }
      for (let i = 0; i < steps; i++) {
        const a0 = base + i * 2, b0 = base + (i + 1) * 2;
        idx.push(a0, b0, a0 + 1, a0 + 1, b0, b0 + 1);
      }
      base += (steps + 1) * 2;
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  const FRAME_PITCH = .53;

  function addFuselageStructure(group, z0, z1) {
    const struct = new T.Group();
    struct.name = 'structure';
    /* 框：每 0.53 m 一道（A320 的框距量级），离蒙皮 28 mm、向内深 95 mm */
    const mat = new T.MeshStandardMaterial({
      color: 0x8d9a9e, metalness: .45, roughness: .58, side: T.DoubleSide
    });
    const i0 = Math.ceil(z0 / FRAME_PITCH), i1 = Math.floor(z1 / FRAME_PITCH);
    for (let i = i0; i <= i1; i++) {
      const z = i * FRAME_PITCH;
      if (z < z0 + .22 || z > z1 - .22) continue;
      struct.add(new T.Mesh(ringBandGeometry(z, -.028, -.125, .026), mat));
    }
    /* 长桁：24 根，离蒙皮 34 mm，宽 52 mm */
    const strMat = new T.MeshStandardMaterial({
      color: 0x9aa6aa, metalness: .4, roughness: .62, side: T.DoubleSide
    });
    struct.add(new T.Mesh(stringerGeometry(z0 + .3, z1 - .3, 24, -.034, .026), strMat));

    struct.visible = false;
    struct.userData.isStructure = true;
    group.add(struct);
    C.structures.push(struct);
    return struct;
  }

  /* 翼肋：在站位 s 处取翼型的闭合剖面（前缘到 80% 弦的后梁），
     向内偏 20 mm 后沿展向挤出薄板。 */
  function wingRibGeometry(side, s, thick, inset) {
    const M = 14;
    const off = inset == null ? .022 : inset;
    const pts = [];
    for (let j = 0; j <= M; j++) {
      const u = WING.boxU * .5 * (1 - Math.cos(Math.PI * j / M));
      pts.push(wingSurfacePoint(side, s, u, true, -off));
    }
    for (let j = M - 1; j >= 1; j--) {
      const u = WING.boxU * .5 * (1 - Math.cos(Math.PI * j / M));
      pts.push(wingSurfacePoint(side, s, u, false, off));
    }
    const n = pts.length;
    const pos = [];
    const idx = [];
    const hx = thick * .5;
    pts.forEach(function (p) { pos.push(p.x - hx, p.y, p.z); });
    pts.forEach(function (p) { pos.push(p.x + hx, p.y, p.z); });
    for (let i = 0; i < n; i++) {
      const jn = (i + 1) % n;
      const a = i, b = jn, c = n + i, d = n + jn;
      idx.push(a, b, c, b, d, c);
    }
    /* 两侧端面各做一圈扇形封口 */
    const cx0 = pts.reduce(function (a, p) { return a + p.x; }, 0) / n - hx;
    const cy0 = pts.reduce(function (a, p) { return a + p.y; }, 0) / n;
    const cz0 = pts.reduce(function (a, p) { return a + p.z; }, 0) / n;
    const base0 = pos.length / 3;
    pos.push(cx0, cy0, cz0);
    pts.forEach(function (p) { pos.push(p.x - hx, p.y, p.z); });
    for (let i = 0; i < n; i++) idx.push(base0, base0 + 1 + ((i + 1) % n), base0 + 1 + i);
    const base1 = pos.length / 3;
    pos.push(cx0 + thick, cy0, cz0);
    pts.forEach(function (p) { pos.push(p.x + hx, p.y, p.z); });
    for (let i = 0; i < n; i++) idx.push(base1, base1 + 1 + i, base1 + 1 + ((i + 1) % n));

    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  /* 翼梁：沿展向的一条竖直薄板，连接 u 处的上、下翼面。 */
  function sparGeometry(side, u, off) {
    const pos = [];
    const idx = [];
    const N = 18;
    for (let i = 0; i <= N; i++) {
      const s = i / N;
      const pu = wingSurfacePoint(side, s, u, true, -off);
      const pl = wingSurfacePoint(side, s, u, false, off);
      pos.push(pu.x, pu.y, pu.z);
      pos.push(pl.x, pl.y, pl.z);
    }
    for (let i = 0; i < N; i++) {
      const a = i * 2, b = a + 2;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  function addWingStructure(group, side) {
    const struct = new T.Group();
    struct.name = 'wingStructure';
    const ribMat = new T.MeshStandardMaterial({
      color: 0x8b989c, metalness: .42, roughness: .6, side: T.DoubleSide
    });
    /* 翼肋每 ~0.62 m 一片（半翼展 15.3 m → 24 片），根部两片加密 */
    const count = 24;
    for (let i = 1; i < count; i++) {
      const s = i / count;
      struct.add(new T.Mesh(wingRibGeometry(side, s, .018), ribMat));
    }
    const sparMat = new T.MeshStandardMaterial({
      color: 0x76848a, metalness: .55, roughness: .5, side: T.DoubleSide
    });
    struct.add(new T.Mesh(sparGeometry(side, .16, .04), sparMat));
    struct.add(new T.Mesh(sparGeometry(side, .70, .04), sparMat));
    /* 上下壁板的几根纵向加强条 */
    const strMat = new T.MeshStandardMaterial({
      color: 0x97a3a7, metalness: .4, roughness: .62, side: T.DoubleSide
    });
    [.30, .46, .58].forEach(function (u) {
      struct.add(new T.Mesh(sparGeometry(side, u, .012), strMat));
    });

    struct.visible = false;
    struct.userData.isStructure = true;
    group.add(struct);
    C.structures.push(struct);
    return struct;
  }


  function fuselageGroup(id, z0, z1, options) {
    options = options || {};
    const group = new T.Group();
    group.name = id;
    /* 起落架舱开口可能横跨两个机身段（前起落架舱跨 fuselage-center / -front），
       按段裁剪后再把同一份开口传给腹部色带，否则色带会把洞盖住。 */
    const cuts = [];
    [NOSE_BAY].forEach(function (b) {
      if (b.z1 > z0 + .05 && b.z0 < z1 - .05) {
        cuts.push({ z0: Math.max(z0, b.z0), z1: Math.min(z1, b.z1), a0: b.a0, a1: b.a1 });
      }
    });
    const shell = new T.Mesh(makeShellGeometry(z0, z1, cuts), options.nose ? C.mats.skinNose : C.mats.skin);
    shell.castShadow = true;
    shell.receiveShadow = true;
    shell.userData.xrayFade = true;
    shell.userData.isShell = true;
    group.add(shell);

    // Recessed bulkheads close the tube only once the airframe is opened; when
    // assembled they sit behind the shell and never read as exterior discs.
    addRecessedBulkhead(group, z0 + .26);
    addRecessedBulkhead(group, z1 - .26);
    /* 涂装色带不要一直拉到尾锥末端：末端半径只剩十几厘米，
       0.012 的外偏移在那里会变成一圈明显的深色"箍"。 */
    const zDeco = options.decoFrom != null ? Math.max(z0, options.decoFrom) : z0;
    addBellyBand(group, zDeco, z1, cuts);
    addSideStripe(group, zDeco, z1);
    group.add(makeSeamRing(z0, 0x203641, .45));
    group.add(makeSeamRing(z1, 0x203641, .45));

    if (options.front) {
      addCockpitGlazing(group);
      addOperableDoor(group, DOOR_BY_ID['pax-fwd-l']);
      addOperableDoor(group, DOOR_BY_ID['pax-fwd-r']);
      addWindows(group, [10.5, 11.25], 5.03);
      addSideDecal(group, C.tex.noseMark, 15.1, 4.2, 1.25, .28, [1, -1], .8);
      /* 机头两侧的传感器组：静压孔、迎角叶片、总温探头 */
      addHatches(group, [[13.02, 5.52, .58, .46]]);
      [1, -1].forEach(function (side) {
        addStaticPort(group, side, 15.75, 4.92);
        addStaticPort(group, side, 15.42, 4.92);
        addAoAVane(group, side, 16.12, 4.58);
        addTATProbe(group, side, 15.18, 5.42);
      });
      /* 前机身上方的 VHF 与 GPS */
      addBladeAntenna(group, 13.55, 1, .34, .17, .3, -.16);
      addFlatAntenna(group, 14.65, 1, .17, .05);
    }
    if (options.center) {
      const exits = [1.55, -1.35];
      const zs = [];
      for (let z = 9.2; z > -7.5; z -= .64) {
        let blocked = false;
        exits.forEach(function (ez) { if (Math.abs(z - ez) < .5) blocked = true; });
        if (!blocked) zs.push(z);
      }
      addWindows(group, zs, 5.03);
      addDoor(group, C.tex.doorExit, 1.55, 5.03, .62, .98, [1, -1], 'exit');
      addDoor(group, C.tex.doorExit, -1.35, 5.03, .62, .98, [1, -1], 'exit');
      addOperableDoor(group, DOOR_BY_ID['cargo-fwd']);
      addSideDecal(group, C.tex.a320, 6.7, 5.69, 4.55, .56, [1, -1], 1);
      addSideDecal(group, C.tex.airframe, -4.6, 5.64, 3.25, .32, [1, -1], .96);
      addAntenna(group, 3.2, 6.44, .035, .15, .44);
      addAntenna(group, -4.2, 6.45, .025, .1, .3);
      addHatches(group, [[9.65, 5.55, .55, .44], [-7.1, 5.58, .6, .48], [-5.9, 3.95, .48, .38]]);
      // underbody VHF blade
      const vhf = new T.Mesh(new T.BoxGeometry(.035, .19, .34), C.mats.darkMetal);
      vhf.position.set(0, 2.24, 4.2);
      vhf.rotation.x = .32;
      vhf.castShadow = false;
      group.add(vhf);
      /* 顶部卫通罩 + GPS 平板 */
      addSatcomDome(group, 5.55, .33, .2);
      addFlatAntenna(group, 8.65, 1, .16, .045);
      /* 机腹：VHF 刀形、应答机平板、两根排水桅杆 */
      addBladeAntenna(group, 6.6, -1, .3, .15, .26, .14);
      addFlatAntenna(group, -2.4, -1, .14, .04, C.mats.accessDark);
      addDrainMast(group, 1.45, .17);
      addDrainMast(group, -5.4, .15);
      /* 右侧翼根下方的单点加油口盖 */
      addRefuelPanel(group, 1, -.4, 3.62);
    }
    if (options.aft) {
      addWindows(group, [-8.25, -8.95, -9.65, -10.35, -11.05], 5.04);
      addOperableDoor(group, DOOR_BY_ID['pax-aft-l']);
      addOperableDoor(group, DOOR_BY_ID['pax-aft-r']);
      addOperableDoor(group, DOOR_BY_ID['cargo-aft']);
      addSideDecal(group, C.tex.registration, -10.15, 4.65, 1.2, .24, [1, -1], .92);
      addAntenna(group, -9.1, 6.0, .028, .1, .32);
      /* 后机身上方的 ELT 刀形天线与机腹的 ATC 平板 */
      addBladeAntenna(group, -9.55, 1, .26, .13, .24, -.1);
      addFlatAntenna(group, -10.6, -1, .13, .038, C.mats.accessDark);
      addHatches(group, [[-13.5, 5.66, .52, .42], [-9.8, 3.98, .46, .36]]);
    }
    if (options.radome) {
      // pitot probes and AoA vane hints
      [1, -1].forEach(function (side) {
        const probe = new T.Mesh(new T.CylinderGeometry(.022, .03, .42, 8), C.mats.metal);
        probe.rotation.x = Math.PI / 2;
        probe.position.set(side * .62, 4.14, 17.38);
        probe.castShadow = true;
        group.add(probe);
        const base = new T.Mesh(new T.BoxGeometry(.12, .08, .2), C.mats.darkMetal);
        base.position.set(side * .62, 4.14, 17.12);
        group.add(base);
      });
      const mark = new T.Mesh(new T.RingGeometry(.16, .19, 20), C.mats.coral);
      mark.position.set(0, 4.58, 18.57);
      mark.rotation.x = Math.PI / 2;
      group.add(mark);
    }
    if (options.apu) {
      /* 尾锥末端在 z0（更靠近机尾）。原来把 APU 喷口挂在 z1 一侧，
         整根排气管埋进了机身里，尾锥末端只剩一个 φ30 的小孔能看到机体内部。
         现在收成：末端一个小环 + 向内收的浅锥形喷口，全部在末端平面以内。 */
      const p = profileAt(z0);
      const zTip = z0;
      const lipR = .092;
      const lip = new T.Mesh(new T.RingGeometry(lipR, p.rx + .002, 26, 1), C.mats.exhaust);
      lip.position.set(0, p.cy, zTip + .002);
      lip.userData.xrayFade = true;
      group.add(lip);

      const nozzle = new T.Mesh(new T.ConeGeometry(lipR, .26, 26, 1, true), C.mats.bayInterior);
      nozzle.rotation.x = Math.PI / 2;
      nozzle.position.set(0, p.cy, zTip + .132);
      nozzle.userData.xrayFade = true;
      group.add(nozzle);

      const back = new T.Mesh(new T.CircleGeometry(.016, 16), C.mats.black);
      back.position.set(0, p.cy, zTip + .258);
      back.rotation.y = Math.PI;
      group.add(back);

      addSideDecal(group, C.tex.registration, -17.2, 5.1, .9, .17, [1, -1], .45);
      addSeamGroupLine(group, z1 - 1.0);
    }
    if (options.front || options.center || options.aft) {
      addFuselageStructure(group, z0, z1);
    }
    registerPart(id, group);
    return group;
  }

  function addSeamGroupLine(group, z) {
    const p = profileAt(z);
    const pts = [];
    for (let j = 0; j <= 48; j++) {
      const a = j / 48 * TAU;
      pts.push(new T.Vector3(Math.cos(a) * (p.rx + .02), p.cy + Math.sin(a) * (p.ry + .02), z));
    }
    const line = new T.Line(new T.BufferGeometry().setFromPoints(pts), new T.LineBasicMaterial({ color: 0x38505a, transparent: true, opacity: .4 }));
    line.userData.xrayFade = true;
    group.add(line);
  }

  /* 一块驾驶舱玻璃 = 窗框 + 玻璃，两层都是贴着椭圆走的"带"。
     框做成比玻璃大一圈的整片、贴在 20 mm，玻璃压在 28 mm：
     露在玻璃外的那一圈才是窗框。反过来（框在外、玻璃在内）会让整片框
     把玻璃完全盖住 —— 框是实心面，不是环。 */
  function cockpitPane(group, z0, z1, deg0, deg1) {
    const frame = new T.Mesh(
      makeBandGeometry(z0 - .07, z1 + .07, (deg0 - 1.9) * DEG, (deg1 + 1.9) * DEG, .044),
      C.mats.glassFrame);
    frame.castShadow = false;
    frame.userData.xrayFade = true;
    frame.userData.noShadow = true;
    group.add(frame);

    const glass = new T.Mesh(makeBandGeometry(z0, z1, deg0 * DEG, deg1 * DEG, .056), C.mats.glass);
    glass.castShadow = false;
    glass.receiveShadow = false;
    glass.userData.xrayFade = true;
    glass.userData.noShadow = true;
    group.add(glass);
  }

  /* 驾驶舱透明件按 A320 的真实分块：
     2 块前风挡（中央立柱分开）+ 2 块滑动窗 + 2 块固定侧窗 = 6 块。
     滑动/固定窗不是贴平面，而是顺着肩部弧面往两侧包过去，
     所以前风挡和侧窗在平面上自然拼成一个 L 形的玻璃轮廓。 */
  function addCockpitGlazing(group) {
    cockpitPane(group, 15.12, 16.00, 52.0, 88.4);   // 前风挡 · 左
    cockpitPane(group, 15.12, 16.00, 91.6, 128.0);  // 前风挡 · 右
    [1, -1].forEach(function (side) {
      const a0 = side > 0 ? 30.0 : 128.0;
      const a1 = side > 0 ? 52.0 : 150.0;
      cockpitPane(group, 14.52, 15.46, a0, a1);              // 滑动窗
      cockpitPane(group, 13.62, 14.42, a0 + 3.4, a1 - 1.6);  // 固定侧窗
    });
    /* 风挡雨刷：真机停在各自风挡的"下缘"（这里是 54° 那条角度边），
       刷臂顺着机身轴线朝前放平。臂必须按肩部弧面抬高一点，否则整根扎进玻璃。 */
    [1, -1].forEach(function (side) {
      const deg = side > 0 ? 54.5 : 125.5;
      const p = profileAt(15.45);
      const ax = Math.cos(deg * DEG) * p.rx;
      const ay = p.cy + Math.sin(deg * DEG) * p.ry;
      const x = side * Math.abs(ax);

      const pivot = new T.Mesh(new T.CylinderGeometry(.022, .028, .045, 10), C.mats.accessDark);
      pivot.position.set(x, ay + .035, 15.20);
      pivot.rotation.x = Math.PI / 2;
      pivot.userData.xrayFade = true;
      pivot.userData.noShadow = true;
      group.add(pivot);

      const arm = new T.Mesh(new T.BoxGeometry(.016, .016, .46), C.mats.darkMetal);
      arm.position.set(x, ay + .048, 15.43);
      arm.userData.xrayFade = true;
      arm.userData.noShadow = true;
      group.add(arm);

      const blade = new T.Mesh(new T.BoxGeometry(.014, .012, .46), C.mats.black);
      blade.position.set(x - side * .004, ay + .064, 15.42);
      blade.userData.xrayFade = true;
      blade.userData.noShadow = true;
      group.add(blade);
    });
  }

  /* ------------------------------------------------------------------ */
  /* Registration / assembly helpers                                     */
  /* ------------------------------------------------------------------ */
  function registerPart(id, group) {
    const data = C.dataById[id];
    group.userData.partId = id;
    group.userData.data = data;
    group.userData.explode = new T.Vector3(data.explode[0], data.explode[1], data.explode[2]);
    group.userData.basePosition = group.position.clone();
    const mats = [];
    group.traverse(function (obj) {
      if (!obj.isMesh && !obj.isInstancedMesh && !obj.isLine) return;
      obj.userData.partId = id;
      if (obj.material) {
        const clone = function (m) {
          const c = m.clone();
          if (c.emissive) {
            c.userData.baseEmissive = c.emissive.clone();
            c.userData.baseEmissiveIntensity = c.emissiveIntensity;
          }
          return c;
        };
        obj.material = Array.isArray(obj.material) ? obj.material.map(clone) : clone(obj.material);
        (Array.isArray(obj.material) ? obj.material : [obj.material]).forEach(function (m) {
          if (mats.indexOf(m) === -1) mats.push(m);
        });
      }
      if (obj.isMesh || obj.isInstancedMesh) {
        obj.castShadow = !obj.userData.noShadow;
        obj.receiveShadow = !obj.userData.noShadow && (!obj.userData.xrayFade || obj.userData.receiveShade === true);
        if (!obj.userData.noPick) C.pickables.push(obj);
      }
      if (obj.isLine) obj.userData.noShadow = true;
    });
    C.parts[id] = {
      id: id,
      group: group,
      data: data,
      materials: mats,
      box: new T.Box3().setFromObject(group)
    };
    C.root.add(group);
    return group;
  }

  function setExploded() {
    // called by the app for every frame; no-op here, kept for model API symmetry
  }

  /* ------------------------------------------------------------------ */
  /* Wings / winglets                                                    */
  /* ------------------------------------------------------------------ */
  const WING = {
    rootX: 1.72,
    tipX: 16.98,
    rootY: 3.02,
    tipY: 4.18,
    rootLE: -.55,
    tipLE: -8.45,
    rootChord: 6.35,
    tipChord: 1.34,
    boxU: .80,
    /* 站数 / 翼型点数是机翼表面光滑度的上限。20×14 时后缘附近一个站位
       就有 0.3 m 展向台阶，掠射光下一眼能看到折面；26×18 把台阶压到
       0.2 m 以下，代价只是每个机翼多 400 个顶点。 */
    stations: 26,
    foils: 18
  };

  function airfoilThickness(u, tc) {
    return 5 * tc * (0.2969 * Math.sqrt(u) - 0.1260 * u - 0.3516 * u * u + 0.2843 * u * u * u - 0.1015 * u * u * u * u);
  }

  function wingStation(side, s) {
    s = clamp(s, 0, 1);
    return {
      x: side * lerp(WING.rootX, WING.tipX, s),
      y: lerp(WING.rootY, WING.tipY, s),
      le: lerp(WING.rootLE, WING.tipLE, s),
      chord: lerp(WING.rootChord, WING.tipChord, s),
      tc: lerp(.142, .105, s),
      camber: lerp(.014, .006, s),
      s: s
    };
  }

  function wingSurfacePoint(side, s, u, upper, offset) {
    const st = wingStation(side, s);
    const yc = st.camber * 4 * u * (1 - u) * st.chord;
    const yt = airfoilThickness(u, st.tc) * st.chord;
    return new T.Vector3(
      st.x,
      st.y + yc + (upper ? 1 : -1) * yt + (offset || 0),
      st.le - u * st.chord
    );
  }

  /* 前缘缝翼：真机前 15% 弦长本身就是可动件，收起时与主翼前缘完全贴合成一体，
     展开时绕后缘轴下偏 27° 并沿滑轨前伸 —— 主翼前缘因此裸露出来，形成 SLAT GAP。
     几何直接复用主翼翼型（u 0 → .148），外扩 4 mm 让缝翼“包”住主翼，避免共面闪烁。 */
  const SLAT = {
    backU: .148,     // 缝翼后缘 = 铰链线 = 与主翼的分缝位置
    off: .004,
    max: 27,
    reach: .14,      // 展开时前伸量（m）
    // 每侧 5 段，段间留 12 mm 缝隙（与真机缝翼分块一致）
    spans: [[.072, .224], [.236, .390], [.402, .556], [.568, .722], [.734, .862]]
  };

  function buildWingMesh(side, material, uMax) {
    const uEnd = uMax === undefined ? 1 : uMax;
    const positions = [];
    const uvs = [];
    const indices = [];
    const ringSize = WING.foils * 2;
    const stations = WING.stations;
    const M = WING.foils;
    for (let i = 0; i < stations; i++) {
      const s = i / (stations - 1);
      const st = wingStation(side, s);
      const ring = [];
      // upper: LE -> TE
      for (let j = 0; j <= M; j++) {
        const u = uEnd * .5 * (1 - Math.cos(Math.PI * j / M));
        ring.push(wingSurfacePoint(side, s, u, true, 0));
      }
      // lower: TE-1 -> LE+1 (avoid duplicate TE / LE)
      for (let j = M - 1; j >= 1; j--) {
        const u = uEnd * .5 * (1 - Math.cos(Math.PI * j / M));
        ring.push(wingSurfacePoint(side, s, u, false, 0));
      }
      for (let j = 0; j < ring.length; j++) {
        positions.push(ring[j].x, ring[j].y, ring[j].z);
        uvs.push(j / ring.length, s);
      }
    }
    for (let i = 0; i < stations - 1; i++) {
      for (let j = 0; j < ringSize; j++) {
        const jn = (j + 1) % ringSize;
        const a = i * ringSize + j;
        const b = i * ringSize + jn;
        const c = (i + 1) * ringSize + j;
        const d = (i + 1) * ringSize + jn;
        if (side > 0) indices.push(a, c, b, b, c, d);
        else indices.push(a, b, c, b, d, c);
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  function wingCap(side, s, material, uMax) {
    const uEnd = uMax === undefined ? 1 : uMax;
    const st = wingStation(side, s);
    const M = WING.foils;
    const pts = [];
    for (let j = 0; j <= M; j++) {
      const u = uEnd * .5 * (1 - Math.cos(Math.PI * j / M));
      pts.push(wingSurfacePoint(side, s, u, true, 0));
    }
    for (let j = M - 1; j >= 1; j--) {
      const u = uEnd * .5 * (1 - Math.cos(Math.PI * j / M));
      pts.push(wingSurfacePoint(side, s, u, false, 0));
    }
    const center = pts.reduce(function (acc, p) { return acc.add(p); }, new T.Vector3()).multiplyScalar(1 / pts.length);
    const positions = [center.x, center.y, center.z];
    pts.forEach(function (p) { positions.push(p.x, p.y, p.z); });
    const idx = [];
    for (let i = 0; i < pts.length; i++) idx.push(0, 1 + i, 1 + ((i + 1) % pts.length));
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return new T.Mesh(geo, material);
  }

  function makeWingPanelGeometry(side, s0, s1, u0, u1, upper, offset) {
    const rows = 6, cols = 4;
    const pos = [];
    const idx = [];
    for (let i = 0; i <= rows; i++) {
      const s = lerp(s0, s1, i / rows);
      for (let j = 0; j <= cols; j++) {
        const u = lerp(u0, u1, j / cols);
        const p = wingSurfacePoint(side, s, u, upper, offset);
        pos.push(p.x, p.y, p.z);
      }
    }
    for (let i = 0; i < rows; i++) {
      for (let j = 0; j < cols; j++) {
        const a = i * (cols + 1) + j;
        const b = a + 1;
        const c = a + cols + 1;
        const d = c + 1;
        if (side > 0) idx.push(a, c, b, b, c, d);
        else idx.push(a, b, c, b, d, c);
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  /* ------------------------------------------------------------------ */
  /* Hinged control surfaces                                             */
  /* ------------------------------------------------------------------ */
  // Closed shell over a (span, chord) patch of an airfoil surface,
  // with both spanwise ends capped.
  function buildSurfaceShell(point, side, s0, s1, u0, u1, off, rows, cols) {
    const positions = [];
    const uvs = [];
    const indices = [];
    const ringCount = (cols + 1) + cols;
    const ringAt = function (s) {
      const out = [];
      for (let j = 0; j <= cols; j++) out.push(point(side, s, lerp(u0, u1, j / cols), true, off));
      for (let j = cols - 1; j >= 0; j--) out.push(point(side, s, lerp(u0, u1, j / cols), false, -off));
      return out;
    };
    for (let i = 0; i <= rows; i++) {
      const ring = ringAt(lerp(s0, s1, i / rows));
      for (let j = 0; j < ring.length; j++) {
        positions.push(ring[j].x, ring[j].y, ring[j].z);
        uvs.push(j / ring.length, i / rows);
      }
    }
    for (let i = 0; i < rows; i++) {
      for (let j = 0; j < ringCount; j++) {
        const jn = (j + 1) % ringCount;
        const a = i * ringCount + j;
        const b = i * ringCount + jn;
        const c = (i + 1) * ringCount + j;
        const d = (i + 1) * ringCount + jn;
        if (side > 0) indices.push(a, c, b, b, c, d);
        else indices.push(a, b, c, b, d, c);
      }
    }
    const spanDir = new T.Vector3().subVectors(point(side, s1, u0, true, 0), point(side, s0, u0, true, 0)).normalize();
    [s0, s1].forEach(function (s, ci) {
      const ring = ringAt(s);
      const base = positions.length / 3;
      const centre = new T.Vector3();
      ring.forEach(function (p) { centre.add(p); });
      centre.multiplyScalar(1 / ring.length);
      positions.push(centre.x, centre.y, centre.z);
      uvs.push(.5, .5);
      ring.forEach(function (p) { positions.push(p.x, p.y, p.z); uvs.push(.5, .5); });
      const outward = ci === 0 ? spanDir.clone().negate() : spanDir.clone();
      const n = new T.Vector3().subVectors(ring[1], ring[0])
        .cross(new T.Vector3().subVectors(ring[2], ring[0]));
      const flip = n.dot(outward) < 0;
      for (let j = 0; j < ring.length; j++) {
        const a = base + 1 + j;
        const b = base + 1 + ((j + 1) % ring.length);
        if (flip) indices.push(base, b, a);
        else indices.push(base, a, b);
      }
    });
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  // Pivot whose local X axis is the hinge line; returns the animated child group.
  // cfg.hingeU 让铰链线偏离几何起始 u（前缘缝翼的铰链在后缘，几何仍按 u 递增采样）。
  function addHingedSurface(parent, cfg) {
    const point = cfg.point;
    const side = cfg.side;
    const hingeU = cfg.hingeU === undefined ? cfg.u0 : cfg.hingeU;
    const A = point(side, cfg.s0, hingeU, true, 0);
    const B = point(side, cfg.s1, hingeU, true, 0);
    const dir = new T.Vector3().subVectors(B, A).normalize();
    const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(1, 0, 0), dir);
    const inv = q.clone().invert();
    /* 弦向后方向：u0（前）→ u1（后）。Fowler 襟翼沿它后移，缝翼反向伸出。 */
    const sMid = (cfg.s0 + cfg.s1) * .5;
    const slideDirLocal = point(side, sMid, cfg.u1, true, 0)
      .sub(point(side, sMid, cfg.u0, true, 0))
      .applyQuaternion(inv)
      .normalize();
    const geo = buildSurfaceShell(point, side, cfg.s0, cfg.s1, cfg.u0, cfg.u1,
      cfg.off === undefined ? 0 : cfg.off, cfg.rows || 8, cfg.cols || 4);
    const pos = geo.attributes.position;
    const v = new T.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).sub(A).applyQuaternion(inv);
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    geo.computeBoundingSphere();

    const pivot = new T.Group();
    pivot.position.copy(A);
    pivot.quaternion.copy(q);
    const hinge = new T.Group();
    pivot.add(hinge);
    const mesh = new T.Mesh(geo, cfg.material || C.mats.panel);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.xrayFade = true;
    hinge.add(mesh);
    parent.add(pivot);

    // decide which rotation sign moves the trailing edge the intended way
    const mid = new T.Vector3().lerpVectors(
      point(side, cfg.s0, 1, true, 0), point(side, cfg.s1, 1, true, 0), .5);
    const local = mid.clone().sub(A).applyQuaternion(inv);
    const probe = local.clone()
      .applyQuaternion(new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), .25))
      .applyQuaternion(q).add(A);
    const want = cfg.want || new T.Vector3(0, -1, 0);
    const sign = probe.sub(mid).dot(want) >= 0 ? 1 : -1;

    const entry = {
      kind: cfg.kind, side: cfg.side > 0 ? 'right' : 'left', sideNum: cfg.side,
      pivot: pivot, hinge: hinge, mesh: mesh,
      sign: sign, max: cfg.max || 25,
      // 弦向后方向（pivot 局部坐标）：Fowler 襟翼沿它后退，缝翼沿它反向伸出
      slideDir: slideDirLocal
    };
    mesh.userData.controlSurface = cfg.kind;
    if (!cfg.static) C.controls.push(entry);
    return entry;
  }

  function addWingControlSurfaces(group, side) {
    const boxU = WING.boxU;
    const pt = wingSurfacePoint;
    const seamMat = new T.LineBasicMaterial({ color: 0x2f4650, transparent: true, opacity: .5 });

    // hinge line along the rear spar
    const hinge = [];
    for (let i = 0; i <= 30; i++) {
      hinge.push(wingSurfacePoint(side, lerp(.05, .985, i / 30), boxU + .004, true, .012));
    }
    group.add(new T.Line(new T.BufferGeometry().setFromPoints(hinge), seamMat));

    // aileron + inboard / outboard flaps
    addHingedSurface(group, {
      point: pt, side: side, s0: .828, s1: .958, u0: boxU + .006, u1: .995,
      off: .004, kind: 'aileron', max: 22, rows: 8, cols: 5, material: C.mats.control, part: 'wing'
    });
    addHingedSurface(group, {
      point: pt, side: side, s0: .058, s1: .532, u0: boxU + .006, u1: .995,
      off: .004, kind: 'flap', max: 35, rows: 12, cols: 6, material: C.mats.control, part: 'wing'
    });
    addHingedSurface(group, {
      point: pt, side: side, s0: .552, s1: .802, u0: boxU + .006, u1: .995,
      off: .004, kind: 'flap', max: 35, rows: 10, cols: 6, material: C.mats.control, part: 'wing'
    });

    // fixed shrouds: aileron/flap junction + winglet root
    [[.802, .830], [.958, .998]].forEach(function (fill) {
      const geo = buildSurfaceShell(pt, side, fill[0], fill[1], boxU + .004, .996, .004, 2, 4);
      const mesh = new T.Mesh(geo, C.mats.panel);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData.xrayFade = true;
      group.add(mesh);
    });

    // spoilers (upper surface only), hinged at their forward edge
    [[.12, .27], [.29, .43], [.45, .57]].forEach(function (span) {
      addHingedSurface(group, {
        point: pt, side: side, s0: span[0], s1: span[1], u0: .60, u1: .745,
        off: .014, kind: 'spoiler', max: 45, rows: 4, cols: 3,
        material: C.mats.panel, want: new T.Vector3(0, 1, 0), part: 'wing'
      });
    });

    // ---- 前缘缝翼：5 段，绕后缘铰链下偏 + 前伸 ----
    SLAT.spans.forEach(function (seg) {
      addHingedSurface(group, {
        point: pt, side: side, s0: seg[0], s1: seg[1],
        u0: 0, u1: SLAT.backU, hingeU: SLAT.backU,
        off: SLAT.off, kind: 'slat', max: SLAT.max,
        rows: 6, cols: 6, material: C.mats.slat, part: 'wing'
      });
    });

    // ---- 襟翼滑轨：3 条整流罩 + 内部滑轨梁 + 滚轮排 ----
    // 襟翼收起时梁被襟翼盖住；襟翼沿 Fowler 轨迹后退后，滑轨与滚轮露出。
    // 整流罩与滑轨长度按当地弦长等比缩放，外翼段不会出现"长炮管"。
    const TRACKS = [.27, .56, .80];
    TRACKS.forEach(function (ss) {
      const st = wingStation(side, ss);
      const ch = st.chord;
      const k = clamp(ch / 5.0, .34, 1);       // 相对当地弦长的缩放
      const track = new T.Group();
      // 局部坐标系：x 沿展向为 0，y 相对翼弦线，z 就是机身 z
      // st.x 已经带过 side（wingStation 里 side * lerp），这里再乘一次会把左翼的
      // 三个滑轨整流罩全部画到右翼位置上去 —— 左翼从此没有襟翼滑轨罩。
      track.position.set(st.x, st.y, 0);
      const te = st.le - ch;
      const podR = .145 * (0.72 + .28 * k);

      /* 整流罩：前段圆头胶囊 + 后段收尖，吊在后缘下方（真机 3 个，与滑轨一一对应） */
      const pod = new T.Mesh(new T.CapsuleGeometry(podR, 1.05 * k, 5, 12), C.mats.shell);
      pod.rotation.x = Math.PI / 2;
      pod.position.set(0, -.21 * k - .04, te + .38 * k);
      pod.castShadow = true;
      pod.receiveShadow = true;
      track.add(pod);
      const taper = new T.Mesh(new T.ConeGeometry(podR, .52 * k, 12), C.mats.shell);
      taper.rotation.x = -Math.PI / 2;
      taper.position.set(0, -.21 * k - .04, te - .42 * k);
      taper.castShadow = true;
      track.add(taper);

      /* 滑轨梁：沿弦向的工字梁，从翼下一直伸到后缘之外 */
      const railA = new T.Vector3(0, -.27 * k - .04, st.le - .72 * ch);
      const railB = new T.Vector3(0, -.16 * k - .04, te - .60 * k);
      const rail = tubeBetween(railA, railB, .050 * (0.7 + .3 * k), C.mats.gearSteel);
      track.add(rail);
      const railTop = tubeBetween(
        new T.Vector3(side * .042, railA.y + .040, railA.z),
        new T.Vector3(side * .042, railB.y + .040, railB.z), .020, C.mats.darkMetal);
      const railBot = tubeBetween(
        new T.Vector3(-side * .042, railA.y - .040, railA.z),
        new T.Vector3(-side * .042, railB.y - .040, railB.z), .020, C.mats.darkMetal);
      track.add(railTop);
      track.add(railBot);
      /* 梁末端的挡块（限制襟翼行程） */
      const stop = new T.Mesh(new T.BoxGeometry(.13, .11, .07), C.mats.gearAnodized);
      stop.position.set(0, railB.y + .01, railB.z + .04);
      track.add(stop);

      /* 滚轮：4 组，骑在梁上，襟翼后退时从整流罩里一路露出来 */
      for (let i = 0; i < 4; i++) {
        const f = .06 + i * .26;
        const p = railA.clone().lerp(railB, f);
        const roller = new T.Mesh(new T.CylinderGeometry(.046, .046, .024, 12), C.mats.accessAlu);
        roller.rotation.z = Math.PI / 2;
        roller.position.set(0, p.y + .055, p.z);
        track.add(roller);
        const carrier = new T.Mesh(new T.BoxGeometry(.070, .046, .066), C.mats.gearAnodized);
        carrier.position.set(0, p.y + .098, p.z);
        track.add(carrier);
      }
      track.traverse(function (o) {
        if (o.isMesh) { o.userData.xrayFade = true; o.userData.noPick = true; }
      });
      group.add(track);
    });
  }

  function addWingSeams(group, side) {
    const mat = new T.LineBasicMaterial({ color: 0x35505a, transparent: true, opacity: .38 });
    const map = [
      { s0: .05, s1: .95, u: .13, upper: true },
      { s0: .08, s1: .90, u: .84, upper: true },
      { s0: .08, s1: .90, u: .86, upper: false }
    ];
    map.forEach(function (entry) {
      const pts = [];
      for (let i = 0; i <= 26; i++) {
        const s = lerp(entry.s0, entry.s1, i / 26);
        pts.push(wingSurfacePoint(side, s, entry.u, entry.upper, .018));
      }
      const line = new T.Line(new T.BufferGeometry().setFromPoints(pts), mat);
      group.add(line);
    });
    // chordwise panel seams
    [.21, .55, .79].forEach(function (s) {
      const pts = [];
      for (let i = 0; i <= 14; i++) {
        const u = lerp(.18, .88, i / 14);
        pts.push(wingSurfacePoint(side, s, u, true, .015));
      }
      group.add(new T.Line(new T.BufferGeometry().setFromPoints(pts), mat));
    });
    // wingtip / nav light + strobe
    const tip = wingStation(side, 1);
    const navMat = side > 0 ? C.mats.navGreen : C.mats.navRed;
    addLightUnit(group, {
      pos: [side * (WING.tipX + .03), WING.tipY + .07, WING.tipLE + .1],
      r: .072, mat: navMat,
      tint: side > 0 ? 0x6dffb0 : 0xff6a5c,
      glow: 2.55, kind: 'nav'
    });
    /* 翼尖频闪：真机在翼尖后缘上方，每 1.6 s 连闪两下，是夜间最容易认的特征 */
    addLightUnit(group, {
      pos: [side * (WING.tipX + .01), WING.tipY + .10, WING.tipLE - .68],
      r: .050, mat: C.mats.navWhite,
      tint: 0xeaf6ff, glow: 2.10, kind: 'strobe', phase: side > 0 ? 0 : .5
    });
    // static dischargers along the trailing edge
    [.40, .50, .60, .70, .80, .90].forEach(function (ss) {
      const p = wingStation(side, ss);
      addWick(group, p.x, p.y + .015, p.le - p.chord - .01, .17);
    });
  }

  /* 机翼小件：真机在翼面/翼下最容易被看到、而这里一直缺的几样 ——
     缝翼滑轨整流罩（翼下那排"小雨滴"）、翼上防滑走道、放沉淀阀、通气口。
     都做成不参与拾取、不投影的小件：它们是细节，不是可点选的系统。 */
  function addWingFineDetail(group, side) {
    const tag = function (o) {
      o.castShadow = false;
      o.receiveShadow = false;
      o.userData.xrayFade = true;
      o.userData.noShadow = true;
      o.userData.noPick = true;
      return o;
    };

    /* ---- 缝翼滑轨整流罩：每个缝翼段的后缘下方一个，共 5 个 ---- */
    [.226, .392, .558, .724, .866].forEach(function (ss) {
      const st = wingStation(side, ss);
      const k = clamp(st.chord / 5.2, .28, 1);
      /* 半个身子埋进翼下表面：整流罩是"蒙皮鼓出来的一个包"，不是挂上去的一个胶囊。
         位置取 u=.22 的下表面，再往下压 .03 —— 留一条接缝影，不会浮空。 */
      const low = wingSurfacePoint(side, ss, .22, false, 0);
      const pod = new T.Mesh(
        new T.CapsuleGeometry(.068 * (.55 + .45 * k), .60 * k, 4, 10),
        C.mats.shell
      );
      pod.rotation.x = Math.PI / 2;
      pod.position.set(st.x, low.y - .030 * k, st.le - .46 * k);
      /* 胶囊轴在局部 Y，转成沿弦向之后：局部 y 拉长 = 弦向拉长，局部 z 压扁 = 竖向压扁 */
      pod.scale.set(1, 1.30, .74);
      group.add(tag(pod));
    });

    /* ---- 翼上防滑走道：一圈浅色边线 + 里面一条深灰无光带 ----
       直接铺一块深色四边形，读起来是"机翼上挖了个洞"；真机这块是刷上去的
       防滑涂层，外侧一定压着一条白边。所以先铺大一圈的浅色底，再叠深色。 */
    const patch = function (s0, s1, u0, u1, off, mat, rows, cols) {
      const pos = [], idx = [];
      for (let i = 0; i <= rows; i++) {
        const ss = lerp(s0, s1, i / rows);
        for (let j = 0; j <= cols; j++) {
          const p = wingSurfacePoint(side, ss, lerp(u0, u1, j / cols), true, off);
          pos.push(p.x, p.y, p.z);
        }
      }
      for (let i = 0; i < rows; i++) {
        for (let j = 0; j < cols; j++) {
          const a = i * (cols + 1) + j, b = a + 1;
          const c = a + cols + 1, d = c + 1;
          idx.push(a, c, b, b, c, d);
        }
      }
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      const m = new T.Mesh(geo, mat);
      group.add(tag(m));
      return m;
    };
    const walkEdge = new T.MeshStandardMaterial({
      color: 0xd8dee0, metalness: .05, roughness: .8, side: T.DoubleSide
    });
    const walkDark = new T.MeshStandardMaterial({
      color: 0x63696a, metalness: .10, roughness: .96, side: T.DoubleSide
    });
    /* 走道在发动机内侧、翼根外面，上表面 u .21~.70 一段（真机就那么长） */
    patch(.068, .124, .198, .718, .0060, walkEdge, 6, 8);
    patch(.074, .118, .214, .700, .0075, walkDark, 6, 8);

    /* ---- 放沉淀阀：翼下三根小竖管，机务放油的地方 ---- */
    [.155, .255, .355].forEach(function (ss) {
      const st = wingStation(side, ss);
      const low = wingSurfacePoint(side, ss, .62, false, 0);
      const v = new T.Mesh(new T.CylinderGeometry(.020, .016, .085, 8), C.mats.darkMetal);
      v.position.set(st.x, low.y - .048, st.le - .62 * st.chord);
      group.add(tag(v));
      const cap = new T.Mesh(new T.CylinderGeometry(.026, .026, .014, 8), C.mats.accessAlu);
      cap.position.set(st.x, low.y - .092, st.le - .62 * st.chord);
      group.add(tag(cap));
    });

    /* ---- 通气口：外翼后缘下方的小进气斗（燃油通气增压箱） ---- */
    const vs = .935;
    const vst = wingStation(side, vs);
    const vent = new T.Mesh(new T.BoxGeometry(.11, .07, .26), C.mats.panel);
    vent.position.set(vst.x, vst.y - .085, vst.le - vst.chord + .06);
    vent.rotation.x = -.12;
    group.add(tag(vent));
  }

  function buildWing(id, sideName) {
    const side = sideName === 'left' ? -1 : 1;
    const group = new T.Group();
    group.name = id;
    const wing = new T.Mesh(buildWingMesh(side, C.mats.wingSkin, WING.boxU), C.mats.wingSkin);
    wing.castShadow = true;
    wing.receiveShadow = true;
    /* 机翼蒙皮也要参与 X-RAY 淡化，否则翼肋永远被一块不透明的板挡着 */
    wing.userData.xrayFade = true;
    group.add(wing);
    const tipCap = wingCap(side, 1, C.mats.wingSkin, WING.boxU);
    tipCap.castShadow = true;
    tipCap.userData.xrayFade = true;
    group.add(tipCap);
    const rootCap = wingCap(side, 0, C.mats.panel, WING.boxU);
    rootCap.castShadow = false;
    group.add(rootCap);
    addWingControlSurfaces(group, side);
    addWingSeams(group, side);
    addWingFineDetail(group, side);
    addWingStructure(group, side);
    // wing-root landing / taxi light lens（只发光不自带光源）
    const lp = wingStation(side, .055);
    const bezel = new T.Mesh(new T.BoxGeometry(.22, .11, .07), C.mats.darkMetal);
    bezel.position.set(lp.x, lp.y - .04, lp.le + .03);
    bezel.rotation.y = side * .22;
    bezel.castShadow = false;
    bezel.userData.xrayFade = true;
    bezel.userData.noShadow = true;
    bezel.userData.noPick = true;
    group.add(bezel);
    const lens = new T.Mesh(new T.BoxGeometry(.175, .08, .05), C.mats.lampLens);
    lens.position.set(lp.x, lp.y - .04, lp.le - .01);
    lens.rotation.y = side * .22;
    lens.castShadow = false;
    lens.userData.xrayFade = true;
    lens.userData.noShadow = true;
    lens.userData.noPick = true;
    group.add(lens);
    /* 翼上加油口盖：两个圆形盖板 + 一圈凹槽，是真机最容易看到的翼面小件 */
    [[.30, .60], [.56, .56]].forEach(function (p) {
      const pt = wingSurfacePoint(side, p[0], p[1], true, .008);
      const cap = new T.Mesh(new T.CylinderGeometry(.082, .082, .026, 18), C.mats.accessAlu);
      cap.position.copy(pt);
      cap.castShadow = false;
      cap.userData.xrayFade = true;
      cap.userData.noShadow = true;
      cap.userData.noPick = true;
      group.add(cap);
      const ring = new T.Mesh(new T.TorusGeometry(.086, .008, 6, 20), C.mats.accessDark);
      ring.position.copy(pt);
      ring.rotation.x = Math.PI / 2;
      ring.castShadow = false;
      ring.userData.xrayFade = true;
      ring.userData.noShadow = true;
      ring.userData.noPick = true;
      group.add(ring);
    });
    registerPart(id, group);
    buildWinglet('winglet-' + sideName[0], sideName, side);
    return group;
  }
  function wingletMarkTexture() {
    return toTexture(canvas2d(256, 256, function (ctx, w, h) {
      ctx.clearRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(242,255,255,.92)';
      ctx.lineWidth = 15;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(52, 145);
      ctx.quadraticCurveTo(105, 94, 142, 44);
      ctx.stroke();
      ctx.lineWidth = 7;
      ctx.strokeStyle = 'rgba(242,255,255,.62)';
      ctx.beginPath();
      ctx.moveTo(92, 175);
      ctx.quadraticCurveTo(144, 128, 183, 84);
      ctx.stroke();
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(126, 193);
      ctx.quadraticCurveTo(169, 163, 195, 135);
      ctx.stroke();
    }), true);
  }

  /* 鲨鳍小翼：整片绕根部弦向轴刚性外倾，接近真机 19° 的斜掠姿态
     真机数据：高 2.4 m，单侧增加展长 0.85 m（34.10 → 35.80 m） */
  const WINGLET = {
    rootY: 4.16,   // 根部嵌入翼尖蒙皮 0.02 m，避免下缘露出机体
    tilt: .325     // 外倾角 ≈ 18.6°，与 2.55 m 叶片、0.85 m 展长增量对应
  };

  function buildWinglet(id, sideName, side) {
    const group = new T.Group();
    group.name = id;
    // 前缘曲线：三次贝塞尔 + 一段二次，叶尖收成刀尖
    const shape = new T.Shape();
    shape.moveTo(-8.42, 4.16);
    shape.bezierCurveTo(-8.62, 4.88, -9.18, 5.77, -9.67, 6.40);
    shape.quadraticCurveTo(-9.88, 6.69, -10.16, 6.71);
    shape.lineTo(-10.47, 6.64);
    shape.bezierCurveTo(-10.34, 5.75, -10.02, 4.83, -9.79, 4.16);
    shape.closePath();
    const geo = new T.ExtrudeGeometry(shape, {
      depth: .13, steps: 1, bevelEnabled: true, bevelThickness: .032,
      bevelSize: .032, bevelSegments: 2, curveSegments: 20
    });
    geo.translate(0, 0, -.08);
    geo.rotateY(-Math.PI / 2);
    geo.computeVertexNormals();
    // 整片用同一个转换：绕根部外倾，避免逐顶点弯曲造成折面
    const blade = new T.Group();
    blade.position.set(side * WING.tipX, WINGLET.rootY, 0);
    blade.rotation.z = -side * WINGLET.tilt;
    const fin = new T.Mesh(geo, C.mats.coral);
    fin.position.y = -WINGLET.rootY;
    fin.castShadow = true;
    fin.receiveShadow = true;
    blade.add(fin);
    // outer-side mark
    const mark = new T.Mesh(new T.PlaneGeometry(.42, .54), new T.MeshBasicMaterial({
      map: wingletMarkTexture(), transparent: true, depthWrite: false, side: T.DoubleSide, toneMapped: false
    }));
    mark.position.set(side * .19, 5.95 - WINGLET.rootY, -9.85);
    mark.rotation.y = side * Math.PI / 2;
    mark.userData.xrayFade = false;
    mark.userData.noShadow = true;
    blade.add(mark);
    // cyan leading edge accent，沿前缘曲线采样
    const lePts = [];
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      let px, py;
      if (t <= .8) {
        const u = t / .8, v = 1 - u;
        px = v * v * v * -8.42 + 3 * v * v * u * -8.62 + 3 * v * u * u * -9.18 + u * u * u * -9.67;
        py = v * v * v * 4.16 + 3 * v * v * u * 4.88 + 3 * v * u * u * 5.77 + u * u * u * 6.40;
      } else {
        const u = (t - .8) / .2, v = 1 - u;
        px = v * v * -9.67 + 2 * v * u * -9.88 + u * u * -10.16;
        py = v * v * 6.40 + 2 * v * u * 6.69 + u * u * 6.71;
      }
      lePts.push(new T.Vector3(side * .135, py - WINGLET.rootY, px));
    }
    blade.add(new T.Line(
      new T.BufferGeometry().setFromPoints(lePts),
      new T.LineBasicMaterial({ color: 0x8ce8f2, transparent: true, opacity: .72 })
    ));
    group.add(blade);
    registerPart(id, group);
    return group;
  }

  /* ------------------------------------------------------------------ */
  /* Engines                                                             */
  /* ------------------------------------------------------------------ */
  function makeRevolutionZ(profile, segments, material, closed) {
    const positions = [];
    const uvs = [];
    const indices = [];
    for (let i = 0; i < profile.length; i++) {
      for (let j = 0; j <= segments; j++) {
        const a = j / segments * TAU;
        positions.push(Math.cos(a) * profile[i].r, Math.sin(a) * profile[i].r, profile[i].z);
        uvs.push(j / segments, i / (profile.length - 1));
      }
    }
    for (let i = 0; i < profile.length - 1; i++) {
      for (let j = 0; j < segments; j++) {
        const a = i * (segments + 1) + j;
        const b = a + 1;
        const c = a + segments + 1;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  /* 前缘包边：沿同一套放样只在弦向前 14% 取一条窄带，单独用钛合金材质实例化 18 片。
     和叶片本体分开是为了让"复材灰黑 + 钛前缘"两色都出来，又不额外增加叶片本体三角形。 */
  function makeFanBladeEdgeGeometry(o) {
    o = o || {};
    const hub = o.hub == null ? .372 : o.hub;
    const tip = o.tip == null ? 1.045 : o.tip;
    const spanSeg = 8;
    const cols = 3;
    const positions = [];
    const indices = [];
    const chordAt = function (s) {
      const a = .277, m = .472, b = .405;
      let c = s < .52 ? lerp(a, m, s / .52) : lerp(m, b, (s - .52) / .48);
      if (s > .94) c *= lerp(1, .84, (s - .94) / .06);
      return c;
    };
    const point = function (s, c, sign) {
      const r = lerp(hub, tip, s);
      const chord = chordAt(s);
      const st = lerp(.96, 1.36, Math.pow(s, 1.12));
      const th = (0.092 - .054 * s) * chord;
      const camber = .058 * chord * Math.sin(Math.PI * c);
      const thick = th * (.30 + 2.52 * c * (1 - c));
      const ax = (c - .36) * chord;
      const an = camber + sign * thick * .5;
      return new T.Vector3(
        ax * Math.sin(st) + an * Math.cos(st),
        r,
        .125 * Math.pow(s, 1.75) + ax * Math.cos(st) - an * Math.sin(st)
      );
    };
    const rowSize = (cols + 1) * 2 - 1;   // upper cols+1, lower cols (shared LE at c=0)
    for (let i = 0; i <= spanSeg; i++) {
      const s = i / spanSeg;
      for (let c = 0; c <= cols; c++) positions.push(...point(s, c / cols * .14, 1).toArray());
      for (let c = cols; c >= 1; c--) positions.push(...point(s, c / cols * .14, -1).toArray());
    }
    for (let i = 0; i < spanSeg; i++) {
      for (let j = 0; j < rowSize - 1; j++) {
        const a = i * rowSize + j;
        const b = a + 1;
        const c = (i + 1) * rowSize + j;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  /* 宽弦后掠风扇叶片：8 个展向站位 × 12 个弦向点的放样曲面。
     - 弦长沿展向先增后收（根部 0.28 → 中部 0.47 → 叶尖 0.40 m，直径约 2.09 m）
     - 安装角从根部 58° 扭到叶尖 78°，配合 +0.12 m 的前掠，侧看是弯的而不是平板
     - 顶点色：前缘 10% 弦长刷成钛合金浅灰，其余是复材灰黑 */
  function makeFanBladeGeometry(o) {
    o = o || {};
    const hub = o.hub == null ? .372 : o.hub;
    const tip = o.tip == null ? 1.045 : o.tip;
    const spanSeg = 8;
    const chordSeg = 12;
    const ringSize = chordSeg * 2;
    const positions = [];
    const colors = [];
    const indices = [];
    const composite = new T.Color(0x181f22);
    const titanium = new T.Color(0xa7b1b6);

    const chordAt = function (s) {
      const a = .277, m = .472, b = .405;
      let c = s < .52 ? lerp(a, m, s / .52) : lerp(m, b, (s - .52) / .48);
      /* 叶尖 6% 修形收窄，避免像刀片一样切在空中 */
      if (s > .94) c *= lerp(1, .84, (s - .94) / .06);
      return c;
    };
    const staggerAt = function (s) {
      return lerp(.96, 1.36, Math.pow(s, 1.12));
    };
    const sweepAt = function (s) {
      return .125 * Math.pow(s, 1.75);
    };
    const point = function (s, c, sign) {
      const r = lerp(hub, tip, s);
      const chord = chordAt(s);
      const st = staggerAt(s);
      const th = (0.092 - .054 * s) * chord;
      const camber = .058 * chord * Math.sin(Math.PI * c);
      const thick = th * (.30 + 2.52 * c * (1 - c));
      const ax = (c - .36) * chord;
      const an = camber + sign * thick * .5;
      return new T.Vector3(
        ax * Math.sin(st) + an * Math.cos(st),
        r,
        sweepAt(s) + ax * Math.cos(st) - an * Math.sin(st)
      );
    };

    const ring = [];
    for (let i = 0; i <= spanSeg; i++) {
      const s = i / spanSeg;
      const row = [];
      for (let c = 0; c <= chordSeg; c++) row.push(point(s, c / chordSeg, 1));
      for (let c = chordSeg - 1; c >= 1; c--) row.push(point(s, c / chordSeg, -1));
      ring.push(row);
    }
    ring.forEach(function (row) {
      row.forEach(function (p, j) {
        positions.push(p.x, p.y, p.z);
        const c = j <= chordSeg ? j / chordSeg : (ringSize - j) / chordSeg;
        const col = c < .135 ? titanium : composite;
        colors.push(col.r, col.g, col.b);
      });
    });
    for (let i = 0; i < spanSeg; i++) {
      for (let j = 0; j < ringSize; j++) {
        const jn = (j + 1) % ringSize;
        const a = i * ringSize + j;
        const b = i * ringSize + jn;
        const c = (i + 1) * ringSize + j;
        const d = (i + 1) * ringSize + jn;
        indices.push(a, c, b, b, c, d);
      }
    }
    [0, spanSeg].forEach(function (i, idx) {
      const base = i * ringSize;
      const center = new T.Vector3();
      ring[i].forEach(function (p) { center.add(p); });
      center.multiplyScalar(1 / ringSize);
      const ci = positions.length / 3;
      positions.push(center.x, center.y, center.z);
      colors.push(composite.r, composite.g, composite.b);
      for (let j = 0; j < ringSize; j++) {
        const jn = (j + 1) % ringSize;
        if (idx === 0) indices.push(ci, base + jn, base + j);
        else indices.push(ci, base + j, base + jn);
      }
    });
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  function makeAxialBladeGeometry(hub, tip, chord, twist, taper) {
    const length = Math.max(.04, tip - hub);
    const geo = new T.BoxGeometry(.026, length, chord, 1, 1, 1);
    const pos = geo.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const t = clamp((y + length * .5) / length, 0, 1);
      pos.setX(i, pos.getX(i) * (1 - .18 * t));
      pos.setZ(i, pos.getZ(i) * (1 - (taper || .22) * t));
    }
    pos.needsUpdate = true;
    geo.rotateY(twist || .22);
    geo.translate(0, hub + length * .5, 0);
    return geo;
  }

  function makeBladeRing(geometry, material, count, phase) {
    const inst = new T.InstancedMesh(geometry, material, count);
    const dummy = new T.Object3D();
    for (let i = 0; i < count; i++) {
      dummy.position.set(0, 0, 0);
      dummy.rotation.set(0, 0, (phase || 0) + i / count * TAU);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.castShadow = false;
    inst.receiveShadow = true;
    return inst;
  }

  function addAxialStage(module, rotors, opts) {
    const rotor = new T.Group();
    rotor.position.z = opts.z;
    const hub = new T.Mesh(new T.CylinderGeometry(opts.hub, opts.hub, Math.max(.05, opts.width), 24), C.mats.compressorDark);
    hub.rotation.x = Math.PI / 2;
    rotor.add(hub);
    const bladeGeo = makeAxialBladeGeometry(opts.hub, opts.tip, opts.chord, opts.twist, opts.taper);
    const blades = makeBladeRing(bladeGeo, opts.material || C.mats.blade, opts.count);
    rotor.add(blades);
    module.add(rotor);
    rotors.push({ group: rotor, spool: opts.spool });

    const stator = new T.Group();
    stator.position.z = opts.z - opts.width * .7;
    const statorGeo = makeAxialBladeGeometry(opts.hub * .94, opts.tip * .98, opts.chord * .82, -(opts.twist || .22) * .7, .18);
    const statorBlades = makeBladeRing(statorGeo, opts.statorMaterial || C.mats.stator, opts.count + 4, TAU / (opts.count * 2));
    stator.add(statorBlades);
    module.add(stator);

    const rim = new T.Mesh(new T.TorusGeometry(opts.tip + .006, .012, 6, 34), C.mats.compressorDark);
    rim.rotation.x = 0;
    rim.position.z = opts.z;
    module.add(rim);
    return rotor;
  }

  /* ---------------- core geometry helpers (Build 03) ---------------- */
  function makeArcGeometry(profile, segments, a0, a1) {
    const positions = [];
    const uvs = [];
    const indices = [];
    for (let i = 0; i < profile.length; i++) {
      for (let j = 0; j <= segments; j++) {
        const a = lerp(a0, a1, j / segments);
        positions.push(Math.cos(a) * profile[i].r, Math.sin(a) * profile[i].r, profile[i].z);
        uvs.push(j / segments, i / (profile.length - 1));
      }
    }
    for (let i = 0; i < profile.length - 1; i++) {
      for (let j = 0; j < segments; j++) {
        const a = i * (segments + 1) + j;
        const b = a + 1;
        const c = a + segments + 1;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  function makeArcShell(profile, segments, a0, a1, material) {
    const mesh = new T.Mesh(makeArcGeometry(profile, segments, a0, a1), material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  /* 整流罩底边（对缝处）的厚度条：沿同一个截面在固定角度上拉一条 r → r−inset 的带 */
  function makeRimGeometry(profile, angle, inset) {
    const positions = [];
    const indices = [];
    const ca = Math.cos(angle), sa = Math.sin(angle);
    for (let i = 0; i < profile.length; i++) {
      const r = profile[i].r;
      positions.push(ca * r, sa * r, profile[i].z);
      positions.push(ca * (r - inset), sa * (r - inset), profile[i].z);
    }
    for (let i = 0; i < profile.length - 1; i++) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  function profileRadius(profile, z) {
    if (z >= profile[0].z) return profile[0].r;
    const last = profile[profile.length - 1];
    if (z <= last.z) return last.r;
    for (let i = 0; i < profile.length - 1; i++) {
      if (z <= profile[i].z && z >= profile[i + 1].z) {
        const t = (profile[i].z - z) / Math.max(1e-5, profile[i].z - profile[i + 1].z);
        return lerp(profile[i].r, profile[i + 1].r, t);
      }
    }
    return last.r;
  }

  // A twisted, tapered blade lofted root -> tip. Built once per stage, instanced per row.
  function makeBladeGeometry(opts) {
    const spanSeg = 3;
    const chordSeg = 4;
    const ring = [];
    const positions = [];
    const indices = [];
    const ringSize = chordSeg * 2;

    function point(s, c, sideSign) {
      const r = lerp(opts.hub, opts.tip, s);
      const chord = lerp(opts.chord0, opts.chord1, s);
      const stagger = lerp(opts.stagger0, opts.stagger1, s);
      const thick = lerp(opts.thick0, opts.thick1, s) * chord;
      const camber = (opts.camber == null ? .07 : opts.camber) * chord;
      const off = camber * Math.sin(Math.PI * c);
      const th = thick * (.3 + 2.8 * c * (1 - c));
      const ax = (c - .34) * chord;
      const an = off + sideSign * th * .5;
      return new T.Vector3(
        ax * Math.sin(stagger) + an * Math.cos(stagger),
        r,
        ax * Math.cos(stagger) - an * Math.sin(stagger)
      );
    }

    for (let i = 0; i <= spanSeg; i++) {
      const s = i / spanSeg;
      const row = [];
      for (let c = 0; c <= chordSeg; c++) row.push(point(s, c / chordSeg, 1));
      for (let c = chordSeg - 1; c >= 1; c--) row.push(point(s, c / chordSeg, -1));
      ring.push(row);
    }
    for (let i = 0; i < ring.length; i++) {
      ring[i].forEach(function (p) { positions.push(p.x, p.y, p.z); });
    }
    for (let i = 0; i < spanSeg; i++) {
      for (let j = 0; j < ringSize; j++) {
        const jn = (j + 1) % ringSize;
        const a = i * ringSize + j;
        const b = i * ringSize + jn;
        const c = (i + 1) * ringSize + j;
        const d = (i + 1) * ringSize + jn;
        indices.push(a, c, b, b, c, d);
      }
    }
    // root and tip caps
    [0, spanSeg].forEach(function (i, idx) {
      const base = i * ringSize;
      const center = new T.Vector3();
      ring[i].forEach(function (p) { center.add(p); });
      center.multiplyScalar(1 / ringSize);
      const ci = positions.length / 3;
      positions.push(center.x, center.y, center.z);
      for (let j = 0; j < ringSize; j++) {
        const jn = (j + 1) % ringSize;
        if (idx === 0) indices.push(ci, base + jn, base + j);
        else indices.push(ci, base + j, base + jn);
      }
    });
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  function addCoreStage(parent, rotors, opts) {
    const rotor = new T.Group();
    rotor.position.z = opts.z;
    const drumH = Math.max(.05, opts.width);
    const drum = new T.Mesh(new T.CylinderGeometry(opts.hub, opts.hub * (opts.drumTaper || 1), drumH, 22, 1, true), C.mats.compressorDark);
    drum.rotation.x = Math.PI / 2;
    rotor.add(drum);
    const land = new T.Mesh(new T.TorusGeometry(opts.hub * 1.02, .011, 5, 24), C.mats.compressor);
    land.position.z = -opts.width * .46;
    rotor.add(land);
    const bladeGeo = makeBladeGeometry({
      hub: opts.hub * .99, tip: opts.tip,
      chord0: opts.chord * 1.05, chord1: opts.chord * .86,
      stagger0: opts.stagger0, stagger1: opts.stagger1,
      thick0: opts.thick0 || .10, thick1: opts.thick1 || .05,
      camber: opts.camber
    });
    rotor.add(makeBladeRing(bladeGeo, opts.material || C.mats.blade, opts.count));
    parent.add(rotor);
    rotors.push({ group: rotor, spool: opts.spool, rate: opts.rate || 1 });

    const stator = new T.Group();
    stator.position.z = opts.z - opts.width * .85;
    const statorGeo = makeBladeGeometry({
      hub: opts.hub * .985, tip: opts.tip * .995,
      chord0: opts.chord * .92, chord1: opts.chord * .78,
      stagger0: -opts.stagger0 * .8, stagger1: -opts.stagger1 * .8,
      thick0: .085, thick1: .05, camber: -.05
    });
    stator.add(makeBladeRing(statorGeo, opts.statorMaterial || C.mats.stator, opts.count + 6, TAU / (opts.count * 2)));
    const inner = new T.Mesh(new T.TorusGeometry(opts.hub * .99, .012, 5, 28), C.mats.compressor);
    stator.add(inner);
    parent.add(stator);
    return rotor;
  }

  function addCasing(module, profile, flangeZ, opts) {
    opts = opts || {};
    const group = new T.Group();
    group.userData.casing = true;
    const shell = makeArcShell(profile, 34, -Math.PI * .5, Math.PI * .5, opts.material || C.mats.casing);
    group.add(shell);
    (flangeZ || []).forEach(function (z) {
      const r = profileRadius(profile, z);
      const ring = new T.Mesh(new T.TorusGeometry(r + .008, .014, 5, 26, Math.PI), C.mats.casingDark);
      ring.rotation.z = -Math.PI * .5;
      ring.position.z = z;
      group.add(ring);
    });
    // section-cut edge lines make the half casing read as a deliberate cut
    [-Math.PI * .5, Math.PI * .5].forEach(function (a) {
      const pts = profile.map(function (p) {
        return new T.Vector3(Math.cos(a) * p.r, Math.sin(a) * p.r, p.z);
      });
      group.add(new T.Line(new T.BufferGeometry().setFromPoints(pts), new T.LineBasicMaterial({
        color: 0x8ce8f2, transparent: true, opacity: .55
      })));
    });
    module.add(group);
    return group;
  }

  function buildEngineCore(eng, fan) {
    const core = new T.Group();
    core.name = 'engine-core';
    core.visible = false;
    eng.add(core);
    const modules = {};
    const casings = [];
    const rotors = [];

    // ---------------- LPC / booster : 3 stages ----------------
    const lpc = new T.Group(); core.add(lpc); modules.lpc = lpc;
    [
      { z: .27, hub: .43, tip: .84, count: 18 },
      { z: .10, hub: .41, tip: .80, count: 19 },
      { z: -.07, hub: .39, tip: .76, count: 20 }
    ].forEach(function (s) {
      addCoreStage(lpc, rotors, {
        z: s.z, hub: s.hub, tip: s.tip, chord: .095, width: .072, count: s.count + 4,
        stagger0: .30, stagger1: .58, spool: 'lp', rate: 1
      });
    });
    const lpcDrum = new T.Mesh(new T.CylinderGeometry(.40, .44, .48, 22, 1, true), C.mats.compressorDark);
    lpcDrum.rotation.x = Math.PI / 2;
    lpcDrum.position.z = .1;
    lpc.add(lpcDrum);
    casings.push(addCasing(lpc, [
      { z: .40, r: .90 }, { z: .28, r: .875 }, { z: -.14, r: .825 }, { z: -.20, r: .80 }
    ], [.27, .10, -.07], { material: C.mats.casing }));

    // ---------------- HPC : 10 stages ----------------
    const hpc = new T.Group(); core.add(hpc); modules.hpc = hpc;
    const hpcFlanges = [];
    for (let i = 0; i < 10; i++) {
      const t = i / 9;
      const z = -.44 - i * .148;
      const hub = lerp(.345, .40, t);
      const tip = lerp(.625, .455, t);
      addCoreStage(hpc, rotors, {
        z: z, hub: hub, tip: tip, chord: lerp(.076, .056, t), width: .055,
        count: 26 + Math.round(t * 14), stagger0: .26 + t * .06, stagger1: .52 + t * .1,
        spool: 'hp', rate: 2.6, drumTaper: 1.02
      });
      hpcFlanges.push(z);
    }
    const hpcDrum = new T.Mesh(new T.CylinderGeometry(.35, .405, 1.36, 24, 1, true), C.mats.compressor);
    hpcDrum.rotation.x = Math.PI / 2;
    hpcDrum.position.z = -1.11;
    hpc.add(hpcDrum);
    casings.push(addCasing(hpc, [
      { z: -.36, r: .675 }, { z: -.44, r: .655 }, { z: -1.79, r: .49 }
    ], hpcFlanges, { material: C.mats.casing }));

    // ---------------- annular combustor ----------------
    const comb = new T.Group(); core.add(comb); modules.comb = comb;
    const combZ = -1.90;
    const outerLiner = makeArcShell([
      { z: combZ + .17, r: .585 }, { z: combZ - .13, r: .555 }
    ], 30, -Math.PI, Math.PI, C.mats.liner);
    comb.add(outerLiner);
    const innerLiner = makeArcShell([
      { z: combZ + .15, r: .385 }, { z: combZ - .12, r: .405 }
    ], 26, -Math.PI, Math.PI, C.mats.liner);
    comb.add(innerLiner);
    const dome = new T.Mesh(new T.RingGeometry(.39, .585, 30, 1), C.mats.hotStator);
    dome.position.z = combZ + .17;
    dome.rotation.y = 0;
    comb.add(dome);
    const flame = new T.Mesh(new T.TorusGeometry(.485, .085, 10, 40), C.mats.flame);
    flame.position.z = combZ + .02;
    comb.add(flame);
    const flame2 = new T.Mesh(new T.TorusGeometry(.465, .04, 8, 38), C.mats.flame);
    flame2.position.z = combZ - .06;
    comb.add(flame2);
    // fuel manifold + 18 nozzles with stems, plus two igniters
    const manifold = new T.Mesh(new T.TorusGeometry(.665, .022, 6, 44), C.mats.hotMetal);
    manifold.position.z = combZ + .30;
    comb.add(manifold);
    for (let i = 0; i < 18; i++) {
      const a = i / 18 * TAU;
      const stem = new T.Mesh(new T.CylinderGeometry(.011, .011, .2, 6), C.mats.compressorDark);
      stem.position.set(Math.cos(a) * .60, Math.sin(a) * .60, combZ + .24);
      comb.add(stem);
      const noz = new T.Mesh(new T.CylinderGeometry(.026, .017, .1, 8), C.mats.compressorDark);
      noz.rotation.x = Math.PI / 2;
      noz.position.set(Math.cos(a) * .60, Math.sin(a) * .60, combZ + .14);
      comb.add(noz);
      const swirler = new T.Mesh(new T.TorusGeometry(.026, .008, 4, 10), C.mats.chrome);
      swirler.position.set(Math.cos(a) * .60, Math.sin(a) * .60, combZ + .16);
      comb.add(swirler);
      const hole = new T.Mesh(new T.CircleGeometry(.014, 8), C.mats.black);
      hole.position.set(Math.cos(a) * .578, Math.sin(a) * .578, combZ + .06);
      hole.rotation.y = a + Math.PI / 2;
      comb.add(hole);
    }
    [.7, 2.9].forEach(function (a) {
      const igniter = new T.Mesh(new T.CylinderGeometry(.022, .028, .13, 8), C.mats.coralSoft);
      igniter.position.set(Math.cos(a) * .60, Math.sin(a) * .60, combZ + .1);
      igniter.rotation.z = a - Math.PI / 2;
      comb.add(igniter);
    });
    casings.push(addCasing(comb, [
      { z: combZ + .34, r: .74 }, { z: combZ + .2, r: .72 }, { z: combZ - .16, r: .70 }
    ], [combZ + .18, combZ - .14], { material: C.mats.casing }));
    const combustorLight = new T.PointLight(0xff7b35, 7, 2.8, 2);
    combustorLight.position.set(0, 0, combZ);
    comb.add(combustorLight);

    // ---------------- HPT : 2 stages ----------------
    const hpt = new T.Group(); core.add(hpt); modules.hpt = hpt;
    [[-2.09, .545, .31], [-2.25, .525, .30]].forEach(function (st, i) {
      addCoreStage(hpt, rotors, {
        z: st[0], hub: st[2], tip: st[1], chord: .105, width: .075, count: 24 + i * 2,
        stagger0: .38, stagger1: .72, spool: 'hp', rate: 2.6,
        material: C.mats.hotMetal, statorMaterial: C.mats.hotStator, drumTaper: 1
      });
    });
    casings.push(addCasing(hpt, [
      { z: -2.00, r: .615 }, { z: -2.33, r: .585 }
    ], [-2.09, -2.25], { material: C.mats.casing }));

    // ---------------- LPT : 7 stages ----------------
    const lpt = new T.Group(); core.add(lpt); modules.lpt = lpt;
    const lptFlanges = [];
    for (let i = 0; i < 7; i++) {
      const t = i / 6;
      const z = -2.44 - i * .115;
      addCoreStage(lpt, rotors, {
        z: z, hub: lerp(.30, .345, t), tip: lerp(.525, .405, t),
        chord: lerp(.098, .088, t), width: .058, count: 24 + Math.round(t * 10),
        stagger0: .34, stagger1: .74, spool: 'lp', rate: 1,
        material: C.mats.hotMetal, statorMaterial: C.mats.hotStator
      });
      lptFlanges.push(z);
    }
    // turbine rear frame: 6 radial struts + outer ring
    const trf = new T.Group();
    trf.position.z = -3.20;
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * TAU;
      const strut = new T.Mesh(new T.BoxGeometry(.018, .19, .11), C.mats.darkMetal);
      strut.position.set(Math.cos(a) * .33, Math.sin(a) * .33, 0);
      strut.rotation.z = a - Math.PI / 2;
      trf.add(strut);
    }
    const trfRing = new T.Mesh(new T.TorusGeometry(.43, .016, 5, 30), C.mats.darkMetal);
    trf.add(trfRing);
    lpt.add(trf);
    const exhaustCone = new T.Mesh(new T.ConeGeometry(.30, .42, 20, 1, true), C.mats.exhaust);
    exhaustCone.rotation.x = -Math.PI / 2;
    exhaustCone.position.z = -3.38;
    lpt.add(exhaustCone);
    casings.push(addCasing(lpt, [
      { z: -2.38, r: .585 }, { z: -3.16, r: .445 }
    ], lptFlanges, { material: C.mats.casing }));

    // ---------------- shafts / bearings / accessory gearbox ----------------
    const shaft = new T.Group(); core.add(shaft); modules.shaft = shaft;
    const lpShaft = new T.Mesh(new T.CylinderGeometry(.062, .062, 4.35, 12), C.mats.shaft);
    lpShaft.rotation.x = Math.PI / 2;
    lpShaft.position.z = -1.15;
    shaft.add(lpShaft);
    const hpShaft = new T.Mesh(new T.CylinderGeometry(.145, .145, 1.95, 14, 1, true), C.mats.shaftDark);
    hpShaft.rotation.x = Math.PI / 2;
    hpShaft.position.z = -1.15;
    shaft.add(hpShaft);
    [[.62, .10], [.28, .13], [-.5, .16], [-1.68, .17], [-2.36, .14], [-3.05, .12]].forEach(function (b) {
      const bearing = new T.Mesh(new T.TorusGeometry(b[1], .024, 5, 20), C.mats.compressor);
      bearing.position.z = b[0];
      shaft.add(bearing);
    });
    const agb = new T.Mesh(new T.BoxGeometry(.32, .26, .46), C.mats.compressorDark);
    agb.position.set(0, -.55, -.86);
    shaft.add(agb);
    [[.18, -.62, -.72, .08], [-.16, -.63, -1.02, .06]].forEach(function (p) {
      const pump = new T.Mesh(new T.CylinderGeometry(p[3], p[3], .2, 10), C.mats.chrome);
      pump.rotation.z = Math.PI / 2;
      pump.position.set(p[0], p[1], p[2]);
      shaft.add(pump);
    });
    const oilPipe = new T.Mesh(new T.TorusGeometry(.58, .013, 5, 30, Math.PI * 1.4), C.mats.coral);
    oilPipe.rotation.y = Math.PI / 2;
    oilPipe.rotation.x = .2;
    oilPipe.position.set(.1, -.36, -1.25);
    shaft.add(oilPipe);
    const fuelPipe = new T.Mesh(new T.TorusGeometry(.66, .012, 5, 30, Math.PI * 1.1), C.mats.ice);
    fuelPipe.rotation.y = Math.PI / 2;
    fuelPipe.position.set(.05, -.2, -1.9);
    shaft.add(fuelPipe);

    const ringMat = new T.MeshBasicMaterial({ color: 0x8ce8f2, transparent: true, opacity: .88, depthWrite: false, toneMapped: false });
    const focusRing = new T.Mesh(new T.TorusGeometry(.92, .014, 8, 48), ringMat);
    focusRing.visible = false;
    core.add(focusRing);

    // tag every mesh so the canvas picker can address individual modules
    Object.keys(modules).forEach(function (id) {
      modules[id].traverse(function (obj) {
        if (!obj.userData) obj.userData = {};
        obj.userData.engineStage = id;
      });
    });

    return {
      group: core,
      modules: modules,
      casings: casings,
      rotors: rotors,
      fan: fan,
      focusRing: focusRing,
      explodeZ: { lpc: .62, hpc: .20, comb: -.22, hpt: -.62, lpt: -1.02, shaft: 0 }
    };
  }

  /* 短舱外形（发动机局部坐标，z 向前为 +）：进气唇口 → 风扇段 → 反推段 → 尾锥段。
     风扇整流罩、反推套筒、叶栅半径都按这条线取值，保证分件之间不会错位。 */
  const NACELLE_PROFILE = [
    { z: 1.58, r: 1.11 }, { z: 1.50, r: 1.22 }, { z: 1.28, r: 1.31 },
    { z: .65, r: 1.33 }, { z: -.2, r: 1.31 }, { z: -1.0, r: 1.23 },
    { z: -1.8, r: 1.07 }, { z: -2.55, r: .93 }, { z: -2.9, r: .86 }
  ];

  function nacelleRadius(z) {
    const p = NACELLE_PROFILE;
    if (z >= p[0].z) return p[0].r;
    for (let i = 0; i < p.length - 1; i++) {
      if (z <= p[i].z && z >= p[i + 1].z) {
        const t = (p[i].z - z) / (p[i].z - p[i + 1].z);
        return lerp(p[i].r, p[i + 1].r, t);
      }
    }
    return p[p.length - 1].r;
  }

  /* 反推：套筒是短舱后段外面的一层薄壳，展开时整体后移，露出下面的深色内衬与银色叶栅。
     叶栅半径按短舱在该 z 的半径计算，保证叶片真的在蒙皮外面、不会被短舱吃掉。 */
  function buildReverser(eng, side) {
    const group = new T.Group();
    group.name = 'thrust-reverser';

    const nacR = nacelleRadius;

    /* 套筒：z −1.38 … −2.20，比短舱外凸 20 mm，形成一条可见的缝 */
    const z0 = -1.38, z1 = -2.20;
    const baseZ = (z0 + z1) / 2;
    const sleeveProfile = [-1.38, -1.60, -1.85, -2.05, -2.20].map(function (z) {
      return { z: z, r: nacR(z) + .020 };
    });
    const sleeveGeo = makeRevolutionZ(sleeveProfile, 40, null);
    sleeveGeo.translate(0, 0, -baseZ);
    const sleeve = new T.Mesh(sleeveGeo, C.mats.shell);
    sleeve.position.z = baseZ;
    sleeve.castShadow = true;
    sleeve.receiveShadow = true;
    group.add(sleeve);

    /* 套筒后缘的金属加强环跟着套筒一起走，展开时能明显看出位移；
       用深蓝灰而不是亮橙色，避免在后视机位盖住叶栅与折流门。 */
    const band = new T.Mesh(new T.TorusGeometry(nacR(z1) + .026, .012, 6, 40), C.mats.gearAnodized);
    band.position.z = z1 - baseZ;
    band.castShadow = false;
    sleeve.add(band);

    /* 展开后露出的部分：深色内衬 + 银色叶栅 + 深色环 */
    const cascade = new T.Group();
    cascade.visible = false;
    const linerProfile = [-1.38, -1.55, -1.72, -1.90].map(function (z) {
      return { z: z, r: nacR(z) + .006 };
    });
    /* 内衬用不受光照影响的深色，保证任何机位下都是“洞”而不是一块白皮 */
    const liner = new T.Mesh(makeRevolutionZ(linerProfile, 40, null), C.mats.cascadeDuct);
    liner.castShadow = false;
    liner.receiveShadow = false;
    cascade.add(liner);

    const vaneR = nacR(-1.64) + .062;
    for (let i = 0; i < 28; i++) {
      const a = i / 28 * TAU;
      const vane = new T.Mesh(new T.BoxGeometry(.030, .075, .225), C.mats.cascadeSteel);
      vane.position.set(Math.cos(a) * vaneR, Math.sin(a) * vaneR, -1.64);
      vane.rotation.z = a - Math.PI / 2;
      vane.rotation.x = .28;
      vane.castShadow = false;
      vane.receiveShadow = false;
      cascade.add(vane);
    }
    [-1.50, -1.79].forEach(function (z) {
      const ring = new T.Mesh(new T.TorusGeometry(nacR(z) + .050, .016, 6, 40), C.mats.cascadeRing);
      ring.position.z = z;
      cascade.add(ring);
    });
    group.add(cascade);

    /* ---------------------------------------------------------------- */
    /* 枢轴式折流门（pivot / blocker doors）                              */
    /* 4 片，每片跨 78°、间隔 12°，铰链在叶栅前缘。收起时贴合流道内壁，    */
    /* 展开时绕切向铰链向内摆 72°，把外涵冷流折向前方 —— 这是反推产生     */
    /* 反向推力的核心机构，只有套筒后移是不够的。                         */
    /* ---------------------------------------------------------------- */
    const blockerRoot = new T.Group();
    blockerRoot.visible = false;
    const blockers = [];
    const zHinge = -1.58;
    const doorLen = .46;
    const rIn = nacR(-1.85) - .048;
    const spanA = 40 * Math.PI / 180;
    const N_DOORS = 6;
    const stepA = Math.PI * 2 / N_DOORS;
    for (let i = 0; i < N_DOORS; i++) {
      /* 铰链在前缘：门是一段圆弧壳，绕前缘的切向铰链向内翻转。
         铰链点在圆周角 a0、半径 rIn 处；弧面圆心始终在发动机轴。
         收起时弧面贴外涵内壁，展开时整段弧绕铰链折向轴心。
         6 片、每片跨 40°、间隔 20°，展开后自由端停在流道半途。 */
      const a0 = i * stepA + (stepA - spanA) / 2;
      const hinge = new T.Vector3(Math.cos(a0) * rIn, Math.sin(a0) * rIn, zHinge);
      const hingeAxis = new T.Vector3(-Math.sin(a0), Math.cos(a0), 0);   // 切向

      const pivot = new T.Group();
      pivot.position.copy(hinge);   // 铰链点即 pivot 原点；初始不旋转（收起态）

      /* 手工构建弧面：弧心在发动机轴，弧在横截面（x-y），θ 从 a0 到 a0+spanA，
         z 从 zHinge-doorLen/2 到 zHinge+doorLen/2。顶点相对铰链点存储，
         使 pivot 原点正好是弧的前缘铰链端。 */
      const SEG = 8, SEG_Z = 2;
      const positions = [], indices = [];
      for (let zi = 0; zi <= SEG_Z; zi++) {
        const z = zHinge - doorLen / 2 + doorLen * (zi / SEG_Z);
        for (let si = 0; si <= SEG; si++) {
          const th = a0 + spanA * (si / SEG);
          // 世界坐标，再减去铰链点 → pivot 局部坐标
          positions.push(
            rIn * Math.cos(th) - hinge.x,
            rIn * Math.sin(th) - hinge.y,
            z - hinge.z
          );
        }
      }
      for (let zi = 0; zi < SEG_Z; zi++) {
        for (let si = 0; si < SEG; si++) {
          const a = zi * (SEG + 1) + si;
          const b = a + 1, c = a + (SEG + 1), d = c + 1;
          indices.push(a, c, b, b, c, d);
        }
      }
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      const panel = new T.Mesh(geo, C.mats.blockerDoor);
      panel.castShadow = true;
      panel.receiveShadow = false;
      pivot.add(panel);

      /* 铰链销沿切向，穿过铰链端 */
      const pin = new T.Mesh(new T.CylinderGeometry(.022, .022, doorLen * .92, 8), C.mats.gearSteel);
      pin.rotation.x = Math.PI / 2;
      pin.position.set(0, 0, 0);
      pivot.add(pin);

      blockerRoot.add(pivot);
      blockers.push({ pivot: pivot, hingeAxis: hingeAxis, side: Math.cos(a0) >= 0 ? 'right' : 'left' });
    }
    group.add(blockerRoot);

    /* ---------------------------------------------------------------- */
    /* 反推气流可视化：从叶栅出口沿“向外 + 向前”方向喷出的粒子流线       */
    /* 只在展开时出现，密度与开度挂钩，用来把“折流”这件事画出来。         */
    /* ---------------------------------------------------------------- */
    const FLOW_N = 260;
    const flowPos = new Float32Array(FLOW_N * 3);
    const flowGeo = new T.BufferGeometry();
    flowGeo.setAttribute('position', new T.Float32BufferAttribute(flowPos, 3));
    const flowMat = new T.PointsMaterial({
      size: .075, map: C.tex.puff, transparent: true, opacity: 0,
      depthWrite: true, depthTest: true, blending: T.AdditiveBlending, color: 0x9fd9ff, toneMapped: false
    });
    const flow = new T.Points(flowGeo, flowMat);
    flow.frustumCulled = false;
    flow.visible = false;
    flow.userData.noPick = true;
    group.add(flow);

    const flowSeeds = [];
    /* 挂架在上方、机身在内侧，冷流只从外侧下半圈的叶栅喷出；
       离散成 9 束，读成“射流”而不是均匀撒开的星点，也不会穿过机翼蒙皮。 */
    const FLOW_LANES = 9;
    const flowBaseAngle = side > 0 ? 0 : Math.PI;
    const flowSweep = (side > 0 ? -1 : 1) * Math.PI * .44;
    for (let i = 0; i < FLOW_N; i++) {
      const lane = i % FLOW_LANES;
      flowSeeds.push({
        a: flowBaseAngle + flowSweep * ((lane + .5) / FLOW_LANES)
          + (Math.random() - .5) * .030,
        phase: Math.random(),
        spd: .62 + Math.random() * .34,
        rad: .92 + Math.random() * .12
      });
    }
    const flowBase = { z: -1.86, r: nacR(-1.86) + .16, time: 0 };

    function updateFlow(dt, open) {
      flowBase.time += dt;
      const op = clamp(open, 0, 1);
      const vis = op > .04;
      flow.visible = vis;
      if (!vis) return;
      flowMat.opacity = .55 * Math.min(1, op * 1.6);
      const t = flowBase.time;
      for (let i = 0; i < FLOW_N; i++) {
        const s = flowSeeds[i];
        const tau = (t * s.spd + s.phase) % 1;
        const dist = tau * 1.9;
        // 向前（+z）与向外（+r）都随行程加速，粒子快速离开短舱表面，
        // 主要分布在外侧前方空间，不与蒙皮重叠；半径封顶 ~2.5 不撞机翼。
        const zf = flowBase.z + dist * .46 + dist * dist * .10;
        const rad = flowBase.r + dist * (.55 + dist * .22);
        const ca = Math.cos(s.a), sa = Math.sin(s.a);
        flowGeo.attributes.position.setXYZ(i, ca * rad, sa * rad, zf);
      }
      flowGeo.attributes.position.needsUpdate = true;
    }

    eng.add(group);
    return {
      group: group,
      sleeve: sleeve,
      cascade: cascade,
      blockers: blockers,
      blockerRoot: blockerRoot,
      flow: flow,
      baseZ: baseZ,
      travel: .54,
      open: 0,
      target: 0,
      update: function (dt) {
        const o = this.open;
        blockerRoot.visible = o > .03;
        if (blockerRoot.visible) {
          // 绕切向铰链轴向内摆；门板自由端停在流道半途，6 片围成花瓣状，
          // 不互相交叠、也不越过轴心。负角度让弧面从贴壁向流道中心翻折。
          const ang = -o * .73;             // 42°
          blockers.forEach(function (b) {
            b.pivot.quaternion.setFromAxisAngle(b.hingeAxis, ang);
          });
        }
        updateFlow(dt, o);
      }
    };
  }

  /* 风扇整流罩：两扇 180° 半壳，铰链在 12 点方向，向下打开约 45°。
     每扇 = 外蒙皮 + 内衬 + 底边厚度条 + 铰链 + 锁扣；底边对缝处留 8 mm 缝，露出来像真实分缝。 */
  function buildFanCowl(eng, opts) {
    const profile = opts.profile;
    const hingeY = opts.hingeY;
    const group = new T.Group();
    group.name = 'fan-cowl';
    const doors = [];
    const gap = .008;

    [{ side: 1, a0: -Math.PI * .5, a1: Math.PI * .5 },
    { side: -1, a0: Math.PI * .5, a1: Math.PI * 1.5 }].forEach(function (cfg) {
      const a0 = cfg.side > 0 ? cfg.a0 + gap : cfg.a0 + gap;
      const a1 = cfg.side > 0 ? cfg.a1 - gap : cfg.a1 - gap;
      const hinge = new T.Group();
      hinge.position.set(0, hingeY, 0);

      const outerGeo = makeArcGeometry(profile, 30, a0, a1);
      outerGeo.translate(0, -hingeY, 0);
      const outer = new T.Mesh(outerGeo, C.mats.cowlShell);
      outer.castShadow = true;
      outer.receiveShadow = true;
      hinge.add(outer);

      const innerProfile = profile.map(function (p) { return { z: p.z, r: p.r - .046 }; });
      const innerGeo = makeArcGeometry(innerProfile, 26, a0, a1);
      innerGeo.translate(0, -hingeY, 0);
      const inner = new T.Mesh(innerGeo, C.mats.cowlInner);
      inner.castShadow = false;
      hinge.add(inner);

      /* 底边厚度条：把内外蒙皮的边缘封住，近看不至于是一张纸 */
      const rimAngle = cfg.side > 0 ? cfg.a0 : cfg.a1;
      const rimGeo = makeRimGeometry(profile, rimAngle, .046);
      rimGeo.translate(0, -hingeY, 0);
      const rim = new T.Mesh(rimGeo, C.mats.cowlSeam);
      hinge.add(rim);

      /* 3 个铰链 + 铰链座，挂在铰链轴线上一起转 */
      [-.92, -.10, .78].forEach(function (hz) {
        const barrel = new T.Mesh(new T.CylinderGeometry(.026, .026, .17, 10), C.mats.accessAlu);
        barrel.rotation.x = Math.PI / 2;
        barrel.position.set(0, .006, hz);
        hinge.add(barrel);
        const strap = new T.Mesh(new T.BoxGeometry(.075, .028, .13), C.mats.accessDark);
        strap.position.set(cfg.side * .052, -.012, hz);
        hinge.add(strap);
      });

      /* 锁扣：对缝上 4 个嵌入式锁，锁座 + 拉环（门局部坐标已整体下移 hingeY） */
      [-1.02, -.36, .42, 1.12].forEach(function (lz) {
        const r = nacelleRadius(lz) - .020;
        const plate = new T.Mesh(new T.BoxGeometry(.135, .026, .085), C.mats.cowlSeam);
        plate.position.set(0, -(r + hingeY), lz);
        hinge.add(plate);
        const handle = new T.Mesh(new T.TorusGeometry(.030, .0075, 5, 14, Math.PI * 1.3), C.mats.accessAlu);
        handle.rotation.x = Math.PI / 2;
        handle.rotation.z = Math.PI * .5;
        handle.position.set(0, -(r + hingeY) - .014, lz);
        hinge.add(handle);
      });

      group.add(hinge);
      doors.push({
        side: cfg.side,
        group: hinge,
        attach: new T.Vector3(cfg.side * .94, -2.22, -.30)
      });
    });
    eng.add(group);

    /* 撑杆：机匣固定座 → 伸缩主杆（粗外筒 + 细内杆）→ 折叠肘节 → 摆臂 → 门侧接头。
       门关时两杆折起收拢（肘节外凸），门开时随行程逐渐伸直撑住整流罩；
       膝点用 solveLink 按两连杆长度解算，不是简单的中点插值。 */
    const RING_Q = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), Math.PI / 2);
    const rods = doors.map(function (d) {
      const g = new T.Group();
      eng.add(g);
      const outer = unitTube(.038, C.mats.accessDark);   // 外筒（固定段）
      const inner = unitTube(.021, C.mats.chrome);       // 伸缩内杆
      const arm = unitTube(.026, C.mats.accessAlu);      // 折叠摆臂
      const knee = new T.Mesh(new T.SphereGeometry(.046, 10, 8), C.mats.accessAlu);
      const pin = new T.Mesh(new T.CylinderGeometry(.028, .028, .14, 10), C.mats.gearSteel);
      const mount = new T.Mesh(new T.BoxGeometry(.11, .10, .10), C.mats.gearAnodized);
      const clevis = makeClevis(.12, .12, .10, C.mats.gearAnodized);
      const springRings = [];
      for (let i = 0; i < 5; i++) {
        const ring = new T.Mesh(new T.TorusGeometry(.043, .009, 5, 12), C.mats.gearZinc);
        springRings.push(ring);
        g.add(ring);
      }
      [outer, inner, arm, knee, pin, mount, clevis].forEach(function (o) { g.add(o); });
      return {
        door: d, group: g, outer: outer, inner: inner, arm: arm,
        knee: knee, pin: pin, mount: mount, clevis: clevis, springRings: springRings,
        anchor: new T.Vector3(d.side * .52, -.78, -.30),
        hint: new T.Vector3(d.side * 1, -.45, 0)
      };
    });

    const state = { open: 0, target: 0 };

    function update(dt) {
      const damp = 1 - Math.exp(-(dt || .016) * 5.4);
      state.open += (state.target - state.open) * damp;
      if (Math.abs(state.target - state.open) < .0015) state.open = state.target;
      doors.forEach(function (d) {
        d.group.rotation.z = d.side * state.open * .80;
        d.group.updateMatrix();
      });
      const vis = state.open > .012;
      rods.forEach(function (r) {
        r.group.visible = vis;
        if (!vis) return;
        const tip = r.door.attach.clone().applyMatrix4(r.door.group.matrix);
        const d0 = r.anchor.distanceTo(tip);
        const armLen = .58;
        /* 主杆比“刚够到”多留 .28 m 余量：门关时肘节大幅外凸（折叠收拢），
           门开时余量被拉开、折角变小但仍明显 —— 这是撑杆能读成两段的关键。 */
        const boom = Math.max(.14, d0 - armLen + .28);
        const K = solveLink(r.anchor, tip, boom, armLen, r.hint);
        const u = K.clone().sub(r.anchor).normalize();
        const outerEnd = r.anchor.clone().addScaledVector(u, Math.min(.62, boom * .74));
        setTube(r.outer, r.anchor, outerEnd);
        setTube(r.inner, r.anchor.clone().addScaledVector(u, Math.min(.50, boom * .62)), K);
        setTube(r.arm, K, tip);
        r.knee.position.copy(K);
        const n = new T.Vector3().subVectors(tip, K).normalize();
        const pinDir = new T.Vector3().crossVectors(u, n);
        if (pinDir.lengthSq() < .01) pinDir.set(0, 0, 1);
        r.pin.quaternion.setFromUnitVectors(GEAR_UP, pinDir.normalize());
        r.pin.position.copy(K);
        r.mount.position.copy(r.anchor);
        r.clevis.position.copy(tip);
        /* 保持弹簧：5 个环套在外筒上，随外筒一起定向 */
        r.springRings.forEach(function (ring, i) {
          ring.position.copy(r.anchor).lerp(outerEnd, .24 + i * .13);
          ring.quaternion.copy(r.outer.quaternion).multiply(RING_Q);
        });
      });
    }
    update(0);
    return { group: group, doors: doors, rods: rods, state: state, update: update };
  }

  function buildEngine(id, sideName) {
    const side = sideName === 'left' ? -1 : 1;
    const group = new T.Group();
    group.name = id;
    const eng = new T.Group();
    eng.position.set(side * 5.92, 1.85, -1.72);
    group.add(eng);

    /* ---- 1. 进气唇口：抛光金属前缘 + 前段短舱 + 吸声内壁 ---- */
    const inletCowl = new T.Mesh(makeRevolutionZ([
      { z: 1.585, r: 1.095 }, { z: 1.552, r: 1.176 },
      { z: 1.470, r: 1.246 }, { z: 1.400, r: 1.272 }
    ], 44, null), C.mats.cowlShell);
    inletCowl.castShadow = true;
    inletCowl.receiveShadow = true;
    eng.add(inletCowl);

    const lip = new T.Mesh(new T.TorusGeometry(1.176, .058, 14, 52), C.mats.inletLip);
    lip.position.z = 1.552;
    lip.castShadow = true;
    eng.add(lip);

    /* 涵道分段：前段与后段是深色吸声壁，中段是风扇机匣金属筒。
       开盖时正对视线的是机匣金属，从进气口往里看仍然是深色通道。 */
    const ductFront = new T.Mesh(makeRevolutionZ([
      { z: 1.600, r: 1.104 }, { z: 1.300, r: 1.124 }, { z: 1.020, r: 1.098 }
    ], 40, null), C.mats.ductDark);
    ductFront.receiveShadow = false;
    eng.add(ductFront);

    const caseBand = new T.Mesh(makeRevolutionZ([
      { z: 1.020, r: 1.098 }, { z: .700, r: 1.052 }, { z: .100, r: 1.022 },
      { z: -.220, r: 1.012 }
    ], 40, null), C.mats.fanCase);
    caseBand.castShadow = false;
    eng.add(caseBand);

    const ductAft = new T.Mesh(makeRevolutionZ([
      { z: -.220, r: 1.012 }, { z: -.760, r: 1.000 }, { z: -1.360, r: .988 }
    ], 40, null), C.mats.ductDark);
    ductAft.receiveShadow = false;
    eng.add(ductAft);

    const caseFlange = new T.Mesh(new T.TorusGeometry(1.014, .014, 6, 46), C.mats.accessAlu);
    caseFlange.position.z = -.222;
    eng.add(caseFlange);
    const caseFlangeFwd = new T.Mesh(new T.TorusGeometry(1.100, .012, 6, 46), C.mats.accessAlu);
    caseFlangeFwd.position.z = 1.018;
    eng.add(caseFlangeFwd);

    /* ---- 2. 风扇整流罩（可开合） ---- */
    const cowlProfile = [1.396, 1.150, .850, .350, -.200, -.750, -1.080, -1.356].map(function (z) {
      return { z: z, r: nacelleRadius(z) + .004 };
    });
    const fanCowl = buildFanCowl(eng, { profile: cowlProfile, hingeY: 1.298 });

    /* ---- 3. 风扇：宽弦后掠叶片 + 平台环 + 带螺旋标记的整流锥 ---- */
    const fan = new T.Group();
    fan.position.z = .96;
    const fanBacking = new T.Mesh(new T.CircleGeometry(1.048, 48), C.mats.black);
    fanBacking.position.z = -.10;
    fan.add(fanBacking);
    const blades = makeBladeRing(makeFanBladeGeometry(), C.mats.fanBlade, 18);
    blades.castShadow = true;
    fan.add(blades);
    const bladeEdges = makeBladeRing(makeFanBladeEdgeGeometry(), C.mats.fanBladeEdge, 18);
    bladeEdges.userData.noShadow = true;
    fan.add(bladeEdges);
    const platform = new T.Mesh(makeRevolutionZ([
      { z: .17, r: .352 }, { z: .13, r: .406 }, { z: -.13, r: .406 }, { z: -.17, r: .352 }
    ], 40, null), C.mats.fanPlate);
    fan.add(platform);
    const spinner = new T.Mesh(new T.ConeGeometry(.334, .66, 30, 1), C.mats.spinner);
    spinner.rotation.x = Math.PI / 2;
    spinner.position.z = .40;
    spinner.castShadow = true;
    fan.add(spinner);
    const spinnerBase = new T.Mesh(new T.CylinderGeometry(.336, .336, .05, 26), C.mats.fanPlate);
    spinnerBase.rotation.x = Math.PI / 2;
    spinnerBase.position.z = .078;
    fan.add(spinnerBase);
    eng.add(fan);
    C.fans.push(fan);

    /* ---- 4. OGV：风扇后 22 片出口导流叶片，撑起真正的涵道 ---- */
    const ogv = new T.Group();
    ogv.position.z = -.86;
    const ogvGeo = makeAxialBladeGeometry(.742, 1.002, .150, .40, .12);
    ogv.add(makeBladeRing(ogvGeo, C.mats.fanCase, 22));
    const ogvHub = new T.Mesh(new T.TorusGeometry(.744, .014, 5, 34), C.mats.accessAlu);
    ogv.add(ogvHub);
    const ogvTip = new T.Mesh(new T.TorusGeometry(1.000, .012, 5, 44), C.mats.accessAlu);
    ogv.add(ogvTip);
    eng.add(ogv);

    /* ---- 5. 核心罩：涵道内壁，OGV 内侧到尾喷口 ---- */
    const coreCowl = new T.Mesh(makeRevolutionZ([
      { z: -.50, r: .748 }, { z: -1.00, r: .736 }, { z: -1.70, r: .722 },
      { z: -2.10, r: .700 }, { z: -2.40, r: .660 }
    ], 36, null), C.mats.coreCowl);
    coreCowl.castShadow = true;
    eng.add(coreCowl);

    /* ---- 6. 附件齿轮箱 / 起动机 / 泵 / 管路（开盖后可见） ---- */
    const acc = new T.Group();
    eng.add(acc);
    const agbPad = new T.Mesh(new T.BoxGeometry(.34, .07, .52), C.mats.accessAlu);
    agbPad.position.set(0, -1.012, -.34);
    acc.add(agbPad);
    const agb = new T.Mesh(new T.BoxGeometry(.30, .17, .44), C.mats.accessDark);
    agb.position.set(0, -1.128, -.34);
    acc.add(agb);
    const agbRib = new T.Mesh(new T.BoxGeometry(.32, .022, .06), C.mats.accessAlu);
    agbRib.position.set(0, -1.128, -.34);
    acc.add(agbRib);

    const starter = new T.Mesh(new T.CylinderGeometry(.086, .086, .30, 14), C.mats.accessAlu);
    starter.rotation.x = Math.PI / 2;
    starter.position.set(.01, -1.140, .06);
    acc.add(starter);
    const starterCap = new T.Mesh(new T.CylinderGeometry(.062, .070, .07, 12), C.mats.accessDark);
    starterCap.rotation.x = Math.PI / 2;
    starterCap.position.set(.01, -1.140, .235);
    acc.add(starterCap);

    [
      { x: .188, y: -1.170, z: -.44, r: .054, len: .22, mat: C.mats.accessAlu },
      { x: -.180, y: -1.170, z: -.28, r: .050, len: .20, mat: C.mats.accessDark },
      { x: .150, y: -1.108, z: -.80, r: .058, len: .19, mat: C.mats.accessAlu }
    ].forEach(function (p) {
      const pump = new T.Mesh(new T.CylinderGeometry(p.r, p.r, p.len, 12), p.mat);
      pump.rotation.x = Math.PI / 2;
      pump.position.set(p.x, p.y, p.z);
      acc.add(pump);
      const cap = new T.Mesh(new T.CylinderGeometry(p.r * .55, p.r * .55, .05, 10), C.mats.gearZinc);
      cap.rotation.x = Math.PI / 2;
      cap.position.set(p.x, p.y, p.z - p.len * .5 - .02);
      acc.add(cap);
    });

    /* 3 根带管夹的燃油 / 滑油 / 引气管 */
    const pipeSets = [
      { pts: [[.20, -1.215, .28], [.235, -1.235, -.20], [.245, -1.225, -.66], [.22, -1.190, -1.05]], r: .018, mat: C.mats.pipeFuel },
      { pts: [[-.19, -1.200, .26], [-.225, -1.225, -.24], [-.235, -1.215, -.70], [-.20, -1.170, -1.06]], r: .016, mat: C.mats.pipeSteel },
      { pts: [[.02, -1.048, .12], [.02, -1.062, -.30], [.045, -1.070, -.72], [.055, -1.030, -1.12]], r: .014, mat: C.mats.pipeSteel }
    ];
    pipeSets.forEach(function (set) {
      const pts = set.pts.map(function (p) { return new T.Vector3(p[0], p[1], p[2]); });
      acc.add(hoseRun(pts, set.r, set.mat));
    });

    /* 两根从机匣接到附件齿轮箱的支杆 */
    [[-.14, -.86], [.12, -.70]].forEach(function (b) {
      const strut = new T.Mesh(new T.BoxGeometry(.045, .16, .045), C.mats.accessAlu);
      strut.position.set(b[0], -.95, b[1]);
      strut.rotation.x = .18;
      acc.add(strut);
    });

    /* ---- 7. 吊挂：安装节、整流过渡、排水桅杆 ---- */
    const pylonShape = new T.Shape();
    pylonShape.moveTo(-.15, 1.52);
    pylonShape.lineTo(-2.68, 1.45);
    pylonShape.lineTo(-2.82, 1.16);
    pylonShape.lineTo(-1.15, 1.04);
    pylonShape.closePath();
    const pylonGeo = new T.ExtrudeGeometry(pylonShape, {
      depth: .3, steps: 1, bevelEnabled: true, bevelSize: .035,
      bevelThickness: .025, bevelSegments: 1
    });
    pylonGeo.translate(0, 0, -.15);
    pylonGeo.rotateY(-Math.PI / 2);
    const pylon = new T.Mesh(pylonGeo, C.mats.cowlShell);
    pylon.castShadow = true;
    pylon.userData.engineGhost = .045;
    eng.add(pylon);

    /* 前/后安装节：座 + 双耳片 + 销轴，是吊挂真正"抓住"发动机的地方 */
    [
      { z: -.12, y: 1.075, w: .22 },
      { z: -2.02, y: 1.020, w: .19 }
    ].forEach(function (m) {
      const pad = new T.Mesh(new T.BoxGeometry(.24, .09, m.w), C.mats.accessDark);
      pad.position.set(0, m.y + .03, m.z);
      pad.userData.engineGhost = .045;
      eng.add(pad);
      [-1, 1].forEach(function (s) {
        const lug = new T.Mesh(new T.BoxGeometry(.035, .13, m.w * .82), C.mats.gearSteel);
        lug.position.set(s * .062, m.y - .05, m.z);
        lug.userData.engineGhost = .045;
        eng.add(lug);
      });
      const pin = new T.Mesh(new T.CylinderGeometry(.026, .026, .20, 10), C.mats.accessAlu);
      pin.rotation.z = Math.PI / 2;
      pin.position.set(0, m.y - .05, m.z);
      pin.userData.engineGhost = .045;
      eng.add(pin);
    });

    /* 排水桅杆：短舱下侧的一根细管，末端带斜切口 */
    const drain = new T.Mesh(new T.CylinderGeometry(.017, .013, .19, 8), C.mats.pipeSteel);
    drain.position.set(0, -1.335, -1.30);
    drain.rotation.x = .16;
    eng.add(drain);
    const drainBase = new T.Mesh(new T.BoxGeometry(.05, .035, .06), C.mats.accessDark);
    drainBase.position.set(0, -1.245, -1.30);
    eng.add(drainBase);

    // engine label both sides
    [1, -1].forEach(function (sideOffset) {
      const decal = new T.Mesh(new T.PlaneGeometry(1.32, .27), new T.MeshBasicMaterial({
        map: C.tex.engine, transparent: true, depthWrite: false, toneMapped: false, side: T.DoubleSide
      }));
      decal.position.set(sideOffset * 1.335, .22, -.52);
      decal.rotation.y = sideOffset * Math.PI / 2;
      decal.userData.xrayFade = false;
      eng.add(decal);
      const accent = new T.Mesh(new T.BoxGeometry(.012, .05, .52), C.mats.coral);
      /* 贴在短舱表面（r≈1.32、下侧 34°），不要悬在机体外面 */
      const accA = -.56;
      accent.position.set(sideOffset * Math.cos(accA) * 1.326, Math.sin(accA) * 1.326, .18);
      accent.rotation.z = sideOffset > 0 ? accA : Math.PI - accA;

      eng.add(accent);
    });
    // pylon root fairing strip on the wing underside
    const pylonPad = new T.Mesh(new T.BoxGeometry(.7, .06, .9), C.mats.cowlShell);
    pylonPad.position.set(0, 1.18, -1.45);
    pylonPad.userData.engineGhost = .045;
    eng.add(pylonPad);
    const pylonCover = new T.Mesh(new T.BoxGeometry(.3, .2, 2.05), C.mats.cowlShell);
    pylonCover.position.set(0, 1.28, -1.55);
    pylonCover.rotation.x = -.03;
    pylonCover.userData.engineGhost = .045;
    eng.add(pylonCover);
    const pylonEdge = new T.Mesh(new T.BoxGeometry(.31, .045, .09), C.mats.darkMetal);
    pylonEdge.position.set(0, 1.38, -2.55);
    pylonEdge.userData.engineGhost = .045;
    eng.add(pylonEdge);

    const reverser = buildReverser(eng, side);

    const fanMembers = new Set();
    fan.traverse(function (obj) { fanMembers.add(obj); });
    const outerMeshes = [];
    eng.traverse(function (obj) {
      if ((obj.isMesh || obj.isInstancedMesh) && !fanMembers.has(obj)) outerMeshes.push(obj);
    });

    const coreInfo = buildEngineCore(eng, fan);
    coreInfo.outerMeshes = outerMeshes;
    coreInfo.reverser = reverser;
    coreInfo.fanCowl = fanCowl;
    coreInfo.ogv = ogv;
    coreInfo.acc = acc;

    registerPart(id, group);
    C.engineCores[id] = coreInfo;
    return group;
  }

  /* ------------------------------------------------------------------ */
  /* Tail surfaces                                                       */
  /* ------------------------------------------------------------------ */
  const HSTAB = {
    /* 根部内收到 x=.92、根弦收到 2.40：原来根部在 ±1.38、弦长 3.36，
       尾锥到 z≈-17 只剩 0.96 半宽，根部端面直接露在蒙皮外面。 */
    rootX: .92, tipX: 6.34,
    rootY: 6.02, tipY: 6.22,
    rootLE: -14.30, tipLE: -16.42,
    rootChord: 2.42, tipChord: 1.12,
    boxU: .80,
    stations: 12, foils: 10
  };

  function hstabStation(side, s) {
    s = clamp(s, 0, 1);
    return {
      x: side * lerp(HSTAB.rootX, HSTAB.tipX, s),
      y: lerp(HSTAB.rootY, HSTAB.tipY, s),
      le: lerp(HSTAB.rootLE, HSTAB.tipLE, s),
      chord: lerp(HSTAB.rootChord, HSTAB.tipChord, s),
      tc: lerp(.105, .09, s),
      s: s
    };
  }

  function hstabPoint(side, s, u, upper, offset) {
    const st = hstabStation(side, s);
    const yc = .008 * 4 * u * (1 - u) * st.chord;
    const yt = airfoilThickness(u, st.tc) * st.chord;
    return new T.Vector3(
      st.x,
      st.y + yc + (upper ? 1 : -1) * yt + (offset || 0),
      st.le - u * st.chord
    );
  }

  function buildHStab(id, sideName) {
    const side = sideName === 'left' ? -1 : 1;
    const group = new T.Group();
    const rings = HSTAB.stations;
    const M = HSTAB.foils;
    const ringSize = M * 2;
    const positions = [];
    const uvs = [];
    const indices = [];
    for (let i = 0; i < rings; i++) {
      const s = i / (rings - 1);
      for (let j = 0; j <= M; j++) {
        const u = HSTAB.boxU * .5 * (1 - Math.cos(Math.PI * j / M));
        const p = hstabPoint(side, s, u, true, 0);
        positions.push(p.x, p.y, p.z); uvs.push(j / M, s);
      }
      for (let j = M - 1; j >= 1; j--) {
        const u = HSTAB.boxU * .5 * (1 - Math.cos(Math.PI * j / M));
        const p = hstabPoint(side, s, u, false, 0);
        positions.push(p.x, p.y, p.z); uvs.push(j / M, s);
      }
    }
    for (let i = 0; i < rings - 1; i++) {
      for (let j = 0; j < ringSize; j++) {
        const jn = (j + 1) % ringSize;
        const a = i * ringSize + j;
        const b = i * ringSize + jn;
        const c = (i + 1) * ringSize + j;
        const d = (i + 1) * ringSize + jn;
        if (side > 0) indices.push(a, c, b, b, c, d);
        else indices.push(a, b, c, b, d, c);
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mesh = new T.Mesh(geo, C.mats.shell);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    // cap tips / roots
    [0, 1].forEach(function (s) {
      const st = hstabStation(side, s);
      const pts = [];
      for (let j = 0; j <= M; j++) {
        const u = HSTAB.boxU * .5 * (1 - Math.cos(Math.PI * j / M));
        pts.push(hstabPoint(side, s, u, true, 0));
      }
      for (let j = M - 1; j >= 1; j--) {
        const u = HSTAB.boxU * .5 * (1 - Math.cos(Math.PI * j / M));
        pts.push(hstabPoint(side, s, u, false, 0));
      }
      const center = new T.Vector3(st.x, st.y, st.le - st.chord * .5);
      const arr = [center.x, center.y, center.z];
      pts.forEach(function (p) { arr.push(p.x, p.y, p.z); });
      const idx = [];
      for (let i = 0; i < pts.length; i++) idx.push(0, 1 + i, 1 + ((i + 1) % pts.length));
      const capGeo = new T.BufferGeometry();
      capGeo.setAttribute('position', new T.Float32BufferAttribute(arr, 3));
      capGeo.setIndex(idx);
      capGeo.computeVertexNormals();
      const cap = new T.Mesh(capGeo, s === 1 ? C.mats.shell : C.mats.panel);
      cap.castShadow = true;
      group.add(cap);
    });
    // elevator hinge + trim seam
    const seam = [];
    for (let i = 0; i <= 18; i++) {
      const s = lerp(.06, .94, i / 18);
      seam.push(hstabPoint(side, s, HSTAB.boxU + .004, true, .013));
    }
    group.add(new T.Line(new T.BufferGeometry().setFromPoints(seam), new T.LineBasicMaterial({ color: 0x354c56, transparent: true, opacity: .42 })));
    addHingedSurface(group, {
      point: hstabPoint, side: side, s0: .055, s1: .945,
      u0: HSTAB.boxU + .006, u1: .995, off: .004,
      kind: 'elevator', max: 25, rows: 10, cols: 5, material: C.mats.control, part: 'hstab'
    });
    addHingedSurface(group, {
      point: hstabPoint, side: side, s0: .945, s1: .998,
      u0: HSTAB.boxU + .004, u1: .996, off: .004,
      kind: 'static', max: 0, rows: 2, cols: 3, static: true
    });
    // horizontal stabiliser static dischargers
    [.35, .52, .68, .82, .93].forEach(function (ss) {
      const st = hstabStation(side, ss);
      addWick(group, st.x, st.y + .01, st.le - st.chord - .01, .15);
    });
    registerPart(id, group);
    return group;
  }

  /* ------------------------------------------------------------------ */
  /* Vertical tail — 翼型放样 / 根部整流 / 方向舵                          */
  /* ------------------------------------------------------------------ */
  /* 之前垂尾是一块 ExtrudeGeometry 挤出的等厚板：前缘是斜切的平面，
     根部与机身的关系是一条硬折线，方向舵又是另一块错开放置的板，所以
     从任何角度看都是"一块插进尾巴的板子"。这里改成真正的翼型放样：
     展向逐站给出前缘/弦长/相对厚度，每站生成一圈闭合剖面再缝合。 */
  const FIN = {
    rootY: 5.30,          // 根部埋在机身里，交界线由蒙皮决定
    tipY: 11.42,
    rootLE: -10.86,
    tipLE: -14.24,
    rootChord: 5.16,
    tipChord: 1.84,
    tcRoot: .128,
    tcTip: .098,
    hingeU: .715,         // 方向舵铰链的弦向位置
    rudderTop: .935,      // 方向舵上端（再往上是固定的翼尖段）
    rudderGap: .011,
    tipRound: .28
  };
  const FIN_SPAN = FIN.tipY - FIN.rootY;

  function finStation(s) {
    s = clamp(s, 0, 1);
    return {
      y: lerp(FIN.rootY, FIN.tipY, s),
      le: lerp(FIN.rootLE, FIN.tipLE, s),
      chord: lerp(FIN.rootChord, FIN.tipChord, s),
      tc: lerp(FIN.tcRoot, FIN.tcTip, s),
      s: s
    };
  }

  /* 圆头翼尖：最后 tipRound 米内弦长按椭圆收缩，端部不再是一块平板的端面。
     展向位置用 sin 取值后，收缩系数正好是 cos，曲线是真正的椭圆。 */
  function finTipScale(s) {
    const y = lerp(FIN.rootY, FIN.tipY, s);
    const start = FIN.tipY - FIN.tipRound;
    if (y <= start) return 1;
    const t = clamp((y - start) / FIN.tipRound, 0, 1);
    return Math.sqrt(Math.max(0, 1 - t * t));
  }

  function finSection(s) {
    const st = finStation(s);
    const k = finTipScale(s);
    const chord = Math.max(.02, st.chord * k);
    const mid = st.le - st.chord * .5;
    return { y: st.y, le: mid + chord * .5, chord: chord, tc: st.tc };
  }

  /* 垂尾剖面点：厚度方向是 X（左右两侧），弦向是 -Z。
     靠近蒙皮的一段把厚度放出来一点：根部因此是一条渐渐张开的过渡，
     而不是"一块板插进机身"的硬折线 —— 而且它长在同一个放样体上，
     不会像单独补的一块整流片那样出现接缝。 */
  function finPoint(s, u, upper, off) {
    const st = finSection(s);
    const z = st.le - u * st.chord;
    const p = profileAt(z);
    const skinTop = p.cy + p.ry;
    const t = clamp((skinTop + .95 - st.y) / .95, 0, 1);
    const flare = 1 + .55 * t * t;
    const xt = airfoilThickness(u, st.tc) * st.chord * flare;
    return new T.Vector3(
      (upper ? 1 : -1) * (xt + (off || 0)),
      st.y,
      z
    );
  }

  /* 铰链点：u 固定时 z 随展向线性变化，因此铰链线是一条真正的直线。 */
  function finHingePoint(s) {
    const st = finStation(s);
    return new T.Vector3(0, st.y, st.le - FIN.hingeU * st.chord);
  }

  /* 一段弦向剖面环（上表面 u0→u1，下表面 u1→u0），首尾在 u0 处闭合。 */
  function finRing(s, u0, u1, cols) {
    const ring = [finPoint(s, u0, true, 0)];
    for (let j = 1; j <= cols; j++) ring.push(finPoint(s, lerp(u0, u1, j / cols), true, 0));
    ring.push(finPoint(s, u1, false, 0));
    for (let j = cols - 1; j >= 1; j--) ring.push(finPoint(s, lerp(u0, u1, j / cols), false, 0));
    return ring;
  }

  /* 统一的走线方向：绕质心算一遍有向体积，整体反了就翻过来。 */
  function orientOutward(geo) {
    const pos = geo.attributes.position;
    const idx = geo.index;
    if (!idx) return geo;
    const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3();
    const n = new T.Vector3(), e1 = new T.Vector3(), e2 = new T.Vector3();
    const centre = new T.Vector3();
    for (let i = 0; i < pos.count; i++) {
      centre.x += pos.getX(i); centre.y += pos.getY(i); centre.z += pos.getZ(i);
    }
    centre.multiplyScalar(1 / Math.max(1, pos.count));
    let total = 0;
    for (let i = 0; i < idx.count; i += 3) {
      a.fromBufferAttribute(pos, idx.getX(i));
      b.fromBufferAttribute(pos, idx.getX(i + 1));
      c.fromBufferAttribute(pos, idx.getX(i + 2));
      n.copy(e1.subVectors(b, a)).cross(e2.subVectors(c, a));
      e1.copy(a).add(b).add(c).multiplyScalar(1 / 3).sub(centre);
      total += n.dot(e1);
    }
    if (total < 0) {
      const arr = idx.array;
      for (let i = 0; i < arr.length; i += 3) {
        const t = arr[i + 1]; arr[i + 1] = arr[i + 2]; arr[i + 2] = t;
      }
      idx.needsUpdate = true;
    }
    return geo;
  }

  function loftRings(rings, opts) {
    opts = opts || {};
    const N = rings[0].length;
    const R = rings.length;
    const pos = [];
    const uvs = [];
    const idx = [];
    for (let i = 0; i < R; i++) {
      for (let j = 0; j < N; j++) {
        const p = rings[i][j];
        pos.push(p.x, p.y, p.z);
        uvs.push(j / N, i / (R - 1));
      }
    }
    for (let i = 0; i < R - 1; i++) {
      for (let j = 0; j < N; j++) {
        const jn = (j + 1) % N;
        const a = i * N + j;
        const b = i * N + jn;
        const c = (i + 1) * N + j;
        const d = (i + 1) * N + jn;
        idx.push(a, b, c, b, d, c);
      }
    }
    const cap = function (ri, reverse) {
      const base = pos.length / 3;
      const c = new T.Vector3();
      for (let j = 0; j < N; j++) c.add(rings[ri][j]);
      c.multiplyScalar(1 / N);
      pos.push(c.x, c.y, c.z); uvs.push(.5, .5);
      for (let j = 0; j < N; j++) {
        const p = rings[ri][j];
        pos.push(p.x, p.y, p.z);
        uvs.push(j / N, ri === 0 ? 0 : 1);
      }
      for (let j = 0; j < N; j++) {
        const a = base + 1 + j;
        const b = base + 1 + ((j + 1) % N);
        if (reverse) idx.push(base, b, a);
        else idx.push(base, a, b);
      }
    };
    if (opts.capStart !== false) cap(0, true);
    if (opts.capEnd !== false) cap(R - 1, false);
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
    geo.setIndex(idx);
    orientOutward(geo);
    geo.computeVertexNormals();
    return geo;
  }

  /* 网格曲面：rows[i][j]，按参考方向决定绕序（用于单面的整流片与贴花）。 */
  function gridSurface(rows, refDir, flipU) {
    const nr = rows.length;
    const nc = rows[0].length;
    const pos = [];
    const uvs = [];
    const idx = [];
    for (let i = 0; i < nr; i++) {
      for (let j = 0; j < nc; j++) {
        const p = rows[i][j];
        pos.push(p.x, p.y, p.z);
        uvs.push(flipU ? 1 - j / (nc - 1) : j / (nc - 1), i / (nr - 1));
      }
    }
    const ref = refDir || new T.Vector3(0, 1, 0);
    const n = new T.Vector3(), e1 = new T.Vector3(), e2 = new T.Vector3();
    for (let i = 0; i < nr - 1; i++) {
      for (let j = 0; j < nc - 1; j++) {
        const a = i * nc + j;
        const b = a + 1;
        const c = a + nc;
        const d = c + 1;
        n.copy(e1.subVectors(rows[i][j + 1], rows[i][j]))
          .cross(e2.subVectors(rows[i + 1][j], rows[i][j]));
        /* (a, b, c) 的法线是 e1×e2；这里要按参考方向选绕序，否则单面片会被背面剔除 */
        if (n.dot(ref) >= 0) idx.push(a, b, c, b, d, c);
        else idx.push(a, c, b, b, c, d);
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  function buildVerticalTail() {
    const group = new T.Group();
    group.name = 'vtail';
    const COLS = 14;
    const sTip = 1 - FIN.tipRound / FIN_SPAN;

    /* ---- 固定段：前缘到铰链（含圆头翼尖） ---- */
    const bodyS = [];
    for (let i = 0; i <= 18; i++) bodyS.push(sTip * i / 18);
    [.35, .62, .85, 1.05, 1.22, 1.38, 1.50, 1.545].forEach(function (th) {
      const y = FIN.tipY - FIN.tipRound + FIN.tipRound * Math.sin(th);
      bodyS.push(clamp((y - FIN.rootY) / FIN_SPAN, 0, 1));
    });
    const finGeo = loftRings(bodyS.map(function (s) {
      return finRing(s, 0, FIN.hingeU, COLS);
    }), { capStart: true, capEnd: true });
    const fin = new T.Mesh(finGeo, C.mats.coral);
    fin.castShadow = true;
    fin.receiveShadow = true;
    fin.userData.xrayFade = true;
    group.add(fin);

    /* ---- 翼尖后段：方向舵上端以上的固定部分，补齐铰链之后的那块 ---- */
    const teS = [FIN.rudderTop];
    bodyS.forEach(function (s) { if (s > FIN.rudderTop + 1e-6) teS.push(s); });
    const teGeo = loftRings(teS.map(function (s) {
      return finRing(s, FIN.hingeU, 1, COLS);
    }), { capStart: true, capEnd: true });
    const teMesh = new T.Mesh(teGeo, C.mats.coral);
    teMesh.castShadow = true;
    teMesh.receiveShadow = true;
    teMesh.userData.xrayFade = true;
    group.add(teMesh);

    /* ---- 方向舵：与固定段同一套剖面，绕铰链线转 ---- */
    const rudS = [];
    for (let i = 0; i <= 8; i++) rudS.push(FIN.rudderTop * i / 8);
    const rudGeo = loftRings(rudS.map(function (s) {
      return finRing(s, FIN.hingeU + FIN.rudderGap, 1, COLS);
    }), { capStart: true, capEnd: true });

    const hingeA = finHingePoint(0);
    const hingeB = finHingePoint(FIN.rudderTop);
    const rDir = new T.Vector3().subVectors(hingeB, hingeA).normalize();
    const rQuat = new T.Quaternion().setFromUnitVectors(new T.Vector3(1, 0, 0), rDir);
    const rInv = rQuat.clone().invert();
    const rPos = rudGeo.attributes.position;
    const v = new T.Vector3();
    for (let i = 0; i < rPos.count; i++) {
      v.fromBufferAttribute(rPos, i).sub(hingeA).applyQuaternion(rInv);
      rPos.setXYZ(i, v.x, v.y, v.z);
    }
    rPos.needsUpdate = true;
    rudGeo.computeVertexNormals();
    rudGeo.computeBoundingSphere();

    const rPivot = new T.Group();
    rPivot.position.copy(hingeA);
    rPivot.quaternion.copy(rQuat);
    const rHinge = new T.Group();
    rPivot.add(rHinge);
    const rudder = new T.Mesh(rudGeo, C.mats.coralSoft);
    rudder.castShadow = true;
    rudder.receiveShadow = true;
    rudder.userData.xrayFade = true;
    rHinge.add(rudder);
    group.add(rPivot);

    /* ---- 方向舵后缘静电荷放电器（挂在铰链组上，随舵面偏转） ---- */
    [.10, .30, .52, .74, .89].forEach(function (ss) {
      const s = FIN.rudderTop * ss;
      const p = finPoint(s, .992, true, 0);
      const q = new T.Vector3(p.x, p.y, p.z - .17);
      addWickBetween(rHinge,
        p.clone().sub(hingeA).applyQuaternion(rInv),
        q.sub(hingeA).applyQuaternion(rInv));
    });

    /* ---- 方向舵控制通道 ---- */
    const midS = FIN.rudderTop * .45;
    const mid = finPoint(midS, .90, true, 0);
    const rLocal = mid.clone().sub(hingeA).applyQuaternion(rInv);
    const rProbe = rLocal.clone()
      .applyQuaternion(new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), .25))
      .applyQuaternion(rQuat).add(hingeA);
    C.controls.push({
      kind: 'rudder', side: 'right', part: 'vtail',
      pivot: rPivot, hinge: rHinge, mesh: rudder,
      sign: (rProbe.x - mid.x) >= 0 ? -1 : 1, max: 25
    });

    /* ---- 铰链缝：沿真实铰链线画两条细线，代替原来的直切缝 ---- */
    [1, -1].forEach(function (side) {
      const pts = [];
      for (let i = 0; i <= 18; i++) {
        pts.push(finPoint(lerp(.015, FIN.rudderTop, i / 18), FIN.hingeU, side > 0, .004));
      }
      const line = new T.Line(new T.BufferGeometry().setFromPoints(pts), new T.LineBasicMaterial({
        color: 0x8f3a28, transparent: true, opacity: .5
      }));
      line.userData.xrayFade = true;
      group.add(line);
    });


    /* ---- 涂装：贴合垂尾曲面的弧形贴片，不再是悬空的平面 ---- */
    [1, -1].forEach(function (sideSign) {
      const rows = [];
      for (let i = 0; i <= 12; i++) {
        const s = lerp(.30, .735, i / 12);
        const row = [];
        for (let j = 0; j <= 10; j++) {
          const u = lerp(.11, .60, j / 10);
          row.push(finPoint(s, u, sideSign > 0, .013));
        }
        rows.push(row);
      }
      const mesh = new T.Mesh(gridSurface(rows, new T.Vector3(sideSign, 0, 0), sideSign < 0),
        new T.MeshBasicMaterial({
          map: C.tex.tail, transparent: true, depthWrite: false,
          side: T.FrontSide, toneMapped: false
        }));
      mesh.userData.noShadow = true;
      mesh.userData.xrayFade = true;
      group.add(mesh);
    });

    /* 垂尾顶不挂灯。原来这里有一顆白球当"尾灯"，但 A320 的尾部频闪在尾锥末端，
       垂尾顶端是干净的 —— 顶上多一颗球，从侧面看会像"垂尾被扎了个针"。
       尾部频闪和 LOGO 灯统一放到 buildExternalLights() 里，按尾锥/平尾根的实际
       位置布置。 */

    registerPart('vtail', group);
    return group;
  }

  /* ------------------------------------------------------------------ */
  /* Electrical system overlay                                           */
  /* ------------------------------------------------------------------ */
  // Drawn as an emissive, depth-independent overlay so the components read
  // through the airframe the way a systems schematic would.
  function buildHydraulic() {
    const group = new T.Group();
    group.name = 'hydraulic-overlay';
    group.visible = false;
    const items = { group: group, lines: [], pumps: [], reservoirs: [], accumulators: [] };
    const lineMats = {
      green: new T.MeshBasicMaterial({ color: 0x63d58a, transparent: true, opacity: .95, depthTest: false, depthWrite: false, toneMapped: false }),
      blue: new T.MeshBasicMaterial({ color: 0x63a9ef, transparent: true, opacity: .95, depthTest: false, depthWrite: false, toneMapped: false }),
      yellow: new T.MeshBasicMaterial({ color: 0xf1c45b, transparent: true, opacity: .95, depthTest: false, depthWrite: false, toneMapped: false })
    };
    items.lineMats = lineMats;
    const marker = function (x, y, z, mat) {
      const m = new T.Mesh(new T.SphereGeometry(.15, 14, 10), mat);
      m.position.set(x, y, z);
      m.renderOrder = 8;
      m.userData.noShadow = true;
      group.add(m);
      return m;
    };
    const add = function (obj, parent) {
      (parent || group).add(obj);
      obj.traverse(function (o) {
        if (o.isMesh) {
          o.castShadow = false;
          o.receiveShadow = false;
          o.renderOrder = 6;
        }
      });
      return obj;
    };
    const pipe = function (points, mat, radius) {
      const curve = new T.CatmullRomCurve3(points);
      const mesh = new T.Mesh(new T.TubeGeometry(curve, 30, radius || .015, 5, false), mat);
      mesh.userData.hydraulicLine = true;
      add(mesh);
      items.lines.push(mesh);
      return mesh;
    };
    const reservoir = function (x, y, z, mat) {
      const g = new T.Group();
      const tank = new T.Mesh(new T.CylinderGeometry(.16, .16, .46, 12), mat);
      tank.rotation.z = Math.PI / 2;
      tank.position.set(x, y, z);
      g.add(tank);
      const cap = new T.Mesh(new T.CylinderGeometry(.19, .19, .06, 12), C.mats.hydSteel);
      cap.rotation.z = Math.PI / 2;
      cap.position.set(x, y, z);
      g.add(cap);
      const band = new T.Mesh(new T.TorusGeometry(.165, .015, 5, 14), C.mats.hydDark);
      band.rotation.y = Math.PI / 2;
      band.position.set(x + .18, y, z);
      g.add(band);
      add(g);
      items.reservoirs.push(g);
      return g;
    };
    const pump = function (x, y, z, mat) {
      const g = new T.Group();
      const body = new T.Mesh(new T.CylinderGeometry(.09, .09, .28, 10), C.mats.hydDark);
      body.rotation.z = Math.PI / 2;
      body.position.set(x, y, z);
      g.add(body);
      const end = new T.Mesh(new T.CylinderGeometry(.11, .11, .05, 10), C.mats.hydSteel);
      end.rotation.z = Math.PI / 2;
      end.position.set(x + .16, y, z);
      g.add(end);
      const line = new T.Mesh(new T.TorusGeometry(.10, .012, 5, 12, Math.PI), C.mats.hydSteel);
      line.position.set(x, y + .08, z);
      g.add(line);
      add(g);
      items.pumps.push(g);
      return g;
    };
    const accumulator = function (x, y, z, mat) {
      const g = new T.Group();
      const body = new T.Mesh(new T.CylinderGeometry(.10, .10, .28, 10), mat);
      body.position.set(x, y, z);
      g.add(body);
      const cap = new T.Mesh(new T.SphereGeometry(.10, 10, 8), C.mats.hydSteel);
      cap.position.set(x, y + .14, z);
      g.add(cap);
      add(g);
      items.accumulators.push(g);
      return g;
    };

    // Green: left engine pump, left gear / left flight controls.
    reservoir(1.02, 3.42, 2.8, C.mats.hydGreen);
    pump(-5.2, 2.55, -1.45, C.mats.hydGreen);
    accumulator(-3.0, 2.05, -3.25, C.mats.hydGreen);
    pipe([
      new T.Vector3(1.02, 3.42, 2.8), new T.Vector3(1.15, 3.2, 1.2),
      new T.Vector3(-1.25, 2.7, -2.5), new T.Vector3(-5.2, 2.55, -1.45)
    ], lineMats.green, .036);
    pipe([
      new T.Vector3(-5.2, 2.55, -1.45), new T.Vector3(-4.0, 2.1, -2.3),
      new T.Vector3(-3.0, 2.05, -3.25)
    ], lineMats.green, .030);
    marker(1.02, 3.42, 2.8, lineMats.green);
    marker(-5.2, 2.55, -1.45, lineMats.green);
    marker(-3.0, 2.05, -3.25, lineMats.green);

    // Blue: right engine pump, right gear / right flight controls.
    reservoir(-1.02, 3.42, 2.35, C.mats.hydBlue);
    pump(5.2, 2.55, -1.45, C.mats.hydBlue);
    accumulator(3.0, 2.05, -3.25, C.mats.hydBlue);
    pipe([
      new T.Vector3(-1.02, 3.42, 2.35), new T.Vector3(-1.1, 3.2, .9),
      new T.Vector3(1.35, 2.7, -2.2), new T.Vector3(5.2, 2.55, -1.45)
    ], lineMats.blue, .036);
    pipe([
      new T.Vector3(5.2, 2.55, -1.45), new T.Vector3(4.0, 2.1, -2.3),
      new T.Vector3(3.0, 2.05, -3.25)
    ], lineMats.blue, .030);
    marker(-1.02, 3.42, 2.35, lineMats.blue);
    marker(5.2, 2.55, -1.45, lineMats.blue);
    marker(3.0, 2.05, -3.25, lineMats.blue);

    // Yellow: electric pump / APU-side circuit / cargo door and brake supply.
    reservoir(0, 3.18, -2.55, C.mats.hydYellow);
    pump(0, 2.92, -3.15, C.mats.hydYellow);
    accumulator(0, 2.25, 2.7, C.mats.hydYellow);
    pipe([
      new T.Vector3(0, 3.18, -2.55), new T.Vector3(0, 2.92, -3.15),
      new T.Vector3(0, 2.7, 0.2), new T.Vector3(0, 2.25, 2.7)
    ], lineMats.yellow, .036);
    marker(0, 3.18, -2.55, lineMats.yellow);
    marker(0, 2.92, -3.15, lineMats.yellow);
    marker(0, 2.25, 2.7, lineMats.yellow);

    /* 到起落架的支线：让三条回路都真的“落到”起落架区 */
    pipe([
      new T.Vector3(-3.0, 2.05, -4.82), new T.Vector3(-3.12, 1.55, -4.62),
      new T.Vector3(-3.14, 1.02, -4.60)
    ], lineMats.green, .030);
    pipe([
      new T.Vector3(3.0, 2.05, -4.82), new T.Vector3(3.12, 1.55, -4.62),
      new T.Vector3(3.14, 1.02, -4.60)
    ], lineMats.blue, .030);
    pipe([
      new T.Vector3(0, 2.25, 2.7), new T.Vector3(0, 2.72, 6.0),
      new T.Vector3(0, 2.6, 9.1), new T.Vector3(0, 1.95, 9.36)
    ], lineMats.yellow, .030);
    marker(-3.14, 1.02, -4.60, lineMats.green);
    marker(3.14, 1.02, -4.60, lineMats.blue);
    marker(0, 1.95, 9.36, lineMats.yellow);

    // PTU between Green and Blue in the belly.
    const ptu = new T.Mesh(new T.BoxGeometry(.24, .18, .34), C.mats.hydSteel);
    ptu.position.set(0, 3.15, 1.15);
    add(ptu);
    pipe([
      new T.Vector3(0, 3.15, 1.15), new T.Vector3(-.8, 3.3, 2.35)
    ], lineMats.yellow, .026);

    // service/test panel in the belly
    const testPanel = new T.Mesh(new T.BoxGeometry(.34, .22, .10), C.mats.hydDark);
    testPanel.position.set(0, 3.12, 4.1);
    add(testPanel);
    [[-.1, .05], [.1, .05], [-.1, -.05], [.1, -.05]].forEach(function (p) {
      const gauge = new T.Mesh(new T.CylinderGeometry(.026, .026, .02, 10), C.mats.hydSteel);
      gauge.rotation.x = Math.PI / 2;
      gauge.position.set(p[0], 3.12 + p[1], 4.16);
      add(gauge);
    });

    group.visible = false;
    C.root.add(group);
    items.setVisible = function (on) {
      group.visible = !!on;
    };
    items.setCircuit = function (circuit, live) {
      const mat = lineMats[circuit];
      if (mat) mat.opacity = live ? .95 : .14;
    };
    C.hydraulic = items;
    return items;
  }

  /* ------------------------------------------------------------------ */
  /* Fuel system (ATA 28)                                                */
  /* ------------------------------------------------------------------ */
  /* 燃油系统视图：两侧机翼油箱、中央油箱、四个供油泵、交输活门、
     单点加油口与到发动机 / APU 的供油管。油箱用一组半透明"油面切片"
     表达油量——调 opacity 就等于调油量，比画一个实心盒子更好读。 */
  function buildFuel() {
    const group = new T.Group();
    group.name = 'fuel-overlay';
    group.visible = false;
    const items = { tanks: {}, pumps: {}, lines: [], group: group };

    const tankMat = function () {
      return new T.MeshBasicMaterial({
        color: 0x7fe0b0, transparent: true, opacity: .16,
        depthTest: false, depthWrite: false, side: T.DoubleSide, toneMapped: false
      });
    };
    const mats = {
      left: tankMat(),
      center: tankMat(),
      right: tankMat(),
      line: new T.MeshBasicMaterial({ color: 0x8fe6bb, transparent: true, opacity: .9, depthTest: false, depthWrite: false, toneMapped: false }),
      pipeIdle: new T.MeshBasicMaterial({ color: 0x5c7a72, transparent: true, opacity: .5, depthTest: false, depthWrite: false, toneMapped: false }),
      valveOpen: new T.MeshBasicMaterial({ color: 0x8ce8f2, transparent: true, opacity: .95, depthTest: false, depthWrite: false, toneMapped: false }),
      valveShut: new T.MeshBasicMaterial({ color: 0x5a6b70, transparent: true, opacity: .95, depthTest: false, depthWrite: false, toneMapped: false }),
      pumpOn: new T.MeshBasicMaterial({ color: 0x9ff0c8, transparent: true, opacity: .95, depthTest: false, depthWrite: false, toneMapped: false }),
      pumpOff: new T.MeshBasicMaterial({ color: 0x4c5f5b, transparent: true, opacity: .9, depthTest: false, depthWrite: false, toneMapped: false })
    };
    items.mats = mats;

    const add = function (mesh) {
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.renderOrder = 6;
      mesh.userData.noShadow = true;
      group.add(mesh);
      return mesh;
    };
    const pipe = function (points, mat, radius) {
      const curve = new T.CatmullRomCurve3(points);
      const mesh = add(new T.Mesh(new T.TubeGeometry(curve, 26, radius || .014, 5, false), mat));
      items.lines.push(mesh);
      return mesh;
    };
    const valve = function (x, y, z, mat) {
      const g = new T.Group();
      const body = add(new T.Mesh(new T.CylinderGeometry(.055, .055, .12, 10), mat));
      body.rotation.z = Math.PI / 2;
      body.position.set(x, y, z);
      const cap = add(new T.Mesh(new T.SphereGeometry(.038, 8, 6), mats.valveShut));
      cap.position.set(x + .07, y, z);
      return { body: body, cap: cap };
    };
    const pump = function (x, y, z, mat) {
      const b = add(new T.Mesh(new T.CylinderGeometry(.06, .06, .2, 10), mat));
      b.rotation.z = Math.PI / 2;
      b.position.set(x, y, z);
      const c = add(new T.Mesh(new T.CylinderGeometry(.075, .075, .04, 10), C.mats.hydSteel));
      c.rotation.z = Math.PI / 2;
      c.position.set(x + .11, y, z);
      return { body: b, meshes: [b, c] };
    };

    /* 两侧机翼油箱：沿翼盒取 8 片半透明剖面 */
    [['left', -1], ['right', 1]].forEach(function (pair) {
      const name = pair[0], side = pair[1];
      const holder = new T.Group();
      for (let i = 0; i < 8; i++) {
        const s = .08 + i * .085;
        const m = add(new T.Mesh(wingRibGeometry(side, s, .012, .075), mats[name]));
        m.userData.tankSlice = name;
      }
      items.tanks[name] = holder;
    });

    /* 中央油箱：翼盒中央的一段半透明盒体 */
    const center = add(new T.Mesh(new T.BoxGeometry(3.1, .46, 2.5), mats.center));
    center.position.set(0, 3.16, .55);
    items.tanks.center = center;

    /* 供油泵：每侧两台，装在翼根翼盒里 */
    items.pumps.left1 = pump(-3.05, 3.06, -.45, mats.pumpOn);
    items.pumps.left2 = pump(-3.05, 2.94, -.05, mats.pumpOn);
    items.pumps.right1 = pump(3.05, 3.06, -.45, mats.pumpOn);
    items.pumps.right2 = pump(3.05, 2.94, -.05, mats.pumpOn);

    /* 交输活门 */
    items.xfeed = valve(0, 2.98, -1.15, mats.valveOpen);
    items.lpValveL = valve(-2.35, 2.86, -1.5, mats.valveOpen);
    items.lpValveR = valve(2.35, 2.86, -1.5, mats.valveOpen);

    /* 供油管：翼根 → 发动机 */
    [-1, 1].forEach(function (side) {
      pipe([
        new T.Vector3(side * 3.05, 3.0, -.25),
        new T.Vector3(side * 4.15, 2.62, -.9),
        new T.Vector3(side * 5.35, 2.36, -1.35),
        new T.Vector3(side * 5.9, 2.3, -1.5)
      ], mats.line, .018);
      /* 交输管：翼根 ↔ 中央 */
      pipe([
        new T.Vector3(side * 3.05, 3.0, -.25),
        new T.Vector3(side * 1.6, 3.05, -.85),
        new T.Vector3(0, 2.98, -1.15)
      ], mats.line, .014);
    });
    /* APU 供油：左翼 → 尾锥 */
    pipe([
      new T.Vector3(-2.4, 3.0, -.6),
      new T.Vector3(-1.3, 3.5, -3.2),
      new T.Vector3(-.5, 4.5, -9.5),
      new T.Vector3(-.15, 5.2, -16.6)
    ], mats.pipeIdle, .011);

    /* 单点加油口：右翼根下方 */
    const adapter = add(new T.Mesh(new T.CylinderGeometry(.11, .11, .05, 14), C.mats.accessAlu));
    adapter.position.set(2.45, 2.62, 1.55);
    const ring = add(new T.Mesh(new T.TorusGeometry(.115, .012, 6, 18), mats.valveOpen));
    ring.rotation.x = Math.PI / 2;
    ring.position.set(2.45, 2.58, 1.55);
    items.refuel = { adapter: adapter, ring: ring };

    group.visible = false;
    C.root.add(group);
    items.setVisible = function (on) { group.visible = !!on; };
    items.setLevel = function (name, ratio) {
      const m = mats[name];
      if (!m) return;
      const r = clamp(ratio, 0, 1);
      m.opacity = .04 + .26 * r;
      /* 低于 15% 转成琥珀色，和真机低油量告警一致 */
      if (r < .15) m.color.setHex(0xf1c45b);
      else m.color.setHex(0x7fe0b0);
    };
    items.setPump = function (id, on) {
      const p = items.pumps[id];
      if (!p) return;
      p.meshes.forEach(function (m, i) {
        if (i === 0) m.material = on ? mats.pumpOn : mats.pumpOff;
      });
    };
    items.setXfeed = function (id, open) {
      const v = items[id];
      if (!v) return;
      v.body.material = open ? mats.valveOpen : mats.valveShut;
    };
    C.fuel = items;
    return items;
  }

  function buildElectrical() {
    const mats = {
      live: new T.MeshBasicMaterial({ color: 0x8ce8f2, transparent: true, opacity: .92, depthTest: false, depthWrite: false, toneMapped: false }),
      idle: new T.MeshBasicMaterial({ color: 0x536b74, transparent: true, opacity: .72, depthTest: false, depthWrite: false, toneMapped: false }),
      battery: new T.MeshBasicMaterial({ color: 0xffb469, transparent: true, opacity: .9, depthTest: false, depthWrite: false, toneMapped: false }),
      bus: new T.MeshBasicMaterial({ color: 0x9fe9d2, transparent: true, opacity: .9, depthTest: false, depthWrite: false, toneMapped: false }),
      cable: new T.LineBasicMaterial({ color: 0x6fd6e4, transparent: true, opacity: .55, depthTest: false })
    };
    const group = new T.Group();
    group.name = 'electrical-overlay';
    const items = { gen: {}, batteries: [], buses: [], cables: [], group: group, objects: [] };

    const add = function (parent, mesh, order) {
      mesh.renderOrder = order || 6;
      parent.add(mesh);
      items.objects.push(mesh);
      return mesh;
    };
    const cable = function (parent, points, mat) {
      const geo = new T.BufferGeometry().setFromPoints(points.map(function (p) { return new T.Vector3(p[0], p[1], p[2]); }));
      const line = new T.Line(geo, mat || mats.cable);
      line.renderOrder = 5;
      parent.add(line);
      items.objects.push(line);
      items.cables.push(line);
      return line;
    };

    // ---- engine driven generators (IDG) ----
    [['engine-l', -1], ['engine-r', 1]].forEach(function (entry) {
      const id = entry[0];
      const sx = entry[1];
      const part = C.parts[id];
      if (!part) return;
      const g = new T.Group();
      const drum = new T.Mesh(new T.CylinderGeometry(.17, .17, .46, 14), mats.live);
      drum.rotation.x = Math.PI / 2;
      add(g, drum);
      const cap = new T.Mesh(new T.CylinderGeometry(.2, .2, .07, 14), mats.live);
      cap.rotation.x = Math.PI / 2;
      cap.position.z = .25;
      add(g, cap);
      const lead = new T.Mesh(new T.BoxGeometry(.16, .1, .16), mats.live);
      lead.position.set(0, .18, .1);
      add(g, lead);
      g.position.set(sx * 5.92, 1.02, -2.62);
      part.group.add(g);
      items.gen[entry[1] < 0 ? 'left' : 'right'] = g;
      // feeder: generator -> pylon -> wing root
      cable(part.group, [
        [sx * 5.92, 1.12, -2.62], [sx * 5.9, 1.9, -3.2],
        [sx * 4.4, 2.55, -3.9], [sx * 2.75, 2.92, -4.35]
      ]);
    });

    // ---- APU generator ----
    const apuPart = C.parts['apu'];
    if (apuPart) {
      const g = new T.Group();
      const drum = new T.Mesh(new T.CylinderGeometry(.15, .15, .4, 12), mats.live);
      drum.rotation.x = Math.PI / 2;
      add(g, drum);
      g.position.set(0, 5.5, -17.55);
      apuPart.group.add(g);
      items.gen.apu = g;
      cable(apuPart.group, [[0, 5.62, -17.4], [0, 5.9, -16.2], [0, 5.35, -14.6]]);
    }

    // ---- batteries + electrical equipment bay (belly) ----
    const belly = C.parts['fuselage-center'] || C.parts['fuselage-aft'];
    if (belly) {
      const bay = new T.Group();
      const rack = new T.Mesh(new T.BoxGeometry(1.35, .6, 1.5), mats.bus);
      rack.material = mats.bus;
      add(bay, rack);
      const frame = new T.Mesh(new T.BoxGeometry(1.45, .68, 1.6), new T.MeshBasicMaterial({
        color: 0x9fe9d2, wireframe: true, transparent: true, opacity: .5,
        depthTest: false, depthWrite: false, toneMapped: false
      }));
      add(bay, frame);
      bay.position.set(0, 3.62, 4.2);
      belly.group.add(bay);
      items.bay = bay;

      [[-1.75, 5.9], [1.75, 5.9]].forEach(function (slot) {
        const b = new T.Mesh(new T.BoxGeometry(.5, .38, .72), mats.battery);
        const housing = new T.Mesh(new T.BoxGeometry(.56, .44, .78), new T.MeshBasicMaterial({
          color: 0xffb469, wireframe: true, transparent: true, opacity: .45,
          depthTest: false, depthWrite: false, toneMapped: false
        }));
        b.position.set(slot[0], 3.66, slot[1]);
        housing.position.copy(b.position);
        add(belly.group, b);
        add(belly.group, housing);
        items.batteries.push(b);
        cable(belly.group, [[slot[0], 3.66, slot[1]], [slot[0] * .5, 3.64, 5.1], [0, 3.62, 4.2]]);
      });

      // distribution feeders: bay -> forward and aft
      cable(belly.group, [[0, 3.8, 4.2], [0, 3.9, 7.4], [0, 3.8, 9.6]]);
      cable(belly.group, [[0, 3.8, 4.2], [0, 3.9, 0.4], [0, 4.3, -6.6]]);
      items.busBars = [];
      for (let i = 0; i < 3; i++) {
        const bar = new T.Mesh(new T.BoxGeometry(.9, .05, .05), mats.bus);
        bar.position.set(0, 3.88, 3.86 + i * .16);
        add(belly.group, bar);
        items.busBars.push(bar);
      }
    }

    group.visible = false;
    C.root.add(group);
    items.mats = mats;
    items.setVisible = function (on) {
      items.objects.forEach(function (o) { o.visible = !!on; });
    };
    items.setVisible(false);
    C.electrical = items;
    return items;
  }


  function tubeBetween(a, b, radius, material) {
    const dir = new T.Vector3().subVectors(b, a);
    const len = dir.length();
    const geo = new T.CylinderGeometry(radius, radius, len, 10, 1);
    const mesh = new T.Mesh(geo, material);
    mesh.position.copy(a).add(b).multiplyScalar(.5);
    mesh.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize());
    mesh.castShadow = true;
    return mesh;
  }

  /* 机轮：车削胎体（胎面 + 胎肩 + 两侧胎壁）、环向胎面沟槽、轮辋、轮毂盖、轴帽与螺栓 */
  const WHEEL_DUMMY = new T.Object3D();

  function makeWheel(x, y, z, radius, width, opts) {
    opts = opts || {};
    const g = new T.Group();
    const out = x < 0 ? -1 : 1;
    const rTread = radius + .02;
    const rBead = radius * .60;
    const hw = width * .5;

    // --- tire body: revolved section, axis ends up along X ---
    const profile = [
      [rBead, -hw * .88], [rTread * .88, -hw * .96], [rTread * .992, -hw * .72],
      [rTread, -hw * .34], [rTread, hw * .34], [rTread * .992, hw * .72],
      [rTread * .88, hw * .96], [rBead, hw * .88]
    ].map(function (p) { return new T.Vector2(p[0], p[1]); });
    const tireGeo = new T.LatheGeometry(profile, 32);
    tireGeo.rotateZ(Math.PI / 2);
    tireGeo.computeVertexNormals();
    const tire = new T.Mesh(tireGeo, C.mats.tire);
    tire.position.set(x, y, z);
    tire.castShadow = true;
    g.add(tire);

    // --- circumferential tread grooves (one instanced draw for the whole wheel) ---
    const grooveGeo = new T.TorusGeometry(rTread - .002, .009, 4, 34);
    const grooves = new T.InstancedMesh(grooveGeo, C.mats.tireGroove, 4);
    [-.34, -.12, .12, .34].forEach(function (f, i) {
      WHEEL_DUMMY.position.set(x + f * width, y, z);
      WHEEL_DUMMY.rotation.set(0, Math.PI / 2, 0);
      WHEEL_DUMMY.scale.set(1, 1, 1);
      WHEEL_DUMMY.updateMatrix();
      grooves.setMatrixAt(i, WHEEL_DUMMY.matrix);
    });
    grooves.instanceMatrix.needsUpdate = true;
    grooves.userData.noShadow = true;
    g.add(grooves);

    /* 胎侧两道环形凸筋：近看胎肩有层次，不会是一个光溜溜的甜甜圈 */
    [-1, 1].forEach(function (s) {
      const ridge = new T.Mesh(new T.TorusGeometry(rTread * .84, .012, 4, 30), C.mats.tireGroove);
      ridge.rotation.y = Math.PI / 2;
      ridge.position.set(x + s * hw * .70, y, z);
      ridge.userData.noShadow = true;
      g.add(ridge);
    });

    // --- rim barrel + flanges ---
    const rim = new T.Mesh(new T.CylinderGeometry(rBead * .96, rBead * .96, width * .92, 22), C.mats.gearSteel);
    rim.rotation.z = Math.PI / 2;
    rim.position.set(x, y, z);
    rim.castShadow = true;
    g.add(rim);
    [-1, 1].forEach(function (s) {
      const flange = new T.Mesh(new T.TorusGeometry(rBead * .99, .016, 5, 24), C.mats.gearSteel);
      flange.rotation.y = Math.PI / 2;
      flange.position.set(x + s * width * .46, y, z);
      flange.castShadow = false;
      g.add(flange);
    });

    // --- hub face, dome and axle cap on the outboard side ---
    const faceX = x + out * (width * .47);
    const face = new T.Mesh(new T.CylinderGeometry(radius * .41, radius * .41, .05, 20), C.mats.gearAnodized);
    face.rotation.z = Math.PI / 2;
    face.position.set(faceX, y, z);
    g.add(face);
    const dome = new T.Mesh(new T.SphereGeometry(radius * .25, 14, 9), C.mats.gearAnodized);
    dome.scale.set(.5, 1, 1);
    dome.position.set(faceX + out * .03, y, z);
    g.add(dome);
    const cap = new T.Mesh(new T.CylinderGeometry(radius * .13, radius * .15, .1, 12), C.mats.gearZinc);
    cap.rotation.z = Math.PI / 2;
    cap.position.set(faceX + out * .08, y, z);
    g.add(cap);
    const capHex = new T.Mesh(new T.CylinderGeometry(radius * .085, radius * .085, .045, 6), C.mats.gearSteel);
    capHex.rotation.z = Math.PI / 2;
    capHex.position.set(faceX + out * .14, y, z);
    g.add(capHex);

    // --- wheel bolts on the hub face (instanced) ---
    const n = opts.bolts || 10;
    const boltGeo = new T.CylinderGeometry(.020, .020, .04, 6);
    const bolts = new T.InstancedMesh(boltGeo, C.mats.gearZinc, n);
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU;
      WHEEL_DUMMY.position.set(faceX + out * .015, y + Math.sin(a) * radius * .33, z + Math.cos(a) * radius * .33);
      WHEEL_DUMMY.rotation.set(0, 0, Math.PI / 2);
      WHEEL_DUMMY.scale.set(1, 1, 1);
      WHEEL_DUMMY.updateMatrix();
      bolts.setMatrixAt(i, WHEEL_DUMMY.matrix);
    }
    bolts.instanceMatrix.needsUpdate = true;
    g.add(bolts);

    // --- inboard brake disc (nose gear only keeps a plain steel disc) ---
    if (opts.disc) {
      const disc = new T.Mesh(new T.CylinderGeometry(radius * .52, radius * .52, .026, 22), C.mats.darkMetal);
      disc.rotation.z = Math.PI / 2;
      disc.position.set(x - out * width * .56, y, z);
      g.add(disc);
    }
    return g;
  }

  /* 通用机构小件 ------------------------------------------------------ */

  // Clevis: base plate + two ears + a cross pin (pin runs along local Z).
  function makeClevis(w, h, d, mat, pinMat) {
    const g = new T.Group();
    const plate = new T.Mesh(new T.BoxGeometry(w * .30, h, d), mat);
    g.add(plate);
    [-1, 1].forEach(function (s) {
      const ear = new T.Mesh(new T.BoxGeometry(w * .24, h * .84, d * .34), mat);
      ear.position.set(0, 0, s * d * .40);
      g.add(ear);
    });
    const pin = new T.Mesh(new T.CylinderGeometry(w * .11, w * .11, d * 1.4, 8), pinMat || C.mats.gearSteel);
    pin.rotation.x = Math.PI / 2;
    g.add(pin);
    [-1, 1].forEach(function (s) {
      const nut = new T.Mesh(new T.CylinderGeometry(w * .15, w * .15, d * .10, 6), C.mats.gearZinc);
      nut.rotation.x = Math.PI / 2;
      nut.position.z = s * d * .70;
      g.add(nut);
    });
    g.traverse(function (o) { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
    return g;
  }

  // Ring of bolts around local X axis at (x,y,z).
  function boltRing(count, ringR, x, y, z, len, mat) {
    const geo = new T.CylinderGeometry(.017, .017, len, 6);
    const mesh = new T.InstancedMesh(geo, mat || C.mats.gearZinc, count);
    for (let i = 0; i < count; i++) {
      const a = i / count * TAU;
      WHEEL_DUMMY.position.set(x, y + Math.sin(a) * ringR, z + Math.cos(a) * ringR);
      WHEEL_DUMMY.rotation.set(0, 0, Math.PI / 2);
      WHEEL_DUMMY.scale.set(1, 1, 1);
      WHEEL_DUMMY.updateMatrix();
      mesh.setMatrixAt(i, WHEEL_DUMMY.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.userData.noShadow = true;
    return mesh;
  }

  // Thin hose with a couple of clamps, drawn as short straight segments.
  function hoseRun(points, radius, mat) {
    const g = new T.Group();
    for (let i = 0; i < points.length - 1; i++) {
      g.add(tubeBetween(points[i], points[i + 1], radius, mat || C.mats.gearHose));
    }
    for (let i = 1; i < points.length - 1; i++) {
      const clamp = new T.Mesh(new T.BoxGeometry(radius * 3.4, radius * 3.4, radius * 2.2), C.mats.gearSteel);
      clamp.position.copy(points[i]);
      clamp.lookAt(points[i + 1]);
      clamp.castShadow = false;
      g.add(clamp);
    }
    g.traverse(function (o) { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
    return g;
  }


  function makeSafetyPin(pos, rotY) {
    const g = new T.Group();
    g.position.copy(pos);
    g.rotation.y = rotY || 0;
    const pin = new T.Mesh(new T.CylinderGeometry(.022, .022, .38, 8), C.mats.pinRed);
    pin.rotation.z = Math.PI / 2;
    pin.position.x = .18;
    g.add(pin);
    const handle = new T.Mesh(new T.TorusGeometry(.07, .014, 6, 18), C.mats.pinRed);
    handle.rotation.y = Math.PI / 2;
    handle.position.x = .38;
    g.add(handle);
    /* 飘带收到 0.34×0.12：原来 0.62×0.21，挂在前起落架上比轮子还宽，
       远远看是一块红招牌，把整条腿都盖住了。 */
    const flag = new T.Mesh(new T.PlaneGeometry(.34, .12), C.mats.safetyFlag);
    flag.rotation.y = Math.PI / 2;
    flag.position.set(.39, -.12, .01);
    g.add(flag);
    const link = new T.Mesh(new T.CylinderGeometry(.006, .006, .22, 5), C.mats.pinRed);
    link.position.set(.39, -.08, 0);
    g.add(link);
    return g;
  }

  const GEAR_UP = new T.Vector3(0, 1, 0);

  function unitTube(radius, material) {
    const mesh = new T.Mesh(new T.CylinderGeometry(radius, radius, 1, 10, 1), material);
    mesh.castShadow = true;
    return mesh;
  }

  /* 拉伸弹簧：单位长度、沿 +Y 的螺旋管，交给 setTube 摆放（scale.y = 实际长度）。
     两端各留一小段不走螺旋，端面才是平的，压在耳片上不会翘起来。
     turns 按长度给（每 0.1 m 约 1.6 圈），不然短弹簧看着像一根麻花。 */
  function unitSpring(radius, wire, turns, material) {
    const N = Math.max(24, Math.round(turns * 18));
    const pts = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const lead = Math.min(.06, .5 / turns);
      const k = smooth01((t - lead) / Math.max(.001, 1 - lead * 2));
      const a = k * TAU * turns;
      const r = k <= 0 || k >= 1 ? 0 : radius;
      pts.push(new T.Vector3(Math.cos(a) * r, t, Math.sin(a) * r));
    }
    const geo = new T.TubeGeometry(new T.CatmullRomCurve3(pts), N, wire, 5, false);
    geo.translate(0, -.5, 0);
    const mesh = new T.Mesh(geo, material);
    mesh.castShadow = true;
    return mesh;
  }

  /* 弹簧两端的小吊耳：一个短销 + 两侧耳片 */
  function springEye(r, mat) {
    const g = new T.Group();
    const eye = new T.Mesh(new T.TorusGeometry(r, r * .34, 5, 10), mat);
    eye.rotation.y = Math.PI / 2;
    g.add(eye);
    return g;
  }

  // Stretch a unit-height Y cylinder between two local points.
  function setTube(mesh, a, b) {
    const dir = new T.Vector3().subVectors(b, a);
    const len = Math.max(.002, dir.length());
    mesh.position.copy(a).add(b).multiplyScalar(.5);
    mesh.quaternion.setFromUnitVectors(GEAR_UP, dir.normalize());
    mesh.scale.set(1, len, 1);
  }

  // Two-link knee solve: point P with |P-a| = l1, |P-b| = l2, bent toward hint.
  function solveLink(a, b, l1, l2, hint) {
    const ab = new T.Vector3().subVectors(b, a);
    const d = Math.max(.0001, ab.length());
    const x = clamp((l1 * l1 - l2 * l2 + d * d) / (2 * d), -l1, l1);
    const h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    const dir = ab.clone().multiplyScalar(1 / d);
    let perp = hint.clone().sub(dir.clone().multiplyScalar(hint.dot(dir)));
    if (perp.lengthSq() < 1e-6) perp.set(0, 0, 1);
    perp.normalize();
    return a.clone().add(dir.multiplyScalar(x)).add(perp.multiplyScalar(h));
  }

  function markComponent(root, id) {
    root.traverse(function (obj) {
      if (obj.isMesh || obj.isInstancedMesh) obj.userData.gearComponent = id;
    });
    return root;
  }

  function collectComponents(root) {
    const map = {};
    root.traverse(function (obj) {
      const id = obj.userData.gearComponent;
      if (!id) return;
      if (!map[id]) map[id] = [];
      map[id].push(obj);
    });
    return map;
  }

  /* ------------------------------------------------------------------ */
  /* Landing gear bays (Build 07)                                        */
  /* ------------------------------------------------------------------ */

  /* 腹部椭圆表面上的一点：给定 z 与横向 x，返回贴面点（沿外法线偏移 out） */
  function bellyPoint(z, x, out) {
    const p = profileAt(z);
    const q = clamp(x / p.rx, -.9995, .9995);
    const y = p.cy - p.ry * Math.sqrt(1 - q * q);
    let nx = x / (p.rx * p.rx);
    let ny = (y - p.cy) / (p.ry * p.ry);
    const l = Math.hypot(nx, ny) || 1;
    nx /= l; ny /= l;
    return [x + nx * (out || 0), y + ny * (out || 0), z];
  }

  /* 带厚度的曲面舱门板：外表面沿法线 offset，内表面 offset-thick，
     四周补侧边条，远看是有板厚的铝门而不是一张纸。 */
  function bayPanelGeometry(z0, z1, x0, x1, offset, thick) {
    const nz = Math.max(4, Math.round(Math.abs(z1 - z0) / .20));
    const nx = Math.max(3, Math.round(Math.abs(x1 - x0) / .11));
    const pos = [];
    const idx = [];
    const push = function (i, j, d) {
      const z = lerp(z0, z1, i / nz);
      const x = lerp(x0, x1, j / nx);
      const q = bellyPoint(z, x, d);
      pos.push(q[0], q[1], q[2]);
    };
    for (let i = 0; i <= nz; i++) for (let j = 0; j <= nx; j++) push(i, j, offset);
    for (let i = 0; i <= nz; i++) for (let j = 0; j <= nx; j++) push(i, j, offset - thick);
    const NX = nx + 1;
    const O = function (i, j) { return i * NX + j; };
    const I = function (i, j) { return NX * (nz + 1) + i * NX + j; };
    for (let i = 0; i < nz; i++) {
      for (let j = 0; j < nx; j++) {
        idx.push(O(i, j), O(i, j + 1), O(i + 1, j));
        idx.push(O(i, j + 1), O(i + 1, j + 1), O(i + 1, j));
        idx.push(I(i, j), I(i + 1, j), I(i, j + 1));
        idx.push(I(i, j + 1), I(i + 1, j), I(i + 1, j + 1));
      }
    }
    for (let j = 0; j < nx; j++) {
      idx.push(O(0, j), I(0, j), I(0, j + 1), O(0, j), I(0, j + 1), O(0, j + 1));
      idx.push(O(nz, j), O(nz, j + 1), I(nz, j + 1), O(nz, j), I(nz, j + 1), I(nz, j));
    }
    for (let i = 0; i < nz; i++) {
      idx.push(O(i, 0), O(i + 1, 0), I(i + 1, 0), O(i, 0), I(i + 1, 0), I(i, 0));
      idx.push(O(i, nx), I(i, nx), I(i + 1, nx), O(i, nx), I(i + 1, nx), O(i + 1, nx));
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  /* 固定在机体上的舱体：四面墙 + 顶板 + 若干加强框，开口朝下。
     墙的下缘按蒙皮曲面走（不是一条水平线），否则舱壁会从机身腹部戳出来。 */
  function gearWellBox(parent, o) {
    const g = new T.Group();
    const surf = o.surface || bellyPoint;
    const top = o.top;
    const wallStrip = function (a0, a1, fixed, axis) {
      const n = 10;
      const pos = [];
      const idx = [];
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        let z, x, b;
        if (axis === 'z') { z = lerp(a0, a1, t); x = fixed; }
        else { z = fixed; x = lerp(a0, a1, t); }
        b = surf(z, x, -.014);
        pos.push(b[0], b[1], b[2]);
        pos.push(x, top, z);
        if (i < n) {
          const a = i * 2;
          idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
        }
      }
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      const m = new T.Mesh(geo, C.mats.bayInterior);
      m.receiveShadow = true;
      g.add(m);
      return m;
    };
    wallStrip(o.z0, o.z1, o.x0, 'z');
    if (o.closedOutboard !== false) wallStrip(o.z0, o.z1, o.x1, 'z');
    wallStrip(o.x0, o.x1, o.z0, 'x');
    wallStrip(o.x0, o.x1, o.z1, 'x');
    const ceil = new T.Mesh(new T.BoxGeometry(o.x1 - o.x0 + .07, .04, o.z1 - o.z0), C.mats.bayInterior);
    ceil.position.set((o.x0 + o.x1) / 2, top, (o.z0 + o.z1) / 2);
    ceil.receiveShadow = true;
    g.add(ceil);
    for (let i = 1; i <= 3; i++) {
      const z = lerp(o.z0, o.z1, i / 4);
      const rib = new T.Mesh(new T.BoxGeometry(o.x1 - o.x0 + .02, .085, .07), C.mats.bayRib);
      rib.position.set((o.x0 + o.x1) / 2, top - .11, z);
      g.add(rib);
    }
    [o.x0 + (o.x1 - o.x0) * .28, o.x1 - (o.x1 - o.x0) * .28].forEach(function (x) {
      const beam = new T.Mesh(new T.BoxGeometry(.055, .06, o.z1 - o.z0 - .08), C.mats.bayRib);
      beam.position.set(x, top - .10, (o.z0 + o.z1) / 2);
      g.add(beam);
    });
    parent.add(g);
    return g;
  }

  function buildNoseGear() {
    const group = new T.Group();
    group.name = 'nose-gear';
    const details = { parts: {} };

    // trunnion = hinge the whole leg rotates around when it retracts forward
    const trunnion = new T.Group();
    trunnion.position.set(0, 2.92, 9.36);
    group.add(trunnion);
    details.trunnion = trunnion;

    /* -------- steering collar + twin actuators (fixed to airframe) ----- */
    const steer = new T.Group();
    trunnion.add(steer);
    const collar = new T.Mesh(new T.CylinderGeometry(.19, .23, .26, 16), C.mats.darkMetal);
    collar.position.set(0, -.32, 0);
    steer.add(collar);
    const steerRods = [];
    [1, -1].forEach(function (s) {
      const body = new T.Mesh(new T.CylinderGeometry(.052, .052, .44, 8), C.mats.gearAnodized);
      body.rotation.z = s * Math.PI / 2.9;
      body.position.set(s * .30, -.42, -.13);
      steer.add(body);
      // cylinder clevis + bracket back to the collar
      const mount = new T.Mesh(new T.BoxGeometry(.20, .09, .13), C.mats.gearAnodized);
      mount.position.set(s * .21, -.31, -.13);
      mount.rotation.z = s * .5;
      steer.add(mount);
      const clevis = makeClevis(.10, .10, .13, C.mats.gearAnodized);
      clevis.position.set(s * .40, -.36, -.16);
      steer.add(clevis);
      // steering ear on the collar
      const ear = new T.Mesh(new T.BoxGeometry(.07, .13, .12), C.mats.gearAnodized);
      ear.position.set(s * .205, -.30, -.02);
      ear.rotation.z = s * .2;
      steer.add(ear);
      const rod = unitTube(.024, C.mats.chrome);
      steer.add(rod);
      const rodEnd = new T.Mesh(new T.SphereGeometry(.036, 10, 8), C.mats.gearSteel);
      steer.add(rodEnd);
      const rodClevis = new T.Mesh(new T.BoxGeometry(.055, .075, .085), C.mats.gearAnodized);
      steer.add(rodClevis);
      steerRods.push({
        mesh: rod,
        endBall: rodEnd,
        endBlock: rodClevis,
        from: new T.Vector3(s * .40, -.36, -.16),
        arm: new T.Vector3(s * .27, .16, .02)
      });
      // hydraulic hose from cylinder to the collar with two clamps
      steer.add(hoseRun([
        new T.Vector3(s * .44, -.44, -.20),
        new T.Vector3(s * .34, -.55, -.06),
        new T.Vector3(s * .24, -.48, .04),
        new T.Vector3(s * .19, -.34, .06)
      ], .013, C.mats.gearHydraulic));
    });
    /* 转向套筒上的机械限位 + 反馈摇臂：真实前起落架的转弯角度就是被这两件卡住的 */
    const limitStop = new T.Mesh(new T.BoxGeometry(.075, .085, .14), C.mats.gearSteel);
    limitStop.position.set(0, -.355, .205);
    steer.add(limitStop);
    const limitBolt = new T.Mesh(new T.CylinderGeometry(.016, .016, .09, 6), C.mats.gearZinc);
    limitBolt.rotation.z = Math.PI / 2;
    limitBolt.position.set(.048, -.355, .205);
    steer.add(limitBolt);
    const rocker = new T.Group();
    rocker.position.set(-.19, -.29, .12);
    const rockerArm = new T.Mesh(new T.BoxGeometry(.16, .045, .055), C.mats.gearAnodized);
    rockerArm.rotation.z = .34;
    rockerArm.position.set(-.06, .02, 0);
    rocker.add(rockerArm);
    const rockerPin = new T.Mesh(new T.CylinderGeometry(.020, .020, .10, 8), C.mats.gearZinc);
    rockerPin.rotation.x = Math.PI / 2;
    rocker.add(rockerPin);
    const rockerRod = new T.Mesh(new T.CylinderGeometry(.010, .010, .26, 6), C.mats.gearSteel);
    rockerRod.rotation.z = 1.15;
    rockerRod.position.set(-.20, .10, 0);
    rocker.add(rockerRod);
    const rockerEye = new T.Mesh(new T.TorusGeometry(.026, .008, 5, 12), C.mats.gearZinc);
    rockerEye.position.set(-.31, .20, 0);
    rockerEye.rotation.y = Math.PI / 2;
    rocker.add(rockerEye);
    steer.add(rocker);
    markComponent(steer, 'steer');

    /* -------- 固定舱体：舱壁、顶板、加强框（不随起落架转动） -------- */
    const well = gearWellBox(group, {
      z0: NOSE_BAY.z0 - .12, z1: NOSE_BAY.z1 + .05,
      x0: -.72, x1: .72, top: 3.66
    });
    well.userData.noPick = true;
    details.well = well;
    /* 收放耳轴：轴承座焊在舱顶结构上，整条腿绕它前收 */
    const trunnionBlock = new T.Mesh(new T.BoxGeometry(.50, .18, .30), C.mats.bayRib);
    trunnionBlock.position.set(0, 2.92, 9.34);
    group.add(trunnionBlock);
    [-1, 1].forEach(function (s) {
      const bearing = new T.Mesh(new T.CylinderGeometry(.062, .062, .11, 12), C.mats.gearSteel);
      bearing.rotation.z = Math.PI / 2;
      bearing.position.set(s * .245, 2.92, 9.36);
      group.add(bearing);
    });

    const strut = new T.Group();
    trunnion.add(strut);
    /* 外筒做成三段：上端法兰 → 主筒（轻微锥度）→ 下端导向座，
       再叠两道抱箍，避免是一根等直径圆柱 */
    const barrel = new T.Mesh(new T.CylinderGeometry(.118, .104, .96, 18), C.mats.gearBarrel);
    barrel.position.set(0, -.50, -.045);
    barrel.castShadow = true;
    strut.add(barrel);
    const barrelTop = new T.Mesh(new T.CylinderGeometry(.146, .138, .075, 18), C.mats.gearAnodized);
    barrelTop.position.set(0, -.075, -.012);
    strut.add(barrelTop);
    const barrelFlange = new T.Mesh(new T.CylinderGeometry(.158, .158, .034, 20), C.mats.gearAnodized);
    barrelFlange.position.set(0, -.125, -.015);
    strut.add(barrelFlange);
    const barrelGuide = new T.Mesh(new T.CylinderGeometry(.132, .116, .17, 18), C.mats.gearAnodized);
    barrelGuide.position.set(0, -1.34, -.078);
    strut.add(barrelGuide);
    [-.30, -.98].forEach(function (by) {
      const clamp = new T.Mesh(new T.CylinderGeometry(.122, .122, .045, 18), C.mats.gearAnodized);
      clamp.position.set(0, by, -.038);
      strut.add(clamp);
      const clampBolt = new T.Mesh(new T.CylinderGeometry(.013, .013, .12, 6), C.mats.gearZinc);
      clampBolt.rotation.z = Math.PI / 2;
      clampBolt.position.set(.055, by, -.038);
      strut.add(clampBolt);
    });
    const oleo = new T.Mesh(new T.CylinderGeometry(.112, .122, .30, 16), C.mats.darkMetal);
    oleo.position.set(0, -1.44, -.085);
    strut.add(oleo);
    /* 注油嘴 / 气压阀：外筒上端一个、下端导向座一个 */
    [[.148, -.10, .02], [-.150, -1.30, -.02]].forEach(function (v) {
      const valve = new T.Mesh(new T.CylinderGeometry(.020, .026, .07, 8), C.mats.gearZinc);
      valve.rotation.z = Math.PI / 2;
      valve.position.set(v[0], v[1], v[2]);
      strut.add(valve);
      const cap = new T.Mesh(new T.CylinderGeometry(.028, .028, .022, 8), C.mats.gearSteel);
      cap.rotation.z = Math.PI / 2;
      cap.position.set(v[0] + (v[0] > 0 ? .04 : -.04), v[1], v[2]);
      strut.add(cap);
    });
    const forkTop = new T.Mesh(new T.CylinderGeometry(.15, .15, .12, 14), C.mats.compressorDark);
    forkTop.position.set(0, -.02, 0);
    strut.add(forkTop);
    const strutBand = new T.Mesh(new T.TorusGeometry(.100, .011, 5, 20), C.mats.coral);
    strutBand.rotation.x = Math.PI / 2;
    strutBand.position.set(0, -.94, -.06);
    strut.add(strutBand);
    markComponent(strut, 'strut');

    /* -------- rotating leg: steering axis, slider, wheels -------- */
    const steerPivot = new T.Group();
    steerPivot.position.set(0, -.56, 0);
    trunnion.add(steerPivot);
    details.steerPivot = steerPivot;

    const piston = new T.Group();
    steerPivot.add(piston);
    details.piston = piston;
    const pistonRod = tubeBetween(new T.Vector3(0, .12, -.01), new T.Vector3(0, -1.9, -.13), .080, C.mats.chrome);
    piston.add(pistonRod);
    /* 镀铬活塞：密封包 + 轴承座 + 下端叉头，压缩时跟着活塞一起走 */
    [-.70, -.755].forEach(function (sy) {
      const seal = new T.Mesh(new T.TorusGeometry(.066, .012, 6, 20), C.mats.gearHose);
      seal.rotation.x = Math.PI / 2;
      seal.position.set(0, sy, -.055);
      piston.add(seal);
    });
    const bearing = new T.Mesh(new T.CylinderGeometry(.074, .074, .085, 16), C.mats.gearSteel);
    bearing.position.set(0, -.80, -.058);
    piston.add(bearing);
    const forkHead = new T.Mesh(new T.CylinderGeometry(.078, .070, .11, 14), C.mats.gearAnodized);
    forkHead.position.set(0, -1.50, -.10);
    piston.add(forkHead);
    const steerArm = new T.Mesh(new T.BoxGeometry(.28, .07, .1), C.mats.compressorDark);
    steerArm.position.set(.24, .14, .01);
    piston.add(steerArm);
    const torqueLowerA = new T.Mesh(new T.SphereGeometry(.038, 8, 6), C.mats.darkMetal);
    torqueLowerA.position.set(.14, -1.5, -.07);
    piston.add(torqueLowerA);

    /* -------- fork, axle, tow point, taxi light -------- */
    const fork = new T.Group();
    piston.add(fork);
    const yoke = new T.Mesh(new T.BoxGeometry(.30, .13, .22), C.mats.gearAnodized);
    yoke.position.set(0, -1.64, -.12);
    fork.add(yoke);
    [-1, 1].forEach(function (s) {
      const plate = new T.Mesh(new T.BoxGeometry(.05, .42, .15), C.mats.gearSteel);
      plate.position.set(s * .135, -1.80, -.12);
      fork.add(plate);
      const web = new T.Mesh(new T.BoxGeometry(.045, .12, .13), C.mats.gearAnodized);
      web.position.set(s * .135, -1.66, -.12);
      fork.add(web);
      [-1, 1].forEach(function (t) {
        const bolt = new T.Mesh(new T.CylinderGeometry(.017, .017, .09, 6), C.mats.gearZinc);
        bolt.rotation.z = Math.PI / 2;
        bolt.position.set(s * .135, -1.70 + t * .07, -.055);
        fork.add(bolt);
      });
    });
    const forkBridge = new T.Mesh(new T.BoxGeometry(.235, .05, .13), C.mats.gearAnodized);
    forkBridge.position.set(0, -1.985, -.12);
    fork.add(forkBridge);
    // tow fitting: bracket + eye ring under the fork
    const towBrk = new T.Mesh(new T.BoxGeometry(.10, .16, .07), C.mats.gearAnodized);
    towBrk.position.set(0, -1.72, -.265);
    fork.add(towBrk);
    const towEye = new T.Mesh(new T.TorusGeometry(.062, .017, 6, 16), C.mats.gearZinc);
    towEye.position.set(0, -1.75, -.345);
    towEye.rotation.y = Math.PI / 2;
    fork.add(towEye);
    // jacking pad
    const jackPad = new T.Mesh(new T.CylinderGeometry(.055, .055, .028, 10), C.mats.gearZinc);
    jackPad.position.set(0, -2.012, -.12);
    fork.add(jackPad);

    const wheels = new T.Group();
    piston.add(wheels);
    [-1, 1].forEach(function (s) {
      wheels.add(makeWheel(s * .29, -1.84, -.12, .34, .2, { disc: true, bolts: 10 }));
    });
    const axle = new T.Mesh(new T.CylinderGeometry(.042, .042, .68, 10), C.mats.gearSteel);
    axle.rotation.z = Math.PI / 2;
    axle.position.set(0, -1.84, -.12);
    wheels.add(axle);
    [-1, 1].forEach(function (s) {
      const cap = new T.Mesh(new T.CylinderGeometry(.072, .078, .038, 10), C.mats.gearZinc);
      cap.rotation.z = Math.PI / 2;
      cap.position.set(s * .318, -1.84, -.12);
      wheels.add(cap);
    });

    /* -------- 牵引接头（tow fitting）：两耳片 + 牵引销 + 保险环 --------
       挂在转向支柱上，前轮转向时接头一起摆，拖杆因此不会“拧”在固定的点上。 */
    const tow = new T.Group();
    tow.position.set(0, -1.84, .40);
    piston.add(tow);
    [-1, 1].forEach(function (s) {
      const ear = new T.Mesh(new T.BoxGeometry(.048, .17, .24), C.mats.gearAnodized);
      ear.position.set(s * .105, 0, 0);
      ear.castShadow = true;
      tow.add(ear);
      const bush = new T.Mesh(new T.CylinderGeometry(.035, .035, .052, 10), C.mats.gearSteel);
      bush.rotation.z = Math.PI / 2;
      bush.position.set(s * .130, 0, .04);
      tow.add(bush);
    });
    const towPin = new T.Mesh(new T.CylinderGeometry(.026, .026, .30, 10), C.mats.chrome);
    towPin.rotation.z = Math.PI / 2;
    towPin.position.set(0, 0, .04);
    tow.add(towPin);
    const towRing = new T.Mesh(new T.TorusGeometry(.042, .010, 6, 14), C.mats.coralSoft);
    towRing.rotation.y = Math.PI / 2;
    towRing.position.set(.17, 0, .04);
    tow.add(towRing);
    const towLabel = new T.Mesh(new T.BoxGeometry(.012, .07, .05), C.mats.coral);
    towLabel.position.set(0, .13, .12);
    tow.add(towLabel);
    tow.traverse(function (o) { if (o.isMesh) o.userData.gearComponent = 'tow'; });
    details.tow = tow;

    // taxi / landing light: housing + lens + cable (no extra light source)
    const lamp = new T.Group();
    piston.add(lamp);
    const lampBrk = new T.Mesh(new T.BoxGeometry(.07, .07, .09), C.mats.gearAnodized);
    lampBrk.position.set(0, -1.58, -.03);
    lamp.add(lampBrk);
    const lampBody = new T.Mesh(new T.CylinderGeometry(.082, .072, .12, 14), C.mats.darkMetal);
    lampBody.rotation.x = Math.PI / 2;
    lampBody.position.set(0, -1.55, .03);
    lamp.add(lampBody);
    const lampLens = new T.Mesh(new T.CylinderGeometry(.072, .072, .022, 14), C.mats.lampLens);
    lampLens.rotation.x = Math.PI / 2;
    lampLens.position.set(0, -1.55, .096);
    lampLens.userData.xrayFade = false;
    lamp.add(lampLens);
    lamp.add(hoseRun([
      new T.Vector3(0, -1.50, .0),
      new T.Vector3(0, -1.42, -.07),
      new T.Vector3(0, -1.30, -.10)
    ], .011, C.mats.gearHose));
    markComponent(piston, 'strut');
    markComponent(wheels, 'wheels');

    /* -------- torque links (upper + lower, knee follows compression) ----- */
    const torque = new T.Group();
    steerPivot.add(torque);
    const torqueUpper = unitTube(.030, C.mats.gearSteel);
    const torqueLower = unitTube(.028, C.mats.gearAnodized);
    const torqueKnee = new T.Mesh(new T.SphereGeometry(.038, 8, 6), C.mats.gearAnodized);
    const torqueBushing = new T.Mesh(new T.CylinderGeometry(.036, .036, .13, 12), C.mats.gearSteel);
    torqueBushing.rotation.x = Math.PI / 2;
    const torquePinA = makeClevis(.11, .12, .14, C.mats.gearAnodized);
    torquePinA.position.set(.16, .06, .02);
    const torquePinB = makeClevis(.10, .10, .13, C.mats.gearAnodized);
    torquePinB.position.set(.14, -1.50, -.07);
    torque.add(torqueUpper);
    torque.add(torqueLower);
    torque.add(torqueKnee);
    torque.add(torqueBushing);
    torque.add(torquePinA);
    torque.add(torquePinB);
    markComponent(torque, 'torque');

    /* -------- drag brace (root space, folds during retraction) -------- */
    const drag = new T.Group();
    group.add(drag);
    /* 舱后隔框上的固定接头。原来给的是 (0, 2.80, 9.56) —— 就在耳轴正下方，
       和腿几乎共线，画出来是一根贴着腿的竖杆，看不出是撑杆。真机这个接头在
       舱后壁、比耳轴低 0.3 m、靠后 0.4 m，撑杆与腿成 45° 斜下来。 */
    const dragA = new T.Vector3(0, 2.68, 8.96);
    const dragUpper = unitTube(.034, C.mats.gearSteel);
    const dragLower = unitTube(.028, C.mats.gearAnodized);
    const dragKnee = new T.Mesh(new T.SphereGeometry(.046, 10, 8), C.mats.gearAnodized);
    const dragKneePin = new T.Mesh(new T.CylinderGeometry(.026, .026, .10, 8), C.mats.gearZinc);
    dragKneePin.rotation.y = Math.PI / 2;
    // airframe clevis + mounting pad
    const dragMount = new T.Mesh(new T.BoxGeometry(.26, .07, .18), C.mats.gearAnodized);
    dragMount.position.set(0, 2.725, 8.99);
    drag.add(dragMount);
    const dragClevisA = makeClevis(.13, .16, .17, C.mats.gearAnodized);
    dragClevisA.position.copy(dragA);
    dragClevisA.rotation.y = Math.PI / 2;
    drag.add(dragClevisA);
    const dragClevisB = makeClevis(.11, .13, .15, C.mats.gearAnodized);
    dragClevisB.rotation.y = Math.PI / 2;
    drag.add(dragClevisB);
    // return line strapped to the upper link
    const dragLine = unitTube(.012, C.mats.gearHose);
    const dragLineClamp = new T.Mesh(new T.BoxGeometry(.035, .035, .035), C.mats.gearSteel);
    /* 下位锁：前起落架的下位锁就长在阻力撑杆的肘节上。两根拉簧把肘节
       压向过死点，解锁作动筒反向拉一下才能收回。原来这里只有两根光杆，
       没有任何"锁"的痕迹 —— 图 13-7 的 DOWNLOCK SPRING (2) 就是这两根。 */
    const dragSprings = [
      unitSpring(.044, .0078, 6, C.mats.gearSteel),
      unitSpring(.044, .0078, 6, C.mats.gearSteel)
    ];
    const dragEyeA = springEye(.026, C.mats.gearSteel);
    const dragEyeB = springEye(.026, C.mats.gearSteel);
    const dragLockA = new T.Vector3(0, 2.74, 9.12);        // 舱后壁上的解锁作动筒接头
    const dragLockPad = new T.Mesh(new T.BoxGeometry(.11, .09, .10), C.mats.gearAnodized);
    dragLockPad.position.copy(dragLockA);
    const dragLockBody = new T.Mesh(new T.CylinderGeometry(.038, .033, 1, 10, 1), C.mats.gearAnodized);
    const dragLockRod = unitTube(.020, C.mats.chrome);
    const dragLockEnd = new T.Mesh(new T.SphereGeometry(.030, 8, 6), C.mats.gearSteel);
    drag.add(dragUpper);
    drag.add(dragLower);
    drag.add(dragKnee);
    drag.add(dragKneePin);
    drag.add(dragLine);
    drag.add(dragLineClamp);
    drag.add(dragSprings[0]);
    drag.add(dragSprings[1]);
    drag.add(dragEyeA);
    drag.add(dragEyeB);
    drag.add(dragLockPad);
    drag.add(dragLockBody);
    drag.add(dragLockRod);
    drag.add(dragLockEnd);
    markComponent(drag, 'drag');

    /* -------- 上位锁：滚轮 + 舱顶锁钩（图 13-7 上半部分） --------
       滚轮装在支柱上端前侧，收起时沿弧线滚进舱顶的锁钩；放下位滚轮跟着
       腿转出去，钩爪在回位弹簧作用下张开等着。前起落架如果没有这套锁，
       收上后整条腿就靠液压压力吊着 —— 真机是不允许的。 */
    const nlgAux = new T.Group();
    trunnion.add(nlgAux);
    const nlgUpBrk = new T.Mesh(new T.BoxGeometry(.085, .19, .24), C.mats.gearAnodized);
    nlgUpBrk.position.set(0, -.335, .205);
    nlgUpBrk.rotation.x = -.16;
    const nlgUpPin = new T.Mesh(new T.CylinderGeometry(.020, .020, .15, 8), C.mats.gearSteel);
    nlgUpPin.rotation.z = Math.PI / 2;
    nlgUpPin.position.set(0, -.35, .345);
    const nlgUpRoller = new T.Mesh(new T.CylinderGeometry(.046, .046, .09, 16), C.mats.gearSteel);
    nlgUpRoller.rotation.z = Math.PI / 2;
    nlgUpRoller.position.set(0, -.35, .345);
    nlgUpRoller.castShadow = true;
    [-1, 1].forEach(function (s) {
      const w = new T.Mesh(new T.CylinderGeometry(.054, .054, .012, 14), C.mats.gearZinc);
      w.rotation.z = Math.PI / 2;
      w.position.set(s * .052, -.35, .345);
      nlgAux.add(w);
    });
    nlgAux.add(nlgUpBrk);
    nlgAux.add(nlgUpPin);
    nlgAux.add(nlgUpRoller);
    markComponent(nlgAux, 'uplock');

    /* 锁钩：固定在舱顶框上，钩口朝下，正好接住收起后的滚轮 */
    const nlgHook = new T.Group();
    nlgHook.name = 'nose-uplock';
    nlgHook.position.set(0, 3.30, 9.69);
    group.add(nlgHook);
    const nlgHookBase = new T.Mesh(new T.BoxGeometry(.26, .05, .30), C.mats.bayRib);
    nlgHookBase.position.set(0, .34, 0);
    nlgHook.add(nlgHookBase);
    [-1, 1].forEach(function (s) {
      const ear = new T.Mesh(new T.BoxGeometry(.026, .26, .26), C.mats.gearSteel);
      ear.position.set(s * .072, .03, .02);
      ear.castShadow = true;
      nlgHook.add(ear);
    });
    const nlgJaw = new T.Group();
    nlgJaw.position.set(0, -.09, -.05);
    const nlgJawPlate = new T.Mesh(new T.BoxGeometry(.14, .045, .22), C.mats.gearSteel);
    nlgJawPlate.position.set(0, 0, .08);
    const nlgJawTip = new T.Mesh(new T.BoxGeometry(.14, .08, .045), C.mats.gearSteel);
    nlgJawTip.position.set(0, .04, .185);
    const nlgJawPin = new T.Mesh(new T.CylinderGeometry(.020, .020, .18, 8), C.mats.gearZinc);
    nlgJawPin.rotation.z = Math.PI / 2;
    nlgJaw.add(nlgJawPlate);
    nlgJaw.add(nlgJawTip);
    nlgJaw.add(nlgJawPin);
    nlgHook.add(nlgJaw);
    const nlgHookSpring = unitSpring(.036, .0065, 5, C.mats.gearSteel);
    const nlgHookSpringA = new T.Vector3(0, .20, -.09);
    nlgHook.add(nlgHookSpring);
    const nlgHookActBody = new T.Mesh(new T.CylinderGeometry(.028, .024, .15, 10), C.mats.gearAnodized);
    nlgHookActBody.position.set(0, .12, -.10);
    nlgHookActBody.rotation.x = -.6;
    nlgHook.add(nlgHookActBody);
    markComponent(nlgHook, 'uplock');

    /* -------- 收放作动筒：舱顶前框 → 支柱中部 --------
       前起落架是前收式，作动筒固定在舱顶、拉杆端连在支柱上；收起时
       活塞缩回，把整条腿拉向前上方。行程约 0.75 m。 */
    const nlgAct = new T.Group();
    nlgAct.name = 'nose-act';
    group.add(nlgAct);
    const nlgActA = new T.Vector3(0, 3.12, 9.78);
    const nlgActPad = new T.Mesh(new T.BoxGeometry(.13, .11, .12), C.mats.gearAnodized);
    nlgActPad.position.copy(nlgActA);
    const nlgActClevisA = makeClevis(.12, .13, .14, C.mats.gearAnodized);
    nlgActClevisA.position.copy(nlgActA);
    nlgActClevisA.rotation.y = Math.PI / 2;
    const nlgActBarrel = new T.Mesh(new T.CylinderGeometry(.062, .056, 1, 14, 1), C.mats.gearAnodized);
    nlgActBarrel.castShadow = true;
    const nlgActRod = unitTube(.034, C.mats.chrome);
    const nlgActGland = new T.Mesh(new T.CylinderGeometry(.068, .068, .065, 14), C.mats.gearSteel);
    const nlgActEnd = new T.Mesh(new T.SphereGeometry(.042, 10, 8), C.mats.gearSteel);
    const nlgActClevisB = makeClevis(.10, .11, .12, C.mats.gearSteel);
    nlgActClevisB.rotation.y = Math.PI / 2;
    nlgAct.add(nlgActPad);
    nlgAct.add(nlgActClevisA);
    nlgAct.add(nlgActBarrel);
    nlgAct.add(nlgActRod);
    nlgAct.add(nlgActGland);
    nlgAct.add(nlgActEnd);
    nlgAct.add(nlgActClevisB);
    markComponent(nlgAct, 'drag');

    /* -------- safety pin, brake line, bay doors -------- */
    const pinGroup = makeSafetyPin(new T.Vector3(.30, 2.56, 9.48), -.1);
    pinGroup.visible = false;
    group.add(pinGroup);
    details.pin = pinGroup;
    markComponent(pinGroup, 'pin');

    // ground-lock pin seat so the pin reads as inserted through a real lug
    const seat = new T.Group();
    const seatBase = new T.Mesh(new T.BoxGeometry(.16, .045, .16), C.mats.gearAnodized);
    seatBase.position.set(.30, 2.503, 9.48);
    seat.add(seatBase);
    const seatStrap = new T.Mesh(new T.BoxGeometry(.045, .30, .07), C.mats.gearAnodized);
    seatStrap.position.set(.30, 2.665, 9.48);
    seat.add(seatStrap);
    [.252, .348].forEach(function (sx) {
      const lug = new T.Mesh(new T.BoxGeometry(.028, .14, .11), C.mats.gearSteel);
      lug.position.set(sx, 2.56, 9.48);
      seat.add(lug);
    });
    group.add(seat);
    markComponent(seat, 'strut');

    // brake / hydraulic line strapped to the barrel with clamps
    const line = hoseRun([
      new T.Vector3(.170, -.56, -.072),
      new T.Vector3(.178, -.92, -.098),
      new T.Vector3(.186, -1.26, -.118),
      new T.Vector3(.194, -1.44, -.132)
    ], .013, C.mats.gearHydraulic);
    markComponent(line, 'strut');
    trunnion.add(line);

    /* -------- 起落架舱门：主门 + 后小门，两对都沿舱口外缘铰接 --------
       真机的前起落架舱口后段就是腿的出口，主门只盖前段；后段另有一对小门，
       收起到位后关合。早先只用一对门盖到 z=9.86，收起后舱口后段留下
       0.86 × 1.16 m 的敞口，从机腹能直接看到舱内的轮子和液压管。 */
    const doors = new T.Group();
    details.doors = doors;
    group.add(doors);
    const doorPivots = [];
    const aftPivots = [];
    const DOOR_Y = 2.44;

    const buildDoorPair = function (z0, z1, pivots) {
      const zc = (z0 + z1) / 2;
      [1, -1].forEach(function (side) {
        const hingeX = side * .60;
        const hinge = new T.Group();
        hinge.position.set(hingeX, DOOR_Y, zc);
        const geo = bayPanelGeometry(z0, z1, 0, side * .605, .010, .034);
        geo.translate(-hingeX, -DOOR_Y, -zc);
        /* 门外表面用机腹涂装色：这截舱口整段落在深蓝腹带里，
           用通用浅色板会在机腹上贴出一块白牌子。 */
        const door = new T.Mesh(geo, C.mats.belly);
        door.castShadow = true;
        door.receiveShadow = true;
        hinge.add(door);
        /* 门内侧贴一层浅色内衬。门放下后朝下的是内表面，原来和外板同色（深蓝），
           从机腹下面看就是两块黑板；真机舱门内侧是浅灰底漆 + 加强筋。 */
        const liner = new T.Mesh(geo, C.mats.bayInterior);
        liner.position.y = -.020;
        liner.receiveShadow = true;
        hinge.add(liner);
        /* 内表面加强筋：三横两纵。门板是沿椭圆的曲面，筋条必须按
           bellyPoint 逐点抬到曲面之上，否则靠外侧那一端会从门板下穿出来，
           关门时在机腹上看到一排悬空的亮条。 */
        const span = z1 - z0;
        const ribY = function (lx, atZ) {
          const p = bellyPoint(atZ, hingeX + lx, .010);
          return p[1] - DOOR_Y + .032;
        };
        [-.3, 0, .3].forEach(function (f) {
          const dz = span * f * .82;
          const rib = new T.Mesh(new T.BoxGeometry(.48, .045, .03), C.mats.bayRib);
          rib.position.set(-side * .28, ribY(-side * .28, zc + dz), dz);
          hinge.add(rib);
        });
        [.16, .40].forEach(function (dx) {
          const rib = new T.Mesh(new T.BoxGeometry(.028, .04, span * .82), C.mats.bayRib);
          rib.position.set(-side * dx, ribY(-side * dx, zc), 0);
          hinge.add(rib);
        });
        /* 铰链臂 + 撑杆：全部抬到门板内侧，关门时不外露 */
        [-.8, .8].forEach(function (f) {
          const arm = new T.Mesh(new T.BoxGeometry(.14, .05, .09), C.mats.gearSteel);
          arm.position.set(-side * .07, ribY(-side * .07, zc + span * f * .45) + .012, span * f * .45);
          hinge.add(arm);
        });
        const rod = new T.Mesh(new T.CylinderGeometry(.014, .014, .30, 6), C.mats.gearSteel);
        rod.position.set(-side * .20, ribY(-side * .20, zc + span * .40) + .13, span * .40);
        rod.rotation.z = -side * .95;
        hinge.add(rod);
        doors.add(hinge);
        pivots.push({ hinge: hinge, side: side });
      });
    };
    buildDoorPair(NOSE_DOOR_Z0, NOSE_BAY.z1 + .02, doorPivots);
    buildDoorPair(NOSE_BAY.z0, NOSE_DOOR_Z0 - .01, aftPivots);
    details.aftPivots = aftPivots;
    markComponent(doors, 'doors');

    details.update = function (o) {
      o = o || {};
      const retract = clamp(o.retract || 0, 0, 1);
      const comp = clamp(o.compression || 0, 0, 1);
      const steerDeg = o.steer || 0;
      trunnion.rotation.x = -retract * 1.62;
      trunnion.position.y = 2.92 - comp * .07;
      steerPivot.rotation.y = steerDeg * DEG;
      /* 活塞基准 -0.152：原来轮胎底面停在离地 0.15 m 的空中，
         翼尖离地、轮子不着地，整机看着像悬着。这里把伸出量补足，
         轮胎（外径 .36）正好压在地面 y=0 上。 */
      piston.position.y = -.152 + comp * .13;
      trunnion.updateMatrix();
      steerPivot.updateMatrix();
      piston.updateMatrix();

      const a = new T.Vector3(.16, .05, .05);
      const b = new T.Vector3(.14, -1.5 + comp * .16, -.07);
      const k = solveLink(a, b, .80, .79, new T.Vector3(1, .1, .2));
      setTube(torqueUpper, a, k);
      setTube(torqueLower, k, b);
      torqueKnee.position.copy(k);
      torqueBushing.position.copy(k);
      torquePinB.position.set(.14, b.y, -.07);

      const strutPoint = new T.Vector3(0, -1.30, -.07).applyMatrix4(trunnion.matrix);
      const dk = solveLink(dragA, strutPoint, .62, .60, new T.Vector3(-1, 0, .35));
      setTube(dragUpper, dragA, dk);
      setTube(dragLower, dk, strutPoint);
      dragKnee.position.copy(dk);
      dragKneePin.position.copy(dk);
      dragClevisB.position.copy(strutPoint);
      const dl0 = dragA.clone().add(new T.Vector3(.062, -.03, .03));
      const dl1 = dk.clone().add(new T.Vector3(.058, 0, .03));
      setTube(dragLine, dl0, dl1);
      dragLineClamp.position.copy(dl0).lerp(dl1, .55);

      /* 下位锁：两根拉簧从肘节拉到支柱吊耳，解锁作动筒从舱后壁伸到肘节 */
      const dsp1 = new T.Vector3(0, -1.16, .06).applyMatrix4(trunnion.matrix);
      const dsp2 = new T.Vector3(0, -1.16, -.08).applyMatrix4(trunnion.matrix);
      setTube(dragSprings[0], dk, dsp1);
      setTube(dragSprings[1], dk, dsp2);
      dragEyeA.position.copy(dk);
      dragEyeB.position.copy(dsp1).lerp(dsp2, .5);
      const dlm = dragLockA.clone().lerp(dk, .55);
      setTube(dragLockBody, dragLockA, dlm);
      setTube(dragLockRod, dlm, dk);
      dragLockEnd.position.copy(dk);

      /* 上位锁钩爪：收到位才合上 */
      const nClosed = smooth01((retract - .86) / .12);
      nlgJaw.rotation.x = (1 - nClosed) * .6;
      const njEnd = new T.Vector3(0, -.10, .16).applyEuler(nlgJaw.rotation).add(nlgJaw.position);
      setTube(nlgHookSpring, nlgHookSpringA, njEnd);

      /* 收放作动筒：舱顶固定，杆端随支柱转，收起时缩回 */
      const nActB = new T.Vector3(0, -1.02, 0).applyMatrix4(trunnion.matrix);
      const nActM = nlgActA.clone().lerp(nActB, .62);
      setTube(nlgActBarrel, nlgActA, nActM);
      setTube(nlgActRod, nActM, nActB);
      nlgActGland.position.copy(nActM);
      nlgActGland.quaternion.copy(nlgActBarrel.quaternion);
      nlgActEnd.position.copy(nActB);
      nlgActClevisB.position.copy(nActB);

      steerRods.forEach(function (entry) {
        const target = entry.arm.clone().applyMatrix4(piston.matrix).applyMatrix4(steerPivot.matrix);
        setTube(entry.mesh, entry.from, target);
        entry.endBall.position.copy(target);
        entry.endBlock.position.copy(target).lerp(entry.from, .12);
      });

      /* 舱门：先开、腿再收、最后关门。放下位与收起位都是关闭状态，
         舱口后缘就在耳轴位置，腿放下时从舱口后缘穿出，不会被门挡住。 */
      /* 真机放下时主门是开着的（停机坪上能直接看到舱内），收上到位才关合。
         之前写成"放下位关闭"，腿就硬生生从门板中间穿出来 —— 这是最刺眼的穿模。 */
      const doorOpen = 1 - smooth01((retract - .84) / .12);
      doorPivots.forEach(function (d) {
        d.hinge.rotation.z = d.side * doorOpen * 1.36;
      });
      /* 后小门：放下位和收起位都关不上它的"出口"职责 ——
         放下时张开让腿通过，收到位才关合，把舱口后段补平。 */
      const aftOpen = 1 - smooth01((retract - .90) / .06);
      aftPivots.forEach(function (d) {
        d.hinge.rotation.z = d.side * aftOpen * 1.42;
      });
      details.doorOpen = doorOpen;
      details.aftOpen = aftOpen;
    };

    /* -------- 起落架舱：舱顶框、纵梁、液压管与线束（固定在机体上，不随收放） -------- */
    const bayRig = new T.Group();
    group.add(bayRig);
    const bayCeiling = new T.Mesh(new T.BoxGeometry(1.02, .03, 1.34), C.mats.panelDark);
    bayCeiling.position.set(0, 3.315, 9.36);
    bayRig.add(bayCeiling);
    [9.10, 9.62].forEach(function (bz) {
      const frame = new T.Mesh(new T.BoxGeometry(1.06, .085, .09), C.mats.gearAnodized);
      frame.position.set(0, 3.13, bz);
      bayRig.add(frame);
      const frameTop = new T.Mesh(new T.BoxGeometry(1.02, .075, .085), C.mats.gearAnodized);
      frameTop.position.set(0, 2.99, bz);
      bayRig.add(frameTop);
    });
    [-1, 1].forEach(function (s) {
      [-.0, .16].forEach(function (dy) {
        const beam = new T.Mesh(new T.BoxGeometry(.055, .055, 1.32), C.mats.panel);
        beam.position.set(s * .48, 3.06 + dy, 9.36);
        bayRig.add(beam);
      });
    });
    [[.27, 3.10], [-.30, 3.055]].forEach(function (p) {
      const pipe = new T.Mesh(new T.CylinderGeometry(.022, .022, 1.24, 10), C.mats.gearHydraulic);
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(p[0], p[1], 9.36);
      bayRig.add(pipe);
      [-1, 1].forEach(function (s) {
        const clamp = new T.Mesh(new T.BoxGeometry(.05, .05, .035), C.mats.gearSteel);
        clamp.position.set(p[0], p[1] + .028, 9.36 + s * .36);
        bayRig.add(clamp);
      });
    });
    const wireBundle = new T.Mesh(new T.CylinderGeometry(.030, .030, 1.26, 8), C.mats.gearHose);
    wireBundle.rotation.x = Math.PI / 2;
    wireBundle.position.set(-.43, 3.20, 9.36);
    bayRig.add(wireBundle);
    markComponent(bayRig, 'strut');

    details.update({ retract: 0, compression: 0, steer: 0 });

    C.gearDetails['nose-gear'] = details;
    registerPart('nose-gear', group);
    details.parts = collectComponents(group);
    return group;
  }

  function buildMainGear(id, sideName) {
    const side = sideName === 'left' ? -1 : 1;
    const group = new T.Group();
    group.name = id;
    const x = side * 3.14;
    /* 站位：原来在 z=-3.03，对应机翼弦向 u≈0.30 —— 那是前梁附近。
       真机主起落架装在后梁上，u≈0.57，所以整条腿要往后挪 1.57 m。
       这一项是"位置不对"最直接的来源：轮子在重心之前，整机看着像
       "用前轮着地"。 */
    const z = -4.60;
    const details = { parts: {} };

    const trunnion = new T.Group();
    trunnion.position.set(x, 2.96, z);
    group.add(trunnion);
    details.trunnion = trunnion;

    /* 收放耳轴：轴承座固定在翼盒结构上（不随腿转） */
    const trunnionBlock = new T.Mesh(new T.BoxGeometry(.34, .30, .34), C.mats.gearBarrel);
    trunnionBlock.position.set(x, 2.99, z);
    group.add(trunnionBlock);
    [-1, 1].forEach(function (s) {
      const bearing = new T.Mesh(new T.CylinderGeometry(.10, .10, .10, 14), C.mats.gearSteel);
      bearing.rotation.x = Math.PI / 2;
      bearing.position.set(x, 2.96, z + s * .19);
      group.add(bearing);
    });

    const strut = new T.Group();
    trunnion.add(strut);
    /* 主减震支柱：上法兰 → 带锥度的外筒 → 下端密封座，镀铬活塞从密封座里伸出 */
    const mBarrel = new T.Mesh(new T.CylinderGeometry(.196, .176, 1.24, 20), C.mats.gearBarrel);
    mBarrel.position.set(0, -.76, .02);
    mBarrel.castShadow = true;
    strut.add(mBarrel);
    const mBarrelTop = new T.Mesh(new T.CylinderGeometry(.232, .224, .085, 20), C.mats.gearSteel);
    mBarrelTop.position.set(0, -.135, .01);
    strut.add(mBarrelTop);
    const mBarrelMid = new T.Mesh(new T.TorusGeometry(.190, .014, 5, 22), C.mats.gearSteel);
    mBarrelMid.rotation.x = Math.PI / 2;
    mBarrelMid.position.set(0, -.80, .02);
    strut.add(mBarrelMid);
    const mChrome = new T.Mesh(new T.CylinderGeometry(.112, .112, .36, 16), C.mats.chrome);
    mChrome.position.set(0, -1.52, .04);
    strut.add(mChrome);
    const collar = new T.Mesh(new T.CylinderGeometry(.215, .25, .3, 16), C.mats.gearSteel);
    collar.position.set(0, -.34, 0);
    strut.add(collar);
    const band = new T.Mesh(new T.TorusGeometry(.19, .012, 5, 22), C.mats.coral);
    band.rotation.x = Math.PI / 2;
    band.position.set(0, -1.02, .03);
    strut.add(band);
    // gland nut at the bottom of the barrel + jacking dome
    const gland = new T.Mesh(new T.CylinderGeometry(.196, .196, .09, 18), C.mats.gearSteel);
    gland.position.set(0, -1.46, .04);
    strut.add(gland);
    const jackDome = new T.Mesh(new T.SphereGeometry(.038, 10, 7), C.mats.gearSteel);
    jackDome.position.set(side * .178, -.62, .02);
    strut.add(jackDome);
    markComponent(strut, 'strut');

    const piston = new T.Group();
    trunnion.add(piston);
    details.piston = piston;
    /* 活塞杆上端抬到 -1.30：活塞整体再往下伸 50 mm 之后，杆顶仍留在密封座里，
       不会在筒口露出一段空气。 */
    piston.add(tubeBetween(new T.Vector3(0, -1.30, .02), new T.Vector3(0, -2.28, .03), .078, C.mats.chrome));
    const axleCollar = new T.Mesh(new T.CylinderGeometry(.14, .14, .58, 12), C.mats.gearAnodized);
    axleCollar.rotation.z = Math.PI / 2;
    axleCollar.position.set(0, -2.34, .03);
    piston.add(axleCollar);
    // axle beam end caps + tie-down lugs
    [-1, 1].forEach(function (s) {
      const cap = new T.Mesh(new T.CylinderGeometry(.085, .092, .05, 12), C.mats.gearZinc);
      cap.rotation.z = Math.PI / 2;
      cap.position.set(s * .295, -2.34, .03);
      piston.add(cap);
      const lug = new T.Mesh(new T.TorusGeometry(.05, .013, 5, 12), C.mats.gearSteel);
      lug.position.set(s * .30, -2.30, -.30);
      lug.rotation.y = Math.PI / 2;
      piston.add(lug);
    });

    const wheels = new T.Group();
    piston.add(wheels);
    [-1, 1].forEach(function (s) {
      wheels.add(makeWheel(s * .335, -2.40, .02, .49, .29, { disc: false, bolts: 12 }));
    });
    markComponent(piston, 'strut');
    markComponent(wheels, 'wheels');

    /* -------- torque links (barrel -> piston, knee outboard) -------- */
    const torque = new T.Group();
    torque.name = 'gear-torque';
    trunnion.add(torque);
    const mTorqueUpper = unitTube(.036, C.mats.gearSteel);
    const mTorqueLower = unitTube(.032, C.mats.gearAnodized);
    const mTorqueKnee = new T.Mesh(new T.SphereGeometry(.055, 10, 8), C.mats.gearAnodized);
    const mTorqueBushing = new T.Mesh(new T.CylinderGeometry(.058, .058, .14, 12), C.mats.gearZinc);
    mTorqueBushing.rotation.x = Math.PI / 2;
    const mTorqueClevisA = makeClevis(.15, .17, .18, C.mats.gearAnodized);
    const mTorqueClevisB = makeClevis(.13, .15, .16, C.mats.gearAnodized);
    torque.add(mTorqueUpper);
    torque.add(mTorqueLower);
    torque.add(mTorqueKnee);
    torque.add(mTorqueBushing);
    torque.add(mTorqueClevisA);
    torque.add(mTorqueClevisB);
    /* 膝部销轴两端的螺母，跟着膝点一起走 */
    const mTorqueNuts = new T.Group();
    [-1, 1].forEach(function (s) {
      const nut = new T.Mesh(new T.CylinderGeometry(.038, .038, .028, 6), C.mats.gearZinc);
      nut.rotation.x = Math.PI / 2;
      nut.position.set(0, 0, s * .082);
      mTorqueNuts.add(nut);
    });
    torque.add(mTorqueNuts);
    markComponent(torque, 'strut');

    /* -------- 收放作动筒（图 13-6 的 MAIN LANDING GEAR ACTUATOR） --------
       一端铰在翼盒结构上（不随腿转），另一端抱在支柱上部。
       原来把两端都挂在 trunnion 里 —— 作动筒跟着腿一起转、长度几乎不变，
       画出来是一根贴在腿上的装饰管，看不出"它把腿推上去"这件事。 */
    const act = new T.Group();
    act.name = 'gear-act';
    group.add(act);
    const actA = new T.Vector3(x + side * .40, 2.94, z - .46);
    const actPad = new T.Mesh(new T.BoxGeometry(.16, .13, .14), C.mats.gearAnodized);
    actPad.position.copy(actA).add(new T.Vector3(-side * .02, .03, -.02));
    actPad.rotation.y = side * -.45;
    act.add(actPad);
    const actClevis = makeClevis(.15, .16, .17, C.mats.gearAnodized);
    actClevis.position.copy(actA);
    actClevis.rotation.y = Math.PI / 2;
    act.add(actClevis);
    /* 筒身做成"粗筒 + 细杆"两段，中间加一道密封螺母：
       收放行程 0.32 m，全行程里杆要从筒里抽出来一截才读得出来。 */
    const actBarrel = new T.Mesh(new T.CylinderGeometry(.072, .068, 1, 14, 1), C.mats.gearAnodized);
    actBarrel.castShadow = true;
    const actRod = unitTube(.038, C.mats.chrome);
    const actGland = new T.Mesh(new T.CylinderGeometry(.078, .078, .07, 14), C.mats.gearSteel);
    const actRodEnd = new T.Mesh(new T.SphereGeometry(.046, 10, 8), C.mats.gearSteel);
    const actClevisB = makeClevis(.11, .12, .13, C.mats.gearSteel);
    actClevisB.rotation.y = Math.PI / 2;
    act.add(actBarrel);
    act.add(actRod);
    act.add(actGland);
    act.add(actRodEnd);
    act.add(actClevisB);
    markComponent(act, 'brace');

    /* -------- 阻力撑杆（drag brace） --------
       主起落架上前方还有一根阻力撑杆，从翼盒前梁斜拉到支柱前侧，和侧撑杆
       一前一后把腿夹住。原来这根 aux 的两端都挂在 trunnion 里 —— 相当于
       "自己撑自己"，收放时整根跟着腿平移，从侧面看只是一根贴在腿上的短管。 */
    const aux = new T.Group();
    aux.name = 'gear-aux';
    group.add(aux);
    const auxA = new T.Vector3(x + side * .26, 2.90, z + .64);
    const auxPad = new T.Mesh(new T.BoxGeometry(.14, .12, .13), C.mats.gearAnodized);
    auxPad.position.copy(auxA).add(new T.Vector3(-side * .02, .02, -.02));
    const auxClevisA = makeClevis(.13, .14, .15, C.mats.gearAnodized);
    auxClevisA.position.copy(auxA);
    auxClevisA.rotation.y = Math.PI / 2;
    const auxLink = unitTube(.046, C.mats.gearSteel);
    const auxLink2 = unitTube(.038, C.mats.gearAnodized);
    const auxClevisB = makeClevis(.11, .12, .14, C.mats.gearAnodized);
    auxClevisB.rotation.y = Math.PI / 2;
    const auxPin = new T.Mesh(new T.CylinderGeometry(.032, .032, .16, 10), C.mats.gearZinc);
    aux.add(auxPad);
    aux.add(auxClevisA);
    aux.add(auxLink);
    aux.add(auxLink2);
    aux.add(auxClevisB);
    aux.add(auxPin);
    markComponent(aux, 'brace');

    const brake = new T.Group();
    brake.name = 'gear-brake';
    brake.position.set(0, -2.40, .02);
    piston.add(brake);
    [-1, 1].forEach(function (s) {
      /* 多片碳刹车：4 片静盘 + 动盘，叠成刹车包 */
      [-.078, -.026, .026, .078].forEach(function (off, di) {
        const disc = new T.Mesh(new T.CylinderGeometry(.262 - di * .004, .262 - di * .004, .019, 20), C.mats.darkMetal);
        disc.rotation.z = Math.PI / 2;
        disc.position.set(s * .30 + off, 0, 0);
        brake.add(disc);
      });
      const torquePlate = new T.Mesh(new T.TorusGeometry(.238, .012, 5, 22), C.mats.gearSteel);
      torquePlate.rotation.y = Math.PI / 2;
      torquePlate.position.set(s * .30 - s * .098, 0, 0);
      brake.add(torquePlate);
      const caliper = new T.Mesh(new T.BoxGeometry(.13, .30, .17), C.mats.coralSoft);
      caliper.position.set(s * .30, .17, .0);
      brake.add(caliper);
      // bridge block, bleed nipple and wear indicator
      const bridge = new T.Mesh(new T.BoxGeometry(.16, .09, .13), C.mats.gearSteel);
      bridge.position.set(s * .30, .215, .0);
      brake.add(bridge);
      const bleed = new T.Mesh(new T.CylinderGeometry(.016, .016, .07, 6), C.mats.gearZinc);
      bleed.position.set(s * .30, .09, .095);
      bleed.rotation.x = -.5;
      brake.add(bleed);
      const wear = new T.Mesh(new T.BoxGeometry(.022, .10, .028), C.mats.gearZinc);
      wear.position.set(s * .245, .05, .10);
      brake.add(wear);
      const hose = new T.Mesh(new T.TorusGeometry(.07, .011, 5, 12, Math.PI), C.mats.gearHydraulic);
      hose.position.set(s * .30, .27, -.03);
      brake.add(hose);
    });
    markComponent(brake, 'brake');

    /* -------- brake hydraulic lines from the leg to each caliper -------- */
    const brakeHoses = new T.Group();
    brakeHoses.name = 'gear-brakehose';
    trunnion.add(brakeHoses);
    const hoseUpper = [unitTube(.014, C.mats.gearHydraulic), unitTube(.014, C.mats.gearHydraulic)];
    const hoseLower = [unitTube(.012, C.mats.gearHydraulic), unitTube(.012, C.mats.gearHydraulic)];
    brakeHoses.add(hoseUpper[0]);
    brakeHoses.add(hoseUpper[1]);
    brakeHoses.add(hoseLower[0]);
    brakeHoses.add(hoseLower[1]);
    [-1, 1].forEach(function (s, i) {
      const clamp = new T.Mesh(new T.BoxGeometry(.035, .035, .03), C.mats.gearSteel);
      clamp.position.set(s * .155, -.86, .10);
      brakeHoses.add(clamp);
      const bracket = new T.Mesh(new T.BoxGeometry(.07, .05, .06), C.mats.gearAnodized);
      bracket.position.set(s * .13, -1.02, .09);
      brakeHoses.add(bracket);
      void i;
    });
    markComponent(brakeHoses, 'brake');

    /* -------- side brace + downlock (root space, follow retraction) -------- */
    const brace = new T.Group();
    brace.name = 'gear-brace';
    group.add(brace);
    /* 侧撑杆的翼盒接头不能太靠外：收起时支柱接头 B 向内平移 1.14 m，
       A-B 距离从 1.0 涨到 1.5，杆长不够就无解（solveLink 会把膝点甩到
       舱外，从门里戳出来）。A 收到 x+0.50、杆长给到 0.78/0.76 之后，
       收起位膝点仍落在舱内，最低 y≈2.72，压在门板（2.57~2.69）以上。 */
    const braceA = new T.Vector3(x + side * .50, 2.88, z + .44);
    /* 侧撑杆是真机上受力最大的一根杆件（落地冲击全从它传进翼盒），
       原来 42/38 mm 的细管和腿一样粗，剪影里根本看不出是撑杆。 */
    const braceUpper = unitTube(.058, C.mats.gearBarrel);
    const braceLower = unitTube(.050, C.mats.chrome);
    const braceKnee = new T.Mesh(new T.SphereGeometry(.078, 10, 8), C.mats.gearAnodized);
    const braceKneePin = new T.Mesh(new T.CylinderGeometry(.042, .042, .16, 10), C.mats.gearZinc);
    braceKneePin.rotation.x = Math.PI / 2;
    const braceMount = new T.Mesh(new T.BoxGeometry(.10, .22, .20), C.mats.gearAnodized);
    braceMount.position.copy(braceA);
    const braceClevisA = makeClevis(.15, .17, .17, C.mats.gearAnodized);
    braceClevisA.position.copy(braceA);
    const braceClevisB = makeClevis(.13, .15, .16, C.mats.gearAnodized);
    brace.add(braceUpper);
    brace.add(braceLower);
    brace.add(braceKnee);
    brace.add(braceKneePin);
    brace.add(braceMount);
    brace.add(braceClevisA);
    brace.add(braceClevisB);
    /* 机身接头：加强角撑 + 两颗螺栓，侧撑杆的力从这里进翼盒 */
    const braceGusset = new T.Mesh(new T.BoxGeometry(.055, .30, .26), C.mats.gearAnodized);
    braceGusset.position.set(braceA.x - side * .055, braceA.y - .02, braceA.z - .07);
    braceGusset.rotation.z = side * .12;
    brace.add(braceGusset);
    [-.075, .075].forEach(function (dz) {
      const bolt = new T.Mesh(new T.CylinderGeometry(.020, .020, .10, 6), C.mats.gearZinc);
      bolt.rotation.z = Math.PI / 2;
      bolt.position.set(braceA.x - side * .085, braceA.y + .06, braceA.z + dz);
      brace.add(bolt);
    });
    markComponent(brace, 'brace');

    /* -------- 下位锁机构（图 13-7 下半部分） --------
       DOWNLOCK MECHANISM 就是侧撑杆的肘节：两根粗拉簧把肘节压向过死点，
       DOWNLOCK ACTUATOR 反向拉一下才能解锁，锁到位后由锁连杆顶住。
       原来这里只有一根 32 mm 的光杆和一个珊瑚色圆环，看不出是锁。 */
    const lock = new T.Group();
    lock.name = 'gear-lock';
    group.add(lock);
    const lockA = new T.Vector3(x + side * .46, 2.90, z + .04);   // 翼盒上的解锁作动筒接头
    const lockPad = new T.Mesh(new T.BoxGeometry(.14, .12, .14), C.mats.gearAnodized);
    lockPad.position.copy(lockA);
    lockPad.rotation.y = side * -.3;
    const lockClevisA = makeClevis(.12, .13, .15, C.mats.gearAnodized);
    lockClevisA.position.copy(lockA);
    lockClevisA.rotation.y = Math.PI / 2;
    const lockActBarrel = new T.Mesh(new T.CylinderGeometry(.054, .048, 1, 12, 1), C.mats.gearAnodized);
    lockActBarrel.castShadow = true;
    const lockActRod = unitTube(.028, C.mats.chrome);
    const lockActEnd = new T.Mesh(new T.SphereGeometry(.038, 10, 8), C.mats.gearSteel);
    const lockClevisB = makeClevis(.10, .11, .13, C.mats.gearSteel);
    lockClevisB.rotation.y = Math.PI / 2;
    /* 两根拉簧：从肘节斜拉到支柱上两个前后错开的吊耳 */
    const lockSprings = [
      unitSpring(.058, .0092, 7, C.mats.gearSteel),
      unitSpring(.058, .0092, 7, C.mats.gearSteel)
    ];
    const lockEyeA = springEye(.032, C.mats.gearSteel);
    const lockEyeB = springEye(.032, C.mats.gearSteel);
    const lockEyeC = springEye(.032, C.mats.gearSteel);
    /* 锁连杆：肘节过死点后顶在翼盒接头上，机械上"掰不开" */
    const lockLink = unitTube(.030, C.mats.gearSteel);
    const lockLink2 = unitTube(.024, C.mats.gearAnodized);
    const lockKnee = new T.Mesh(new T.SphereGeometry(.048, 10, 8), C.mats.gearAnodized);
    const lockKneePin = new T.Mesh(new T.CylinderGeometry(.026, .026, .13, 8), C.mats.gearZinc);
    lockKneePin.rotation.x = Math.PI / 2;
    /* 锁到位微动开关 + 线束：驾驶舱"三绿"就是从这两个开关来的。
       原来开关摆在 x=3.76、y=2.80 —— 整流包在那一带的包底只到 2.78，
       开关下半截从包底探出来 21 mm，收起位是包面上一个深色小方块。
       现在整体收进包内（x=3.72、y=2.86），线束也一起往里收。 */
    const lockSensor = new T.Mesh(new T.BoxGeometry(.06, .08, .09), C.mats.gearAnodized);
    lockSensor.position.set(x + side * .58, 2.86, z + .34);
    const lockSensorLever = new T.Mesh(new T.CylinderGeometry(.008, .008, .10, 5), C.mats.gearSteel);
    lockSensorLever.position.set(x + side * .54, 2.90, z + .34);
    lockSensorLever.rotation.z = side * .9;
    const lockWire = new T.Mesh(new T.CylinderGeometry(.008, .008, .30, 5), C.mats.gearHose);
    lockWire.position.set(x + side * .54, 3.00, z + .28);
    lockWire.rotation.z = side * .38;
    lock.add(lockPad);
    lock.add(lockClevisA);
    lock.add(lockActBarrel);
    lock.add(lockActRod);
    lock.add(lockActEnd);
    lock.add(lockClevisB);
    lock.add(lockSprings[0]);
    lock.add(lockSprings[1]);
    lock.add(lockEyeA);
    lock.add(lockEyeB);
    lock.add(lockEyeC);
    lock.add(lockLink);
    lock.add(lockLink2);
    lock.add(lockKnee);
    lock.add(lockKneePin);
    lock.add(lockSensor);
    lock.add(lockSensorLever);
    lock.add(lockWire);
    markComponent(lock, 'lock');

    /* -------- 上位锁（图 13-7 上半部分） --------
       UPLOCK ROLLER 装在支柱外筒后侧，收起时沿弧线滚进舱顶的 UPLOCK 钩口。
       放下位滚轮跟着腿转下去，锁钩在回位弹簧作用下停在"张开"位。
       这两件是整套起落架里最容易被漏掉的零件：从舱口往里看，锁钩正对
       着滚轮，是判断"腿真的收上去了"的唯一机械证据。 */
    const uplockRoller = new T.Group();
    trunnion.add(uplockRoller);
    const upRollerBracket = new T.Mesh(new T.BoxGeometry(.075, .17, .30), C.mats.gearAnodized);
    upRollerBracket.position.set(side * .05, -.46, -.36);
    upRollerBracket.rotation.x = .14;
    const upRollerPin = new T.Mesh(new T.CylinderGeometry(.022, .022, .15, 8), C.mats.gearSteel);
    upRollerPin.rotation.z = Math.PI / 2;
    upRollerPin.position.set(side * .05, -.462, -.50);
    /* 滚轮本体：外圈是淬硬钢套，中间是轴承，两侧各一个垫圈 */
    const upRoller = new T.Mesh(new T.CylinderGeometry(.048, .048, .095, 16), C.mats.gearSteel);
    upRoller.rotation.z = Math.PI / 2;
    upRoller.position.set(side * .05, -.462, -.50);
    upRoller.castShadow = true;
    [-1, 1].forEach(function (s) {
      const washer = new T.Mesh(new T.CylinderGeometry(.056, .056, .012, 14), C.mats.gearZinc);
      washer.rotation.z = Math.PI / 2;
      washer.position.set(side * .05 + s * .054, -.462, -.50);
      uplockRoller.add(washer);
    });
    const upRollerBolt = new T.Mesh(new T.CylinderGeometry(.014, .014, .17, 6), C.mats.gearZinc);
    upRollerBolt.rotation.z = Math.PI / 2;
    upRollerBolt.position.set(side * (.05 + .09), -.462, -.50);
    uplockRoller.add(upRollerBracket);
    uplockRoller.add(upRollerPin);
    uplockRoller.add(upRoller);
    uplockRoller.add(upRollerBolt);
    markComponent(uplockRoller, 'uplock');

    /* 锁钩本体固定在舱顶结构上：两块侧耳夹住滚轮，钩爪由下方的
       小作动筒/回位弹簧收放。钩口中心要和收起后的滚轮重合。 */
    const uplockHook = new T.Group();
    uplockHook.name = 'gear-uplock';
    const hookX = x - side * .46;
    const hookY = 3.01;
    const hookZ = z - .50;
    uplockHook.position.set(hookX, hookY, hookZ);
    group.add(uplockHook);
    /* 安装座：一块贴翼盒下表面的加强板 + 两根斜撑 */
    const hookBase = new T.Mesh(new T.BoxGeometry(.30, .05, .34), C.mats.bayRib);
    hookBase.position.set(0, .095, 0);
    uplockHook.add(hookBase);
    [-1, 1].forEach(function (s) {
      const stay = new T.Mesh(new T.BoxGeometry(.045, .12, .045), C.mats.bayRib);
      stay.position.set(s * .11, .03, -.10);
      stay.rotation.x = s * -.12;
      uplockHook.add(stay);
    });
    /* 两侧耳片（沿 x 分开 0.15，滚轮连同垫圈 0.12 能进去） */
    const hookEars = [];
    [-1, 1].forEach(function (s) {
      const ear = new T.Mesh(new T.BoxGeometry(.028, .30, .30), C.mats.gearSteel);
      ear.position.set(s * .075, .0, .02);
      ear.castShadow = true;
      uplockHook.add(ear);
      hookEars.push(ear);
      /* 耳片下端倒圆：一个短轴套，滚轮进来时贴着它滚 */
      const boss = new T.Mesh(new T.CylinderGeometry(.042, .042, .032, 12), C.mats.gearZinc);
      boss.rotation.z = Math.PI / 2;
      boss.position.set(s * .082, -.12, .10);
      uplockHook.add(boss);
    });
    /* 钩爪：铰在耳片后下方，钩口朝前（+z）托住滚轮 */
    const hookJaw = new T.Group();
    hookJaw.position.set(0, -.145, -.055);
    const jawPlate = new T.Mesh(new T.BoxGeometry(.15, .05, .24), C.mats.gearSteel);
    jawPlate.position.set(0, .0, .09);
    const jawTip = new T.Mesh(new T.BoxGeometry(.15, .09, .05), C.mats.gearSteel);
    jawTip.position.set(0, .045, .205);
    const jawPin = new T.Mesh(new T.CylinderGeometry(.022, .022, .19, 8), C.mats.gearZinc);
    jawPin.rotation.z = Math.PI / 2;
    hookJaw.add(jawPlate);
    hookJaw.add(jawTip);
    hookJaw.add(jawPin);
    uplockHook.add(hookJaw);
    /* 回位弹簧：钩爪与安装座之间，一直把钩爪往"闭合"方向拉 */
    const hookSpring = unitSpring(.040, .007, 6, C.mats.gearSteel);
    uplockHook.add(hookSpring);
    const hookSpringTop = new T.Vector3(0, .16, -.09);
    /* 钩爪作动（开锁）小液压筒 */
    const hookActBody = new T.Mesh(new T.CylinderGeometry(.030, .026, .16, 10), C.mats.gearAnodized);
    hookActBody.position.set(0, .10, -.10);
    hookActBody.rotation.x = -.55;
    const hookActRod = new T.Mesh(new T.CylinderGeometry(.014, .014, .13, 8), C.mats.chrome);
    hookActRod.position.set(0, .015, -.045);
    hookActRod.rotation.x = -.55;
    uplockHook.add(hookActBody);
    uplockHook.add(hookActRod);
    /* 锁到位微动开关 */
    const hookSwitch = new T.Mesh(new T.BoxGeometry(.05, .06, .07), C.mats.gearAnodized);
    hookSwitch.position.set(side * .09, .16, .12);
    uplockHook.add(hookSwitch);
    const hookWire = new T.Mesh(new T.CylinderGeometry(.007, .007, .34, 5), C.mats.gearHose);
    hookWire.position.set(side * .14, .26, .02);
    hookWire.rotation.z = side * .5;
    uplockHook.add(hookWire);
    markComponent(uplockHook, 'uplock');
    details.uplock = { hook: hookJaw, spring: hookSpring, springTop: hookSpringTop };

    /* 飘带必须朝舱外：只给 rotY=side*.2 的话，左右两侧的飘带都指向 +x，
       左舷那条会甩进机身里，审计测出来左右包围盒差 26 mm。 */
    const pinGroup = makeSafetyPin(new T.Vector3(x + side * .70, 2.02, z + .42), side * .2 + (side < 0 ? Math.PI : 0));
    pinGroup.visible = false;
    group.add(pinGroup);
    details.pin = pinGroup;
    markComponent(pinGroup, 'pin');

    /* -------- 主起落架舱门：铰在舱口内缘的一整片门 --------
       原来把每侧的门切成前后两小段（各 0.52 m），展开后是四条 1.1×0.5 的
       窄板并排垂在翼根下面 —— 从侧面看就是一排百叶窗，完全不像门。
       真机主起落架舱门是**一整块**（图 13-6 里那两片大门），这里按一整片
       重做：z 跨整个舱口，铰在舱口内缘，放下时贴着支柱外侧垂着。 */
    const doorGroup = new T.Group();
    doorGroup.name = 'gear-bay-door';
    group.add(doorGroup);
    /* 门板必须和整流包同色：原来 clone 的是机腹的深蓝蒙皮（0x102a42），
       收起后门板在浅灰的整流包上读成一块"开着口子的黑洞"。 */
    const doorMat = C.mats.gearDoor;
    /* 包的底面高度：给定 x 偏移处，椭圆截面的下缘 */
    const shellBottomY = function (xoff, z) {
      const k = gearBayK(z);
      const rx = xoff >= 0 ? GEAR_BAY.rxOut * (.42 + .58 * k) : GEAR_BAY.rxIn * (.34 + .66 * k);
      const ry = GEAR_BAY.rd * (.12 + .88 * k);
      const u = clamp(xoff / Math.max(.001, rx), -1, 1);
      return GEAR_BAY.yTop - ry * Math.sqrt(Math.max(0, 1 - u * u));
    };
    /* 铰链线取在舱口**内侧**（x 偏移 -0.55）的包底上。A320 主起落架门就是
       铰在内侧纵梁上，放下时贴着支柱内侧垂着 —— 挂到外侧会把侧撑杆、
       两根下位锁拉簧全挡住，从外面什么机构都看不见。 */
    const HINGE_OFF = -.55;
    const hingeX = GEAR_BAY.x + HINGE_OFF;
    const hingeY = shellBottomY(HINGE_OFF, -4.60);
    const doorPivots = [];
    const doorLugs = [];
    const doorSpans = [[GEAR_BAY.bayZ0 - .01, GEAR_BAY.bayZ1 + .01]];
    doorSpans.forEach(function (seg) {
      const zc = (seg[0] + seg[1]) * .5;
      const pivot = new T.Group();
      pivot.position.set(side * hingeX, hingeY, zc);
      doorGroup.add(pivot);
      doorPivots.push(pivot);
      /* 门板取整流包的**曲面片**：x 每一点都按 shellBottomY 取包底，z 也跟着
         包底收头。
         之前横向取的是"铰链边 → 自由边"的一条直线弦，而包底在舱口中线处比
         这条弦低 100 mm —— 关上的门在包底凹进一个拳头，从机腹下面看是一个
         方形黑洞；门上的折边、加强筋、作动筒接头又都按固定 y 摆放，被这块
         斜板切成一条条露在门外的蓝色长条，这是收起位最扎眼的一处穿模。 */
      const FREE = -HINGE_OFF;                 // 自由边相对舱心的横向偏移
      const patch = function (x0, x1, z0, z1, lift, mat, nz, nx, cast) {
        nz = nz || 8;
        nx = nx || 10;
        const pos = [], idx = [];
        for (let i = 0; i <= nz; i++) {
          const z = lerp(z0, z1, i / nz);
          for (let j = 0; j <= nx; j++) {
            const xoff = lerp(x0, x1, j / nx);
            pos.push(
              side * (xoff - HINGE_OFF),
              shellBottomY(xoff, z) - hingeY + lift,
              z - zc
            );
          }
        }
        const NA = nx + 1;
        for (let i = 0; i < nz; i++) {
          for (let j = 0; j < nx; j++) {
            const p0 = i * NA + j, p1 = p0 + 1, p2 = p0 + NA, p3 = p2 + 1;
            if (side > 0) idx.push(p0, p1, p2, p1, p3, p2);
            else idx.push(p0, p2, p1, p1, p2, p3);
          }
        }
        const geo = new T.BufferGeometry();
        geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
        geo.setIndex(idx);
        geo.computeVertexNormals();
        const mesh = new T.Mesh(geo, mat);
        /* 只有门板投影。内衬、折边、筋条贴在门板内侧 24~46 mm，投影贴图
           一个 texel 约 37 mm，这个间距小于一个 texel —— 它们会在门板上
           烙出一片 40 mm 见方的深色小方块（shadow acne），看起来像门上有
           几个"贴着的小补丁"。收起位门本来就在舱里，不投影也看不出来。 */
        mesh.castShadow = !!cast;
        mesh.receiveShadow = true;
        pivot.add(mesh);
        return mesh;
      };
      /* 门板：只比包底低 4 mm —— 关上时与整流包齐平，看不出是个洞 */
      const panel = patch(HINGE_OFF, FREE, seg[0], seg[1], -.004, doorMat, 8, 12, true);
      panel.userData.doorPanel = true;
      /* 内衬：门内侧的底漆面，同时当遮挡板用（门板是零厚度曲面） */
      patch(HINGE_OFF, FREE, seg[0], seg[1], .024, C.mats.bayInterior, 8, 12);

      /* 门的骨架：自由边折边 + 两道纵向加强筋。全部贴着门板曲面取，抬 40 mm
         放在门内侧 —— 原来都是摆在固定 y 上的方盒子，收起位会被门板切开。 */
      const len = seg[1] - seg[0];
      patch(FREE - .085, FREE - .004, seg[0] + .02, seg[1] - .02, .040, C.mats.bayRib, 6, 2);
      [-1, 1].forEach(function (s) {
        const zr = zc + s * len * .30;
        patch(-.44, .44, zr - .032, zr + .032, .046, C.mats.bayRib, 1, 6);
      });
      /* 门作动筒接头，贴在门内侧靠自由边 */
      const lug = new T.Mesh(new T.CylinderGeometry(.030, .030, .10, 8), C.mats.gearSteel);
      lug.rotation.z = Math.PI / 2;
      const lugX = .40;
      lug.position.set(
        side * (lugX - HINGE_OFF),
        shellBottomY(lugX, zc) - hingeY + .062,
        len * .30
      );
      pivot.add(lug);
      doorLugs.push(lug.position.clone());
    });
    /* 铰链座固定在包的结构上，不随门转。原来铰链销压在 hingeY+.015、
       销半径 42 mm，销的下缘比门板低 21 mm —— 收起位在铰链线上露出三颗
       半圆疙瘩。现在每颗销按所在站位的**包底高度**上抬 40 mm：包底在
       舱口两端各有收头（k<1），用固定 hingeY 的话，最前最后一颗还会探出来。 */
    [GEAR_BAY.bayZ0 + .04, (GEAR_BAY.bayZ0 + GEAR_BAY.bayZ1) * .5, GEAR_BAY.bayZ1 - .04].forEach(function (z) {
      const ly = shellBottomY(HINGE_OFF, z);
      const lug = new T.Mesh(new T.CylinderGeometry(.032, .032, .11, 10), C.mats.gearSteel);
      lug.rotation.x = Math.PI / 2;
      lug.position.set(side * hingeX, ly + .058, z);
      doorGroup.add(lug);
      const bracket = new T.Mesh(new T.BoxGeometry(.07, .09, .10), C.mats.gearAnodized);
      bracket.position.set(side * (hingeX - .035), ly + .090, z);
      doorGroup.add(bracket);
    });
    /* 门作动筒：筒体固定在包内结构上，活塞杆连到门内侧 —— 门不是"自己飘开"的 */
    const doorAct = new T.Group();
    doorGroup.add(doorAct);
    const doorActA = new T.Vector3(side * (hingeX + .20), hingeY + .30, -4.34);
    const doorActPad = new T.Mesh(new T.BoxGeometry(.09, .09, .09), C.mats.gearAnodized);
    doorActPad.position.copy(doorActA);
    const doorActBarrel = new T.Mesh(new T.CylinderGeometry(.036, .032, 1, 10, 1), C.mats.gearAnodized);
    const doorActRod = unitTube(.020, C.mats.chrome);
    const doorActEnd = new T.Mesh(new T.SphereGeometry(.030, 8, 6), C.mats.gearSteel);
    doorAct.add(doorActPad);
    doorAct.add(doorActBarrel);
    doorAct.add(doorActRod);
    doorAct.add(doorActEnd);
    markComponent(doorGroup, 'doors');
    details.legDoor = doorGroup;

    details.update = function (o) {
      o = o || {};
      const retract = clamp(o.retract || 0, 0, 1);
      const comp = clamp(o.compression || 0, 0, 1);
      trunnion.rotation.z = -side * retract * MAIN_GEAR_STOW;
      /* 收起到位时整条腿再抬 75 mm：舱门关闭位与包底齐平（y≈2.52~2.69），
         舱内凡是低于这层的螺栓、销轴、锁钩都会从门板下面露出来。抬这一下
         把所有件压到门以上，同时把轮胎从包底轮廓里彻底收进去 —— 抬 45 mm
         时轮胎下缘还比包底低 16 mm，从机腹下面能看到一线黑边。 */
      trunnion.position.y = 2.96 - comp * .08 + retract * .075;
      /* -0.05：轮胎（外径 .51）原来离地 50 mm，落地后正好压到 y=0 */
      piston.position.y = -.05 + comp * .16;
      trunnion.updateMatrix();
      piston.updateMatrix();

      // torque links
      const ta = new T.Vector3(0, -.55, .02);
      const tb = new T.Vector3(0, -2.08 + comp * .16, .03);
      /* 扭力臂膝点朝"后外侧"鼓出：真机这对连杆的折角很明显，是起落架侧面
         最容易被认出来的机构之一。原来 .80/.78 两根杆几乎拉直（跨距 1.53），
         膝点只鼓出 0.23 m，整个机构贴在支柱背后根本看不见。 */
      /* 收起位把膝点往「上」提：hint 不带 y 分量时，扭力臂膝点落在 y≈2.55，
         正好穿过关闭的舱门（2.57~2.69），从机腹下面能看到一个螺栓组吊在门外。 */
      /* hint 在 trunnion 局部系里：收起后局部 −y 正好指向世界 +y（向上），
         所以这里给负值才能把膝点提到舱内；给正号会把螺栓组甩到舱门外。 */
      const tk = solveLink(ta, tb, .88, .86, new T.Vector3(side * (1 - .75 * retract), -.9 * retract, .55));
      setTube(mTorqueUpper, ta, tk);
      setTube(mTorqueLower, tk, tb);
      mTorqueKnee.position.copy(tk);
      mTorqueBushing.position.copy(tk);
      mTorqueNuts.position.copy(tk);
      mTorqueClevisA.position.copy(ta);
      mTorqueClevisB.position.copy(tb);

      // 收放作动筒：筒身固定在翼盒接头上，活塞杆跟着支柱转
      const actB = new T.Vector3(side * .18, -.52, .12).applyMatrix4(trunnion.matrix);
      const actMid = actA.clone().lerp(actB, .62);
      setTube(actBarrel, actA, actMid);
      setTube(actRod, actMid, actB);
      actGland.position.copy(actMid);
      actGland.quaternion.copy(actBarrel.quaternion);
      actRodEnd.position.copy(actB);
      actClevisB.position.copy(actB);

      // 阻力撑杆：翼盒前梁 → 支柱前侧
      const auxB = new T.Vector3(side * .12, -.86, .18).applyMatrix4(trunnion.matrix);
      const auxMid = auxA.clone().lerp(auxB, .55);
      setTube(auxLink, auxA, auxMid);
      setTube(auxLink2, auxMid, auxB);
      auxClevisB.position.copy(auxB);
      auxPin.position.copy(auxB);

      // brake lines down the leg to each caliper
      [-1, 1].forEach(function (s, i) {
        const top = new T.Vector3(s * .158, -.84, .09);
        const mid = new T.Vector3(s * .112, -1.58, .085).applyMatrix4(piston.matrix);
        const bottom = new T.Vector3(s * .30, -2.24, .06).applyMatrix4(piston.matrix);
        setTube(hoseUpper[i], top, mid);
        setTube(hoseLower[i], mid, bottom);
      });

      const strutPoint = new T.Vector3(0, -.92, .04).applyMatrix4(trunnion.matrix);
      const bk = solveLink(braceA, strutPoint, .78, .76, new T.Vector3(side, .25 * retract, .3));
      setTube(braceUpper, braceA, bk);
      setTube(braceLower, bk, strutPoint);
      braceKnee.position.copy(bk);
      braceKneePin.position.copy(bk);
      braceClevisB.position.copy(strutPoint);

      const lockB = bk;
      const lockMid = lockA.clone().lerp(lockB, .58);
      setTube(lockActBarrel, lockA, lockMid);
      setTube(lockActRod, lockMid, lockB);
      lockActEnd.position.copy(lockB);
      lockClevisB.position.copy(lockB);
      /* 两根拉簧从肘节斜拉到支柱上的两个吊耳（前后错开 0.18 m） */
      const spA = new T.Vector3(side * .21, -.56, .16).applyMatrix4(trunnion.matrix);
      const spB = new T.Vector3(side * .21, -.56, -.02).applyMatrix4(trunnion.matrix);
      setTube(lockSprings[0], bk, spA);
      setTube(lockSprings[1], bk, spB);
      lockEyeA.position.copy(bk);
      lockEyeB.position.copy(spA);
      lockEyeC.position.copy(spB);
      /* 锁连杆：肘节到上侧撑杆中部的一根副杆，锁定后把肘节顶死 */
      const lockTop = bk.clone().lerp(braceA, .40).add(new T.Vector3(side * .062, -.012, .015));
      setTube(lockLink, bk, lockTop);
      setTube(lockLink2, lockTop, bk.clone().lerp(braceA, .12).add(new T.Vector3(side * .062, -.012, .015)));
      lockKnee.position.copy(bk);
      lockKneePin.position.copy(bk);

      /* 上位锁：收到位钩爪才合上，把滚轮锁在钩口里 */
      const upClosed = smooth01((retract - .86) / .12);
      hookJaw.rotation.x = (1 - upClosed) * .62;
      const jawEnd = new T.Vector3(0, -.13, .17).applyEuler(hookJaw.rotation).add(hookJaw.position);
      setTube(hookSpring, hookSpringTop, jawEnd);

      /* 舱门：腿放下时门摆开（贴支柱外侧垂着），收起时摆回与包底齐平。
         一整片门绕内缘铰链转 0 → 84°，作动筒跟着伸缩。 */
      const swing = (1 - retract) * 1.466;
      const arm = HINGE_OFF > 0 ? 1 : -1;
      doorPivots.forEach(function (p, i) {
        p.rotation.z = side * arm * swing;
        p.updateMatrix();
        const span = doorSpans[i] ? (doorSpans[i][1] - doorSpans[i][0]) : 1.1;
        const bp = (doorLugs[i] || new T.Vector3(side * .95, .05, span * .30)).clone().applyMatrix4(p.matrix);
        const mid = doorActA.clone().lerp(bp, .55);
        setTube(doorActBarrel, doorActA, mid);
        setTube(doorActRod, mid, bp);
        doorActEnd.position.copy(bp);
      });
    };

    details.update({ retract: 0, compression: 0 });

    C.gearDetails[id] = details;
    registerPart(id, group);
    details.parts = collectComponents(group);
    return group;
  }

  /* ---------------- 翼身整流罩 / 主起落架舱（Build 07） ---------------- */

  const FAIRING_SECTIONS = [
    { z: -7.6, rx: .08, ry: .05 },
    { z: -6.9, rx: .55, ry: .20 },
    { z: -5.7, rx: 1.34, ry: .40 },
    { z: -4.2, rx: 1.92, ry: .53 },
    { z: -2.4, rx: 2.12, ry: .58 },
    { z: 0, rx: 2.16, ry: .59 },
    { z: 2.2, rx: 2.02, ry: .55 },
    { z: 4.0, rx: 1.63, ry: .46 },
    { z: 5.5, rx: .85, ry: .27 },
    { z: 6.4, rx: .12, ry: .08 }
  ];

  function fairingProfile(z) {
    const t = FAIRING_SECTIONS;
    if (z <= t[0].z) return t[0];
    if (z >= t[t.length - 1].z) return t[t.length - 1];
    for (let i = 0; i < t.length - 1; i++) {
      if (z <= t[i + 1].z) {
        const k = smooth01((z - t[i].z) / (t[i + 1].z - t[i].z));
        return { rx: lerp(t[i].rx, t[i + 1].rx, k), ry: lerp(t[i].ry, t[i + 1].ry, k) };
      }
    }
    return t[t.length - 1];
  }

  function fairingPoint(z, a, out) {
    const p = fairingProfile(z);
    return [Math.cos(a) * (p.rx + (out || 0)), 2.72 + Math.sin(a) * (p.ry + (out || 0)), z];
  }

  /* 主起落架收上角。1.60 rad 时靠外侧那只轮胎（局部 x=+0.335）绕耳轴转过 90°
     反而往下沉了 0.33 m，轮底停在 y=2.19 —— 低于机腹下缘 2.45，收起后从机腹
     下面能看见半只轮子吊在外面。给到 1.78 rad（102°）后，外侧轮心抬到
     y≈3.13、轮底 2.62，整组轮子落进机身腹部轮廓以内。 */
  const MAIN_GEAR_STOW = 1.86;

  /* 主起落架舱口原本开在整流罩侧下方（-52.5°…+15°），但整流罩在 z=-3 处
     半宽只有 2.05 m，起落架腿在 x=±3.14 —— 洞和腿差 1.1 m，从机腹下面看
     就是一个空黑洞挂在内侧、腿从别处长出来。舱口已改到下面
     buildGearBayFairing() 生成的耳轴整流包上，这里不再开洞。 */
  const GEAR_APERTURE = null;

  function inGearAperture() {
    return false;
  }

  /* 按 (z, 角度) 网格生成整流罩上的曲面片，主起落架舱门直接用它 */
  function fairingPanelGeometry(z0, z1, a0, a1, out, thick) {
    const nz = 8;
    const na = 10;
    const pos = [];
    const idx = [];
    const push = function (i, j, d) {
      const z = lerp(z0, z1, i / nz);
      const a = lerp(a0, a1, j / na);
      const p = fairingPoint(z, a, d);
      pos.push(p[0], p[1], p[2]);
    };
    for (let i = 0; i <= nz; i++) for (let j = 0; j <= na; j++) push(i, j, out);
    for (let i = 0; i <= nz; i++) for (let j = 0; j <= na; j++) push(i, j, out - thick);
    const NA = na + 1;
    const O = function (i, j) { return i * NA + j; };
    const I = function (i, j) { return (nz + 1) * NA + i * NA + j; };
    for (let i = 0; i < nz; i++) {
      for (let j = 0; j < na; j++) {
        idx.push(O(i, j), O(i, j + 1), O(i + 1, j));
        idx.push(O(i, j + 1), O(i + 1, j + 1), O(i + 1, j));
        idx.push(I(i, j), I(i + 1, j), I(i, j + 1));
        idx.push(I(i, j + 1), I(i + 1, j), I(i + 1, j + 1));
      }
    }
    for (let j = 0; j < na; j++) {
      idx.push(O(0, j), I(0, j), I(0, j + 1), O(0, j), I(0, j + 1), O(0, j + 1));
      idx.push(O(nz, j), O(nz, j + 1), I(nz, j + 1), O(nz, j), I(nz, j + 1), I(nz, j));
    }
    for (let i = 0; i < nz; i++) {
      idx.push(O(i, 0), O(i + 1, 0), I(i + 1, 0), O(i, 0), I(i + 1, 0), I(i, 0));
      idx.push(O(i, na), I(i, na), I(i + 1, na), O(i, na), I(i + 1, na), O(i + 1, na));
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  function buildBellyFairing() {
    const group = new T.Group();
    group.name = 'belly-fairing';
    /* 沿 z 细分到 0.25 m 一格：原来只有 8 个截面，舱口边缘会跨整条长条 */
    const rings = [];
    for (let z = -7.6; z <= 6.4 + 1e-6; z += .25) rings.push(z);
    const radial = 48;
    const positions = [];
    const uvs = [];
    const indices = [];
    rings.forEach(function (z, i) {
      const p = fairingProfile(z);
      for (let j = 0; j < radial; j++) {
        const a = j / radial * TAU;
        positions.push(Math.cos(a) * p.rx, 2.72 + Math.sin(a) * p.ry, z);
        uvs.push(j / radial, i / (rings.length - 1));
      }
    });
    for (let i = 0; i < rings.length - 1; i++) {
      for (let j = 0; j < radial; j++) {
        const jn = (j + 1) % radial;
        const ac = (j + .5) / radial * TAU;
        if (inGearAperture(lerp(rings[i], rings[i + 1], .5), ac)) continue;
        const a = i * radial + j;
        const b = i * radial + jn;
        const c = (i + 1) * radial + j;
        const d = (i + 1) * radial + jn;
        indices.push(a, c, b, b, c, d);
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    /* 双面：从舱口看进去必须看到整流罩内壁，而不是穿透到天空 */
    const fairMat = C.mats.shell.clone();
    fairMat.side = T.DoubleSide;
    const mesh = new T.Mesh(geo, fairMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    // end caps
    [-7.6, 6.4].forEach(function (z) {
      const t = fairingProfile(z);
      const cap = new T.Mesh(new T.CircleGeometry(Math.max(.04, t.rx), 28), C.mats.panel);
      cap.scale.y = Math.max(.3, t.ry / Math.max(.04, t.rx));
      cap.position.set(0, 2.72, z + (z < 0 ? -.01 : .01));
      cap.rotation.x = z < 0 ? Math.PI / 2 : -Math.PI / 2;
      group.add(cap);
    });
    // centre seam
    const seam = new T.Mesh(new T.BoxGeometry(.035, .035, 12.8), C.mats.darkMetal);
    seam.position.set(0, 2.16, -.6);
    group.add(seam);
    /* 舱内结构：几道框与纵梁，透过舱口能看到，不再是一个空壳。
       框原来固定 1.9 m 长、中心偏在 x=1.1 —— 外端伸到 x=2.05，而整流罩
       在 z=−5.12 处的半宽只有 1.57、起落架包的包底在那一带也只到 2.72，
       框的两头就从罩面下面戳出来，在机腹上留下两根深色横杆。改成按该站位
       的罩宽取长、左右对称。 */
    [[-5.12, 2.62], [-4.07, 2.62]].forEach(function (b) {
      const w = Math.min(2.9, 2 * fairingProfile(b[0]).rx * .86);
      const frame = new T.Mesh(new T.BoxGeometry(w, .09, .08), C.mats.bayRib);
      frame.position.set(0, b[1], b[0]);
      group.add(frame);
    });
    [1, -1].forEach(function (side) {
      const beam = new T.Mesh(new T.BoxGeometry(.07, .07, 2.7), C.mats.bayRib);
      beam.position.set(side * 1.35, 2.86, -4.6);
      group.add(beam);
      const panel = new T.Line(
        new T.BufferGeometry().setFromPoints([
          new T.Vector3(side * .7, 2.18, -4.9),
          new T.Vector3(side * 1.3, 2.26, -1.7),
          new T.Vector3(side * 1.3, 2.26, 2.4),
          new T.Vector3(side * .7, 2.16, 5.2)
        ]),
        new T.LineBasicMaterial({ color: 0x3d5964, transparent: true, opacity: .55 })
      );
      group.add(panel);
    });
    registerPart('belly-fairing', group);
    return group;
  }

  /* ---------------- 主起落架耳轴整流包（gear bay blister） ----------------
     问题：耳轴在 x=±3.14、y≈2.96，而翼身整流罩在同一站半宽只有 2.05 m，
     包不住这条腿；腿顶悬在机翼下表面下方约 0.1 m 处，从侧面看就是"
     一根管子抵着翼面"，没有任何舱口边界。

     真机 A320 在翼根后段下方有一块包住耳轴与支柱上段的整流包，腿从包的
     底面开口伸出来。这里照这个做：沿 z 扫一条椭圆截面，**顶部永远插进
     机翼蒙皮**（所以包是从翼面上"垂下来"的，不是悬空挂着的），前后两端
     收成薄片，底面按角度开出口。

     截面用非对称半径：上半 ru 固定（保证顶到翼面以上），下半 rd 由 k(z)
     控制 —— 这样端部收尖时只是下缘贴近翼面，不会变成一根悬空的鱼雷。 */
  const GEAR_BAY = {
    x: 3.14,
    /* 截面中心取翼根下表面（y≈3.02）：这一版把包压扁了。
       原来 rd=0.70、底到 2.44，包在翼下鼓出 0.6 m，远看是一个挂在
       翼下的"吊舱"，而不是包住耳轴的整流罩。真机这个位置只鼓出
       0.3 m 左右，腿几乎是贴着翼面伸出来的。 */
    yTop: 3.02,
    ru: .46,           // 上半径（插进机翼，保证包从翼面长出来）
    rd: .50,           // 下半径（底面 2.52）
    rxOut: .74,        // 外侧半径
    /* 内侧半径给到 1.18：包的内缘伸到 x≈1.96，插进翼身整流罩(2.05)里。
       原来只到 2.28，两个曲面之间留着 0.23 m 的缝 —— 从机腹下面看是
       "整流罩"和"起落架鼓包"两个互不相干的独立凸起。 */
    rxIn: 1.35,
    z0: -5.52,
    z1: -3.70,
    bayZ0: -5.16,
    bayZ1: -4.06,
    bayA0: -104 * DEG,
    bayA1: -76 * DEG
  };

  function gearBayK(z) {
    const b = GEAR_BAY;
    const t = (z - b.z0) / (b.z1 - b.z0);
    if (t <= 0 || t >= 1) return 0;
    const head = smooth01(t / .17);
    const tail = smooth01((1 - t) / .21);
    return Math.min(head, tail);
  }

  function gearBayPoint(side, z, a) {
    const b = GEAR_BAY, k = gearBayK(z);
    const ca = Math.cos(a), sa = Math.sin(a);
    const rx = ca >= 0 ? b.rxOut * (.42 + .58 * k) : b.rxIn * (.34 + .66 * k);
    const ry = sa >= 0 ? b.ru : b.rd * (.12 + .88 * k);
    return new T.Vector3(side * (b.x + ca * rx), b.yTop + sa * ry, z);
  }

  function inGearBayOpening(side, z, a) {
    const b = GEAR_BAY;
    if (z < b.bayZ0 || z > b.bayZ1) return false;
    if (Math.sin(a) > -.55) return false;          // 只在下半部
    const p = gearBayPoint(side, z, a);
    return Math.abs(Math.abs(p.x) - b.x) < .46;    // 舱口净宽 0.92 m
  }

  function buildGearBayFairing(side) {
    const b = GEAR_BAY;
    const group = new T.Group();
    group.name = side < 0 ? 'gear-bay-fairing-l' : 'gear-bay-fairing-r';
    const nz = 26, na = 40;
    const pos = [], idx = [], uvs = [];
    for (let i = 0; i <= nz; i++) {
      const z = lerp(b.z0, b.z1, i / nz);
      for (let j = 0; j < na; j++) {
        const a = j / na * TAU;
        const p = gearBayPoint(side, z, a);
        pos.push(p.x, p.y, p.z);
        uvs.push(j / na, i / nz);
      }
    }
    for (let i = 0; i < nz; i++) {
      const zc = lerp(b.z0, b.z1, (i + .5) / nz);
      for (let j = 0; j < na; j++) {
        const jn = (j + 1) % na;
        const ac = (j + .5) / na * TAU;
        const ak = ac > Math.PI ? ac - TAU : ac;   // -π..π，便于和开口区间比较
        if (inGearBayOpening(side, zc, ak)) continue;
        const a0 = i * na + j, b0 = i * na + jn;
        const c0 = (i + 1) * na + j, d0 = (i + 1) * na + jn;
        if (side > 0) idx.push(a0, c0, b0, b0, c0, d0);
        else idx.push(a0, b0, c0, b0, d0, c0);
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mat = C.mats.shell.clone();
    mat.side = T.DoubleSide;
    const mesh = new T.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);

    /* 前后端盖：包是一条扫掠管，两端 k→0 时截面并不为零（rx .31 / rd .06），
       不收口就是两个敞开的"喇叭口"——从侧面看像一个罩在腿上的灯罩。
       用同一组截面点做三角扇把两端封上。 */
    [b.z0, b.z1].forEach(function (z) {
      const pts = [side * b.x, b.yTop, z];
      let fan = [];
      for (let j = 0; j < na; j++) {
        const p = gearBayPoint(side, z, j / na * TAU);
        pts.push(p.x, p.y, p.z);
      }
      for (let j = 0; j < na; j++) {
        const p0 = 1 + j, p1 = 1 + (j + 1) % na;
        if (side > 0) fan.push(0, p0, p1); else fan.push(0, p1, p0);
      }
      const capGeo = new T.BufferGeometry();
      capGeo.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
      capGeo.setIndex(fan);
      capGeo.computeVertexNormals();
      const cap = new T.Mesh(capGeo, mat);
      cap.castShadow = true;
      group.add(cap);
    });

    /* 舱腔：原来这里塞了一个 0.86×0.44×1.26 的深色实心盒，等于把整个舱口
       堵成一块黑板 —— 从下往上看永远是一个黑洞，里面的上位锁、舱壁、
       加强框全被挡住。改成"五面壁"的内衬舱：顶板 + 四壁，中间是空的，
       抬头正好看见 UPLOCK 钩爪和滚轮。 */
    const bayInner = new T.Group();
    const bayH = new T.Mesh(new T.BoxGeometry(1.00, .04, 1.24), C.mats.bayInterior);
    bayH.position.set(side * b.x, b.yTop + .02, (b.bayZ0 + b.bayZ1) * .5);
    bayH.receiveShadow = true;
    bayInner.add(bayH);
    /* 只放顶板和两道纵向长桁：包本身是双面材质，从洞口抬头看到的就是
       包的内表面。原来四面都加了 0.52 m 高的竖墙，结果四块板正对洞口，
       把起落架舱盖成了一个"设备柜"，里面什么都看不见。 */
    [-1, 1].forEach(function (sx) {
      const stringer = new T.Mesh(new T.BoxGeometry(.05, .07, 1.16), C.mats.bayRib);
      stringer.position.set(side * (b.x + sx * .34), b.yTop - .03, (b.bayZ0 + b.bayZ1) * .5);
      bayInner.add(stringer);
    });
    group.add(bayInner);
    /* 舱口唇边：原来沿开口补了一圈 45×50 mm 的方梁，从正下方看是一副
       横平竖直的"窗框"，把舱内全挡住；真机舱口只是蒙皮切口 + 一圈很窄的
       加强边，这里收到 22 mm，贴着洞口走。
       z 上再往舱里退 50 mm、y 抬到 −0.36：唇边原来正落在舱门的前后两条
       边上（z=−5.16 / −4.06），门板到边就断了，唇边那 26 mm 厚的立面正好
       从门的边线里探出来，收起位是包底前后各一道深色小横条。 */
    [b.bayZ0 + .05, b.bayZ1 - .05].forEach(function (z) {
      const lip = new T.Mesh(new T.BoxGeometry(.46, .022, .026), C.mats.bayRib);
      lip.position.set(side * (b.x + .02), b.yTop - .36, z);
      group.add(lip);
    });
    /* 包内两道加强框，透过开口能看到。原来长 1.10（x 2.65…3.75），
       两端都伸到开口外面：外侧那端在包肩上比包底低 20 mm，收起位是
       包底外侧两根露在外的深色横杆。收到 0.84 并抬到 −0.26。 */
    [b.bayZ0 + .22, b.bayZ1 - .22].forEach(function (z) {
      const rib = new T.Mesh(new T.BoxGeometry(.84, .05, .06), C.mats.bayRib);
      rib.position.set(side * b.x, b.yTop - .26, z);
      group.add(rib);
    });
    return group;
  }

  /* ------------------------------------------------------------------ */
  /* Interior modules                                                    */
  /* ------------------------------------------------------------------ */
  function instancedBoxes(group, geo, material, transforms) {
    const inst = new T.InstancedMesh(geo, material, transforms.length);
    const dummy = new T.Object3D();
    transforms.forEach(function (tr, i) {
      dummy.position.set(tr.x, tr.y, tr.z);
      dummy.rotation.set(tr.rx || 0, tr.ry || 0, tr.rz || 0);
      dummy.scale.set(tr.sx || 1, tr.sy || 1, tr.sz || 1);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    inst.castShadow = false;
    inst.receiveShadow = true;
    group.add(inst);
    return inst;
  }

  function buildCabin() {
    const group = new T.Group();
    group.name = 'cabin';
    const floor = new T.Mesh(new T.BoxGeometry(3.46, .08, 18.2), C.mats.cabinFloor);
    floor.position.set(0, 3.32, -.2);
    group.add(floor);
    const carpet = new T.Mesh(new T.BoxGeometry(.64, .012, 15.2), C.mats.cabinCarpet);
    carpet.position.set(0, 3.37, -.2);
    group.add(carpet);
    // cut-away sidewalls: low enough that the seats read from a side view
    [1, -1].forEach(function (side) {
      const wall = new T.Mesh(new T.BoxGeometry(.055, .48, 15.5), C.mats.cabinWall);
      wall.position.set(side * 1.79, 3.73, -.2);
      group.add(wall);
      for (let i = 0; i < 12; i++) {
        const rib = new T.Mesh(new T.BoxGeometry(.035, .55, .06), C.mats.panel);
        rib.position.set(side * 1.75, 4.0, -7.0 + i * 1.25);
        group.add(rib);
      }
      const bin = new T.Mesh(new T.BoxGeometry(.48, .32, 13.9), C.mats.bin);
      bin.position.set(side * 1.48, 5.96, -.1);
      group.add(bin);
      const light = new T.Mesh(new T.BoxGeometry(.02, .022, 13.4), C.mats.warm);
      light.position.set(side * 1.24, 5.79, -.1);
      group.add(light);
    });
    const ceiling = new T.Mesh(new T.BoxGeometry(1.2, .08, 14.0), C.mats.cabinWall);
    ceiling.position.set(0, 6.24, -.1);
    group.add(ceiling);
    [1, -1].forEach(function (side) {
      const light = new T.Mesh(new T.BoxGeometry(.03, .018, 13.6), C.mats.warm);
      light.position.set(side * .38, 6.19, -.1);
      group.add(light);
    });
    // bulkheads with a central aisle opening
    [7.3, -7.59].forEach(function (z) {
      [1, -1].forEach(function (side) {
        const panel = new T.Mesh(new T.BoxGeometry(1.45, 2.55, .08), C.mats.cabinWall);
        panel.position.set(side * 1.03, 4.55, z);
        group.add(panel);
      });
    });
    /* -------- 座位构型：3 种航司布局可实时切换 --------
       标准 150 / 高密度 180 / 两舱 132，排数、间距与商务舱 2+2 布局都不同。 */
    const CABIN_CONFIGS = {
      standard: { label: '标准 150', en: 'STANDARD', rows: 14, pitch: .98, biz: 0 },
      dense: { label: '高密度 180', en: 'HIGH DENSITY', rows: 18, pitch: .78, biz: 0 },
      twoclass: { label: '两舱 132', en: 'TWO CLASS', rows: 13, pitch: 1.02, biz: 4 }
    };
    const ECO_XS = [-1.43, -.97, -.51, .51, .97, 1.43];
    const BIZ_XS = [-1.16, -.62, .62, 1.16];
    let seatGroup = null;
    let cabinConfigKey = 'standard';

    function makeSeats(key) {
      const cfg = CABIN_CONFIGS[key] || CABIN_CONFIGS.standard;
      if (seatGroup) {
        group.remove(seatGroup);
        seatGroup.traverse(function (o) { if (o.isMesh && o.geometry) o.geometry.dispose(); });
        seatGroup = null;
      }
      const sg = new T.Group();
      sg.name = 'cabin-seats-' + key;
      const rows = [];
      for (let i = 0; i < cfg.rows; i++) {
        const z = -(cfg.rows - 1) * cfg.pitch * .5 + i * cfg.pitch - .20;
        const biz = i < cfg.biz;
        (biz ? BIZ_XS : ECO_XS).forEach(function (x) { rows.push({ x: x, z: z, biz: biz }); });
      }
      const buildSet = function (list, w, dep, mat) {
        if (!list.length) return;
        const baseTr = [], backTr = [], headTr = [], armTr = [], beltTr = [], plaqueTr = [];
        list.forEach(function (r) {
          baseTr.push({ x: r.x, y: 3.52, z: r.z });
          backTr.push({ x: r.x, y: 3.82, z: r.z - .18, rx: -.12 });
          headTr.push({ x: r.x, y: 4.17, z: r.z - .24, rx: -.12 });
          [-1, 1].forEach(function (s) {
            armTr.push({ x: r.x + s * (w * .5 + .003), y: 3.645, z: r.z + .015 });
          });
          beltTr.push({ x: r.x, y: 3.955, z: r.z - .128, rx: -.12 });
          if (Math.abs(r.x) < .6) plaqueTr.push({ x: r.x, y: 4.245, z: r.z - .30 });
        });
        instancedBoxes(sg, new T.BoxGeometry(w, .11, dep), mat, baseTr);
        instancedBoxes(sg, new T.BoxGeometry(w, .56, .10), mat, backTr);
        instancedBoxes(sg, new T.BoxGeometry(w - .06, .16, .11), C.mats.seatLight, headTr);
        instancedBoxes(sg, new T.BoxGeometry(.034, .05, dep * .76), C.mats.seatArm, armTr);
        instancedBoxes(sg, new T.BoxGeometry(w * .77, .048, .016), C.mats.belt, beltTr);
        instancedBoxes(sg, new T.BoxGeometry(.15, .058, .012), C.mats.plaque, plaqueTr);
      };
      buildSet(rows.filter(function (r) { return !r.biz; }), .39, .45, C.mats.seat);
      buildSet(rows.filter(function (r) { return r.biz; }), .52, .50, C.mats.seat);
      sg.traverse(function (o) { if (o.isMesh) o.userData.xrayFade = true; });
      group.add(sg);
      seatGroup = sg;
      cabinConfigKey = key;
      return sg;
    }
    makeSeats('standard');
    C.setCabinConfig = makeSeats;
    C.cabinConfigs = CABIN_CONFIGS;

    /* -------- 厨房 / 盥洗室：开放正面的柜体框架 + 内部设备 --------
       原来的实心方块换成了后板 / 顶底 / 侧板 / 隔板，正面敞开，
       餐车、烤箱、马桶、洗手池从剖视机位能直接看到。 */
    const CAB_W = .90, CAB_H = 1.90, CAB_D = .72;
    const makeCabinet = function (x, z, isGalley) {
      const cx = x, cy = 4.0, cz = z;
      const front = x > 0 ? cx - CAB_W / 2 : cx + CAB_W / 2;
      const back = x > 0 ? cx + CAB_W / 2 : cx - CAB_W / 2;
      const inward = x > 0 ? -1 : 1;      // 从正面往柜内的方向
      const add = function (w, h, d, px, py, pz, mat) {
        const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat);
        m.position.set(px, py, pz);
        m.castShadow = false;
        m.userData.xrayFade = true;
        group.add(m);
        return m;
      };
      add(.035, CAB_H, CAB_D, back, cy, cz, C.mats.bin);
      [-1, 1].forEach(function (s) {
        add(CAB_W, .040, CAB_D, cx, cy + s * CAB_H / 2, cz, C.mats.bin);
        add(CAB_W, CAB_H, .035, cx, cy, cz + s * CAB_D / 2, C.mats.bin);
      });
      add(CAB_W - .06, .030, CAB_D - .06, cx, cy - .10, cz, C.mats.panel);

      if (isGalley) {
        /* 下层两个餐车槽 + 餐车 */
        [-.18, .18].forEach(function (dz) {
          add(CAB_W - .10, .70, .30, cx, 3.66, cz + dz, C.mats.cabinWall);
          add(CAB_W - .20, .56, .26, front + inward * .12, 3.66, cz + dz, C.mats.panel);
          add(.024, .10, .18, front + inward * .25, 3.72, cz + dz, C.mats.chrome);
          add(CAB_W - .20, .02, .26, front + inward * .12, 3.37, cz + dz, C.mats.darkMetal);
        });
        /* 上层烤箱 + 咖啡机 + 水槽 */
        add(CAB_W - .16, .32, .42, cx, 4.38, cz - .14, C.mats.darkMetal);
        add(.020, .22, .30, front + inward * .020, 4.38, cz - .14, C.mats.black);
        add(.16, .24, .26, cx + inward * .22, 4.38, cz + .22, C.mats.panel);
        add(.07, .05, .07, front + inward * .10, 4.55, cz + .22, C.mats.chrome);
        add(CAB_W - .22, .035, .22, cx, 4.20, cz + .24, C.mats.panel);
        add(.035, .10, .035, cx - inward * .10, 4.27, cz + .24, C.mats.chrome);
        /* 上部储物柜门（细框 + 把手） */
        [-1, 1].forEach(function (s) {
          const door = add(.020, .36, .30, front + inward * .012, 4.76, cz + s * .17, C.mats.bin);
          door.userData.noShadow = true;
          add(.030, .035, .10, front + inward * .030, 4.76, cz + s * .17, C.mats.chrome);
        });
      } else {
        /* 盥洗室：马桶 + 洗手池 + 镜子 + 半开的门 */
        const bowl = new T.Mesh(new T.CylinderGeometry(.17, .15, .34, 14), C.mats.bin);
        bowl.position.set(cx, 3.62, cz - .16);
        group.add(bowl);
        const seat = new T.Mesh(new T.TorusGeometry(.17, .035, 6, 16), C.mats.panel);
        seat.rotation.x = Math.PI / 2;
        seat.position.set(cx, 3.80, cz - .16);
        group.add(seat);
        add(.30, .30, .05, back + inward * .04, 4.32, cz - .16, C.mats.panel);
        /* 洗手池 + 龙头 */
        const basin = new T.Mesh(new T.CylinderGeometry(.15, .12, .07, 14), C.mats.panel);
        basin.position.set(cx, 4.16, cz + .20);
        group.add(basin);
        add(.030, .11, .030, cx - .08, 4.25, cz + .20, C.mats.chrome);
        add(.09, .022, .022, cx - .04, 4.31, cz + .20, C.mats.chrome);
        /* 镜子 + 纸巾盒 */
        add(.018, .38, .34, front + inward * .010, 4.50, cz + .18, C.mats.chrome);
        add(.10, .13, .16, cx, 4.22, cz + .30, C.mats.bin);
        /* 半开的折叠门 */
        const lavDoor = add(.022, 1.42, .44, front + inward * .02, 4.22, cz + .30, C.mats.bin);
        lavDoor.rotation.y = inward * .55;
        lavDoor.position.set(front + inward * .02 - inward * .12, 4.22, cz + .30 + .20);
        add(.026, .035, .10, front + inward * .05, 4.22, cz + .30, C.mats.chrome);
        /* 地板格纹 */
        add(CAB_W - .08, .012, CAB_D - .08, cx, 3.40, cz, C.mats.cabinWall);
      }
    };
    [[-.95, 7.05], [.95, 7.05]].forEach(function (p) { makeCabinet(p[0], p[1], true); });
    [[-.95, -7.30], [.95, -7.30]].forEach(function (p) { makeCabinet(p[0], p[1], false); });

    /* -------- Build 05：行李架门缝 / 锁扣 / 端盖 -------- */
    const binSeamTr = [];
    const binLatchTr = [];
    const binCapTr = [];
    for (let i = 0; i < 11; i++) {
      const z = -6.55 + i * 1.28;
      [1, -1].forEach(function (side) {
        binSeamTr.push({ x: side * 1.237, y: 5.96, z: z });
        binLatchTr.push({ x: side * 1.232, y: 5.83, z: z + .10 });
      });
    }
    [1, -1].forEach(function (side) {
      [-7.02, 6.62].forEach(function (z) {
        binCapTr.push({ x: side * 1.29, y: 5.96, z: z });
      });
    });
    instancedBoxes(group, new T.BoxGeometry(.014, .295, .02), C.mats.panelDark, binSeamTr);
    instancedBoxes(group, new T.BoxGeometry(.026, .05, .075), C.mats.chrome, binLatchTr);
    instancedBoxes(group, new T.BoxGeometry(.075, .34, .055), C.mats.panel, binCapTr);

    /* -------- Build 05：客舱侧壁窗框 / 遮光板 -------- */
    const bezelTr = [];
    const paneTr = [];
    const shadeTr = [];
    const cabinWinZ = [];
    for (let z = -6.9; z <= 7.02; z += 1.28) cabinWinZ.push(z);
    [1, -1].forEach(function (side) {
      cabinWinZ.forEach(function (z, i) {
        bezelTr.push({ x: side * 1.864, y: 4.98, z: z });
        paneTr.push({ x: side * 1.853, y: 4.98, z: z });
        if (i % 3 === 1) shadeTr.push({ x: side * 1.848, y: 5.105, z: z });
      });
    });
    instancedBoxes(group, new T.BoxGeometry(.03, .60, .44), C.mats.cabinWall, bezelTr);
    instancedBoxes(group, new T.BoxGeometry(.012, .45, .30), C.mats.black, paneTr);
    instancedBoxes(group, new T.BoxGeometry(.01, .22, .32), C.mats.shade, shadeTr);

    /* -------- Build 05：厨房 / 盥洗室台面与门缝 -------- */
    /* 扶手 / 安全带 / 座位号已随座位构型一起生成（makeSeats），此处不再重复。 */
    [[-.95, 7.05, .9], [.95, 7.05, .9], [-.95, -7.3, .9], [.95, -7.3, .9]].forEach(function (item) {
      const x = item[0], z = item[1], w = item[2];
      const counter = new T.Mesh(new T.BoxGeometry(w + .05, .05, .76), C.mats.panel);
      counter.position.set(x, 4.97, z);
      group.add(counter);
      const kick = new T.Mesh(new T.BoxGeometry(.02, .12, .70), C.mats.panelDark);
      kick.position.set(x + (x > 0 ? -w / 2 - .012 : w / 2 + .012), 3.44, z);
      group.add(kick);
      const seamZ = [z - .17, z + .17];
      seamZ.forEach(function (zz) {
        const seam = new T.Mesh(new T.BoxGeometry(.014, 1.34, .022), C.mats.panelDark);
        seam.position.set(x + (x > 0 ? -w / 2 - .008 : w / 2 + .008), 4.22, zz);
        group.add(seam);
      });
      const handle = new T.Mesh(new T.BoxGeometry(.022, .032, .19), C.mats.chrome);
      handle.position.set(x + (x > 0 ? -w / 2 - .022 : w / 2 + .022), 4.42, z);
      group.add(handle);
    });

    const l1 = new T.PointLight(0xffc277, 18, 10, 2);
    l1.position.set(0, 5.86, 3.6);
    group.add(l1);
    const l2 = new T.PointLight(0xffc277, 16, 10, 2);
    l2.position.set(0, 5.86, -3.9);
    group.add(l2);
    registerPart('cabin', group);
    return group;
  }

  /* ------------------------------------------------------------------ */
  /* 驾驶舱显示器                                                        */
  /* ------------------------------------------------------------------ */
  /* A320 是第一款全玻璃座舱的窄体客机：六块屏（2 PFD + 2 ND + 2 ECAM）
     替代了上一代的机电仪表。这几块屏上的内容 —— 蓝棕地平仪、洋红指引、
     速度/高度带、ECAM 的发动机双条 —— 是它最好认的一处"内部特征"。
     做法：每块屏一张 CanvasTexture，画面由 app.js 每 100 ms 重绘一次
     （姿态、空速、高度、油门都从飞行状态取），屏幕材质 toneMapped:false，
     所以不会跟着昼夜曝光一起变暗。 */
  function addDisplayScreen(parent, cfg) {
    const cv = document.createElement('canvas');
    cv.width = cfg.w || 320;
    cv.height = cfg.h || 214;
    const tex = new T.CanvasTexture(cv);
    tex.colorSpace = T.SRGBColorSpace;
    tex.anisotropy = 4;
    tex.minFilter = T.LinearFilter;
    tex.magFilter = T.LinearFilter;
    tex.generateMipmaps = false;
    /* plane 绕 Y 转了 180° 面向驾驶员，但 three 渲染背面时 UV 不翻转，
       镜像会在几何层面自洽 —— 这里保持 U 正向，文字才是正的。 */

    const mat = new T.MeshBasicMaterial({
      map: tex, toneMapped: false, side: T.DoubleSide
    });
    const mesh = new T.Mesh(new T.PlaneGeometry(cfg.wm, cfg.hm), mat);
    mesh.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
    mesh.rotation.y = Math.PI;
    mesh.userData.noPick = true;
    /* 不参与 X-RAY 淡出：屏是自发光面，透视整机时它必须还是亮的，
       否则一开 X-RAY，驾驶舱就剩六块灰板。 */
    parent.add(mesh);

    const rec = {
      kind: cfg.kind, side: cfg.side || 0,
      canvas: cv, ctx: cv.getContext('2d'), tex: tex, mesh: mesh,
      w: cfg.w || 320, h: cfg.h || 214
    };
    C.displays.push(rec);
    return rec;
  }

  function buildCockpit() {
    const group = new T.Group();
    group.name = 'cockpit';
    const floor = new T.Mesh(new T.BoxGeometry(3.28, .1, 3.4), C.mats.cabinFloor);
    floor.position.set(0, 3.45, 14.8);
    group.add(floor);
    // glareshield and instrument panel
    const shield = new T.Mesh(new T.BoxGeometry(2.55, .25, .52), C.mats.cockpit);
    shield.position.set(0, 4.64, 15.62);
    group.add(shield);
    const panel = new T.Mesh(new T.BoxGeometry(2.3, .5, .22), C.mats.cockpit);
    panel.position.set(0, 4.31, 15.35);
    group.add(panel);
    /* 六块屏的布局就是 A320 的正脸：机长侧 PFD 在外、ND 在内，
       副驾侧镜像；中间是两块 ECAM。
       尺寸必须重新分配：原来 PFD/ND 各占 .44 宽，两块 ND 的内缘只隔 4 cm，
       中央根本塞不下 ECAM —— 结果 ECAM 整个压在 ND 底下，只露出一条缝。
       现在把 PFD/ND 收到 .38、中央让出 .21 的槽，ECAM 才真正露出来。 */
    const DISPLAYS = [
      { x: -.80, kind: 'pfd', side: -1 },
      { x: -.40, kind: 'nd', side: -1 },
      { x: .40, kind: 'nd', side: 1 },
      { x: .80, kind: 'pfd', side: 1 }
    ];
    const keyMeshes = [];
    DISPLAYS.forEach(function (d) {
      const bezel = new T.Mesh(new T.BoxGeometry(.38, .29, .03), C.mats.cockpitDark);
      bezel.position.set(d.x, 4.45, 15.255);
      group.add(bezel);
      addDisplayScreen(group, {
        kind: d.kind, side: d.side,
        pos: [d.x, 4.45, 15.236], wm: .31, hm: .232
      });
      // 每块显示器下面一排小按键（先收集，循环外合成一个网格）
      [-.08, 0, .08].forEach(function (dx) {
        const key = new T.Mesh(new T.BoxGeometry(.042, .026, .014), C.mats.panel);
        key.position.set(d.x + dx, 4.288, 15.232);
        keyMeshes.push(key);
      });
    });
    /* 12 个按键 = 12 次提交，屏幕上只是几条 2 mm 的小方块。
       合批后 1 次提交，视觉完全一样。 */
    group.add(mergeStaticMeshes(keyMeshes, C.mats.panel));
    /* ECAM：中央两块，比 PFD/ND 小一号并压低 8 cm —— 真机上它们本来
       就低一档，装在中控台上方，不在 PFD/ND 那条水平线上。
       注意左右：机头朝 +Z，从驾驶位往 +Z 看时 +X 落在视野左侧，
       所以 E/WD（左屏）必须放在 x = +.105，写反了会变成 HYD 在左。 */
    [{ x: .105, kind: 'ecam-e' }, { x: -.105, kind: 'ecam-s' }].forEach(function (d) {
      const bezel = new T.Mesh(new T.BoxGeometry(.195, .165, .026), C.mats.cockpitDark);
      bezel.position.set(d.x, 4.380, 15.252);
      group.add(bezel);
      addDisplayScreen(group, {
        kind: d.kind, side: 0,
        pos: [d.x, 4.380, 15.232], wm: .168, hm: .127, w: 256, h: 194
      });
    });
    // 遮光罩前缘 + 备用仪表
    const brow = new T.Mesh(new T.BoxGeometry(2.56, .05, .12), C.mats.cockpitDark);
    brow.position.set(0, 4.755, 15.74);
    group.add(brow);
    const standby = new T.Mesh(new T.BoxGeometry(.30, .155, .05), C.mats.cockpitDark);
    standby.position.set(0, 4.590, 15.25);
    group.add(standby);
    [-.08, .08].forEach(function (dx) {
      /* 备用仪表是机械表，不是发光屏。原来用 screen 材质（纯青）会在暗舱里
         变成两颗手电，比正屏还抢眼。改成深色表盘 + 一根白色指针。 */
      const dial = new T.Mesh(new T.CircleGeometry(.055, 16), C.mats.cockpitDark);
      dial.position.set(dx, 4.590, 15.222);
      dial.rotation.y = Math.PI;
      group.add(dial);
      const needle = new T.Mesh(new T.BoxGeometry(.006, .040, .004), C.mats.panel);
      needle.position.set(dx - .006, 4.598, 15.218);
      needle.rotation.z = .42;
      group.add(needle);
    });
    const consoleBox = new T.Mesh(new T.BoxGeometry(.42, .5, 1.5), C.mats.cockpit);
    consoleBox.position.set(0, 3.88, 14.6);
    group.add(consoleBox);
    // 中央台面 / 推力手柄 / 襟翼手柄
    const pedestal = new T.Mesh(new T.BoxGeometry(.4, .1, 1.16), C.mats.cockpitDark);
    pedestal.position.set(0, 4.17, 14.5);
    group.add(pedestal);
    [[-.10, 0], [.10, 0], [0, -.34]].forEach(function (item, idx) {
      /* 手柄高度压到 4.29 以下：原来顶到 4.42，正好横穿 ECAM 屏中间，
         从驾驶员视点看两块中央屏下半截全被两根黑杆子挡住。 */
      const lever = new T.Mesh(new T.CylinderGeometry(.016, .02, idx === 2 ? .13 : .17, 8), C.mats.darkMetal);
      lever.position.set(item[0], 4.215, 14.82 + item[1]);
      lever.rotation.x = idx === 2 ? -.5 : -.16;
      group.add(lever);
      const knob = new T.Mesh(new T.BoxGeometry(idx === 2 ? .05 : .04, .04, .05), idx === 2 ? C.mats.panel : C.mats.chrome);
      knob.position.set(item[0], idx === 2 ? 4.155 : 4.285, idx === 2 ? 14.86 : 14.80 + item[1]);
      group.add(knob);
    });
    // 侧操纵台
    [1, -1].forEach(function (side) {
      const consoleSide = new T.Mesh(new T.BoxGeometry(.34, .17, 1.52), C.mats.cockpit);
      consoleSide.position.set(side * .94, 3.86, 14.55);
      group.add(consoleSide);
      const lip = new T.Mesh(new T.BoxGeometry(.34, .04, .06), C.mats.cockpitDark);
      lip.position.set(side * .94, 3.955, 15.3);
      group.add(lip);
      const sidePanelKeys = new T.Mesh(new T.BoxGeometry(.2, .012, .34), C.mats.panelDark);
      sidePanelKeys.position.set(side * .94, 3.955, 14.4);
      group.add(sidePanelKeys);
    });
    // two pilot seats
    [1, -1].forEach(function (side) {
      const base = new T.Mesh(new T.BoxGeometry(.5, .13, .54), C.mats.seat);
      base.position.set(side * .58, 3.72, 14.25);
      group.add(base);
      const back = new T.Mesh(new T.BoxGeometry(.5, .72, .12), C.mats.seat);
      back.position.set(side * .58, 4.1, 13.98);
      back.rotation.x = -.12;
      group.add(back);
      const head = new T.Mesh(new T.BoxGeometry(.36, .17, .12), C.mats.seatLight);
      head.position.set(side * .58, 4.49, 13.91);
      group.add(head);
      const stick = new T.Mesh(new T.CylinderGeometry(.045, .06, .45, 8), C.mats.darkMetal);
      stick.position.set(side * .6, 3.92, 15.0);
      stick.rotation.x = -.32;
      group.add(stick);
      const foot = new T.Mesh(new T.BoxGeometry(.22, .05, .3), C.mats.darkMetal);
      foot.position.set(side * .6, 3.61, 15.55);
      group.add(foot);
    });
    const overhead = new T.Mesh(new T.BoxGeometry(1.4, .18, .7), C.mats.cockpit);
    overhead.position.set(0, 5.65, 14.9);
    group.add(overhead);
    // 顶板按键矩阵 + 遮阳板
    const ovhKeys = [];
    const ovhLit = [];
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 9; c++) {
        const tr = { x: -.56 + c * .14, y: 5.552, z: 14.62 + r * .13 };
        if ((r + c) % 4 === 0) ovhLit.push(tr);
        else ovhKeys.push(tr);
      }
    }
    instancedBoxes(group, new T.BoxGeometry(.075, .016, .055), C.mats.panelDark, ovhKeys);
    instancedBoxes(group, new T.BoxGeometry(.075, .016, .055), C.mats.screen, ovhLit);
    [1, -1].forEach(function (side) {
      const visor = new T.Mesh(new T.BoxGeometry(.5, .014, .26), C.mats.cockpitDark);
      visor.position.set(side * .48, 5.0, 15.66);
      visor.rotation.x = -.42;
      group.add(visor);
    });
    /* -------- 地面转向手轮（tiller）：左右侧操纵台各一个 --------
       真机手轮是水平安装的小舵轮，绕竖直轴转；与鼻轮转角按 1:2.2 联动，
       驾驶舱里能看到“手轮转 → 前轮转”，而不是只有起落架在动。 */
    [1, -1].forEach(function (side) {
      const cx = side * 1.03, cy = 4.03, cz = 15.06;
      /* 固定刻度盘（不随手轮转） */
      const dial = new T.Mesh(new T.CylinderGeometry(.155, .155, .012, 24), C.mats.cockpitDark);
      dial.position.set(cx, cy - .018, cz);
      group.add(dial);
      for (let i = 0; i < 9; i++) {
        const a = -Math.PI * .72 + i * Math.PI * 1.44 / 8;
        const tick = new T.Mesh(new T.BoxGeometry(.012, .014, .030),
          i === 4 ? C.mats.coralSoft : C.mats.panel);
        tick.position.set(cx + Math.cos(a) * .132, cy - .008, cz + Math.sin(a) * .132);
        tick.rotation.y = -a;
        group.add(tick);
      }
      const tiller = new T.Group();
      tiller.position.set(cx, cy, cz);
      const wheel = new T.Mesh(new T.TorusGeometry(.115, .024, 8, 22), C.mats.darkMetal);
      wheel.rotation.x = Math.PI / 2;
      tiller.add(wheel);
      const hub = new T.Mesh(new T.CylinderGeometry(.038, .038, .06, 12), C.mats.gearAnodized);
      tiller.add(hub);
      for (let i = 0; i < 3; i++) {
        const a = i * Math.PI * 2 / 3;
        const spoke = new T.Mesh(new T.BoxGeometry(.012, .018, .10), C.mats.cockpitDark);
        spoke.position.set(Math.cos(a) * .058, 0, Math.sin(a) * .058);
        spoke.rotation.y = -a;
        tiller.add(spoke);
      }
      const grip = new T.Mesh(new T.CylinderGeometry(.020, .020, .09, 10), C.mats.coralSoft);
      grip.rotation.z = Math.PI / 2;
      grip.position.set(.10, .015, .045);
      tiller.add(grip);
      group.add(tiller);
      if (C.tillers) C.tillers.push(tiller);
    });

    const light = new T.PointLight(0xaadcea, 8, 6, 2);
    light.position.set(0, 4.9, 15.0);
    group.add(light);
    registerPart('cockpit', group);
    return group;
  }

  function buildCargo() {
    const group = new T.Group();
    group.name = 'cargo';
    const floor = new T.Mesh(new T.BoxGeometry(3.25, .08, 15.5), C.mats.cargoWall);
    floor.position.set(0, 2.1, .1);
    group.add(floor);
    [1, -1].forEach(function (side) {
      const wall = new T.Mesh(new T.BoxGeometry(.06, 1.1, 15.5), C.mats.cargoWall);
      wall.position.set(side * 1.68, 2.65, .1);
      group.add(wall);
    });
    const zs = [-4.2, -2.55, -.9, .75, 2.4, 4.05];
    const xPositions = [-.62, .62];
    zs.forEach(function (z) {
      xPositions.forEach(function (x) {
        const box = new T.Mesh(new T.BoxGeometry(1.1, .98, 1.26), C.mats.cargoBox);
        box.position.set(x, 2.63, z);
        box.castShadow = false;
        box.receiveShadow = true;
        group.add(box);
        const trim = new T.Mesh(new T.BoxGeometry(1.14, .035, 1.3), C.mats.cargoWall);
        trim.position.set(x, 3.12, z);
        group.add(trim);
        const corner = new T.Mesh(new T.BoxGeometry(1.14, .06, .07), C.mats.coralSoft);
        corner.position.set(x, 2.84, z + .65);
        group.add(corner);
      });
    });
    const l1 = new T.PointLight(0x9fd6de, 7, 7, 2);
    l1.position.set(0, 2.9, 0);
    group.add(l1);
    registerPart('cargo', group);
    return group;
  }

  /* ------------------------------------------------------------------ */
  /* Ground service equipment (Build 05)                                 */
  /* ------------------------------------------------------------------ */
  function gseBox(group, w, h, d, x, y, z, mat, opt) {
    const mesh = new T.Mesh(new T.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    if (opt && opt.rx) mesh.rotation.x = opt.rx;
    if (opt && opt.ry) mesh.rotation.y = opt.ry;
    if (opt && opt.rz) mesh.rotation.z = opt.rz;
    mesh.castShadow = !(opt && opt.noShadow);
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  }

  function gseWheel(group, x, y, z, radius, width) {
    const wheel = new T.Mesh(new T.CylinderGeometry(radius, radius, width, 14), C.mats.gseRubber);
    wheel.rotation.x = Math.PI / 2;
    wheel.position.set(x, y, z);
    wheel.castShadow = false;
    group.add(wheel);
    const hub = new T.Mesh(new T.CylinderGeometry(radius * .42, radius * .42, width + .012, 10), C.mats.gseGray);
    hub.rotation.x = Math.PI / 2;
    hub.position.set(x, y, z);
    hub.castShadow = false;
    group.add(hub);
    return wheel;
  }

  /* ------------------------------------------------------------------ */
  /* 刹车储能器 + 刹车总管（机腹中央 → 左右主起落架舱）                    */
  /* ------------------------------------------------------------------ */
  function buildBrakeAccumulator() {
    const g = new T.Group();
    g.name = 'brake-accumulator';
    /* 下移 0.48 m：瓶体从机腹轮舱下缘露出，低机位能直接看到储能器与两侧总管 */
    g.position.set(0, -.30, 0);
    const cx = 0, cy = 2.42, cz = -3.10;

    /* 支架板 */
    const tray = new T.Mesh(new T.BoxGeometry(1.12, .05, .52), C.mats.bayRib);
    tray.position.set(cx, cy - .25, cz);
    g.add(tray);
    [-.42, .42].forEach(function (dx) {
      const clamp = new T.Mesh(new T.TorusGeometry(.205, .022, 6, 18), C.mats.gearSteel);
      clamp.rotation.y = Math.PI / 2;
      clamp.position.set(cx + dx, cy, cz);
      g.add(clamp);
      const foot = new T.Mesh(new T.BoxGeometry(.07, .22, .30), C.mats.gearAnodized);
      foot.position.set(cx + dx, cy - .13, cz);
      g.add(foot);
    });

    /* 氮气瓶：圆筒 + 两端球冠 + 充气嘴 / 液压接头 */
    const bottle = new T.Mesh(new T.CylinderGeometry(.19, .19, .78, 22), C.mats.gearBarrel);
    bottle.rotation.z = Math.PI / 2;
    bottle.position.set(cx, cy, cz);
    bottle.castShadow = true;
    g.add(bottle);
    [-1, 1].forEach(function (s) {
      const dome = new T.Mesh(new T.SphereGeometry(.19, 18, 12), C.mats.gearBarrel);
      dome.scale.set(.52, 1, 1);
      dome.position.set(cx + s * .39, cy, cz);
      g.add(dome);
    });
    const gasValve = new T.Mesh(new T.CylinderGeometry(.035, .035, .10, 10), C.mats.gearZinc);
    gasValve.position.set(cx - .50, cy + .10, cz);
    gasValve.rotation.z = Math.PI / 2;
    g.add(gasValve);
    const hydPort = new T.Mesh(new T.CylinderGeometry(.046, .046, .12, 10), C.mats.gearAnodized);
    hydPort.position.set(cx + .50, cy - .06, cz);
    hydPort.rotation.z = Math.PI / 2;
    g.add(hydPort);

    /* 压力表：盘面朝机头（+z），指针与储能压力环联动 */
    const gaugeZ = cz + .34;
    const gauge = new T.Mesh(new T.CircleGeometry(.135, 24), C.mats.cockpitDark);
    gauge.position.set(cx + .02, cy + .28, gaugeZ);
    g.add(gauge);
    const glowMat = new T.MeshBasicMaterial({
      color: 0x63d58a, transparent: true, opacity: .9, side: T.DoubleSide, toneMapped: false
    });
    const glow = new T.Mesh(new T.RingGeometry(.090, .122, 24), glowMat);
    glow.position.set(cx + .02, cy + .28, gaugeZ + .004);
    g.add(glow);
    for (let i = 0; i < 7; i++) {
      const a = -2.30 + i * 3.0 / 6;
      const tick = new T.Mesh(new T.BoxGeometry(.008, .025, .008), C.mats.panel);
      tick.position.set(cx + .02 + Math.cos(a) * .105, cy + .28 + Math.sin(a) * .105, gaugeZ + .006);
      tick.rotation.z = a + Math.PI / 2;
      g.add(tick);
    }
    const needle = new T.Group();
    needle.position.set(cx + .02, cy + .28, gaugeZ + .012);
    const needleBar = new T.Mesh(new T.BoxGeometry(.012, .10, .010), C.mats.coral);
    needleBar.position.y = .05;
    needle.add(needleBar);
    const needleHub = new T.Mesh(new T.CylinderGeometry(.018, .018, .016, 10), C.mats.chrome);
    needleHub.rotation.x = Math.PI / 2;
    needle.add(needleHub);
    g.add(needle);

    /* 刹车总管：黄系统从机腹蓄压器分到左右主起落架舱，沿龙骨梁走硬管 */
    [-1, 1].forEach(function (side) {
      /* 硬管贴着整流罩外表面走：控制点按剖面下缘逐点减 30 mm 生成，
         既不会穿过蒙皮，也不会悬空成一根"飞线"。 */
      const pts = [
        new T.Vector3(cx + side * .40, cy + .02, cz),
        new T.Vector3(side * .85, 2.42, cz + .08),
        new T.Vector3(side * 1.35, 2.58, cz + .08),
        new T.Vector3(side * 1.75, 2.72, cz + .06),
        new T.Vector3(side * 2.04, 2.90, cz + .04),
        new T.Vector3(side * 2.34, 3.16, -4.60),
        new T.Vector3(side * 3.14, 3.24, -4.60)
      ];
      const curve = new T.CatmullRomCurve3(pts);
      const pipe = new T.Mesh(new T.TubeGeometry(curve, 34, .024, 8, false), C.mats.gearHydraulic);
      pipe.castShadow = false;
      g.add(pipe);
      /* 卡箍：把硬管固定在结构上，避免看起来是一根悬空的线 */
      [.28, .55, .82].forEach(function (f) {
        const p = curve.getPoint(f);
        const band = new T.Mesh(new T.TorusGeometry(.032, .010, 5, 10), C.mats.gearSteel);
        band.position.copy(p);
        band.rotation.x = Math.PI / 2;
        g.add(band);
      });
      const tee = new T.Mesh(new T.CylinderGeometry(.045, .045, .10, 10), C.mats.gearAnodized);
      tee.position.set(side * 3.14, 2.88, -4.60);
      tee.rotation.z = Math.PI / 2;
      g.add(tee);
    });

    g.traverse(function (o) {
      if (o.isMesh) { o.userData.xrayFade = true; o.userData.noPick = true; }
    });
    C.root.add(g);

    const api = {
      group: g, needle: needle, glow: glowMat,
      setPressure: function (v) {
        const p = clamp(v, 0, 1);
        needle.rotation.z = lerp(-2.30, .70, p);
        glowMat.opacity = .35 + .6 * p;
        glowMat.color.setHex(p > .55 ? 0x63d58a : 0xf1c45b);
      }
    };
    api.setPressure(1);
    C.brakeAccum = api;
    return api;
  }

  function buildGroundService() {
    const group = new T.Group();
    group.name = 'ground-service';
    group.visible = false;

    /* 每台设备单独成组：对接阶段整组从远处滑入，只有全部就位才允许开门。
       用“记录起始索引 → 结尾把新增 children 收进子组”的方式分组，
       这样原有每段的几何代码一行都不用改。 */
    const equip = {};
    let sec = null;
    const section = function (name, ox, oy, oz) {
      sec = { name: name, start: group.children.length, offset: new T.Vector3(ox || 0, oy || 0, oz || 0) };
      return sec;
    };
    const finish = function () {
      if (!sec) return;
      const g = new T.Group();
      g.name = 'gse-' + sec.name;
      const kids = group.children.splice(sec.start, group.children.length - sec.start);
      kids.forEach(function (k) { g.add(k); });
      group.add(g);
      equip[sec.name] = { group: g, offset: sec.offset, at: g.position.clone() };
      sec = null;
      return equip[Object.keys(equip)[Object.keys(equip).length - 1]];
    };
    section('stairs', -7.5, 0, 0);   // 从左侧滑入

    /* -------- 1. 前客门登机梯（左前，门槽 y≈3.91） -------- */
    const sill = DOOR_SPECS[0].y - DOOR_SPECS[0].h / 2;
    const topY = sill - .06;
    const zDoor = DOOR_SPECS[0].z;
    const platX = -2.58;
    gseBox(group, 1.36, .10, 1.58, platX, topY - .05, zDoor, C.mats.gsePlate);
    gseBox(group, 1.16, .46, 1.36, platX, topY - .33, zDoor, C.mats.gseGray, { noShadow: true });
    gseBox(group, 1.18, .07, 1.38, platX, topY - .58, zDoor, C.mats.gseYellow, { noShadow: true });
    [-1, 1].forEach(function (s) {
      gseWheel(group, platX - .46, .18, zDoor + s * .58, .18, .12);
    });
    // 台阶级数：12 级、踏步 0.40 / 踢面约 0.30，接近真机登机梯坡度
    const steps = 12;
    const run = .40;
    const rise = (topY - .26) / steps;
    for (let i = 0; i < steps; i++) {
      const sx = platX - .68 - run * (i + .5);
      const sy = topY - rise * (i + 1);
      gseBox(group, run, .05, 1.28, sx, sy, zDoor, C.mats.gsePlate, { noShadow: true });
      gseBox(group, .026, rise, 1.28, sx - run * .5, sy - rise * .5, zDoor, C.mats.gseGray, { noShadow: true });
    }
    const stringerStart = new T.Vector3(platX - .68, topY - .10, zDoor);
    const stringerEnd = new T.Vector3(platX - .68 - run * steps, .18, zDoor);
    [zDoor - .61, zDoor + .61].forEach(function (rz) {
      group.add(tubeBetween(new T.Vector3(stringerStart.x, stringerStart.y, rz), new T.Vector3(stringerEnd.x, stringerEnd.y, rz), .05, C.mats.gseGray));
      [0, 1].forEach(function (k) {
        const y0 = topY + .74 + k * .36;
        const h0 = new T.Vector3(platX - .62, y0, rz);
        const h1 = new T.Vector3(platX - .70 - run * steps, .94 + k * .36, rz);
        group.add(tubeBetween(h0, h1, .034, C.mats.gseYellow));
        group.add(tubeBetween(h0, new T.Vector3(h0.x, topY - .06, rz), .028, C.mats.gseYellow));
        group.add(tubeBetween(h1, new T.Vector3(h1.x, .22, rz), .028, C.mats.gseYellow));
      });
    });
    // 顶部小平台护栏
    [-.74, .74].forEach(function (dz) {
      group.add(tubeBetween(new T.Vector3(platX + .60, topY + .94, zDoor + dz), new T.Vector3(platX - .62, topY + .94, zDoor + dz), .03, C.mats.gseYellow));
      group.add(tubeBetween(new T.Vector3(platX + .60, topY - .02, zDoor + dz), new T.Vector3(platX + .60, topY + .94, zDoor + dz), .03, C.mats.gseYellow));
    });

    finish();
    section('loader', 7.5, 0, 0);   // 从右侧滑入
    /* -------- 2. 前货舱装载机 + ULD（右前） -------- */
    const cDoor = DOOR_SPECS[4];
    const cSill = cDoor.y - cDoor.h / 2;
    const ldX = 2.35, ldZ = cDoor.z;
    gseBox(group, 1.5, .09, 1.7, ldX, cSill - .05, ldZ, C.mats.gsePlate);
    gseBox(group, 1.42, .14, 1.7, ldX, .38, ldZ, C.mats.gseYellow);
    // 剪叉：两组 X 形连杆
    [-.55, .55].forEach(function (dz) {
      const z = ldZ + dz;
      [1, -1].forEach(function (s) {
        group.add(tubeBetween(new T.Vector3(ldX - .58 * s, .46, z), new T.Vector3(ldX + .58 * s, cSill - .12, z), .035, C.mats.gseGray));
        group.add(tubeBetween(new T.Vector3(ldX + .58 * s, .46, z), new T.Vector3(ldX - .58 * s, cSill - .12, z), .035, C.mats.gseGray));
      });
    });
    // 液压缸
    group.add(tubeBetween(new T.Vector3(ldX - .30, .44, ldZ), new T.Vector3(ldX - .18, cSill - .16, ldZ), .05, C.mats.gearHydraulic));
    // 轮
    [[-1, -.62], [1, -.62], [-1, .62], [1, .62]].forEach(function (p) {
      gseWheel(group, ldX + p[0] * .62, .18, ldZ + p[1], .18, .11);
    });
    // LD3 风格集装箱
    gseBox(group, 1.0, .86, 1.34, ldX + .10, cSill + .40, ldZ, C.mats.uld, { noShadow: true });
    gseBox(group, .92, .18, 1.26, ldX + .10, cSill + .92, ldZ, C.mats.uld, { noShadow: true });
    gseBox(group, 1.02, .035, 1.36, ldX + .10, cSill + .83, ldZ, C.mats.gseGray, { noShadow: true });

    finish();
    section('gpu', 6.5, 0, 3.5);    // 从右前方滑入
    /* -------- 3. 地面电源车 GPU + 电缆 -------- */
    const gpuX = 3.45, gpuZ = 14.35;
    gseBox(group, 1.05, .66, .82, gpuX, .72, gpuZ, C.mats.gseYellow);
    gseBox(group, 1.09, .05, .86, gpuX, 1.07, gpuZ, C.mats.gseGray, { noShadow: true });
    gseBox(group, .5, .26, .05, gpuX - .18, .95, gpuZ + .43, C.mats.gseDark, { noShadow: true });
    // 电缆卷盘
    const reel = new T.Mesh(new T.CylinderGeometry(.30, .30, .26, 18), C.mats.gseDark);
    reel.rotation.x = Math.PI / 2;
    reel.position.set(gpuX + .05, 1.22, gpuZ);
    reel.castShadow = false;
    group.add(reel);
    const reelHub = new T.Mesh(new T.CylinderGeometry(.09, .09, .30, 12), C.mats.gseGray);
    reelHub.rotation.x = Math.PI / 2;
    reelHub.position.set(gpuX + .05, 1.22, gpuZ);
    group.add(reelHub);
    [[-1, -.32], [1, -.32], [-1, .32], [1, .32]].forEach(function (p) {
      gseWheel(group, gpuX + p[0] * .42, .17, gpuZ + p[1], .17, .11);
    });
    // 电缆：从卷盘拉到机头附近的电源插座
    const receptacle = new T.Vector3(1.66, 3.34, 13.85);
    const cablePts = [
      new T.Vector3(gpuX - .10, 1.24, gpuZ + .16),
      new T.Vector3(gpuX - .55, .82, gpuZ + .10),
      new T.Vector3(2.55, .34, 13.45),
      new T.Vector3(1.95, 1.35, 13.30),
      new T.Vector3(1.72, 2.55, 13.60),
      receptacle
    ];
    const cableCurve = new T.CatmullRomCurve3(cablePts);
    const cable = new T.Mesh(new T.TubeGeometry(cableCurve, 46, .035, 7, false), C.mats.gseDark);
    cable.castShadow = false;
    group.add(cable);
    gseBox(group, .16, .20, .12, 1.70, 3.34, 13.85, C.mats.gseDark, { noShadow: true });

    finish();
    section('chocks', 0, 0, 0);    // 轮挡 / 锥桶属于停机位固定物，不参与对接
    /* -------- 4. 轮挡 / 锥桶 -------- */
    const chockGeo = new T.BoxGeometry(.22, .19, .34);
    [[-1, 9.36], [1, 9.36]].forEach(function (p) {
      const chock = new T.Mesh(chockGeo, C.mats.gseYellow);
      chock.position.set(p[0] * .30, .095, 9.36 + .44);
      chock.rotation.x = .00;
      chock.castShadow = false;
      group.add(chock);
      const chock2 = new T.Mesh(chockGeo, C.mats.gseYellow);
      chock2.position.set(p[0] * .30, .095, 9.36 - .44);
      chock2.castShadow = false;
      group.add(chock2);
    });
    [[2.55, 5.6], [-2.55, 5.9], [0.0, 17.4]].forEach(function (p) {
      const cone = new T.Mesh(new T.ConeGeometry(.20, .62, 12), C.mats.gseOrange);
      cone.position.set(p[0], .31, p[1]);
      cone.castShadow = false;
      group.add(cone);
      const base = new T.Mesh(new T.BoxGeometry(.36, .04, .36), C.mats.gseDark);
      base.position.set(p[0], .02, p[1]);
      group.add(base);
    });

    finish();

    /* -------- 5. 加油车（右翼下）：罐体 + 驾驶室 + 加油臂 + 软管 -------- */
    section('fueler', 8.0, 0, 0);
    const fx = 9.55, fz = 1.55;
    gseBox(group, 1.50, .30, 3.40, fx, .58, fz, C.mats.gseGray);
    const tank = new T.Mesh(new T.CylinderGeometry(.70, .70, 2.46, 18), C.mats.gsePlate);
    tank.rotation.x = Math.PI / 2;
    tank.position.set(fx, 1.25, fz - .15);
    tank.castShadow = false;
    group.add(tank);
    [-1, 1].forEach(function (s) {
      const cap = new T.Mesh(new T.SphereGeometry(.70, 16, 10), C.mats.gsePlate);
      cap.scale.set(1, 1, .38);
      cap.position.set(fx, 1.25, fz - .15 + s * 1.23);
      group.add(cap);
    });
    gseBox(group, 1.42, 1.04, 1.02, fx, 1.22, fz + 1.48, C.mats.gseYellow);
    gseBox(group, 1.18, .48, .05, fx, 1.38, fz + 1.99, C.mats.gseDark, { noShadow: true });
    [[-1, -1.1], [1, -1.1], [-1, 1.1], [1, 1.1]].forEach(function (p) {
      gseWheel(group, fx + p[0] * .70, .28, fz + p[1], .28, .16);
    });
    /* 加油臂：两段折叠 + 末端软管接到右翼加油面板 */
    /* 加油臂：停在短舱外侧（x≈9），软管沿右翼前缘下方往后够到加油面板，
       全程 x > 7.3，不会从发动机短舱上穿过去。 */
    const boomA = new T.Vector3(fx - .55, 1.52, fz - .95);
    const boomK = new T.Vector3(8.92, 2.26, -.20);
    const boomB = new T.Vector3(8.78, 2.76, -.75);
    group.add(tubeBetween(boomA, boomK, .055, C.mats.gseGray));
    group.add(tubeBetween(boomK, boomB, .045, C.mats.gseYellow));
    const boomPin = new T.Mesh(new T.SphereGeometry(.085, 10, 8), C.mats.gseDark);
    boomPin.position.copy(boomK);
    group.add(boomPin);
    const hoseCurve = new T.CatmullRomCurve3([
      boomB,
      new T.Vector3(8.34, 2.98, -1.85),
      new T.Vector3(8.04, 3.10, -3.00),
      new T.Vector3(7.92, 3.16, -4.05)
    ]);
    const hose = new T.Mesh(new T.TubeGeometry(hoseCurve, 40, .038, 7, false), C.mats.gseDark);
    hose.castShadow = false;
    group.add(hose);
    const fuelPanel = new T.Mesh(new T.BoxGeometry(.30, .035, .24), C.mats.gseYellow);
    fuelPanel.position.set(7.92, 3.18, -4.05);
    group.add(fuelPanel);
    finish();

    /* -------- 6. 配餐车（后客门左）：剪叉升降 + 厢体 + 对接平台 -------- */
    section('caterer', -8.0, 0, 0);
    const catZ = DOOR_SPECS[2].z;
    const catX = -3.05;
    const catSill = DOOR_SPECS[2].y - DOOR_SPECS[2].h / 2;
    gseBox(group, 1.72, .28, 2.70, catX, .48, catZ, C.mats.gseGray);
    [-.85, .85].forEach(function (dz) {
      const z = catZ + dz;
      [1, -1].forEach(function (s) {
        group.add(tubeBetween(
          new T.Vector3(catX - .62 * s, .62, z), new T.Vector3(catX + .62 * s, catSill - .75, z),
          .040, C.mats.gseYellow));
        group.add(tubeBetween(
          new T.Vector3(catX + .62 * s, .62, z), new T.Vector3(catX - .62 * s, catSill - .75, z),
          .040, C.mats.gseYellow));
      });
    });
    group.add(tubeBetween(new T.Vector3(catX, .64, catZ), new T.Vector3(catX, catSill - .78, catZ), .055, C.mats.gseDark));
    const van = new T.Mesh(new T.BoxGeometry(1.86, 1.92, 2.34), C.mats.gsePlate);
    van.position.set(catX, catSill - .96, catZ);
    group.add(van);
    /* 厢体框架 / 色带 / 顶板：让配餐车不是一块纯色方盒 */
    [-1, 1].forEach(function (s) {
      [-1, 1].forEach(function (t) {
        gseBox(group, .065, 1.92, .065, catX + s * .90, catSill - .96, catZ + t * 1.14,
          C.mats.gseYellow, { noShadow: true });
      });
      gseBox(group, 1.86, .065, .065, catX, catSill - .96 + s * .93, catZ - 1.17,
        C.mats.gseGray, { noShadow: true });
      gseBox(group, 1.86, .065, .065, catX, catSill - .96 + s * .93, catZ + 1.17,
        C.mats.gseGray, { noShadow: true });
    });
    gseBox(group, .025, .20, 2.32, catX - .945, catSill - 1.34, catZ, C.mats.gseYellow, { noShadow: true });
    gseBox(group, 1.82, .07, 2.30, catX, catSill + .01, catZ, C.mats.gseGray, { noShadow: true });
    /* 面向机身的开口：两扇滑门 + 中间敞口 */
    [-1, 1].forEach(function (s) {
      gseBox(group, .055, 1.30, .52, catX + .955, catSill - .96, catZ + s * .86,
        C.mats.gseYellow, { noShadow: true });
    });
    gseBox(group, .06, 1.30, .08, catX + .96, catSill - .96, catZ, C.mats.gseDark, { noShadow: true });
    /* 面向机身的开口与对接平台 */
    gseBox(group, 1.10, .07, 1.28, catX + 1.46, catSill - .04, catZ, C.mats.gseYellow, { noShadow: true });
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (p) {
      gseWheel(group, catX + p[0] * .78, .26, catZ + p[1] * 1.02, .26, .15);
    });
    finish();

    /* -------- 7. 牵引车 + 拖杆：拖杆末端接到前起落架 tow fitting -------- */
    section('tug', 0, 0, 9.0);
    const tugZ = 13.55;
    gseBox(group, 1.62, .46, 2.70, 0, .60, tugZ, C.mats.gseYellow);
    gseBox(group, 1.30, .88, 1.02, 0, 1.20, tugZ + 1.02, C.mats.gseGray);
    gseBox(group, 1.06, .42, .05, 0, 1.32, tugZ + 1.54, C.mats.gseDark, { noShadow: true });
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (p) {
      gseWheel(group, p[0] * .74, .27, tugZ + p[1] * .95, .27, .15);
    });
    /* 拖杆单独成组，可在牵引时随前轮转角小幅摆动 */
    const bar = new T.Group();
    bar.position.set(0, .60, tugZ - 1.32);
    const barEnd = new T.Vector3(0, .04, -2.53);
    bar.add(tubeBetween(new T.Vector3(0, 0, 0), barEnd, .065, C.mats.gseDark));
    bar.add(tubeBetween(new T.Vector3(0, .02, -.30), new T.Vector3(0, .04, -1.45), .030, C.mats.gsePlate));
    const ball = new T.Mesh(new T.SphereGeometry(.085, 10, 8), C.mats.gseGray);
    ball.position.copy(barEnd);
    bar.add(ball);
    const hitch = new T.Mesh(new T.TorusGeometry(.075, .020, 6, 14), C.mats.coralSoft);
    hitch.position.copy(barEnd).add(new T.Vector3(0, 0, -.09));
    hitch.rotation.x = Math.PI / 2;
    bar.add(hitch);
    group.add(bar);
    finish();
    equip.tug.bar = bar;

    /* -------- 对接状态机：设备先滑入就位，之后才允许开门 -------- */
    const dockState = { value: 0, target: 0 };
    const applyDock = function () {
      const v = dockState.value;
      Object.keys(equip).forEach(function (k) {
        const e = equip[k];
        e.group.position.copy(e.offset).multiplyScalar(1 - v);
      });
    };
    const updateGSE = function (dt, steer) {
      const damp = 1 - Math.exp(-(dt || .016) * 3.2);
      const prev = dockState.value;
      dockState.value += (dockState.target - dockState.value) * damp;
      if (Math.abs(dockState.target - dockState.value) < .002) dockState.value = dockState.target;
      applyDock();
      if (equip.tug && equip.tug.bar) {
        equip.tug.bar.rotation.y = -(steer || 0) * DEG * .32;
      }
      return {
        value: dockState.value,
        docked: dockState.value >= .995,
        justDocked: prev < .995 && dockState.value >= .995,
        justUndocked: prev > .005 && dockState.value <= .005
      };
    };
    group.setDockTarget = function (v) { dockState.target = clamp(v, 0, 1); };
    group.updateGSE = updateGSE;
    group.dock = dockState;
    group.equip = equip;
    applyDock();

    C.ground = group;
    C.root.add(group);
    return group;
  }

  /* ------------------------------------------------------------------ */
  /* 小件合批                                                            */
  /* ------------------------------------------------------------------ */
  /* 一个 draw call 的成本跟三角形数没关系，跟提交了几次有关系。
     驾驶舱按键、RAT 桨叶这类东西每个都是独立 Mesh，几十个件就是几十次
     提交，视觉上却只有几像素。这里把同材质、不独立运动的件并成一个
     BufferGeometry —— 前提是材质不带贴图（没有 uv 需求）。
     会动的东西（桨叶以外）不能并进来，否则动画就没了。 */
  function mergeGeos(geos) {
    let total = 0;
    const list = geos.map(function (g) {
      const n = g.index ? g.toNonIndexed() : g;
      total += n.attributes.position.count;
      return n;
    });
    const pos = new Float32Array(total * 3);
    const nor = new Float32Array(total * 3);
    let off = 0;
    list.forEach(function (g, i) {
      pos.set(g.attributes.position.array, off * 3);
      if (g.attributes.normal) nor.set(g.attributes.normal.array, off * 3);
      off += g.attributes.position.count;
      if (g !== geos[i]) g.dispose();
    });
    const out = new T.BufferGeometry();
    out.setAttribute('position', new T.BufferAttribute(pos, 3));
    out.setAttribute('normal', new T.BufferAttribute(nor, 3));
    out.computeBoundingSphere();
    return out;
  }

  function mergeStaticMeshes(meshes, material) {
    const geos = meshes.map(function (m) {
      m.updateMatrix();
      const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      g.applyMatrix4(m.matrix);
      return g;
    });
    return new T.Mesh(mergeGeos(geos), material);
  }

  /* ------------------------------------------------------------------ */
  /* RAT · 冲压空气涡轮                                                  */
  /* ------------------------------------------------------------------ */
  /* A320 的 RAT 在机腹右侧、主起落架舱前方。它不是装饰：两发都失效、
     电气主电源掉了之后，RAT 靠迎面气流吹起来，给蓝系统供压、给应急汇流条
     供电，是"最后一道"能源。模型里把它做成真的会伸出来 —— 蓝系统压力掉到
     零时自动展开，桨叶转速跟着空速走。 */
  function buildRat() {
    const part = C.parts['fuselage-center'];
    if (!part) return;
    const group = new T.Group();
    group.name = 'rat';
    /* 站位：机翼后缘在 z=-6.9、后货舱门在 z=-9.35，RAT 必须夹在中间 ——
       放在 z=-1.15（翼根下方）会被机翼下表面整个盖住，等于没装。 */
    const Z = -7.70;
    const prof = profileAt(Z);
    const xOff = 1.10;
    const skinY = prof.cy - prof.ry * Math.sqrt(Math.max(0, 1 - (xOff / prof.rx) * (xOff / prof.rx)));
    group.position.set(xOff, skinY - .015, Z);

    /* 舱口：机身没有真的开洞（这个模型的蒙皮是一整块壳体），
       所以先做一圈凸起的框，再把深色壁板压在框里 —— 有框才不会看着像
       "一块板浮在机腹外面"。框比蒙皮低 5 mm，边缘不会翘起来。 */
    const frame = new T.Mesh(new T.BoxGeometry(.36, .040, .44), C.mats.shell);
    frame.position.set(0, -.018, 0);
    group.add(frame);
    const recess = new T.Mesh(new T.BoxGeometry(.30, .012, .38), C.mats.darkMetal);
    recess.position.set(0, .008, 0);
    group.add(recess);

    /* 门板：铰在**后缘**（z=-.19），展开时向前下方翻。
       铰在前缘会让门整块挡在涡轮前面，从正面看就是一块白牌子。 */
    const hatchPivot = new T.Group();
    hatchPivot.position.set(0, .004, -.19);
    const hatch = new T.Mesh(new T.BoxGeometry(.30, .020, .36), C.mats.darkMetal);
    hatch.position.set(0, 0, .18);
    hatchPivot.add(hatch);
    group.add(hatchPivot);

    /* 收放臂：竖起来（rotation.x = 0）是展开，向后倒 1.5 rad 是收上 */
    const arm = new T.Group();
    const STRUT = .66;
    const strut = new T.Mesh(new T.CylinderGeometry(.042, .055, STRUT, 10), C.mats.gearBarrel);
    strut.position.set(0, -STRUT * .5, 0);
    strut.castShadow = true;
    arm.add(strut);
    const collar = new T.Mesh(new T.CylinderGeometry(.075, .075, .05, 14), C.mats.gearSteel);
    collar.position.set(0, -.05, 0);
    /* 液压作动筒：真机上 RAT 是靠这个拉到位的，少了它那根杆就只是根杆 */
    const jack = new T.Mesh(new T.CylinderGeometry(.028, .028, .42, 8), C.mats.gearSteel);
    jack.position.set(.088, -.24, .10);
    jack.rotation.x = -.34;
    /* 卡箍和作动筒同材质、都固定在收放臂上 —— 并成一个件 */
    arm.add(mergeStaticMeshes([collar, jack], C.mats.gearSteel));
    group.add(arm);

    /* 涡轮：桨盘在 XY 平面、轴朝 +Z —— 迎风。三片桨叶绕 Z 均布，
       每片带一点桨距（rotation.y），转起来才有"在吹"的感觉。
       原来的护圈（TorusGeometry .315）像自行车轮，真机没有，已删。 */
    const hubGroup = new T.Group();
    hubGroup.position.set(0, -STRUT - .07, 0);
    const hubBody = new T.Mesh(new T.CylinderGeometry(.072, .082, .10, 16), C.mats.gearSteel);
    hubBody.rotation.x = Math.PI / 2;
    hubGroup.add(hubBody);
    const spinner = new T.Mesh(new T.ConeGeometry(.068, .20, 16), C.mats.gearAnodized);
    spinner.rotation.x = Math.PI / 2;
    spinner.position.set(0, 0, .15);
    hubGroup.add(spinner);
    const bladeGeos = [];
    for (let i = 0; i < 3; i++) {
      /* 桨叶：BoxGeometry 逐顶点收窄成本薄片。
         等宽的长条在近景里就是一块木板，真机叶片到叶尖只剩根部一半宽。 */
      const bg = new T.BoxGeometry(.074, .52, .009, 1, 3, 1);
      const bp = bg.attributes.position;
      for (let k = 0; k < bp.count; k++) {
        const y = bp.getY(k);
        const t = (y + .26) / .52;            // 0 = 叶根，1 = 叶尖
        bp.setX(k, bp.getX(k) * (1 - .46 * t));
        bp.setZ(k, bp.getZ(k) * (1 - .35 * t));
      }
      bp.needsUpdate = true;
      bg.computeVertexNormals();
      /* 三片桨叶跟着同一个盘转，没有相对运动 —— 直接烘进一个几何体，
         三次提交变一次，转起来看不出任何区别。 */
      bg.rotateY(.34);          // 桨距
      bg.translate(0, .30, 0);  // 叶根离开盘心
      bg.rotateZ(i * TAU / 3);  // 绕盘轴均布
      bladeGeos.push(bg);
    }
    hubGroup.add(new T.Mesh(mergeGeos(bladeGeos), C.mats.accessAlu));
    arm.add(hubGroup);

    group.traverse(function (o) {
      if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; o.userData.noPick = true; }
    });
    group.visible = false;
    part.group.add(group);

    C.rat = {
      group: group, arm: arm, hub: hubGroup, hatch: hatchPivot, hatchPlate: hatch,
      baseY: skinY - .015, deploy: 0, spin: 0, stowAngle: 1.50
    };
    return C.rat;
  }

  /* ------------------------------------------------------------------ */
  /* 外部灯布置                                                          */
  /* ------------------------------------------------------------------ */
  /* A320 的灯可以分成四组，每组一个时序，这正是夜间从地面看一架客机时
     最先读出来的东西：
       nav     —— 翼尖红/绿 + 尾白，常亮；
       beacon  —— 机背/机腹红色防撞，1.2 s 一闪；
       strobe  —— 翼尖与尾锥白色频闪，1.6 s 连闪两下；
       landing —— 翼根着陆灯 + 前起滑行灯，落地阶段才开。
     灯体挂到各自所属的 part group 里，这样爆炸视图、选中高亮、X-Ray
     淡出都自动跟着走，不需要额外维护一套坐标。 */
  function buildExternalLights() {
    const put = function (partId, fn) {
      const p = C.parts[partId];
      if (p && p.group) fn(p.group);
    };

    /* ---- 防撞信标：机背一颗、机腹一颗，错开半个周期 ---- */
    put('fuselage-center', function (g) {
      const top = profileAt(3.0);
      addLightUnit(g, {
        pos: [0, top.cy + top.ry - .012, 3.0],
        r: .075, mat: C.mats.navRed, tint: 0xff4a38,
        glow: 3.10, kind: 'beacon', phase: 0
      });
      const bot = profileAt(1.2);
      addLightUnit(g, {
        pos: [0, bot.cy - bot.ry + .012, 1.2],
        r: .068, mat: C.mats.navRed, tint: 0xff4a38,
        glow: 2.85, kind: 'beacon', phase: .5
      });
    });

    /* ---- 尾锥白色频闪：A320 的尾部闪灯在尾锥末端，不在垂尾顶 ---- */
    put('apu', function (g) {
      const p = profileAt(-18.84);
      addLightUnit(g, {
        pos: [0, p.cy + .03, -18.84],
        r: .050, mat: C.mats.navWhite, tint: 0xe8f4ff,
        glow: 2.15, kind: 'strobe', phase: .28
      });
    });

    /* ---- 着陆灯：翼根前缘下表面，两侧各一，朝前下方 ----
       不做光锥。试过 ConeGeometry + 加色，暗场里从低角度看是两个硬边的三角形，
       被地面裁一刀之后更假 —— 真机的光锥只在雨雾里成形成，晴夜里看不见。
       灯体本身 + 光晕已经足够读出"着陆灯开着"。 */
    [-1, 1].forEach(function (side) {
      put(side < 0 ? 'wing-l' : 'wing-r', function (g) {
        const p = wingSurfacePoint(side, .085, .045, false, 0);
        addLightUnit(g, {
          pos: [p.x, p.y - .014, p.z],
          r: .076, mat: C.mats.navWhite, tint: 0xfff3da,
          glow: 2.30, kind: 'landing'
        });
      });
    });

    /* ---- 滑行灯：前起落架支柱中部，朝正前方 ---- */
    put('nose-gear', function (g) {
      addLightUnit(g, {
        pos: [0, 2.02, 9.30],
        r: .062, mat: C.mats.navWhite, tint: 0xfff6e2,
        glow: 2.00, kind: 'landing'
      });
    });

    /* ---- LOGO 灯：平尾根上表面，向上后方照亮垂尾。----
       不做贴面光斑（垂尾是后掠曲面，一块平面贴上去一定浮空或穿模），
       只给灯体加一个小角度向上的锥，阅读上已经足够。 */
    [-1, 1].forEach(function (side) {
      put(side < 0 ? 'hstab-l' : 'hstab-r', function (g) {
        addLightUnit(g, {
          pos: [side * 1.42, 5.34, -11.72],
          r: .048, mat: C.mats.navWhite, tint: 0xffeed2,
          glow: 1.55, kind: 'landing'
        });
      });
    });
  }

  function buildModel() {
    setupProfile();
    C.dataById = {};
    DATA.parts.forEach(function (p) { C.dataById[p.id] = p; });
    C.maxAniso = 8;
    C.tex = buildTextures();
    C.mats = buildMaterials();
    C.root = new T.Group();
    C.root.name = 'A320neo';
    C.parts = {};
    C.pickables = [];
    C.shells = [];
    C.fans = [];
    C.navLights = [];
    C.navCones = [];
    C.displays = [];
    C.internalGroups = [];
    C.bulkheads = [];
    C.engineCores = {};
    C.gearDetails = {};
    C.controls = [];
    C.tillers = [];
    C.structures = [];
    C.brakeAccum = null;
    C.doors = { items: {}, list: [] };
    C.hydraulic = null;
    C.ground = null;
    C.windowGeo = new T.PlaneGeometry(.39, .54);

    fuselageGroup('radome', 16.55, 18.73, { radome: true, nose: true });
    fuselageGroup('fuselage-front', 10.0, 16.55, { front: true });
    fuselageGroup('fuselage-center', -8.0, 10.0, { center: true });
    fuselageGroup('fuselage-aft', -16.35, -8.0, { aft: true });
    fuselageGroup('apu', -18.90, -16.35, { apu: true, nose: true, decoFrom: -18.05 });

    buildWing('wing-l', 'left');
    buildWing('wing-r', 'right');
    buildEngine('engine-l', 'left');
    buildEngine('engine-r', 'right');
    /* 整流包挂进翼身整流罩这个 part 里：这样拾取、爆炸视图、BOM 都跟着走，
       不用再给它单独注册一个部件（它本来就不是可点选的系统）。 */
    const belly = buildBellyFairing();
    belly.add(buildGearBayFairing(-1));
    belly.add(buildGearBayFairing(1));
    buildNoseGear();
    buildMainGear('gear-l', 'left');
    buildMainGear('gear-r', 'right');
    buildHStab('hstab-l', 'left');
    buildHStab('hstab-r', 'right');
    buildVerticalTail();
    buildExternalLights();
    buildRat();
    buildElectrical();
    buildHydraulic();
    buildFuel();
    buildBrakeAccumulator();

    buildCockpit();
    buildCabin();
    buildCargo();
    buildGroundService();
    ['cockpit', 'cabin', 'cargo'].forEach(function (id) {
      if (C.parts[id]) {
        C.parts[id].group.visible = false;
        C.parts[id].group.userData.internal = true;
        C.internalGroups.push(C.parts[id].group);
      }
    });

    // Ensure all registered parts exist in the public build manifest.
    Object.keys(C.parts).forEach(function (id) {
      C.parts[id].data = C.dataById[id];
      C.parts[id].group.userData.partId = id;
    });

    return {
      root: C.root,
      parts: C.parts,
      pickables: C.pickables,
      fans: C.fans,
      navLights: C.navLights,
      navCones: C.navCones,
      displays: C.displays,
      rat: C.rat,
      internalGroups: C.internalGroups,
      bulkheads: C.bulkheads,
      engineCores: C.engineCores,
      gearDetails: C.gearDetails,
      controls: C.controls,
      /* 机翼外形查询：气流可视化要贴着真实翼型画流线，不能另写一套近似 */
      wingSurfacePoint: wingSurfacePoint,
      wingStation: wingStation,
      /* 机身腹部曲面查询：起落架、舱门、舱井都要贴着这张皮放，
         否则腿会从蒙皮里穿出来 / 门悬在半空。也供调试量尺寸用。 */
      bellyPoint: bellyPoint,
      WING: WING,
      tillers: C.tillers,
      structures: C.structures,
      brakeAccum: C.brakeAccum,
      setCabinConfig: C.setCabinConfig,
      cabinConfigs: C.cabinConfigs,
      electrical: C.electrical,
      hydraulic: C.hydraulic,
      fuel: C.fuel,
      doors: C.doors,
      ground: C.ground,
      updateDoors: updateDoors,
      setExploded: setExploded,
      /* 昼夜切换要在运行时换舷窗贴图（白天全暗、夜航少数亮），
         以及调舱内灯带的亮度 —— 两者都在材质表里，直接给出引用。 */
      mats: C.mats,
      tex: C.tex
    };
  }

  window.A320Model = { build: buildModel };
})();
