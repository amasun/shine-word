/**
 * shine-word.js — 从 bonjour.bio 抽离的「彩色扫光轮播词」核心实现(Three.js,无框架)
 *
 * 用法:
 *   import { ShineWord } from './shine-word.js';
 *   new ShineWord(document.querySelector('#word'), { words: ['Airbnb','SpaceX'] });
 *
 * 宿主元素的 font / color / line-height 会被读取并烘焙到字形纹理里,
 * 所以直接用 CSS 控制样式即可。依赖:three (>=0.160)。
 */
import * as THREE from 'three';

/* ───────────── 缓动 ───────────── */
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const bez = (t, a, b) => { const r = 1 - t; return 3 * r * r * t * a + 3 * r * t * t * b + t * t * t; };
/** cubic-bezier(x1,y1,x2,y2) 求值:输入 x∈[0,1] → 输出 y */
function cubicBezier(x, x1, y1, x2, y2) {
  x = clamp01(x);
  let lo = 0, hi = 1, t = x;
  for (let i = 0; i < 10; i++) {
    const v = bez(t, x1, x2);
    if (Math.abs(v - x) < 1e-4) break;
    v < x ? (lo = t) : (hi = t);
    t = (lo + hi) / 2;
  }
  return bez(t, y1, y2);
}

/* ───────────── 着色器 ───────────── */
const VERT = /* glsl */ `
  uniform float uGlyphLeft, uGlyphWidth, uWordWidth;
  varying vec2 vUv, vWordUv;
  void main() {
    vUv = uv;
    // 字形在整个单词里的归一化坐标(让光环跨字符连续)
    vWordUv = vec2(clamp((uGlyphLeft + uv.x * uGlyphWidth) / max(uWordWidth, 1e-4), 0., 1.), uv.y);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }`;

const HEAT = /* glsl */ `
  float gaussian(float d, float r) { return exp(-pow(d / r, 2.)); }

  // 6 段色标(由 JS 传入),0=冷暗端 … 5=高光端
  vec3 thermalPalette(float v) {
    vec3 c = mix(uPal[0], uPal[1], smoothstep(0., .20, v));
    c = mix(c, uPal[2], smoothstep(.26, .44, v));
    c = mix(c, uPal[3], smoothstep(.40, .62, v));
    c = mix(c, uPal[4], smoothstep(.50, .78, v));
    return mix(c, uPal[5], smoothstep(.74, 1., v));
  }

  vec4 heatSweepAt(vec2 wordUv, float progress, float strength, float widthScale, float paletteOffset, float exitShift) {
    if (strength == 0.) return vec4(0.);
    float crossAxis = wordUv.x - .5;
    vec2 origin = vec2(0., 3.);                                   // 光源在单词正下方 3 个字高处
    vec2 pos = vec2(crossAxis * uWordAspect, 1. - wordUv.y);
    float radialDistance = distance(pos, origin);
    float r0 = max(origin.y - 1. + .05, 0.);
    float r1 = length(vec2(uWordAspect * .5, origin.y)) + .3;
    float radius = mix(r0, r1, progress) + exitShift * progress * progress;   // 光环半径随 progress 扩张
    float d = radialDistance - radius;
    float haze = gaussian(d, .34 * widthScale), body = gaussian(d, .19 * widthScale), core = gaussian(d, .062 * widthScale);

    // 色散:R/G/B 三通道的光场各自偏移(字形 alpha 共用,不会产生重影)
    float disp = .010 + abs(crossAxis) * .009;
    vec3 chroma = vec3(gaussian(d + disp, .072), gaussian(d, .058), gaussian(d - disp, .072));

    float p = clamp(.54 - d * 1.25 + crossAxis * .07 + paletteOffset, 0., 1.);
    // 镭射金属质感:沿光环方向的细密干涉条纹 + 窄高光线(类似拉丝/薄膜反射)
    float bands = .5 + .5 * sin(p * 22. + crossAxis * 7.);
    float spec = pow(clamp(1. - abs(d) / (.05 * widthScale), 0., 1.), 3.);

    vec3 col;
    float heat;
    if (uLightMode > .5) {
      // 浅色背景 + 黑色文字:沿色标做三通道棱镜色散,避免叠加纯白导致白底吃字
      vec3 palCol = thermalPalette(p);
      vec3 prism = vec3(
        thermalPalette(clamp(p + disp * 5.2, 0., 1.)).r,
        palCol.g,
        thermalPalette(clamp(p - disp * 5.2, 0., 1.)).b
      );
      col = mix(palCol, prism, core * .45);
      // 暗铬拉丝干涉:强化明暗对比纹理,赋予黑墨上的阳极氧化金属折射感
      col = mix(col, col * (.62 + .68 * bands), .50 * (body + core));
      col = mix(col, uPal[5] * 1.12 + vec3(.02), spec * .45);
      col = mix(vec3(dot(col, vec3(.299, .587, .114))), col, 1.42);
      // 线性亮度软上限(.56 ≈ sRGB .77),确保高光掠过时在纯白背景上依然字形锐利清晰
      float lum = dot(col, vec3(.299, .587, .114));
      if (lum > .56) col *= .56 / lum;
      heat = clamp((haze * .30 + body * 1.04 + core * .56) * strength * 1.28, 0., 1.);
    } else {
      col = mix(thermalPalette(p), chroma, core * .30) + vec3(core * .30);
      col = mix(col, col * (.82 + .5 * bands) + vec3(.10) * bands, .45 * (body + core));
      col += uPal[5] * spec * .35;
      col = mix(vec3(dot(col, vec3(.299, .587, .114))), col, 1.35);         // 提高饱和度
      heat = clamp((haze * .34 + body * 1.0 + core * .5) * strength * 1.25, 0., 1.);  // 染色浓度
    }
    return vec4(col * heat, heat);
  }

  vec4 combinedHeatAt(vec2 wordUv) {
    vec4 a = heatSweepAt(wordUv, uPrimaryProgress, uShineStrength, mix(1.7, 3.2, uPrimaryProgress), -.03, .68);
    vec4 b = heatSweepAt(wordUv, uSecondaryProgress, uSecondaryStrength * uShineStrength * .195, 1.64, .09, 0.);
    float heat = 1. - (1. - a.a) * (1. - b.a);
    vec3 col = (a.rgb + b.rgb) / max(a.a + b.a, 1e-4);
    col += vec3(.26, .16, .30) * a.a * b.a * (1. - uLightMode * .82);
    return vec4(clamp(col, 0., 1.), heat);
  }`;

