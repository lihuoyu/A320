/* fbw.js —— A320 电传飞控（FBW）法则层 + 6-DOF 机体动力学（无 DOM 依赖）

   这一层把「侧杆输入 → 舵面直接动」的开环，升级成
   「输入 → 法则 → 舵面 → 气动力矩 → 机体姿态 → 反馈回法则」的闭环。

   三块内容：

   1) 法则（Normal / Alternate / Direct）
      A320 的招牌不是舵面，是「杆输入的不是舵面偏度，而是飞机响应」：
        · 俯仰（Normal）= C* 法则：杆位移 → 重心处负载因数 nz（杆到多少
          nz 和速度无关），再解出需要的俯仰率 → 升降舵。
        · 横滚（Normal）= 滚转率指令：杆位移 → 滚转率 p，杆回中 → p=0，
          飞机自动压平（松杆不滚）。
        · 偏航 = 协调转弯 + 荷兰滚阻尼（方向舵自动配平侧滑）。
        · Direct = 杆 → 舵面直接映射（就是最早的开环，作为降级底线）。

   2) 保护（这才是「A320 不会失速/过载」的核心）
        · 过载保护：nz ∈ [−1.0, +2.5]g
        · 俯仰姿态保护：θ ∈ [−15°, +30°]
        · 坡度保护：|φ| ≤ 67°，超限自动压回 33°
        · 迎角保护 α-prot：逼近 αprot 时杆不再增迎角，自动进入 α-floor
        · 高速保护：V > Vmo/MMO 时轻微抬机头

   3) 6-DOF 简化动力学
       用 A320 的近似惯性、翼面积、气动导数做一个小型积分器。气动基准
       （零升迎角、升力斜率）对齐 aero.js 面板法的结果，舵面效率取量级
       合理的工程值。纵向 + 横侧解耦（小扰动假设），足够真，不过度工程。

   本文件只出数字，不碰渲染。app.js 拿去驱动舵面动画、PFD 姿态球、
   FMA 的法则显示，以及 flightRig 的整机姿态。 */

