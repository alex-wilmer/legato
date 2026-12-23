# Legato

Open [dist/index.html](dist/index.html) in desktop Chrome for the self-contained edition. Refresh an existing tab with Command-R. This file keeps the existing browser settings and practice history. The Alchemy app is a separate TypeScript implementation and uses its own origin and browser storage.

## Practice

- Choose Grand staff for both hands, then Intervals, Chords, Mixed, or Single notes. Single notes alternate hands on the grand staff.
- Hold the written pitches together, with the indicated octaves. Each new beat expects fresh note presses. A partially held chord earns no penalty. Tap on-screen keys one by one to build a chord, or tap a held key again to release it.
- Endless moves one beat per correct answer. Use Pause for breaks and Finish to record your result. The daily goal counts running practice time, including time spent thinking. The ten-minute mark never interrupts playback.
- Automatic picks a different key for each new exercise. Select any of the seven keys to keep it fixed. Restart preserves the key. The metronome is optional and timing is ungraded.
- Chrome may ask for MIDI access. The standalone app includes a live input test under Connect MIDI. The keyboard shortcut panel lists the computer keys. For the localhost edition use A through K for white keys, W E T Y U for black keys, and Z or X to shift octaves.

## Effect and Alchemy

Use Bun and Node.js 22.12+ with package registry access. From this directory run

```sh
bun install
bun run check
bun test
bun run dev
```

Open the local URL printed by Alchemy. The dev command bundles the frontend with Vite into `build/` and starts Alchemy's local Worker. Rerun it after changing the frontend. To work on the UI with live reload, `bunx vite` uses the local generator when the Worker is unavailable. The separate `dist/index.html` is preserved by either build.

- [alchemy.run.ts](alchemy.run.ts) declares an Alchemy stack with one [Cloudflare Worker](https://alchemy.run/cloudflare/compute/workers/). It serves the Vite assets and a same-origin GET endpoint at `/api/exercise`.
- [src/worker.ts](src/worker.ts) validates exercise parameters using Effect Schema and returns a score. No device data, MIDI events, or history are sent to the Worker.
- [src/main.ts](src/main.ts) contains the [Effect UI](https://effect.website/blog/effect-ui) component, messages, commands and subscriptions. [src/instrument.ts](src/instrument.ts) connects the browser's MIDI, keyboard, audio and SVG APIs.
- [src/session.ts](src/session.ts) grades input locally and advances a bounded queue. [src/music.ts](src/music.ts) and [src/notation.ts](src/notation.ts) provide the generator and notation. [tests/legato.test.ts](tests/legato.test.ts) covers exercises, chords, keys and endless playback.

For a cloud release, configure Alchemy with the intended Cloudflare account, then run `bun run deploy`. This is a separate action that creates or updates a Worker and can expose the app publicly.