const FRAG = /* glsl */ `
  uniform sampler2D uGlyphMap;
  uniform vec3 uTextColor, uTextColor2;   // 静止态字色:左 → 右渐变
  uniform vec3 uPal[6];
  uniform float uBaseOpacity, uOpacity, uShineStrength, uPrimaryProgress, uSecondaryProgress, uSecondaryStrength, uWordAspect, uLightMode;
  varying vec2 vUv, vWordUv;
  ${HEAT}
  void main() {
    float alpha = texture2D(uGlyphMap, vUv).a * uOpacity;
    if (alpha == 0.) { gl_FragColor = vec4(0.); return; }
    vec4 h = combinedHeatAt(vWordUv);

    vec3 base = mix(uTextColor, uTextColor2, vWordUv.x);
    vec3 color = mix(base, h.rgb, h.a);    // 模式 0:正常字形,被光环染色
    gl_FragColor = vec4(color, alpha * mix(uBaseOpacity, 1., h.a));
    #include <colorspace_fragment>
    gl_FragColor.rgb *= gl_FragColor.a;          // 预乘 alpha
  }`;

/* ───────────── 5 套镭射金属配色(每套 6 个线性空间色标:冷暗 → … → 高光) ───────────── */
export const PALETTES = [
  { name: 'aurora', stops: [[.025,.16,1],[.02,.46,1.12],[.34,.055,1],[.96,.045,.52],[1,.30,.035],[1,.94,.84]] },   // 原站:蓝紫品红琥珀
  { name: 'gold',   stops: [[.22,.08,0],[.75,.40,.02],[1,.70,.12],[1,.86,.40],[1,.95,.68],[1,1,.92]] },            // 液态黄金
  { name: 'emerald',stops: [[0,.16,.30],[0,.58,.62],[.08,.88,.62],[.45,1,.72],[.85,1,.82],[1,1,.96]] },            // 青绿极光
  { name: 'rose',   stops: [[.18,.04,.42],[.55,.14,.88],[.95,.28,.80],[1,.52,.62],[1,.78,.72],[1,.96,.93]] },      // 玫瑰紫铬
  { name: 'ice',    stops: [[.10,.16,.55],[.30,.55,.98],[.62,.82,1],[.82,.94,1],[.95,.92,1],[1,1,1]] },            // 冰蓝银
];

