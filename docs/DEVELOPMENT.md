# Development

```sh
pnpm install
pnpm dev
```

Use pnpm, because `pnpm-lock.yaml` is the only lock file in the repository.

## Checks

| Command | Covers |
| --- | --- |
| `pnpm typecheck` | Types |
| `pnpm test` | Everything below |
| `pnpm test:core` | Rules, and simulated matches between bots |
| `pnpm exec tsx src/packages/game-content/holidays.test.ts` | Lunar dates, event days, event maps |
| `pnpm exec tsx src/game/game.test.ts` | On-screen events, translations |
| `pnpm exec tsx src/game/reconnect.test.ts` | Dropping out and returning, against a real server |
| `pnpm exec tsx src/server/discord.test.ts` | Discord sign-in and shared rooms, against a stand-in for Discord |

To run the last two against the packed production server, build it and point `SERVER_FILE` at it:

```sh
pnpm build:server
SERVER_FILE=build/server.mjs pnpm exec tsx src/game/reconnect.test.ts
```

## Add a language

1. Add its code to `LocaleCode` in `src/packages/game-core/types.ts` and to `LocaleCodeSchema` in `src/packages/contracts/index.ts`.
2. Copy `src/i18n/locales/en.ts` and translate it.
3. Register it in `src/i18n/index.ts`.
4. Add names for spaces, cards and maps in `src/i18n/content.ts`.

The tests fail if a text or a placeholder is missing.

## Add a map

Add a location pack to `src/packages/game-content/index.ts` and to `LOCATION_PACK_REGISTRY` in the same file. Copy an existing pack with the board size you want. `pnpm test:core` checks the built-in packs; add yours to its list.

## Add surroundings for the board

1. Add an id and its six names in `src/game/places.ts`.
2. In `src/three/backdrop.ts`, add its ground colours for day and night to `LOOKS`, and a method with the same name that places the models. Keep tall models behind the board.
3. Models are in `src/three/sights.ts`; ground patterns are in `src/three/ground.ts`.

## Add or preview a holiday event

Each event has a 24-space and a 40-space map. Dates, maps and names are in `src/packages/game-content/holidays.ts`; models and effects are in `src/three/holiday.ts`; music is chosen in `src/game/events.ts`. While running `pnpm dev`, add a date to the address to see another day, such as `http://localhost:3000/?date=2027-02-06` for Tet. This is ignored in production.

## Change clothes, hair or poses

The wardrobe shows ready-made pictures from `public/wardrobe`. After changing the files in `src/character/`, open the game with `pnpm dev`, run `await __wardrobe()` in the browser console and commit the new pictures with `src/character/wardrobe.json`. `pnpm test` fails while they are out of date.

## Change a rule

Rules live in `src/packages/game-core/engine.ts`, and rent and building in `economy.ts`. Default amounts are in `DEFAULT_RULES_OPTIONS`. Keep this folder free of browser and network code, and add a test.

## Versions

Every push to `main` becomes a new version. `.github/workflows/version.yml` raises the number, commits it as `Release vX.Y.Z` and adds a tag, so run `git pull` before your next change.

Players see the number in the bottom corner and can press it to read what is new. To write those notes, add them to `next` in `src/changelog.json` before pushing. Vietnamese and English are required. With notes the middle number goes up; without them the last number goes up and the commit titles are shown.

## Replace sounds and pictures

See [Sounds and pictures](../public/assets/README.md). To add a new slot, list it in `src/game/assetSlots.ts` and run `pnpm assets`.

## Try the Discord flow

Discord mode starts only when the address has Discord's `frame_id` parameter, so an ordinary browser tab always shows the normal website. See [the Discord guide](DISCORD.md) to test in the real client.
