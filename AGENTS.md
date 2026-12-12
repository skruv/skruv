# Working on skruv

Instructions for people and coding agents changing this repository. To build
an app _with_ skruv, read the skill in
[`skills/skruv/SKILL.md`](./skills/skruv/SKILL.md) instead.

[CONTRIBUTING.md](./CONTRIBUTING.md) has the full workflow. In short:

- `npm test` runs the tests (`node --test`, files named `*.test.js`).
- `npm run lint` checks with Biome; `npm run lint-fix` fixes.
- `npm run typecheck` runs `tsc`, which writes `.d.ts` files next to the
  sources. Commit them.
- `npm run pre-release` is the gate CI runs. It fails if it changes any file,
  so commit everything it regenerates.
- Node 26 or later. No native binaries: Biome, tsc and esbuild run as
  WebAssembly.

## The skill

`skills/skruv/SKILL.md` is the agent skill shipped in the npm package. It is
the only copy: link to it, never copy it.

- When a change affects the public API, the CLIs or documented behaviour,
  update the skill in the same change, the way you would update `README.md`.
- `tests/skill.test.js` runs the skill's code examples as written, so a
  change that breaks an example fails `npm test`. Fix the example, not the
  test.
- Biome does not format `SKILL.md` (see `biome.json`): its formatting breaks
  the YAML header, and the examples are kept as users will copy them.
- Its `compatibility` field names the first skruv release it describes.
  Raise it when the skill starts relying on something new.
