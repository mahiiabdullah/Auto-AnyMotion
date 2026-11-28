<div align="center">

<img src="public/app-icon.svg" width="88" alt="">

# Auto-AnyMotion

**Turn a script into a narrated 3D cartoon explainer, or a talking-head recording into a polished edit, all on your own PC, for free.**

Write or generate a script, pick scene types, and the app makes the voice, animation, captions and final MP4.
Or drop in a video of yourself talking: it transcribes you and adds layouts and motion graphics timed to your words.
In English, Bengali (বাংলা) and Hindi (हिन्दी).

[![License: MIT](https://img.shields.io/badge/license-MIT-7c6cff.svg)](LICENSE)
![Platform](https://img.shields.io/badge/platform-Windows%2010%20%7C%2011-0078d4.svg)
![Node](https://img.shields.io/badge/node-24%2B-3c873a.svg)
![Python](https://img.shields.io/badge/python-3.11-3776ab.svg)
![Runs offline](https://img.shields.io/badge/runs-100%25%20local-22c55e.svg)
![Cost](https://img.shields.io/badge/cost-%240-f59e0b.svg)

<img src="docs/images/showcase.jpg" width="900" alt="Four frames rendered by the app: a softmax bar chart, a 3D matrix multiplication, an 8-bit left shift and a small neural network, each with the cartoon host and captions">

<sub>Real frames rendered by the app. Every number on screen is computed, not typed.</sub>

[Quick start](#-quick-start) · [Make a video](#-make-your-first-video) · [Scene types](#-scene-types) · [AI helper](#-ai-helper) · [For developers](#-for-developers) · [Troubleshooting](#-troubleshooting)

</div>

---

## ✨ Features

| | |
| --- | --- |
| 🖥️ **One desktop app** | Script, edit, review and export without leaving the window. No accounts, no cloud, no watermark. |
| 🗣️ **Natural voices** | 27 English voices (Kokoro), 9 Bangladeshi Bengali voices (Piper bn_BD and a VITS voice), 10 expressive Bengali and Hindi voices (Indic Parler-TTS) and 4 fast Hindi voices, all made on your PC. |
| 🎥 **Talking videos** | Upload a recording of someone talking. The app transcribes it (Whisper), the AI plans beats, and the speaker moves between full screen, side card, split and corner circle while icon cards, lists, flows, keywords, big numbers and code appear on their words. |
| 🎬 **14 animated scene types** | Title, bullets, code walkthrough, equations, charts, bits, matrices, neural networks, attention and more. Fill in a form; the animation is done for you. |
| 🧑 **Cartoon host** | A 3D person (or robot) who stands beside the content, points and reacts. |
| 🎯 **Word-level timing** | Click a word in the narration and the next item appears exactly when it is spoken. |
| 🤖 **AI helper, optional** | Write a whole video from a topic, or split your script into scenes. Local (Ollama, private) or Google Gemini (free key). |
| 🔍 **Built-in review** | Layout scan, pronunciation check with speech recognition, still frames, notes and per-scene approval. |
| 📦 **Ready to upload** | 1080p 30 fps MP4, captions (`.srt`), YouTube chapters and a thumbnail. |
| ↩️ **Safe editing** | Autosave, undo/redo, named versions and a trash folder. |
| 🎨 **4 looks** | Midnight, Daylight, Chalkboard and Sunset themes, plus background music that ducks under speech. |

<table>
<tr>
<td width="50%"><img src="docs/images/new-video.jpg" alt="New video dialog with four ways to start"><br><sub><b>New video</b>: from a topic, your script, or blank</sub></td>
<td width="50%"><img src="docs/images/editor.jpg" alt="Editor with scene list, preview, timeline and scene form"><br><sub><b>Editor</b>: scenes, preview, timeline and reveal points</sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/images/review.jpg" alt="Review panel with layout and pronunciation checks"><br><sub><b>Review</b>: automatic checks before you export</sub></td>
<td width="50%"><img src="docs/images/library.jpg" alt="Library of voices"><br><sub><b>Library</b>: voices, music, images and scene types</sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/images/talking-editor.jpg" alt="Talking-video editor with layout buttons, the speaker in a corner circle and word-timed captions"><br><sub><b>Talking videos</b>: layouts, graphics and captions on a real recording</sub></td>
<td width="50%"><img src="docs/images/bengali.jpg" alt="A Bengali video frame: 3D bits for the number 5 with Bengali captions"><br><sub><b>বাংলা · हिन्दी</b>: Bengali and Hindi videos with Bangladeshi and Indian voices</sub></td>
</tr>
</table>

## 🚀 Quick start

### 1. What you need

| | Minimum | Notes |
| --- | --- | --- |
| OS | Windows 10 or 11 | macOS and Linux are not supported yet |
| Memory | 8 GB RAM | 16 GB recommended, needed for the larger local AI models |
| Graphics | Any | Integrated graphics are fine |
| Disk | About 6 GB free | Packages and voice models |

Install the tools once (open **PowerShell** and paste):

```powershell
winget install Git.Git OpenJS.NodeJS.LTS Python.Python.3.11
```

Optional extras:

```powershell
winget install Ollama.Ollama     # local, private AI helper
winget install MiKTeX.MiKTeX     # only for Manim math clips in hand-coded videos
```

Close and reopen PowerShell afterwards so the new commands are found.

### 2. Download and set up

```powershell
git clone https://github.com/mahiiabdullah/Auto-AnyMotion.git
cd Auto-AnyMotion
powershell -ExecutionPolicy Bypass -File setup.ps1
```

`setup.ps1` checks your tools, installs all packages, generates the built-in music and adds **Animation Studio** shortcuts to your Desktop and Start menu. The first run takes 10 to 20 minutes, mostly downloading Python packages.

### 3. Open the app

Double-click **Animation Studio** on your Desktop, or run:

```powershell
npm run app
```

The first time you make a voice, the voice model (about 350 MB) downloads once. After that everything works offline.

### 4. (Optional) Bengali and Hindi voices

Kokoro's Hindi voices work out of the box. For Bengali (including **Dhaka**, a voice trained on Bangladeshi Bengali) and more natural Hindi voices:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\setup-indic.ps1
```

The Bangladeshi voice works right after this. For the Indic Parler voices, also accept the model's terms at [huggingface.co/ai4bharat/indic-parler-tts](https://huggingface.co/ai4bharat/indic-parler-tts) (free account) and paste a Hugging Face **Read** token in **Settings › Bengali & Hindi voices**. The model (about 3.7 GB) downloads on first use.

### 5. (Optional) Turn on the AI helper

Open **Settings** (gear icon, bottom left):

- **Local:** with Ollama installed, click **Download** next to a model. *Qwen 3.5* (about 6.6 GB) is recommended for 16 GB RAM; *Qwen 3.5 4B* is faster on smaller machines.
- **Gemini:** get a free key at [aistudio.google.com](https://aistudio.google.com/apikey) and paste it in. On the free tier, Google may use what you send to improve its products.

## 🎬 Make your first video

1. **New video.** Pick how to start:
   - **From a topic:** the AI writes the script and picks the visuals.
   - **My script + AI visuals:** paste your script; the AI splits it into scenes.
   - **My script:** each paragraph becomes a scene, no AI needed.
   - **Blank:** add scenes yourself.
2. **Edit.** Click a scene on the left. On the right, change its narration, scene type and content. The preview updates instantly.
3. **Set reveal points.** Click the word where the next item should appear, or type `|` in the narration:

   ```text
   Take matrix A. | Multiply it by matrix B, | and each cell is a row times a column.
   ```
4. **Review.** Scan the layout, check pronunciation and look at still frames. Approve scenes as you go.
5. **Export.** Render a quick **draft** (half size, about 1 minute), watch it, then render the **final video**.

Finished files are in `out/<video-name>/`: the MP4, `.srt` captions, `chapters.txt` and `thumbnail.jpg`.

> [!TIP]
> Open the **Template Tour** demo video first. It shows every scene type with working examples.

### Make a talking video

1. **New video › From a talking video.** Drop in your recording (MP4, MOV, WEBM or MKV, up to 15 minutes) and pick its language.
2. Add **context for the AI** (topic, audience, words to highlight) and, if you read from a script, paste it to fix caption spelling.
3. The app transcribes the speech, cuts long pauses (optional) and the AI plans every beat.
4. Edit any beat: **layout** (full screen, card left or right, split, corner circle, graphic only), **graphic** and its text, **reveal points** (click a word), **zoom and framing**, **trim**, **split** at a word, **merge**, or **cut** it out. Ask the AI to redo one beat with a wish like "show the three tools as cards".
5. **Video settings** controls the whole look: light or dark, brand color, background, top label, logo, captions (style, position, size), frame roundness, border, shadow, transition speed and pause cutting.

### Keyboard shortcuts

| Key | Action |
| --- | --- |
| `Space` | Play / pause |
| `←` `→` (hold `Shift` for bigger steps) | Move the playhead |
| `↑` `↓` | Previous / next scene |
| `Ctrl+Z` / `Ctrl+Y` | Undo / redo |

## 🧩 Scene types

| Scene type | Use it for |
| --- | --- |
| **Title** | Opening title and subtitle |
| **Host talks** | The host speaks with a short caption beside them |
| **Bullet points** | A list that appears one item at a time |
| **Process steps** | A flow of boxes with arrows |
| **Compare** | Two columns side by side (list vs array, CPU vs GPU) |
| **Image** | Any picture from your library |
| **Code walkthrough** | Syntax-highlighted code with line-by-line highlights |
| **Equation** | LaTeX formulas, built up step by step |
| **Bar chart** | Values that grow into bars |
| **Bits** | Binary numbers with `AND`, `OR`, `XOR`, `NOT` and shifts, computed for you |
| **Matrix** | 3D matrices: multiply, add, subtract, transpose, softmax, ReLU |
| **Neural network** | Layers of neurons with a signal passing through |
| **Attention** | Words connected by attention weights |
| **Recap & outro** | Summary and goodbye |

Talking videos have their own flat graphics: **Headline**, **Icon cards**, **List**, **Flow**, **Compare**, **Big number**, **Quote**, **Keywords**, **Code**, **Image** and **Speaker only**.

Results such as matrix products, softmax percentages and bit operations are calculated by the app, so the numbers on screen are always correct.

## 🤖 AI helper

| Mode | Private | Speed (plan a 1.5 min video) | Quality |
| --- | --- | --- | --- |
| **Local**: Qwen 3.5 (9.7B) | ✅ Offline | About 3 min on a Ryzen 9 CPU | Good, follows the requested length |
| **Local**: Qwen 3.5 4B | ✅ Offline | Under 1 min | Shorter scripts |
| **Gemini** (free key) | ❌ Sent to Google | Seconds | Best |
| **Auto** | | | Gemini if a key is set, otherwise local; falls back to local if Gemini fails |

The AI only fills in forms. Everything it writes is checked and can be edited, and you can make whole videos without any AI.

## 🛠️ How it works

```mermaid
flowchart LR
  A[Script or topic] -->|AI helper, optional| B[project.json<br/>scenes + narration]
  B --> C[Voice<br/>Kokoro TTS]
  C --> D[Word timings<br/>reveal points]
  B --> E[Scene templates<br/>React + Three.js]
  D --> E
  E --> F[Live preview<br/>Remotion Player]
  E --> G[Render<br/>Remotion]
  G --> H[MP4 + captions<br/>+ chapters + thumbnail]
```

| Part | Built with |
| --- | --- |
| Desktop window | Electron |
| Backend | Node.js (runs TypeScript directly), Hono, job queue with live progress |
| Interface | React 19, Vite, Zustand |
| Animation and rendering | Remotion, React Three Fiber, Three.js (toon style), KaTeX, Shiki |
| Voice and speech check | Kokoro-82M, Indic Parler-TTS (Bengali, Hindi), faster-whisper (large-v3-turbo for talking videos) |
| Math clips | Manim Community |
| AI | Ollama (local) or Google Gemini |

## 📁 Project layout

```text
Auto-AnyMotion/
├── app/                 Interface (React)
│   └── src/
│       ├── pages/       Home, New video, Library, Settings
│       └── editor/      Scene list, preview, timeline, inspector, review, export
├── server/              Backend: projects, voice, rendering, AI, command line
├── desktop/             Electron window and icon
├── src/                 Video renderer (Remotion)
│   ├── project/         project.json format, timing, voices and themes
│   ├── templates/       The 14 scene types: form fields, look and math
│   ├── kit/             Shared parts: host, 3D blocks, captions, themes
│   ├── talking/         Talking videos: layouts, flat graphics, captions
│   └── videos/          Code for hand-made scenes
├── python/              Voice workers (Kokoro + Whisper, Indic Parler) and Manim helpers
├── scripts/             Setup helpers: music, sound effects, icon, shortcuts
├── videos/              Your videos, one folder each (project.json is the source of truth)
├── public/              Music, images and sound effects used in videos
├── docs/images/         Pictures for this README
├── setup.ps1            One-time setup
└── requirements.txt     Python packages (pinned)
```

Generated folders, safe to delete (they are rebuilt): `out/` (exports), `public/videos/` (voice audio and timings), `.studio/` (settings and logs), `src/generated/`.

## 💻 For developers

### Command line

Everything the app does is also available from the terminal:

```powershell
npm run cli -- list                   # all videos
npm run cli -- prepare  <video>       # make missing voices, timings and math clips
npm run cli -- stills   <video>       # render still frames to out/<video>/stills
npm run cli -- draft    <video>       # half-size preview MP4
npm run cli -- render   <video>       # final 1080p MP4 + captions + chapters
npm run cli -- check    <video>       # pronunciation check
npm run cli -- thumbnail <video>
npm run server                        # backend only; open the printed address in a browser
npm run typecheck
```

### A video is one JSON file

```jsonc
// videos/my-video/project.json (shortened)
{
  "title": "Bit shifting in 40 seconds",
  "voice": "am_michael",
  "character": "human",
  "theme": "midnight",
  "scenes": [
    {
      "id": "shift",
      "template": "bits",
      "narration": "Here is five in binary. | Shift it left by one, and you get ten.",
      "props": {"value": 5, "op": "shl", "operand": 1}
    }
  ]
}
```

### Hand-coded scenes

When no template fits, set `"template": "custom"` on a scene and export a component for it from `src/videos/<video>/index.tsx`. Optional extras:

- `videos/<video>/data.py` prints JSON that scenes read with `useData()`. Use `assert` to check every number the narration says.
- `videos/<video>/math.py` holds Manim `CueScene` classes for math clips that follow the narration's `{{cue}}` markers.

See `videos/self-attention` for a full example.

### Add a scene type

1. Add the spec (form fields, defaults, reveal steps) in [`src/templates/specs.ts`](src/templates/specs.ts).
2. Add the component in [`src/templates/components.tsx`](src/templates/components.tsx) and register it in `TEMPLATE_COMPONENTS`.

The form, AI helper and review tools pick it up automatically. Rules every scene follows (animation from the frame number, theme colors, no network assets) are listed in [`CLAUDE.md`](CLAUDE.md).

## 🩺 Troubleshooting

| Problem | Fix |
| --- | --- |
| `setup.ps1 cannot be loaded because running scripts is disabled` | Run it as shown: `powershell -ExecutionPolicy Bypass -File setup.ps1` |
| `node` or `python` not found right after installing | Close and reopen PowerShell |
| First voice takes a long time | The voice model downloads once (about 350 MB); later voices take seconds |
| AI helper says "not available" | Start Ollama and download a model in **Settings**, or add a Gemini key |
| Local AI is slow | Choose *Qwen 3.5 4B* in **Settings**, or use Gemini |
| Preview shows "estimated timing" | The voice isn't made yet; it is made automatically a few seconds after you stop editing |
| Manim clip fails with a LaTeX error | Install MiKTeX and allow it to install missing packages |
| Something else | See the log files in `.studio/` and [open an issue](https://github.com/mahiiabdullah/Auto-AnyMotion/issues) |

## 🗺️ Roadmap

- [ ] macOS and Linux setup
- [ ] Drag 3D objects in the preview
- [ ] More scene types (graphs and trees, sorting, memory layout)
- [ ] More languages for narration

Ideas and pull requests are welcome; see [CONTRIBUTING.md](CONTRIBUTING.md).

## 📜 License

The code in this repository is [MIT licensed](LICENSE).

It builds on free projects with their own licenses: Indic Parler-TTS (Apache 2.0; gated download), the Bangladeshi Bangla VITS voice by Emtiaz Uddin Ahmed (Apache 2.0), Piper and its bn_BD voice (MIT; trained on Google's OpenSLR 37 recordings, CC BY-SA 4.0), Coqui TTS (MPL 2.0), Remotion ([Remotion License](https://github.com/remotion-dev/remotion/blob/main/LICENSE.md): free for individuals and companies of up to 3 people), Kokoro (Apache 2.0), Manim (MIT), Electron (MIT), faster-whisper (MIT), Three.js (MIT) and Ollama (MIT). AI model weights have their own terms. The built-in music and sound effects are generated by `scripts/` and are yours to use.

## 🙏 Acknowledgements

[Remotion](https://www.remotion.dev) · [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M) · [Manim Community](https://www.manim.community) · [React Three Fiber](https://r3f.docs.pmnd.rs) · [faster-whisper](https://github.com/SYSTRAN/faster-whisper) · [Ollama](https://ollama.com) · [Lucide](https://lucide.dev)

<div align="center">
<sub>If this project helps you, consider giving it a ⭐ so others can find it.</sub>
</div>
