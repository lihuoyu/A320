(function () {
  'use strict';

  const T = window.THREE;
  const DATA = window.A320_DATA;
  const DEG = Math.PI / 180;
  const TAU = Math.PI * 2;
  const dom = {};
  let keyLight = null;   // 主平行光，飞行时用来放大阴影视锥
  /* 昼夜切换要能按下每一盏灯，所以建灯时留一份引用。
     白天/夜航两套参数在这里集中定义，切的时候按 smoothstep 插值，
     不直接改灯本身 —— 否则来回切几次就再也回不到原值。 */
  const stageLight = { hemi: null, key: null, fill: null, rim: null, under: null, spot: null, ready: false };
  const DAY_LIGHT = { exp: 1.02, hemi: .30, key: 1.85, fill: .70, rim: .30, under: .30, spot: 5.0, env: 1.00, fog: .0068 };
  const NIGHT_LIGHT = { exp: .86, hemi: .045, key: .130, fill: .040, rim: .260, under: .030, spot: .55, env: .150, fog: .0125 };
  const state = {
    booted: false,
    selectedId: null,
    hoveredId: null,
    filter: 'all',
    explode: 0,
    targetExplode: 0,
    xray: false,
    autoRotate: false,
    nightOn: false,
    rat: { on: false, deploy: 0 },
    displayOverride: null,
    night: 0,          // 0 = 白天影棚，1 = 夜航停场
    dragging: null,
    pointers: new Map(),
    pinch: null,
    suppressClick: false,
    pendingHover: null,
    lastHoverProcess: 0,
    lastPointer: { x: 0, y: 0 },
    labels: [],
    stageLabels: [],
    pickables: [],
    xrayObjects: [],
    internalGroups: [],
    sequence: {
      active: false, playing: false, elapsed: 0, duration: 7,
      startTheta: -0.72, startedAt: 0, offset: 0, finished: false
    },
    engineInspect: null,
    gearInspect: null,
    panelCollapsed: false,
    bomCollapsed: true,
    detailCollapsed: true,
    controls: {
      open: false, partId: null, focus: 'all',
      aileron: 0, aileronT: 0,
      elevator: 0, elevatorT: 0,
      rudder: 0, rudderT: 0,
      flap: 0, flapT: 0,
      slat: 0, slatT: 0,
      spoiler: 0, spoilerT: 0,
      sweep: null, sweepLabel: '', readout: null, sliders: null, sweepBtn: null
    },
    electrical: {
      open: false, view3d: true, busTie: true, apu: false,
      eng: { left: true, right: true },
      gen: { left: true, right: true, apu: true },
      bat: { one: true, two: true },
      charge: 100
    },
    hydraulic: {
      open: false, view3d: true, ptu: true,
      eng: { left: true, right: true },
      elecPump: true
    },
    fuel: {
      open: false, view3d: true,
      level: { left: .72, center: .48, right: .72 },
      pumps: { left1: true, left2: true, right1: true, right2: true },
      xfeed: false,
      refuel: false
    },
    safetyPins: { 'nose-gear': true, 'gear-l': true, 'gear-r': true },
    noseSteer: 0,
    flight: {
      active: false, mode: 'idle', phase: 'idle', t: 0, hold: false,
      speed: 0, alt: 0, pitch: 0, gear: 0, flap: 0, slat: 0,
      spool: .2, spoiler: 0, rev: 0, windPhase: 0,
      warpT: null, warpFrom: null, warpDur: 1.15
    },
    /* FBW 自由飞行：mode='free' 时飞机不再播放关键帧，改由 fbw.js 的
       6-DOF 闭环驱动。侧杆输入照旧走 state.controls 的 aileron/elevator/
       rudder，法则把它变成舵面 → 气动力矩 → 姿态 → 反馈。 */
    fbw: {
      free: false,            // 是否处于自由飞行（闭环）模式
      state: null,            // FBW.createState() 实例
      debug: false            // 调试钩子：强制显示法则/保护状态
    },
    wingFlow: { on: false, saved: null },
    /* 三套气流图层各管一块，互不牵连：
       vortexLines —— 三维翼尖涡 + 垂尾涡
       wingLines   —— 贴在机翼上下表面的那层流线
       wakeLines   —— 断面图的后缘尾迹 */
    wakeLines: true,
    vortexLines: true,
    wingLines: true,
    doors: { open: false, ground: false, items: null, dirty: false },
    gse: { phase: 'stowed' },
    tour: { active: false, index: 0, applying: false },
    hintTimer: 0,
    hintDismissed: false,
    toastTimer: 0,
    lastStageMode: ''
  };

  const orbit = {
    theta: -1.03, phi: .95, radius: 94,
    target: new T.Vector3(0, 5.1, -.5)
  };
  const desired = {
    theta: -0.66, phi: 1.22, radius: 60,
    target: new T.Vector3(0, 4.15, -1.0)
  };

  let scene, camera, renderer, clock, raycaster, pointerNdc, model;
  let focusRing, focusBeam, dust, inspectionLight;
  let labelSvgNS = 'http://www.w3.org/2000/svg';

  function cacheDom() {
    [
      'app', 'webgl', 'labels', 'labelSvg', 'bomPanel', 'bomList', 'bomFilters',
      'bomCount', 'overviewState', 'partState', 'overviewSpecs', 'partIndex',
      'partKicker', 'partName', 'partEn', 'partSummary', 'partSpecs',
      'partDescription', 'partBack', 'partFocus', 'partSequence', 'detailPanel',
      'partCollapse', 'partCollapseLabel',
      'depthRange', 'depthValue', 'explodeToggle', 'xrayToggle', 'autoToggle',
      'playSequence', 'tourToggle', 'resetView', 'overviewPlay', 'overviewTour',
      'dockMore', 'moreToggle', 'moreMenu',
      'hintChip', 'hintClose', 'helpToggle', 'helpModal', 'helpClose',
      'sourceList', 'tourCard', 'tourStep', 'tourKicker', 'tourTitle', 'tourText',
      'tourDots', 'tourPrev', 'tourNext', 'tourExit', 'player', 'playerPlay',
      'playerRange', 'playerClose', 'playerTime', 'playerPhase', 'playerTitle',
      'hoverTip', 'hoverTipIndex', 'hoverTipName', 'hoverTipEn', 'toast',
      'loader', 'loaderBar', 'loaderPercent', 'loaderStatus', 'stageMode',
      'modulePanel', 'moduleTitle', 'moduleState', 'moduleChips', 'moduleDesc', 'moduleTools',
      'elecToggle', 'elecPanel', 'elecClose', 'elecDiagram', 'elecSwitches', 'elecStatus',
      'hydToggle', 'hydPanel', 'hydClose', 'hydCircuits', 'hydSwitches', 'hydStatus',
      'fuelToggle', 'fuelPanel', 'fuelClose', 'fuelTanks', 'fuelSwitches', 'fuelStatus',
      'flyToggle', 'flightPanel', 'flightClose', 'flightTakeoff', 'flightLanding', 'flightStop',
      'flightCruise',
      'flightStatus', 'flightWindSpeed', 'flightWindDial', 'fwArrow',
      'flightHud', 'fhPhase', 'fhGs', 'fhAlt', 'fhPitch', 'fhAoa', 'fhWind',
      'flowToggle', 'flowSection', 'flowSectionClose', 'flowCanvas', 'fsReadout', 'wakeToggle',
      'flowToggles', 'vortexToggle', 'wingToggle', 'wakeToggleDock',
      'doorToggle', 'doorPanel', 'doorClose', 'doorList', 'doorAllOpen', 'doorAllClose',
      'doorGround', 'doorStatus', 'cabinLayout', 'nightToggle',
      'bomTab', 'detailTab'
    ].forEach(function (id) { dom[id] = document.getElementById(id); });
  }

  /* ------------------------------------------------------------------ */
  /* UI builders                                                         */
  /* ------------------------------------------------------------------ */
  function buildOverviewSpecs() {
    dom.overviewSpecs.innerHTML = '';
    DATA.overviewSpecs.forEach(function (row) {
      const cell = document.createElement('div');
      cell.className = 'spec-cell';
      const label = document.createElement('span');
      label.textContent = row[0];
      const value = document.createElement('b');
      value.textContent = row[1];
      if (row[2]) {
        const unit = document.createElement('small');
        unit.textContent = row[2];
        value.appendChild(unit);
      }
      cell.appendChild(label);
      cell.appendChild(value);
      dom.overviewSpecs.appendChild(cell);
    });
  }

  function buildBom() {
    dom.bomList.innerHTML = '';
    DATA.parts.forEach(function (part) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'bom-row';
      btn.setAttribute('role', 'option');
      btn.dataset.id = part.id;
      btn.innerHTML =
        '<span class="bom-num">' + part.no + '</span>' +
        '<span class="bom-name"><b>' + part.name + '</b><small>' + part.en + '</small></span>' +
        '<span class="bom-type">' + (DATA.categoriesEn[part.cat] || part.cat).slice(0, 6) + '</span>';
      btn.addEventListener('click', function () {
        selectPart(part.id);
      });
      btn.addEventListener('mouseenter', function () {
        setHovered(part.id, false);
      });
      btn.addEventListener('mouseleave', function () {
        if (state.hoveredId === part.id) setHovered(null, false);
      });
      dom.bomList.appendChild(btn);
      part._row = btn;
    });
    updateBomCount();
  }

  function updateBomCount() {
    const visible = DATA.parts.filter(function (p) {
      return state.filter === 'all' || p.cat === state.filter;
    }).length;
    dom.bomCount.textContent = '/ ' + String(visible).padStart(2, '0');
  }

  function applyBomFilter(filter) {
    state.filter = filter;
    Array.prototype.forEach.call(dom.bomFilters.querySelectorAll('button'), function (btn) {
      const active = btn.dataset.filter === filter;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    DATA.parts.forEach(function (part) {
      if (part._row) part._row.hidden = !(filter === 'all' || part.cat === filter);
    });
    updateBomCount();
  }

  function buildLabels() {
    dom.labels.innerHTML = '';
    dom.labelSvg.innerHTML = '';
    DATA.parts.forEach(function (part) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'comp-label';
      card.dataset.id = part.id;
      card.hidden = true;
      card.innerHTML =
        '<span class="label-body"><b><span class="label-index">' + part.no + '</span> ' + part.name + '</b><small>' + part.en + '</small></span>';
      card.addEventListener('click', function (e) {
        e.stopPropagation();
        selectPart(part.id);
      });
      card.addEventListener('mouseenter', function () { setHovered(part.id, false); });
      card.addEventListener('mouseleave', function () {
        if (state.hoveredId === part.id) setHovered(null, false);
      });
      dom.labels.appendChild(card);

      const g = document.createElementNS(labelSvgNS, 'g');
      g.style.display = 'none';
      const line = document.createElementNS(labelSvgNS, 'line');
      line.setAttribute('class', 'label-tick');
      const circle = document.createElementNS(labelSvgNS, 'circle');
      circle.setAttribute('r', '2.2');
      g.appendChild(line);
      g.appendChild(circle);
      dom.labelSvg.appendChild(g);
      state.labels.push({ id: part.id, part: part, card: card, g: g, line: line, circle: circle });
    });
    // label card position is computed in updateLabels
  }

  function buildSources() {
    dom.sourceList.innerHTML = '';
    DATA.sources.forEach(function (source) {
      const a = document.createElement('a');
      a.className = 'source-link';
      a.href = source.url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.innerHTML = '<span>' + source.name + '</span><small>' + source.tag + ' ↗</small>';
      dom.sourceList.appendChild(a);
    });
  }

  function buildTourDots() {
    dom.tourDots.innerHTML = '';
    DATA.tour.forEach(function () {
      dom.tourDots.appendChild(document.createElement('i'));
    });
  }

  /* ------------------------------------------------------------------ */
  /* Loader / init                                                       */
  /* ------------------------------------------------------------------ */
  function setLoader(percent, status) {
    if (dom.loaderPercent) dom.loaderPercent.textContent = String(Math.round(percent)).padStart(2, '0');
    if (dom.loaderBar) dom.loaderBar.style.width = clamp(percent, 0, 100) + '%';
    if (status && dom.loaderStatus) dom.loaderStatus.textContent = status;
  }

  function loaderError(message) {
    setLoader(100, 'BUILD ERROR');
    if (dom.loaderStatus) dom.loaderStatus.textContent = message;
    if (dom.loaderPercent) dom.loaderPercent.textContent = '!!';
  }

  function boot() {
    cacheDom();
    buildOverviewSpecs();
    buildBom();
    buildLabels();
    buildSources();
    buildTourDots();
    bindUi();
    if (!T) {
      loaderError('THREE.JS NOT FOUND');
      return;
    }
    setLoader(8, 'INITIALIZING AIRFRAME');
    window.requestAnimationFrame(function () {
      window.requestAnimationFrame(function () {
        window.setTimeout(function () {
          setLoader(38, 'GENERATING FUSELAGE / WINGS');
          try {
            initScene();
            setLoader(100, 'AIRFRAME READY');
            window.setTimeout(finishBoot, 650);
          } catch (err) {
            console.error(err);
            loaderError('WEBGL BUILD FAILED / ' + (err && err.message ? err.message : 'UNKNOWN'));
          }
        }, 120);
      });
    });
  }

  function finishBoot() {
    if (!dom.loader || !dom.app) return;
    dom.loader.classList.add('is-done');
    dom.app.classList.add('booted');
    state.booted = true;
    updateLabels();
    /* 更新提示：每台机器每版只弹一次。
       这一版改动全在气流图层里，光看地面停机坪是"什么都没有变"，
       所以开场用一条 toast 把入口点出来，并用 localStorage 记住已提示。 */
    try {
      if (window.localStorage.getItem('a320.build') !== '21') {
        window.localStorage.setItem('a320.build', '21');
        window.setTimeout(function () {
          toast('BUILD 21 <b>·</b> 金属质感 <b>G</b>');
        }, 1100);
      }
    } catch (e) { /* 隐私模式下 localStorage 会抛，忽略即可 */ }
    window.setTimeout(showHint, 2300);
    window.setTimeout(function () { if (!state.hintDismissed) hideHint(); }, 15000);
  }

  function initScene() {
    renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.7));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.outputColorSpace = T.SRGBColorSpace;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    /* 蒙皮改成金属漆后固有色会掉一档（金属没有漫反射），曝光和主光各补一点 */
    renderer.toneMappingExposure = 1.02;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    dom.webgl.appendChild(renderer.domElement);

    scene = new T.Scene();
    scene.fog = new T.FogExp2(0x03080c, .0068);
    inspectionLight = new T.PointLight(0xd6f1f6, 0, 22, 2);
    scene.add(inspectionLight);
    camera = new T.PerspectiveCamera(37, window.innerWidth / window.innerHeight, .1, 300);
    clock = new T.Clock();
    raycaster = new T.Raycaster();
    pointerNdc = new T.Vector2();

    buildLights();
    buildEnvironment();
    buildGround();
    createDust();
    model = window.A320Model.build();
    scene.add(model.root);
    /* 夜航偏好存本地：上一次关灯看夜景，下次打开还是夜景 */
    try {
      if (window.localStorage && window.localStorage.getItem('a320.night') === '1') {
        setNight(true);
        state.night = 1;
        applyLightStage(1);
      }
    } catch (err) { }
    initFlight();
    state.internalGroups = model.internalGroups || [];
    state.structures = model.structures || [];
    state.doors.items = model.doors ? model.doors.items : null;
    state.bulkheads = model.bulkheads || [];
    state.pickables = model.pickables.filter(function (obj) {
      return !obj.userData.noPick && (!obj.userData.noShadow || obj.userData.doorHit);
    });
    prepareXrayObjects();
    createFocusRing();
    bindCanvas();

    // initial camera: far establishing shot, then glide into the overview.
    orbit.theta = -1.04;
    orbit.phi = .95;
    orbit.radius = 96;
    orbit.target.set(0, 5.2, -.4);
    setDesiredOverview();
    syncCamera(true);
    updateBomSelection();
    updateLabels();
    applyInternalVisibility();
    applyDepthUI();
    window.A320_DEBUG = {
      state: state,
      orbit: orbit,
      desired: desired,
      model: model,
      scene: scene,
      renderer: renderer,
      camera: camera,
      pickPart: pickPart,
      selectPart: selectPart,
      clearSelection: clearSelection,
      setXray: setXray,
      setNight: setNight,
      applyLightStage: applyLightStage,
      startFreeFlight: startFreeFlight,
      stopFreeFlight: stopFreeFlight,
      toggleFreeFlight: toggleFreeFlight,
      stepFreeFlight: stepFreeFlight,
      fbwState: function () { return state.fbw.state; },
      setExplodeTarget: setExplodeTarget,
      updateLabels: updateLabels,
      refreshPartGlow: refreshPartGlow,
      setView: function (theta, phi, radius, x, y, z) {
        desired.theta = theta;
        desired.phi = phi;
        desired.radius = radius;
        if (x != null) desired.target.set(x, y, z);
      },
      pickTarget: pickTarget,
      selectEngineStage: selectEngineStage,
      selectGearComponent: selectGearComponent,
      cycleGear: cycleGear,
      openControlInspection: openControlInspection,
      toggleElectrical: toggleElectrical,
      toggleFuel: toggleFuel,
      toggleHydraulic: toggleHydraulic,
      elecSolve: elecSolve,
      toggleDoors: toggleDoors,
      openDoors: openDoors,
      closeDoors: closeDoors,
      setDoor: setDoor,
      setAllDoors: setAllDoors,
      setGroundService: setGroundService,
      frame: frame,
      windField: function () { return windField; },
      vortices: function () { return vortices; },
      wingFlow: function () { return wingFlow; },
      step: function (count, dt) {
        const n = Math.max(1, count || 60);
        const stepDt = dt || 1 / 60;
        for (let i = 0; i < n; i++) frame(stepDt);
        renderer.render(scene, camera);
        return n;
      }
    };
    animate();
  }

  function buildLights() {
    /* 半球光降下来：它是最均匀的一层，太强会把环境反射的明暗对比抹平 */
    const hemi = new T.HemisphereLight(0xa9d9e8, 0x071014, .30);
    scene.add(hemi);
    stageLight.hemi = hemi;

    const key = new T.DirectionalLight(0xf0f8ff, 1.85);
    keyLight = key;
    stageLight.key = key;
    key.position.set(30, 47, 35);
    key.target.position.set(0, 3.2, -1.5);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = -38;
    key.shadow.camera.right = 38;
    key.shadow.camera.top = 34;
    key.shadow.camera.bottom = -34;
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 130;
    key.shadow.bias = -.00015;
    key.shadow.normalBias = .025;
    scene.add(key);
    scene.add(key.target);

    const fill = new T.DirectionalLight(0x72d4e9, .70);
    stageLight.fill = fill;
    fill.position.set(-33, 18, 20);
    fill.target.position.set(0, 4, 0);
    scene.add(fill);
    scene.add(fill.target);

    const rim = new T.DirectionalLight(0xffb78a, .3);
    stageLight.rim = rim;
    rim.position.set(22, 16, -45);
    rim.target.position.set(0, 4.5, -8);
    scene.add(rim);
    scene.add(rim.target);

    /* 地面反弹光：机腹只靠半球光会黑成一片，加一盏从下往上的补光，
       强度保持在"能读出长桁和舱门缝"的程度即可，不要照亮成白天 */
    const under = new T.DirectionalLight(0x4a9ab4, .30);
    stageLight.under = under;
    under.position.set(-10, -8, 8);
    scene.add(under);

    const spot = new T.SpotLight(0xe4fbff, 5, 95, .38, .9, 1.8);
    stageLight.spot = spot;
    spot.position.set(4, 42, 22);
    spot.target.position.set(0, 0, -4);
    scene.add(spot);
    scene.add(spot.target);
    stageLight.ready = true;
  }

  /* 昼夜切换。白天是"影棚里一架白飞机"，夜航是"停场一架亮着灯的客机" ——
     灯之所以值得做，全靠这个切换：白天谁也看不见航行灯，夜里整架飞机的
     读法会完全变掉（机身退成剪影，剩下的信息全在灯上）。
     参数不直接写死在灯上，每次从 DAY_LIGHT/NIGHT_LIGHT 插值，来回切不会漂。 */
  /* three 这个版本没有 scene.environmentIntensity，想压暗环境只能落到材质上。
     飞机上十几个材质共享同一批实例，遍历一次去重、记下基准值，切换时按比例缩。
     灯的材质是 toneMapped:false 的 Basic/Sprite，不受曝光影响 —— 所以压暗环境
     的结果是"机身退成暗色，灯还是亮的"，这正是夜航要的。 */
  let windowMats = [];
  function collectWindowMats() {
    if (!model || !model.tex) return;
    const litTex = model.tex.windowLit, darkTex = model.tex.windowDark;
    const set = [];
    model.root.traverse(function (o) {
      if (!o.isMesh) return;
      const list = Array.isArray(o.material) ? o.material : [o.material];
      list.forEach(function (m) {
        if (m && (m.map === litTex || m.map === darkTex) && set.indexOf(m) < 0) set.push(m);
      });
    });
    windowMats = set;
  }
  function setWindowTexture(kind) {
    if (!model || !model.tex) return;
    if (!windowMats.length) collectWindowMats();
    const want = kind === 'lit' ? model.tex.windowLit : model.tex.windowDark;
    windowMats.forEach(function (m) {
      if (m.map !== want) { m.map = want; m.needsUpdate = true; }
    });
  }

  let envMats = null;
  function collectEnvMaterials() {
    const map = new Map();
    if (!model || !model.root) return;
    model.root.traverse(function (o) {
      if (!o.isMesh || !o.material) return;
      const list = Array.isArray(o.material) ? o.material : [o.material];
      list.forEach(function (m) {
        if (m.envMapIntensity === undefined) return;
        if (!map.has(m)) map.set(m, m.envMapIntensity);
      });
    });
    envMats = map;
  }

  function applyLightStage(k) {
    if (!stageLight.ready) return;
    const e = function (a, b) { return a + (b - a) * k; };
    stageLight.hemi.intensity = e(DAY_LIGHT.hemi, NIGHT_LIGHT.hemi);
    stageLight.key.intensity = e(DAY_LIGHT.key, NIGHT_LIGHT.key);
    stageLight.fill.intensity = e(DAY_LIGHT.fill, NIGHT_LIGHT.fill);
    stageLight.rim.intensity = e(DAY_LIGHT.rim, NIGHT_LIGHT.rim);
    stageLight.under.intensity = e(DAY_LIGHT.under, NIGHT_LIGHT.under);
    stageLight.spot.intensity = e(DAY_LIGHT.spot, NIGHT_LIGHT.spot);
    renderer.toneMappingExposure = e(DAY_LIGHT.exp, NIGHT_LIGHT.exp);
    if (!envMats) collectEnvMaterials();
    if (envMats) {
      const gain = e(1, NIGHT_LIGHT.env);
      envMats.forEach(function (v, m) { m.envMapIntensity = v * gain; });
    }
    if (scene.fog) scene.fog.density = e(DAY_LIGHT.fog, NIGHT_LIGHT.fog);

    /* 舷窗：白天全暗（真机停在白天，玻璃只是深色），夜航才轮到那几扇亮着。
       不能按材质引用找 —— 舷窗材质在别处被复制过，`C.mats.windowLit`
       不是场景里真正在用的那个实例。按贴图身份匹配，找到的是全部。 */
    setWindowTexture(k > .5 ? 'lit' : 'dark');
    /* 着陆灯光锥：白天几乎不可见，夜里才是那道"空气被照亮"的痕迹 */
    if (model && model.navCones) {
      model.navCones.forEach(function (c) {
        c.cone.material.opacity = c.base * (.18 + 2.5 * k);
      });
    }
  }

  function setNight(on) {
    state.nightOn = !!on;
    if (dom.nightToggle) {
      dom.nightToggle.classList.toggle('is-on', state.nightOn);
      dom.nightToggle.setAttribute('aria-pressed', state.nightOn ? 'true' : 'false');
    }
    setWindowTexture(state.nightOn ? 'lit' : 'dark');
    if (window.localStorage) {
      try { window.localStorage.setItem('a320.night', state.nightOn ? '1' : '0'); } catch (err) { }
    }
  }

  /* 程序化 HDR 影棚环境。
     金属感的九成来自"反射里有东西"：原来的环境是一张 canvas 渐变
     (#132a35 → #010304)，8 bit 顶死在 1.0，PMREM 出来的镜面项只有 0.05 量级
     —— 蒙皮把 roughness 调多低都只是一块哑光塑料。
     这里改成 Float32 的等距柱状贴图，灯板亮度越过 1（最亮的横条到 13），
     PMREM 之后才有真正锐利的高光。整体仍是暗棚，不推成白天。 */
  function buildEnvironment() {
    const W = 1024, H = 512;
    const data = new Float32Array(W * H * 4);
    const smooth = function (a, b, x) {
      const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
      return t * t * (3 - 2 * t);
    };
    /* 灯板：方位 u、仰角 °、半宽 u、半高 °、增益、颜色（线性）
       布局逻辑：机身是一根横卧的圆柱，圆柱上每一条母线对应一个反射仰角，
       所以"一层层不同仰角的横向灯条"会被映射成机身上一条条等高的长高光。
       这就是客机金属感的标准拍法 —— 亮条要窄、要有明确的边，糊成一片的
       柔光只能给出渐变，读不出"金属"。 */
    /* 布光原则：金属读的是"反射里的明暗对比"，不是"整体亮"。
       把房间铺成均匀的灰，金属反射出来就成了一张漫反射图 —— 那正是塑料。
       所以底色压到接近黑，只放几块大柔光箱 + 几根细灯条：
       亮的很亮（3~4），暗的很暗（0.005），圆柱上才会出现"一条亮带 + 一条暗带"。
       另外灯条不能太窄：37 m 长的机身铺 800 px，1 px≈9 cm，圆柱上反射仰角
       每像素扫过约 4°，半高 1° 的灯条在远景里连一个像素都占不到。 */
    const panels = [
      /* 顶棚大柔光箱：占天顶一大片，机背和机翼上表面靠它 */
      [.50, 82, .46, 20.0, 3.0, [1.00, .972, .928]],
      /* 左前大侧光：机身大部分体积的主反射 */
      [.22, 34, .26, 15.0, 3.6, [.88, .972, 1.00]],
      /* 右后侧光：给出背光侧的边缘，机尾、垂尾、翼尖靠它分开 */
      [.72, 22, .22, 13.0, 3.0, [.92, .982, 1.00]],
      /* 暖色背光：冷灰机身上唯一的暖色，立体感全靠它 */
      [.95, 9, .11, 9.0, 3.6, [1.00, .700, .470]],
      [.02, 16, .06, 7.0, 2.2, [1.00, .780, .560]],
      /* 一圈环绕灯条（车棚/航空棚的常规做法）：无论相机在哪个方位，
         总有至少一条落在相机背后的镜像方向上，机身侧面就一定拿得到一条
         贯穿全长的反射 —— 少一圈的话，侧视会退化成一块均匀的白。 */
      [.06, 9, .085, 2.8, 10.0, [1.00, 1.00, .995]],
      [.31, 9, .085, 2.8, 11.0, [1.00, 1.00, .995]],
      [.56, 9, .085, 2.8, 10.0, [1.00, 1.00, .995]],
      [.81, 9, .085, 2.8, 11.0, [1.00, 1.00, .995]],
      [.19, 26, .075, 2.2, 7.0, [.92, .980, 1.00]],
      [.69, 26, .075, 2.2, 7.0, [.92, .980, 1.00]],
      /* 顶上一盏小的：给短舱、整流罩、起落架支柱点状高光 */
      [.46, 47, .05, 3.0, 12.0, [1.00, .990, .960]],
      /* 下排：机腹与起落架舱门不能全靠黑，留一条低强度的反光 */
      [.55, -14, .34, 10.0, 1.1, [.82, .940, 1.00]],
      [.20, -30, .18, 9.0, .7, [.84, .945, 1.00]],
      /* 地面反弹 */
      [.50, -55, .50, 14.0, .35, [.34, .52, .64]]
    ];
    for (let y = 0; y < H; y++) {
      const v = (y + .5) / H;
      const elev = (v - .5) * 180;
      for (let x = 0; x < W; x++) {
        const u = (x + .5) / W;
        let r, g, b;
        /* 基础"房间"亮度：不能是黑。哑光表面读的是漫反射，金属读的是反射，
           房间本身全黑的话金属只会比塑料更暗 —— 反射要有底色才谈得上光泽。 */
        if (elev >= 0) {
          const t = Math.pow(elev / 90, .7);
          r = .0075 + (.019 - .0075) * t;
          g = .0110 + (.027 - .0110) * t;
          b = .0135 + (.031 - .0135) * t;
        } else {
          const t = Math.pow(-elev / 90, .55);
          r = .0085 + (.0035 - .0085) * t;
          g = .0120 + (.0050 - .0120) * t;
          b = .0145 + (.0062 - .0145) * t;
        }
        for (let i = 0; i < panels.length; i++) {
          const p = panels[i];
          let du = Math.abs(u - p[0]);
          if (du > .5) du = 1 - du;
          const dv = Math.abs(elev - p[1]) / p[3];
          const m = (1 - smooth(.72, 1, du / p[2])) * (1 - smooth(.62, 1, dv));
          if (m <= 0) continue;
          const k = m * p[4];
          r += p[5][0] * k;
          g += p[5][1] * k;
          b += p[5][2] * k;
        }
        const o = (y * W + x) * 4;
        data[o] = r; data[o + 1] = g; data[o + 2] = b; data[o + 3] = 1;
      }
    }
    const tex = new T.DataTexture(data, W, H, T.RGBAFormat, T.FloatType);
    tex.mapping = T.EquirectangularReflectionMapping;
    tex.minFilter = T.LinearFilter;
    tex.magFilter = T.LinearFilter;
    tex.needsUpdate = true;
    const pmrem = new T.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    scene.environment = pmrem.fromEquirectangular(tex).texture;
    tex.dispose();
    pmrem.dispose();
  }

  function makeRadialShadowTexture() {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 256;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(128, 128, 5, 128, 128, 128);
    g.addColorStop(0, 'rgba(0,0,0,.55)');
    g.addColorStop(.45, 'rgba(0,0,0,.32)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    return new T.CanvasTexture(c);
  }

  function makeFloorMarkTexture() {
    const c = document.createElement('canvas');
    c.width = 1024; c.height = 1024;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 1024, 1024);
    ctx.strokeStyle = 'rgba(118, 201, 215, .32)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(512, 512, 385, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(118, 201, 215, .14)';
    ctx.setLineDash([12, 20]);
    ctx.beginPath(); ctx.arc(512, 512, 430, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    for (let i = 0; i < 24; i++) {
      const a = i / 24 * Math.PI * 2;
      const r0 = 445, r1 = i % 6 === 0 ? 474 : 460;
      ctx.beginPath();
      ctx.moveTo(512 + Math.cos(a) * r0, 512 + Math.sin(a) * r0);
      ctx.lineTo(512 + Math.cos(a) * r1, 512 + Math.sin(a) * r1);
      ctx.strokeStyle = i % 6 === 0 ? 'rgba(166, 231, 239, .5)' : 'rgba(118, 201, 215, .25)';
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(151, 215, 225, .5)';
    ctx.font = '500 22px "Cascadia Code", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('A320NEO  /  AIRFRAME STUDY', 512, 82);
    ctx.fillStyle = 'rgba(151, 215, 225, .34)';
    ctx.font = '400 14px "Cascadia Code", Consolas, monospace';
    ctx.fillText('STATIC TEST POSITION  ·  BUILD 01', 512, 112);
    ctx.fillStyle = 'rgba(255, 180, 106, .7)';
    ctx.beginPath(); ctx.arc(512, 512, 4, 0, Math.PI * 2); ctx.fill();
    const tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  function buildGround() {
    labFloor = new T.Group();
    labFloor.name = 'lab-floor';
    scene.add(labFloor);
    const floorMat = new T.MeshStandardMaterial({
      color: 0x020609, metalness: .05, roughness: .96, envMapIntensity: .015
    });
    const floor = new T.Mesh(new T.PlaneGeometry(260, 260), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -.015;
    floor.receiveShadow = true;
    labFloor.add(floor);

    const grid = new T.GridHelper(200, 100, 0x2c6170, 0x10262f);
    grid.position.y = .005;
    grid.material.transparent = true;
    grid.material.opacity = .28;
    labFloor.add(grid);

    const platformDisc = new T.Mesh(new T.CircleGeometry(28, 96), new T.MeshStandardMaterial({
      color: 0x030b0f, metalness: .12, roughness: .8, envMapIntensity: .025
    }));
    platformDisc.rotation.x = -Math.PI / 2;
    platformDisc.position.y = .006;
    platformDisc.receiveShadow = true;
    labFloor.add(platformDisc);

    const marks = new T.Mesh(new T.PlaneGeometry(58, 58), new T.MeshBasicMaterial({
      map: makeFloorMarkTexture(), transparent: true, opacity: .74,
      depthWrite: false, side: T.DoubleSide
    }));
    marks.rotation.x = -Math.PI / 2;
    marks.position.set(0, .013, -1.2);
    labFloor.add(marks);

    const outerRing = new T.Mesh(new T.RingGeometry(28, 28.07, 128), new T.MeshBasicMaterial({
      color: 0x6cd9e7, transparent: true, opacity: .42, side: T.DoubleSide
    }));
    outerRing.rotation.x = -Math.PI / 2;
    outerRing.position.set(0, .016, 0);
    labFloor.add(outerRing);

    const innerRing = new T.Mesh(new T.RingGeometry(18.8, 18.84, 96), new T.MeshBasicMaterial({
      color: 0xffb469, transparent: true, opacity: .26, side: T.DoubleSide
    }));
    innerRing.rotation.x = -Math.PI / 2;
    innerRing.position.set(0, .016, -.2);
    labFloor.add(innerRing);

    const contact = new T.Mesh(new T.PlaneGeometry(52, 24), new T.MeshBasicMaterial({
      map: makeRadialShadowTexture(), transparent: true, opacity: .58,
      depthWrite: false, side: T.DoubleSide
    }));
    contact.rotation.x = -Math.PI / 2;
    contact.position.set(0, .022, -1.0);
    labFloor.add(contact);
  }

  function createDust() {
    const count = 260;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - .5) * 100;
      positions[i * 3 + 1] = Math.random() * 28 + .6;
      positions[i * 3 + 2] = (Math.random() - .5) * 85;
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(positions, 3));
    const mat = new T.PointsMaterial({
      color: 0x9bd5df, size: .075, transparent: true, opacity: .25,
      depthWrite: false, sizeAttenuation: true
    });
    dust = new T.Points(geo, mat);
    dust.frustumCulled = false;
    scene.add(dust);
  }

  function createFocusRing() {
    focusRing = new T.Group();
    const ringMat = new T.MeshBasicMaterial({
      color: 0x8ce8f2, transparent: true, opacity: .4,
      side: T.DoubleSide, depthWrite: false
    });
    const ring = new T.Mesh(new T.RingGeometry(.982, 1, 80), ringMat);
    ring.rotation.x = -Math.PI / 2;
    focusRing.add(ring);
    const inner = new T.Mesh(new T.RingGeometry(.84, .848, 80), new T.MeshBasicMaterial({
      color: 0x8ce8f2, transparent: true, opacity: .11,
      side: T.DoubleSide, depthWrite: false
    }));
    inner.rotation.x = -Math.PI / 2;
    focusRing.add(inner);
    focusRing.position.y = .038;
    focusRing.visible = false;
    focusRing.renderOrder = 2;
    scene.add(focusRing);

    const beamGeo = new T.BufferGeometry().setFromPoints([new T.Vector3(0, .04, 0), new T.Vector3(0, 5, 0)]);
    focusBeam = new T.Line(beamGeo, new T.LineBasicMaterial({
      color: 0x8ce8f2, transparent: true, opacity: .15
    }));
    focusBeam.visible = false;
    scene.add(focusBeam);
  }

  function prepareXrayObjects() {
    state.xrayObjects = [];
    Object.keys(model.parts).forEach(function (id) {
      const part = model.parts[id];
      part.group.traverse(function (obj) {
        if (!obj.userData.xrayFade) return;
        if (!obj.isMesh && !obj.isInstancedMesh && !obj.isLine) return;
        obj.userData.baseCastShadow = obj.castShadow;
        state.xrayObjects.push(obj);
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach(function (mat) {
          if (!mat || mat.userData.xrayBase) return;
          mat.userData.xrayBase = {
            transparent: mat.transparent,
            opacity: mat.opacity,
            depthWrite: mat.depthWrite
          };
        });
      });
    });
  }

  /* ------------------------------------------------------------------ */
  /* Camera / controls                                                   */
  /* ------------------------------------------------------------------ */
  /* 竖屏时水平视野只有十几度，半径不放大整机会被裁掉两头 */
  function fitRadius(base) {
    return (window.innerWidth / Math.max(1, window.innerHeight)) < .8 ? base * 1.62 : base;
  }

  function setDesiredOverview() {
    desired.theta = -.66;
    desired.phi = 1.22;
    desired.radius = fitRadius(60);
    desired.target.set(0, 4.15, -1.0);
  }

  function shortestAngle(delta) {
    return ((delta + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
  }

  function syncCamera(immediate) {
    if (!camera) return;
    if (immediate) {
      orbit.theta = desired.theta;
      orbit.phi = desired.phi;
      orbit.radius = desired.radius;
      orbit.target.copy(desired.target);
    }
    const sp = Math.sin(orbit.phi), cp = Math.cos(orbit.phi);
    camera.position.set(
      orbit.target.x + orbit.radius * sp * Math.sin(orbit.theta),
      orbit.target.y + orbit.radius * cp,
      orbit.target.z + orbit.radius * sp * Math.cos(orbit.theta)
    );
    camera.lookAt(orbit.target);
  }

  function updateCamera(dt) {
    if (state.autoRotate && !state.dragging && !state.sequence.active) {
      desired.theta += dt * .075;
      orbit.theta += dt * .075;
    }
    if (state.sequence.active && state.sequence.playing) {
      desired.theta += dt * .022;
    }
    const damp = 1 - Math.exp(-dt * 5.2);
    orbit.theta += shortestAngle(desired.theta - orbit.theta) * damp;
    orbit.phi += (desired.phi - orbit.phi) * damp;
    orbit.radius += (desired.radius - orbit.radius) * damp;
    orbit.target.lerp(desired.target, damp);
    syncCamera(false);
  }

  function bindCanvas() {
    const canvas = renderer.domElement;
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);
    canvas.addEventListener('pointerleave', function () {
      if (!objectPointers()) {
        setHovered(null, false);
        hideHoverTip();
        canvas.classList.remove('is-hovering');
      }
    });
    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    window.addEventListener('resize', onResize);
  }

  function objectPointers() {
    return state.pointers.size > 0;
  }

  function onPointerDown(e) {
    const canvas = renderer.domElement;
    if (state.sequence.active) return;
    if (e.button === 1 || e.button === 2) e.preventDefault();
    canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId);
    state.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, button: e.button });
    state.lastPointer.x = e.clientX;
    state.lastPointer.y = e.clientY;
    state.suppressClick = false;
    if (state.pointers.size === 1) {
      state.dragging = {
        pointerId: e.pointerId,
        button: e.button,
        startX: e.clientX,
        startY: e.clientY,
        downX: e.clientX,
        downY: e.clientY,
        moved: 0
      };
      state.autoRotate = false;
      updateAutoUi();
      hideHint();
      hideHoverTip();
    } else if (state.pointers.size === 2) {
      state.dragging = null;
      const pts = Array.from(state.pointers.values());
      state.pinch = {
        distance: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y),
        centerX: (pts[0].x + pts[1].x) / 2,
        centerY: (pts[0].y + pts[1].y) / 2
      };
      state.suppressClick = true;
    }
  }

  function onPointerMove(e) {
    if (!state.pointers.has(e.pointerId)) {
      if (e.pointerType === 'mouse') {
        state.pendingHover = { x: e.clientX, y: e.clientY };
        state.lastPointer.x = e.clientX;
        state.lastPointer.y = e.clientY;
      }
      return;
    }
    const previous = state.pointers.get(e.pointerId);
    state.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, button: previous.button });
    state.lastPointer.x = e.clientX;
    state.lastPointer.y = e.clientY;

    if (state.pointers.size >= 2 && state.pinch) {
      const pts = Array.from(state.pointers.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;
      if (state.pinch.distance > 0) {
        const scale = state.pinch.distance / Math.max(1, dist);
        desired.radius = clamp(desired.radius * scale, 14, 130);
        orbit.radius = clamp(orbit.radius * scale, 14, 130);
      }
      panCamera(midX - state.pinch.centerX, midY - state.pinch.centerY);
      state.pinch.distance = dist;
      state.pinch.centerX = midX;
      state.pinch.centerY = midY;
      state.suppressClick = true;
      return;
    }

    if (!state.dragging || state.dragging.pointerId !== e.pointerId) return;
    const dx = e.clientX - state.dragging.downX;
    const dy = e.clientY - state.dragging.downY;
    state.dragging.moved = Math.max(state.dragging.moved, Math.hypot(dx, dy));
    if (state.dragging.moved > 3) state.suppressClick = true;
    const stepX = e.clientX - (state.dragging.lastX || state.dragging.downX);
    const stepY = e.clientY - (state.dragging.lastY || state.dragging.downY);
    if (state.dragging.button === 2) {
      panCamera(stepX, stepY);
    } else {
      desired.theta -= stepX * .0054;
      desired.phi = clamp(desired.phi - stepY * .0048, .16, 1.52);
      orbit.theta -= stepX * .0054;
      orbit.phi = clamp(orbit.phi - stepY * .0048, .16, 1.52);
    }
    state.dragging.lastX = e.clientX;
    state.dragging.lastY = e.clientY;
  }

  function onPointerUp(e) {
    if (state.pointers.has(e.pointerId)) state.pointers.delete(e.pointerId);
    const wasPinch = !!state.pinch;
    if (state.pointers.size < 2) state.pinch = null;
    if (state.dragging && state.dragging.pointerId === e.pointerId) {
      const drag = state.dragging;
      state.dragging = null;
      if (!wasPinch && !state.suppressClick && drag.moved < 4 && drag.button === 0) {
        handleCanvasClick(e.clientX, e.clientY);
      }
    }
    if (state.pointers.size === 0) {
      state.dragging = null;
      state.pinch = null;
      state.suppressClick = false;
    }
    try {
      if (renderer && renderer.domElement.hasPointerCapture && renderer.domElement.hasPointerCapture(e.pointerId)) {
        renderer.domElement.releasePointerCapture(e.pointerId);
      }
    } catch (_) {}
  }

  function onWheel(e) {
    e.preventDefault();
    const factor = Math.exp(e.deltaY * .00115);
    desired.radius = clamp(desired.radius * factor, 14, 130);
    orbit.radius = clamp(orbit.radius * factor, 14, 130);
  }

  function panCamera(dx, dy) {
    if (!camera) return;
    const d = orbit.radius * .0012;
    const right = new T.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
    const up = new T.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
    const move = right.multiplyScalar(-dx * d).add(up.multiplyScalar(dy * d));
    desired.target.add(move);
    desired.target.x = clamp(desired.target.x, -16, 16);
    desired.target.y = clamp(desired.target.y, .5, 12);
    desired.target.z = clamp(desired.target.z, -22, 22);
    orbit.target.add(move);
    orbit.target.x = clamp(orbit.target.x, -16, 16);
    orbit.target.y = clamp(orbit.target.y, .5, 12);
    orbit.target.z = clamp(orbit.target.z, -22, 22);
  }

  function onResize() {
    if (!renderer || !camera) return;
    const w = window.innerWidth, h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.7));
    renderer.setSize(w, h);
  }

  function pickPart(x, y) {
    const target = pickTarget(x, y);
    return target && target.partId ? target.partId : null;
  }

  // Resolves the most specific target under the cursor: an engine module,
  // a gear component, or the whole assembly.
  function pickTarget(x, y) {
    if (!renderer || !camera) return null;
    const rect = renderer.domElement.getBoundingClientRect();
    pointerNdc.x = ((x - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((y - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNdc, camera);
    const hits = raycaster.intersectObjects(state.pickables, false);
    const core = state.engineInspect && state.engineInspect.cutaway
      ? model.engineCores[state.engineInspect.partId]
      : null;
    for (let i = 0; i < hits.length; i++) {
      const obj = hits[i].object;
      if (!obj.userData.partId) continue;
      if (!isVisible(obj)) continue;
      // ghosted nacelle / pylon must not swallow clicks meant for the core
      if (core && core.outerMeshes.indexOf(obj) !== -1) continue;
      const partId = obj.userData.partId;
      if (obj.userData.doorId) {
        return { kind: 'door', id: obj.userData.doorId, partId: partId };
      }
      if (state.engineInspect && state.engineInspect.cutaway &&
        state.engineInspect.partId === partId && obj.userData.engineStage) {
        return { kind: 'stage', id: obj.userData.engineStage, partId: partId };
      }
      if (state.gearInspect && state.gearInspect.partId === partId && obj.userData.gearComponent) {
        return { kind: 'gear', id: obj.userData.gearComponent, partId: partId };
      }
      return { kind: 'part', id: partId, partId: partId };
    }
    return null;
  }

  function handleCanvasClick(x, y) {
    if (state.sequence.active) return;
    const hit = pickTarget(x, y);
    if (hit && hit.kind === 'door') {
      if (!state.doors.open) openDoors();
      const door = model.doors.items[hit.id];
      if (door) setDoor(hit.id, door.target < .5, true);
    } else if (hit && hit.kind === 'stage') {
      selectEngineStage(hit.id, true);
    } else if (hit && hit.kind === 'gear') {
      selectGearComponent(hit.id, true);
    } else if (hit) {
      selectPart(hit.partId);
    } else if (state.selectedId) {
      clearSelection(false);
    }
    hideHint();
  }

  function isVisible(obj) {
    let node = obj;
    while (node) {
      if (!node.visible) return false;
      node = node.parent;
    }
    return true;
  }

  /* ------------------------------------------------------------------ */
  /* Selection / highlights                                              */
  /* ------------------------------------------------------------------ */
  function selectPart(id, opts) {
    opts = opts || {};
    /* 飞行演示中屏蔽部件选择：一进详情面板就会盖住飞行面板，也会打断镜头 */
    if (state.flight && state.flight.active) return;
    const part = DATA.parts.find(function (p) { return p.id === id; });
    const built = model && model.parts[id];
    if (!part || !built) return;
    if (state.tour.active && !state.tour.applying && !opts.keepTour) endTour(true, true);
    if (state.electrical.open) closeElectrical();
    if (state.hydraulic.open) closeHydraulic();
    if (state.fuel.open) closeFuel();
    if (state.doors.open) closeDoors(true);
    suspendGround(true);
    if (state.selectedId && state.selectedId !== id) closeSpecialInspection();
    state.selectedId = id;
    state.hoveredId = null;
    if (part.internal) {
      if (!state.xray) setXray(true, true);
      // Internal parts read best as a cutaway, not as a fully scattered frame.
      if (!opts.keepExplode) state.targetExplode = Math.min(state.targetExplode, .18);
    }
    updateBomSelection();
    showPartDetails(part);
    updateLabels();
    refreshPartGlow();
    updateStageMode();
    if (state.gearInspect) applyGearComponentGlow(state.gearInspect.component);
    if (built.group.visible) {
      // the engine inspector sets its own close-up core view,
      // the flight-control inspector frames the trailing edge itself
      if (!state.engineInspect && !state.controls.open) focusPartCamera(id);
      showFocusRing(id);
    }
    hideHint();
  }

  function clearSelection(resetCamera) {
    if (!state.selectedId) return;
    closeSpecialInspection();
    state.selectedId = null;
    state.hoveredId = null;
    updateBomSelection();
    hidePartDetails();
    hideFocusRing();
    updateLabels();
    refreshPartGlow();
    updateStageMode();
    if (resetCamera) resetCameraView();
  }

  function updateBomSelection() {
    DATA.parts.forEach(function (part) {
      if (!part._row) return;
      const active = part.id === state.selectedId;
      part._row.classList.toggle('is-selected', active);
      part._row.setAttribute('aria-selected', active ? 'true' : 'false');
      if (active) {
        try {
          part._row.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        } catch (_) {}
      }
    });
  }

  /* 左侧「部件清单」面板的收起/展开（桌面端默认收起，给飞机最大视野） */
  function setBomCollapsed(on) {
    state.bomCollapsed = !!on;
    if (dom.bomPanel) dom.bomPanel.classList.toggle('is-collapsed', state.bomCollapsed);
    if (dom.bomTab) {
      dom.bomTab.setAttribute('aria-expanded', state.bomCollapsed ? 'false' : 'true');
      dom.bomTab.setAttribute('aria-label', state.bomCollapsed ? '展开部件清单' : '收起部件清单');
    }
  }

  /* 右侧「机型简报/部件详情」面板的收起/展开 */
  function setDetailCollapsed(on) {
    state.detailCollapsed = !!on;
    if (dom.detailPanel) dom.detailPanel.classList.toggle('is-collapsed', state.detailCollapsed);
    if (dom.detailTab) {
      dom.detailTab.setAttribute('aria-expanded', state.detailCollapsed ? 'false' : 'true');
      dom.detailTab.setAttribute('aria-label', state.detailCollapsed ? '展开机型简报' : '收起机型简报');
    }
  }

  /* 移动端：部件详情里的「收起详情」按钮（与桌面端左右面板无关） */
  function setPanelCollapsed(next) {
    const on = !!next;
    if (on === state.panelCollapsed) return;
    state.panelCollapsed = on;
    if (dom.partCollapse) {
      dom.partCollapse.setAttribute('aria-expanded', on ? 'false' : 'true');
      dom.partCollapse.setAttribute('aria-label', on ? '展开详情' : '收起详情');
    }
    if (dom.partCollapseLabel) dom.partCollapseLabel.textContent = on ? '展开' : '收起';
    if (on) {
      state.collapseRadiusSaved = desired.radius;
      desired.radius = clamp(desired.radius * 1.26, 14, 130);
    } else if (state.collapseRadiusSaved != null) {
      desired.radius = state.collapseRadiusSaved;
      state.collapseRadiusSaved = null;
    }
  }

  function showPartDetails(part) {
    if (!dom.partState || !dom.overviewState) return;
    setPanelCollapsed(false);
    setDetailCollapsed(false);   // 选部件时确保详情面板展开可见
    dom.overviewState.hidden = true;
    dom.partState.hidden = false;
    dom.partIndex.textContent = part.no + ' / 21';
    dom.partKicker.textContent = (DATA.categoriesEn[part.cat] || part.cat) + ' / ' + part.role.toUpperCase();
    dom.partName.textContent = part.name;
    dom.partEn.textContent = part.en;
    dom.partSummary.textContent = part.summary;
    dom.partDescription.textContent = part.description;
    dom.partSpecs.innerHTML = '';
    part.specs.forEach(function (spec) {
      const cell = document.createElement('div');
      cell.className = 'spec-cell';
      const label = document.createElement('span');
      label.textContent = spec[0];
      const value = document.createElement('b');
      value.textContent = spec[1];
      cell.appendChild(label);
      cell.appendChild(value);
      dom.partSpecs.appendChild(cell);
    });
    dom.detailPanel.style.setProperty('--part-accent', part.accent);
    renderSpecialInspection(part);
    dom.detailPanel.scrollTop = 0;
  }

  function hidePartDetails() {
    if (!dom.partState || !dom.overviewState) return;
    dom.partState.hidden = true;
    dom.overviewState.hidden = false;
    dom.detailPanel.scrollTop = 0;
  }

  /* ------------------------------------------------------------------ */
  /* Special inspectors: engine core and landing gear                    */
  /* ------------------------------------------------------------------ */
  function hideModulePanel() {
    if (!dom.modulePanel) return;
    dom.modulePanel.hidden = true;
    dom.moduleChips.innerHTML = '';
    dom.moduleTools.innerHTML = '';
    dom.moduleDesc.innerHTML = '';
    dom.moduleState.textContent = 'ALL';
  }

  function renderSpecialInspection(part) {
    hideModulePanel();
    if (!part) return;
    if (part.id === 'engine-l' || part.id === 'engine-r') {
      openEngineInspection(part);
    } else if (part.id === 'nose-gear' || part.id === 'gear-l' || part.id === 'gear-r') {
      openGearInspection(part);
    } else if (part.id === 'wing-l' || part.id === 'wing-r' || part.id === 'hstab-l' || part.id === 'hstab-r' || part.id === 'vtail') {
      openControlInspection(part);
    }
  }

  function closeSpecialInspection() {
    closeControlInspection();
    if (state.engineInspect) {
      const id = state.engineInspect.partId;
      const core = model && model.engineCores[id];
      if (core && core.fanCowl) {
        core.fanCowl.state.target = 0;
        core.fanCowl.state.open = 0;
        core.fanCowl.update(1);
      }
      applyEngineCowl(id, false);
      state.engineInspect = null;
    }
    if (state.gearInspect) {
      const details = model && model.gearDetails[state.gearInspect.partId];
      if (details) {
        details.update({ retract: 0, compression: 0, steer: state.noseSteer });
        if (details.doors) details.doors.visible = true;
        if (details.pin) details.pin.visible = false;
      }
      state.gearInspect = null;
    }
    state.stageLabels.forEach(function (item) { item.el.hidden = true; });
    hideModulePanel();
  }

  function moduleDescriptionHTML(module) {
    let html = '<b>' + module.en + '</b> ' + module.summary;
    if (module.specs && module.specs.length) {
      html += ' <span class="module-specs">' + module.specs.map(function (s) { return s[0] + ' ' + s[1]; }).join(' · ') + '</span>';
    }
    return html;
  }

  /* ---------------------------- engine ------------------------------ */
  function openEngineInspection(part) {
    const core = model && model.engineCores[part.id];
    if (!core) return;
    state.engineInspect = {
      partId: part.id,
      cutaway: false,
      stage: 'all',
      spinning: true,
      coreExplode: 0,
      coreExplodeTarget: 0,
      reverser: 0,
      reverserTarget: 0,
      fanCowl: 0,
      fanCowlTarget: 0,
      n1: 0,
      n2: 0,
      readout: null
    };
    dom.modulePanel.hidden = false;
    dom.moduleTitle.textContent = 'LEAP-1A / POWER CORE';
    dom.moduleChips.innerHTML = '';
    DATA.engineModules.forEach(function (module) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'module-chip';
      btn.dataset.stage = module.id;
      btn.innerHTML = '<span>' + module.name + '</span><small>' + module.en + '</small>';
      btn.addEventListener('click', function () { selectEngineStage(module.id, true); });
      dom.moduleChips.appendChild(btn);
    });

    dom.moduleTools.innerHTML = '';
    const cowlBtn = document.createElement('button');
    cowlBtn.type = 'button';
    cowlBtn.className = 'module-tool is-on';
    cowlBtn.dataset.engineAction = 'cowl';
    cowlBtn.textContent = '显示短舱 / COWL';
    cowlBtn.addEventListener('click', function () {
      if (!state.engineInspect) return;
      if (state.engineInspect.cutaway) {
        applyEngineCowl(state.engineInspect.partId, false);
        focusPartCamera(state.engineInspect.partId);
        /* 反推要看的是短舱侧面：切成 3/4 侧视，比默认的发动机正视更能看出套筒位移 */
        const side = state.engineInspect.partId === 'engine-l' ? -1 : 1;
        desired.theta = 1.30 * side;
        desired.phi = 1.30;
        desired.radius = 9.2;
      } else {
        applyEngineCowl(state.engineInspect.partId, true);
        selectEngineStage(state.engineInspect.stage, false);
        focusEngineCore(state.engineInspect.partId);
      }
      updateEngineToolLabels();
    });
    dom.moduleTools.appendChild(cowlBtn);

    /* 风扇整流罩：绕 12 点铰链外摆，露出风扇机匣、OGV 与附件齿轮箱。
       与剖视、反推互斥：开盖前先退出剖视并收起反推，避免两套外罩互相穿模。 */
    const fanCowlBtn = document.createElement('button');
    fanCowlBtn.type = 'button';
    fanCowlBtn.className = 'module-tool';
    fanCowlBtn.dataset.engineAction = 'fancowl';
    fanCowlBtn.textContent = '风扇整流罩 / FAN COWL';
    fanCowlBtn.addEventListener('click', function () {
      if (!state.engineInspect) return;
      const core = model.engineCores[state.engineInspect.partId];
      if (!core || !core.fanCowl) return;
      const opening = core.fanCowl.state.target < .5;
      if (opening) {
        if (state.engineInspect.cutaway) applyEngineCowl(state.engineInspect.partId, false);
        if (core.reverser) {
          core.reverser.target = 0;
          state.engineInspect.reverserTarget = 0;
        }
        focusFanCowl(state.engineInspect.partId);
      }
      core.fanCowl.state.target = opening ? 1 : 0;
      state.engineInspect.fanCowlTarget = core.fanCowl.state.target;
      updateEngineToolLabels();
    });
    dom.moduleTools.appendChild(fanCowlBtn);

    const spinBtn = document.createElement('button');
    spinBtn.type = 'button';
    spinBtn.className = 'module-tool is-on';
    spinBtn.dataset.engineAction = 'spool';
    spinBtn.textContent = '转子运行 / SPOOL';
    spinBtn.addEventListener('click', function () {
      if (!state.engineInspect) return;
      state.engineInspect.spinning = !state.engineInspect.spinning;
      updateEngineToolLabels();
    });
    dom.moduleTools.appendChild(spinBtn);

    const revBtn = document.createElement('button');
    revBtn.type = 'button';
    revBtn.className = 'module-tool';
    revBtn.dataset.engineAction = 'reverser';
    revBtn.textContent = '反推展开 / REVERSER';
    revBtn.addEventListener('click', function () {
      if (!state.engineInspect) return;
      const core = model.engineCores[state.engineInspect.partId];
      if (!core || !core.reverser) return;
      // Reverser is an external-cowl feature; leave cutaway when deploying it.
      if (state.engineInspect.cutaway) {
        applyEngineCowl(state.engineInspect.partId, false);
        focusPartCamera(state.engineInspect.partId);
        /* 反推要看的是短舱侧面：切成 3/4 侧视，比默认的发动机正视更能看出套筒位移 */
        const side = state.engineInspect.partId === 'engine-l' ? -1 : 1;
        desired.theta = 1.30 * side;
        desired.phi = 1.30;
        desired.radius = 9.2;
      }
      core.reverser.target = core.reverser.target > .5 ? 0 : 1;
      /* 反推展开前先合上整流罩，避免套筒与开着的门互相穿模 */
      if (core.reverser.target > .5 && core.fanCowl) {
        core.fanCowl.state.target = 0;
        state.engineInspect.fanCowlTarget = 0;
      }
      state.engineInspect.reverserTarget = core.reverser.target;
      updateEngineToolLabels();
    });
    dom.moduleTools.appendChild(revBtn);

    // core split slider: pulls the module stack apart along the axis
    const split = document.createElement('label');
    split.className = 'module-steer';
    split.innerHTML = '<span>核心拆分</span>';
    const splitInput = document.createElement('input');
    splitInput.type = 'range';
    splitInput.min = '0';
    splitInput.max = '100';
    splitInput.step = '1';
    splitInput.value = '0';
    splitInput.dataset.engineAction = 'split';
    const splitValue = document.createElement('b');
    splitValue.textContent = '0%';
    const paintSplit = function () {
      const v = Number(splitInput.value);
      splitInput.style.setProperty('--range-fill', v + '%');
      splitValue.textContent = v + '%';
    };
    paintSplit();
    splitInput.addEventListener('input', function () {
      if (!state.engineInspect) return;
      state.engineInspect.coreExplodeTarget = Number(splitInput.value) / 100;
      paintSplit();
    });
    split.appendChild(splitInput);
    split.appendChild(splitValue);
    dom.moduleTools.appendChild(split);

    // N1 / N2 readout
    const readout = document.createElement('div');
    readout.className = 'engine-readout';
    ['n1', 'n2'].forEach(function (key) {
      const row = document.createElement('div');
      row.className = 'readout-row';
      row.innerHTML = '<span>' + key.toUpperCase() + '</span><i><b data-needle="' + key + '"></b></i><em data-val="' + key + '">0%</em>';
      readout.appendChild(row);
    });
    dom.moduleTools.appendChild(readout);
    state.engineInspect.readout = {
      n1: readout.querySelector('[data-needle="n1"]'),
      n2: readout.querySelector('[data-needle="n2"]'),
      n1v: readout.querySelector('[data-val="n1"]'),
      n2v: readout.querySelector('[data-val="n2"]')
    };

    const note = document.createElement('span');
    note.className = 'module-note';
    note.textContent = 'CUTAWAY / CLICK A CORE MODULE IN 3D · 代表性级组';
    dom.moduleTools.appendChild(note);

    applyEngineCowl(part.id, true);
    selectEngineStage('all', false);
    focusEngineCore(part.id);
    updateEngineToolLabels();
    ensureStageLabels();
  }

  /* 打开整流罩的机位：略低于发动机、偏外侧，才能同时看到开着的门内侧和机匣 */
  function focusFanCowl(id) {
    const part = model && model.parts[id];
    if (!part) return;
    const box = new T.Box3().setFromObject(part.group);
    if (box.isEmpty()) return;
    const center = box.getCenter(new T.Vector3());
    const side = id === 'engine-l' ? -1 : 1;
    desired.target.set(center.x, center.y - .22, center.z - .55);
    desired.theta = side < 0 ? -.92 : .92;
    desired.phi = 1.66;
    desired.radius = 9.0;
  }

  function focusEngineCore(id) {
    const core = model && model.engineCores[id];
    if (!core) return;
    const center = new T.Vector3(0, 0, -1.35);
    core.group.localToWorld(center);
    const side = id === 'engine-l' ? -1 : 1;
    desired.target.copy(center);
    desired.theta = side < 0 ? -1.18 : 1.18;
    desired.phi = 1.20;
    desired.radius = 12.2;
  }

  function updateEngineToolLabels() {
    if (!state.engineInspect || !dom.moduleTools) return;
    const cowl = dom.moduleTools.querySelector('[data-engine-action="cowl"]');
    if (cowl) {
      cowl.textContent = state.engineInspect.cutaway ? '显示短舱 / COWL' : '剖视核心 / CUTAWAY';
      cowl.classList.toggle('is-on', state.engineInspect.cutaway);
    }
    const spool = dom.moduleTools.querySelector('[data-engine-action="spool"]');
    if (spool) {
      spool.textContent = state.engineInspect.spinning ? '转子运行 / SPOOL' : '转子静止 / HOLD';
      spool.classList.toggle('is-on', state.engineInspect.spinning);
    }
    const rev = dom.moduleTools.querySelector('[data-engine-action="reverser"]');
    if (rev) {
      const core = model && model.engineCores[state.engineInspect.partId];
      const deployed = core && core.reverser ? core.reverser.target > .5 : false;
      rev.textContent = deployed ? '反推收起 / STOW' : '反推展开 / REVERSER';
      rev.classList.toggle('is-on', deployed);
    }
    const fanCowl = dom.moduleTools.querySelector('[data-engine-action="fancowl"]');
    if (fanCowl) {
      const core = model && model.engineCores[state.engineInspect.partId];
      const opened = core && core.fanCowl ? core.fanCowl.state.target > .5 : false;
      fanCowl.textContent = opened ? '关闭整流罩 / CLOSE COWL' : '风扇整流罩 / FAN COWL';
      fanCowl.classList.toggle('is-on', opened);
    }
    if (dom.moduleState) dom.moduleState.textContent = state.engineInspect.cutaway ? (state.engineInspect.stage || 'all').toUpperCase() : 'COWL';
  }

  function applyEngineCowl(id, on) {
    const core = model && model.engineCores[id];
    if (!core) return;
    core.outerMeshes.forEach(function (mesh) {
      if (!mesh.userData.engineBase) {
        mesh.userData.engineBase = {
          transparent: mesh.material.transparent,
          opacity: mesh.material.opacity,
          depthWrite: mesh.material.depthWrite,
          castShadow: mesh.castShadow
        };
      }
      const mat = mesh.material;
      if (!mat) return;
      if (on) {
        mat.transparent = true;
        mat.opacity = mesh.userData.engineGhost == null ? .1 : mesh.userData.engineGhost;
        mat.depthWrite = false;
        mesh.castShadow = false;
      } else {
        const base = mesh.userData.engineBase;
        mat.transparent = base.transparent;
        mat.opacity = base.opacity;
        mat.depthWrite = base.depthWrite;
        mesh.castShadow = base.castShadow;
      }
      mat.needsUpdate = true;
    });
    core.group.visible = on;
    if (!on) {
      core.focusRing.visible = false;
      core.fan.visible = true;
      resetCorePose(core);
    } else if (state.engineInspect) {
      if (core.reverser) core.reverser.target = 0;
      /* 剖视要露出内部，整流罩必须先合上，否则开着的门会挂在半空 */
      if (core.fanCowl) {
        core.fanCowl.state.target = 0;
        state.engineInspect.fanCowlTarget = 0;
      }
      const stage = state.engineInspect.stage;
      Object.keys(core.modules).forEach(function (key) {
        core.modules[key].visible = stage === 'all' || stage === key;
      });
      core.focusRing.visible = stage !== 'all';
    }
    if (state.engineInspect) state.engineInspect.cutaway = on;
    updateEngineToolLabels();
    updateStageLabels();
  }

  function resetCorePose(core) {
    if (!core) return;
    Object.keys(core.modules).forEach(function (key) {
      core.modules[key].position.z = 0;
    });
    core.casings.forEach(function (c) { c.rotation.z = 0; });
    if (state.engineInspect) {
      state.engineInspect.coreExplode = 0;
      state.engineInspect.coreExplodeTarget = 0;
      state.engineInspect.reverser = 0;
      state.engineInspect.reverserTarget = 0;
      if (core.reverser) {
        core.reverser.target = 0;
        core.reverser.open = 0;
        core.reverser.sleeve.position.z = core.reverser.baseZ;
        core.reverser.cascade.visible = false;
        if (core.reverser.update) core.reverser.update(0);
      }
      if (core.fanCowl) {
        core.fanCowl.state.target = 0;
        core.fanCowl.state.open = 0;
        core.fanCowl.update(1);
        state.engineInspect.fanCowl = 0;
        state.engineInspect.fanCowlTarget = 0;
      }
      const splitInput = dom.moduleTools && dom.moduleTools.querySelector('[data-engine-action="split"]');
      if (splitInput) {
        splitInput.value = '0';
        splitInput.style.setProperty('--range-fill', '0%');
        const b = splitInput.parentNode.querySelector('b');
        if (b) b.textContent = '0%';
      }
    }
  }

  function selectEngineStage(stageId, focusCamera) {
    const eng = state.engineInspect;
    if (!eng) return;
    if (!eng.cutaway) applyEngineCowl(eng.partId, true);
    const core = model.engineCores[eng.partId];
    const module = DATA.engineModules.find(function (m) { return m.id === stageId; });
    if (!core || !module) return;
    eng.stage = stageId;
    Object.keys(core.modules).forEach(function (key) {
      core.modules[key].visible = stageId === 'all' || stageId === key;
    });
    core.fan.visible = stageId === 'all' || stageId === 'fan';
    const showRing = stageId !== 'all' && stageId !== 'fan';
    core.focusRing.visible = showRing;
    if (showRing) {
      core.focusRing.position.z = module.z + (core.modules[stageId] ? core.modules[stageId].position.z : 0);
      core.focusRing.scale.setScalar(clamp((module.radius || .9) / .92, .34, 1.5));
    }
    Array.prototype.forEach.call(dom.moduleChips.children, function (btn) {
      btn.classList.toggle('is-active', btn.dataset.stage === stageId);
    });
    dom.moduleState.textContent = module.en.split(' / ')[0];
    dom.moduleDesc.innerHTML = moduleDescriptionHTML(module);
    updateEngineToolLabels();
    updateStageLabels();
    if (focusCamera !== false) {
      if (stageId === 'all') {
        focusEngineCore(eng.partId);
      } else if (stageId === 'fan') {
        focusPartCamera(eng.partId);
      } else {
        const group = core.modules[stageId];
        if (group) {
          const box = new T.Box3().setFromObject(group);
          if (!box.isEmpty()) {
            const center = box.getCenter(new T.Vector3());
            const size = box.getSize(new T.Vector3());
            const side = eng.partId === 'engine-l' ? -1 : 1;
            desired.target.copy(center);
            desired.theta = side < 0 ? -1.34 : 1.34;
            desired.phi = 1.27;
            desired.radius = clamp(Math.max(size.x, size.y, size.z) * 1.8 + 1.7, 3.2, 8.5);
          }
        }
      }
    }
  }

  function updateEngineStage(dt) {
    const eng = state.engineInspect;
    if (!eng) return;
    const core = model && model.engineCores[eng.partId];
    if (!core) return;
    const damp = 1 - Math.exp(-dt * 4.2);
    eng.coreExplode += (eng.coreExplodeTarget - eng.coreExplode) * damp;
    Object.keys(core.modules).forEach(function (id) {
      const offset = (core.explodeZ[id] || 0) * eng.coreExplode;
      core.modules[id].position.z = offset;
    });
    const spin = eng.cutaway && eng.spinning;
    eng.n1 += ((spin ? 74 : 0) - eng.n1) * damp;
    eng.n2 += ((spin ? 92 : 0) - eng.n2) * damp;
    const rev = core.reverser;
    if (rev) {
      rev.open += (rev.target - rev.open) * damp;
      rev.sleeve.position.z = rev.baseZ - rev.open * (rev.travel || .54);
      rev.cascade.visible = rev.open > .035;
      rev.cascade.rotation.z = rev.open * .12;
      if (rev.update) rev.update(dt);   // 折流门 + 反推气流
      if (state.engineInspect) state.engineInspect.reverser = rev.open;
    }
    if (core.fanCowl) {
      /* 反推展开时整流罩必须先合上：套筒往后走会穿过开着的门 */
      if (rev && rev.open > .01 && core.fanCowl.state.open > .01) {
        core.fanCowl.state.target = 0;
        eng.fanCowlTarget = 0;
      }
      core.fanCowl.update(dt);
      eng.fanCowl = core.fanCowl.state.open;
      if (core.fanCowl.state.target > .5 && rev && rev.target > .5) rev.target = 0;
    }
    if (eng.cutaway) {
      const factor = eng.n1 / 74;
      if (factor > .02) {
        core.rotors.forEach(function (rotor) {
          rotor.group.rotation.z += dt * (rotor.spool === 'hp' ? 8.6 : 3.7) * factor;
        });
      }
      const local = camera.position.clone();
      core.group.worldToLocal(local);
      const az = Math.atan2(local.y, local.x);
      core.casings.forEach(function (c) { c.rotation.z = az - Math.PI; });
      if (eng.stage !== 'all' && core.focusRing.visible) {
        const module = DATA.engineModules.find(function (m) { return m.id === eng.stage; });
        if (module) core.focusRing.position.z = module.z + (core.modules[eng.stage] ? core.modules[eng.stage].position.z : 0);
      }
    }
    if (eng.readout) {
      const n1 = Math.round(eng.n1);
      const n2 = Math.round(eng.n2);
      eng.readout.n1.style.width = n1 + '%';
      eng.readout.n2.style.width = n2 + '%';
      eng.readout.n1v.textContent = n1 + '%';
      eng.readout.n2v.textContent = n2 + '%';
    }
  }

  /* ----------------------------- gear ------------------------------- */
  function openGearInspection(part) {
    const profile = part.id === 'nose-gear' ? DATA.gearModules.nose : DATA.gearModules.main;
    const details = model && model.gearDetails[part.id];
    if (!details || !profile) return;
    state.gearInspect = {
      partId: part.id,
      profile: profile,
      component: 'all',
      compression: 0,
      compressionTarget: 0,
      retract: 0,
      retractTarget: 0,
      statusEl: null,
      pinBtn: null
    };
    dom.modulePanel.hidden = false;
    dom.moduleTitle.textContent = (part.id === 'nose-gear' ? 'NOSE GEAR / STEERING' : 'MAIN GEAR / GROUND LOCK');
    dom.moduleChips.innerHTML = '';
    profile.forEach(function (module) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'module-chip' + (module.id === 'all' ? ' is-active' : '');
      btn.dataset.component = module.id;
      btn.innerHTML = '<span>' + module.name + '</span><small>' + module.en + '</small>';
      btn.addEventListener('click', function () { selectGearComponent(module.id, true); });
      dom.moduleChips.appendChild(btn);
    });

    dom.moduleTools.innerHTML = '';

    // shock strut travel
    const comp = document.createElement('label');
    comp.className = 'module-steer';
    comp.innerHTML = '<span>压缩行程</span>';
    const compInput = document.createElement('input');
    compInput.type = 'range';
    compInput.min = '0';
    compInput.max = '100';
    compInput.step = '1';
    compInput.value = '0';
    const compValue = document.createElement('b');
    compValue.textContent = '0%';
    const paintComp = function () {
      const v = Number(compInput.value);
      compInput.style.setProperty('--range-fill', v + '%');
      compValue.textContent = v + '%';
    };
    paintComp();
    compInput.addEventListener('input', function () {
      if (!state.gearInspect) return;
      state.gearInspect.compressionTarget = Number(compInput.value) / 100;
      paintComp();
    });
    comp.appendChild(compInput);
    comp.appendChild(compValue);
    dom.moduleTools.appendChild(comp);

    if (part.id === 'nose-gear') {
      const steer = document.createElement('label');
      steer.className = 'module-steer';
      steer.innerHTML = '<span>前轮转弯</span>';
      const input = document.createElement('input');
      input.type = 'range';
      input.min = '-30';
      input.max = '30';
      input.step = '1';
      input.value = String(state.noseSteer);
      const value = document.createElement('b');
      const paint = function () {
        const v = Number(input.value);
        input.style.setProperty('--range-fill', ((v + 30) / 60 * 100) + '%');
        value.textContent = (v > 0 ? '+' : '') + v + '°';
      };
      paint();
      input.addEventListener('input', function () {
        state.noseSteer = Number(input.value);
        paint();
      });
      steer.appendChild(input);
      steer.appendChild(value);
      dom.moduleTools.appendChild(steer);
    }

    const cycleBtn = document.createElement('button');
    cycleBtn.type = 'button';
    cycleBtn.className = 'module-tool';
    cycleBtn.dataset.gearAction = 'cycle';
    cycleBtn.textContent = '起落架收放 / GEAR CYCLE';
    cycleBtn.addEventListener('click', cycleGear);
    dom.moduleTools.appendChild(cycleBtn);

    if (details.doors) {
      details.doors.visible = false;
      const doorBtn = document.createElement('button');
      doorBtn.type = 'button';
      doorBtn.className = 'module-tool';
      doorBtn.textContent = '显示舱门 / DOORS';
      doorBtn.addEventListener('click', function () {
        details.doors.visible = !details.doors.visible;
        doorBtn.textContent = details.doors.visible ? '隐藏舱门 / DOORS' : '显示舱门 / DOORS';
        doorBtn.classList.toggle('is-on', details.doors.visible);
      });
      dom.moduleTools.appendChild(doorBtn);
    }

    const pinBtn = document.createElement('button');
    pinBtn.type = 'button';
    pinBtn.className = 'module-tool';
    pinBtn.addEventListener('click', function () {
      const inserted = state.safetyPins[part.id] !== false;
      const next = !inserted;
      state.safetyPins[part.id] = next;
      details.pin.visible = next;
      pinBtn.classList.toggle('is-on', !next);
      pinBtn.textContent = next ? '拔出保险销 / PULL PIN' : '插入保险销 / INSERT PIN';
      toast(next ? '保险销已插入 <b>·</b> 地面锁定状态' : '保险销已拔出 <b>·</b> 可执行收放演示');
    });
    pinBtn.textContent = state.safetyPins[part.id] !== false ? '拔出保险销 / PULL PIN' : '插入保险销 / INSERT PIN';
    pinBtn.classList.toggle('is-on', state.safetyPins[part.id] === false);
    details.pin.visible = state.safetyPins[part.id] !== false;
    dom.moduleTools.appendChild(pinBtn);
    state.gearInspect.pinBtn = pinBtn;

    const status = document.createElement('div');
    status.className = 'gear-status';
    status.innerHTML = '<span>DOWNLOCK <b></b></span><em>SHOCK <i></i></em>';
    dom.moduleTools.appendChild(status);
    state.gearInspect.statusEl = status;

    const note = document.createElement('span');
    note.className = 'module-note';
    note.textContent = 'MECHANISM DEMO / 压缩、转向、收放均为视觉推演';
    dom.moduleTools.appendChild(note);

    if (part.id === 'nose-gear' && details.steerPivot) {
      details.steerPivot.rotation.y = state.noseSteer * DEG;
    }
    dom.moduleState.textContent = 'ALL';
    dom.moduleDesc.innerHTML = moduleDescriptionHTML(profile[0]);
    updateGearStatus();
  }

  function cycleGear() {
    const gear = state.gearInspect;
    if (!gear) return;
    const details = model.gearDetails[gear.partId];
    if (!details) return;
    if (hydSolve().green < .2) {
      toast('GREEN 液压压力不足 <b>·</b> 先恢复 Green 回路再执行收放');
      return;
    }
    if (gear.retractTarget < .5 && state.safetyPins[gear.partId] !== false) {
      toast('保险销仍插入 <b>·</b> 请先拔出保险销再执行收放');
      if (gear.pinBtn) {
        gear.pinBtn.classList.add('is-warn');
        window.setTimeout(function () { if (gear.pinBtn) gear.pinBtn.classList.remove('is-warn'); }, 900);
      }
      return;
    }
    const up = gear.retractTarget < .5;
    gear.doorForced = true;
    gear.retractTarget = up ? 1 : 0;
    if (up) gear.compressionTarget = 0;
    const btn = dom.moduleTools.querySelector('[data-gear-action="cycle"]');
    if (btn) {
      btn.textContent = up ? '收起起落架 / RETRACT' : '放下起落架 / EXTEND';
      btn.classList.add('is-on');
      window.setTimeout(function () { if (btn) btn.classList.toggle('is-on', gear.retractTarget > .5); }, 1200);
    }
    toast(up ? '起落架收起中 <b>·</b> 舱门联动' : '起落架放下中 <b>·</b> 下位锁待锁定');
  }

  function updateGearMechanism(dt) {
    const gear = state.gearInspect;
    if (!gear) return;
    const details = model && model.gearDetails[gear.partId];
    if (!details) return;
    const damp = 1 - Math.exp(-dt * 3.4);
    gear.compression += (gear.compressionTarget - gear.compression) * damp;
    gear.retract += (gear.retractTarget - gear.retract) * damp;
    details.update({
      retract: gear.retract,
      compression: gear.compression,
      steer: gear.partId === 'nose-gear' ? state.noseSteer : 0
    });
    /* 舱门常显：放下时张开、收起过程中关门、收起后与蒙皮齐平 */
    if (details.doors) details.doors.visible = true;
    if (details.pin) {
      details.pin.visible = gear.retract < .02 && state.safetyPins[gear.partId] !== false;
    }
    updateGearStatus();
  }

  function updateGearStatus() {
    const gear = state.gearInspect;
    if (!gear || !gear.statusEl) return;
    const st = gear.statusEl;
    const lock = st.querySelector('b');
    const shock = st.querySelector('i');
    let label = 'DOWN & LOCKED';
    let cls = '';
    if (gear.retract > .96) {
      label = 'UP / LOCKED';
      cls = 'is-up';
    } else if (gear.retract > .03) {
      label = 'IN TRANSIT';
      cls = 'is-transit';
    }
    st.classList.toggle('is-transit', cls === 'is-transit');
    st.classList.toggle('is-up', cls === 'is-up');
    if (lock.textContent !== label) lock.textContent = label;
    shock.style.width = Math.round(gear.compression * 100) + '%';
  }

  function selectGearComponent(componentId, focusCamera) {
    const gear = state.gearInspect;
    if (!gear) return;
    const details = model.gearDetails[gear.partId];
    const module = gear.profile.find(function (m) { return m.id === componentId; });
    if (!details || !module) return;
    gear.component = componentId;
    Array.prototype.forEach.call(dom.moduleChips.children, function (btn) {
      btn.classList.toggle('is-active', btn.dataset.component === componentId);
    });
    dom.moduleState.textContent = module.en.split(' / ')[0];
    dom.moduleDesc.innerHTML = moduleDescriptionHTML(module);
    refreshPartGlow();
    applyGearComponentGlow(componentId);
    if (focusCamera !== false) {
      if (componentId === 'all') {
        focusPartCamera(gear.partId);
      } else {
        const box = gearComponentBox(details, componentId);
        if (!box.isEmpty()) {
          const center = box.getCenter(new T.Vector3());
          const size = box.getSize(new T.Vector3());
          desired.target.copy(center);
          desired.target.y = clamp(center.y, .25, 5.5);
          desired.theta = gear.partId === 'gear-l' ? -2.86 : gear.partId === 'gear-r' ? 2.86 : 2.35;
          desired.phi = 1.46;
          desired.radius = clamp(Math.max(size.x, size.y, size.z) * 2.8 + 3.2, 3.8, 12);
        }
      }
    }
  }

  function gearComponentBox(details, componentId) {
    const box = new T.Box3();
    (details.parts[componentId] || []).forEach(function (mesh) {
      box.expandByObject(mesh);
    });
    return box;
  }

  function applyGearComponentGlow(componentId) {
    const gear = state.gearInspect;
    if (!gear || componentId === 'all') return;
    const details = model.gearDetails[gear.partId];
    if (!details) return;
    (details.parts[componentId] || []).forEach(function (obj) {
      if (!obj.isMesh && !obj.isInstancedMesh) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach(function (mat) {
        if (!mat || !mat.emissive) return;
        mat.emissive.copy(new T.Color('#8ce8f2'));
        mat.emissiveIntensity = .28;
      });
    });
  }

  /* ------------------------------------------------------------------ */
  /* Flight controls                                                     */
  /* ------------------------------------------------------------------ */
  const FC_CHIPS = [
    {
      id: 'all', name: '全部控制面', en: 'ALL SURFACES',
      summary: '机翼后缘的副翼与内外襟翼、翼面上方的三块扰流板、平尾后缘的升降舵与垂尾后缘的方向舵，都建成了绕各自铰链轴独立偏转的活动面。'
    },
    {
      id: 'aileron', name: '副翼', en: 'AILERON', kinds: ['aileron'],
      summary: '位于外侧后缘，左右差动偏转产生滚转力矩。滚转滑杆向右时右副翼上偏、左副翼下偏。', specs: [['位置', '外侧后缘'], ['偏转', '±22°']]
    },
    {
      id: 'slat', name: '前缘缝翼', en: 'SLATS', kinds: ['slat'],
      summary: '机翼前缘 5 段缝翼同步下偏 27° 并沿滑轨前伸 140 mm。缝翼离开主翼前缘后形成 SLAT GAP，让下表面气流加速贴附上表面，是大迎角下推迟失速的主要手段。',
      specs: [['段数', '每侧 5 段'], ['偏转', '0–27°'], ['前伸', '140 mm']]
    },
    {
      id: 'flap', name: 'Fowler 襟翼', en: 'FOWLER FLAPS', kinds: ['flap'],
      summary: '内侧与外侧两段后缘襟翼按 Fowler 轨迹运动：先沿三条滑轨后退 460 mm 打开缝隙，再下偏至 35°。后退增大弦长与升力面积，缝隙让上表面气流从下表面补充能量，升力系数比单纯铰链襟翼高得多。',
      specs: [['段数', '内 / 外各一段'], ['后退', '460 mm'], ['偏转', '0–35°'], ['滑轨', '每侧 3 条']]
    },
    {
      id: 'spoiler', name: '扰流板', en: 'SPOILERS', kinds: ['spoiler'],
      summary: '翼面上方三块扰流板绕前缘铰接抬起，破坏升力并增加阻力；滚转时大偏转一侧会多伸出一块。', specs: [['数量', '每侧 3 块'], ['偏转', '0–45°']]
    },
    {
      id: 'elevator', name: '升降舵', en: 'ELEVATOR', kinds: ['elevator'],
      summary: '水平尾翼后缘的升降舵同步偏转，改变俯仰力矩；平尾本体仍保持可调配平角。', specs: [['形式', '后缘升降舵'], ['偏转', '±25°']]
    },
    {
      id: 'rudder', name: '方向舵', en: 'RUDDER', kinds: ['rudder'],
      summary: '垂尾后缘的方向舵绕近似垂直的铰链轴偏转，控制航向；垂尾本体已在铰链线处切开。', specs: [['形式', '单块方向舵'], ['偏转', '±25°']]
    }
  ];

  /* Rear-quarter camera per part: the trailing edge is what this inspector is about. */
  const FC_CAMERA = {
    'wing-r': { theta: 2.52, phi: 1.22, radius: 21, target: [9.6, 3.95, -8.0] },
    'wing-l': { theta: -2.52, phi: 1.22, radius: 21, target: [-9.6, 3.95, -8.0] },
    'hstab-r': { theta: 2.7, phi: 1.38, radius: 10.5, target: [4.0, 6.3, -17.5] },
    'hstab-l': { theta: -2.7, phi: 1.38, radius: 10.5, target: [-4.0, 6.3, -17.5] },
    'vtail': { theta: 2.86, phi: 1.4, radius: 15, target: [0, 8.8, -16.8] }
  };

  function focusControlView(partId) {
    const cam = FC_CAMERA[partId];
    if (!cam) {
      focusPartCamera(partId);
      return;
    }
    desired.theta = cam.theta;
    desired.phi = cam.phi;
    desired.radius = cam.radius;
    desired.target.set(cam.target[0], cam.target[1], cam.target[2]);
  }

  const FC_PRESETS = {
    cruise: { aileron: 0, elevator: 0, rudder: 0, flap: 0, slat: 0, spoiler: 0 },
    takeoff: { aileron: 0, elevator: -.12, rudder: 0, flap: .42, slat: 1, spoiler: 0 },
    landing: { aileron: 0, elevator: -.06, rudder: 0, flap: 1, slat: 1, spoiler: .32 }
  };

  const FC_SWEEP = [
    ['滚转 右', { aileron: 1 }, .65], ['滚转 左', { aileron: -1 }, .65], ['滚转 回中', { aileron: 0 }, .3],
    ['俯仰 上', { elevator: 1 }, .65], ['俯仰 下', { elevator: -1 }, .65], ['俯仰 回中', { elevator: 0 }, .3],
    ['偏航 右', { rudder: 1 }, .65], ['偏航 左', { rudder: -1 }, .65], ['偏航 回中', { rudder: 0 }, .3],
    ['缝翼 伸出', { slat: 1 }, .6], ['襟翼 1', { flap: .42, slat: 1 }, .7], ['襟翼 2', { flap: 1, slat: 1 }, .8],
    ['增升 收上', { flap: 0, slat: 0 }, .8],
    ['扰流板 展开', { spoiler: 1 }, .6], ['扰流板 收回', { spoiler: 0 }, .6]
  ];

  /* Fowler 襟翼与缝翼的行程常数（与 model.js 的 SLAT 常量对应） */
  const FLAP_TRAVEL = .46;   // 襟翼沿滑轨后退量（m）
  const SLAT_REACH = .14;    // 缝翼前伸量（m）

  /* ------------------------------------------------------------------ */
  /* 驾驶舱显示器：PFD / ND / ECAM                                        */
  /* ------------------------------------------------------------------ */
  /* 六块屏的内容全部在 canvas 上画，12 Hz 重绘。为什么不是每帧：
     一块 320×214 的画布重绘 + 上传纹理约 0.4 ms，六块就是 2.4 ms，
     60 fps 下吃掉 14% 的帧预算，而屏上内容最快的变化（姿态）在
     12 Hz 下已经看不出跳。 */
  const DISPLAY_TICK = 1 / 12;
  let displayClock = 0;

  const DPY = {
    sky: '#2f7cc0', ground: '#7a4d24',
    ink: '#eef4f7', dim: 'rgba(238,244,247,.62)',
    panel: 'rgba(12,18,22,.88)',
    green: '#41d97e', magenta: '#ff53d6', amber: '#ffb02e',
    cyan: '#4fd6ee', red: '#ff5b4d', white: '#f4f8fa'
  };

  /* 飞行状态 → 屏上读数。速度从 m/s 转节，N1 由 spool 推。 */
  function displayData() {
    const f = state.flight || {};
    const flying = !!f.active;
    /* 自由飞行：姿态从 FBW 闭环读真实值，不再由副翼输入映射或 sin 漂移 */
    const free = flying && f.mode === 'free' && state.fbw && state.fbw.state;
    const fbwR = free ? FBW.readout(state.fbw.state) : null;
    /* 发动机读数必须跟电源面板上的"运行/关车"一致：两发都关了还显示
       N1 33.2、EGT 460，那这条"关车 → 失压 → RAT"的链子就断在屏上了。 */
    const engAny = !!(state.electrical.eng.left || state.electrical.eng.right);
    const spool = flying ? f.spool : (engAny ? .18 : 0);
    const running = spool > .004;
    const spd = free ? fbwR.speed : (flying ? f.speed * 1.94384 : 0);
    const out = {
      flying: flying,
      free: free,
      spd: spd,
      alt: flying ? f.alt : 0,
      pitch: free ? fbwR.pitch : (flying ? (f.pitch || 0) : 0),
      /* 演示里没有真的横侧动力学，坡度由副翼输入映射 —— 副翼满偏约 16°，
         再加一点缓慢的漂移，屏上的地平仪就不会像钉死一样。
         自由飞行模式则读 FBW 的真实坡度（含松杆自动回平）。 */
      roll: free ? fbwR.roll : clamp(state.controls.aileron * -16 + (flying ? Math.sin((f.t || 0) * .4) * 1.4 : 0), -33, 33),
      hdg: free ? fbwR.heading : ((state.noseSteer || 0) * 6 + 360) % 360,
      n1: running ? 19 + spool * 79 : 0,
      egt: running ? 372 + spool * 486 : 15,
      ff: running ? 340 + spool * 2450 : 0,
      flap: flying ? f.flap : state.controls.flap,
      gear: flying ? f.gear : 0,
      spool: spool,
      /* FBW 法则与过载，FMA 与备忘录用 */
      law: free ? fbwR.law : null,
      nz: free ? fbwR.nz : 1.0,
      alphaFloor: free ? fbwR.alphaFloor : false,
      eng: { left: !!state.electrical.eng.left, right: !!state.electrical.eng.right }
    };
    /* 屏上的系统页必须读真实的解算值，不能画一张静态图 ——
       否则"关掉右发 → 蓝系统归零 → RAT 展开 → 蓝系统回升"这条因果链
       在驾驶舱里一点都看不见，整个第二层的意义就没了。 */
    out.hyd = hydSolve();
    out.elec = elecSolve();
    out.rat = state.rat ? state.rat.deploy : 0;
    out.pump = {
      green: !!(state.hydraulic.eng.left && state.electrical.eng.left),
      blue: !!(state.hydraulic.eng.right && state.electrical.eng.right),
      yellow: !!(state.hydraulic.elecPump &&
        (state.electrical.eng.left || state.electrical.eng.right ||
          state.electrical.apu || state.electrical.bat.one || state.electrical.bat.two)),
      ptu: !!state.hydraulic.ptu
    };
    /* 调试/演示用：不启动飞行也能把姿态摆到某个值，单看 PFD/ND 是否正确。
       A320_DEBUG.state.displayOverride = { pitch: 12, roll: -8, ... } */
    if (state.displayOverride) {
      Object.keys(state.displayOverride).forEach(function (k) { out[k] = state.displayOverride[k]; });
    }
    return out;
  }

  /* 通用竖向带：中间是当前值，上下滚动出邻近刻度 */
  function drawTape(ctx, x, y, w, h, value, step, fmt, align) {
    ctx.fillStyle = DPY.panel;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(120,140,150,.55)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + .5, y + .5, w - 1, h - 1);

    const pxPer = h / (step * 7);
    const cy = y + h * .5;

    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';

    const first = Math.ceil((value - step * 3.4) / step) * step;
    for (let v = first; v <= value + step * 3.4; v += step) {
      const py = cy - (v - value) * pxPer;
      if (py < y - 6 || py > y + h + 6) continue;
      const dist = Math.abs(v - value) / step;
      const alpha = dist < .6 ? 1 : (dist < 2 ? .72 : .42);
      ctx.fillStyle = 'rgba(238,244,247,' + alpha + ')';
      ctx.fillRect(x + w - 9, py, 9, 1);
      if (dist < 2.6) ctx.fillText(fmt(v), x + w * .5 - 3, py);
    }
    ctx.restore();

    /* 当前值：黑底白框，压在带的中间 */
    const label = fmt(value);
    ctx.font = 'bold 15px ui-monospace, SFMono-Regular, Menlo, monospace';
    const tw = ctx.measureText(label).width + 10;
    const bx = align === 'left' ? x + w - tw - 2 : x + 2;
    ctx.fillStyle = '#05090c';
    ctx.fillRect(bx, cy - 10, tw, 20);
    ctx.strokeStyle = DPY.ink;
    ctx.lineWidth = 1.4;
    ctx.strokeRect(bx + .5, cy - 9.5, tw - 1, 19);
    ctx.fillStyle = DPY.white;
    ctx.textAlign = 'center';
    ctx.fillText(label, bx + tw * .5, cy);
  }

  function drawPFD(rec, d) {
    const ctx = rec.ctx, W = rec.w, H = rec.h;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, W, H);

    const cx = W * .505, cy = H * .505;
    const R = Math.min(H * .43, W * .30);

    /* ---- 姿态球 ---- */
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, TAU);
    ctx.clip();

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-d.roll * DEG);
    const pxDeg = R / 19;
    ctx.translate(0, d.pitch * pxDeg);

    ctx.fillStyle = DPY.sky;
    ctx.fillRect(-R * 2.4, -R * 3.2, R * 4.8, R * 3.2);
    ctx.fillStyle = DPY.ground;
    ctx.fillRect(-R * 2.4, 0, R * 4.8, R * 3.2);

    ctx.strokeStyle = DPY.ink;
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(-R * 2.4, 0);
    ctx.lineTo(R * 2.4, 0);
    ctx.stroke();

    /* 俯仰刻度：5° 短、10° 长并标数字 */
    ctx.lineWidth = 1;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '9px ui-monospace, monospace';
    for (let a = -25; a <= 25; a += 5) {
      if (!a) continue;
      const py = -a * pxDeg;
      if (Math.abs(py) > R * 1.5) continue;
      const big = Math.abs(a) % 10 === 0;
      const tw = big ? R * .26 : R * .13;
      ctx.strokeStyle = 'rgba(240,246,250,.82)';
      ctx.beginPath();
      ctx.moveTo(-tw, py);
      ctx.lineTo(tw, py);
      ctx.stroke();
      if (big) {
        ctx.fillStyle = 'rgba(240,246,250,.92)';
        ctx.fillText(String(Math.abs(a)), -tw - 11, py);
        ctx.fillText(String(Math.abs(a)), tw + 11, py);
      }
    }
    ctx.restore();

    /* ---- 滚转刻度（固定在球上，不随姿态转） ---- */
    ctx.strokeStyle = 'rgba(240,246,250,.9)';
    ctx.lineWidth = 1.5;
    for (let a = -60; a <= 60; a += 10) {
      const rad = (a - 90) * DEG;
      const long = a % 30 === 0;
      const r0 = R * (long ? .86 : .91);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(rad) * r0, cy + Math.sin(rad) * r0);
      ctx.lineTo(cx + Math.cos(rad) * R * .98, cy + Math.sin(rad) * R * .98);
      ctx.stroke();
    }
    /* 坡度指针：倒三角，跟着 roll 走 */
    const bank = (-d.roll - 90) * DEG;
    ctx.save();
    ctx.translate(cx + Math.cos(bank) * R * .80, cy + Math.sin(bank) * R * .80);
    ctx.rotate(bank + Math.PI * .5);
    ctx.fillStyle = DPY.white;
    ctx.beginPath();
    ctx.moveTo(0, -5);
    ctx.lineTo(5, 3);
    ctx.lineTo(-5, 3);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.restore();

    /* ---- 飞机符号：黑芯黄边，这是空客的"侧杆飞机"标志 ---- */
    ctx.strokeStyle = '#0a0e11';
    ctx.lineWidth = 4.4;
    ctx.beginPath();
    ctx.moveTo(cx - R * .46, cy);
    ctx.lineTo(cx - R * .14, cy);
    ctx.lineTo(cx - R * .14, cy + R * .10);
    ctx.moveTo(cx + R * .46, cy);
    ctx.lineTo(cx + R * .14, cy);
    ctx.lineTo(cx + R * .14, cy + R * .10);
    ctx.stroke();
    ctx.strokeStyle = '#ffd23a';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#ffd23a';
    ctx.fillRect(cx - 1.6, cy - 1.6, 3.2, 3.2);

    /* ---- 速度带 / 高度带 ---- */
    const tw = W * .125, th = R * 1.52;
    drawTape(ctx, cx - R - tw - 6, cy - th * .5, tw, th, d.spd, 10, function (v) { return String(Math.max(0, Math.round(v / 10) * 10)); }, 'right');
    drawTape(ctx, cx + R + 6, cy - th * .5, tw, th, d.alt, 100, function (v) { return String(Math.round(v)); }, 'left');

    /* ---- 顶部 FMA：自动飞行的模式行 ---- */
    ctx.fillStyle = DPY.panel;
    ctx.fillRect(W * .18, 4, W * .64, 15);
    ctx.font = '9px ui-monospace, monospace';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    /* 自由飞行时 FMA 显示电传飞控法则（A320 的招牌），
       并在迎角保护触发时亮出 ALPHA FLOOR */
    const fma = d.free
      ? [d.law === 'DIRECT' ? 'DIRECT LAW' : (d.law === 'ALTERNATE' ? 'ALTN LAW' : 'NORMAL LAW'), d.alphaFloor ? 'A.FLOOR' : 'MAN PITCH', 'FREE FLY']
      : (d.flying
        ? ['SPEED', 'CLB', 'NAV']
        : ['- - -', '- - -', '- - -']);
    fma.forEach(function (t, i) {
      let col = d.flying ? DPY.green : 'rgba(120,140,150,.7)';
      if (d.free && i === 1 && d.alphaFloor) col = DPY.amber;
      ctx.fillStyle = col;
      ctx.fillText(t, W * (.28 + i * .22), 11.5);
    });

    /* ---- 底部：航向与襟翼状态 ---- */
    ctx.font = '9px ui-monospace, monospace';
    ctx.fillStyle = DPY.dim;
    ctx.textAlign = 'left';
    ctx.fillText('HDG ' + String(Math.round(d.hdg)).padStart(3, '0'), W * .18, H - 9);
    ctx.textAlign = 'right';
    ctx.fillStyle = d.gear > .5 ? DPY.green : DPY.dim;
    ctx.fillText(d.gear > .5 ? 'GEAR DOWN' : 'GEAR UP', W * .82, H - 9);
  }

  function drawND(rec, d) {
    const ctx = rec.ctx, W = rec.w, H = rec.h;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, W, H);

    const cx = W * .5, cy = H * .54;
    const R = Math.min(H * .40, W * .30);

    /* 罗盘：外圈刻度 + 每 30° 方位数字 */
    ctx.strokeStyle = 'rgba(200,220,230,.55)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, TAU);
    ctx.stroke();

    ctx.font = '9px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let a = 0; a < 360; a += 10) {
      const rad = (a - 90) * DEG;
      const long = a % 30 === 0;
      ctx.strokeStyle = long ? 'rgba(220,235,242,.8)' : 'rgba(200,220,230,.35)';
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(rad) * R, cy + Math.sin(rad) * R);
      ctx.lineTo(cx + Math.cos(rad) * R * (long ? .86 : .93), cy + Math.sin(rad) * R * (long ? .86 : .93));
      ctx.stroke();
      if (long) {
        const lbl = a === 0 ? 'N' : a === 90 ? 'E' : a === 180 ? 'S' : a === 270 ? 'W' : String(a / 10);
        ctx.fillStyle = 'rgba(226,240,246,.9)';
        ctx.fillText(lbl, cx + Math.cos(rad) * R * .74, cy + Math.sin(rad) * R * .74);
      }
    }

    /* 距离环 */
    ctx.strokeStyle = 'rgba(120,200,220,.22)';
    [.42, .68].forEach(function (f) {
      ctx.beginPath();
      ctx.arc(cx, cy, R * f, 0, TAU);
      ctx.stroke();
    });

    /* 航向线 + 航路点：让 ND 不是一张空罗盘 */
    ctx.strokeStyle = DPY.magenta;
    ctx.lineWidth = 1.6;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx, cy - R * .92);
    ctx.stroke();
    ctx.setLineDash([]);
    [[-0.42, -.52], [.38, -.66], [.06, -.86]].forEach(function (p) {
      ctx.fillStyle = DPY.cyan;
      ctx.beginPath();
      ctx.moveTo(cx + p[0] * R, cy + p[1] * R - 4);
      ctx.lineTo(cx + p[0] * R + 4, cy + p[1] * R + 4);
      ctx.lineTo(cx + p[0] * R - 4, cy + p[1] * R + 4);
      ctx.closePath();
      ctx.fill();
    });

    /* 本机符号：白色小飞机，机头朝上 */
    ctx.fillStyle = DPY.white;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 9);
    ctx.lineTo(cx + 3, cy - 1);
    ctx.lineTo(cx + 11, cy + 2);
    ctx.lineTo(cx + 11, cy + 5);
    ctx.lineTo(cx + 3, cy + 4);
    ctx.lineTo(cx + 2, cy + 9);
    ctx.lineTo(cx - 2, cy + 9);
    ctx.lineTo(cx - 3, cy + 4);
    ctx.lineTo(cx - 11, cy + 5);
    ctx.lineTo(cx - 11, cy + 2);
    ctx.lineTo(cx - 4, cy - 1);
    ctx.closePath();
    ctx.fill();

    /* 顶部/底部读数 */
    ctx.font = '9px ui-monospace, monospace';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = DPY.green;
    ctx.textAlign = 'left';
    ctx.fillText('GS ' + String(Math.round(d.spd)), 8, 11);
    ctx.textAlign = 'right';
    ctx.fillStyle = DPY.cyan;
    ctx.fillText('TAS ' + String(Math.round(d.spd * 1.02)), W - 8, 11);
    ctx.textAlign = 'center';
    ctx.fillStyle = DPY.dim;
    ctx.fillText('HDG ' + String(Math.round(d.hdg)).padStart(3, '0') + '   RNG 20', W * .5, H - 10);
  }

  /* ECAM 左：发动机/警告显示。上半两台发动机的 N1 竖条，下半备忘录。 */
  function drawEcamEngine(rec, d) {
    const ctx = rec.ctx, W = rec.w, H = rec.h;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, W, H);

    ctx.font = 'bold 10px ui-monospace, monospace';
    ctx.fillStyle = DPY.white;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText('ENG', 8, 12);

    const half = H * .52;
    [0, 1].forEach(function (i) {
      const on = i === 0 ? d.eng.left : d.eng.right;
      const val = on ? d.n1 : 0;
      const x0 = W * (.14 + i * .38);
      const barW = W * .16;
      const barH = half - 30;
      const y0 = 26;

      ctx.fillStyle = 'rgba(80,100,110,.28)';
      ctx.fillRect(x0, y0, barW, barH);

      const frac = clamp((val - 19) / 100, 0, 1);
      if (frac > 0) {
        ctx.fillStyle = frac > .92 ? DPY.amber : DPY.green;
        ctx.fillRect(x0, y0 + barH * (1 - frac), barW, barH * frac);
      }

      /* 刻度 */
      ctx.strokeStyle = 'rgba(220,235,242,.4)';
      ctx.lineWidth = 1;
      [.5, 1].forEach(function (g) {
        ctx.beginPath();
        ctx.moveTo(x0, y0 + barH * (1 - g));
        ctx.lineTo(x0 + barW, y0 + barH * (1 - g));
        ctx.stroke();
      });

      /* 关车的发动机：数字位显示琥珀色 XX —— 真机就是这么标的，
         比显示一个 0 更明确"这台没在转" */
      ctx.font = 'bold 12px ui-monospace, monospace';
      ctx.textAlign = 'center';
      if (on) {
        ctx.fillStyle = DPY.green;
        ctx.fillText(val.toFixed(1), x0 + barW * .5, y0 + barH + 12);
      } else {
        ctx.fillStyle = DPY.amber;
        ctx.fillText('XX', x0 + barW * .5, y0 + barH + 12);
      }
      ctx.fillStyle = DPY.dim;
      ctx.font = '8px ui-monospace, monospace';
      ctx.fillText(i ? 'N1 2' : 'N1 1', x0 + barW * .5, y0 - 8);
    });

    /* 下半：备忘录。真机是绿字列表，这里跟着构型走。
       液压/电源的异常排在最上面并且是琥珀色 —— 这一屏是飞行员第一眼要看的地方，
       "关掉右发"这件事必须在左屏就能读出来，而不是只能看右屏的 HYD 页。 */
    const memo = [];
    if (d.hyd.blue < .1) memo.push({ t: 'HYD BLUE LO PR', w: 1 });
    else if (d.hyd.blue < .9) memo.push({ t: d.rat > .55 ? 'HYD BLUE RAT' : 'HYD BLUE PTU', w: 1 });
    if (d.hyd.green < .1) memo.push({ t: 'HYD GREEN LO PR', w: 1 });
    else if (d.hyd.green < .9) memo.push({ t: 'HYD GREEN PTU', w: 1 });
    if (d.hyd.yellow < .1) memo.push({ t: 'HYD YELLOW LO PR', w: 1 });
    if (d.rat > .55) memo.push({ t: 'RAT OUT', w: 0 });
    if (d.elec.ratGen && !d.elec.ac1) memo.push({ t: 'EMER GEN ON RAT', w: 1 });
    else if (d.elec.black) memo.push({ t: 'ELEC EMER CONFIG', w: 1 });
    else if (d.elec.onBattery) memo.push({ t: 'ON BATTERY', w: 1 });
    if (d.gear < .5) memo.push({ t: 'GEAR UP', w: 0 });
    if (d.flap > .1) memo.push({ t: 'FLAPS ' + (d.flap > .8 ? 'FULL' : d.flap > .4 ? '2' : '1'), w: 0 });
    if (d.spool < .3) memo.push({ t: 'AUTO BRK LO', w: 0 });
    memo.push({ t: 'CABIN READY', w: 0 });
    ctx.textAlign = 'left';
    ctx.font = '9px ui-monospace, monospace';
    memo.slice(0, 5).forEach(function (m, i) {
      ctx.fillStyle = m.w ? DPY.amber : (i < 2 ? DPY.green : DPY.dim);
      ctx.fillText(m.t, 10, half + 17 + i * 12);
    });
  }

  /* ECAM 右：系统页。这里画 HYD —— 绿/蓝/黄三套系统的压力圈，
     这是 A320 与 737 最大的系统差别之一（三套独立液压，不是两套）。 */
  function drawEcamSystem(rec, d) {
    const ctx = rec.ctx, W = rec.w, H = rec.h;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, W, H);

    ctx.font = 'bold 10px ui-monospace, monospace';
    ctx.fillStyle = DPY.white;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText('HYD', 8, 12);
    ctx.textAlign = 'right';
    ctx.fillStyle = DPY.dim;
    ctx.fillText('3000 PSI', W - 8, 12);

    const sys = [
      { name: 'GREEN', color: '#41d97e', src: 'ENG 1', p: d.hyd.green },
      { name: 'BLUE', color: '#4fa8ee', src: 'ENG 2', p: d.hyd.blue },
      { name: 'YELLOW', color: '#ffd23a', src: 'ELEC', p: d.hyd.yellow }
    ];
    const cx = W * .21;
    sys.forEach(function (s, i) {
      const cy = 40 + i * (H - 56) / 3;
      const live = s.p > .1;
      const lo = s.p > .1 && s.p < .9;

      /* 表盘底圈：低压时整体转暗，一眼就能分出"有压/没压" */
      ctx.strokeStyle = live ? 'rgba(200,220,230,.34)' : 'rgba(140,160,170,.18)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(cx, cy, 13, 0, TAU);
      ctx.stroke();

      /* 刻度：7:30 → 1:30，共 180°。0 PSI 在左下，3000 PSI 在右上 */
      ctx.strokeStyle = live ? 'rgba(200,220,230,.30)' : 'rgba(140,160,170,.14)';
      ctx.lineWidth = 1;
      for (let k = 0; k <= 4; k++) {
        const a = (135 + k * 50) * DEG;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * 10.5, cy + Math.sin(a) * 10.5);
        ctx.lineTo(cx + Math.cos(a) * 13, cy + Math.sin(a) * 13);
        ctx.stroke();
      }

      /* 指针：角度随实际压力连续变化，不是二值开关 */
      const a = (135 + clamp(s.p, 0, 1) * 200) * DEG;
      ctx.strokeStyle = live ? s.color : 'rgba(150,168,178,.55)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(cx - Math.cos(a) * 2.5, cy - Math.sin(a) * 2.5);
      ctx.lineTo(cx + Math.cos(a) * 11, cy + Math.sin(a) * 11);
      ctx.stroke();
      ctx.fillStyle = live ? s.color : 'rgba(150,168,178,.55)';
      ctx.beginPath();
      ctx.arc(cx, cy, 1.7, 0, TAU);
      ctx.fill();

      ctx.font = '8px ui-monospace, monospace';
      ctx.textAlign = 'left';
      ctx.fillStyle = live ? s.color : 'rgba(150,168,178,.6)';
      ctx.fillText(s.name, cx + 19, cy - 6);
      ctx.fillStyle = DPY.dim;
      ctx.fillText(s.src, cx + 19, cy + 4);
      /* 压力数字：正常绿、降级琥珀、失压显示 LO PR */
      ctx.fillStyle = !live ? DPY.amber : (lo ? DPY.amber : DPY.green);
      ctx.fillText(!live ? 'LO PR' : Math.round(3000 * s.p) + ' PSI', cx + 19, cy + 15);
    });

    /* 右侧：泵与 PTU 的真实开关状态，关掉哪一个这里立刻变色 */
    const rows = [
      ['PUMP 1', d.pump.green],
      ['PUMP 2', d.pump.blue],
      ['ELEC P', d.pump.yellow],
      ['PTU', d.pump.ptu]
    ];
    ctx.font = '8px ui-monospace, monospace';
    rows.forEach(function (r, i) {
      const y = 40 + i * 17;
      ctx.fillStyle = DPY.dim;
      ctx.textAlign = 'left';
      ctx.fillText(r[0], W * .62, y);
      ctx.fillStyle = r[1] ? DPY.green : DPY.amber;
      ctx.textAlign = 'right';
      ctx.fillText(r[1] ? 'ON' : 'OFF', W - 8, y);
    });

    /* 底部一行：RAT 是这条链的最后一环，展开/收起必须写在屏上 */
    const deployed = d.rat > .55;
    ctx.textAlign = 'left';
    ctx.font = '8px ui-monospace, monospace';
    ctx.fillStyle = DPY.dim;
    ctx.fillText('RAT', 8, H - 10);
    ctx.fillStyle = deployed ? DPY.green : DPY.dim;
    ctx.fillText(deployed ? 'OUT' : 'STOWED', 34, H - 10);
    ctx.fillStyle = DPY.dim;
    ctx.textAlign = 'right';
    ctx.fillText(d.rat > .02 && !deployed ? 'IN TRANSIT' : 'APU ' + (d.elec.apuGen ? 'ON' : 'OFF'), W - 8, H - 10);
  }

  function updateDisplays(dt) {
    if (!model || !model.displays || !model.displays.length) return;
    displayClock += dt;
    if (displayClock < DISPLAY_TICK) return;
    displayClock = 0;
    const d = displayData();
    model.displays.forEach(function (rec) {
      try {
        if (rec.kind === 'pfd') drawPFD(rec, d);
        else if (rec.kind === 'nd') drawND(rec, d);
        else if (rec.kind === 'ecam-e') drawEcamEngine(rec, d);
        else if (rec.kind === 'ecam-s') drawEcamSystem(rec, d);
        rec.tex.needsUpdate = true;
      } catch (err) { /* 单块屏画挂不影响其他屏 */ }
    });
  }

  function applyFlightControls() {
    if (!model || !model.controls) return;
    const c = state.controls;
    /* 自由飞行模式下，副翼/升降舵/方向舵的偏度由 FBW 法则算出，
       不再直接等于侧杆输入。这是「输入 → 法则 → 舵面」的关键一环。 */
    const fbwOut = (state.fbw && state.fbw.state && state.fbw.free)
      ? FBW.readout(state.fbw.state).surfaces
      : null;
    model.controls.forEach(function (entry) {
      let deg = 0;
      if (entry.kind === 'flap') {
        deg = c.flap * 35;
        /* Fowler：先沿滑轨后退，后下偏 —— 后退量走 t^1.35，下偏走 t，形成真实开缝 */
        if (entry.slideDir) {
          entry.hinge.position.copy(entry.slideDir)
            .multiplyScalar(Math.pow(c.flap, 1.35) * FLAP_TRAVEL);
        }
      } else if (entry.kind === 'slat') {
        deg = c.slat * entry.max;
        /* 缝翼：后缘铰链下偏 27° + 沿弦向前伸，两者同步推进 */
        if (entry.slideDir) {
          entry.hinge.position.copy(entry.slideDir)
            .multiplyScalar(-SLAT_REACH * c.slat);
        }
      } else if (entry.kind === 'spoiler') {
        if (fbwOut) {
          /* FBW 输出的扰流板已经是横滚辅助偏度，按侧分配 */
          deg = fbwOut.dSpoiler * (entry.side === 'right' ? 1 : 1);
        } else {
          deg = c.spoiler * 40;
          if (Math.abs(c.aileron) > .35) {
            const outboard = c.aileron > 0 ? 'right' : 'left';
            if (entry.side === outboard) deg += Math.abs(c.aileron) * 15;
          }
        }
      } else if (entry.kind === 'aileron') {
        /* FBW 的 dAileron 已带左右符号（正=右压杆），这里按侧取反以匹配
           现有铰链的 sign 约定：右副翼与左副翼反向偏转 */
        deg = fbwOut ? (entry.side === 'right' ? -fbwOut.dAileron : fbwOut.dAileron) : (entry.side === 'right' ? -c.aileron : c.aileron) * 22;
      } else if (entry.kind === 'elevator') {
        deg = fbwOut ? fbwOut.dElevator : -c.elevator * 25;
      } else if (entry.kind === 'rudder') {
        deg = fbwOut ? fbwOut.dRudder : c.rudder * 25;
      }
      entry.hinge.rotation.x = entry.sign * deg * DEG;
    });
  }

  /* ------------------------------------------------------------------ */
  /* FBW 自由飞行：闭环驱动整机                                         */
  /* ------------------------------------------------------------------ */
  /* 侧杆输入直接喂给 FBW 法则，法则算出舵面、舵面产生气动力矩、力矩改变
     姿态、姿态又反馈回法则。飞行演示（TAKEOFF_KEYS）是「播放录像」，
     自由飞行是「真的在飞」。 */
  function startFreeFlight() {
    if (!window.FBW) return;
    stopFlight(true);   // 停掉关键帧演示，两者互斥
    if (!state.fbw.state) state.fbw.state = FBW.createState();
    FBW.init(state.fbw.state, { speed: 120, theta: 2.5 * DEG });
    state.fbw.free = true;
    state.flight.active = true;
    state.flight.mode = 'free';
    state.flight.phase = 'free';
    state.flight.hold = false;
    state.flight.t = 0;
    state.flight.gear = 1;     // 空中：起落架收起
    state.flight.spool = .86;  // 巡航推力
    state.flight.alt = 0;      // 自由飞行不跟踪 alt，由姿态积分决定
    state.controls.flap = 0; state.controls.slat = 0; state.controls.spoiler = 0;
    state.controls.flapT = 0; state.controls.slatT = 0; state.controls.spoilerT = 0;
    /* 把 flightRig 摆到空中巡航位置，随姿态闭环更新 */
    if (flightRig) {
      flightRig.position.set(0, 40, FLIGHT_PIVOT_Z);
      flightRig.rotation.set(0, 0, 0);
    }
    toast('自由飞行 <b>·</b> 电传飞控接管（拉杆抬头 / 压杆滚转 / 蹬舵偏航）');
  }

  function stopFreeFlight(silent) {
    if (!state.fbw.free) return;
    state.fbw.free = false;
    state.flight.active = false;
    state.flight.mode = 'idle';
    state.flight.phase = 'idle';
    /* 复位飞行姿态，回到地面/展厅视角 */
    if (flightRig) {
      flightRig.position.set(0, 0, FLIGHT_PIVOT_Z);
      flightRig.rotation.set(0, 0, 0);
    }
    /* 舵面回中 */
    ['aileron', 'elevator', 'rudder', 'flap', 'slat', 'spoiler'].forEach(function (key) {
      state.controls[key] = 0; state.controls[key + 'T'] = 0;
    });
    if (!silent) toast('自由飞行已结束');
  }

  function toggleFreeFlight() {
    if (state.fbw.free) { stopFreeFlight(); return; }
    if (state.flight.active && state.flight.mode !== 'free') stopFlight(true);
    startFreeFlight();
  }

  function stepFreeFlight(dt) {
    if (!state.fbw.free || !state.fbw.state || !window.FBW) return;
    const s = state.fbw.state;
    /* 侧杆输入 → FBW（飞行中用 controls 的当前值；面板上的滑杆就是侧杆） */
    FBW.step(s, {
      aileron: state.controls.aileron,
      elevator: state.controls.elevator,
      rudder: state.controls.rudder,
      speed: 120
    }, dt);

    const r = FBW.readout(s);
    /* 把 FBW 的姿态写回 flightRig：俯仰 + 滚转 + 航向。
       three 的约定（与飞行演示一致）：机头朝 +z，抬头 = 绕 x 轴负旋转，
       所以 pitch 取负号；滚转 = 绕 z 轴（体轴前向），右滚 = 负 z 旋转。
       欧拉顺序 YXZ：先航向(y) 再俯仰(x) 再滚转(z)，符合机体轴。 */
    if (flightRig) {
      flightRig.rotation.set(-r.pitch * DEG, r.heading * DEG, -r.roll * DEG, 'YXZ');
      /* 简化：自由飞行不追踪真实爬升率，只在俯仰时轻微升降，让画面有反馈 */
      const climbRate = Math.sin(r.pitch * DEG) * 12;   // 约 12 m/s @ 抬头
      flightRig.position.y = clamp(flightRig.position.y + climbRate * dt, 2, 400);
    }

    /* 同步到 state.flight 供 displayData / HUD 读取 */
    state.flight.pitch = r.pitch;
    state.flight.speed = r.speed / 1.94384;   // kt → m/s
    state.flight.alt = flightRig ? flightRig.position.y : state.flight.alt;
    state.flight.spool = .86;

    /* 起落架：空中收起（自由飞行默认巡航，轮子收进机腹） */
    if (model && model.gearDetails) {
      Object.keys(model.gearDetails).forEach(function (id) {
        model.gearDetails[id].update({ retract: 1, compression: 0, steer: 0 });
      });
    }

    /* 风扇转速跟着空速 */
    if (model && model.fans) {
      model.fans.forEach(function (fan) { fan.rotation.z += dt * (1.4 + .86 * 15); });
    }
  }

  function setControlTargets(obj, sync, keepSweep) {
    const c = state.controls;
    Object.keys(obj).forEach(function (key) {
      c[key + 'T'] = obj[key];
      if (sync) c[key] = obj[key];
    });
    if (!keepSweep) c.sweep = null;
  }

  function updateFlightControls(dt) {
    const c = state.controls;
    /* 飞行演示也要驱动操纵面，但没有打开控制面板（c.open 只在面板打开时为 true） */
    if (!c.open && !(state.flight && state.flight.active)) return;
    if (c.sweep) {
      const phase = FC_SWEEP[c.sweep.index];
      c.sweep.time += dt;
      if (c.sweep.time >= phase[2]) {
        c.sweep.time = 0;
        c.sweep.index += 1;
        if (c.sweep.index >= FC_SWEEP.length) {
          c.sweep = null;
          setControlTargets(FC_PRESETS.cruise);
          state.controls.sweepLabel = '';
          if (state.controls.sweepBtn) state.controls.sweepBtn.classList.remove('is-on');
        } else {
          setControlTargets(FC_SWEEP[c.sweep.index][1], false, true);
          state.controls.sweepLabel = FC_SWEEP[c.sweep.index][0];
        }
      }
    }
    const k = 1 - Math.exp(-dt * 7.5);
    ['aileron', 'elevator', 'rudder', 'flap', 'slat', 'spoiler'].forEach(function (key) {
      c[key] += (c[key + 'T'] - c[key]) * k;
    });
    applyFlightControls();
    updateControlReadout();
  }

  function updateControlReadout() {
    const c = state.controls;
    if (!c.readout) return;
    const a = c.aileron * 22, e = -c.elevator * 25, r = c.rudder * 25;
    const f = c.flap * 35, s = c.spoiler * 40, sl = c.slat * 27;
    const fmt = function (v, unit) {
      const n = Math.abs(v) < .05 ? 0 : v;
      return (n > 0 ? '+' : '') + n.toFixed(1) + (unit || '');
    };
    c.readout.innerHTML =
      '<span>ROLL <b>' + fmt(-a) + '° / ' + fmt(a) + '°</b></span>' +
      '<span>PITCH ' + fmt(e) + '° · YAW ' + fmt(r) + '°</span>' +
      '<span>SLAT ' + sl.toFixed(0) + '° · FLAP ' + f.toFixed(0) + '° · SPD ' + s.toFixed(0) + '°</span>' +
      (c.sweep ? '<span class="is-live">CHECK · ' + c.sweepLabel + '</span>' : '');
  }

  function controlChipFocus(chipId) {
    if (!model || !model.controls) return;
    const chip = FC_CHIPS.filter(function (c) { return c.id === chipId; })[0];
    state.controls.focus = chipId;
    dom.moduleState.textContent = chip ? chip.en.split(' ')[0] : 'ALL';
    dom.moduleDesc.innerHTML = moduleDescriptionHTML(chip || FC_CHIPS[0]);
    if (!chip || chip.id === 'all') {
      focusControlView(state.controls.partId);
      return;
    }
    const box = new T.Box3();
    let found = false;
    model.controls.forEach(function (entry) {
      if (chip.kinds.indexOf(entry.kind) < 0) return;
      entry.mesh.updateWorldMatrix(true, true);
      box.expandByObject(entry.mesh);
      found = true;
    });
    if (!found) return;
    const centre = box.getCenter(new T.Vector3());
    const size = box.getSize(new T.Vector3());
    const radius = clamp(Math.max(size.x, size.y, size.z) * 1.9 + 2.4, 4, 26);
    desired.target.copy(centre);
    desired.radius = radius;
    desired.phi = 1.24;
  }

  function openControlInspection(part) {
    if (!model || !model.controls || !model.controls.length) return;
    const c = state.controls;
    c.open = true;
    c.partId = part.id;
    c.focus = 'all';
    dom.modulePanel.hidden = false;
    dom.moduleTitle.textContent = part.id === 'vtail' ? 'RUDDER / FLIGHT CONTROL'
      : (part.id.indexOf('hstab') === 0 ? 'ELEVATOR / FLIGHT CONTROL' : 'WING / FLIGHT CONTROL');
    dom.moduleChips.innerHTML = '';
    FC_CHIPS.forEach(function (chip) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'module-chip' + (chip.id === 'all' ? ' is-active' : '');
      btn.dataset.surface = chip.id;
      btn.innerHTML = '<span>' + chip.name + '</span><small>' + chip.en + '</small>';
      btn.addEventListener('click', function () {
        dom.moduleChips.querySelectorAll('.module-chip').forEach(function (b) { b.classList.remove('is-active'); });
        btn.classList.add('is-active');
        controlChipFocus(chip.id);
      });
      dom.moduleChips.appendChild(btn);
    });

    dom.moduleTools.innerHTML = '';
    const sliders = {};
    const addSlider = function (key, label, min, max, step, fmt, targetKey) {
      const wrap = document.createElement('label');
      wrap.className = 'module-steer fc-slider';
      wrap.innerHTML = '<span>' + label + '</span>';
      const input = document.createElement('input');
      input.type = 'range';
      input.min = String(min);
      input.max = String(max);
      input.step = String(step);
      input.value = String(c[key]);
      const value = document.createElement('b');
      const paint = function () {
        const v = Number(input.value);
        input.style.setProperty('--range-fill', ((v - min) / (max - min) * 100) + '%');
        value.textContent = fmt(v);
      };
      paint();
      input.addEventListener('input', function () {
        const v = Number(input.value);
        setControlTargets((function () { const o = {}; o[targetKey || key] = v; return o; })());
        paint();
      });
      wrap.appendChild(input);
      wrap.appendChild(value);
      dom.moduleTools.appendChild(wrap);
      sliders[key] = { input: input, paint: paint };
      return wrap;
    };

    addSlider('aileron', '滚转 ROLL', -1, 1, .01, function (v) { return (v > 0 ? '+' : '') + v.toFixed(2); });
    addSlider('elevator', '俯仰 PITCH', -1, 1, .01, function (v) { return (v > 0 ? '+' : '') + v.toFixed(2); });
    addSlider('rudder', '偏航 YAW', -1, 1, .01, function (v) { return (v > 0 ? '+' : '') + v.toFixed(2); });
    addSlider('slat', '缝翼 SLAT', 0, 1, .01, function (v) { return (v * 27).toFixed(0) + '°'; });
    addSlider('flap', '襟翼 FLAP', 0, 1, .01, function (v) { return (v * 35).toFixed(0) + '°'; });
    addSlider('spoiler', '扰流板 SPD', 0, 1, .01, function (v) { return (v * 40).toFixed(0) + '°'; });

    const presetRow = document.createElement('div');
    presetRow.className = 'module-tools';
    presetRow.style.marginTop = '0';
    [['巡航 CRUISE', 'cruise'], ['起飞 TAKEOFF', 'takeoff'], ['着陆 LANDING', 'landing']].forEach(function (item) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'module-tool';
      btn.dataset.preset = item[1];
      btn.textContent = item[0];
      btn.addEventListener('click', function () {
        setControlTargets(FC_PRESETS[item[1]], true);
        Object.keys(sliders).forEach(function (key) {
          sliders[key].input.value = String(state.controls[key]);
          sliders[key].paint();
        });
        toast('构型 <b>·</b> ' + item[0]);
      });
      presetRow.appendChild(btn);
    });
    dom.moduleTools.appendChild(presetRow);

    const checkBtn = document.createElement('button');
    checkBtn.type = 'button';
    checkBtn.className = 'module-tool';
    checkBtn.dataset.fcAction = 'sweep';
    checkBtn.textContent = '控制自检 / CONTROL CHECK';
    checkBtn.addEventListener('click', function () {
      if (state.controls.sweep) {
        state.controls.sweep = null;
        state.controls.sweepLabel = '';
        checkBtn.classList.remove('is-on');
        return;
      }
      setControlTargets(FC_SWEEP[0][1], false, true);
      state.controls.sweep = { index: 0, time: 0 };
      state.controls.sweepLabel = FC_SWEEP[0][0];
      checkBtn.classList.add('is-on');
      state.controls.sweepBtn = checkBtn;
    });
    state.controls.sweepBtn = checkBtn;
    dom.moduleTools.appendChild(checkBtn);

    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'module-tool';
    resetBtn.textContent = '全部回中 / NEUTRAL';
    resetBtn.addEventListener('click', function () {
      setControlTargets(FC_PRESETS.cruise, true);
      Object.keys(sliders).forEach(function (key) {
        sliders[key].input.value = '0';
        sliders[key].paint();
      });
    });
    dom.moduleTools.appendChild(resetBtn);

    const edgeBtn = document.createElement('button');
    edgeBtn.type = 'button';
    edgeBtn.className = 'module-tool';
    edgeBtn.dataset.fcAction = 'edge';
    edgeBtn.textContent = '后缘视角 / TRAILING EDGE';
    edgeBtn.addEventListener('click', function () {
      dom.moduleChips.querySelectorAll('.module-chip').forEach(function (b, i) {
        b.classList.toggle('is-active', i === 0);
      });
      controlChipFocus('all');
      toast('机位 <b>·</b> 后缘视角');
    });
    dom.moduleTools.appendChild(edgeBtn);

    const readout = document.createElement('div');
    readout.className = 'fc-readout gear-status';
    dom.moduleTools.appendChild(readout);
    c.readout = readout;
    c.sliders = sliders;

    controlChipFocus('all');
    applyFlightControls();
    updateControlReadout();
  }

  function closeControlInspection() {
    if (!state.controls.open) return;
    state.controls.open = false;
    state.controls.sweep = null;
    state.controls.readout = null;
    state.controls.sliders = null;
    if (state.controls.sweepBtn) state.controls.sweepBtn.classList.remove('is-on');
    state.controls.sweepBtn = null;
    setControlTargets(FC_PRESETS.cruise, true);
    applyFlightControls();
  }

  /* ------------------------------------------------------------------ */
  /* Electrical system: schematic + state machine                        */
  /* ------------------------------------------------------------------ */
  const ELEC_NODES = [
    { id: 'gen1', label: 'GEN 1', sub: '115V', x: 8, y: 26 },
    { id: 'gen2', label: 'GEN 2', sub: '115V', x: 8, y: 74 },
    { id: 'apugen', label: 'APU GEN', sub: '115V', x: 8, y: 122 },
    { id: 'bat1', label: 'BAT 1', sub: '28V', x: 8, y: 176 },
    { id: 'bat2', label: 'BAT 2', sub: '28V', x: 8, y: 212 },
    { id: 'ac1', label: 'AC BUS 1', sub: '115V 400Hz', x: 126, y: 26 },
    { id: 'ac2', label: 'AC BUS 2', sub: '115V 400Hz', x: 126, y: 74 },
    { id: 'tru1', label: 'TRU 1', sub: 'AC/DC', x: 126, y: 118 },
    { id: 'tru2', label: 'TRU 2', sub: 'AC/DC', x: 126, y: 150 },
    { id: 'dc1', label: 'DC BUS 1', sub: '28V', x: 126, y: 186 },
    { id: 'dc2', label: 'DC BUS 2', sub: '28V', x: 126, y: 214 },
    { id: 'ess', label: 'ESS DC', sub: '28V', x: 126, y: 242 }
  ];

  function elecSolve() {
    const e = state.electrical;
    const gen1 = e.eng.left && e.gen.left;
    const gen2 = e.eng.right && e.gen.right;
    const apuGen = e.apu && e.gen.apu;
    let ac1 = gen1 || apuGen || (e.busTie && gen2);
    let ac2 = gen2 || apuGen || (e.busTie && gen1);
    if (e.busTie) {
      const any = ac1 || ac2;
      ac1 = any;
      ac2 = any;
    }
    const tru1 = ac1;
    const tru2 = ac2;
    let dc1 = tru1 || e.bat.one;
    let dc2 = tru2 || e.bat.two;
    if (e.busTie) {
      const any = dc1 || dc2;
      dc1 = any;
      dc2 = any;
    }
    /* RAT 除了吹动蓝系统液压泵，轴上还带一台应急发电机（CSM/G）：
       它只喂应急汇流条，绝不上主 AC 汇流条 —— 所以 RAT 展开了
       ac1/ac2 仍然是死的，仪表却不会全黑。这是"最后一道"的真正含义。 */
    const ratGen = !!(state.rat && state.rat.deploy > .55);
    const ess = dc1 || dc2 || ratGen;
    const onBattery = !ac1 && !ac2 && (e.bat.one || e.bat.two);
    const black = !ac1 && !ac2 && !ess;
    return {
      gen1: gen1, gen2: gen2, apuGen: apuGen, ratGen: ratGen,
      ac1: ac1, ac2: ac2, tru1: tru1, tru2: tru2,
      dc1: dc1, dc2: dc2, ess: ess, onBattery: onBattery, black: black
    };
  }

  function buildElecDiagram() {
    if (!dom.elecDiagram) return;
    const NS = 'http://www.w3.org/2000/svg';
    const svg = dom.elecDiagram;
    svg.innerHTML = '';
    const mk = function (tag, attrs) {
      const el = document.createElementNS(NS, tag);
      Object.keys(attrs).forEach(function (k) { el.setAttribute(k, attrs[k]); });
      return el;
    };
    const nodePos = {};
    ELEC_NODES.forEach(function (n) { nodePos[n.id] = n; });

    const wires = [
      ['gen1', 'ac1'], ['gen2', 'ac2'], ['apugen', 'ac1'],
      ['ac1', 'ac2', 'tie'], ['ac1', 'tru1'], ['ac2', 'tru2'],
      ['tru1', 'dc1'], ['tru2', 'dc2'],
      ['bat1', 'dc1'], ['bat2', 'dc2'],
      ['dc1', 'ess'], ['dc2', 'ess']
    ];
    wires.forEach(function (w, i) {
      const a = nodePos[w[0]];
      const b = nodePos[w[1]];
      if (!a || !b) return;
      let d;
      if (a.x === b.x) {
        d = 'M' + (a.x + 56) + ' ' + (a.y + 9) + ' L' + (b.x + 56) + ' ' + (b.y + 9);
      } else if (b.x > a.x) {
        const mx = a.x + 56;
        d = 'M' + mx + ' ' + (a.y + 9) + ' L' + (b.x) + ' ' + (b.y + 9);
      } else {
        d = 'M' + (a.x + 56) + ' ' + (a.y + 9) + ' L' + b.x + ' ' + (b.y + 9);
      }
      const path = mk('path', { d: d, class: 'elec-wire', 'data-wire': i });
      if (w[2] === 'tie') path.setAttribute('stroke-dasharray', '3 3');
      svg.appendChild(path);
    });
    ELEC_NODES.forEach(function (n) {
      const g = mk('g', { class: 'elec-node', 'data-node': n.id });
      g.appendChild(mk('rect', { x: n.x, y: n.y, width: 56, height: 18, rx: 2 }));
      g.appendChild(mk('circle', { cx: n.x + 5, cy: n.y + 9, r: 2, class: 'elec-dot' }));
      const t = mk('text', { x: n.x + 11, y: n.y + 7.5 });
      t.textContent = n.label;
      g.appendChild(t);
      const s = mk('text', { x: n.x + 11, y: n.y + 14.5, class: 'elec-sub' });
      s.textContent = n.sub;
      g.appendChild(s);
      svg.appendChild(g);
    });
    dom.elecDiagram._nodes = nodePos;
  }

  function elecToggleButton(id, label, sub, on) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'elec-switch' + (on ? ' is-on' : '');
    btn.dataset.elec = id;
    btn.innerHTML = '<span>' + label + '</span><small>' + sub + '</small>';
    return btn;
  }

  function buildElecSwitches() {
    if (!dom.elecSwitches) return;
    const e = state.electrical;
    dom.elecSwitches.innerHTML = '';
    const mkBtn = function (id, label, sub, on, handler) {
      const btn = elecToggleButton(id, label, sub, on);
      btn.addEventListener('click', handler);
      dom.elecSwitches.appendChild(btn);
      return btn;
    };
    mkBtn('engL', 'ENG 1', 'RUNNING', e.eng.left, function () {
      e.eng.left = !e.eng.left;
      renderElectrical();
    });
    mkBtn('engR', 'ENG 2', 'RUNNING', e.eng.right, function () {
      e.eng.right = !e.eng.right;
      renderElectrical();
    });
    mkBtn('apu', 'APU', 'AVAILABLE', e.apu, function () {
      e.apu = !e.apu;
      renderElectrical();
    });
    mkBtn('bat1', 'BAT 1', '28V', e.bat.one, function () {
      e.bat.one = !e.bat.one;
      renderElectrical();
    });
    mkBtn('bat2', 'BAT 2', '28V', e.bat.two, function () {
      e.bat.two = !e.bat.two;
      renderElectrical();
    });
    mkBtn('tie', 'BUS TIE', 'AUTO', e.busTie, function () {
      e.busTie = !e.busTie;
      renderElectrical();
    });
    mkBtn('view', '3D 视图', 'SYSTEM VIEW', e.view3d, function () {
      e.view3d = !e.view3d;
      applyElectricalOverlay();
      renderElectrical();
    });
  }

  function applyElectricalOverlay() {
    const e = state.electrical;
    const el = model && model.electrical;
    if (!el) return;
    const on = e.open && e.view3d;
    el.setVisible(on);
    if (!on) return;
    const solved = elecSolve();
    // generators glow only while their source is online
    if (el.mats) {
      const live = el.mats.live;
      live.color.setHex(solved.black ? 0x536b74 : 0x8ce8f2);
    }
    if (el.gen.left) el.gen.left.visible = true;
    if (el.gen.right) el.gen.right.visible = true;
    const genMatOn = solved.gen1 || solved.gen2;
    const batMat = el.mats && el.mats.battery;
    if (batMat) batMat.color.setHex(solved.onBattery ? 0xffb469 : 0xd08a55);
  }

  function renderElectrical() {
    const s = elecSolve();
    if (dom.elecDiagram) {
      dom.elecDiagram.querySelectorAll('.elec-node').forEach(function (g) {
        const id = g.getAttribute('data-node');
        const on = !!s[id] || (id === 'apugen' && s.apuGen) || (id === 'gen1' && s.gen1) || (id === 'gen2' && s.gen2)
          || (id === 'bat1' && state.electrical.bat.one) || (id === 'bat2' && state.electrical.bat.two);
        g.classList.toggle('is-on', on);
      });
      dom.elecDiagram.querySelectorAll('.elec-wire').forEach(function (w) { w.classList.remove('is-on', 'is-off'); });
      const energized = function (id) { return s[id]; };
      const pairs = [
        [0, 'gen1', 'ac1'], [1, 'gen2', 'ac2'], [2, 'apugen', 'ac1'], [3, null, null],
        [4, 'ac1', 'tru1'], [5, 'ac2', 'tru2'], [6, 'tru1', 'dc1'], [7, 'tru2', 'dc2'],
        [8, 'bat1', 'dc1'], [9, 'bat2', 'dc2'], [10, 'dc1', 'ess'], [11, 'dc2', 'ess']
      ];
      dom.elecDiagram.querySelectorAll('.elec-wire').forEach(function (w, i) {
        const p = pairs[i];
        if (!p || !p[1]) return;
        const from = p[1] === 'bat1' ? state.electrical.bat.one : p[1] === 'bat2' ? state.electrical.bat.two : s[p[1]];
        if (from && energized(p[2])) w.classList.add('is-on');
      });
    }
    const status = dom.elecStatus;
    if (status) {
      const kw = (0.62 + (s.ac1 ? .4 : 0) + (s.ac2 ? .4 : 0)).toFixed(1);
      const volts = s.ac1 ? '115V 400Hz' : (s.ratGen ? '115V ESS' : '—');
      const label = s.black ? 'NO POWER'
        : (s.ratGen && !s.ac1 && !s.ac2) ? 'EMER GEN · RAT'
        : (s.onBattery ? 'ON BATTERY'
        : (state.electrical.apu && !state.electrical.eng.left && !state.electrical.eng.right ? 'APU ON BUS' : 'NORMAL'));
      status.className = 'elec-status' + (s.black ? ' is-off' : (s.onBattery || (s.ratGen && !s.ac1) ? ' is-warn' : ''));
      status.innerHTML =
        '<div><span>STATUS <b>' + label + '</b></span><em>' + volts + '</em></div>' +
        '<div class="elec-loads">' +
        '<i><b style="width:' + (s.ac1 ? 62 : 0) + '%"></b></i>' +
        '<i><b style="width:' + (s.ac2 ? 58 : 0) + '%"></b></i>' +
        '<i><b style="width:' + (s.ess ? 34 : 0) + '%"></b></i>' +
        '</div>' +
        '<div><span>LOAD ' + kw + ' / 2.4 kW</span><em>GEN ' + ((s.gen1 ? 1 : 0) + (s.gen2 ? 1 : 0) + (s.apuGen ? 1 : 0)) + ' / 3' +
        (s.ratGen ? ' · RAT' : '') + '</em></div>';
    }
    applyElectricalOverlay();
  }

  /* 收起所有浮层面板（电/液/燃/舱门/飞行/流场），保证同一时刻只留一个主面板。
     skip 传要保留的那一个（'electrical'|'hydraulic'|'fuel'|'doors'|'flight'|'flow'）。
     拆解/透视不是面板，是视图模式，不在其列。 */
  function closeOverlayPanels(skip) {
    if (state.electrical.open && skip !== 'electrical') closeElectrical();
    if (state.hydraulic.open && skip !== 'hydraulic') closeHydraulic();
    if (state.fuel.open && skip !== 'fuel') closeFuel();
    if (state.doors.open && skip !== 'doors') closeDoors(true);
    if (!dom.flightPanel.hidden && skip !== 'flight') closeFlightPanel();
    if (state.wingFlow && state.wingFlow.on && skip !== 'flow') setWingFlow(false);
  }

  function openElectrical() {
    if (!dom.elecPanel || !model || !model.electrical) return;
    closeOverlayPanels('electrical');
    clearForElectrical();
    state.electrical.open = true;
    dom.elecPanel.hidden = false;
    dom.elecToggle.setAttribute('aria-pressed', 'true');
    dom.elecToggle.classList.add('is-active');
    buildElecDiagram();
    buildElecSwitches();
    renderElectrical();
  }

  /** Drops any part inspection so the electrical panel is the only panel on the right. */
  function clearForElectrical() {
    if (state.selectedId) {
      clearSelection(false);
    } else {
      closeSpecialInspection();
      hidePartDetails();
      hideFocusRing();
      refreshPartGlow();
      updateLabels();
    }
    if (dom.detailPanel) dom.detailPanel.hidden = true;
  }

  function closeElectrical() {
    if (!state.electrical.open) return;
    state.electrical.open = false;
    dom.elecPanel.hidden = true;
    dom.elecToggle.setAttribute('aria-pressed', 'false');
    dom.elecToggle.classList.remove('is-active');
    const el = model && model.electrical;
    if (el) el.setVisible(false);
    if (dom.detailPanel) {
      dom.detailPanel.hidden = false;
      dom.detailPanel.scrollTop = 0;
    }
    hidePartDetails();
    hideFocusRing();
    refreshPartGlow();
  }

  function toggleElectrical() {
    if (state.electrical.open) closeElectrical();
    else openElectrical();
  }

  /* ------------------------------------------------------------------ */
  /* Hydraulic system                                                    */
  /* ------------------------------------------------------------------ */
  function hydSolve(ignoreRat) {
    const h = state.hydraulic;
    const e = state.electrical;
    const greenEngine = h.eng.left && e.eng.left;
    const blueEngine = h.eng.right && e.eng.right;
    let green = greenEngine ? 1 : 0;
    let blue = blueEngine ? 1 : 0;
    if (h.ptu) {
      if (!green && blue) green = .62;
      if (!blue && green) blue = .62;
    }
    const hasPower = e.eng.left || e.eng.right || e.apu || e.bat.one || e.bat.two;
    const yellow = h.elecPump && hasPower ? 1 : 0;
    /* RAT 是最后一道：只补蓝系统，而且必须先展开到位才算数（0.55）。
       注意这里有反馈环 —— 蓝系统归零会触发 RAT、RAT 展开又让蓝系统有压，
       所以判断"要不要展开"必须用 ignoreRat=true 的原始值，不能自己喂自己。 */
    if (!ignoreRat && blue < .1 && state.rat.deploy > .55) blue = .82;
    return { green: green, blue: blue, yellow: yellow };
  }

  function hydCard(id, name, sub) {
    const card = document.createElement('div');
    card.className = 'hyd-card hyd-' + id;
    card.dataset.circuit = id;
    card.innerHTML =
      '<div class="hyd-card-head"><span><i></i>' + name + '</span><b>0 PSI</b></div>' +
      '<div class="hyd-card-bar"><i></i></div>' +
      '<small>' + sub + '</small>';
    dom.hydCircuits.appendChild(card);
    return {
      card: card,
      value: card.querySelector('b'),
      bar: card.querySelector('.hyd-card-bar i')
    };
  }

  function buildHydCircuits() {
    if (!dom.hydCircuits) return;
    dom.hydCircuits.innerHTML = '';
    const refs = {};
    refs.green = hydCard('green', 'GREEN', 'ENG 1 · 左发泵 / 左起落架 / 左飞控');
    refs.blue = hydCard('blue', 'BLUE', 'ENG 2 · 右发泵 / 右起落架 / 右飞控');
    refs.yellow = hydCard('yellow', 'YELLOW', 'ELEC PUMP · 刹车 / 货舱门 / 备用');
    state.hydraulic.cards = refs;
  }

  function hydSwitch(id, label, sub, on, handler) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'elec-switch' + (on ? ' is-on' : '');
    btn.dataset.hyd = id;
    btn.innerHTML = '<span>' + label + '</span><small>' + sub + '</small>';
    btn.addEventListener('click', handler);
    dom.hydSwitches.appendChild(btn);
  }

  function buildHydSwitches() {
    if (!dom.hydSwitches) return;
    const h = state.hydraulic;
    dom.hydSwitches.innerHTML = '';
    hydSwitch('eng1', 'ENG 1 PUMP', 'GREEN', h.eng.left, function () {
      h.eng.left = !h.eng.left;
      renderHydraulic();
    });
    hydSwitch('eng2', 'ENG 2 PUMP', 'BLUE', h.eng.right, function () {
      h.eng.right = !h.eng.right;
      renderHydraulic();
    });
    hydSwitch('elec', 'ELEC PUMP', 'YELLOW', h.elecPump, function () {
      h.elecPump = !h.elecPump;
      renderHydraulic();
    });
    hydSwitch('ptu', 'PTU', 'GREEN ↔ BLUE', h.ptu, function () {
      h.ptu = !h.ptu;
      renderHydraulic();
    });
    hydSwitch('view', '3D 视图', 'SYSTEM VIEW', h.view3d, function () {
      h.view3d = !h.view3d;
      applyHydraulicOverlay();
      renderHydraulic();
    });
  }

  function applyHydraulicOverlay() {
    const el = model && model.hydraulic;
    if (!el) return;
    const on = state.hydraulic.open && state.hydraulic.view3d;
    el.setVisible(on);
    if (!on) return;
    const s = hydSolve();
    if (el.setCircuit) {
      el.setCircuit('green', s.green > .1);
      el.setCircuit('blue', s.blue > .1);
      el.setCircuit('yellow', s.yellow > .1);
    }
  }

  function renderHydraulic() {
    const s = hydSolve();
    const h = state.hydraulic;
    if (h.cards) {
      [['green', s.green], ['blue', s.blue], ['yellow', s.yellow]].forEach(function (row) {
        const ref = h.cards[row[0]];
        if (!ref) return;
        const live = row[1] > .1;
        ref.card.classList.toggle('is-live', live);
        ref.value.textContent = live ? Math.round(3000 * row[1]) + ' PSI' : '0 PSI';
        ref.bar.style.width = Math.round(row[1] * 100) + '%';
      });
    }
    if (dom.hydStatus) {
      const count = (s.green > .1 ? 1 : 0) + (s.blue > .1 ? 1 : 0) + (s.yellow > .1 ? 1 : 0);
      /* 三条都有压力但有一条只靠 PTU 转输（<90%）时，也算降级 */
      const low = [s.green, s.blue, s.yellow].some(function (v) { return v > .1 && v < .9; });
      const label = count === 0 ? 'NO PRESSURE'
        : count < 3 ? (count === 1 ? 'SINGLE CIRCUIT' : 'DEGRADED')
        : (low ? 'DEGRADED' : 'NORMAL');
      dom.hydStatus.className = 'elec-status' + (count === 0 ? ' is-off' : count < 3 ? ' is-warn' : '');
      dom.hydStatus.innerHTML =
        '<div><span>STATUS <b>' + label + '</b></span><em>' + count + ' / 3 CIRCUITS</em></div>' +
        '<div><span>GREEN</span><em>' + (s.green > .1 ? '3000 PSI' : '—') + '</em></div>' +
        '<div><span>BLUE</span><em>' + (s.blue > .1 ? '3000 PSI' : '—') + '</em></div>' +
        '<div><span>YELLOW</span><em>' + (s.yellow > .1 ? '3000 PSI' : '—') + '</em></div>' +
        '<div><span>CONSUMERS</span><em>GEAR · FLIGHT CONTROLS · BRAKES</em></div>';
    }
    applyHydraulicOverlay();
    const viewBtn = dom.hydSwitches && dom.hydSwitches.querySelector('[data-hyd="view"]');
    if (viewBtn) viewBtn.classList.toggle('is-on', h.view3d);
  }

  /* RAT 收放：蓝系统无压 → 自动展开；压力恢复 → 收回。
     桨叶转速跟空速走，地面上不飞时只慢转 —— 真机在地面也是靠气流的，
     停着不转是对的，所以 idle 时给一个很低的基线转速表示"已经吹起来了"。 */
  function updateRat(dt) {
    if (!model || !model.rat) return;
    const raw = hydSolve(true);
    state.rat.on = raw.blue < .1;
    const target = state.rat.on ? 1 : 0;
    const r = state.rat.deploy;
    state.rat.deploy += (target - r) * Math.min(1, dt * 2.4);
    if (Math.abs(state.rat.deploy - target) < .004) state.rat.deploy = target;
    const d = state.rat.deploy;

    const m = model.rat;
    m.group.visible = d > .015;
    m.group.position.y = m.baseY - d * .015;
    /* 收放臂：收上时向后倒 1.5 rad 藏在机腹里，展开时竖直向下（0）。
       反转方向是关键 —— 之前写成 -d*1.12，等于"越展开越往机尾甩"，
       涡轮最后横在翼根下面，看着像挂了个副油箱。 */
    m.arm.rotation.x = (1 - d) * (m.stowAngle || 1.5);
    /* 舱口盖铰在前缘，负角度才是"后缘向下翻"；给正值会把门翘进机身里 */
    m.hatch.rotation.x = d * 1.30;

    const airspeed = (state.flight && state.flight.active) ? state.flight.speed : 0;
    /* 桨盘轴朝 +Z，所以自转是绕 Z。地面不飞时给一个很低的基线转速，
       表示"已经被气流吹起来了"，但看得出在慢慢转。 */
    m.spin += dt * (2.2 + Math.min(airspeed, 120) * .12) * Math.max(d, .0001);
    m.hub.rotation.z = m.spin;
  }

  function openHydraulic() {
    if (!model || !model.hydraulic) return;
    closeOverlayPanels('hydraulic');
    clearForElectrical();
    state.hydraulic.open = true;
    dom.hydPanel.hidden = false;
    dom.hydToggle.setAttribute('aria-pressed', 'true');
    dom.hydToggle.classList.add('is-active');
    buildHydCircuits();
    buildHydSwitches();
    renderHydraulic();
  }

  function closeHydraulic() {
    if (!state.hydraulic.open) return;
    state.hydraulic.open = false;
    dom.hydPanel.hidden = true;
    dom.hydToggle.setAttribute('aria-pressed', 'false');
    dom.hydToggle.classList.remove('is-active');
    applyHydraulicOverlay();
    if (dom.detailPanel) {
      dom.detailPanel.hidden = false;
      hidePartDetails();
    }
  }

  function toggleHydraulic() {
    if (state.hydraulic.open) closeHydraulic();
    else openHydraulic();
  }

  /* ------------------------------------------------------------------ */
  /* Fuel (ATA 28)                                                      */
  /* ------------------------------------------------------------------ */
  const FUEL_CAP = { left: 6900, center: 4900, right: 6900 };

  function fuelSolve() {
    const f = state.fuel;
    const qty = {
      left: FUEL_CAP.left * f.level.left,
      center: FUEL_CAP.center * f.level.center,
      right: FUEL_CAP.right * f.level.right
    };
    const total = qty.left + qty.center + qty.right;
    const anyLeft = f.pumps.left1 || f.pumps.left2;
    const anyRight = f.pumps.right1 || f.pumps.right2;
    /* 1 号发动机吃左翼油，2 号吃右翼油；一侧泵全关时只有打开交输活门才供得上 */
    const engLeft = anyLeft || (f.xfeed && anyRight);
    const engRight = anyRight || (f.xfeed && anyLeft);
    const imbalance = Math.abs(qty.left - qty.right) > 500;
    /* 重心：左右翼油箱的力臂在机翼中部，中央油箱在翼盒。
       中央油箱先烧 → 重心后移，这就是"先烧中央油箱"的配平理由。
       力臂用近似站位（+Z 是机头），只求方向和量级对，不求适航精度。 */
    const totalSafe = Math.max(total, 1);
    const latKg = qty.right - qty.left;
    const cgZ = (qty.center * .35 + (qty.left + qty.right) * -.55) / totalSafe;
    const cgPct = 25 + cgZ * 1.9;                 // %MAC，25% 为基准
    const ths = clamp(1.6 + (25 - cgPct) * .62, 0, 3.2);  // 可配平安定面角度
    return {
      qty: qty, total: total, engLeft: engLeft, engRight: engRight,
      imbalance: imbalance,
      cgPct: cgPct, latKg: latKg, ths: ths
    };
  }

  function fuelCard(id, name, sub) {
    const card = document.createElement('div');
    card.className = 'hyd-card fuel-' + id;
    card.dataset.tank = id;
    card.innerHTML =
      '<div class="hyd-card-head"><span><i></i>' + name + '</span><b>0 KG</b></div>' +
      '<div class="hyd-card-bar"><i></i></div>' +
      '<small>' + sub + '</small>';
    dom.fuelTanks.appendChild(card);
    return {
      card: card,
      value: card.querySelector('b'),
      bar: card.querySelector('.hyd-card-bar i')
    };
  }

  function buildFuelTanks() {
    if (!dom.fuelTanks) return;
    dom.fuelTanks.innerHTML = '';
    const refs = {};
    refs.left = fuelCard('left', 'LEFT TANK', '左机翼 · 6,900 KG');
    refs.center = fuelCard('center', 'CENTER TANK', '中央翼盒 · 4,900 KG');
    refs.right = fuelCard('right', 'RIGHT TANK', '右机翼 · 6,900 KG');
    state.fuel.cards = refs;
  }

  function fuelSwitch(id, label, sub, on, handler) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'elec-switch' + (on ? ' is-on' : '');
    btn.dataset.fuel = id;
    btn.innerHTML = '<span>' + label + '</span><small>' + sub + '</small>';
    btn.addEventListener('click', handler);
    dom.fuelSwitches.appendChild(btn);
  }

  function buildFuelSwitches() {
    if (!dom.fuelSwitches) return;
    const f = state.fuel;
    dom.fuelSwitches.innerHTML = '';
    fuelSwitch('l', 'L PUMPS', 'LEFT · 1 + 2', f.pumps.left1 || f.pumps.left2, function () {
      const on = !(f.pumps.left1 || f.pumps.left2);
      f.pumps.left1 = on; f.pumps.left2 = on;
      rebuildFuelSwitches();
      renderFuel();
    });
    fuelSwitch('r', 'R PUMPS', 'RIGHT · 1 + 2', f.pumps.right1 || f.pumps.right2, function () {
      const on = !(f.pumps.right1 || f.pumps.right2);
      f.pumps.right1 = on; f.pumps.right2 = on;
      rebuildFuelSwitches();
      renderFuel();
    });
    fuelSwitch('xfeed', 'X-FEED', '交输活门', f.xfeed, function () {
      f.xfeed = !f.xfeed;
      rebuildFuelSwitches();
      renderFuel();
    });
    fuelSwitch('refuel', 'REFUEL', '地面加油', f.refuel, function () {
      f.refuel = !f.refuel;
      if (f.refuel) toast('加油开始 <b>·</b> 单点加油口对接，油量升至满位');
      rebuildFuelSwitches();
      renderFuel();
    });
    fuelSwitch('view', '3D 视图', 'SYSTEM VIEW', f.view3d, function () {
      f.view3d = !f.view3d;
      applyFuelOverlay();
      rebuildFuelSwitches();
      renderFuel();
    });
  }

  function rebuildFuelSwitches() {
    if (!dom.fuelSwitches) return;
    const on = {
      l: state.fuel.pumps.left1 || state.fuel.pumps.left2,
      r: state.fuel.pumps.right1 || state.fuel.pumps.right2,
      xfeed: state.fuel.xfeed,
      refuel: state.fuel.refuel,
      view: state.fuel.view3d
    };
    Object.keys(on).forEach(function (k) {
      const b = dom.fuelSwitches.querySelector('[data-fuel="' + k + '"]');
      if (b) b.classList.toggle('is-on', !!on[k]);
    });
  }

  function applyFuelOverlay() {
    const fl = model && model.fuel;
    if (!fl) return;
    const on = state.fuel.open && state.fuel.view3d;
    fl.setVisible(on);
    if (!on) return;
    const f = state.fuel;
    fl.setLevel('left', f.level.left);
    fl.setLevel('center', f.level.center);
    fl.setLevel('right', f.level.right);
    ['left1', 'left2', 'right1', 'right2'].forEach(function (id) {
      fl.setPump(id, !!f.pumps[id]);
    });
    fl.setXfeed('xfeed', f.xfeed);
    fl.setXfeed('lpValveL', f.pumps.left1 || f.pumps.left2);
    fl.setXfeed('lpValveR', f.pumps.right1 || f.pumps.right2);
  }

  function renderFuel() {
    const s = fuelSolve();
    const f = state.fuel;
    if (f.cards) {
      [['left', s.qty.left], ['center', s.qty.center], ['right', s.qty.right]].forEach(function (row) {
        const ref = f.cards[row[0]];
        if (!ref) return;
        const cap = FUEL_CAP[row[0]];
        const ratio = row[1] / cap;
        ref.card.classList.toggle('is-live', ratio > .015);
        ref.card.classList.toggle('is-warn', ratio < .15);
        ref.value.textContent = Math.round(row[1]).toLocaleString('en-US') + ' KG';
        ref.bar.style.width = Math.round(ratio * 100) + '%';
      });
    }
    if (dom.fuelStatus) {
      const lowFuel = s.total < 2400;
      const noFeed = !s.engLeft || !s.engRight;
      const label = lowFuel ? 'LOW FUEL'
        : noFeed ? 'FEED LOST'
        : f.xfeed ? 'X-FEED OPEN'
        : s.imbalance ? 'IMBALANCE'
        : 'NORMAL';
      dom.fuelStatus.className = 'elec-status' + (lowFuel || noFeed || s.imbalance ? ' is-warn' : '');
      dom.fuelStatus.innerHTML =
        '<div><span>TOTAL <b>' + Math.round(s.total).toLocaleString('en-US') + ' KG</b></span><em>' +
        Math.round(s.total / 18700 * 100) + '% CAPACITY</em></div>' +
        '<div><span>CG</span><em>' + s.cgPct.toFixed(1) + '% MAC</em></div>' +
        '<div><span>LATERAL</span><em>' + (Math.abs(s.latKg) < 20 ? 'BALANCED'
          : (s.latKg > 0 ? 'R +' : 'L +') + Math.round(Math.abs(s.latKg)) + ' KG') + '</em></div>' +
        '<div><span>THS TRIM</span><em>' + s.ths.toFixed(1) + '° UP</em></div>' +
        '<div><span>ENG 1 FEED</span><em>' + (s.engLeft ? 'OK' : 'NO PRESSURE') + '</em></div>' +
        '<div><span>ENG 2 FEED</span><em>' + (s.engRight ? 'OK' : 'NO PRESSURE') + '</em></div>' +
        '<div><span>X-FEED</span><em>' + (f.xfeed ? 'OPEN' : 'SHUT') + '</em></div>' +
        '<div><span>STATUS</span><em>' + label + '</em></div>';
    }
    applyFuelOverlay();
  }

  function openFuel() {
    if (!model || !model.fuel) return;
    closeOverlayPanels('fuel');
    clearForElectrical();
    state.fuel.open = true;
    dom.fuelPanel.hidden = false;
    dom.fuelToggle.setAttribute('aria-pressed', 'true');
    dom.fuelToggle.classList.add('is-active');
    buildFuelTanks();
    buildFuelSwitches();
    renderFuel();
  }

  function closeFuel() {
    if (!state.fuel.open) return;
    state.fuel.open = false;
    dom.fuelPanel.hidden = true;
    dom.fuelToggle.setAttribute('aria-pressed', 'false');
    dom.fuelToggle.classList.remove('is-active');
    applyFuelOverlay();
    if (dom.detailPanel) {
      dom.detailPanel.hidden = false;
      hidePartDetails();
    }
  }

  function toggleFuel() {
    if (state.fuel.open) closeFuel();
    else openFuel();
  }

  /* 加油过程：两侧机翼先满，中央油箱随后补满（贴近真实加油顺序） */
  function updateFuel(dt) {
    const f = state.fuel;
    if (!f.refuel) return;
    const step = dt * .22;
    let changed = false;
    ['left', 'right', 'center'].forEach(function (k) {
      if (f.level[k] < .999) {
        f.level[k] = Math.min(1, f.level[k] + step);
        changed = true;
      }
    });
    if (changed) {
      if (f.open) renderFuel();
      else applyFuelOverlay();
    } else {
      f.refuel = false;
      rebuildFuelSwitches();
      if (f.open) renderFuel();
      toast('加油完成 <b>·</b> 三油箱满位 18,700 KG');
    }
  }

  /* ------------------------------------------------------------------ */
  /* Doors / ground service                                              */
  /* ------------------------------------------------------------------ */
  function doorStatus(d) {
    if (d.target > .5) {
      if (d.open >= .999) return 'OPEN';
      return d.open <= .001 ? 'OPENING' : 'OPENING';
    }
    if (d.open <= .001) return 'CLOSED';
    return d.open >= .999 ? 'OPEN' : 'CLOSING';
  }

  function buildDoorList() {
    if (!dom.doorList || !model || !model.doors) return;
    dom.doorList.innerHTML = '';
    model.doors.list.forEach(function (d) {
      const row = document.createElement('div');
      row.className = 'door-row';
      row.dataset.door = d.id;
      const name = document.createElement('span');
      name.className = 'door-name';
      name.textContent = d.label;
      const en = document.createElement('small');
      en.textContent = d.en;
      name.appendChild(en);
      const stateEl = document.createElement('b');
      stateEl.className = 'door-state';
      stateEl.textContent = 'CLOSED';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'door-btn';
      btn.textContent = '打开';
      btn.addEventListener('click', function () {
        setDoor(d.id, d.target < .5, true);
      });
      row.appendChild(name);
      row.appendChild(stateEl);
      row.appendChild(btn);
      d._row = row;
      d._state = stateEl;
      d._btn = btn;
      dom.doorList.appendChild(row);
    });
  }

  function syncDoorRows() {
    if (!model || !model.doors) return;
    let openCount = 0;
    model.doors.list.forEach(function (d) {
      if (!d._row) return;
      const txt = doorStatus(d);
      if (d._state.textContent !== txt) d._state.textContent = txt;
      const isOpen = d.target > .5;
      d._row.classList.toggle('is-open', isOpen);
      d._row.classList.toggle('is-moving', txt === 'OPENING' || txt === 'CLOSING');
      if (d.open >= .999) openCount++;
      const label = isOpen ? '关闭' : '打开';
      if (d._btn.textContent !== label) d._btn.textContent = label;
    });
    if (dom.doorStatus) {
      const groundOn = state.doors.ground;
      const GSE_LABEL = {
        stowed: 'STANDBY', docking: 'DOCKING…', serving: 'DOCKED / SERVING',
        closing: 'DOORS CLOSING', retreating: 'RETREATING…'
      };
      const html = '<div><span>DOORS</span><b>' + openCount + ' / ' + model.doors.list.length + ' OPEN</b></div>' +
        '<div><span>GROUND SERVICE</span><em>' + (groundOn ? (GSE_LABEL[state.gse.phase] || 'ACTIVE') : 'STANDBY') + '</em></div>' +
        '<div><span>AIRFRAME</span><em>' + (state.explode > .16 ? 'OPEN' : 'ASSEMBLED') + '</em></div>';
      if (dom.doorStatus.dataset.sig !== html) {
        dom.doorStatus.dataset.sig = html;
        dom.doorStatus.innerHTML = html;
      }
      dom.doorStatus.classList.toggle('is-warn', state.gse.phase === 'serving' && openCount === 0);
    }
  }

  function focusDoor(d) {
    if (!d || !d.pivot) return;
    const p = new T.Vector3();
    d.pivot.getWorldPosition(p);
    desired.target.copy(p);
    desired.target.y = clamp(p.y, 2.8, 5.6);
    desired.theta = p.x >= 0 ? 1.32 : -1.32;
    desired.phi = 1.3;
    desired.radius = 7.4;
  }

  function focusGroundService() {
    if (!model || !model.ground || !model.ground.visible) return;
    const box = new T.Box3().setFromObject(model.ground);
    if (box.isEmpty()) return;
    const center = box.getCenter(new T.Vector3());
    const size = box.getSize(new T.Vector3());
    desired.target.copy(center);
    desired.target.y = clamp(center.y, 1.2, 4.2);
    desired.theta = -2.2;
    desired.phi = 1.2;
    desired.radius = clamp(Math.max(size.x, size.z) * 1.35 + 9, 18, 34);
  }

  function setDoor(id, open, focus) {
    if (!model || !model.doors) return;
    const d = model.doors.items[id];
    if (!d) return;
    d.target = open ? 1 : 0;
    syncDoorRows();
    if (focus) focusDoor(d);
  }

  function setAllDoors(open) {
    if (!model || !model.doors) return;
    model.doors.list.forEach(function (d) { d.target = open ? 1 : 0; });
    syncDoorRows();
    if (open && model.doors.list[0]) focusDoor(model.doors.list[0]);
    toast(open ? '全部舱门开启 <b>·</b> 约 1.2 秒行程' : '全部舱门关闭');
  }

  function updateDoors(dt) {
    if (!model || !model.doors) return;
    const moving = model.updateDoors(dt);
    if (moving || state.doors.dirty) {
      state.doors.dirty = false;
      syncDoorRows();
    }
  }

  function suspendGround(silent) {
    if (!state.doors.ground && state.gse.phase === 'stowed') return;
    state.doors.ground = false;
    state.gse.phase = 'stowed';
    if (model && model.ground) {
      model.ground.visible = false;
      if (model.ground.setDockTarget) {
        model.ground.setDockTarget(0);
        model.ground.dock.value = 0;
        model.ground.updateGSE(0, state.noseSteer);
      }
    }
    if (dom.doorGround) {
      dom.doorGround.classList.remove('is-on');
      dom.doorGround.setAttribute('aria-pressed', 'false');
    }
    if (!silent) toast('地面服务已关闭 <b>·</b> 地面设备撤离');
  }

  /* 地面设备对接时序：设备先滑入 → 对接完成才开门；
     撤离时先关门 → 门关严才让设备退场，全程不会出现“设备悬在开着的门外”。 */
  const GSE_DOORS = ['pax-fwd-l', 'cargo-fwd', 'pax-aft-l'];
  function updateGroundSequence(dt) {
    if (!model || !model.ground || !model.ground.updateGSE) return;
    if (state.flight.active) return;
    const st = model.ground.updateGSE(dt, state.noseSteer);
    const phase = state.gse.phase;
    if (phase === 'docking' && st.justDocked) {
      state.gse.phase = 'serving';
      GSE_DOORS.forEach(function (id) { setDoor(id, true); });
      toast('对接完成 <b>·</b> 登机梯 / 装载机 / 配餐车就位，舱门开启');
    } else if (phase === 'closing') {
      const closed = GSE_DOORS.every(function (id) {
        const d = model.doors.items[id];
        return !d || d.open < .02;
      });
      if (closed) {
        state.gse.phase = 'retreating';
        model.ground.setDockTarget(0);
        toast('舱门已关闭 <b>·</b> 地面设备撤离');
      }
    } else if (phase === 'retreating' && st.justUndocked) {
      state.gse.phase = 'stowed';
      model.ground.visible = false;
    }
  }

  function setGroundService(on) {
    if (!model || !model.ground) return;
    const next = !!on;
    if (next === state.doors.ground) return;
    state.doors.ground = next;
    if (dom.doorGround) {
      dom.doorGround.classList.toggle('is-on', next);
      dom.doorGround.setAttribute('aria-pressed', next ? 'true' : 'false');
    }
    if (next) {
      model.ground.visible = true;
      model.ground.setDockTarget(1);
      state.gse.phase = 'docking';
      focusGroundService();
      toast('地面设备驶入 <b>·</b> 对接完成后才开启舱门');
    } else {
      GSE_DOORS.forEach(function (id) { setDoor(id, false); });
      state.gse.phase = 'closing';
      toast('舱门关闭中 <b>·</b> 关严后地面设备撤离');
    }
    state.doors.dirty = true;
    syncDoorRows();
  }

  /* 航空公司构型切换：直接换掉客舱座位组（排数 / 间距 / 商务舱 2+2） */
  function buildCabinLayout() {
    if (!dom.cabinLayout || !model || !model.cabinConfigs || !model.setCabinConfig) return;
    dom.cabinLayout.innerHTML = '';
    Object.keys(model.cabinConfigs).forEach(function (key, i) {
      const cfg = model.cabinConfigs[key];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'elec-switch' + (i === 0 ? ' is-on' : '');
      btn.dataset.cabin = key;
      btn.innerHTML = cfg.label + '<small>' + cfg.en + '</small>';
      btn.addEventListener('click', function () {
        model.setCabinConfig(key);
        dom.cabinLayout.querySelectorAll('.elec-switch').forEach(function (b) {
          b.classList.toggle('is-on', b.dataset.cabin === key);
        });
        toast('客舱构型 <b>·</b> ' + cfg.label);
      });
      dom.cabinLayout.appendChild(btn);
    });
  }

  function openDoors() {
    if (!model || !model.doors || !dom.doorPanel) return;
    closeOverlayPanels('doors');
    clearForElectrical();
    state.doors.open = true;
    dom.doorPanel.hidden = false;
    dom.doorToggle.classList.add('is-active');
    dom.doorToggle.setAttribute('aria-pressed', 'true');
    buildDoorList();
    buildCabinLayout();
    syncDoorRows();
  }

  function closeDoors(silent) {
    if (!state.doors.open) return;
    state.doors.open = false;
    dom.doorPanel.hidden = true;
    dom.doorToggle.classList.remove('is-active');
    dom.doorToggle.setAttribute('aria-pressed', 'false');
    suspendGround(true);
    if (dom.detailPanel) {
      dom.detailPanel.hidden = false;
      hidePartDetails();
    }
    if (!silent) toast('舱门面板已关闭 <b>·</b> 门状态保留');
  }

  function toggleDoors() {
    if (state.doors.open) closeDoors();
    else openDoors();
  }

  function focusPartCamera(id) {
    const part = model && model.parts[id];
    const data = DATA.parts.find(function (p) { return p.id === id; });
    if (!part || !data) return;
    const box = new T.Box3().setFromObject(part.group);
    if (box.isEmpty()) return;
    const center = box.getCenter(new T.Vector3());
    const size = box.getSize(new T.Vector3());
    const view = data.view || {};
    const radius = view.radius || clamp(Math.max(size.x, size.y, size.z) * 2.0 + 6, 10, 48);
    desired.target.copy(center);
    desired.target.y = clamp(center.y, 1.0, 9.0);
    desired.theta = view.theta == null ? desired.theta : view.theta;
    desired.phi = view.phi == null ? clamp(desired.phi, .35, 1.4) : view.phi;
    desired.radius = radius;
  }

  function showFocusRing(id) {
    if (!focusRing) return;
    const part = model && model.parts[id];
    if (!part) return;
    focusRing.visible = true;
    focusBeam.visible = true;
    focusRing.userData.activeId = id;
    focusRing.userData.color = new T.Color(part.data.accent || '#8ce8f2');
    const mats = [];
    focusRing.traverse(function (o) { if (o.material) mats.push(o.material); });
    mats.forEach(function (m) { m.color.copy(focusRing.userData.color); });
    focusBeam.material.color.copy(focusRing.userData.color);
  }

  function hideFocusRing() {
    if (focusRing) focusRing.visible = false;
    if (focusBeam) focusBeam.visible = false;
  }

  function refreshPartGlow() {
    if (!model) return;
    const selected = state.selectedId;
    const hovered = state.hoveredId;
    Object.keys(model.parts).forEach(function (id) {
      const rec = model.parts[id];
      const accent = new T.Color(rec.data.accent || '#8ce8f2');
      const isSelected = selected === id;
      const isHover = hovered === id && !isSelected;
      rec.materials.forEach(function (mat) {
        if (!mat || !mat.emissive || !mat.userData.baseEmissive) return;
        mat.emissive.copy(mat.userData.baseEmissive);
        mat.emissiveIntensity = mat.userData.baseEmissiveIntensity == null ? 1 : mat.userData.baseEmissiveIntensity;
        if (isSelected) {
          mat.emissive.lerp(accent, .65);
          mat.emissiveIntensity = .18;
        } else if (isHover) {
          mat.emissive.lerp(accent, .45);
          mat.emissiveIntensity = .07;
        }
      });
    });
  }

  function setHovered(id, showTip) {
    if (state.sequence.active) return;
    if (state.hoveredId === id) {
      if (id && showTip !== false) showHoverTipForId(id);
      return;
    }
    state.hoveredId = id;
    if (renderer && renderer.domElement) renderer.domElement.classList.toggle('is-hovering', !!id);
    refreshPartGlow();
    updateLabels();
    if (id && showTip !== false) showHoverTipForId(id);
    else if (!id) hideHoverTip();
  }

  function showHoverTipForId(id) {
    if (!dom.hoverTip) return;
    const part = DATA.parts.find(function (p) { return p.id === id; });
    if (!part) return;
    dom.hoverTipIndex.textContent = part.no;
    dom.hoverTipName.textContent = part.name;
    dom.hoverTipEn.textContent = part.en;
    dom.hoverTip.hidden = false;
    positionHoverTip();
  }

  function positionHoverTip() {
    if (!dom.hoverTip || dom.hoverTip.hidden) return;
    const pad = 12;
    const rect = dom.hoverTip.getBoundingClientRect();
    let x = state.lastPointer.x + 14;
    let y = state.lastPointer.y + 14;
    if (x + rect.width > window.innerWidth - pad) x = state.lastPointer.x - rect.width - 14;
    if (y + rect.height > window.innerHeight - pad) y = state.lastPointer.y - rect.height - 14;
    dom.hoverTip.style.left = x + 'px';
    dom.hoverTip.style.top = y + 'px';
  }

  function hideHoverTip() {
    if (dom.hoverTip) dom.hoverTip.hidden = true;
  }

  function processHover(dt) {
    if (!state.pendingHover || state.dragging || state.sequence.active) return;
    const now = performance.now();
    if (now - state.lastHoverProcess < 65) return;
    state.lastHoverProcess = now;
    const p = state.pendingHover;
    state.pendingHover = null;
    const id = pickPart(p.x, p.y);
    if (id !== state.hoveredId) {
      setHovered(id);
      if (renderer) renderer.domElement.classList.toggle('is-hovering', !!id);
    } else if (id) {
      showHoverTipForId(id);
    }
  }

  /* ------------------------------------------------------------------ */
  /* Explode / xray / interior                                           */
  /* ------------------------------------------------------------------ */
  function setExplodeTarget(value, updateSlider) {
    state.targetExplode = clamp(value, 0, 1);
    if (updateSlider !== false) applyDepthUI();
    updateStageMode();
    if (!state.sequence.active) {
      // labels switch from exterior to interior when the frame opens
      if ((state.targetExplode > .28) !== (state.explode > .28)) updateLabels();
    }
  }

  function toggleExplode() {
    if (state.sequence.active) closeSequence();
    const next = state.targetExplode > .35 ? 0 : 1;
    setExplodeTarget(next);
    if (next === 0 && state.selectedId) {
      const part = DATA.parts.find(function (p) { return p.id === state.selectedId; });
      if (part && part.internal && !state.xray) clearSelection(false);
    }
    if (next > .35 && !state.selectedId) {
      desired.theta = -.78;
      desired.phi = 1.08;
      desired.radius = 90;
      desired.target.set(0, 5.6, -1.0);
    }
    toast(next > .35 ? '拆解视图已展开 <b>·</b> 拖动深度滑杆可控制层次' : '机体已重新装配');
  }

  function setXray(on, silent) {
    state.xray = !!on;
    if (dom.xrayToggle) {
      dom.xrayToggle.classList.toggle('is-active', state.xray);
      dom.xrayToggle.setAttribute('aria-pressed', state.xray ? 'true' : 'false');
    }
    state.xrayObjects.forEach(function (obj) {
      if (obj.userData.baseCastShadow != null) obj.castShadow = state.xray ? false : obj.userData.baseCastShadow;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach(function (mat) {
        const base = mat && mat.userData ? mat.userData.xrayBase : null;
        if (!base) return;
        if (state.xray) {
          mat.transparent = true;
          mat.opacity = base.opacity * (obj.isInstancedMesh ? .28 : .17);
          mat.depthWrite = false;
        } else {
          mat.transparent = base.transparent;
          mat.opacity = base.opacity;
          mat.depthWrite = base.depthWrite;
        }
        mat.needsUpdate = true;
      });
    });
    applyInternalVisibility();
    updateStageMode();
    updateLabels();
    if (!silent) {
      if (state.xray) toast('X-RAY 已开启 <b>·</b> 蒙皮半透明，内部结构可见');
      else toast('X-RAY 已关闭 <b>·</b> 恢复外部蒙皮');
    }
    if (!state.xray && state.selectedId) {
      const part = DATA.parts.find(function (p) { return p.id === state.selectedId; });
      if (part && part.internal && state.explode < .16) {
        clearSelection(false);
        toast('内部部件已隐藏 <b>·</b> 打开 X-RAY 或增大拆解深度可再次查看');
      }
    }
  }

  function applyInternalVisibility() {
    const visible = state.xray || state.explode > .16;
    state.internalGroups.forEach(function (group) { group.visible = visible; });
    /* 框 / 长桁 / 翼肋：X-RAY 或拆开之后才露出，组装状态下完全不可见，
       所以正常视角不会因为机身里塞了几千个构件而变脏或掉帧。 */
    if (state.structures) {
      const showStruct = state.xray || state.explode > .10;
      state.structures.forEach(function (group) { group.visible = showStruct; });
    }
    state.pickables.forEach(function (obj) {
      if (obj.userData.partId === 'cabin' || obj.userData.partId === 'cargo' || obj.userData.partId === 'cockpit') {
        obj.visible = visible;
      }
    });
  }

  function applyDepthUI() {
    if (!dom.depthRange) return;
    const val = Math.round(state.targetExplode * 100);
    dom.depthRange.value = String(val);
    dom.depthRange.style.setProperty('--range-fill', val + '%');
    if (dom.depthValue) dom.depthValue.textContent = String(val).padStart(2, '0') + '%';
    if (dom.explodeToggle) {
      dom.explodeToggle.classList.toggle('is-active', state.targetExplode > .3);
      dom.explodeToggle.setAttribute('aria-pressed', state.targetExplode > .3 ? 'true' : 'false');
    }
  }

  function updateExplosion(dt) {
    if (!model) return;
    if (!state.sequence.active) {
      const damp = 1 - Math.exp(-dt * 4.8);
      state.explode += (state.targetExplode - state.explode) * damp;
    }
    const p = clamp(state.explode, 0, 1);
    Object.keys(model.parts).forEach(function (id) {
      const part = model.parts[id];
      const e = part.group.userData.explode;
      part.group.position.set(e.x * p, e.y * p, e.z * p);
    });
    if (state.bulkheads) {
      state.bulkheads.forEach(function (mesh) { mesh.visible = p > .38; });
    }
    applyInternalVisibility();
  }

  function updateStageMode() {
    let label = 'ASSEMBLED';
    if (state.sequence.active) label = 'SEQUENCE';
    else if (state.xray) label = 'X-RAY / INTERNAL';
    else if (state.targetExplode > .72) label = 'OPEN AIRFRAME';
    else if (state.targetExplode > .15) label = 'TEARDOWN / ' + Math.round(state.targetExplode * 100) + '%';
    else if (state.selectedId) label = 'PART INSPECTION';
    if (label !== state.lastStageMode) {
      state.lastStageMode = label;
      if (dom.stageMode) dom.stageMode.textContent = label;
    }
  }

  /* ------------------------------------------------------------------ */
  /* Label placement                                                     */
  /* ------------------------------------------------------------------ */
  function updateLabels() {
    if (!state.booted || !camera) {
      state.labels.forEach(function (item) { item.card.hidden = true; item.g.style.display = 'none'; });
      return;
    }
    let ids;
    if (state.sequence.active && !state.sequence.finished) ids = [];
    else if (state.selectedId) ids = [state.selectedId];
    else if (state.hoveredId) ids = [state.hoveredId];
    else ids = state.explode > .28 || state.xray ? DATA.explodedLabels : DATA.defaultLabels;

    const W = window.innerWidth, H = window.innerHeight;
    const compact = W < 1120;
    const safeLeft = compact ? 18 : 300;
    const safeRight = compact ? 18 : 370;
    const safeTop = 94;
    const safeBottom = 112;
    const visible = [];
    state.labels.forEach(function (item) {
      const active = ids.indexOf(item.id) !== -1;
      if (active && state.engineInspect && state.engineInspect.cutaway && item.id === state.engineInspect.partId) {
        // the core cutaway has its own module labels; keep the outer chip out of the way
        item.card.hidden = true;
        item.g.style.display = 'none';
        return;
      }
      const part = model && model.parts[item.id];
      const data = item.part;
      const internalVisible = state.xray || state.explode > .16 || (!state.selectedId && ids === DATA.defaultLabels);
      const inScene = part && (data.internal ? internalVisible : part.group.visible);
      if (!active || !inScene) {
        item.card.hidden = true;
        item.g.style.display = 'none';
        return;
      }
      const anchor = new T.Vector3(data.anchor[0], data.anchor[1], data.anchor[2]);
      anchor.add(part.group.position);
      const projected = anchor.clone().project(camera);
      if (projected.z > 1 || projected.z < -1 || projected.x < -1.1 || projected.x > 1.1 || projected.y < -1.1 || projected.y > 1.1) {
        item.card.hidden = true;
        item.g.style.display = 'none';
        return;
      }
      item.card.hidden = false;
      item.g.style.display = '';
      item.anchor = { x: (projected.x * .5 + .5) * W, y: (.5 - projected.y * .5) * H };
      item.card.classList.toggle('is-active', state.selectedId === item.id);
      visible.push(item);
    });

    visible.forEach(function (item) {
      item.card.style.transform = 'translate3d(0,0,0)';
      const w = item.card.offsetWidth || 110;
      const h = item.card.offsetHeight || 34;
      const side = item.part.labelSide === 'left' ? -1 : 1;
      let left = item.anchor.x + side * 31;
      if (side < 0) left -= w;
      let top = item.anchor.y - h * .55;
      left = clamp(left, safeLeft, W - safeRight - w);
      top = clamp(top, safeTop, H - safeBottom - h);
      item.box = { left: left, top: top, w: w, h: h };
    });

    // simple collision resolution: push overlapping chips vertically
    visible.sort(function (a, b) { return a.box.top - b.box.top; });
    for (let i = 0; i < visible.length; i++) {
      const a = visible[i];
      for (let j = 0; j < i; j++) {
        const b = visible[j];
        const overlapX = a.box.left < b.box.left + b.box.w + 8 && a.box.left + a.box.w + 8 > b.box.left;
        const overlapY = a.box.top < b.box.top + b.box.h + 7 && a.box.top + a.box.h + 7 > b.box.top;
        if (overlapX && overlapY) {
          a.box.top = b.box.top + b.box.h + 7;
        }
      }
      a.box.top = clamp(a.box.top, safeTop, H - safeBottom - a.box.h);
    }

    visible.forEach(function (item) {
      const b = item.box;
      item.card.style.transform = 'translate3d(' + Math.round(b.left) + 'px,' + Math.round(b.top) + 'px,0)';
      const ax = item.anchor.x, ay = item.anchor.y;
      const cardCenterX = b.left + b.w / 2;
      const endX = ax < cardCenterX ? b.left : b.left + b.w;
      const endY = b.top + b.h * .5;
      item.line.setAttribute('x1', ax.toFixed(1));
      item.line.setAttribute('y1', ay.toFixed(1));
      item.line.setAttribute('x2', endX.toFixed(1));
      item.line.setAttribute('y2', endY.toFixed(1));
      item.circle.setAttribute('cx', ax.toFixed(1));
      item.circle.setAttribute('cy', ay.toFixed(1));
    });
  }

  /* ------------------------------------------------------------------ */
  /* Engine stage labels (3D anchored to the core modules)               */
  /* ------------------------------------------------------------------ */
  const STAGE_ANCHORS = {
    lpc: { z: .10, r: .92 },
    hpc: { z: -1.10, r: .68 },
    comb: { z: -1.90, r: .78 },
    hpt: { z: -2.17, r: .62 },
    lpt: { z: -2.80, r: .58 },
    shaft: { z: -1.15, r: .18 }
  };

  function ensureStageLabels() {
    if (state.stageLabels.length) return;
    DATA.engineModules.forEach(function (module) {
      if (module.id === 'all' || module.id === 'fan') return;
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'stage-label';
      el.hidden = true;
      el.innerHTML = '<b>' + module.en.split(' / ')[0] + '</b><small>' + module.name + '</small>';
      el.addEventListener('click', function (e) {
        e.stopPropagation();
        selectEngineStage(module.id, true);
      });
      dom.labels.appendChild(el);
      state.stageLabels.push({ id: module.id, el: el, module: module });
    });
  }

  function updateStageLabels() {
    const eng = state.engineInspect;
    if (!eng || !eng.cutaway || !state.stageLabels.length) {
      state.stageLabels.forEach(function (item) { item.el.hidden = true; });
      return;
    }
    const core = model && model.engineCores[eng.partId];
    if (!core) return;
    const W = window.innerWidth;
    const H = window.innerHeight;
    state.stageLabels.forEach(function (item) {
      const anchor = STAGE_ANCHORS[item.id];
      if (!anchor) { item.el.hidden = true; return; }
      const p = new T.Vector3(0, anchor.r, anchor.z);
      core.group.localToWorld(p);
      const proj = p.clone().project(camera);
      if (proj.z > 1 || proj.z < -1) { item.el.hidden = true; return; }
      const x = (proj.x * .5 + .5) * W;
      const y = (.5 - proj.y * .5) * H;
      if (x < 0 || x > W || y < 0 || y > H) { item.el.hidden = true; return; }
      item.el.hidden = false;
      item.el.style.transform = 'translate3d(' + Math.round(x + 12) + 'px,' + Math.round(y - 18) + 'px,0)';
      item.el.classList.toggle('is-active', eng.stage === item.id);
      item.el.classList.toggle('is-dim', eng.stage !== 'all' && eng.stage !== item.id);
    });
  }

  /* ------------------------------------------------------------------ */
  /* Focus ring / glow update                                            */
  /* ------------------------------------------------------------------ */
  function updateFocusAndGlow(dt) {
    if (inspectionLight) {
      if (state.selectedId && camera) {
        inspectionLight.position.copy(camera.position);
        inspectionLight.intensity = 4.5;
      } else {
        inspectionLight.intensity = 0;
      }
    }
    if (!focusRing || !focusRing.visible || !state.selectedId) return;
    const part = model && model.parts[state.selectedId];
    if (!part || !part.group.visible) {
      hideFocusRing();
      return;
    }
    const box = new T.Box3().setFromObject(part.group);
    if (box.isEmpty()) return;
    const center = box.getCenter(new T.Vector3());
    const size = box.getSize(new T.Vector3());
    const maxDim = Math.max(size.x, size.z, size.y * 1.4);
    focusRing.position.set(center.x, .04, center.z);
    const scale = clamp(maxDim * .48, 1.3, 22);
    focusRing.scale.setScalar(scale);
    focusBeam.position.set(center.x, .04, center.z);
    const beamAttr = focusBeam.geometry.getAttribute('position');
    beamAttr.setY(1, Math.max(.1, box.min.y - .04));
    beamAttr.needsUpdate = true;
    const t = performance.now() * .001;
    focusRing.children.forEach(function (mesh, idx) {
      mesh.material.opacity = (idx === 0 ? .35 : .09) * (.72 + Math.sin(t * 2.2) * .12);
    });
    focusBeam.material.opacity = .13 + Math.sin(t * 2.2) * .025;
  }

  /* ------------------------------------------------------------------ */
  /* Sequence player                                                     */
  /* ------------------------------------------------------------------ */
  function startSequence() {
    if (!model) return;
    if (state.sequence.active) {
      toggleSequencePlay();
      return;
    }
    endTour(false, true);
    closeSpecialInspection();
    if (state.hydraulic.open) closeHydraulic();
    if (state.fuel.open) closeFuel();
    suspendGround(true);
    if (state.doors.open) closeDoors(true);
    setHovered(null);
    if (state.selectedId) {
      state.selectedId = null;
      hidePartDetails();
      updateBomSelection();
      hideFocusRing();
      refreshPartGlow();
    }
    state.sequence.active = true;
    state.sequence.playing = true;
    state.sequence.finished = false;
    state.sequence.elapsed = 0;
    state.sequence.offset = 0;
    state.sequence.startedAt = performance.now();
    state.sequence.startTheta = orbit.theta;
    state.explode = 0;
    state.targetExplode = 0;
    state.xray = false;
    setXray(false, true);
    state.autoRotate = false;
    updateAutoUi();
    dom.player.hidden = false;
    dom.app.classList.add('is-sequencing');
    dom.playerTitle.textContent = '整机拆解 / FULL AIRFRAME';
    dom.playerPhase.textContent = '/ RUNNING';
    dom.playerPlay.innerHTML = '<svg class="icon"><use href="#i-pause"></use></svg>';
    applyDepthUI();
    updateStageMode();
    updateSequenceVisual();
    toast('拆解序列开始 <b>·</b> 7 秒实时演算');
  }

  function sequencePercent(elapsed) {
    return clamp((elapsed - .12) / 5.2, 0, 1);
  }

  function easeInOutCubic(t) {
    return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function updateSequenceVisual() {
    if (!state.sequence.active) return;
    const t = state.sequence.elapsed;
    const p = easeInOutCubic(sequencePercent(t));
    state.explode = p;
    state.targetExplode = p;
    applyDepthUI();
    desired.target.set(0, 5.4, -1.0);
    desired.theta = state.sequence.startTheta + t * .022;
    desired.phi = 1.09;
    desired.radius = 78 + t * 1.75;
    const sec = Math.min(7, Math.max(0, t));
    dom.playerRange.value = String(Math.round(sec / 7 * 1000));
    dom.playerRange.style.setProperty('--range-fill', (sec / 7 * 100) + '%');
    dom.playerTime.textContent = '00:0' + Math.floor(sec) + ' / 00:07';
    let phase = 'ASSEMBLED';
    if (p > .78) phase = 'AIRFRAME OPEN';
    else if (p > .52) phase = 'PROPULSION / GEAR';
    else if (p > .24) phase = 'WING SEPARATION';
    dom.playerPhase.textContent = '/ ' + phase;
    updateStageMode();
    updateLabels();
  }

  function updateSequence() {
    if (!state.sequence.active) return;
    if (state.sequence.playing) {
      const wallElapsed = (performance.now() - state.sequence.startedAt) / 1000;
      state.sequence.elapsed = Math.min(7, state.sequence.offset + wallElapsed);
      if (state.sequence.elapsed >= 7) {
        state.sequence.playing = false;
        state.sequence.finished = true;
        dom.playerPlay.innerHTML = '<svg class="icon"><use href="#i-play"></use></svg>';
        dom.playerPhase.textContent = '/ COMPLETE';
        dom.playerTime.textContent = '00:07 / 00:07';
        dom.playerRange.value = '1000';
        dom.app.classList.remove('is-sequencing');
        state.targetExplode = 1;
        state.explode = 1;
        updateStageMode();
        updateLabels();
        toast('整机拆解完成 <b>·</b> 选择任一部件继续观察');
        return;
      }
      updateSequenceVisual();
    }
  }

  function toggleSequencePlay() {
    if (!state.sequence.active) {
      startSequence();
      return;
    }
    if (state.sequence.playing) {
      state.sequence.offset = state.sequence.elapsed;
      state.sequence.playing = false;
      dom.playerPlay.innerHTML = '<svg class="icon"><use href="#i-play"></use></svg>';
      dom.playerPhase.textContent = '/ PAUSED';
    } else {
      if (state.sequence.elapsed >= 7) {
        state.sequence.elapsed = 0;
        state.sequence.offset = 0;
        state.explode = 0;
        state.targetExplode = 0;
        state.sequence.finished = false;
        dom.app.classList.add('is-sequencing');
      }
      state.sequence.finished = false;
      state.sequence.offset = state.sequence.elapsed;
      state.sequence.startedAt = performance.now();
      state.sequence.playing = true;
      dom.playerPlay.innerHTML = '<svg class="icon"><use href="#i-pause"></use></svg>';
      dom.playerPhase.textContent = '/ RUNNING';
      updateSequenceVisual();
    }
  }

  function closeSequence() {
    if (!state.sequence.active) return;
    state.sequence.active = false;
    state.sequence.playing = false;
    state.sequence.finished = false;
    dom.player.hidden = true;
    dom.app.classList.remove('is-sequencing');
    state.targetExplode = state.explode;
    applyDepthUI();
    updateStageMode();
    updateLabels();
  }

  function onPlayerRangeInput() {
    if (!state.sequence.active) return;
    state.sequence.playing = false;
    dom.playerPlay.innerHTML = '<svg class="icon"><use href="#i-play"></use></svg>';
    state.sequence.elapsed = Number(dom.playerRange.value) / 1000 * 7;
    state.sequence.offset = state.sequence.elapsed;
    state.sequence.startedAt = performance.now();
    updateSequenceVisual();
    dom.playerPhase.textContent = '/ SCRUB';
    dom.app.classList.add('is-sequencing');
  }

  /* ------------------------------------------------------------------ */
  /* Tour                                                               */
  /* ------------------------------------------------------------------ */
  function startTour() {
    if (state.tour.active) {
      endTour(false);
      return;
    }
    closeSequence();
    closeSpecialInspection();
    if (state.hydraulic.open) closeHydraulic();
    if (state.fuel.open) closeFuel();
    suspendGround(true);
    if (state.doors.open) closeDoors(true);
    state.tour.active = true;
    state.tour.index = 0;
    dom.tourCard.hidden = false;
    dom.tourToggle.classList.add('is-active');
    dom.app.classList.remove('is-sequencing');
    applyTourStep();
  }

  function applyTourStep() {
    const step = DATA.tour[state.tour.index];
    if (!step) return;
    state.tour.applying = true;
    if (step.part) {
      selectPart(step.part, { silent: true, keepTour: true });
    } else {
      closeSpecialInspection();
      if (state.selectedId) {
        state.selectedId = null;
        hidePartDetails();
        updateBomSelection();
        hideFocusRing();
        refreshPartGlow();
      }
    }
    setXray(!!step.xray, true);
    state.targetExplode = step.explode;
    state.explode = step.explode;
    updateExplosion(0);
    if (step.view) {
      desired.theta = step.view.theta;
      desired.phi = step.view.phi;
      desired.radius = step.view.radius;
      desired.target.set(0, 4.35, -1.2);
    }
    dom.tourKicker.textContent = step.kicker;
    dom.tourTitle.innerHTML = step.title;
    dom.tourText.textContent = step.text;
    dom.tourStep.textContent = '/ ' + String(state.tour.index + 1).padStart(2, '0');
    Array.prototype.forEach.call(dom.tourDots.children, function (dot, i) {
      dot.classList.toggle('is-active', i === state.tour.index);
    });
    dom.tourPrev.disabled = state.tour.index === 0;
    dom.tourNext.innerHTML = state.tour.index === DATA.tour.length - 1
      ? '完成 <svg class="icon"><use href="#i-arrow"></use></svg>'
      : '下一步 <svg class="icon"><use href="#i-arrow"></use></svg>';
    updateLabels();
    updateStageMode();
    state.tour.applying = false;
  }

  function nextTourStep() {
    if (!state.tour.active) return;
    if (state.tour.index >= DATA.tour.length - 1) {
      endTour(true);
      return;
    }
    state.tour.index++;
    applyTourStep();
  }

  function prevTourStep() {
    if (!state.tour.active || state.tour.index === 0) return;
    state.tour.index--;
    applyTourStep();
  }

  function endTour(complete, silent) {
    if (!state.tour.active) return;
    state.tour.active = false;
    dom.tourCard.hidden = true;
    dom.tourToggle.classList.remove('is-active');
    if (complete) toast('导览完成 <b>·</b> 你现在可以自由拆解这架 A320neo');
    if (!silent) {
      // leave the current inspection state in place
    }
  }

  /* ------------------------------------------------------------------ */
  /* Hint / modal / toast                                                */
  /* ------------------------------------------------------------------ */
  function showHint() {
    if (!dom.hintChip || state.hintDismissed || !state.booted) return;
    dom.hintChip.hidden = false;
  }

  function hideHint() {
    if (!dom.hintChip) return;
    state.hintDismissed = true;
    dom.hintChip.hidden = true;
  }

  function openHelp() {
    if (!dom.helpModal) return;
    setHovered(null);
    dom.helpModal.hidden = false;
  }

  function closeHelp() {
    if (dom.helpModal) dom.helpModal.hidden = true;
  }

  function toast(message) {
    if (!dom.toast) return;
    dom.toast.innerHTML = message;
    dom.toast.classList.add('is-visible');
    window.clearTimeout(state.toastTimer);
    state.toastTimer = window.setTimeout(function () {
      dom.toast.classList.remove('is-visible');
    }, 3300);
  }

  /* ------------------------------------------------------------------ */
  /* Main loop                                                           */
  /* ------------------------------------------------------------------ */
  function animate() {
    window.requestAnimationFrame(animate);
    if (!renderer || !scene || !camera) return;
    const dt = Math.min(.06, clock.getDelta());
    frame(dt);
    renderer.render(scene, camera);
  }

  /* ------------------------------------------------------------------ */
  /* Flight demo: takeoff / landing + relative-wind visualisation         */
  /* ------------------------------------------------------------------ */

  /* 整机绕主起落架接地点俯仰：模型原点在机腹下方 z=0，真正的支点在这里 */
  const FLIGHT_PIVOT_Z = -3.05;
  const CRUISE_ALT = 78;          // m，演示用的巡航高度（留着能看到跑道）
  const FPS2MPS = .514444;        // 1 kt = .514 m/s

  let flightRig = null;
  let labFloor = null;            // buildGround 里创建，飞行时整体隐藏
  let airfield = null;            // 飞行时替换实验台的大地面
  let runway = null;
  let runwayTex = null;
  let windField = null;
  let vortices = [];
  let flightHandles = null;

  /* 飞行剖面的关键帧：[t, 空速 m/s, 高度 m, 俯仰°, 起落架 0/1, 襟翼, 缝翼, 油门, 扰流板, 反推] */
  const TAKEOFF_KEYS = [
    [0.0, 0, 0, 0, 0, .42, 1, .16, 0, 0],
    [2.6, 0, 0, 0, 0, .42, 1, 1.00, 0, 0],
    [4.2, 5, 0, 0, 0, .42, 1, 1.00, 0, 0],
    [15.2, 70, 0, 0, 0, .42, 1, 1.00, 0, 0],
    [16.8, 74, .6, 9.5, 0, .42, 1, 1.00, 0, 0],
    [18.6, 78, 3.2, 11, 0, .42, 1, 1.00, 0, 0],
    [21.4, 82, 17, 9, 1, .42, 1, 1.00, 0, 0],
    [26.0, 88, 45, 7, 1, .10, .35, .98, 0, 0],
    [32.0, 94, 70, 4, 1, 0, 0, .92, 0, 0],
    [40.0, 96, CRUISE_ALT, 2.5, 1, 0, 0, .86, 0, 0]
  ];
  const LANDING_KEYS = [
    [0.0, 96, CRUISE_ALT, 2.5, 1, 0, 0, .86, 0, 0],
    [2.4, 93, CRUISE_ALT - 2, 2, 1, .42, 1, .60, 0, 0],
    [5.4, 86, 52, 1, .18, .70, 1, .55, 0, 0],
    [8.0, 80, 31, 0, 0, 1, 1, .52, 0, 0],
    [12.4, 74, 11, -1.2, 0, 1, 1, .50, 0, 0],
    [15.4, 70, 4.6, -1.4, 0, 1, 1, .46, 0, 0],
    [17.2, 67, 1.1, 5.2, 0, 1, 1, .40, .18, 0],
    [18.8, 63, 0, 1.2, 0, 1, 1, .34, 1, .10],
    [20.4, 48, 0, 0, 0, 1, 1, .30, 1, .88],
    [26.0, 16, 0, 0, 0, .62, .62, .26, 1, .52],
    [32.0, 2, 0, 0, 0, 0, 0, .22, .18, 0],
    [36.0, 0, 0, 0, 0, 0, 0, .20, 0, 0]
  ];

  function easeTraffic(x) { return x * x * (3 - 2 * x); }
  function mixN(a, b, t) { return a + (b - a) * t; }

  function sampleFlightKeys(keys, t) {
    let i = 0;
    while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
    const a = keys[i], b = keys[i + 1];
    const raw = clamp((t - a[0]) / Math.max(1e-4, b[0] - a[0]), 0, 1);
    const e = easeTraffic(raw);
    return {
      speed: mixN(a[1], b[1], e),
      alt: mixN(a[2], b[2], e),
      pitch: mixN(a[3], b[3], e),
      gear: mixN(a[4], b[4], e),
      flap: mixN(a[5], b[5], e),
      slat: mixN(a[6], b[6], e),
      spool: mixN(a[7], b[7], e),
      spoiler: mixN(a[8], b[8], e),
      rev: mixN(a[9], b[9], e)
    };
  }

  /* ---------------- 跑道与机场地面 ---------------- */
  function makeRunwayTexture() {
    const W = 512, H = 1024;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#0c1013';
    ctx.fillRect(0, 0, W, H);
    /* 沥青颗粒：低频大块 + 高频细点，滚动时不会看出重复 */
    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = 'rgba(28,34,39,' + (.18 + Math.random() * .3) + ')';
      const w = 40 + Math.random() * 150, h = 30 + Math.random() * 190;
      ctx.fillRect(Math.random() * W, Math.random() * H, w, h);
    }
    for (let i = 0; i < 2200; i++) {
      const v = Math.random() * 46 | 0;
      ctx.fillStyle = 'rgba(' + (20 + v) + ',' + (24 + v) + ',' + (28 + v) + ',.5)';
      ctx.fillRect(Math.random() * W, Math.random() * H, 2, 2);
    }
    const m = H / 60;                    // 一张贴图 = 60 m
    /* 边线：36 m 宽跑道，距边 2 m 的实线 */
    ctx.fillStyle = 'rgba(206,222,228,.42)';
    ctx.fillRect(2 * (W / 40), 0, 4, H);
    ctx.fillRect(W - 2 * (W / 40) - 4, 0, 4, H);
    /* 中线：30 m 划线 + 20 m 间隔 */
    ctx.fillStyle = 'rgba(226,240,244,.62)';
    ctx.fillRect(W / 2 - 7, 0, 14, 30 * m);
    /* 接地带标志：中线两侧各组短横线 */
    ctx.fillStyle = 'rgba(206,222,228,.3)';
    for (let k = 0; k < 3; k++) {
      const y = 6 * m + k * 9 * m;
      ctx.fillRect(W / 2 - 62, y, 9, 16 * m * .5);
      ctx.fillRect(W / 2 + 53, y, 9, 16 * m * .5);
    }
    const tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    tex.wrapS = T.ClampToEdgeWrapping;
    tex.wrapT = T.RepeatWrapping;
    tex.repeat.set(1, 40);
    tex.anisotropy = 8;
    return tex;
  }

  function buildFlightStage() {
    /* 地面和跑道都做得足够大：跑道末端一旦进入画面就会有一条突兀的硬边，
       这里让它在雾里彻底化掉 */
    airfield = new T.Mesh(
      new T.PlaneGeometry(4000, 4000),
      new T.MeshStandardMaterial({ color: 0x05090b, metalness: .04, roughness: .97 })
    );
    airfield.rotation.x = -Math.PI / 2;
    airfield.position.set(0, -.05, 300);
    airfield.receiveShadow = true;
    airfield.visible = false;
    scene.add(airfield);

    runwayTex = makeRunwayTexture();
    runway = new T.Mesh(
      new T.PlaneGeometry(60, 2400),
      new T.MeshStandardMaterial({
        map: runwayTex, color: 0xffffff, metalness: .06, roughness: .82
      })
    );
    runway.rotation.x = -Math.PI / 2;
    runway.position.set(0, .01, 300);
    runway.receiveShadow = true;
    runway.visible = false;
    scene.add(runway);

    /* 跑道边灯：一排小自发光块，随跑道一起滚动，是最直观的速度参照 */
    const lampGeo = new T.SphereGeometry(.16, 6, 5);
    const lampMat = new T.MeshBasicMaterial({ color: 0xffcf8a, toneMapped: false });
    const lampCount = 120;
    const lamps = new T.InstancedMesh(lampGeo, lampMat, lampCount);
    const dummy = new T.Object3D();
    for (let i = 0; i < lampCount; i++) {
      const side = i % 2 ? 1 : -1;
      const z = -156 + Math.floor(i / 2) * 5.2;
      dummy.position.set(side * 21.5, .12, z);
      dummy.updateMatrix();
      lamps.setMatrixAt(i, dummy.matrix);
    }
    lamps.instanceMatrix.needsUpdate = true;
    lamps.visible = false;
    scene.add(lamps);
    flightHandles = { lamps: lamps };

  }

  /* ---------------- 相对气流：流线 + 翼尖涡 ---------------- */
  const WIND_COUNT = 620;
  const WIND_VOL = { x: 19, y0: -2.6, y1: 9.6, z0: -46, z1: 20 };

  function seedWindParticle(d, fresh) {
    d.x = (Math.random() - .5) * WIND_VOL.x * 2;
    d.y = WIND_VOL.y0 + Math.random() * (WIND_VOL.y1 - WIND_VOL.y0);
    /* 新粒子从流场最上游补进来，避免复位瞬间在机头前"凭空出现" */
    d.z = fresh ? WIND_VOL.z1 * (.55 + Math.random() * .45)
      : WIND_VOL.z0 + Math.random() * (WIND_VOL.z1 - WIND_VOL.z0);
    d.len = .4;
    d.gain = .12 + Math.random() * .88;
  }

  function buildWindField() {
    const pos = new Float32Array(WIND_COUNT * 6);
    const col = new Float32Array(WIND_COUNT * 6);
    const data = [];
    for (let i = 0; i < WIND_COUNT; i++) {
      const d = {};
      seedWindParticle(d, false);
      data.push(d);
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    geo.setAttribute('color', new T.BufferAttribute(col, 3));
    /* 加色混合 + 顶点色：线头亮、线尾全黑即"隐形"，得到带拖尾的流线而不是一根根实线 */
    const mat = new T.LineBasicMaterial({
      vertexColors: true, transparent: true, opacity: 1, fog: false,
      blending: T.AdditiveBlending, depthWrite: false
    });
    const mesh = new T.LineSegments(geo, mat);
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.renderOrder = 6;
    scene.add(mesh);
    windField = { mesh: mesh, geo: geo, mat: mat, pos: pos, col: col, data: data, intensity: 0 };
  }

  /* ---------------- 三维涡系：翼尖 / 垂尾 / 平尾 + 后缘涡面 ----------------
     用**粒子**画，不用带子/线。粒子是"被染色的空气微团"，位置由涡的几何
     直接算出来，所以它既好看又是算出来的：

     ① 环量守恒（Helmholtz）：涡管沿流向环量 Γ 不变。涡"看起来"变淡不是 Γ 掉了，
        而是涡核在扩散、同一段体积里摊到的染色粒子变少了。
     ② Lamb–Oseen 涡：v_θ(r) = Γ/(2πr)·[1 − e^(−1.2564 r²/r_c²)]，
        核内近似刚体旋转（v_θ ∝ r），核外 1/r。
     ③ 涡核按湍流 √s 律扩散：r_c(s) = r₀ + k_r·√s。
     ④ 螺旋不是画着好看的：一个空气微团以轴向速度 V、切向速度 v_θ 前进，
        每转一圈前进 λ = 2π·r_p·V/v_θ。因为 v_θ ∝ 1/r_c ∝ s^(−1/2)、
        r_p ∝ s^(1/2)，所以 **λ ∝ s** —— 近处拧得紧、远处被拉成缓螺旋，
        这正是翼尖涡照片里的样子。代码直接对 ω(s)=Γ/(2π r_p²) 沿流向积分，
        这个标度是自动出来的，不是手调的关键帧。
     ⑤ 左右翼尖是一对**反向旋转**的涡，互相诱导下沉 V_d = Γ/(2π d)（d 取翼展），
        所以涡轴微微下倾，不是一条水平线。
     ⑥ 后缘脱出的是**涡面**（γ = −dΓ/dy 的展向涡量），它在约一个展长内卷起
        （roll-up）成集中的翼尖涡。所以尾缘后面不是空的：这里的粒子从后缘
        出发，沿卷起路径逐渐绕进翼尖涡。
     ⑦ 真实涡核每秒转上百圈，按实速画就是一片噪点，所以只放慢"时间"，
        几何尺度（螺距、核径、下沉）一律照算。

     翼尖环量取 443 m²/s，是 A320 进近构型按 Γ₀ = 8W/(ρVπb) 估出来的量级
     （W≈60 t、V≈70 m/s、b≈35.6 m → 400~500）。 */

  const VX = {
    speed: 96,           // 参考空速 m/s，用来把 ω 换成 dθ/ds
    rpK: .58,            // 螺旋半径 / 涡核半径
    /* traverse = 一个粒子从涡起点走到末端要几秒（显示时间）。真实速度下
       20 m 尾迹 0.3 s 就走完了，看不出结构。只动时间，不动几何。 */
    traverse: 9.0,
    /* len 是粒子束的长度。之前画线的时候拖到 40 m 才够看，改成粒子以后
       20 m 已经能读出"在转"，再长就只是把画面拉稀。 */
    tip:  { x: 17.78, y: 6.54, z: -10.32, len: 16, r0: .15, kr: .20, turns: 2.0, drop: .0207, op: .80 },
    fin:  { x: 0,     y: 10.81, z: -16.34, len: 13, r0: .12, kr: .15, turns: 1.6, drop: .005,  op: .52 },
    stab: { x: 6.34,  y: 6.22,  z: -17.54, len: 11, r0: .09, kr: .10, turns: 1.5, drop: .0118, op: .34 }
  };

  /* 点的尺寸按"世界尺寸 / 视距"投影，再夹一个像素下限：远处的涡不至于
     细成一个亚像素点消失掉（WebGL 的 gl_PointSize 是可以小于 1 的，
     小于 1 以后亮度会按覆盖率掉下去，看起来就是"涡散了"）。 */
  const VX_VERT = [
    'attribute vec3 color;',
    'attribute float alpha;',
    'attribute float size;',
    'uniform float uPR;',
    'varying vec3 vColor;',
    'varying float vAlpha;',
    'void main() {',
    '  vColor = color; vAlpha = alpha;',
    '  vec4 mv = modelViewMatrix * vec4(position, 1.0);',
    '  gl_Position = projectionMatrix * mv;',
    '  gl_PointSize = clamp(size * uPR * 400.0 / max(2.0, -mv.z), 2.3, 9.0);',
    '}'
  ].join('\n');
  /* 圆形软点：中心不透、边缘 smoothstep 化开。方形点是粒子系统最明显的
     破绽，一眼就看出是贴图小方块。 */
  const VX_FRAG = [
    'varying vec3 vColor;',
    'varying float vAlpha;',
    'void main() {',
    '  vec2 d = gl_PointCoord - 0.5;',
    '  float r2 = dot(d, d);',
    '  if (r2 > 0.25) discard;',
    '  float e = smoothstep(0.25, 0.015, r2);',
    '  float a = vAlpha * e;',
    '  if (a < 0.004) discard;',
    '  gl_FragColor = vec4(vColor, a);',
    '}'
  ].join('\n');

  /* 一团粒子。每颗记住自己的下游初位、相位、半径倍数、尺寸 —— 位置每帧
     由涡的几何重算，所以粒子是"贴着涡面在流"，不是自由飘的点云。 */
  function vxCloud(o) {
    const N = o.n;
    const pos = new Float32Array(N * 3);
    const col = new Float32Array(N * 3);
    const alp = new Float32Array(N);
    const siz = new Float32Array(N);
    const parts = [];
    const strands = o.strands || 0;      // >0 时粒子沿这几条螺旋线排布
    const jit = o.jit == null ? .26 : o.jit;
    const rf0 = o.rf0 == null ? .88 : o.rf0;
    const rf1 = o.rf1 == null ? 1.14 : o.rf1;
    for (let i = 0; i < N; i++) {
      const d = {
        /* 沿轴分层抽样再抖一下：纯随机会在近处堆一团、远处空一片，
           分层后每一小段的粒子数相同，束才是均匀的 */
        s0: (i + Math.random() * .92) / N,
        /* 相位：给了 strands 就贴着那几条螺旋线排（±jit 的散开），
           这样才能读出"绕着轴在转"；完全随机只能得到一团毛球。 */
        ph: strands
          ? (i % strands) / strands * TAU + (Math.random() - .5) * jit
          : Math.random() * TAU,
        rf: rf0 + Math.random() * (rf1 - rf0),
        sz: o.size * (.55 + Math.random() * .85),
        tw: Math.random() * TAU,
        sf: o.sf0 == null ? 0 : o.sf0 + Math.random() * (o.sf1 - o.sf0)
      };
      parts.push(d);
      for (let k = 0; k < 3; k++) col[i * 3 + k] = o.color[k];
      siz[i] = d.sz;
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    geo.setAttribute('color', new T.BufferAttribute(col, 3));
    geo.setAttribute('alpha', new T.BufferAttribute(alp, 1));
    geo.setAttribute('size', new T.BufferAttribute(siz, 1));
    const mat = new T.ShaderMaterial({
      vertexShader: VX_VERT, fragmentShader: VX_FRAG,
      uniforms: { uPR: { value: 1 } },
      transparent: true, depthWrite: false,
      blending: T.AdditiveBlending, fog: false
    });
    const pts = new T.Points(geo, mat);
    pts.name = 'vx-' + o.kind + (o.side ? (o.side > 0 ? '-r' : '-l') : '') + '-' + o.idx;
    pts.frustumCulled = false;
    pts.visible = false;
    pts.renderOrder = 7;
    scene.add(pts);
    o.N = N; o.pos = pos; o.col = col; o.alpha = alp; o.size = siz;
    o.geo = geo; o.line = pts; o.parts = parts;
    return o;
  }

  /* 涡的起点在机体局部坐标里（翼尖、垂尾尖…），机体又在 flightRig 里随俯仰角转。
     涡虽然挂在 scene 上（尾迹不该跟着机体俯仰），但**起点**必须跟着机体走，
     所以每帧把局部点换算到世界坐标：绕 z=-3.05 的主起落架接地点转 -pitch，
     再抬到当前高度。少算这一项，涡就会贴在离机体 78 m 的地面上。 */
  function vxOrigin(x, y, z, s) {
    const a = -s.pitch * DEG;
    const ca = Math.cos(a), sa = Math.sin(a);
    const zr = z + 3.05;
    return {
      x: x,
      y: s.alt + y * ca - zr * sa,
      z: FLIGHT_PIVOT_Z + y * sa + zr * ca
    };
  }

  /* 涡核半径：湍流扩散 √s 律 */
  function vxCoreR(cfg, s) {
    return cfg.r0 + cfg.kr * Math.sqrt(Math.max(0, s));
  }

  /* 相位 θ(s) = ∫₀ˢ ω(s′)/V ds′，ω = Γ/(2π r_p²)，r_p = .58·r_c
     ∫ds/(a+b√s)² 有闭式解 → 下面的 F(s)。远场自动趋近 ln 型（螺距 ∝ s）。 */
  function vxF(cfg, s) {
    const a = cfg.r0, b = cfg.kr;
    const q = Math.sqrt(Math.max(0, s));
    const u = a + b * q;
    return (2 / (b * b)) * (Math.log(u / a) + a / u - 1);
  }
  function vxPhase(cfg, s) {
    /* 用 cfg.len 处的总相位把 F 归一化到 cfg.turns 圈 */
    return cfg.turns * TAU * vxF(cfg, s) / vxF(cfg, cfg.len);
  }

  function buildVortices() {
    vortices = [];
    /* 颜色走"淡"的一侧：加色混合下粒子的亮度靠自身 RGB 撑，给饱和色会
       在核心处叠成一块死白，反而看不出层次。 */
    const TIP = [.60, .86, 1.00];
    const TIPCORE = [.84, .94, 1.00];
    const FIN = [.66, .89, 1.00];
    const STAB = [.62, .87, 1.00];
    const SHEET = [.54, .80, .98];

    [1, -1].forEach(function (side) {
      const cfg = VX.tip;
      /* 螺旋壳层 + 一点点更细的核心雾：两团共用同一条几何，只是半径倍数
         和尺寸不同，合起来才像一根"外面在转、里面是白绳"的涡。 */
      vortices.push(vxCloud({
        kind: 'tip', side: side, idx: 0, cfg: cfg, sgn: -side, n: 900,
        strands: 3, jit: .44, rf0: .88, rf1: 1.10,
        color: TIP, size: .15, op: cfg.op * .85
      }));
      vortices.push(vxCloud({
        kind: 'tip', side: side, idx: 1, cfg: cfg, sgn: -side, n: 430,
        rf0: .12, rf1: .62,
        color: TIPCORE, size: .12, op: cfg.op * .52
      }));
      /* 后缘涡面：粒子从后缘脱出，沿卷起路径绕进翼尖涡 */
      vortices.push(vxCloud({
        kind: 'sheet', side: side, idx: 0, cfg: cfg, sgn: -side, n: 56,
        sf0: .775, sf1: .978, strands: 0, color: SHEET, size: .12, op: .26
      }));
    });
    /* 垂尾翼尖同样拖涡：真机机尾后方不是"真空" */
    vortices.push(vxCloud({
      kind: 'fin', side: 0, idx: 0, cfg: VX.fin, sgn: 1, n: 180,
      strands: 3, jit: .22, color: FIN, size: .12, op: VX.fin.op * .85
    }));
    /* 平尾翼尖涡：强度低，但真机尾后确实看得到两股细的 */
    [1, -1].forEach(function (side) {
      vortices.push(vxCloud({
        kind: 'stab', side: side, idx: 0, cfg: VX.stab, sgn: -side, n: 90,
        strands: 2, jit: .24, color: STAB, size: .10, op: VX.stab.op * .85
      }));
    });
  }

  /* 把粒子摆到涡面上。t 是累加的显示时间，u = 初位 + t/traverse 后取小数，
     于是一个粒子走完整个束就回到起点 —— 首尾都用 sin(πu) 收到 0，
     衔接处看不出来。 */
  /* 亮度：起点（翼尖）附近最浓，往下游按 (1-u)^.55 变淡 —— 烟线照片就是
     这样，涡量没有减少，只是核在扩散、染色质点在同样的视体积里摊薄了。
     最前面 10% 再快速收一下，粒子"从翼尖生出来"才不突兀。 */
  const _vxFade = function (u) {
    /* 指数取 .28 而不是 .55：指数太大时只有最前面一小段亮，900 颗粒子
       里能看见的不到三分之一，束会显得又短又稀。
       末端最后 18% 再单独收一次 —— 只有 (1−u)^.28 的话，u=0.9 还有 0.52，
       一群粒子走到 u=1 直接消失，尾巴会被看出一个硬边。 */
    return Math.pow(1 - u, .28) * Math.min(1, u / .08) * Math.min(1, (1 - u) / .18);
  };

  function vxUpdateCloud(v, op, cp, s, t) {
    const cfg = v.cfg, N = v.N, pos = v.pos, alp = v.alpha, parts = v.parts;
    const org = vxOrigin(cfg.x * v.side, cfg.y, cfg.z, s);
    const span = cfg.len;
    for (let i = 0; i < N; i++) {
      const d = parts[i];
      let u = d.s0 + t / VX.traverse;
      u -= Math.floor(u);
      const ss = u * span;
      const r = VX.rpK * vxCoreR(cfg, ss) * d.rf;
      const th = d.ph + v.sgn * vxPhase(cfg, ss);
      const x = org.x + v.sgn * Math.cos(th) * r;
      const y = org.y - cfg.drop * ss + Math.sin(th) * r;
      const z = org.z - ss;
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
      const dx = x - cp.x, dy = y - cp.y, dz = z - cp.z;
      const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
      /* 近的稍亮、远的稍暗：给一团同色粒子一点纵深，否则读起来是一张贴片 */
      const near = clamp(1.52 - dist / 108, .46, 1.08);
      const tw = .84 + .16 * Math.sin(t * 2.1 + d.tw);
      alp[i] = op * _vxFade(u) * near * tw;
    }
  }

  /* 后缘涡面：从后缘出发，约一个展长内卷进翼尖涡 */
  function vxUpdateSheet(v, op, cp, s, t) {
    const cfg = v.cfg, N = v.N, pos = v.pos, alp = v.alpha, parts = v.parts;
    const org = vxOrigin(cfg.x * v.side, cfg.y, cfg.z, s);
    const MIX = 8;
    for (let i = 0; i < N; i++) {
      const d = parts[i];
      let u = d.s0 + t / VX.traverse;
      u -= Math.floor(u);
      const ss = u * cfg.len;
      /* dv = 这个展向站离翼尖多远（0 在翼尖）。越靠翼尖的涡量越早卷进去 */
      const dv = (0.982 - d.sf) / .267;
      const st = model.wingStation(v.side, d.sf);
      const te = vxOrigin(st.x, st.y, st.le - st.chord, s);
      /* 卷起完成度：0 = 还是一条平直的涡面，1 = 已经绕到涡核上 */
      const w0 = clamp(ss / MIX, 0, 1);
      const e = w0 * w0 * (3 - 2 * w0);
      const rc = vxCoreR(cfg, ss);
      const rh = rc * (1 + .90 * dv * (1 - .86 * e));
      const th = d.ph + v.sgn * (vxPhase(cfg, ss) - dv * 1.25 * TAU * (1 - .35 * e));
      const x = mixN(te.x, org.x + v.sgn * Math.cos(th) * rh, e);
      const y = mixN(te.y, org.y - cfg.drop * ss + Math.sin(th) * rh, e);
      const z = mixN(te.z, org.z - ss, e);
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
      const dx = x - cp.x, dy = y - cp.y, dz = z - cp.z;
      const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
      const near = clamp(1.52 - dist / 108, .46, 1.08);
      alp[i] = op * _vxFade(u) * near;
    }
  }

  let vxClock = 0;

  function updateVortices(dt, s) {
    const cp = camera.position;
    /* 涡的强度跟着升力走，不是跟着空速：升力 ∝ V²C_L，但演示里 V 与 C_L 同步涨，
       所以用空速做代理，再乘离地高度门限（贴地时涡还没形成） */
    const strength = clamp((s.speed - 30) / 42, 0, 1) * clamp(s.alt / 3.2, 0, 1);
    if (!state.vortexLines) {
      for (let k = 0; k < vortices.length; k++) vortices[k].line.visible = false;
      return;
    }
    vxClock += dt;
    const pr = Math.min(window.devicePixelRatio || 1, 1.7);
    for (let k = 0; k < vortices.length; k++) {
      const v = vortices[k];
      const op = strength * v.op;
      if (op < .012) { v.line.visible = false; continue; }
      v.line.visible = true;
      v.line.material.uniforms.uPR.value = pr;
      if (v.kind === 'sheet') vxUpdateSheet(v, op, cp, s, vxClock);
      else vxUpdateCloud(v, op, cp, s, vxClock);
      v.geo.attributes.position.needsUpdate = true;
      v.geo.attributes.alpha.needsUpdate = true;
    }
  }

  /* ---------------- 机翼流场：升力分流 + 流动可视化 ----------------
     机翼表面流线：上表面贴面加速（静压低）、下表面减速（静压高），
     到后缘汇合并整体下偏（下洗）。流线直接调模型自己的翼型函数
     wingSurfacePoint() 生成，浮在蒙皮上方 28 mm —— 这个高度刚好跨过
     翼上加油口盖（顶面 +21 mm），不会穿任何小件。 */
  /* ================= 机翼表面流线 =================

     上一版是"手画的路径"：展向漂移 drift、法向抖动 wobble、尾流下垂 downwash、
     外翼收缩 wakeOut 全是拍出来的常数，再让一个亮点沿固定路径跑。看起来像风，
     但和机翼在干什么没关系 —— 改变迎角，流线形状一模一样。

     这一版改成从速度场积分：
     ① 贴面段：弦向速度取**当地翼型的面板法解**（AERO.solveSection 给出的
        |Vt(u)| 分布），展向速度取后掠角决定的横流分量 V·sinΛ。于是
        "上表面加速、下表面减速、前缘驻点、气流沿翼面斜着往外甩"都是算出来的，
        迎角一变，整条线跟着变。
     ② 尾流段：从后缘进入自由流场，用马蹄涡格的 Biot–Savart 诱导速度做 RK4 积分，
        下洗、涡面卷起、向翼尖汇集全都由环量分布自己长出来。
     ③ 动画按"沿流线的累计时间"推进：速度快的地方亮点跑得快，驻点附近几乎不动，
        不需要再给每条线编一个假速度。

     参考：Hess & Smith (1967)；Anderson《Fundamentals of Aerodynamics》5.3；
     Katz & Plotkin《Low-Speed Aerodynamics》ch.10（马蹄涡与 Biot–Savart）。 */

  const WING_FLOW = {
    spansUp: [.24, .30, .36, .42, .48, .54, .60, .66, .72, .78, .83, .88],
    spansLo: [.36, .44, .52, .60, .68, .76, .84],
    uEnd: .98,
    lead: .55,          // 前缘之前的来流段（弦长倍数）
    lift: .028,         // 离蒙皮高度
    width: .030,        // 流线带半宽
    surfPts: 34,        // 贴面段采样数
    wakePts: 16,        // 尾流段采样数
    wakeLen: 2.2,       // 尾流段长度（弦长倍数）
    wakeRamp: 1.1,      // 翼尖卷起强度成形所需的弦长
    demoSweep: 25 * DEG,/* A320 四分之一弦后掠角 */
    demoV: 78,
    demoCl: 1.02        /* 风洞演示用的升力系数（进近构型） */
  };
  /* 颜色直接给 sRGB 分量，不走 THREE.Color：自定义着色器不做色彩空间转换 */
  const WF_UP = [.07, .34, .74];
  const WF_LO = [.90, .44, .10];
  const WF_VERT = [
    'attribute vec3 color;',
    'attribute float alpha;',
    'varying vec3 vColor;',
    'varying float vAlpha;',
    'void main() {',
    '  vColor = color;',
    '  vAlpha = alpha;',
    '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
    '}'
  ].join('\n');
  const WF_FRAG = [
    'varying vec3 vColor;',
    'varying float vAlpha;',
    'void main() {',
    '  gl_FragColor = vec4(vColor, vAlpha);',
    '}'
  ].join('\n');

  let wingFlow = null;
  let wingSec = null;        // 断面板解缓存
  let wingSecAoa = 999;
  let wingAoa = 999;
  let wingV = 0;

  /* 三维机翼把气流往下压的角度（下洗角）。
     椭圆载荷：Γ(θ)=Γ0·sinθ 时下洗沿展向是**常数** w = −Γ0/(2b)，
     而 Γ0 = 4L/(ρVπb)，L = ½ρV²S·CL，代进去正好化简成
        ε = |w|/V = CL/(π·AR)，  AR = b²/S
     （Anderson《Fundamentals of Aerodynamics》5.3.1；Katz & Plotkin ch.8）。
     它只跟 CL 和展弦比有关，跟速度无关 —— 这是气动的几何量，不是"感觉"。
     A320：AR = 35.8²/122.6 = 10.46，CL 1.02 → ε = 1.78°。 */
  function wingWashAngle(cl) {
    const b = 35.8, S = 122.6;
    const AR = b * b / S;
    return -cl / (Math.PI * AR);
  }

  /* 翼尖涡：自由涡片从后缘拖出去后被两个集中涡卷进去。
     Van Dyke《An Album of Fluid Motion》里那张机翼烟线照片上，从后缘流出的
     烟线是**向外张开**、汇进翼尖涡的（Cantwell, AA200 Ch.12 解读该图时点的
     正是这一条）。这是尾迹最显眼的特征 —— 上一版把尾迹画成一束平行条纹，
     假就假在这儿：真实的尾迹是"被翼尖拽着往外卷"的。
     单个半无限直线涡（涡轴沿 +x 的下游，即 −z 方向）：
       V = Γ/(4πr)·(1 + d/√(r²+d²))，d 是取样点离尾缘的下游距离；
     涡核内换成刚体旋转（Rankine），免得 1/r 在轴线附近炸掉。
     强度沿下游从 0 长到 1：Chow 等人的烟线/PIV 都显示次涡与剪切层要在大约
     一个弦长里才并进主涡，后缘处立刻出全强度的涡是错的。 */
  function wingTipVortices(v, cl) {
    if (!model || !model.wingStation) return null;
    const rho = 1.225, S = 122.6, b = 35.8;
    const L = .5 * rho * v * v * S * cl;
    const g0 = 4 * L / (rho * v * Math.PI * b);      /* Γ0 = 4L/(ρVπb) */
    const list = [];
    [1, -1].forEach(function (side) {
      const st = model.wingStation(side, 1);
      /* 强度取 −Γ0·side：附着涡沿展向是**一根**连续涡，从右翼尖经翼根
         到左翼尖。右翼的节点是从翼根排到翼尖（+x 方向）、左翼是从翼根排到
         翼尖（−x 方向），所以两侧的环量符号必须相反。写成同一个 −Γ0 的话，
         左翼尖涡会反号，两涡之间就变成上洗 —— 那等于画出负升力。 */
      list.push({
        x: st.x, y: st.y, z: st.le - st.chord,
        g: -g0 * side, rc: .030 * b
      });
    });
    return list;
  }
  function tipVortexVel(tip, px, py, pz, out, ramp) {
    for (let i = 0; i < tip.length; i++) {
      const tv = tip[i];
      const dx = px - tv.x, dy = py - tv.y;
      const r2 = dx * dx + dy * dy;
      const r = Math.sqrt(r2) || 1e-6;
      const d = Math.max(0, tv.z - pz);
      const fac = 1 + d / Math.hypot(r, d + 1e-9);
      const rr = Math.max(r2, tv.rc * tv.rc);
      const k = tv.g * fac * ramp / (4 * Math.PI * rr);
      out[0] += k * dy;
      out[1] += -k * dx;
    }
  }

  /* 断面板解 → 上/下表面 |V|/V∞ 随弦向位置 u 的查表 */
  function wingSection(aoa) {
    if (wingSec && Math.abs(aoa - wingSecAoa) < .4) return wingSec;
    if (!window.AERO) return null;
    const c = AERO.contour(72, .142, .014);
    const sol = AERO.solveSection(c, aoa);
    const m = c.n / 2;
    const up = [], lo = [];
    for (let i = 0; i < sol.n; i++) {
      const u = sol.geo[i].cx;
      const s = Math.min(3.2, Math.abs(sol.vt[i]));
      if (i < m) lo.push([u, s]); else up.push([u, s]);
    }
    const sortU = function (a, b) { return a[0] - b[0]; };
    up.sort(sortU); lo.sort(sortU);
    wingSec = { up: up, lo: lo, cl: sol.cl };
    wingSecAoa = aoa;
    return wingSec;
  }
  function secSpeed(tab, u) {
    if (!tab || !tab.length) return 1;
    if (u <= tab[0][0]) return tab[0][1];
    for (let i = 1; i < tab.length; i++) {
      if (u <= tab[i][0]) {
        const t = (u - tab[i - 1][0]) / Math.max(1e-6, tab[i][0] - tab[i - 1][0]);
        return mixN(tab[i - 1][1], tab[i][1], t);
      }
    }
    return tab[tab.length - 1][1];
  }

  /* 一条流线：后缘 → 前缘（贴面，逆向积分）→ 再补一段直线来流 → 后缘 → 尾流。
     为什么从后缘倒着播：上下表面的流线本来就该在后缘汇成一点（Kutta 条件）。
     从前往后播两条线，上表面跑得快、下表面慢，展向漂移量不一样，到后缘必然
     错开，几十条一起看就是"后缘有一道撕开的口子"。锚在后缘就没有这个问题。 */
  const _tipv = [0, 0];
  function traceWingLine(side, s0, upper, ctx) {
    const P = model.wingSurfacePoint;
    const st0 = model.wingStation(side, s0);
    const pts = [], spd = [], uArr = [], fade = [];

    /* ① 贴面段：从后缘往上游积到前缘。
       du/dt = Vu/c，ds/dt = Vs/(半展长)；Vu 来自面板解，不是常数。 */
    const spanLen = Math.abs(model.wingStation(side, 1).x - model.wingStation(side, 0).x);
    const sinSw = Math.sin(WING_FLOW.demoSweep);
    const dl = st0.chord / WING_FLOW.surfPts;
    const tab = upper ? ctx.sec.up : ctx.sec.lo;
    let s = s0, u = .985;
    for (let i = 0; i < WING_FLOW.surfPts * 2; i++) {
      const vu = Math.max(.22, secSpeed(tab, u));
      const mag = Math.hypot(vu, sinSw) || 1;
      pts.push(P(side, s, u, upper, WING_FLOW.lift));
      spd.push(ctx.v * vu);
      uArr.push(u);
      fade.push(1);
      u -= vu / st0.chord * dl / mag;
      s -= sinSw / spanLen * dl / mag;
      if (u <= .012) break;
    }
    const te = pts[0].clone();          /* 第一个点就是后缘 */

    /* ② 上游来流：均匀流，流线就是直线，沿来流倒推即可。
       以前在这里给上下表面各加了一个法向抬升，结果每条线到前缘都要"跳"一下，
       几十条一起看就是一片锯齿 —— 那不是气流，是画法的接缝。 */
    const lep = pts[pts.length - 1];
    const leadLen = st0.chord * WING_FLOW.lead;
    for (let i = 1; i <= 4; i++) {
      pts.push(new T.Vector3(lep.x, lep.y, lep.z + leadLen * i / 4));
      spd.push(ctx.v);
      uArr.push(-1);
      fade.push(.55);
    }

    /* ③ 反转，读起来就是「风从上游来 → 贴面 → 后缘」 */
    pts.reverse(); spd.reverse(); uArr.reverse(); fade.reverse();

    /* ④ 尾流段：后缘之后是自由涡片，沿流线走。
       涡片是"物质面"，流线就躺在它上面，法向穿流为零。所以**不能**拿离散
       涡丝的 1/r 去积它自己的场：取样点落在涡片上，那里的速度是 ±γ/2 的跳跃，
       离散以后只会被最近那几条涡丝拽着上下乱飞（上一版就是这样，尾迹一路
       往上飘 0.8 m，等于画出了一片负升力）。
       改用自由涡片自己的两个集中涡：它们把涡片中间压下去（两涡之间是下洗，
       展向拉平成 −Γ0/(2b)，正好是椭圆载荷的下洗公式），把涡片两边往外卷
       —— 这就是 Van Dyke 那张烟线照片里"烟线从后缘向外张开、汇进翼尖涡"。 */
    const dt = st0.chord * WING_FLOW.wakeLen / WING_FLOW.wakePts / Math.max(1e-3, ctx.v);
    let p = te.clone();
    for (let i = 1; i <= WING_FLOW.wakePts; i++) {
      const dz = Math.max(0, te.z - p.z);
      _tipv[0] = _tipv[1] = 0;
      if (ctx.tip) {
        /* 卷起强度随下游距离增长：约一个弦长成形（Chow 等人的烟线/PIV 都显示
           次涡与剪切层要在一个弦长里才并进主涡，后缘处立刻给全强度是错的） */
        const ramp = Math.min(1, dz / (st0.chord * WING_FLOW.wakeRamp));
        tipVortexVel(ctx.tip, p.x, p.y, p.z, _tipv, ramp);
      }
      p = new T.Vector3(
        p.x + _tipv[0] * dt,
        p.y + _tipv[1] * dt,
        p.z - ctx.v * dt
      );
      pts.push(p);
      spd.push(ctx.v);
      uArr.push(2);
      fade.push(Math.pow(1 - i / (WING_FLOW.wakePts + 1), 1.5));
    }

    /* 累计时间：动画按它推进，速度快的段落亮点自然跑得快 */
    const tms = [0];
    for (let i = 1; i < pts.length; i++) {
      const d = pts[i].distanceTo(pts[i - 1]);
      tms.push(tms[i - 1] + d / Math.max(1e-3, spd[i - 1]));
    }
    const total = tms[tms.length - 1] || 1;

    return {
      side: side, upper: upper, pts: pts, spd: spd, u: uArr, fade: fade,
      tn: tms.map(function (v) { return v / total; }),
      phase: (Math.random() * .7)
    };
  }

  function buildWingFlow() {
    if (!model || !model.wingSurfacePoint) return;
    const sec0 = wingSection(6);
    const ctx = {
      v: WING_FLOW.demoV, sec: sec0,
      tip: wingTipVortices(WING_FLOW.demoV, sec0 ? sec0.cl : WING_FLOW.demoCl)
    };
    const lines = [];
    [true, false].forEach(function (upper) {
      const spans = upper ? WING_FLOW.spansUp : WING_FLOW.spansLo;
      spans.forEach(function (s) {
        [-1, 1].forEach(function (side) {
          lines.push(traceWingLine(side, s, upper, ctx));
        });
      });
    });
    const maxPts = lines.reduce(function (m, l) { return Math.max(m, l.pts.length); }, 0);

    const pos = new Float32Array(lines.length * maxPts * 2 * 3);
    const col = new Float32Array(lines.length * maxPts * 2 * 3);
    const alp = new Float32Array(lines.length * maxPts * 2);
    const idx = [];
    const w = WING_FLOW.width;
    let v = 0;
    lines.forEach(function (l) {
      l.start = v;
      l.cap = maxPts;
      const c = l.upper ? WF_UP : WF_LO;
      for (let i = 0; i < maxPts; i++) {
        const o = v * 3;
        col[o] = c[0]; col[o + 1] = c[1]; col[o + 2] = c[2];
        col[o + 3] = c[0]; col[o + 4] = c[1]; col[o + 5] = c[2];
        if (i < maxPts - 1) idx.push(v, v + 2, v + 1, v + 1, v + 2, v + 3);
        v += 2;
      }
    });
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    geo.setAttribute('color', new T.BufferAttribute(col, 3));
    geo.setAttribute('alpha', new T.BufferAttribute(alp, 1));
    geo.setIndex(idx);
    const mat = new T.ShaderMaterial({
      vertexShader: WF_VERT, fragmentShader: WF_FRAG,
      transparent: true, depthWrite: false, depthTest: true, fog: false,
      side: T.DoubleSide
    });
    const mesh = new T.Mesh(geo, mat);
    mesh.name = 'wing-flow';
    mesh.frustumCulled = false;
    mesh.renderOrder = 6;
    mesh.visible = false;
    model.root.add(mesh);

    wingFlow = {
      mesh: mesh, geo: geo, pos: pos, alpha: alp, lines: lines,
      maxPts: maxPts, width: w, intensity: 0, uiClock: 0, built: false
    };
    writeWingFlow();
  }

  /* 把流线的点位写进三角带。每点两个顶点：沿"切线 × 视线"撑开，
     这样带宽永远正对相机，不会因为视角变化细成头发丝。 */
  const _ft = new T.Vector3(), _fv = new T.Vector3(), _fo = new T.Vector3();
  function writeWingFlow() {
    if (!wingFlow) return;
    const w = wingFlow.width, pos = wingFlow.pos;
    const cam = camera.position;
    wingFlow.lines.forEach(function (l, li) {
      /* start 必须按序号现算：重算流线时 lines 是新建的对象，旧 start 已经没了 */
      l.start = li * wingFlow.maxPts * 2;
      const n = l.pts.length;
      for (let i = 0; i < n; i++) {
        const p = l.pts[i];
        const a = l.pts[Math.max(0, i - 1)], b = l.pts[Math.min(n - 1, i + 1)];
        _ft.subVectors(b, a);
        if (_ft.lengthSq() < 1e-12) _ft.set(0, 0, -1);
        const onSkin = l.u[i] >= 0 && l.u[i] <= 1;
        if (onSkin) {
          /* 贴面段：带宽在**翼面内**撑开（切线 × 翼面法向），
             千万不能用"切线 × 视线" —— 掠射角下这个叉积会翻号，
             一根带子就长成一片花瓣，几十根叠起来像编织物。 */
          _fv.set(0, l.upper ? 1 : -1, 0);
          _fo.crossVectors(_ft, _fv);
          if (_fo.lengthSq() < 1e-10) _fo.set(0, 0, 1);
        } else {
          /* 尾流段在自由空间里，按视线撑开才始终正对相机 */
          _fv.subVectors(cam, p);
          _fo.crossVectors(_ft, _fv);
          if (_fo.lengthSq() < 1e-10) _fo.set(1, 0, 0);
        }
        _fo.normalize().multiplyScalar(w);
        const o = (l.start + i * 2) * 3;
        pos[o] = p.x - _fo.x; pos[o + 1] = p.y - _fo.y; pos[o + 2] = p.z - _fo.z;
        pos[o + 3] = p.x + _fo.x; pos[o + 4] = p.y + _fo.y; pos[o + 5] = p.z + _fo.z;
      }
      /* 尾点之后的容量清成退化三角形（两点重合，不占像素） */
      for (let i = n; i < wingFlow.maxPts; i++) {
        const o = (l.start + i * 2) * 3;
        pos[o] = pos[o + 3] = l.pts[n - 1].x;
        pos[o + 1] = pos[o + 4] = l.pts[n - 1].y;
        pos[o + 2] = pos[o + 5] = l.pts[n - 1].z;
      }
    });
    wingFlow.geo.attributes.position.needsUpdate = true;
    wingFlow.built = true;
  }

  /* 一条流线上某点的亮度：k 是"归一化累计时间"，推进 phase 即"流过去" */
  function flowGlow(k, freq) {
    const c = Math.cos((k - .5) * Math.PI * 2 * (freq || 1));
    return c > 0 ? Math.pow(c, 7) : 0;
  }

  function updateWingFlow(dt) {
    if (!wingFlow) return;
    const fly = state.flight && state.flight.active;
    const on = state.wingFlow.on;
    const v = fly ? state.flight.speed : (on ? WING_FLOW.demoV : 0);
    let target = 0;
    if (fly || on) target = clamp((v - 10) / 26, 0, 1) * (on ? 1.08 : .86);
    if (!state.wingLines) target = 0;
    wingFlow.intensity += (target - wingFlow.intensity) * (1 - Math.exp(-dt * 2.8));
    const gain = wingFlow.intensity;

    const aoa = fly
      ? clamp(state.flight.pitch - (state.flight.alt > 2 ? 2.4 : 0), -4, 16)
      : 6;

    if (on) drawFlowSection(dt, aoa, v / FPS2MPS);

    const show = gain > .012;
    wingFlow.mesh.visible = show;
    if (!show) return;

    /* 迎角或速度变了就重算流线：贴面速度来自面板法，不是常数 */
    if (!wingFlow.built || Math.abs(aoa - wingAoa) > .5 || Math.abs(v - wingV) > 3) {
      const sec = wingSection(aoa);
      const ctx = {
        v: v, sec: sec,
        tip: wingTipVortices(v, sec ? sec.cl : WING_FLOW.demoCl)
      };
      if (sec) {
        wingFlow.lines = [];
        [true, false].forEach(function (upper) {
          const spans = upper ? WING_FLOW.spansUp : WING_FLOW.spansLo;
          spans.forEach(function (s) {
            [-1, 1].forEach(function (side) {
              wingFlow.lines.push(traceWingLine(side, s, upper, ctx));
            });
          });
        });
        writeWingFlow();
      }
      wingAoa = aoa;
      wingV = v;
    }

    const slat = fly ? state.flight.slat : 0;
    const flap = fly ? state.flight.flap : 0;
    const slatCut = .012 + slat * .150;
    const flapCut = WING_FLOW.uEnd - flap * .34;
    const alp = wingFlow.alpha;
    const lines = wingFlow.lines;

    for (let li = 0; li < lines.length; li++) {
      const l = lines[li];
      l.phase = (l.phase + dt * .30) % 1;
      const N = l.pts.length;
      for (let i = 0; i < N; i++) {
        const k = ((l.tn[i] - l.phase) % 1 + 1) % 1;
        const uu = l.u[i];
        let m = 1;
        if (uu >= 0 && uu <= 1) {
          if (uu < slatCut) m = clamp((uu - slatCut + .05) / .05, 0, 1);
          if (uu > flapCut) m *= clamp((flapCut + .09 - uu) / .09, 0, 1);
        }
        const a = gain * (.52 + .54 * flowGlow(k, l.upper ? 2 : 1)) * m * (l.fade[i] || 0);
        alp[l.start + i * 2] = a;
        alp[l.start + i * 2 + 1] = a;
      }
      for (let i = N; i < wingFlow.maxPts; i++) {
        alp[l.start + i * 2] = 0;
        alp[l.start + i * 2 + 1] = 0;
      }
    }
    wingFlow.geo.attributes.alpha.needsUpdate = true;

    wingFlow.uiClock += dt;
    if (wingFlow.uiClock > .15) {
      wingFlow.uiClock = 0;
      if (dom.fsReadout) {
        dom.fsReadout.textContent = (fly ? 'FOLLOWING FLIGHT' : 'WIND TUNNEL') +
          ' · α ' + aoa.toFixed(1) + '° · ' + Math.round(v / FPS2MPS) + ' kt';
      }
    }
  }

  /* ---------------- 机翼断面流场（2D 风洞剖面） ----------------
     要的是"断面图里风怎么流过机翼"的动态图示，不是 3D 上的示意箭头。
     所以这里独立算一个二维流场：
     - 翼型用模型同一套厚度/弯度公式，形状和机体一致；
     - 速度场 = 均匀来流 + 弦向薄翼涡分布（γ(θ)=2V(α-dy/dx)(1+cosθ)/sinθ，
       自带后缘 Kutta 条件）+ 厚度源分布（段强度 2V·Δt）。只加涡的话
       远场流线碰不到翼型，画出来是一把平行直线，完全不像风洞；
     - 流线从上游播撒后沿速度场积分，落进翼型内部就钳到表面并强制前移，
       于是流线贴着翼型绕过去 —— 就是风洞照片里那层贴体流线。
     迎角变化超过 0.35° 才重算，绘制每帧只做描边，开销可控。 */

  const FS = {
    W: 1040, H: 600,
    x0: -.34, x1: 1.50,
    tc: .142, cam: .014,
    step: .008,
    steps: 460
  };
  let fsCtx = null;
  let fsStream = null;
  let fsAoa = 999;
  let fsWakeT = 0;      // 尾迹涡街的推进相位

  function fsFoilY(u, upper) {
    const yc = FS.cam * 4 * u * (1 - u);
    const yt = 5 * FS.tc * (0.2969 * Math.sqrt(u) - .1260 * u -
      .3516 * u * u + .2843 * u * u * u - .1015 * u * u * u * u);
    return yc + (upper ? 1 : -1) * yt;
  }

  function fsThick(u) {
    if (u <= 0 || u >= 1) return 0;
    return 5 * FS.tc * (0.2969 * Math.sqrt(u) - .1260 * u -
      .3516 * u * u + .2843 * u * u * u - .1015 * u * u * u * u);
  }

  /* 尾迹中心线：后缘之后先顺后缘角偏一点，随即趋于水平。
     二维翼型**没有下洗**（下洗是有限翼展拖出尾涡才有的），远场尾迹必须
     平行来流；写成恒定斜率会让尾迹一路斜到画面外，那是把机翼当成斜板。 */
  function fsWakeY(x, aoa) {
    const w = Math.max(0, x - 1);
    const L = .20;
    return -.20 * Math.sin(aoa * DEG) * L * (1 - Math.exp(-w / L));
  }
  /* 自相似平面尾流的标度律：半宽 Lw ∝ (x−xc)^0.5。
     +w0 是为了让"后缘处的零厚度"不要变成数学上的尖角：真值在这一格画幅里
     只有两三个像素，写成 .0062+….sqrt(w) 会在后缘出现一个无限斜率的尖，
     放大看就是一个楔子的尖端。 */
  function fsWakeHalf(x) {
    /* 尺幅是**夸张**过的：真值在后缘处只有 0.004c 左右，在这个画幅里不到
       两个像素，画出来就是一根针 —— 那不像尾迹，像扎在后缘上的刺。
       形状（√ 扩散）严格照标度律，只放大开头那一段的绝对厚度。 */
    return .052 * Math.sqrt(Math.max(0, x - 1) + .072);
  }
  /* 尾迹强度：中心亏损 Uw ∝ (x−xc)^−0.5（连续性要求 Uw·Lw = const）。
     再乘一个 5% 弦长的渐显 —— 上下表面的边界层是在后缘后方一小段里才合成
     一条尾迹的，画成"后缘一点凭空冒出一根白线"并不对。 */
  function fsWakeAmp(x) {
    const w = Math.max(0, x - 1);
    return .34 * clamp(w / .05, 0, 1) / (1 + 2.2 * Math.sqrt(w));
  }

  /* 速度场：面板法直接给。这里不再需要"均匀流 + 弦线奇点"那套近似，
     也不再需要把流线硬钳到表面上 —— 物面法向速度本来就被约束成 0。 */
  let fsSol = null, fsSolAoa = 999;
  function fsSolve(aoa) {
    if (!window.AERO) return null;
    if (fsSol && Math.abs(aoa - fsSolAoa) < .35) return fsSol;
    const geom = AERO.contour(96, FS.tc, FS.cam);
    fsSol = { geom: geom, sol: AERO.solveSection(geom, aoa), aoa: aoa };
    fsSolAoa = aoa;
    return fsSol;
  }

  function fsTrace(aoa) {
    const pack = fsSolve(aoa);
    const lines = [];
    if (!pack) { fsStream = { aoa: aoa, lines: lines, sol: null }; fsAoa = aoa; return; }
    const sol = pack.sol;

    /* 上游播撒：近壁 2 cm 一根，外围 6 cm 一根 */
    const seeds = [];
    for (let y = -.105; y <= .1055; y += .021) seeds.push(y);
    for (let y = -.48; y < -.112; y += .06) seeds.push(y);
    for (let y = .112; y <= .48; y += .06) seeds.push(y);
    const bounds = { x0: FS.x0, x1: FS.x1, y0: -.70, y1: .70 };

    seeds.forEach(function (y0) {
      const tr = AERO.traceStreamline(sol, FS.x0 + .02, y0, FS.step, FS.steps, bounds);
      if (tr.x.length < 8) return;
      /* 贴着翼面进来的那几条，到了后缘就"变成边界层"了 —— 后缘之后交给尾迹
         去画。不截断的话，几十条势流流线会全部穿过尾缘那一个点，在后方挤成
         一根"极细的三角楔子"：那是把无穷多条理想流线画进一张图产生的针尖，
         不是风。真实烟线在后缘是并成一条剪切层的。 */
      let cut = tr.x.length;
      for (let i = 0; i < tr.x.length; i++) {
        if (tr.x[i] >= 1.0) { if (Math.abs(tr.y[i]) < .058) cut = i + 1; break; }
      }
      const pts = [], spd = [];
      for (let i = 0; i < cut; i++) {
        pts.push(tr.x[i], tr.y[i]);
        spd.push(tr.sp[i]);
      }
      lines.push({ pts: pts, spd: spd, tt: tr.t, tn: normTime(tr.t), ph: Math.random(), wall: false });
    });

    /* 贴壁两条：直接取面元中点的切向速度 —— 是真正的表面流线，
       不再是"沿轮廓画一条偏移 .013 的假线"。 */
    [true, false].forEach(function (upper) {
      const pts = [], spd = [], tt = [];
      const m = sol.n / 2;
      const idx = [];
      for (let i = 0; i < sol.n; i++) idx.push(upper ? (i >= m ? i : -1) : (i < m ? i : -1));
      const list = [];
      for (let i = 0; i < sol.n; i++) {
        const isUpper = i >= m;
        if (isUpper !== upper) continue;
        if (sol.geo[i].cx < .008 || sol.geo[i].cx > .985) continue;
        list.push(i);
      }
      list.sort(function (a, b) {
        return upper ? (sol.geo[a].cx - sol.geo[b].cx) : (sol.geo[b].cx - sol.geo[a].cx);
      });
      let acc = 0;
      for (let k = 0; k < list.length; k++) {
        const q = sol.geo[list[k]];
        const off = upper ? .004 : -.004;
        const x = q.cx;
        const y = (upper ? 1 : -1) * 0 + 0;
        const px0 = q.cx, py0 = q.cy + off;
        if (k > 0) {
          const dx = px0 - pts[pts.length - 2], dy = py0 - pts[pts.length - 1];
          acc += Math.hypot(dx, dy) / Math.max(.05, Math.abs(sol.vt[list[k]]));
        }
        pts.push(px0, py0);
        spd.push(Math.abs(sol.vt[list[k]]));
        tt.push(acc);
      }
      lines.push({ pts: pts, spd: spd, tt: tt, tn: normTime(tt), ph: Math.random(), wall: true });
    });

    fsStream = { aoa: aoa, lines: lines, sol: sol };
    fsAoa = aoa;
  }

  /* 累计时间归一化到 0..1：亮点的位置按"走完这段要多久"分布，
     速度快的地方点稀、慢的地方点密 —— 这就是流线的物理含义。 */
  function normTime(tt) {
    const T = tt[tt.length - 1] || 1;
    const out = new Array(tt.length);
    for (let i = 0; i < tt.length; i++) out[i] = tt[i] / T;
    return out;
  }

  /* 压力系数：直接取面板解的 Cp（原来是一条手写的经验曲线，
     和旁边的流场各说各话）。 */
  function fsCp(u, upper, aoa) {
    if (!fsStream || !fsStream.sol) return 0;
    const sol = fsStream.sol, m = sol.n / 2;
    let best = 0, bd = 9e9;
    for (let i = 0; i < sol.n; i++) {
      if ((i >= m) !== !!upper) continue;
      const d = Math.abs(sol.geo[i].cx - u);
      if (d < bd) { bd = d; best = i; }
    }
    return sol.cp[best];
  }

  function fsInit() {
    const cv = dom.flowCanvas;
    if (!cv) return;
    fsCtx = cv.getContext('2d');
    fsCtx.lineJoin = 'round';
    fsCtx.lineCap = 'round';
  }

  function drawFlowSection(dt, aoa, vKt) {
    const ctx = fsCtx;
    if (!ctx) return;
    if (!fsStream || Math.abs(aoa - fsAoa) > .35) fsTrace(aoa);
    const W = FS.W, H = FS.H;
    const s = Math.min(W / (FS.x1 - FS.x0), H / 1.06);
    const px = function (x) { return W * .5 + (x - (FS.x0 + FS.x1) * .5) * s; };
    const py = function (y) { return H * .5 - y * s; };

    ctx.clearRect(0, 0, W, H);
    /* 风洞底色 + 细网格 */
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#071016');
    bg.addColorStop(1, '#04090c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(96, 168, 186, .10)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let gx = -.3; gx <= 1.5; gx += .1) {
      ctx.moveTo(px(gx), 0); ctx.lineTo(px(gx), H);
    }
    for (let gy = -.5; gy <= .5; gy += .1) {
      ctx.moveTo(0, py(gy)); ctx.lineTo(W, py(gy));
    }
    ctx.stroke();

    /* 流线：一条淡实线画路径，上面跑一串"粒子短划"。
       短划的位置按**累计时间**分布（tn），长度按当地速度给 ——
       所以上表面那层短划又长又稀（快），前缘驻点附近又短又挤（慢），
       后缘汇合处再拉长。这不是装饰，是把沿程速度画出来。 */
    const n = fsStream.lines.length;
    ctx.lineCap = 'round';
    const BEADS = 7;
    for (let i = 0; i < n; i++) {
      const l = fsStream.lines[i];
      const p = l.pts;
      ctx.beginPath();
      ctx.moveTo(px(p[0]), py(p[1]));
      for (let j2 = 2; j2 < p.length; j2 += 2) ctx.lineTo(px(p[j2]), py(p[j2 + 1]));
      ctx.strokeStyle = l.wall ? 'rgba(150, 240, 255, .40)' : 'rgba(124, 220, 240, .15)';
      ctx.lineWidth = l.wall ? 2.2 : 1.8;
      ctx.stroke();

      l.ph = (l.ph + dt * .34) % 1;
      const nP = p.length / 2;
      for (let b = 0; b < BEADS; b++) {
        const t01 = ((b / BEADS) + l.ph) % 1;
        /* 在 tn 里二分找区间 */
        let lo = 0, hi = nP - 1;
        while (lo < hi - 1) {
          const mid = (lo + hi) >> 1;
          if (l.tn[mid] <= t01) lo = mid; else hi = mid;
        }
        const t0 = l.tn[lo], t1 = l.tn[hi] || t0 + 1e-6;
        const f = clamp((t01 - t0) / Math.max(1e-9, t1 - t0), 0, 1);
        const x = mixN(p[lo * 2], p[hi * 2], f);
        const y = mixN(p[lo * 2 + 1], p[hi * 2 + 1], f);
        const sp = mixN(l.spd[lo], l.spd[hi], f);
        /* 短划长度 ∝ 当地速度 */
        const len = clamp(sp * .022, .004, .052);
        const dx = (p[hi * 2] - p[lo * 2]), dy = (p[hi * 2 + 1] - p[lo * 2 + 1]);
        const dl = Math.hypot(dx, dy) || 1e-6;
        ctx.beginPath();
        ctx.moveTo(px(x), py(y));
        ctx.lineTo(px(x + dx / dl * len), py(y + dy / dl * len));
        ctx.strokeStyle = l.wall ? 'rgba(232, 255, 255, .95)' : 'rgba(206, 250, 255, .78)';
        ctx.lineWidth = l.wall ? 3.0 : 2.4;
        ctx.stroke();
      }
    }
    ctx.lineCap = 'butt';

    /* ---- 尾迹 ----
       自相似平面尾流：u = U∞ − Uw(x)·exp(−(ξ/Lw)²)，Lw ∝ (x−xc)^0.5，
       连续性要求 Uw·Lw = const，于是 Uw ∝ (x−xc)^−0.5。
       附着流下这条尾迹是**定常**的薄剪切层，没有卡门涡街：NACA0012 的 CFD
       与实验都要到 α≈8~9° 才开始非定常脱落（低 Re 下 6~7°）。上一版在
       α=4~6° 就画一排交替脱落的大涡，等于把圆柱的尾流搬到了翼型上。 */
    if (state.wakeLines) {
      fsWakeT += Math.min(dt, .1);
      const wx0 = 1.0, wx1 = FS.x1, NWS = 34, NSEG = 9;

      /* 剪切层没有"边"。所以不描边、也不平铺填充，而是沿流向切 9 段，
         每段一条竖向渐变：中间浓、上下渐隐，强度按 1/√x 衰减。
         上一版给这条带子描了两条 1.2 px 的实线边，再加 15% 的平铺填充，
         在七八个像素宽的地方，眼睛读到的就是一个"极细的实心三角楔子"
         —— 空气不会长成楔子，它只会是一层越往下游越淡的剪切层。 */
      for (let seg = 0; seg < NSEG; seg++) {
        const xa = wx0 + (wx1 - wx0) * seg / NSEG;
        const xb = wx0 + (wx1 - wx0) * (seg + 1) / NSEG;
        const ya = fsWakeY(xa, aoa), yb = fsWakeY(xb, aoa);
        const ha = fsWakeHalf(xa), hb = fsWakeHalf(xb);
        const amp = fsWakeAmp((xa + xb) * .5);
        if (amp < .006) continue;
        const hm = Math.max(ha, hb);
        const g = ctx.createLinearGradient(0, py(ya + hm), 0, py(ya - hm));
        g.addColorStop(0, 'rgba(150,214,232,0)');
        g.addColorStop(.20, 'rgba(152,216,234,' + (amp * .34).toFixed(3) + ')');
        g.addColorStop(.40, 'rgba(166,224,240,' + (amp * .68).toFixed(3) + ')');
        g.addColorStop(.5, 'rgba(184,236,250,' + amp.toFixed(3) + ')');
        g.addColorStop(.60, 'rgba(166,224,240,' + (amp * .68).toFixed(3) + ')');
        g.addColorStop(.80, 'rgba(152,216,234,' + (amp * .34).toFixed(3) + ')');
        g.addColorStop(1, 'rgba(150,214,232,0)');
        ctx.beginPath();
        ctx.moveTo(px(xa), py(ya + ha));
        ctx.lineTo(px(xb), py(yb + hb));
        ctx.lineTo(px(xb), py(yb - hb));
        ctx.lineTo(px(xa), py(ya - ha));
        ctx.closePath();
        ctx.fillStyle = g;
        ctx.fill();
      }

      /* 中心流线：风洞里烟线被卷进尾迹时就是这个样子。小尺寸下全靠它
         把"后缘后面有东西在流"这句话说清楚，没有它就只剩一条淡带子。
         但它必须跟着尾迹强度一起衰减 —— 一条到画面边缘都一样亮的直线
         会读成一根扎在后缘上的针。 */
      ctx.beginPath();
      for (let i = 0; i <= NWS; i++) {
        const x = wx0 + (wx1 - wx0) * i / NWS;
        if (i === 0) ctx.moveTo(px(x), py(fsWakeY(x, aoa)));
        else ctx.lineTo(px(x), py(fsWakeY(x, aoa)));
      }
      ctx.strokeStyle = 'rgba(206,244,255,.13)';
      ctx.lineWidth = 1.1;
      ctx.stroke();

      /* 尾迹内部：几根几乎顺流的细丝 + 细碎的涡斑。
         湍流的尺度远小于尾迹宽度，所以线距必须大于振幅 —— 上一版 7 根大幅
         正弦，线距比振幅还小，交叉成了网格，读起来像铁网而不是空气。 */
      const rnd = function (i) {
        const v = Math.sin(i * 127.1 + 311.7) * 43758.5453;
        return v - Math.floor(v);
      };
      for (let k = 0; k < 5; k++) {
        const off = (k / 4) * 2 - 1;
        const ph = k * 1.3;
        const base = .17 + .10 * (1 - Math.abs(off));
        /* 分 4 段画、逐段跟着尾迹强度衰减：一根到边都一样亮的细线看着像
           焊在后缘上的一根针，不像在流场里被摊薄的东西。 */
        const CH = 4, PER = Math.ceil(28 / CH);
        for (let ch = 0; ch < CH; ch++) {
          const i0 = ch * PER, i1 = Math.min(28, i0 + PER);
          if (i1 <= i0) continue;
          ctx.beginPath();
          for (let i = i0; i <= i1; i++) {
            const u = i / 28;
            const x = wx0 + (wx1 - wx0) * u;
            const hw = fsWakeHalf(x);
            /* 振幅压到线距的四分之一以下，细丝才不会互相穿过 */
            const amp = hw * .05 * (1 - Math.abs(off) * .4);
            const y = fsWakeY(x, aoa) + off * hw * .74
                    + Math.sin(u * 7 + ph - fsWakeT * 1.6) * amp;
            if (i === i0) ctx.moveTo(px(x), py(y)); else ctx.lineTo(px(x), py(y));
          }
          const xm = wx0 + (wx1 - wx0) * (i0 + i1) / 56;
          ctx.strokeStyle = 'rgba(190, 238, 252, ' +
            (base * clamp(fsWakeAmp(xm) / .21, .18, 1.2)).toFixed(3) + ')';
          ctx.lineWidth = .9;
          ctx.stroke();
        }
      }
      /* 涡斑：十几段细短线，随主流向下游漂，只是让尾迹里有"活气"，
         不承担任何涡街的叙事 —— 那要等分离了才有。 */
      const span = wx1 - 1.004;
      for (let k = 0; k < 16; k++) {
        const sp = .10 + .16 * rnd(k * 7);
        const x = 1.004 + ((rnd(k * 3) * span + fsWakeT * sp) % span);
        const hw = fsWakeHalf(x);
        const yo = fsWakeY(x, aoa) + (rnd(k * 11) * 1.6 - .8) * hw * .82;
        const len = .010 + .016 * rnd(k * 13);
        ctx.beginPath();
        ctx.moveTo(px(x), py(yo));
        ctx.lineTo(px(x + len), py(yo + (rnd(k * 5) - .5) * .005));
        ctx.strokeStyle = 'rgba(200, 242, 254, ' + (.16 + .20 * rnd(k * 17)).toFixed(3) + ')';
        ctx.lineWidth = .9;
        ctx.stroke();
      }

      /* 分离涡街：α 过了约 9° 上表面剪切层才卷起脱落涡，强度随分离程度增长。
         附着流里一个涡都不该有 —— 这是上一版最根上的错。 */
      /* 分离强度按迎角算：9° 起，16° 全开 */
      const sep = clamp((aoa - 9) / 7, 0, 1);
      if (sep > .03) {
        const gap = .085;
        const drift = (fsWakeT * .16) % gap;
        ctx.lineCap = 'round';
        for (let i = 0; i < 6; i++) {
          const x = 1.02 + i * gap + drift;
          if (x > wx1 - .04) break;
          const w = x - 1;
          const hw = fsWakeHalf(x);
          /* 涡核要比尾迹半宽小：比带子还粗就成了贴在带子外的一串装饰圈 */
          const rad = Math.min(.030, hw * .62, .011 + w * .048) * (.72 + .38 * sep);
          const sgn = (i % 2) ? 1 : -1;
          const cy = fsWakeY(x, aoa) + sgn * rad * .55;
          const fade = clamp(1 - w / (wx1 - 1), 0, 1) * sep;
          const spin = fsWakeT * 2.4 * sgn + i * 2.1;
          for (let arm = 0; arm < 2; arm++) {
            const a0 = spin + arm * Math.PI;
            ctx.beginPath();
            for (let k2 = 0; k2 <= 20; k2++) {
              /* 1.6 圈：圈数少了是个逗号，看不到旋转 */
              const th = a0 + k2 / 20 * TAU * 1.6;
              const rr = rad * (.12 + .88 * (k2 / 20));
              const X = px(x + Math.cos(th) * rr);
              const Y = py(cy + Math.sin(th) * rr);
              if (k2 === 0) ctx.moveTo(X, Y); else ctx.lineTo(X, Y);
            }
            ctx.strokeStyle = 'rgba(200, 244, 255, ' + (.16 + .52 * fade).toFixed(3) + ')';
            ctx.lineWidth = 1.1;
            ctx.stroke();
          }
        }
        ctx.lineCap = 'butt';
      }
    }

    const NU = 84;
    ctx.beginPath();
    for (let i = 0; i <= NU; i++) {
      const u = i / NU;
      const X = px(u), Y = py(fsFoilY(u, true));
      if (i === 0) ctx.moveTo(X, Y); else ctx.lineTo(X, Y);
    }
    for (let i = NU; i >= 0; i--) {
      const u = i / NU;
      ctx.lineTo(px(u), py(fsFoilY(u, false)));
    }
    ctx.closePath();
    const foilFill = ctx.createLinearGradient(0, py(.1), 0, py(-.1));
    foilFill.addColorStop(0, '#b9cfd8');
    foilFill.addColorStop(1, '#7f939c');
    ctx.fillStyle = foilFill;
    ctx.fill();
    ctx.strokeStyle = 'rgba(226, 246, 252, .92)';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    /* 压力带画在翼型内侧：画在外侧会糊住贴面流线，那正是这张图最值得看的部分 */
    for (let side = 0; side < 2; side++) {
      const upper = side === 0;
      for (let i = 0; i < NU; i++) {
        const u0 = i / NU, u1 = (i + 1) / NU;
        const cp = fsCp(u0, upper, aoa);
        const w = (clamp(Math.abs(cp), 0, 2) * .024 + .004) * s;
        const inward = (upper ? -1 : 1) * w * .5 / s;
        ctx.strokeStyle = upper
          ? 'rgba(86, 160, 255, ' + (.22 + Math.min(.55, Math.abs(cp) * .3)) + ')'
          : 'rgba(255, 146, 62, ' + (.20 + Math.min(.5, cp * .32)) + ')';
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.moveTo(px(u0), py(fsFoilY(u0, upper) + inward));
        ctx.lineTo(px(u1), py(fsFoilY(u1, upper) + inward));
        ctx.stroke();
      }
    }

    /* 来流方向：斜箭头，长度表示速度（不是升力示意） */
    const ax0 = px(FS.x0 + .02), ay0 = py(.30);
    const len = .26 * s;
    const ang = -aoa * DEG;
    const ax1 = ax0 + Math.cos(ang) * len * .9;
    const ay1 = ay0 + Math.sin(ang) * len * .9;
    ctx.strokeStyle = 'rgba(140, 236, 248, .55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(ax0 - Math.cos(ang) * len * .55, ay0 - Math.sin(ang) * len * .55);
    ctx.lineTo(ax1, ay1);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(ax1, ay1);
    ctx.lineTo(ax1 - Math.cos(ang - .42) * 15, ay1 - Math.sin(ang - .42) * 15);
    ctx.lineTo(ax1 - Math.cos(ang + .42) * 15, ay1 - Math.sin(ang + .42) * 15);
    ctx.closePath();
    ctx.fillStyle = 'rgba(140, 236, 248, .75)';
    ctx.fill();

    /* 驻点：前缘略偏下的位置，迎角越大越往后 */
    const stagU = clamp(.012 + aoa * .0035, .004, .08);
    ctx.fillStyle = 'rgba(255, 255, 255, .85)';
    ctx.beginPath();
    ctx.arc(px(stagU), py(fsFoilY(stagU, false) - .004), 3.4, 0, TAU);
    ctx.fill();

    /* 标注：文字压在流线上会糊，加一层投影就够，比铺底板干净 */
    ctx.shadowColor = 'rgba(2, 6, 8, .95)';
    ctx.shadowBlur = 7;
    ctx.font = '600 15px ui-monospace, Menlo, monospace';
    ctx.fillStyle = 'rgba(150, 200, 210, .62)';
    ctx.fillText('α ' + aoa.toFixed(1) + '°', px(FS.x0 + .02), py(-.34));
    ctx.fillText('V ' + Math.round(vKt) + ' kt', px(FS.x0 + .02), py(-.40));
    /* 上下表面峰值速度：直接读面板解，不再写死 1.50 / 0.50 */
    let vUp = 1, vLo = 1;
    if (fsStream && fsStream.sol) {
      const sm = fsStream.sol, mm = sm.n / 2;
      vUp = 0; vLo = 0;
      for (let i = 0; i < sm.n; i++) {
        const v = Math.abs(sm.vt[i]);
        if (i >= mm) vUp = Math.max(vUp, v); else vLo = Math.max(vLo, v);
      }
    }
    ctx.fillStyle = 'rgba(86, 160, 255, .78)';
    ctx.fillText('UPPER  ' + vUp.toFixed(2) + 'V', px(.62), py(.30));
    ctx.fillStyle = 'rgba(255, 146, 62, .8)';
    ctx.fillText('LOWER  ' + vLo.toFixed(2) + 'V', px(.62), py(-.32));
    ctx.fillStyle = 'rgba(120, 170, 182, .5)';
    ctx.font = '600 12px ui-monospace, Menlo, monospace';
    ctx.fillText('SECTION A-A · CHORD 6.35 m', px(FS.x0 + .02), py(-.465));
    /* 尾迹说明放在底部说明行上：画在尾迹里会被流动盖住 */
    ctx.fillStyle = 'rgba(150, 220, 236, .40)';
    ctx.fillText(!state.wakeLines ? 'TRAILING WAKE · OFF'
      : (aoa > 9.4 ? 'TRAILING WAKE · 分离涡街' : 'TRAILING WAKE · 剪切层尾迹'),
      px(.80), py(-.465));
    ctx.shadowBlur = 0;
  }

  /* 开关状态同步到所有绑定元素：同一个状态在断面面板和图层开关条上
     各有一枚胶囊，只改自己那个就会两边显示不一致。 */
  function syncSwitch(el, on) {
    if (!el) return;
    el.classList.toggle('is-on', on);
    el.setAttribute('aria-checked', on ? 'true' : 'false');
    el.setAttribute('aria-pressed', on ? 'true' : 'false');
  }

  /* 断面图尾迹：只管辖二维那张断面里的尾迹带。
     三维涡流归 vortexLines，二者不再互相牵连 —— 之前关尾迹会把垂尾涡一起
     灭掉，而机尾涡其实是飞行中最该看的东西。 */
  function setWakeLines(on) {
    state.wakeLines = on;
    document.querySelectorAll('[data-wake-toggle]').forEach(function (el) {
      syncSwitch(el, on);
    });
  }

  /* 三维涡流：两翼尖 + 垂尾，一共六股螺旋带 */
  function setVortexLines(on) {
    state.vortexLines = on;
    syncSwitch(dom.vortexToggle, on);
    if (!on) vortices.forEach(function (v) { v.line.visible = false; });
  }

  /* 机翼表面流线：贴着机翼上下表面跑的那层线（上蓝下橙）。
     和背景里那些白色来流不共用开关 —— 用户想关的通常是压在机翼上的这一层。 */
  function setWingLines(on) {
    state.wingLines = on;
    syncSwitch(dom.wingToggle, on);
  }

  function setWingFlow(on) {
    const st = state.wingFlow;
    if (!wingFlow || st.on === on) return;
    st.on = on;
    if (dom.flowToggle) {
      dom.flowToggle.classList.toggle('is-active', on);
      dom.flowToggle.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    if (dom.flowSection) dom.flowSection.hidden = !on;
    if (on) {
      /* 流场是一个独占的观察模式：打开时收起所有浮层系统面板，避免叠屏 */
      closeOverlayPanels('flow');
      if (!fsCtx) fsInit();
      fsStream = null;
      st.saved = {
        theta: desired.theta, phi: desired.phi, radius: desired.radius,
        target: desired.target.clone()
      };
      /* 机位推到左翼前上方：能同时看到前缘分流、上表面流线和下洗尾流 */
      desired.theta = -.86;
      desired.phi = 1.20;
      desired.radius = 20.5;
      const alt0 = (state.flight && state.flight.active) ? state.flight.alt : 0;
      desired.target.set(-7.0, alt0 + 4.4, -4.2);
      document.body.classList.add('is-flowwing');
    } else {
      if (st.saved) {
        desired.theta = st.saved.theta;
        desired.phi = st.saved.phi;
        desired.radius = st.saved.radius;
        desired.target.copy(st.saved.target);
      } else {
        setDesiredOverview();
      }
      document.body.classList.remove('is-flowwing');
    }
  }

  function toggleWingFlow() {
    setWingFlow(!state.wingFlow.on);
  }

  function initFlight() {
    if (!model || !model.root) return;
    flightRig = new T.Group();
    flightRig.name = 'flight-rig';
    scene.add(flightRig);
    flightRig.position.set(0, 0, FLIGHT_PIVOT_Z);
    model.root.position.set(0, 0, -FLIGHT_PIVOT_Z);
    flightRig.add(model.root);
    buildFlightStage();
    buildWindField();
    buildVortices();
    buildWingFlow();
  }

  /* ---------------- 面板 / HUD ---------------- */
  /* 直达巡航：把起飞剖面直接快进到巡航段，再用 1.15 s 把机体的位置/俯仰从
     地面插值到巡航姿态。不做硬跳变 —— 直接设 flightRig 会"啪"地闪到天上；
     这样看到的是"一段被压到 1 秒的爬升"，机身、气流、涡系一起起来。 */
  function jumpToCruise() {
    if (!flightRig) return;
    const f = state.flight;
    if (!f.active) {
      startFlight('takeoff');
      f.warpFrom = { alt: 0, pitch: 0 };
      f.warpT = 0; f.warpDur = 1.15;
      f.t = 40; f.hold = true;
    } else if (f.mode === 'takeoff') {
      if (f.t >= 39.4) { toast('已经到巡航高度 <b>·</b> ' + Math.round(CRUISE_ALT * 3.28084) + ' ft'); return; }
      f.warpFrom = { alt: flightRig.position.y, pitch: flightRig.rotation.x };
      f.warpT = 0; f.warpDur = 1.15;
      f.t = 40; f.hold = true;
    } else {
      toast('当前是进近剖面 <b>·</b> 起飞才能真正爬到巡航高度');
      return;
    }
    if (dom.flightLanding) dom.flightLanding.disabled = false;
    if (dom.flightTakeoff) dom.flightTakeoff.classList.remove('is-on');
    toast('直达巡航高度 <b>·</b> 爬升快进到 ' + Math.round(CRUISE_ALT * 3.28084) + ' ft');
  }

  const FLIGHT_PHASE_TEXT = {
    takeoff: 'TAKEOFF', rotate: 'ROTATE', climb: 'CLIMB', cruise: 'CRUISE',
    approach: 'APPROACH', flare: 'FLARE', roll: 'ROLLOUT', idle: 'IDLE'
  };

  function flightPhaseOf(mode, t) {
    if (mode === 'takeoff') {
      if (t < 2.6) return 'takeoff';
      if (t < 16.6) return 'takeoff';
      if (t < 18.6) return 'rotate';
      if (t < 32) return 'climb';
      return 'cruise';
    }
    if (t < 8) return 'approach';
    if (t < 18.8) return 'flare';
    if (t < 36) return 'roll';
    return 'idle';
  }

  function renderFlightStatus(s) {
    if (!dom.flightStatus || !s) return;
    const gearTxt = s.gear > .5 ? 'UP' : 'DOWN';
    const flapTxt = s.flap > .9 ? 'FULL' : s.flap > .2 ? '1+F' : 'UP';
    dom.flightStatus.innerHTML =
      '<div><span>PHASE</span><b>' + (FLIGHT_PHASE_TEXT[s.phase] || 'IDLE') + '</b></div>' +
      '<div><span>GEAR / FLAP</span><em>' + gearTxt + ' / ' + flapTxt + '</em></div>' +
      '<div><span>THRUST</span><em>' + Math.round(s.spool * 100) + '%</em></div>' +
      '<div><span>AIRSPEED</span><b>' + Math.round(s.speed / FPS2MPS) + ' kt</b></div>';
  }

  function updateFlightHud(s) {
    if (!dom.flightHud) return;
    const gs = Math.round(s.speed / FPS2MPS);
    const alt = Math.round(s.alt * 3.28084);
    dom.fhPhase.textContent = FLIGHT_PHASE_TEXT[s.phase] || 'IDLE';
    dom.fhGs.textContent = String(gs).padStart(3, '0');
    dom.fhAlt.textContent = String(alt).padStart(4, '0');
    dom.fhPitch.textContent = (s.pitch >= 0 ? '+' : '') + s.pitch.toFixed(1);
    /* 相对气流：环境风 250°/8 kt 减去机体速度 */
    const wf = { x: Math.sin(250 * DEG), z: Math.cos(250 * DEG) };
    const wSpeed = 8 * FPS2MPS;
    const vrx = -wf.x * wSpeed;
    const vrz = -wf.z * wSpeed - s.speed;
    const mag = Math.hypot(vrx, vrz);
    let hdg = Math.atan2(-vrx, -vrz) / DEG;
    if (hdg < 0) hdg += 360;
    dom.fhWind.textContent = String(Math.round(hdg)).padStart(3, '0') + '/' +
      String(Math.round(mag / FPS2MPS)).padStart(2, '0');
    if (dom.fhAoa) {
      const aoa = clamp(s.pitch - (s.alt > 2 ? 2.4 : 0), -4, 16);
      dom.fhAoa.textContent = aoa.toFixed(1);
    }
    if (dom.flightWindSpeed) {
      dom.flightWindSpeed.textContent = Math.round(mag / FPS2MPS) + ' kt';
    }
    if (dom.fwArrow) {
      dom.fwArrow.setAttribute('transform', 'rotate(' + (hdg + 180).toFixed(1) + ' 60 56)');
    }
    if (dom.flightWindDial) {
      const label = dom.flightWindDial.querySelector('text');
      if (label) label.textContent = 'FROM ' + String(Math.round(hdg)).padStart(3, '0') + '°';
    }
  }

  /* ---------------- 启动 / 结束 ---------------- */
  function startFlight(mode) {
    if (!flightRig) return;
    const f = state.flight;
    if (mode === 'landing' && !f.active) {
      toast('飞机还在地面 <b>·</b> 先执行起飞，再执行降落');
      return;
    }
    if (state.fuel && state.fuel.open) closeFuel();
    if (state.electrical && state.electrical.open) closeElectrical();
    if (state.hydraulic && state.hydraulic.open) closeHydraulic();
    if (state.doors && state.doors.open) closeDoors();
    clearSelection();
    if (state.xray) setXray(false);
    if (state.explode > .01) setExplodeTarget(0);
    state.autoRotate = false;
    if (dom.autoToggle) {
      dom.autoToggle.classList.remove('is-active');
      dom.autoToggle.setAttribute('aria-pressed', 'false');
    }
    f.active = true;
    f.mode = mode;
    f.t = 0;
    f.hold = false;
    f.warpT = null; f.warpFrom = null;
    f.speed = mode === 'takeoff' ? 0 : 96;
    f.alt = mode === 'takeoff' ? 0 : CRUISE_ALT;
    f.pitch = mode === 'takeoff' ? 0 : 2.5;
    f.gear = mode === 'takeoff' ? 0 : 1;
    f.phase = mode === 'takeoff' ? 'takeoff' : 'approach';
    f.windPhase = 0;
    if (model.ground) model.ground.visible = false;
    if (labFloor) labFloor.visible = false;
    if (airfield) airfield.visible = true;
    if (runway) runway.visible = true;
    if (flightHandles && flightHandles.lamps) flightHandles.lamps.visible = true;
    if (windField) { windField.mesh.visible = true; windField.intensity = 0; }
    vortices.forEach(function (v) { v.line.visible = state.vortexLines; });
    document.body.classList.add('is-flying');
    if (dom.flightHud) dom.flightHud.hidden = false;
    if (dom.flightPanel) {
      dom.flightPanel.classList.add('is-live');
    }
    if (dom.flightTakeoff) dom.flightTakeoff.classList.toggle('is-on', mode === 'takeoff');
    if (dom.flightLanding) dom.flightLanding.classList.toggle('is-on', mode === 'landing');
    if (dom.flightLanding) dom.flightLanding.disabled = mode === 'takeoff';
    /* 飞行透视比实验台远得多，同时把雾调淡，否则 90 m 外的机体会被雾吃掉 */
    if (scene.fog) scene.fog.density = .0024;
    if (windField) windField.intensity = 0;
    /* 后侧方 3/4 机位：能同时看到襟翼、扰流板和反推，正后方只看得见尾锥 */
    desired.theta = Math.PI + .72;
    desired.phi = 1.30;
    desired.radius = fitRadius(66);
    desired.target.set(0, f.alt + 3.4, 0);
    toast(mode === 'takeoff'
      ? '起飞 <b>·</b> 推力 100% 松刹车，沿跑道加速'
      : '进近 <b>·</b> 放轮、襟翼全展，注意相对气流');
  }

  function stopFlight(silent) {
    const f = state.flight;
    if (!f.active) return;
    f.active = false;
    f.mode = 'idle';
    f.t = 0;
    f.hold = false;
    f.warpT = null; f.warpFrom = null;
    f.phase = 'idle';
    f.speed = 0;
    f.alt = 0;
    f.pitch = 0;
    f.windPhase = 0;
    if (flightRig) {
      flightRig.position.set(0, 0, FLIGHT_PIVOT_Z);
      flightRig.rotation.set(0, 0, 0);
    }
    const gd = model.gearDetails;
    Object.keys(gd).forEach(function (id) { gd[id].update({ retract: 0, compression: 1, steer: 0 }); });
    state.controls.flap = 0; state.controls.flapT = 0;
    state.controls.slat = 0; state.controls.slatT = 0;
    state.controls.spoiler = 0; state.controls.spoilerT = 0;
    /* updateFlightControls 在面板关闭时不再跑，这里手动把操纵面归零一次 */
    applyFlightControls();
    ['engine-l', 'engine-r'].forEach(function (id) {
      const core = model.engineCores[id];
      if (core && core.reverser) {
        const rev = core.reverser;
        rev.target = 0; rev.open = 0;
        rev.sleeve.position.z = rev.baseZ;
        rev.cascade.visible = false;
        if (rev.update) rev.update(0);
      }
    });
    if (model.ground) model.ground.visible = !!state.doors.ground;
    if (labFloor) labFloor.visible = true;
    if (airfield) airfield.visible = false;
    if (runway) runway.visible = false;
    if (keyLight) {
      const cam = keyLight.shadow.camera;
      cam.left = -38; cam.right = 38; cam.top = 34; cam.bottom = -34;
      cam.far = 130;
      cam.updateProjectionMatrix();
    }
    if (flightHandles && flightHandles.lamps) flightHandles.lamps.visible = false;
    if (windField) { windField.mesh.visible = false; windField.intensity = 0; }
    vortices.forEach(function (v) { v.line.visible = false; });
    if (scene.fog) scene.fog.density = .0068;
    document.body.classList.remove('is-flying');
    if (dom.flightHud) dom.flightHud.hidden = true;
    if (dom.flightTakeoff) dom.flightTakeoff.classList.remove('is-on');
    if (dom.flightLanding) {
      dom.flightLanding.classList.remove('is-on');
      dom.flightLanding.disabled = false;
    }
    /* 飞行结束时如果还开着机翼流场，先收掉面板，否则视角会被它拽回机翼特写 */
    if (state.wingFlow && state.wingFlow.on) setWingFlow(false);
    if (!silent) toast('飞行演示结束 <b>·</b> 机体回到停机位');
    setDesiredOverview();
  }

  /* ---------------- 每帧推进 ---------------- */
  function updateFlight(dt) {
    const f = state.flight;
    if (!f || !f.active) return;
    /* 自由飞行走 FBW 闭环，不播关键帧 */
    if (f.mode === 'free') {
      stepFreeFlight(dt);
      return;
    }
    if (!f.hold) f.t += dt;
    const keys = f.mode === 'takeoff' ? TAKEOFF_KEYS : LANDING_KEYS;
    const end = keys[keys.length - 1][0];
    if (f.t >= end) {
      if (f.mode === 'takeoff') {
        f.hold = true;
        f.t = end;
        if (dom.flightLanding) dom.flightLanding.disabled = false;
        if (dom.flightTakeoff) dom.flightTakeoff.classList.remove('is-on');
      } else {
        stopFlight();
        toast('接地滑跑完成 <b>·</b> 反推已收起');
        return;
      }
    }
    const s = sampleFlightKeys(keys, f.t);
    s.phase = flightPhaseOf(f.mode, f.t);
    f.speed = s.speed; f.alt = s.alt; f.pitch = s.pitch;
    f.gear = s.gear; f.flap = s.flap; f.slat = s.slat;
    f.spool = s.spool; f.spoiler = s.spoiler; f.rev = s.rev;
    f.phase = s.phase;

    /* 机体姿态（直达巡航时从原姿态插值上去，不是瞬移） */
    if (f.warpT != null) {
      f.warpT += dt;
      const k = clamp(f.warpT / f.warpDur, 0, 1);
      const e = easeTraffic(k);
      flightRig.position.set(0, mixN(f.warpFrom.alt, s.alt, e), FLIGHT_PIVOT_Z);
      flightRig.rotation.x = mixN(f.warpFrom.pitch, -s.pitch * DEG, e);
      if (k >= 1) { f.warpT = null; f.warpFrom = null; }
    } else {
      flightRig.position.set(0, s.alt, FLIGHT_PIVOT_Z);
      flightRig.rotation.x = -s.pitch * DEG;
    }

    /* 起落架：离地后缓冲支柱伸张 */
    const comp = s.alt < .4 ? 1 : 0;
    Object.keys(model.gearDetails).forEach(function (id) {
      model.gearDetails[id].update({ retract: s.gear, compression: comp, steer: 0 });
    });

    /* 增升装置、扰流板 */
    state.controls.flap = s.flap; state.controls.flapT = s.flap;
    state.controls.slat = s.slat; state.controls.slatT = s.slat;
    state.controls.spoiler = s.spoiler; state.controls.spoilerT = s.spoiler;

    /* 反推 */
    const damp = 1 - Math.exp(-dt * 5.4);
    ['engine-l', 'engine-r'].forEach(function (id) {
      const core = model.engineCores[id];
      if (!core || !core.reverser) return;
      const rev = core.reverser;
      rev.open += (s.rev - rev.open) * damp;
      rev.sleeve.position.z = rev.baseZ - rev.open * (rev.travel || .54);
      rev.cascade.visible = rev.open > .035;
      if (rev.update) rev.update(dt);
    });

    /* 跑道与边灯滚动：速度的唯一"地面参照" */
    const roll = s.speed * dt;
    /* 一张贴图 = 60 m，所以 UV 位移就是 roll/60 */
    if (runwayTex) runwayTex.offset.y = (runwayTex.offset.y - roll / 60) % 1;
    if (flightHandles && flightHandles.lamps) {
      const lamps = flightHandles.lamps;
      let lz = (lamps.position.z - roll) % 312;
      if (lz < -156) lz += 312;
      lamps.position.z = lz;
    }

    /* 平行光的正交阴影视锥：贴地滑跑时收紧保证清晰，爬升后放大保证
       影子还在视锥里（否则会被裁成一道硬边黑块） */
    if (keyLight) {
      const half = s.alt > 9 ? 132 : 42;
      const cam = keyLight.shadow.camera;
      if (cam.right !== half) {
        cam.left = -half; cam.right = half;
        cam.top = half * .88; cam.bottom = -half * .88;
        cam.far = half > 60 ? 340 : 150;
        cam.updateProjectionMatrix();
      }
    }

    /* 相对气流流线：速度越快拖得越长、越亮 */
    if (windField) {
      const flow = 5 + s.speed * 1.25;
      const len = clamp(.55 + s.speed * .042, .55, 3.8);
      /* 低速几乎看不见，滑跑 40 m/s 之后逐渐显现 */
      const target = clamp((s.speed - 8) / 34, 0, 1) * .95;
      windField.intensity += (target - windField.intensity) * (1 - Math.exp(-dt * 3.2));
      const gain = windField.intensity;
      const pos = windField.pos, col = windField.col, data = windField.data;
      for (let i = 0; i < WIND_COUNT; i++) {
        const d = data[i];
        d.z -= flow * dt;
        if (d.z < WIND_VOL.z0) seedWindParticle(d, true);
        const y = s.alt + d.y;
        const o = i * 6;
        pos[o] = d.x; pos[o + 1] = y; pos[o + 2] = d.z;
        pos[o + 3] = d.x; pos[o + 4] = y; pos[o + 5] = d.z - len;
        const a = gain * d.gain * .62;
        /* 亮头在下游（-z）端，拖尾在上游，读起来才是"被迎面吹过去"而不是"往远处飞" */
        col[o] = 0; col[o + 1] = 0; col[o + 2] = 0;
        col[o + 3] = a * .40; col[o + 4] = a * .84; col[o + 5] = a * .98;
      }
      windField.geo.attributes.position.needsUpdate = true;
      windField.geo.attributes.color.needsUpdate = true;
      windField.mesh.visible = gain > .004;
    }

    /* 涡系：翼尖 / 垂尾 / 平尾 + 后缘涡面。相位推进极慢 —— 形状是照公式算的，
       只把"转起来"的速度放慢（真实涡核每秒上百转，照实画就是一片糊）。 */
    f.windPhase += dt * (1.8 + s.speed * .05);
    updateVortices(dt, s);

    /* 相机跟随（用户仍可自由拖动，只是目标点跟着机体走）。
       开了机翼气流就把跟随点挪到左翼上，否则特写会被拽回机身中心。 */
    if (state.wingFlow.on) {
      desired.target.set(-7.0, s.alt + 4.4, -4.2);
    } else {
      desired.target.set(0, s.alt + 3.6 + s.pitch * .06, 0);
    }
    renderFlightStatus(s);
    updateFlightHud(s);
  }

  function toggleFlightPanel() {
    if (!dom.flightPanel) return;
    const open = dom.flightPanel.hidden;
    if (open) {
      closeOverlayPanels('flight');
      dom.flightPanel.hidden = false;
      dom.flyToggle.classList.add('is-active');
      dom.flyToggle.setAttribute('aria-pressed', 'true');
      renderFlightStatus(state.flight);
    } else {
      dom.flightPanel.hidden = true;
      dom.flyToggle.classList.remove('is-active');
      dom.flyToggle.setAttribute('aria-pressed', 'false');
    }
  }

  function closeFlightPanel() {
    if (!dom.flightPanel || dom.flightPanel.hidden) return;
    dom.flightPanel.hidden = true;
    dom.flyToggle.classList.remove('is-active');
    dom.flyToggle.setAttribute('aria-pressed', 'false');
  }

  function frame(dt) {
    processHover(dt);
    updateSequence();
    updateFlight(dt);
    updateWingFlow(dt);
    updateCamera(dt);
    updateExplosion(dt);
    updateEngineStage(dt);
    updateGearMechanism(dt);
    updateFlightControls(dt);
    /* 地面转向联动：驾驶舱 tiller 手轮按 1:2.2 跟随鼻轮转角；
       刹车蓄压器压力跟随黄系统电动泵状态（停泵后掉到备用压力）。 */
    if (model && model.tillers) {
      const steer = state.noseSteer * DEG;
      model.tillers.forEach(function (t) { t.rotation.y = -steer * 2.2; });
    }
    if (model && model.brakeAccum) {
      model.brakeAccum.setPressure(state.hydraulic && state.hydraulic.elecPump ? 1 : .38);
    }
    updateDoors(dt);
    updateDisplays(dt);
    updateRat(dt);
    updateGroundSequence(dt);
    updateFuel(dt);
    updateFocusAndGlow(dt);
    updateLabels();
    updateStageLabels();
    if (model && model.fans) {
      const flying = state.flight.active;
      const fanSpeed = flying
        ? 1.4 + state.flight.spool * 15
        : ((state.selectedId === 'engine-l' || state.selectedId === 'engine-r') ? 4.6 : 2.2);
      model.fans.forEach(function (fan) { fan.rotation.z += dt * fanSpeed; });
    }
    /* 昼夜插值：一帧最多走 6%，切换大约 ½ 秒，看得出过渡但不会拖 */
    const nightWant = state.nightOn ? 1 : 0;
    if (Math.abs(state.night - nightWant) > .002) {
      state.night += (nightWant - state.night) * Math.min(1, dt * 6);
      if (Math.abs(state.night - nightWant) <= .002) state.night = nightWant;
      applyLightStage(state.night);
    }
    if (model && model.navLights) {
      const t = performance.now() * .001;
      const litGain = .22 + .78 * state.night;
      /* 四组灯各自的时序。以前是"白色就闪、其他就缩放"，结果尾灯跟翼尖
         航行灯用同一节奏一起闪 —— 一眼假。真机上这四组互不同步：
         航行灯常亮、防撞信标 1.2 s 一闪、频闪 1.6 s 连闪两下。 */
      const flying = !!(state.flight && state.flight.active && state.flight.alt > 120);
      model.navLights.forEach(function (L) {
        if (!L || !L.node) return;
        let v = 1;
        if (L.kind === 'beacon') {
          const c = (t / 1.18 + L.phase) % 1;
          if (c < .075) v = 1;
          else if (c < .148) v = 1 - (c - .075) / .073;
          else v = 0;
        } else if (L.kind === 'strobe') {
          /* 双闪：亮 25 ms、灭 37 ms、再亮 25 ms，然后长灭 —— 这是"频闪"和
             "信标"在视觉上唯一能分开的地方，单闪看起来就是另一个信标。 */
          const c = (t / 1.6 + L.phase) % 1;
          v = (c < .025 || (c > .062 && c < .087)) ? 1 : 0;
        } else if (L.kind === 'landing') {
          /* 收起落架爬升以后着陆灯就该灭 */
          v = flying ? 0 : 1;
        }
        const on = v > .02;
        L.body.visible = on;
        L.glow.visible = on;
        if (on) {
          L.glow.material.opacity = v * litGain;
          L.glow.scale.setScalar(L.glowSize * (.80 + v * .32));
        }
      });
    }
    if (dust) dust.rotation.y += dt * .003;
  }

  /* ------------------------------------------------------------------ */
  /* UI binding                                                          */
  /* ------------------------------------------------------------------ */
  function bindUi() {
    dom.bomFilters.addEventListener('click', function (e) {
      const btn = e.target.closest('button[data-filter]');
      if (!btn) return;
      applyBomFilter(btn.dataset.filter);
    });
    dom.depthRange.addEventListener('input', function () {
      if (state.sequence.active) closeSequence();
      const value = Number(dom.depthRange.value) / 100;
      setExplodeTarget(value);
      state.explode = value;
      updateExplosion(0);
      hideHint();
    });
    dom.explodeToggle.addEventListener('click', toggleExplode);
    dom.xrayToggle.addEventListener('click', function () { setXray(!state.xray); });
    if (dom.nightToggle) dom.nightToggle.addEventListener('click', function () { setNight(!state.nightOn); });
    if (dom.elecToggle) dom.elecToggle.addEventListener('click', toggleElectrical);
    if (dom.elecClose) dom.elecClose.addEventListener('click', closeElectrical);
    if (dom.hydToggle) dom.hydToggle.addEventListener('click', toggleHydraulic);
    if (dom.hydClose) dom.hydClose.addEventListener('click', closeHydraulic);
    if (dom.fuelToggle) dom.fuelToggle.addEventListener('click', toggleFuel);
    if (dom.fuelClose) dom.fuelClose.addEventListener('click', closeFuel);
    if (dom.flyToggle) dom.flyToggle.addEventListener('click', toggleFlightPanel);
    if (dom.flightClose) dom.flightClose.addEventListener('click', closeFlightPanel);
    if (dom.flightTakeoff) dom.flightTakeoff.addEventListener('click', function () { startFlight('takeoff'); });
    if (dom.flightLanding) dom.flightLanding.addEventListener('click', function () { startFlight('landing'); });
    if (dom.flightStop) dom.flightStop.addEventListener('click', function () { stopFlight(); });
    if (dom.flightCruise) dom.flightCruise.addEventListener('click', jumpToCruise);
    if (dom.flowToggle) dom.flowToggle.addEventListener('click', toggleWingFlow);
    if (dom.flowSectionClose) dom.flowSectionClose.addEventListener('click', function () { setWingFlow(false); });
    if (dom.wakeToggle) dom.wakeToggle.addEventListener('click', function () { setWakeLines(!state.wakeLines); });
    if (dom.wakeToggleDock) dom.wakeToggleDock.addEventListener('click', function () { setWakeLines(!state.wakeLines); });
    if (dom.vortexToggle) dom.vortexToggle.addEventListener('click', function () { setVortexLines(!state.vortexLines); });
    if (dom.wingToggle) dom.wingToggle.addEventListener('click', function () { setWingLines(!state.wingLines); });
    if (dom.doorToggle) dom.doorToggle.addEventListener('click', toggleDoors);
    if (dom.doorClose) dom.doorClose.addEventListener('click', function () { closeDoors(); });
    if (dom.doorAllOpen) dom.doorAllOpen.addEventListener('click', function () { setAllDoors(true); });
    if (dom.doorAllClose) dom.doorAllClose.addEventListener('click', function () { setAllDoors(false); });
    if (dom.doorGround) dom.doorGround.addEventListener('click', function () { setGroundService(!state.doors.ground); });
    dom.autoToggle.addEventListener('click', function () {
      state.autoRotate = !state.autoRotate;
      updateAutoUi();
      toast(state.autoRotate ? '自动旋转已开启' : '自动旋转已暂停');
    });
    dom.resetView.addEventListener('click', resetCameraView);
    dom.playSequence.addEventListener('click', startSequence);
    dom.overviewPlay.addEventListener('click', startSequence);
    dom.tourToggle.addEventListener('click', startTour);
    dom.overviewTour.addEventListener('click', startTour);
    dom.helpToggle.addEventListener('click', openHelp);
    dom.helpClose.addEventListener('click', closeHelp);
    dom.helpModal.addEventListener('click', function (e) { if (e.target === dom.helpModal) closeHelp(); });
    dom.partBack.addEventListener('click', function () { clearSelection(true); });
    if (dom.partCollapse) {
      dom.partCollapse.addEventListener('click', function () {
        setPanelCollapsed(!state.panelCollapsed);
      });
    }
    if (dom.bomTab) {
      dom.bomTab.addEventListener('click', function () { setBomCollapsed(!state.bomCollapsed); });
    }
    if (dom.detailTab) {
      dom.detailTab.addEventListener('click', function () { setDetailCollapsed(!state.detailCollapsed); });
    }
    /* 底部「更多」收纳菜单：切换展开 / 收起，点外部或选中后自动收起 */
    function setMoreOpen(open) {
      if (!dom.moreMenu) return;
      dom.moreMenu.hidden = !open;
      if (dom.moreToggle) dom.moreToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    }
    if (dom.moreToggle) {
      dom.moreToggle.addEventListener('click', function (e) {
        e.stopPropagation();
        setMoreOpen(dom.moreMenu.hidden);
      });
    }
    if (dom.moreMenu) {
      dom.moreMenu.addEventListener('click', function (e) {
        if (e.target.closest('.dock-button')) setMoreOpen(false);
      });
    }
    document.addEventListener('click', function (e) {
      if (!dom.dockMore) return;
      if (!dom.dockMore.contains(e.target)) setMoreOpen(false);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') setMoreOpen(false);
    });
    dom.partFocus.addEventListener('click', function () {
      if (state.selectedId) {
        showFocusRing(state.selectedId);
        focusPartCamera(state.selectedId);
      }
    });
    dom.partSequence.addEventListener('click', function () {
      if (!state.selectedId) return;
      setExplodeTarget(1);
      state.explode = 1;
      updateExplosion(0);
      focusPartCamera(state.selectedId);
      toast('机体已展开 <b>·</b> 当前聚焦：' + (DATA.parts.find(function (p) { return p.id === state.selectedId; }) || {}).name);
    });
    dom.hintClose.addEventListener('click', hideHint);
    dom.tourNext.addEventListener('click', nextTourStep);
    dom.tourPrev.addEventListener('click', prevTourStep);
    dom.tourExit.addEventListener('click', function () { endTour(false); });
    dom.playerPlay.addEventListener('click', toggleSequencePlay);
    dom.playerClose.addEventListener('click', closeSequence);
    dom.playerRange.addEventListener('input', onPlayerRangeInput);
    dom.hintChip.addEventListener('click', function (e) {
      if (e.target.closest('button')) return;
      hideHint();
    });
    dom.webgl.addEventListener('pointerdown', function () { hideHint(); });
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', function () {
      if (state.booted) updateLabels();
    });
    buildOverlaySizing();
  }

  function buildOverlaySizing() {
    // no-op: layout is CSS-driven, kept as a hook for later iterations
  }

  function updateAutoUi() {
    if (!dom.autoToggle) return;
    dom.autoToggle.classList.toggle('is-active', state.autoRotate);
    dom.autoToggle.setAttribute('aria-pressed', state.autoRotate ? 'true' : 'false');
  }

  function resetCameraView() {
    if (!renderer) return;
    if (state.sequence.active) closeSequence();
    setDesiredOverview();
    updateStageMode();
    toast('视角已重置');
  }

  function onKeyDown(e) {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.isContentEditable)) return;
    if (e.key === 'Escape') {
      if (!dom.helpModal.hidden) { closeHelp(); return; }
      if (state.tour.active) { endTour(false); return; }
      if (state.sequence.active) { closeSequence(); return; }
      if (state.wingFlow.on) { setWingFlow(false); return; }
      if (state.selectedId) { clearSelection(true); return; }
      return;
    }
    if (!dom.helpModal.hidden) return;
    if (e.code === 'Space') {
      e.preventDefault();
      state.autoRotate = !state.autoRotate;
      updateAutoUi();
    } else if (e.key === 'e' || e.key === 'E') {
      toggleExplode();
    } else if (e.key === 'x' || e.key === 'X') {
      setXray(!state.xray);
    } else if (e.key === 'r' || e.key === 'R') {
      resetCameraView();
    } else if (e.key === 'h' || e.key === 'H') {
      openHelp();
    } else if (e.key === 't' || e.key === 'T') {
      startTour();
    } else if (e.key === 'p' || e.key === 'P') {
      startSequence();
    } else if (e.key === 'f' || e.key === 'F') {
      toggleWingFlow();
    } else if (e.key === 'l' || e.key === 'L') {
      setWakeLines(!state.wakeLines);
    } else if (e.key === 'v' || e.key === 'V') {
      setVortexLines(!state.vortexLines);
    } else if (e.key === 'w' || e.key === 'W') {
      setWingLines(!state.wingLines);
    } else if (e.key === 'g' || e.key === 'G') {
      /* G = go：跳过滑跑与爬升，直接到巡航高度 */
      jumpToCruise();
    } else if (e.key === 'n' || e.key === 'N') {
      setNight(!state.nightOn);
    } else if (e.key === 'b' || e.key === 'B') {
      /* B = fly-by-wire：进入/退出自由飞行（电传飞控闭环） */
      toggleFreeFlight();
    }
  }

  /* ------------------------------------------------------------------ */
  /* utilities                                                           */
  /* ------------------------------------------------------------------ */
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
