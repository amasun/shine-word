<div align="center">

# Shine Word

**Chromatic light-sweep typography for the web** — Letters fly in one by one while a 6-stop heat-map halo sweeps across them, then settles into crisp CSS text or a static gradient. **Framework-free, CSS-styled, and zero idle GPU cost.**

[Live Preview](https://amasun.github.io/shine-word/) · [Install](#install) · [Usage](#usage) · [Add With AI](#add-with-your-ai-agent) · [Options](#options) · [Demo](#demo)

<p>
  <img src="https://img.shields.io/badge/Three.js-%3E%3D0.160-000000?style=flat-square&logo=threedotjs&logoColor=white" alt="Three.js >= 0.160" />
  <img src="https://img.shields.io/badge/WebGL-GLSL_Shader-4f6bff?style=flat-square&logo=webgl&logoColor=white" alt="WebGL GLSL Shader" />
  <img src="https://img.shields.io/badge/ES_Modules-Native_JS-12a26b?style=flat-square&logo=javascript&logoColor=white" alt="ES Modules" />
  <img src="https://img.shields.io/badge/Styling-Plain_CSS-0ea5e9?style=flat-square&logo=css&logoColor=white" alt="Plain CSS" />
  <img src="https://img.shields.io/badge/Framework-Agnostic-8b5cf6?style=flat-square" alt="Framework Agnostic" />
  <img src="https://img.shields.io/badge/Theme-Light_%26_Dark-18181c?style=flat-square" alt="Light & Dark" />
  <img src="https://img.shields.io/badge/Version-v0.1.0-0f172a?style=flat-square" alt="v0.1.0" />
</p>

</div>

---

<p align="center">
  <img src="docs/hero-light.gif" width="820" alt="shine-word light theme: black text swept by a chromatic prism" />
  <br />
  <sub><b>Light theme carousel (<code>natural: true</code>)</b> — single-line Plus Jakarta Sans medium italic with prismatic sweep across black ink.</sub>
</p>

<p align="center">
  <img src="docs/carousel-dark.gif" width="820" alt="shine-word dark theme carousel: cycling phrases with glowing thermal sweeps" />
  <br />
  <sub><b>Dark theme carousel</b> — multi-word cycling with inline width morphing, rotating palettes, and a resting CSS gradient.</sub>
</p>

<p align="center">
  <img src="docs/palettes.gif" width="820" alt="shine-word five built-in palettes: Aurora, Gold, Emerald, Rose, and Ice" />
  <br />
  <sub><b>Five built-in palettes</b> — <code>Aurora</code>, <code>Gold</code>, <code>Emerald</code>, <code>Rose</code>, and <code>Ice</code> (hover-triggered on the preview page).</sub>
</p>

> [!TIP]
> **Interactive Preview:** Open [amasun.github.io/shine-word](https://amasun.github.io/shine-word/) to switch between Light and Dark themes, test all five palettes, compare `natural` vs. linear motion, type custom phrases, and hover specimen cards.

---

## Install

```bash
npm i three          # peer dependency (>= 0.160)
```

Copy [`src/shine-word.js`](src/shine-word.js) into your project (or import it directly from this repository). The host element's `font`, `letter-spacing`, `color`, and `line-height` are read from computed CSS and baked into the glyph planes automatically.

## Usage

### 1. Markup & CSS

```html
<h1>Real-time search, <span class="shine" id="word">built for AI</span></h1>
```

```css
.shine {
  position: relative;
  display: inline-block;
  vertical-align: bottom;
  font-style: italic;
  clip-path: inset(-0.6em -100% -0.6em -0.55em);
  transition: width 0.26s cubic-bezier(0.22, 1, 0.36, 1);
}
.shine-word__sizer { display: block; width: max-content; white-space: pre; visibility: hidden; }
.shine-word__canvas { position: absolute; top: -24px; left: -24px; pointer-events: none; }
.shine-word--fallback .shine-word__sizer { visibility: visible; }   /* shown if WebGL is unavailable */
.shine-word--fallback .shine-word__canvas { display: none; }
```

### 2. Initialize

```js
import { ShineWord } from './src/shine-word.js';

// Multi-word carousel
new ShineWord(document.getElementById('word'), {
  words: ['built for AI', 'built for agents'],
  baseGradient: ['#70fe7e', '#F4FE38'],
});

// Play once on load, then rest on the final glyphs
new ShineWord(document.getElementById('word'), {
  words: ['fastest'],
  baseGradient: ['#70fe7e', '#F4FE38'],
  once: true,
  natural: true,
});

// Rest quietly at zero GPU cost; sweep only when hovered
new ShineWord(document.getElementById('word'), {
  words: ['fastest'],
  baseGradient: ['#70fe7e', '#F4FE38'],
  once: true,
  natural: true,
  hover: true,          // or pass a parent card HTMLElement
});
```

## Add With Your AI Agent

Paste this into **Cursor, Claude Code, Codex**, or any coding agent:

```text
Add shine-word (https://github.com/amasun/shine-word) to my project. Read its README.md and src/shine-word.js first.

1. Ensure `three` (>= 0.160.0) is installed and copy `src/shine-word.js` into my source tree.
2. Add the `.shine`, `.shine-word__sizer`, `.shine-word__canvas`, and `.shine-word--fallback` CSS rules.
3. Wrap the key emphasis phrase in `<span class="shine">...</span>`:
   - Hero headline: `{ once: true, natural: true, hover: true, autoPlay: true }`.
   - Secondary cards: `{ once: true, natural: true, hover: cardElement }`.
   - Light/dark themes work automatically (`theme: 'auto'`).
4. Call `instance.destroy()` on unmount if used in React, Vue, or Svelte.
```

## Options

| Option | Default | Description |
| :--- | :--- | :--- |
| `words` | – | Words to display (cycles as a carousel when `words.length > 1` and `once` is `false`). |
| `once` | `false` | Play entrance + sweep once and rest; replays on viewport re-entry when `autoPlay` is `true`. |
| `natural` | `false` | Disney-style motion: 30ms stagger, cubic ease-out, overshoot, stretch & landing squash. |
| `hover` | `false` | `true` (host span) or a container `HTMLElement` to trigger playback on pointer hover / tap. |
| `autoPlay` | `!hover` | Play automatically on load. Defaults to `false` when `hover` is set; pass `hover: true, autoPlay: true` to play once on load and replay on hover. |
| `theme` | `'auto'` | `'auto'` \| `'dark'` \| `'light'`. Adapts prism optics for black text on light backgrounds; `'auto'` follows `data-theme` / `.light` / `.dark` or host text luminance. |
| `palettes` | `PALETTES` | 6-stop thermal colour schemes (`aurora`, `gold`, `emerald`, `rose`, `ice`); auto-maps to `LIGHT_PALETTES` in light theme. |
| `baseGradient` | host `color` | Resting colour as a left→right CSS gradient `[from, to]` in dark theme. |
| `lightBaseGradient` | host `color` | Optional resting gradient `[from, to]` in light theme (defaults to host black CSS `color`). |
| `baseOpacity` | `1` | Opacity of the resting glyphs. |
| `holdMs` | `700` | How long each word rests (ms) after the sweep before exiting in carousel mode. |
| `initialDelay` | `0` | Delay (ms) before the first entrance, starting with the word slot collapsed. |
| `loopPause` | `0` | Pause (ms) after each full carousel round, with the word slot collapsed. |

### Instance Methods

| Method | Description |
| :--- | :--- |
| `sw.replay({ force, rebake })` | Trigger a sweep programmatically (`force: true` restarts even if mid-sweep). |
| `sw.setOptions(patch, { rest })` | Dynamically update options, re-measure CSS typography, and rebake glyphs. |
| `sw.destroy()` | Disconnect observers, remove listeners, and dispose GPU geometries/textures. |

## Demo

Open [https://amasun.github.io/shine-word/](https://amasun.github.io/shine-word/), or serve locally:

```bash
npx serve .      # open / for interactive preview, or /demo/ for minimal demo
```

*(Any static server works; both pages import `three` from jsDelivr via an import map.)*

## Notes

- Respects the host's font; load your web font before constructing, or call again after `document.fonts.ready` (`ShineWord` awaits `document.fonts.ready` automatically).
- All `ShineWord` instances on a page share a single off-screen `THREE.WebGLRenderer`, avoiding browser WebGL context limits, and pause automatically when off-screen or in a hidden tab.
- The core implementation was extracted from the effect used on bonjour.bio. Please check the original source's terms before reusing it commercially; this repository ships no license file.