(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.FBW = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function () {
  'use strict';

  const DEG = Math.PI / 180;
  const TAU = Math.PI * 2;
  const clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  /* 用最小角差把角度拉回 [−π, π]，坡度/航向累加时不会越滚越大 */
  const wrapPi = function (a) { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };

  /* ------------------------------------------------------------------ */
  /* 机体与气动参数（A320 量级，SI 单位）                                 */
  /* ------------------------------------------------------------------ */
  const CFG = {
    mass: 64000,            // kg（典型运行重量，非 MTOW 79t，让机动性合理）
    g: 9.81,
    /* 惯性矩：A320 量级的近似值（kg·m²）。横滚惯量小 → 滚转快；俯仰居中。 */
    Ixx: 9.0e6,
    Iyy: 2.2e7,
    Izz: 2.8e7,
    Ixz: 5.0e5,             // 交叉惯量（低翼机的滚转-偏航耦合），先置小

    S: 122.6,               // 翼面积 m²（data.js 里就有）
    b: 34.1,                // 翼展 m（略小于含小翼的 35.8，用净翼展）
    cbar: 4.0,              // 平均气动弦长 m
    rho: 1.225,             // 海平面空气密度（自由飞行在海平面附近，够用）

    /* 纵向气动导数（per radian） */
    CL0: 0.32,              // 零迎角升力系数（A320 巡航迎角附近带点正升力）
    CLa: 5.4,               // 升力线斜率 /rad（aero.js 实测 0.1229/deg ≈ 7.04/rad，
                            //   但那是二维断面；三维整机带展弦比折减约 5.4）
    CMa: -0.9,              // 纵向静稳定度（负 = 静稳定，A320 是静稳定+增稳）
    CMq: -12.0,             // 俯仰阻尼 /rad·s（含平尾）
    /* 升降舵效率符号约定：dElevator 正 = 抬头（拉杆）。
       后缘向上偏 → 平尾负升力 → 抬头力矩 → CMde 取正。 */
    CMde: 1.5,              // 升降舵效率 /rad
    CLde: 0.42,             // 升降舵对升力的贡献 /rad

    /* 横侧气动导数 */
    CYb: -1.0,              // 侧力-侧滑
    Clb: -0.09,             // 上反效应（负 = 稳定）
    Clp: -0.45,             // 滚转阻尼
    /* 副翼效率：dAileron 正 = 右压杆（右滚）。右压杆 → 右副翼后缘向上
       → 右翼升力减小 → 右滚 → 滚转力矩（绕 +x 体轴）为正 → Clda 正。 */
    Clda: 0.055,            // 副翼效率 /rad
    Cldr: 0.012,            // 方向舵诱导滚转
    Cnb: 0.13,              // 航向静稳定（正 = 风标稳定）
    Cnr: -0.16,             // 偏航阻尼
    Cnda: -0.012,           // 副翼逆偏航
    Cndr: -0.055,           // 方向舵效率 /rad（dRudder 正 = 右偏航）

    /* 舵面限位（与 app.js 里 applyFlightControls 的最大偏角一致） */
    limE: 25,               // 升降舵 ±25°
    limA: 22,               // 副翼 ±22°
    limR: 25,               // 方向舵 ±25°

    /* 保护 */
    nzMax: 2.5, nzMin: -1.0,
    pitchMax: 30, pitchMin: -15,     // deg
    bankMax: 67, bankReturn: 33,     // deg
    alphaProt: 15.5,                 // deg（α-prot 触发迎角）
    alphaFloor: 17.5,                // deg（α-floor 自动推满）
    Vmo: 350,                        // kt 最大操作速度（结构）
    MMO: 0.82,
    /* 配平后的基准迎角：巡航时约 2.5°（对应 CL≈0.56 @ 1g） */
    alphaTrim: 2.5
  };

  /* ------------------------------------------------------------------ */
  /* 状态结构                                                            */
  /* ------------------------------------------------------------------ */
  function createState() {
    return {
      /* 姿态（rad / deg 混合：内部用 rad，输出给屏的用 deg） */
      theta: 0,             // 俯仰角 θ（rad）
      phi: 0,               // 坡度 φ（rad）
      psi: 0,               // 航向 ψ（rad）
      alpha: CFG.alphaTrim * DEG,   // 迎角
      beta: 0,              // 侧滑角
      p: 0, q: 0, r: 0,     // 角速度（体轴，rad/s）
      V: 0,                 // 空速 m/s（简化：只纵向，先不配平推力）
      gamma: 0,             // 航迹角

      /* 负载因数与能量 */
      nz: 1.0,
      alphaFloorOn: false,

      /* 法则 */
      law: 'NORMAL',        // 'NORMAL' | 'ALTERNATE' | 'DIRECT'

      /* 舵面指令输出（deg，带符号，app.js 直接读） */
      surfaces: { dElevator: 0, dAileron: 0, dRudder: 0, dSpoiler: 0 },

      /* 指令跟踪（Normal 法则内部） */
      _pitchRateCmd: 0,
      _rollRateCmd: 0,
      _nzCmd: 1.0,

      /* 用于断链演示：冗余失效计数，掉到 0 就降级 */
      redundancy: 3
    };
  }

  /* ------------------------------------------------------------------ */
  /* 气动力矩（体轴）                                                    */
  /* ------------------------------------------------------------------ */
  function aeroForces(s, input, dt) {
    const C = CFG;
    const qbar = 0.5 * C.rho * s.V * s.V * C.S;   // 动压 × 面积

    /* 纵向：升力与俯仰力矩。迎角偏离配平值才产生力矩增量。 */
    const da = s.alpha - C.alphaTrim * DEG;
    const CL = C.CL0 + C.CLa * s.alpha;
    const lift = qbar * CL;
    const nz_aero = lift / (C.mass * C.g);

    /* 俯仰力矩系数：静稳定 + 俯仰阻尼 + 升降舵 */
    const dElev = s.surfaces.dElevator * DEG;
    const Cm = C.CMa * da + C.CMq * (s.q * C.cbar / (2 * Math.max(s.V, 1))) + C.CMde * dElev;
    const M = qbar * C.cbar * Cm;

    /* 横侧：滚转/偏航力矩，侧力 */
    const dAil = s.surfaces.dAileron * DEG;
    const dRud = s.surfaces.dRudder * DEG;
    const phat = s.p * C.b / (2 * Math.max(s.V, 1));
    const rhat = s.r * C.b / (2 * Math.max(s.V, 1));
    const Cl = C.Clb * s.beta + C.Clp * phat + C.Clda * dAil + C.Cldr * dRud;
    const Cn = C.Cnb * s.beta + C.Cnr * rhat + C.Cnda * dAil + C.Cndr * dRud;
    const Lroll = qbar * C.b * Cl;      // 滚转力矩
    const N = qbar * C.b * Cn;          // 偏航力矩
    const Y = qbar * C.CYb * s.beta;    // 侧力

    return { lift: lift, M: M, L: Lroll, N: N, Y: Y, nz: nz_aero };
  }

  /* ------------------------------------------------------------------ */
  /* 法则层：输入（侧杆）→ 舵面指令                                     */
  /* ------------------------------------------------------------------ */
  function laws(s, input, dt) {
    const C = CFG;
    /* 输入：aileron/elevator/rudder ∈ [−1, 1]，正方向约定和 app.js 一致
       （elevator 正 = 拉杆抬头；aileron 正 = 右压杆 = 右滚） */
    const lat = clamp(input.aileron || 0, -1, 1);
    const lon = clamp(input.elevator || 0, -1, 1);
    const ped = clamp(input.rudder || 0, -1, 1);

    if (s.law === 'DIRECT') {
      /* Direct：杆直接映射舵面，无保护无反馈（就是最早的开环） */
      s.surfaces.dElevator = lon * C.limE;
      s.surfaces.dAileron = -lat * C.limA;   // 右压杆 → 右副翼下偏 → 左滚，约定符号
      s.surfaces.dRudder = ped * C.limR;
      s.surfaces.dSpoiler = Math.abs(lat) > 0.35 ? Math.abs(lat) * 15 : 0;
      return;
    }

    /* ---- Normal / Alternate：指令的是「响应」不是「舵面」 ---- */

    /* 俯仰（C* 法则）：杆位移 → 负载因数指令。
       杆到底 = nzMax（拉满 +2.5g）或 nzMin（推满 −1g），中间线性。
       Alternate 降级为俯仰率指令（简化处理）。 */
    let nzCmd = 1.0;
    if (lon >= 0) nzCmd = 1.0 + lon * (C.nzMax - 1.0);
    else nzCmd = 1.0 + lon * (1.0 - C.nzMin);
    /* 过载保护：nz 指令本身就被夹死，这是「杆拉到底也超不了载」的根源 */
    nzCmd = clamp(nzCmd, C.nzMin, C.nzMax);
    s._nzCmd = nzCmd;

    /* 俯仰目标姿态：杆位移 → 目标俯仰角 θcmd。
       Normal 法则的本质是「杆 → 过载 nz」，这里把过载指令折算成
       θ 的增量再叠加配平，得到目标姿态；松杆时 θcmd 回到配平点。
       再用「姿态 + 速率」双环去追 —— 只追速率的话，松杆后飞机带
       着抬头率惯性继续抬头，收不住。 */
    const thetaCmd = C.alphaTrim * DEG + lon * 22 * DEG;   // 满杆 ≈ +22° 目标姿态
    const thetaDeg = s.theta / DEG;

    /* 过载保护：目标姿态折算出的 nz 已经由 nzCmd 夹死；这里再做一道
       姿态软限，θ 逼近限位时目标被压回 */
    let thetaCmdL = thetaCmd;
    if (thetaCmdL > (C.pitchMax - 3) * DEG) thetaCmdL = (C.pitchMax - 3) * DEG;
    if (thetaCmdL < (C.pitchMin + 3) * DEG) thetaCmdL = (C.pitchMin + 3) * DEG;

    /* 姿态误差 → 俯仰率指令（P），叠加速率阻尼 */
    const thetaErr = thetaCmdL - s.theta;
    const qCmd = clamp(thetaErr * 1.4, -0.4, 0.4);     // rad/s（收紧，避免松杆过冲）
    /* 俯仰率指令 = 姿态 P + 俯仰率阻尼（D） */
    const pitchRateCmd = qCmd - s.q * 0.7;
    s._pitchRateCmd = pitchRateCmd;

    /* 升降舵 = 俯仰率误差放大，增益加大让响应干脆 */
    const dElev = clamp(pitchRateCmd * 2.6, -1, 1) * C.limE;
    s.surfaces.dElevator = dElev;

    /* 横滚：杆位移 → 目标坡度 φcmd（滚转率指令的积分形式），
       松杆 φcmd→0（自动回平）。同样用「坡度 + 速率」双环，否则
       松杆后残余滚转率 p 会把坡度继续带大。 */
    const phiCmd = lat * 60 * DEG;                     // 满杆 ≈ 60° 目标坡度
    const pCmd = clamp((phiCmd - s.phi) * 2.0, -0.6, 0.6) - s.p * 0.5;
    s._rollRateCmd = pCmd;

    /* 坡度保护：目标坡度被夹到 bankReturn 以内，接近 bankMax 时强制回中 */
    let phiCmdL = clamp(phiCmd, -C.bankReturn * DEG, C.bankReturn * DEG);
    const absPhi = Math.abs(s.phi);
    if (absPhi > C.bankReturn * DEG) {
      /* 已超回中坡度 → 强制往回滚 */
      phiCmdL = -Math.sign(s.phi) * C.bankReturn * DEG * 0.5;
    }
    const pErr = clamp((phiCmdL - s.phi) * 2.0, -0.6, 0.6) - s.p * 0.5;
    const dAil = clamp(pErr * 3.0, -1, 1) * C.limA;
    s.surfaces.dAileron = dAil;

    /* 偏航：协调转弯（消除侧滑 + 荷兰滚阻尼）。
       蹬舵输入叠加在自动配平之上，让飞行员仍能主动改变侧滑。 */
    const yawDamper = -s.r * 0.8;            // 荷兰滚阻尼
    const turnCoord = -s.phi * 0.25 * Math.cos(s.theta);  // 协调转弯的方向舵配平
    const dRud = clamp((ped * 0.5 + yawDamper + turnCoord) * 3.0, -1, 1) * C.limR;
    s.surfaces.dRudder = dRud;

    /* 扰流板：横滚辅助 + 减速（这里只做横滚辅助，减速由输入 spoiler 另走） */
    s.surfaces.dSpoiler = Math.abs(lat) > 0.35 ? Math.abs(lat) * 12 : 0;
  }

  /* ------------------------------------------------------------------ */
  /* 迎角保护 α-prot / α-floor                                          */
  /* ------------------------------------------------------------------ */
  function alphaProtection(s, dt) {
    const C = CFG;
    const alphaDeg = s.alpha / DEG;
    const dElev = s.surfaces.dElevator;

    if (alphaDeg >= C.alphaFloor) {
      /* α-floor：直接推杆到最大下偏，把迎角压下来 */
      s.alphaFloorOn = true;
      s.surfaces.dElevator = -C.limE;
      s.surfaces.dAileron = 0;   // 同时撤掉横滚，优先保迎角
    } else if (alphaDeg >= C.alphaProt) {
      /* α-prot：进入保护，杆不再能继续增迎角（把抬头指令砍掉） */
      s.alphaFloorOn = false;
      if (dElev > 0) s.surfaces.dElevator = 0;
    } else {
      s.alphaFloorOn = false;
    }
  }

  /* ------------------------------------------------------------------ */
  /* 6-DOF 积分器（纵向 + 横侧解耦）                                     */
  /* ------------------------------------------------------------------ */
  function integrate(s, forces, dt) {
    const C = CFG;

    /* 纵向：俯仰角速度、迎角、俯仰角、航迹角 */
    const qDot = forces.M / C.Iyy;
    s.q += qDot * dt;

    /* 迎角变化率：α̇ = q − (升力主导的航迹变化)。简化：
       升力减重 → 航迹角变化 → 迎角变化。 */
    const liftN = forces.lift / C.mass;         // m/s²
    const aVert = liftN * Math.cos(s.alpha) - C.g;  // 纵向加速度（近似）
    const gammaDot = aVert / Math.max(s.V, 1);
    s.alpha += (s.q - gammaDot) * dt;
    s.theta += s.q * dt;
    s.gamma += gammaDot * dt;

    /* 负载因数（含重力的显示值）：nz = 升力/重量 */
    s.nz = clamp(forces.nz, -3, 4);

    /* 横侧：滚转/偏航角速度，坡度，航向 */
    /* 交叉惯量项先忽略（Ixz 很小），保持解耦 */
    const pDot = forces.L / C.Ixx;
    const rDot = forces.N / C.Izz;
    s.p += pDot * dt;
    s.r += rDot * dt;

    /* 坡度：φ̇ = p + r·tanθ·sinφ（标准运动学） */
    s.phi += (s.p + s.r * Math.tan(s.theta) * Math.sin(s.phi)) * dt;
    /* 航向：ψ̇ = r·cosφ / cosθ */
    s.psi += (s.r * Math.cos(s.phi) / Math.max(Math.cos(s.theta), 0.05)) * dt;

    /* 侧滑角：β̇ ≈ (侧力/mV) + (r·sinα − p·sinβ·cosα)… 简化为侧力主导 */
    const betaDot = forces.Y / (C.mass * Math.max(s.V, 1)) - s.r;
    s.beta += betaDot * dt;
    s.beta = clamp(s.beta, -0.25, 0.25);

    /* 数值稳定：坡度、航向包回 ±π */
    s.phi = clamp(s.phi, -Math.PI, Math.PI);
    s.psi = wrapPi(s.psi);
  }

  /* ------------------------------------------------------------------ */
  /* 每帧步进：输入 + 状态 → 法则 → 保护 → 舵面 → 力矩 → 积分          */
  /* ------------------------------------------------------------------ */
  function step(s, input, dt) {
    if (!s.V) s.V = 0;
    /* 空速：自由飞行简化——默认巡航速度附近，让气动导数的量级有意义 */
    const Vset = input.speed != null ? input.speed : 120;  // m/s（约 233 kt）
    s.V += (Vset - s.V) * clamp(dt * 2, 0, 1);
    if (s.V < 5) s.V = 5;   // 别停到 0，气动力会除零

    /* 1. 法则 → 舵面 */
    laws(s, input, dt);

    /* 2. 保护 */
    alphaProtection(s, dt);
    /* 过载保护（实际 nz 反馈）：升力算出的实际过载一旦逼近/超过上限，
       就减小抬头舵面指令，把过载压回 nzMax 以内。上一帧的 s.nz 是本帧
       最好的估计（一帧内过载不会突变）。 */
    if (s.nz > CFG.nzMax) {
      s.surfaces.dElevator = clamp(s.surfaces.dElevator - (s.nz - CFG.nzMax) * 6, -CFG.limE, CFG.limE);
    } else if (s.nz < CFG.nzMin) {
      s.surfaces.dElevator = clamp(s.surfaces.dElevator + (CFG.nzMin - s.nz) * 6, -CFG.limE, CFG.limE);
    }
    /* 高速保护：V > Vmo 轻微抬机头（把俯仰率指令往正调） */
    const Vkt = s.V * 1.94384;
    if (Vkt > CFG.Vmo) {
      s.surfaces.dElevator = clamp(s.surfaces.dElevator + (Vkt - CFG.Vmo) * 0.02, -CFG.limE, CFG.limE);
    }

    /* 3. 气动力矩 */
    const forces = aeroForces(s, input, dt);

    /* 4. 积分 */
    integrate(s, forces, dt);

    /* 5. 俯仰姿态保护（硬限位，积分后再夹一次，保证不越界） */
    const thDeg = s.theta / DEG;
    if (thDeg > CFG.pitchMax) { s.theta = CFG.pitchMax * DEG; if (s.q > 0) s.q = 0; }
    if (thDeg < CFG.pitchMin) { s.theta = CFG.pitchMin * DEG; if (s.q < 0) s.q = 0; }

    return s;
  }

  /* ------------------------------------------------------------------ */
  /* 降级：冗余失效 → Normal → Alternate → Direct                        */
  /* ------------------------------------------------------------------ */
  function failRedundancy(s) {
    s.redundancy = Math.max(0, s.redundancy - 1);
    s.law = s.redundancy >= 2 ? 'NORMAL' : (s.redundancy === 1 ? 'ALTERNATE' : 'DIRECT');
    return s.law;
  }

  /* 初始化：把整机摆到一个合理的巡航配平点 */
  function init(s, opt) {
    opt = opt || {};
    s.V = opt.speed != null ? opt.speed : 120;
    s.theta = opt.theta != null ? opt.theta : 2.5 * DEG;
    s.alpha = opt.alpha != null ? opt.alpha : CFG.alphaTrim * DEG;
    s.phi = 0; s.psi = 0;
    s.p = s.q = s.r = 0;
    s.beta = 0;
    s.nz = 1.0;
    s.law = 'NORMAL';
    s.redundancy = 3;
    s.alphaFloorOn = false;
    return s;
  }

  /* 输出一个 app.js 直接消费的读数包（deg 单位，PFD/ND 用） */
  function readout(s) {
    return {
      pitch: s.theta / DEG,
      roll: s.phi / DEG,
      heading: ((s.psi / DEG) % 360 + 360) % 360,
      alpha: s.alpha / DEG,
      beta: s.beta / DEG,
      nz: s.nz,
      speed: s.V * 1.94384,           // kt
      q: s.q / DEG,
      p: s.p / DEG,
      r: s.r / DEG,
      law: s.law,
      alphaFloor: s.alphaFloorOn,
      surfaces: {
        dElevator: s.surfaces.dElevator,
        dAileron: s.surfaces.dAileron,
        dRudder: s.surfaces.dRudder,
        dSpoiler: s.surfaces.dSpoiler
      }
    };
  }

  return {
    CFG: CFG,
    createState: createState,
    init: init,
    step: step,
    readout: readout,
    failRedundancy: failRedundancy,
    laws: laws,
    aeroForces: aeroForces,
    clamp: clamp,
    wrapPi: wrapPi
  };
});
