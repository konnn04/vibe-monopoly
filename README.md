# Vibe Monopoly

A 3D property-trading board game for the browser and for [Discord Activities](https://docs.discord.com/developers/activities/overview). Play against bots or with friends, 2 to 8 players per match. In the game itself it is called **Tỷ Phú** ("Tycoon").

![A match in progress](docs/images/game.jpg)

## Features

- **Solo or online.** Bots with three difficulty levels, and online rooms with a 6-digit code.
- **Discord Activity.** Everyone in the same channel lands in one shared room, with their Discord name and picture.
- **Reconnect.** Drop out and you get your seat back. A bot plays for you in the meantime.
- **Seven maps.** Boards of 24, 32 and 40 spaces: Vietnam, world cities, famous seas and islands.
- **Two rule sets.** Classic, and the faster Festival rules.
- **3D characters.** A wardrobe to dress your own character, who walks, runs, drives or flies around the board.
- **Six languages.** Vietnamese, English, Chinese, Japanese, Korean and Spanish.
- **Your own sounds and pictures.** Drop a file into a folder; no code needed.

## Quick start

You need [Node.js](https://nodejs.org) 22.12 or newer and [pnpm](https://pnpm.io).

```sh
git clone https://github.com/konnn04/vibe-monopoly.git
cd vibe-monopoly
pnpm install
pnpm dev
```

Open <http://localhost:3000>.

### With Docker

```sh
docker compose up --build
```

Open <http://localhost:3000>. To use another port, set `PORT` in `.env`.

## Deploy

The included `docker-compose.yaml` is made for [Coolify](https://coolify.io): point Coolify at this repository, choose the Docker Compose build pack and deploy. See the [deployment guide](docs/DEPLOYMENT.md).

## Configuration

Every setting is optional. Copy `.env.example` to `.env` to change one.

| Variable | Default | Purpose |
| --- | --- | --- |
| `DISCORD_CLIENT_ID` | empty | Discord application ID. Needed for the Discord Activity |
| `DISCORD_CLIENT_SECRET` | empty | Discord client secret. Keep it private |
| `DISCORD_BOT_TOKEN` | empty | Lets the server check that a player really is in the activity. Keep it private |
| `PORT` | `3000` | Port the server listens on |
| `RECONNECT_GRACE_MS` | `60000` | Wait before a bot plays for someone who lost connection |
| `ALLOWED_HOSTS` | empty | Extra hostnames for the development server |

## Commands

| Command | What it does |
| --- | --- |
| `pnpm dev` | Development server with live reload |
| `pnpm start` | Build, then run in production mode |
| `pnpm test` | All tests: rules, translations, reconnect, Discord |
| `pnpm typecheck` | TypeScript check |
| `pnpm build` | Build the web client into `dist/` |
| `pnpm build:server` | Pack the server into `build/server.mjs` |
| `pnpm assets` | Refresh the list of sounds and pictures |

## Documentation

| Guide | For |
| --- | --- |
| [Gameplay](docs/GAMEPLAY.md) | Rules, maps and options |
| [Deployment](docs/DEPLOYMENT.md) | Coolify, Docker, updates and limits |
| [Discord Activity](docs/DISCORD.md) | Setting the game up inside Discord |
| [Architecture](docs/ARCHITECTURE.md) | How the code is organised |
| [Network protocol](docs/NETWORK.md) | HTTP routes, socket events, reconnect and security |
| [Development](docs/DEVELOPMENT.md) | Tests, and adding languages, maps and sounds |
| [Sounds and pictures](public/assets/README.md) | Replacing the game's assets |

## Built with

React 19, Three.js, Socket.IO, Express, Zod, Vite and TypeScript.

## License

No license has been chosen yet, so all rights are reserved by the author. This is an independent project, not affiliated with or endorsed by Hasbro, the owner of the MONOPOLY trademark, or by Discord.
