# shine-word

A small, framework-free Three.js effect: a word whose letters fly in one by one while a colourful heat-map light sweeps across them, then settles into a static gradient. It can loop through several words (carousel) or play once for a static headline.

The host element's `font`, `color` and `line-height` are read from CSS and baked into the glyph texture, so you style it with plain CSS.

**Live Preview:** [https://amasun.github.io/shine-word/](https://amasun.github.io/shine-word/)

<p align="center">
  <img src="docs/hero-light.gif" width="820" alt="shine-word light theme: black text swept by a chromatic prism" />
  <br />
  <sub><b>Light theme (<code>once: true, natural: true</code>)</b> — prismatic sweep across black ink, settling back to crisp CSS text color.</sub>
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

## Install

```bash
npm i three          # peer dependency (>= 0.160)
```

Copy `src/shine-word.js` into your project (or import it from this repo).

## Usage

```html
<h1>Real-time search, <span class="shine" id="word">built for AI</span></h1>
```

```css
.shine { position: relative; display: inline-block; vertical-align: bottom; font-style: italic;
         clip-path: inset(-0.4em -100% -0.4em -0.4em); transition: width .26s cubic-bezier(.22,1,.36,1); }
.shine-word__sizer { display: block; width: max-content; white-space: pre; visibility: hidden; }
.shine-word__canvas { position: absolute; top: -24px; left: -24px; pointer-events: none; }
.shine-word--fallback .shine-word__sizer { visibility: visible; }   /* shown if WebGL is unavailable */
.shine-word--fallback .shine-word__canvas { display: none; }
```

```js
import { ShineWord } from './shine-word.js';

// carousel
new ShineWord(document.getElementById('word'), {
  words: ['built for AI', 'built for agents'],
  baseGradient: ['#70fe7e', '#F4FE38'],
});

// play once, then rest on the final glyphs
new ShineWord(document.getElementById('word'), {
  words: ['fastest'], baseGradient: ['#70fe7e', '#F4FE38'], once: true, natural: true,
});

// rest quietly at zero GPU cost; play only when hovered
new ShineWord(document.getElementById('word'), {
  words: ['fastest'], baseGradient: ['#70fe7e', '#F4FE38'], once: true, natural: true, hover: true,
});
```

## Options

| Option | Default | Description |
|---|---|---|
| `words` | – | Words to show (a carousel when more than one). |
| `holdMs` | `700` | How long a word rests after the sweep. |
| `palettes` | built-in `PALETTES` | Heat-map colour schemes; word *i* uses `palettes[i % n]` (auto-adapts to `LIGHT_PALETTES` in light theme). |
| `baseOpacity` | `1` | Opacity of the resting glyphs. |
| `baseGradient` | host `color` | Resting colour as a left→right CSS gradient `[from, to]` in dark theme. |
| `lightBaseGradient` | host `color` | Optional resting gradient `[from, to]` in light theme (defaults to host black CSS `color`). |
| `theme` | `'auto'` | `'auto'` \| `'dark'` \| `'light'`. Adapts shader prism optics for black text on light backgrounds; `'auto'` follows `data-theme` / `.light` / `.dark` or host text luminance. |
| `loopPause` | `0` | Pause (ms) after each full carousel round, with the word slot collapsed. |
| `once` | `false` | Play the entrance + sweep once and rest; replays when re-entering the viewport (when `autoPlay` is `true`). Meant for static headlines. |
| `natural` | `false` | Disney-style motion: ease in/out, overshoot and settle, vertical stretch and squash, staggered letters. |
| `initialDelay` | `0` | Delay (ms) before the first entrance, with the slot collapsed. |
| `hover` | `false` | `true` (host element) or a container `HTMLElement` to trigger playback on pointer hover / tap. |
| `autoPlay` | `!hover` | Play automatically on load / viewport entry. Defaults to `false` when `hover` is set; pass `hover: true, autoPlay: true` to play once on load and replay on hover. |

Instance methods: `sw.replay({ force: true })` to trigger a sweep programmatically, `sw.setOptions(patch)` to update options and rebake, and `sw.destroy()` to clean up observers and GPU resources.

## Demo

Open [https://amasun.github.io/shine-word/](https://amasun.github.io/shine-word/), or serve locally:

```bash
npx serve .      # open / for interactive preview, or /demo/ for minimal demo
```

(or any static server; both pages import `three` from a CDN via an import map).

## Notes

- Respects the host's font; load your web font before constructing, or call again after `document.fonts.ready`.
- The animation pauses when the element is off-screen.
- The core implementation was extracted from the effect used on bonjour.bio. Please check the original source's terms before reusing it commercially; this repository ships no license file.