/* ───────────── 浅色背景(黑字)专用高色度棱镜配色(深邃暗部 → 宝石纯色,不泛白) ───────────── */
export const LIGHT_PALETTES = [
  { name: 'aurora', stops: [[.007,.014,.10],[.003,.11,1.0],[.16,.012,1.0],[.79,.006,.20],[.91,.08,.003],[.91,.35,.003]] },   // 深靛 → 皇家蓝 → 洋红 → 琥珀金
  { name: 'gold',   stops: [[.036,.010,.001],[.24,.046,.002],[.54,.13,.003],[.79,.26,0],[.91,.38,.003],[.96,.52,.018]] },    // 黑古铜 → 焦糖琥珀 → 24K 赤金
  { name: 'emerald',stops: [[.002,.027,.025],[.001,.15,.20],[.002,.31,.14],[.005,.49,.22],[.016,.56,.11],[.13,.68,.013]] },  // 墨绿松石 → 孔雀绿 → 鲜翠青柠
  { name: 'rose',   stops: [[.044,.002,.021],[.27,.006,.09],[.68,.009,.14],[.90,.025,.09],[.96,.09,.04],[.96,.24,.018]] },   // 黑樱桃 → 红宝石 → 暖落日珊红
  { name: 'ice',    stops: [[.004,.013,.068],[.006,.062,.46],[.004,.16,.89],[.002,.30,.89],[.002,.47,.66],[.016,.65,.85]] }, // 午夜蓝 → 蓝宝石 → 冰川电青
];

const BUILTIN_DARK_STOPS = new Map(PALETTES.map((p) => [p.name, p.stops]));
const BUILTIN_LIGHT_STOPS = new Map(LIGHT_PALETTES.map((p) => [p.name, p.stops]));

/* ───────────── 时间参数(已提速) ───────────── */
const PAD = 24;               // canvas 比文字多出的外边距(给光晕留空间)
const GLYPH_PAD = 18;         // 每个字形纹理的四周留白
const ENTER_MS = 340;         // 单字入场时长
const EXIT_MS = 160;          // 单字退场时长
const RISE = 0.22;            // 入/退场位移 = fontSize * 0.22
const SHINE_MS = 3200;        // 扫光总时长
const SHINE_OVERLAP = 500;    // 扫光在入场结束前 700ms 开始
const SECOND_DELAY = 320, SECOND_MS = 1000;   // 第二道较弱的光环
const stagger = (i) => i * 11; // 逐字入场间隔
/* natural 模式(迪士尼原则):单字入场时长、逐字错峰、过冲量、拉伸/挤压幅度 */
const NATURAL_MS = 720, NATURAL_STAGGER = 30, NATURAL_RISE_END = 0.62, NATURAL_OVERSHOOT = 0.16, NATURAL_STRETCH = 0.07, NATURAL_SQUASH = 0.035;
const easeOutCubic = (u) => 1 - Math.pow(1 - u, 3);
const easeInOutSine = (u) => 0.5 - 0.5 * Math.cos(Math.PI * u);
/** 入场:p∈[0,1] → { y: 位移(单位 = fontSize*RISE,正值向上), sy: 纵向缩放, o: 不透明度 } */
function naturalEnter(p) {
  p = clamp01(p);
  const o = easeOutCubic(clamp01(p / 0.45));                                       // 先淡入,运动主体在可见时完成
  if (p < NATURAL_RISE_END) {                                                       // 上升:慢出(快起、渐缓)+ 过冲,运动中沿运动方向拉伸
    const u = p / NATURAL_RISE_END;
    return { y: -1 + easeOutCubic(u) * (1 + NATURAL_OVERSHOOT), sy: 1 + NATURAL_STRETCH * Math.sin(Math.PI * u), o };
  }
  const u = (p - NATURAL_RISE_END) / (1 - NATURAL_RISE_END);                       // 回弹落定:慢入慢出,落地瞬间轻微挤压
  return { y: NATURAL_OVERSHOOT * (1 - easeInOutSine(u)), sy: 1 - NATURAL_SQUASH * Math.sin(Math.PI * u), o: 1 };
}

let sharedRenderer = null;
function getSharedRenderer() {
  if (sharedRenderer !== null) return sharedRenderer;
  try {
    const r = new THREE.WebGLRenderer({ alpha: true, antialias: true, depth: false, stencil: false, premultipliedAlpha: true });
    r.setClearColor(0, 0);
    r.autoClear = false;
    r.outputColorSpace = THREE.SRGBColorSpace;
    sharedRenderer = r;
  } catch {
    sharedRenderer = false;
  }
  return sharedRenderer;
}

