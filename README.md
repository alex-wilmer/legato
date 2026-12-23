# Legato

Practice piano sight reading with a MIDI keyboard, computer keyboard, or on-screen piano. The highlighted beat waits for you to play every written note. The metronome is optional and timing is ungraded.

## Practice

- **Grand staff** includes both hands. Select single notes to alternate hands, intervals for pairs, chords for triads, or mixed for variety. Advanced grand staff chords add a fourth note.
- **Endless** scrolls forward on a correct answer. Pause for breaks and select Finish to record a session. The ten-minute daily goal counts running practice time and never interrupts playback.
- **Automatic** picks a different key for each new session. Select a key to keep it fixed.
- Hold chord notes together on MIDI or use the computer keys. On screen, tap one piano key at a time. Tap a held key to release it. Each new beat expects fresh presses.

Open in a browser that supports Web MIDI, such as desktop Chrome. Choose Connect MIDI and allow access. The A through K keys play white notes, W E T Y U play black notes, and Z and X shift octaves.

## Development

Install Bun 1.5 and Node 24. Run the following from the repository root.

```sh
bun install --frozen-lockfile --ignore-scripts
bun run check
bun test
bun run dev
```

Open the local URL printed by Alchemy. The dev command builds the frontend and uses a local Worker and state store. For frontend live reload, run `bunx vite` and use the built-in exercise generator. Run `bun scripts/smoke.ts http://localhost:1337` against the local Worker to check the frontend bundle and API.

The [Effect UI](https://effect.website/blog/effect-ui) app lives in [src/main.ts](src/main.ts). The [Worker](src/worker.ts) validates settings and serves a generated score at `GET /api/exercise`. MIDI events, answers, settings and history stay in the browser except for the exercise settings used in this request.

The original [standalone edition](dist/index.html) also runs directly from disk without a server. Download it and open it in Chrome. It has its own interface and browser storage. Vite builds the Effect app into `build/` without overwriting that file.

## Cloudflare deployment

[GitHub Actions](.github/workflows/legato.yml) validates pull requests and pushes to main. It runs the type check, tests, production build and a local Worker smoke test. Only main can deploy through this workflow. Production uses the [Alchemy stack](alchemy.run.ts), a public `legato-practice` Worker and a separate `legato-state` Worker for [deployment state](https://alchemy.run/state-store/).

1. Enable a workers.dev subdomain in your Cloudflare account. Create a token restricted to that account with Workers Scripts and Secrets Store edit permissions.
2. Add `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` as repository secrets in **Settings → Secrets and variables → Actions**. Keep credentials out of the source tree.
3. Push to main or use **Actions → Legato → Run workflow** on main. Without both secrets, checks still run and the deployment step is skipped. With credentials configured, Alchemy deploys the prod stage, then the workflow checks the public URL and adds it to the run summary.

## License

[Don't Be a Dick Public License 1.2](LICENSE.md)
