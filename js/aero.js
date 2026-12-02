/* aero.js —— 势流气动核心（无 DOM 依赖，浏览器与 node 都能跑）

   两套东西：
   1) 二维 Hess–Smith 面板法：每个面元一个常值源、整个翼型一个常值涡，
      面元中点法向速度为零（N 个方程）+ 后缘速度相等（Kutta，1 个方程）。
      解出源强 σ、涡强 γ，于是任意点的速度、表面 Cp、升力系数都能算。
      参考：Hess & Smith (1967) "Calculation of potential flow about arbitrary
      bodies"；Katz & Plotkin, Low-Speed Aerodynamics, ch.11。
   2) 三维马蹄涡格：沿展向铺 K 个马蹄涡，强度取椭圆分布
      Γ(y)=Γ0·sqrt(1−(2y/b)²)，用 Biot–Savart 叠加诱导速度。
      椭圆分布的下洗是常数：w = −Γ0/(2b)（Anderson, Fundamentals of
      Aerodynamics, §5.3.1；MIT 16.unified Fluids Lecture 7）。
      这个式子同时是代码自检的基准 —— 算出来的下洗必须对得上它。

   本文件不做任何渲染，只出数字。渲染那边（app.js）拿去做流线积分与动画。 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.AERO = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function () {
  'use strict';

  const TAU = Math.PI * 2;
  const clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };

  /* ---------------- NACA 四位翼型 ---------------- */

  /* 厚度与弯度都用模型里那套公式，保证断面图和 3D 机体是同一个翼型 */
  function thick(u, tc) {
    /* 两端都**精确**返回 0。u=1 这一支不能省：闭合后缘的系数虽然让多项式
       在 u=1 处理论上为零，但浮点求和会留下 ±2e-17 的残差，后缘两个点因此
       一正一负。射线法（insideContour）在 y=0 上就会把这两块面元都当成
       "穿越射线"，翻转两次抵消掉 —— 结果是弦线中点被判定在翼型外面。 */
    if (u <= 0 || u >= 1) return 0;
    const t = u;
    /* NACA 四位翼型的**闭合后缘**变体：末项 −0.1036 而不是开口后缘的 −0.1015，
       这样 yt(1) 正好是 0（0.2969−0.1260−0.3516+0.2843−0.1036 = 0）。

       早先用的是开口后缘的 −0.1015 再配 `if (u >= 1) return 0` 硬截断：倒数第二
       个点还有 1.6 mm 厚度（tc=14.2%），后缘点突然塌到 0，最后一块面元就成了
       几乎垂直于弦线的陡面元（切向 (0.39,−0.92)）。Kutta 条件恰好取在它中点上，
       测到的根本不是"后缘处的速度"，斜率因此系统性偏大，且偏大的幅度与厚度成
       正比（越厚的翼型后缘塌得越狠）。换成闭合后缘系数后这段就平滑收敛了。 */
    return 5 * tc * (0.2969 * Math.sqrt(t) - 0.1260 * t -
      0.3516 * t * t + 0.2843 * t * t * t - 0.1036 * t * t * t * t);
  }
  function camber(u, cam) {
    return cam * 4 * u * (1 - u);
  }

  /* 闭合轮廓：后缘 → 下表面 → 前缘 → 上表面 → 后缘。
     走这个方向时，面元法向 n = (−sinθ, cosθ) 正好朝外，源强为正即"往流场里吐"。 */
  function contour(nPanels, tc, cam) {
    const m = Math.max(8, Math.round(nPanels / 2));
    const xs = [], ys = [];
    for (let i = 0; i <= m; i++) {
      /* 后缘 → 前缘：θ 从 π 走到 0，u 从 1 走到 0 */
      const u = 0.5 * (1 - Math.cos(Math.PI * (1 - i / m)));
      xs.push(u);
      ys.push(camber(u, cam) - thick(u, tc));
    }
    for (let i = 1; i <= m; i++) {
      /* 前缘 → 后缘：u 从 0 走到 1。终点取 i=m（u 正好是 1），
         这样上表面的最后一块面元与下表面的第一块**长度相等、镜像对称**。
         两块的取样点如果离后缘不一样远，Kutta 条件就只能在"那两个点"上
         成立，后缘上下表面的速度会差出一截。 */
      const u = 0.5 * (1 - Math.cos(Math.PI * i / m));
      xs.push(u);
      ys.push(camber(u, cam) + thick(u, tc));
    }
    return { x: xs, y: ys, n: xs.length - 1 };
  }

  /* ---------------- 二维面板法 ---------------- */

  const DEG = Math.PI / 180;

  /* 面元 j 在局部坐标 (xt,yt) 处诱导的速度（源强 1 / 涡强 1）。
     返回 [u, v]，已转回全局坐标。yt 是相对面元的法向。 */
  function panelInfluence(x1, y1, x2, y2, px, py) {
    const l = Math.hypot(x2 - x1, y2 - y1) || 1e-9;
    const th = Math.atan2(y2 - y1, x2 - x1);
    const cs = Math.cos(th), sn = Math.sin(th);
    const dx = px - x1, dy = py - y1;
    const xt = dx * cs + dy * sn;
    const yt = -dx * sn + dy * cs;
    const r1 = Math.hypot(xt, yt);
    const r2 = Math.hypot(xt - l, yt);
    const t1 = Math.atan2(yt, xt);
    const t2 = Math.atan2(yt, xt - l);
    /* 常值源面元（σ=1）：切向 (1/4π)ln(r1²/r2²)、法向 (1/2π)(θ₂−θ₁)。
       涡 = 源逆时针转 90°，即局部 (u,v) 由 (us,vs) 变成 (−vs,us)。 */
    const us = Math.log(r1 / Math.max(r2, 1e-12)) / (2 * Math.PI);
    const vs = (t2 - t1) / (2 * Math.PI);
    return {
      su: us * cs - vs * sn, sv: us * sn + vs * cs,
      vu: -vs * cs - us * sn, vv: -vs * sn + us * cs,
      l: l, th: th
    };
  }

  /* 解线性方程组（部分主元高斯消元），A 为 (n)×(n) 行优先，b 长度 n */
  function solveLinear(A, b, n) {
    for (let k = 0; k < n; k++) {
      let piv = k, best = Math.abs(A[k * n + k]);
      for (let i = k + 1; i < n; i++) {
        const v = Math.abs(A[i * n + k]);
        if (v > best) { best = v; piv = i; }
      }
      if (best < 1e-12) continue;
      if (piv !== k) {
        for (let j = k; j < n; j++) {
          const t = A[k * n + j]; A[k * n + j] = A[piv * n + j]; A[piv * n + j] = t;
        }
        const tb = b[k]; b[k] = b[piv]; b[piv] = tb;
      }
      const d = A[k * n + k];
      for (let i = k + 1; i < n; i++) {
        const f = A[i * n + k] / d;
        if (!f) continue;
        for (let j = k; j < n; j++) A[i * n + j] -= f * A[k * n + j];
        b[i] -= f * b[k];
      }
    }
    const x = new Float64Array(n);
    for (let i = n - 1; i >= 0; i--) {
      let s = b[i];
      for (let j = i + 1; j < n; j++) s -= A[i * n + j] * x[j];
      x[i] = A[i * n + i] ? s / A[i * n + i] : 0;
    }
    return x;
  }

  /* 求解一个迎角。返回面元几何、源强、涡强、表面速度与 Cp。 */
  function solveSection(c, alphaDeg) {
    const n = c.n;
    const a = alphaDeg * DEG;
    const ca = Math.cos(a), sa = Math.sin(a);
    const x = c.x, y = c.y;
    const N = n + 1;                    /* 未知量：n 个源强 + 1 个涡强 */
    const A = new Float64Array(N * N);
    const b = new Float64Array(N);
    const geo = new Array(n);

    /* 面元几何：长度、倾角、法向（朝外） */
    for (let j = 0; j < n; j++) {
      const x1 = x[j], y1 = y[j], x2 = x[j + 1], y2 = y[j + 1];
      const l = Math.hypot(x2 - x1, y2 - y1);
      const th = Math.atan2(y2 - y1, x2 - x1);
      geo[j] = {
        x1: x1, y1: y1, x2: x2, y2: y2, l: l, th: th,
        cx: (x1 + x2) * .5, cy: (y1 + y2) * .5,
        nx: -Math.sin(th), ny: Math.cos(th),
        tx: Math.cos(th), ty: Math.sin(th)
      };
    }

    /* 法向速度为零：Σ A_ij σ_j + B_i γ = −V∞·n_i */
    for (let i = 0; i < n; i++) {
      const p = geo[i];
      for (let j = 0; j < n; j++) {
        if (i === j) {
          /* 面元对自身中点的法向贡献就是 σ/2（源片两侧的跳跃） */
          A[i * N + j] = .5;
          continue;
        }
        const q = geo[j];
        const f = panelInfluence(q.x1, q.y1, q.x2, q.y2, p.cx, p.cy);
        A[i * N + j] = f.su * p.nx + f.sv * p.ny;
      }
      /* 涡强的法向贡献 = 所有面元之和（涡强全场统一） */
      let bv = 0;
      for (let j = 0; j < n; j++) {
        const q = geo[j];
        const f = panelInfluence(q.x1, q.y1, q.x2, q.y2, p.cx, p.cy);
        bv += f.vu * p.nx + f.vv * p.ny;
      }
      A[i * N + n] = bv;
      b[i] = -(ca * p.nx + sa * p.ny);
    }

    /* Kutta：后缘上下表面面元的切向速度等值反向（各自沿轮廓的切向坐标下），
       所以两者之和为零。这一行必须和「表面速度」的表达式逐项一致 —— 包括
       两处最容易漏掉的贡献：

         a) 后缘两块面元**互为对方**的源/涡影响：σ₀ 在点 n−1 上的速度、σ_{n−1}
            在点 0 上的速度。它们是面元间影响，不是自身项，不能跳过。
         b) 两块面元**自身**的涡切向项。常值涡片在自身中点上的切向速度是
            ∓γ/2（正是涡片两侧的跳跃），两块加起来 = −γ。

       早先的版本为了躲开 atan2 在负实轴上的分支（θ₂−θ₁ 是 +π 还是 −π 取决于
       yt 是 +0 还是 −0），把 a、b 一起跳掉了：a 一丢，Kutta 条件就少了后缘两块
       面元之间的耦合；b 一丢，就少了 −γ。补回来之后，`vt[0]+vt[n-1]` 才真正归零，
       后缘才真正等压（ΔCp < 1e-15）。这也是"表面速度"那一处必须同步补 −γ/2 的
       原因 —— 两个表达式各自都要完整，否则解出来的场和画出来的场不是同一个。 */
    {
      const i0 = 0, i1 = n - 1;
      for (let j = 0; j < n; j++) {
        const q = geo[j];
        let cj = 0;
        if (j !== i0) {
          const f = panelInfluence(q.x1, q.y1, q.x2, q.y2, geo[i0].cx, geo[i0].cy);
          cj += f.su * geo[i0].tx + f.sv * geo[i0].ty;
        }
        if (j !== i1) {
          const f = panelInfluence(q.x1, q.y1, q.x2, q.y2, geo[i1].cx, geo[i1].cy);
          cj += f.su * geo[i1].tx + f.sv * geo[i1].ty;
        }
        A[n * N + j] = cj;
      }
      let vb = 0;
      for (let j = 0; j < n; j++) {
        const q = geo[j];
        if (j !== i0) {
          const f = panelInfluence(q.x1, q.y1, q.x2, q.y2, geo[i0].cx, geo[i0].cy);
          vb += f.vu * geo[i0].tx + f.vv * geo[i0].ty;
        }
        if (j !== i1) {
          const f = panelInfluence(q.x1, q.y1, q.x2, q.y2, geo[i1].cx, geo[i1].cy);
          vb += f.vu * geo[i1].tx + f.vv * geo[i1].ty;
        }
      }
      /* 两块自身的涡切向：各 −γ/2 → 合计 −γ，系数就是 −1 */
      A[n * N + n] = vb - 1;
      b[n] = -((ca * geo[i0].tx + sa * geo[i0].ty) + (ca * geo[i1].tx + sa * geo[i1].ty));
    }

    const sol = solveLinear(A, b, N);
    const sigma = sol.subarray(0, n);
    const gamma = sol[n];

    /* 表面切向速度与 Cp */
    const vt = new Float64Array(n);
    const cp = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const p = geo[i];
      let u = ca, v = sa;
      for (let j = 0; j < n; j++) {
        /* 跳过面元自身：它的法向跳跃 ±σ/2 在表面上不存在，
           算进去会把 |V| 抬高，Cp 直接失真（圆柱上差到 4.0）。 */
        if (i === j) continue;
        const q = geo[j];
        const f = panelInfluence(q.x1, q.y1, q.x2, q.y2, p.cx, p.cy);
        u += sigma[j] * f.su + gamma * f.vu;
        v += sigma[j] * f.sv + gamma * f.vv;
      }
      /* 涡在**自身**中点上的切向速度是 ∓γ/2 —— 那是涡片两侧的跳跃，也是
         "表面速度"的一部分。上面那个循环跳过了 j===i，把这一项一起丢了，
         于是整片速度场恒定平移了 γ/2：上表面被压慢、下表面被加快，
         画出来是**负升力**（后缘处上表面 0.60V、下表面 0.78V），
         而 cl=-2γ·perim 的负号又把它翻成正数，两个错互相掩盖住了。
         外侧（法向正侧）取 −γ/2。 */
      vt[i] = u * p.tx + v * p.ty - .5 * gamma;
      cp[i] = 1 - vt[i] * vt[i];
    }

    let perim = 0;
    for (let j = 0; j < n; j++) perim += geo[j].l;
    const circ = gamma * perim;
    /* cl = 2Γ/(V·c)，V=1、c=1。符号必须跟着 gamma 走 —— 原来套了个
       Math.abs，负迎角（负升力）会被翻成正的，Cl(α) 曲线在零升迎角两侧
       变成一条 V 字。 */
    const cl = -2 * circ;

    return {
      n: n, geo: geo, sigma: sigma, gamma: gamma,
      vt: vt, cp: cp, cl: cl, alpha: alphaDeg, perimeter: perim
    };
  }

  /* 任意点速度：均匀来流 + 所有面元的源与涡 */
  function sectionVelocity(sol, x, y) {
    const a = sol.alpha * DEG;
    let u = Math.cos(a), v = Math.sin(a);
    const g = sol.geo, n = sol.n;
    for (let j = 0; j < n; j++) {
      const q = g[j];
      const f = panelInfluence(q.x1, q.y1, q.x2, q.y2, x, y);
      u += sol.sigma[j] * f.su + sol.gamma * f.vu;
      v += sol.sigma[j] * f.sv + sol.gamma * f.vv;
    }
    return [u, v];
  }

  /* 点是否在翼型内部（用于终止流线，不再需要"钳到表面"那种补丁） */
  function insideContour(sol, x, y) {
    const g = sol.geo;
    let inside = false;
    for (let j = 0; j < sol.n; j++) {
      const p = g[j];
      const yi = p.y1, yj = p.y2;
      if ((yi > y) !== (yj > y)) {
        const t = (y - yi) / (yj - yi);
        if (x < p.x1 + t * (p.x2 - p.x1)) inside = !inside;
      }
    }
    return inside;
  }

  /* 积分一条流线：RK4，步长按弧长。返回点、速度、累计时间。
     tArr 是"沿这条线走完全程需要多久"的累计值 —— 动画按它推进，
     速度快的地方亮点自然跑得快，不需要再乘一个猜测的系数。 */
  function traceStreamline(sol, x0, y0, ds, maxSteps, bounds) {
    const xs = [], ys = [], sp = [], tArr = [];
    let x = x0, y = y0, t = 0;
    for (let s = 0; s < maxSteps; s++) {
      const v0 = sectionVelocity(sol, x, y);
      const m0 = Math.hypot(v0[0], v0[1]);
      if (!isFinite(m0) || m0 < 1e-6) break;
      if (insideContour(sol, x, y)) break;
      xs.push(x); ys.push(y); sp.push(m0); tArr.push(t);

      const k1x = v0[0] / m0, k1y = v0[1] / m0;
      let v = sectionVelocity(sol, x + k1x * ds * .5, y + k1y * ds * .5);
      let m = Math.hypot(v[0], v[1]) || 1e-6;
      const k2x = v[0] / m, k2y = v[1] / m;
      v = sectionVelocity(sol, x + k2x * ds * .5, y + k2y * ds * .5);
      m = Math.hypot(v[0], v[1]) || 1e-6;
      const k3x = v[0] / m, k3y = v[1] / m;
      v = sectionVelocity(sol, x + k3x * ds, y + k3y * ds);
      m = Math.hypot(v[0], v[1]) || 1e-6;
      const k4x = v[0] / m, k4y = v[1] / m;
      const nx = x + ds * (k1x + 2 * k2x + 2 * k3x + k4x) / 6;
      const ny = y + ds * (k1y + 2 * k2y + 2 * k3y + k4y) / 6;
      t += ds / m0;
      x = nx; y = ny;
      if (bounds && (x < bounds.x0 || x > bounds.x1 || y < bounds.y0 || y > bounds.y1)) {
        xs.push(x); ys.push(y); sp.push(m0); tArr.push(t);
        break;
      }
    }
    return { x: xs, y: ys, sp: sp, t: tArr };
  }

  /* ---------------- 三维马蹄涡格 ---------------- */

  /* Biot–Savart：有限直线涡段 A→B，环量 Γ，在 P 处的诱导速度。
     V = Γ/4π · (r1×r2)(r1+r2) / [ r1·r2·(r1·r2 + r1·r2·cos) ] */
  function segmentVelocity(ax, ay, az, bx, by, bz, px, py, pz, g, out, core) {
    const r1x = px - ax, r1y = py - ay, r1z = pz - az;
    const r2x = px - bx, r2y = py - by, r2z = pz - bz;
    const a1 = Math.hypot(r1x, r1y, r1z);
    const a2 = Math.hypot(r2x, r2y, r2z);
    if (a1 < 1e-6 || a2 < 1e-6) return;
    const cx = r1y * r2z - r1z * r2y;
    const cy = r1z * r2x - r1x * r2z;
    const cz = r1x * r2y - r1y * r2x;
    const c2 = cx * cx + cy * cy + cz * cz;
    if (c2 < 1e-12) return;
    const dot = r1x * r2x + r1y * r2y + r1z * r2z;
    let k = g / (4 * Math.PI) * (a1 + a2) / (a1 * a2 * (a1 * a2 + dot));
    /* 涡核软化：真实涡核有黏性，势流的 1/r 在轴线上是奇点。
       不加这一项，贴着翼面走的流线会被最近的那条尾涡拽出锯齿。 */
    if (core) {
      const dx = bx - ax, dy = by - ay, dz = bz - az;
      const dl = Math.hypot(dx, dy, dz) || 1e-9;
      const hx = r1y * dz - r1z * dy;
      const hy = r1z * dx - r1x * dz;
      const hz = r1x * dy - r1y * dx;
      const h = Math.hypot(hx, hy, hz) / dl;
      k *= (h * h) / (h * h + core * core);
    }
    out[0] += k * cx; out[1] += k * cy; out[2] += k * cz;
  }

  /* 造一组马蹄涡：y 方向是展向（本模型里展向是 x，见 buildLattice 调用处），
     每个马蹄涡 = 一段附着涡 + 两条拖到下游的尾涡。 */
  function buildLattice(opt) {
    /* opt: { span, gamma0, stations, rootX, leAt, chordAt, yAt, sweepDrop, tail } */
    const legs = [];
    const K = opt.stations;
    const s = [];
    for (let i = 0; i <= K; i++) s.push(i / K);
    const nodes = s.map(function (sx) {
      const x = opt.side * (opt.rootX + (opt.tipX - opt.rootX) * sx);
      const qc = opt.quarterAt(sx);
      return { x: x, y: opt.yAt(sx), z: qc };
    });
    /* 椭圆环量：Γ = Γ0·sqrt(1−(x/x_tip)²)，用面元中点的归一化展向位置 */
    for (let i = 0; i < K; i++) {
      const sm = (s[i] + s[i + 1]) * .5;
      const t = Math.min(1, Math.abs(nodes[i].x + nodes[i + 1].x) * .5 / Math.abs(opt.tipX));
      /* 符号：附着涡沿展向是**一根**连续涡，从右翼尖经翼根到左翼尖。
         右翼节点从翼根排到翼尖（+x），左翼从翼根排到翼尖（−x），两侧
         节点顺序相反，所以环量符号也必须相反 —— 写成同一个 +Γ0 的话，
         左翼尖涡会反号，两涡之间变成上洗，等于画出负升力。 */
      const g = -opt.gamma0 * opt.side * Math.sqrt(Math.max(0, 1 - t * t));
      legs.push({
        a: nodes[i], b: nodes[i + 1], g: g,
        tail: opt.tail,
        /* 椭圆分布在下洗里的斜率在翼根为 0 —— 根部不该拖出尾涡。
           第一段若照常建 a 端尾腿，会在 x=±root 留下两股 Γ0 量级的假尾涡。 */
        noRoot: i === 0
      });
    }
    return legs;
  }

  /* 诱导速度（不含来流）。展向 x，竖向 y，航向 −z。 */
  let LATTICE_CORE = .55;

  function latticeVelocity(legs, px, py, pz, out, coreOverride) {
    out[0] = out[1] = out[2] = 0;
    /* 核半径可以按用途覆盖：贴着机翼算流线时要用大核，把离散涡丝"抹匀"，
       否则最近那条尾涡的 1/r 会把流线拽出锯齿；远场用小核保精度。 */
    const core = coreOverride || LATTICE_CORE;
    for (let i = 0; i < legs.length; i++) {
      const h = legs[i];
      segmentVelocity(h.a.x, h.a.y, h.a.z, h.b.x, h.b.y, h.b.z, px, py, pz, h.g, out, core);
      /* 两条尾涡从附着涡两端拖向下游（−z）；翼根那一条不建 */
      if (!h.noRoot) {
        segmentVelocity(h.a.x, h.a.y, h.a.z,
          h.a.x, h.a.y, h.a.z - h.tail, px, py, pz, -h.g, out, core);
      }
      segmentVelocity(h.b.x, h.b.y, h.b.z,
        h.b.x, h.b.y, h.b.z - h.tail, px, py, pz, h.g, out, core);
    }
    return out;
  }

  function setCore(r) { LATTICE_CORE = Math.max(.01, r); }

  return {
    contour: contour,
    thick: thick,
    camber: camber,
    solveSection: solveSection,
    sectionVelocity: sectionVelocity,
    insideContour: insideContour,
    traceStreamline: traceStreamline,
    buildLattice: buildLattice,
    setCore: setCore,
    latticeVelocity: latticeVelocity,
    segmentVelocity: segmentVelocity,
    clamp: clamp
  };
});
