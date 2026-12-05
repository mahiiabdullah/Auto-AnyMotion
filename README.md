<div align="center">

<img src="public/app-icon.svg" width="88" alt="">

# Auto-AnyMotion

**Turn a script into a narrated 3D cartoon explainer, a drawn story or documentary, or a talking-head recording into a polished edit, all on your own PC, for free.**

Write or generate a script, pick scene types, and the app makes the voice, animation, captions and final MP4.
Or drop in a video of yourself talking: it transcribes you and adds layouts and motion graphics timed to your words.
Or tell a story: family drama, horror, or history, war, politics, economy and philosophy, acted out by drawn characters with their own voices.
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
| 🗣️ **Natural voices** | 27 English voices (Kokoro), 20 Bangladeshi actor voices that act emotions (BanglaBox), 9 fast Bangladeshi Bengali voices (Piper bn_BD and a VITS voice), 10 expressive Bengali and Hindi voices (Indic Parler-TTS) and 4 fast Hindi voices, all made on your PC. |
| 🎭 **Story videos** | Drawn characters act out a story in Shorts (9:16) or YouTube (16:9): flat 2D Bangladeshi cartoon or marker stickmen in toon-shaded 3D sets. 18 character presets you can restyle, 24 sets, 14 expressions, 24 actions, camera shots and moves, rain, fog, storms, torchlight, speech bubbles, stamps, phone screens and close-ups, word-timed beats (labels, icons, quiz, poll, think, comment) and a tactical map. |
| 🗺️ **Documentary graphics** | Real world maps with countries and arrows, charts, timelines, quotes, big numbers and two-sides comparisons for history, war, politics, economy and philosophy. |
| 🗣️ **A voice per character** | Each character speaks in their own voice with lip sync; the narrator reads the rest. The AI writes the cast, every shot, the hook, twist and moral, plus titles, description, hashtags and a thumbnail. |
| 🎥 **Talking videos** | Upload a recording of yourself talking. The app transcribes it, the AI plans beats, and you move between full screen, side card, split and corner circle while 21 kinds of motion graphics appear on your words. |
| 🎯 **Edits on your voice** | Word times are snapped to the real pauses in your audio; beats change inside your pauses and each graphic item appears on the word where you say it. |
| 🙂 **Face-aware framing** | Your face is found in every shot and kept centred in cards and circles; on full-screen beats the card goes beside your face, never over it. |
| 🎙️ **Studio voice clean-up** | Noise and hum removed, volume evened out, YouTube loudness (−16 LUFS), plus jump-zoom cuts, pause cutting, keyword pops, sound effects and music that dips under speech. |
| 🎨 **6 design styles** | Clean, Midnight, Neon, Paper, Gradient and Blueprint, each with its own moving background that can shift color from beat to beat. |
| 🇧🇩 **Bangla + English** | Bangladeshi Bengali speech recognition (Bengali.AI's Whisper); English terms mixed into Bengali or Hindi are written in English letters. |
| 🎬 **14 animated scene types** | Title, bullets, code walkthrough, equations, charts, bits, matrices, neural networks, attention and more. Fill in a form; the animation is done for you. |
| 🧑 **Cartoon host** | A 3D person (or robot) who stands beside the content, points and reacts. |
| 🎯 **Word-level timing** | Click a word in the narration and the next item appears exactly when it is spoken. |
| 🤖 **AI helper, optional** | Write a whole video from a topic, split your script into scenes, or plan a talking-video edit. Puku AI, Google Gemini (free key) or a local model (Ollama, private). |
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

### 🎨 Design styles for talking videos

<img src="docs/images/design-styles.jpg" width="900" alt="The same icon-card graphic in six design styles: Clean, Midnight, Neon, Paper, Gradient and Blueprint">

<sub>The same graphic in all six styles. Each background moves slowly, and can change color at every beat.</sub>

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

For the most natural Bengali: **20 Bangladeshi actor voices** (10 men, 10 women, young to old) that act each line's emotion: angry, sad, scared, surprised or happy, taken from the character's face in the shot. They copy actors from [SUBESCO](https://huggingface.co/datasets/sajid73/SUBESCO-audio-dataset) (CC BY 4.0) with [BanglaBox Chatterbox](https://huggingface.co/Banglabox/chatterbox-bangla-tts) (MIT), and a Bengali speech checker re-voices any sentence that comes out wrong. They are slow on a CPU (about 10 seconds of work per second of speech), so a 5-minute video takes under an hour to voice; it runs in the background. About 5 GB of downloads, no token:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\setup-banglabox.ps1
```

**The most natural Bangladeshi accent (F5).** Install this after the actor voices. A second engine, [IndicF5_Bangladeshi](https://huggingface.co/actorcritic/IndicF5_Bangladeshi) (MIT), reads the same actors and your own voices. It copies the speaker's rhythm and accent, not just the sound of the voice. The app writes out every word's final vowel, so you hear মিছিল, not মিছিলো, and numbers are said the everyday way (একশো চুয়াল্লিশ). When installed, it is used for new Bengali videos. It is the slowest engine: about 20 seconds of work per second of speech. About 6 GB of downloads:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\setup-f5.ps1
```

**Your own voice.** Add yourself, or someone who has agreed to it, as a voice from any recording of 30 seconds or more (an MP3, WAV or video; music under the voice is removed first). It shows up under **My voices** in every voice menu and acts emotions like the actors:

```powershell
.venv-chatterbox\Scripts\python.exe scripts\myvoice.py "C:\path\to\recording.mp3" --name "Friend"
```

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

1. **New video › From a talking video.** Drop in your recording (MP4, MOV, WEBM or MKV, up to 15 minutes) and pick its language. Bengali uses [Bengali.AI's Whisper](https://huggingface.co/bengaliAI/tugstugi_bengaliai-asr_whisper-medium), trained on Bangladeshi speech; English words mixed into Bengali or Hindi are written in English letters (the AI suggests them, and only sound-alike swaps are accepted).
2. Add **context for the AI** (topic, audience, words to highlight) and, if you read from a script, paste it to fix caption spelling.
3. The app transcribes the speech, cuts long pauses (optional) and the AI plans every beat.
4. The app finds the speaker's face (so every card, circle and zoom keeps it centred) and cleans up the voice (less noise, even volume, YouTube loudness). Full-screen beats get jump-zoom cuts between sentences, key terms pop up as they are said, graphics get soft sound effects, and optional background music dips under speech.
5. Edit any beat: **layout** (full screen, card left or right, split, corner circle, graphic only), **graphic** and its text, **reveal points** (click a word), **zoom and framing**, **trim**, **split** at a word, **merge**, or **cut** it out. Ask the AI to redo one beat with a wish like "show the three tools as cards".
6. **Timing follows the voice:** word times are snapped to the real pauses in the audio, beats change inside your pauses, and each graphic item appears on the word where you say it.
7. **Design styles:** Clean, Midnight, Neon, Paper, Gradient and Blueprint, each with its own moving background; the background can shift color from beat to beat. On full-screen beats, the card is placed beside your face, never over it.
8. **Video settings** controls the whole look and the editing switches: design style, brand color, background colors per beat, top label, logo, captions (style, position, size), frame roundness, border, shadow, transition speed, pause cutting, voice clean-up, jump zooms, keyword pops, sound effects, music and progress bar.

### Make a story or documentary

<img src="docs/images/story-showcase.jpg" width="900" alt="Frames from three sample stories: a mother in a Bengali family drama (9:16), a horror scene with the mother asleep on a bed and a flashback with the grandmother, a map of where Zimbabweans went, and marker stickmen in a parliament">

<sub>Frames from the three samples in <code>videos/</code>: a family drama for Shorts, a horror story and an economics documentary.</sub>

1. **New video › Story or documentary.** Pick the kind of story (family drama, horror, mystery, comedy, history, war, politics, economy, philosophy, science, biography), the format (9:16 Shorts and Reels or 16:9 YouTube) and the drawing style (flat 2D cartoon or marker stickmen in 3D).
2. Write your idea in a few sentences, or press **Give me ideas** for 8 original ideas to choose from. Choose a length (30 seconds to 5 minutes).
3. The AI writes the cast (with a look and a voice for each character), every shot (3 to 5 seconds each, with the hook first and a moral and comment question at the end) and a publish pack (title options, description, hashtags and thumbnail text). Bengali stories use natural spoken Bangladeshi Bengali.
4. Edit any shot: the set, time of day, weather, color mood, light, camera shot, angle and move, who is in it with their expression and action, a speech bubble, a taped time/place label or a red stamp. **Who says this** picks the voice: a character speaks with their own voice and lips, otherwise the narrator reads it.
5. **Video settings › Cast** changes each character's body, clothes, colors, hair, head cover and voice, with a live preview. **Story look** switches format, drawing style, captions (bold box or small subtitles), grain and series name.
6. Export: the MP4, captions, a story thumbnail (the main character big, with bold words) and `publish.txt` with the titles, description and hashtags.

Ambience (rain, night insects, wind, city, crowd, war, sea, drone, heartbeat, clock) and effects (stamps, phone ring, notifications, risers, impacts, paper) are added for you and generated on your PC by `scripts/sfx.py`. Each kind of story also gets its own background music loop (tender piano for drama, a low drone for horror and mystery, a steady pulse for history, war, politics and economy), made by `scripts/music.py`.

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

Talking videos have their own flat graphics: **Headline**, **Icon cards**, **List**, **Flow**, **Compare**, **Big number**, **Quote**, **Keywords**, **Code**, **Image**, **Terminal** (typed commands), **Checklist**, **Timeline**, **Bar chart**, **Browser**, **Step tracker**, **Big reaction**, **Name tag**, **Versus**, **End screen** and **Speaker only**.

Story videos have **Story shot** (characters in a set), **Phone screen** (incoming call, call list, chat, gallery, money sent, video call, news, social post), **Object close-up** (letter, deed, photo, money, receipt, diary, newspaper and more), **Hook text**, **Episode card** and **Moral and question**, plus documentary graphics: **Map**, **Tactical map** (a drawn terrain where borders, roads, advance arrows, zones, pins, crosses and a helicopter appear on their words), **Chart**, **Timeline**, **Quote**, **Big number** and **Two sides**.

Every story scene can also carry **beats**: visual events pinned to a word of the narration, a new one every second or two. They include pill, gold and red danger labels; about 25 drawn icons (star, cross that strikes out the previous beat, scale, hourglass, flag, fire, money and more); a word slam with a sunburst; a number that counts up; and interactive pieces: a **quiz** with a countdown and the answer revealed, a **think** pause, a **poll** and a typing **comment** box. The AI writer adds them on its own.

Results such as matrix products, softmax percentages and bit operations are calculated by the app, so the numbers on screen are always correct.

## 🤖 AI helper

| Mode | Private | Speed (plan a 1.5 min video) | Quality |
| --- | --- | --- | --- |
| **Local**: Qwen 3.5 (9.7B) | ✅ Offline | About 3 min on a Ryzen 9 CPU | Good, follows the requested length |
| **Local**: Qwen 3.5 4B | ✅ Offline | Under 1 min | Shorter scripts |
| **Gemini** (free key) | ❌ Sent to Google | Seconds | Best |
| **Puku AI** (puku.sh, paid plans from $1/month) | ❌ Sent to Puku | Seconds (planned a 70 s talking video in 6 s) | Excellent, including Bengali |
| **Auto** | | | Puku if a key is set, then Gemini, then local; falls back to the next one if an AI fails |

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
│   ├── story/           Story videos: characters, sets, 3D world, effects, graphics, thumbnail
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

The form, AI helper and review tools pick it up automatically. Rules every scene follows (animation from the frame number, theme colors, no network assets) are listed in [`CONTRIBUTING.md`](CONTRIBUTING.md).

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
- [x] Bangladeshi male Bengali voices (BanglaBox actor voices)

Ideas and pull requests are welcome; see [CONTRIBUTING.md](CONTRIBUTING.md).

## 📜 License

The code in this repository is [MIT licensed](LICENSE).

It builds on free projects with their own licenses: BanglaBox Chatterbox (MIT), IndicF5 and its Bangladeshi fine-tune IndicF5_Bangladeshi (MIT per their model cards) with F5-TTS (MIT code) and Vocos (MIT), Demucs (MIT), the SUBESCO emotional speech corpus (CC BY 4.0; Sultana et al., 2021), Indic Parler-TTS (Apache 2.0; gated download), the Bangladeshi Bangla VITS voice by Emtiaz Uddin Ahmed (Apache 2.0), Piper and its bn_BD voice (MIT; trained on Google's OpenSLR 37 recordings, CC BY-SA 4.0), Coqui TTS (MPL 2.0), world-atlas maps from Natural Earth (ISC; public-domain data), d3-geo and topojson-client (ISC), the Anek Bangla font (SIL OFL 1.1), Remotion ([Remotion License](https://github.com/remotion-dev/remotion/blob/main/LICENSE.md): free for individuals and companies of up to 3 people), Kokoro (Apache 2.0), Manim (MIT), Electron (MIT), faster-whisper (MIT), Three.js (MIT) and Ollama (MIT). AI model weights have their own terms. The built-in music and sound effects are generated by `scripts/` and are yours to use.

## 🙏 Acknowledgements

[Remotion](https://www.remotion.dev) · [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M) · [Manim Community](https://www.manim.community) · [React Three Fiber](https://r3f.docs.pmnd.rs) · [faster-whisper](https://github.com/SYSTRAN/faster-whisper) · [Ollama](https://ollama.com) · [Lucide](https://lucide.dev)

<div align="center">
<sub>If this project helps you, consider giving it a ⭐ so others can find it.</sub>
</div>
