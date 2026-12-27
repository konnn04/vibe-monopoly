# Architecture

One Node.js process serves the web client and runs every online match. The rules are plain TypeScript shared by both sides.

```mermaid
flowchart LR
  subgraph Browser
    UI[React interface] --> Session[Match session]
    Session --> Board[Three.js board]
    Session --> Local[Rules engine, solo play]
  end
  subgraph Server
    Rooms[Rooms] --> Engine[Rules engine]
    Rooms --> Bots[Bots]
  end
  Session <-->|Socket.IO| Rooms
  Server <-->|HTTPS| Discord[Discord API]
```

## Principles

- **The server decides.** In online play the browser sends what the player wants to do, never the result. Dice are rolled on the server.
- **One rules engine.** Solo matches run the same engine in the browser.
- **Events drive the screen.** Each action yields a new state and a list of events. The client plays the events as animation, then ends on the engine's state.
- **Map, rules and board style are separate** and can be combined freely.
- **Everything lives in memory.** There is no database.

## Source tree

| Path | Contents |
| --- | --- |
| `server.ts` | HTTP server, rooms, bots online, reconnect |
| `src/server/` | Discord sign-in |
| `src/packages/game-core/` | Rules engine, money, timing, types. No browser or network code |
| `src/packages/game-content/` | Maps, cards and board styles |
| `src/packages/game-bots/` | Bot decisions |
| `src/packages/contracts/` | Schemas for every message a client may send |
| `src/packages/game-client/` | Storage for the player's photo and preferences |
| `src/game/` | Match session, online connection, Discord client, sound, settings |
| `src/character/` | 3D characters, clothes, poses and event scenes |
| `src/three/` | The 3D board, vehicles and tile pictures |
| `src/ui/` | React screens and panels |
| `src/i18n/` | Texts in six languages |
| `scripts/` | Asset list, default art and sound, server bundle |
| `public/wardrobe/` | Pictures of the clothes, made by the game itself |
| `public/assets/` | Sounds and pictures that can be replaced |

## Timing

`src/packages/game-core/pacing.ts` sets how long each moment is shown. The server uses the same numbers, so bots never move faster than players can watch.

## Characters

Characters are built in code, not loaded from model files. A character's look is a short text in `tokenId`, so outfits travel with the seat and need no upload.

Outfits are built in a Web Worker (`src/character/tailor.worker.ts`), because one takes about 100 ms. Without workers they are built on the main thread.

## Loading

`index.html` contains the loading screen, and `src/game/boot.ts` fills it. Pictures, fonts and sound effects come first. On a fast connection the music is downloaded too; otherwise the game opens and the music loads in the background. The game's own code decides to open at 9.5 seconds at the latest, so only the download of that code can take longer.

The production server sends scripts and styles with Brotli and lets browsers keep files whose address changes with their content.

## Storage in the browser

Settings, match setup and the current seat are kept in `localStorage`, and the player's photo in IndexedDB. The game still works when storage is blocked, as it can be inside Discord.