export class ShineWord {
  /**
   * @param {HTMLElement} host 一个行内元素(span)。其 CSS font/color 决定文字样式
   * @param {object} o
   * @param {string[]} o.words 轮播词
   * @param {number} [o.holdMs=700] 扫光结束后停留时间
   * @param {{name:string,stops:number[][]}[]} [o.palettes] 配色方案,第 i 个词用 palettes[i % n]
   * @param {number} [o.baseOpacity=1]
   * @param {[string,string]} [o.baseGradient] 静止态字色渐变(CSS 颜色,左→右);缺省用宿主 color
   * @param {number} [o.loopPause=0] 每轮轮播结束(回到第一个词之前)槽位收起、只剩前文居中的停留毫秒数
   * @param {boolean} [o.once=false] 只播放一次入场 + 扫光,之后静止停在最终字形(再次进入视口时重播);用于静态标题里的强调词
   * @param {boolean} [o.natural=false] 入场运动按迪士尼动画原则:慢入慢出、过冲后回弹落定(跟随)、运动中纵向拉伸/落定时轻微挤压、逐字错峰(重叠动作);默认保持原线性位移
   * @param {number} [o.initialDelay=0] 首屏加载后先让轮播词槽位保持收起(前文居中)的毫秒数,之后才展开并开始入场 + 扫光
   * @param {boolean|HTMLElement} [o.hover=false] 悬停触发目标(true 表示宿主自身,也可传入外层卡片元素);鼠标悬停或触控点击时播放
   * @param {boolean} [o.autoPlay=!o.hover] 是否在加载/进入视口时自动播放;配置 hover 时默认为 false(默认静止,悬停才播放)
   * @param {'auto'|'dark'|'light'} [o.theme='auto'] 主题光学模式:'light' 针对浅底黑字使用高色度棱镜着色与 LIGHT_PALETTES;'auto' 自动响应 data-theme / 宿主字色
   * @param {[string,string]|null} [o.lightBaseGradient=null] 浅色主题下的静止态字色渐变;缺省直接使用宿主 CSS color(黑色文字)
   */
  constructor(host, { words, holdMs = 700, baseOpacity = 1, palettes = PALETTES, baseGradient = null, lightBaseGradient = null, initialDelay = 0, loopPause = 0, once = false, natural = false, hover = false, autoPlay = !hover, theme = 'auto' }) {
    this.host = host; this.words = words; this.holdMs = holdMs; this.palettes = palettes; this.baseGradient = baseGradient; this.lightBaseGradient = lightBaseGradient; this.baseOpacity = baseOpacity; this.initialDelay = initialDelay; this.loopPause = loopPause; this.once = once; this.natural = natural; this.autoPlay = autoPlay; this.theme = theme; this.started = false;
    this.hoverTarget = hover === true ? host : (hover || null);
    this.hovered = false;
    this.index = 0; this.glyphs = []; this.state = 'idle'; this.t0 = 0; this.dead = false;
    this.raf = 0; this.pausedAt = 0; this.switchTimer = null;

    // DOM:sizer(不可见,撑开宽度并提供测量) + canvas(实际绘制)
    host.classList.add('shine-word');
    host.setAttribute('aria-label', words[0]);
    host.textContent = '';
    this.sizer = Object.assign(document.createElement('span'), { className: 'shine-word__sizer' });
    this.canvas = Object.assign(document.createElement('canvas'), { className: 'shine-word__canvas' });
    this.canvas.setAttribute('aria-hidden', 'true');
    host.append(this.sizer, this.canvas);
    this.sizer.textContent = words[0];

    this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (this.reduced || !this.#initRenderer()) { host.classList.add('shine-word--fallback'); host.classList.remove('shine-word--collapsed'); host.style.width = ''; return; }

    this.io = new IntersectionObserver(([e]) => {
      this.visible = Boolean(e && e.isIntersecting);
      if (this.visible) {
        if (this.state === 'done') { if (this.autoPlay) this.#showWord(); }   // once 模式且开启 autoPlay 时:再次进入视口重播
        else if (this.state !== 'idle') this.#startLoop();
      } else {
        this.#stopLoop();
      }
    }, { threshold: 0.1 });
    this.io.observe(host);
    this.visible = true;
    this.onVisChange = () => {
      if (document.hidden) this.#stopLoop();
      else if (this.state !== 'done' && this.state !== 'idle') this.#startLoop();
    };
    document.addEventListener('visibilitychange', this.onVisChange);

    if (this.hoverTarget) {
      this.onPointerEnter = (e) => {
        if (e.pointerType === 'touch') return;
        const wasHovered = this.hovered;
        this.hovered = true;
        if (!wasHovered) {
          if (!this.once && this.words.length > 1 && !this.autoPlay && this.state === 'done' && this.glyphs.length) {
            this.host.classList.add('shine-word--playing');
            this.state = 'exit'; this.t0 = performance.now(); this.pausedAt = 0;
            this.#startLoop();
            return;
          }
          const canInterruptTail = (this.once || !this.autoPlay) && this.state === 'enter' && (performance.now() - this.t0 > 1300);
          if (this.state === 'done' || canInterruptTail) this.replay({ force: canInterruptTail });
        }
      };
      this.onPointerLeave = (e) => {
        if (e.pointerType === 'touch') return;
        this.hovered = false;
      };
      this.onTapOrKey = (e) => {
        if (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') return;
        if (e.type === 'keydown') e.preventDefault();
        if (e.type === 'pointerdown' && e.pointerType !== 'touch') return;
        const canInterruptTail = this.state === 'enter' && (performance.now() - this.t0 > 1100);
        if (this.state === 'done' || canInterruptTail) {
          if (!this.once && this.words.length > 1 && this.started && this.glyphs.length) {
            this.index = (this.index + 1) % this.words.length;
            this.host.style.width = '';
            this.#showWord(false);
          } else {
            this.replay({ force: canInterruptTail });
          }
        }
      };
      this.hoverTarget.addEventListener('pointerenter', this.onPointerEnter);
      this.hoverTarget.addEventListener('pointerleave', this.onPointerLeave);
      this.hoverTarget.addEventListener('pointerdown', this.onTapOrKey);
      this.hoverTarget.addEventListener('keydown', this.onTapOrKey);
    }

    if (initialDelay > 0 && autoPlay) { host.style.width = '0px'; host.classList.add('shine-word--collapsed'); }   // 初始收起,前文居中
    (document.fonts?.ready ?? Promise.resolve()).then(() => this.#start());
    if (autoPlay) this.#startLoop();

    // 字号随视口变化(clamp/vw)或页面切换浅色/深色主题时重新烘焙
    let timer;
    this.onResize = () => { clearTimeout(timer); timer = setTimeout(() => { if (this.dead || !this.started) return; this.host.style.width = ''; this.#showWord(this.state === 'done'); }, 150); };
    addEventListener('resize', this.onResize);

    this.themeObserver = new MutationObserver(() => {
      if (this.dead || !this.started || this.theme !== 'auto') return;
      this.host.style.width = '';
      this.#showWord(this.state === 'done');
    });
    this.themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] });
  }

  /* 首次启动:可选的「前文居中停留」→ 槽位展开(宽度过渡)→ 词入场并扫光(若 !autoPlay 则直接静止渲染) */
  async #start() {
    if (this.dead) return;
    if (!this.autoPlay) {
      this.started = true;
      this.#showWord(true);
      return;
    }
    if (this.initialDelay > 0) {
      await new Promise((r) => setTimeout(r, this.initialDelay));
      if (this.dead) return;
      this.host.style.width = this.sizer.getBoundingClientRect().width + 'px';
      this.host.classList.remove('shine-word--collapsed');
      await new Promise((r) => setTimeout(r, 250));
      if (this.dead) return;
    }
    this.started = true;
    this.#showWord(false);
  }

  /** 重新触发当前词的入场与扫光动画 */
  replay({ force = false, rebake = false } = {}) {
    if (this.dead || this.reduced || !this.renderer) return;
    if (!force && this.state !== 'done') return;
    clearTimeout(this.switchTimer);
    this.started = true;
    this.host.classList.remove('shine-word--collapsed');
    if (this.glyphs.length && !rebake) {
      this.host.classList.add('shine-word--playing');
      this.state = 'enter'; this.t0 = performance.now(); this.pausedAt = 0;
      this.#startLoop();
    } else {
      this.#showWord(false);
    }
  }

  /** 动态更新配置并重新烘焙(用于交互式预览器) */
  setOptions(patch = {}, { rest = false } = {}) {
    Object.assign(this, patch);
    if (this.dead) return;
    clearTimeout(this.switchTimer);
    this.index = 0;
    this.host.style.width = '';
    this.host.classList.remove('shine-word--collapsed');
    if (this.reduced || !this.renderer) {
      this.sizer.textContent = this.words[0];
      this.host.setAttribute('aria-label', this.words[0]);
      return;
    }
    this.started = true;
    this.#showWord(rest);
  }

  destroy() {
    this.dead = true;
    this.#stopLoop();
    clearTimeout(this.switchTimer);
    this.io?.disconnect();
    this.themeObserver?.disconnect();
    removeEventListener('resize', this.onResize);
    if (this.onVisChange) document.removeEventListener('visibilitychange', this.onVisChange);
    if (this.hoverTarget) {
      this.hoverTarget.removeEventListener('pointerenter', this.onPointerEnter);
      this.hoverTarget.removeEventListener('pointerleave', this.onPointerLeave);
      this.hoverTarget.removeEventListener('pointerdown', this.onTapOrKey);
      this.hoverTarget.removeEventListener('keydown', this.onTapOrKey);
    }
    this.host.classList.remove('shine-word--playing');
    this.#disposeGlyphs();
  }

  #startLoop() {
    if (this.dead || !this.visible || document.hidden || this.raf) return;
    if (this.pausedAt) {
      this.t0 += performance.now() - this.pausedAt;
      this.pausedAt = 0;
    }
    this.raf = requestAnimationFrame(this.#tick);
  }

  #stopLoop() {
    if (this.raf) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
    }
    if (!this.pausedAt) this.pausedAt = performance.now();
  }

  /* ───── 共享 WebGL 渲染器 + 实例 2D 画布(避免多实例触发浏览器 WebGL 上下文上限) ───── */
  #initRenderer() {
    const r = getSharedRenderer();
    const ctx = this.canvas.getContext('2d');
    if (!r || !ctx) return false;
    this.renderer = r;
    this.ctx = ctx;
    this.scene = new THREE.Scene();
    return true;
  }

