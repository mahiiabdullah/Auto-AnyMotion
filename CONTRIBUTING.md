# Contributing

Thanks for helping. Bug reports, new scene types and setup fixes for other systems are all welcome.

## Getting started

1. Fork and clone the repository, then run `powershell -ExecutionPolicy Bypass -File setup.ps1`.
2. Run the app with `npm run app`, or the backend alone with `npm run server`.
3. Before opening a pull request:
   - `npm run typecheck` passes.
   - If you changed a scene type or a shared part in `src/kit/`, render stills of a video that uses it (`npm run cli -- stills template-tour`) and look at them.

## Rules for scenes

These keep every frame correct and renders repeatable:

- Compute every number shown on screen in code (`src/templates/math.ts`, or `data.py` with `assert`s for hand-coded videos).
- Derive all animation from the frame number (`useCurrentFrame()`, `usePop`, `useEase`, `useSteps()`). No CSS transitions, timers or `Math.random()`.
- Use colors from `colors` so all four themes work. Keep the bottom 150 px free for captions, and draw inside `useArea()` so content never overlaps the host.
- No network assets at render time: put files in `public/`.
- Keep 3D light: toon materials, no shadows, no post-processing.

## Adding a scene type

1. Add the spec (fields, defaults, reveal steps, step names, host position) in `src/templates/specs.ts`.
2. Add the component in `src/templates/components.tsx` and register it in `TEMPLATE_COMPONENTS`.
3. Add an example scene to `videos/template-tour/project.json`.

## Pull requests

Keep each pull request to one change, describe what it does, and attach a still or short clip when it changes how videos look.