  #isLightTheme(csColor) {
    if (this.theme === 'light') return true;
    if (this.theme === 'dark') return false;
    const themedEl = this.host.closest('[data-theme]') || document.documentElement;
    const dt = themedEl?.dataset?.theme;
    if (dt === 'light') return true;
    if (dt === 'dark') return false;
    const root = document.documentElement.classList;
    if (root.contains('light')) return true;
    if (root.contains('dark')) return false;
    const c = new THREE.Color(csColor);
    return (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b) < 0.18;
  }

  /* ───── 把当前词烘焙成「每字一个 mesh」 ───── */
  #showWord(rest = false) {
    const word = this.words[this.index];
    this.sizer.textContent = word;
    this.host.setAttribute('aria-label', word);
    this.#disposeGlyphs();

    const cs = getComputedStyle(this.sizer);
    const box = this.sizer.getBoundingClientRect();
    const fontSize = parseFloat(cs.fontSize) || box.height;
    const lineH = parseFloat(cs.lineHeight) || box.height;
    const pr = Math.min(devicePixelRatio || 1, 2);
    const W = Math.ceil(box.width + PAD * 2), H = Math.ceil(box.height + PAD * 2);
    this.W = W; this.H = H; this.pr = pr; this.fontSize = fontSize;
    if (!this.host.style.width) this.host.style.width = box.width + 'px';   // 先固定一次宽度,之后的变化才有 CSS 过渡

    this.canvas.width = Math.ceil(W * pr); this.canvas.height = Math.ceil(H * pr);
    this.canvas.style.width = W + 'px'; this.canvas.style.height = H + 'px';
    this.camera = new THREE.OrthographicCamera(0, W, H, 0, -1, 1);   // 像素坐标,y 向上

    // 字符宽度:用前缀测量保留字距调整,再按 DOM 实际宽度缩放对齐
    const m = document.createElement('canvas').getContext('2d');
    m.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    if ('letterSpacing' in m && cs.letterSpacing !== 'normal') m.letterSpacing = cs.letterSpacing;
    const chars = Array.from(word);
    let prev = 0, acc = '';
    const adv = chars.map((c) => { acc += c; const w = m.measureText(acc).width; const a = Math.max(0, w - prev); prev = w; return a; });
    const k = box.width / (adv.reduce((s, v) => s + v, 0) || 1);
    const fm = m.measureText('Hg');
    const asc = fm.fontBoundingBoxAscent ?? fontSize * 0.8, desc = fm.fontBoundingBoxDescent ?? fontSize * 0.2;
    const isLight = this.#isLightTheme(cs.color);
    const grad = isLight ? (this.lightBaseGradient ?? (this.theme === 'light' ? this.baseGradient : null)) : this.baseGradient;
    const textColor = new THREE.Color(grad?.[0] ?? cs.color);
    const textColor2 = new THREE.Color(grad?.[1] ?? grad?.[0] ?? cs.color);
    const rawPal = this.palettes[this.index % this.palettes.length];
    const stops = isLight
      ? (rawPal.lightStops ?? (BUILTIN_DARK_STOPS.get(rawPal.name) === rawPal.stops ? BUILTIN_LIGHT_STOPS.get(rawPal.name) : null) ?? rawPal.stops)
      : rawPal.stops;
    const pal = stops.map((c) => new THREE.Vector3(...c));  // 每换一个词换一套配色

    let x = 0, n = 0;
    chars.forEach((ch, i) => {
      const a = adv[i] * k;
      if (ch.trim()) {
        const pw = Math.max(1, a + GLYPH_PAD * 2), ph = lineH + GLYPH_PAD * 2;
        const c = document.createElement('canvas');
        c.width = Math.ceil(pw * pr); c.height = Math.ceil(ph * pr);
        const g = c.getContext('2d');
        g.scale(pr, pr); g.font = m.font; g.fillStyle = '#fff'; g.textBaseline = 'alphabetic';
        g.fillText(ch, GLYPH_PAD, GLYPH_PAD + (lineH - asc - desc) / 2 + asc);
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace; tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;

        const geo = new THREE.PlaneGeometry(pw, ph);
        const mat = new THREE.ShaderMaterial({
          vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthTest: false, depthWrite: false, premultipliedAlpha: true, toneMapped: false,
          uniforms: {
            uGlyphMap: { value: tex }, uPal: { value: pal }, uTextColor: { value: textColor.clone() }, uTextColor2: { value: textColor2.clone() }, uBaseOpacity: { value: this.baseOpacity },
            uOpacity: { value: 0 }, uShineStrength: { value: 0 }, uLightMode: { value: isLight ? 1 : 0 },
            uPrimaryProgress: { value: 0 }, uSecondaryProgress: { value: 0 }, uSecondaryStrength: { value: 0 },
            uGlyphLeft: { value: PAD + x - GLYPH_PAD - PAD }, uGlyphWidth: { value: pw }, uWordWidth: { value: box.width }, uWordAspect: { value: box.width / ph },
          },
        });
        const mesh = new THREE.Mesh(geo, mat);
        const baseY = H - (PAD + box.height / 2);        // 单行:垂直居中
        mesh.position.set(PAD + x + a / 2, baseY, 0);
        this.scene.add(mesh);
        this.glyphs.push({ mesh, geo, mat, tex, baseY, delay: this.natural ? n++ * NATURAL_STAGGER : stagger(n++) });
      }
      x += a;
    });
    this.enterDur = Math.max(0, ...this.glyphs.map((g) => g.delay)) + (this.natural ? NATURAL_MS : ENTER_MS);
    this.exitDur = Math.max(0, ...this.glyphs.map((g) => g.delay)) + EXIT_MS;

    if (rest) {
      this.#rest();
      return;
    }
    this.host.classList.add('shine-word--playing');
    this.state = 'enter'; this.t0 = performance.now(); this.pausedAt = 0;
    this.#startLoop();
  }

  #rest() {
    for (const g of this.glyphs) {
      const u = g.mat.uniforms;
      g.mesh.position.y = g.baseY; g.mesh.scale.y = 1;
      u.uOpacity.value = 1; u.uShineStrength.value = 0;
    }
    this.#render();
    this.host.classList.remove('shine-word--playing');
    this.state = 'done';
    if (this.raf) { cancelAnimationFrame(this.raf); this.raf = 0; }
    this.pausedAt = 0;
  }

  #disposeGlyphs() {
    for (const g of this.glyphs) { this.scene.remove(g.mesh); g.geo.dispose(); g.mat.dispose(); g.tex.dispose(); }
    this.glyphs = [];
  }

  /* ───── 主循环:enter → shine → hold → exit → 切词 ───── */
  #tick = (now) => {
    this.raf = 0;
    if (this.dead || !this.visible || document.hidden || this.state === 'done') return;
    if (!this.glyphs.length) {
      this.raf = requestAnimationFrame(this.#tick);
      return;
    }
    const t = now - this.t0;

    if (this.state === 'enter' || this.state === 'hold') {
      this.#frame('enter', t);
      const stopAfterSweep = this.once || (!this.autoPlay && this.hoverTarget && !this.hovered);
      if (stopAfterSweep && t > this.enterDur + SHINE_MS - SHINE_OVERLAP) { this.#rest(); return; }   // 静止在最终字形
      if (t > this.enterDur + SHINE_MS - SHINE_OVERLAP + this.holdMs) { this.state = 'exit'; this.t0 = now; }
    } else if (this.state === 'exit') {
      this.#frame('exit', t);
      if (t > this.exitDur) {
        this.state = 'switching';
        this.index = (this.index + 1) % this.words.length;
        this.sizer.textContent = this.words[this.index];
        if (this.index === 0 && this.loopPause > 0) {
          // 一轮结束:槽位收起,回到只剩前文居中的「干净」状态,停留 loopPause 后再开始下一轮
          this.host.style.width = '0px';
          this.host.classList.add('shine-word--collapsed');
          this.switchTimer = setTimeout(() => {
            if (this.dead) return;
            this.host.style.width = this.sizer.getBoundingClientRect().width + 'px';
            this.host.classList.remove('shine-word--collapsed');
            this.switchTimer = setTimeout(() => !this.dead && this.#showWord(), 250);
          }, this.loopPause);
        } else {
          this.host.style.width = this.sizer.getBoundingClientRect().width + 'px';  // CSS transition 负责宽度过渡
          this.switchTimer = setTimeout(() => !this.dead && this.#showWord(), 250);
        }
        return;
      }
    }
    this.raf = requestAnimationFrame(this.#tick);
  };

  #frame(phase, t) {
    // 扫光进度:主光环 + 延迟 320ms 的次光环
    const c = phase === 'enter' ? Math.max(0, t + SHINE_OVERLAP - this.enterDur) : 0;
    const shine = c > 0;
    const primary = cubicBezier(clamp01(c / SHINE_MS), 0.1, 0, 0.5, 1);
    const sp = clamp01((c - SECOND_DELAY) / SECOND_MS);
    const secondary = cubicBezier(sp, 0.1, 0, 0.5, 1), secondaryStrength = clamp01(sp / 0.1);
    const s = this.fontSize * RISE;

    for (const g of this.glyphs) {
      let o = 1, dy = 0, sy = 1;
      if (phase === 'exit') { const e = cubicBezier((t - g.delay) / EXIT_MS, 0.4, 0, 1, 1); o = 1 - e; dy = s * e; }
      else if (this.natural) { const n = naturalEnter((t - g.delay) / NATURAL_MS); o = n.o; dy = s * n.y; sy = n.sy; }
      else { const e = cubicBezier((t - g.delay) / ENTER_MS, 0, 0, 0.3, 1); o = e; dy = -s * (1 - e); }
      const u = g.mat.uniforms;
      g.mesh.position.y = g.baseY + dy; g.mesh.scale.y = sy;
      u.uOpacity.value = o; u.uShineStrength.value = shine ? 1 : 0;
      u.uPrimaryProgress.value = primary; u.uSecondaryProgress.value = secondary; u.uSecondaryStrength.value = secondaryStrength;
    }
    this.#render();
  }

  #render() {
    const r = this.renderer;
    const pr = this.pr || 1;
    const pw = Math.ceil(this.W * pr), ph = Math.ceil(this.H * pr);
    if (!pw || !ph) return;
    if (r.domElement.width < pw || r.domElement.height < ph) {
      r.setPixelRatio(1);
      r.setSize(Math.max(r.domElement.width, pw), Math.max(r.domElement.height, ph), false);
    }
    const totalH = r.domElement.height;
    r.setViewport(0, 0, pw, ph);
    r.setScissor(0, 0, pw, ph);
    r.setScissorTest(true);
    r.setRenderTarget(null);
    r.clear(true, false, false);
    r.render(this.scene, this.camera);                      // 只画字形(扫光染色在片元着色器里),无外发光
    this.ctx.clearRect(0, 0, pw, ph);
    this.ctx.drawImage(r.domElement, 0, totalH - ph, pw, ph, 0, 0, pw, ph);
  }
}
