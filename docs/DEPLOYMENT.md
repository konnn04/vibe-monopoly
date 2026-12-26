# Deployment

The game is one container: a Node.js server that also serves the web client. There is no database and nothing to back up.

## Coolify

1. **New resource:** choose this Git repository and the branch `main`.
2. **Build pack:** choose **Docker Compose**, with the location `/docker-compose.yaml`.
3. **Domain:** Coolify can generate one from `SERVICE_URL_GAME_3000` if your server has a wildcard domain. For your own, choose the service `game` and enter `https://game.example.com:3000`. The `:3000` only tells the proxy which container port to use; players open `https://game.example.com`.
4. **Environment variables:** fill in the ones you need from the table below. For the secrets, turn off **Build Variable**, because they are only needed while running.
5. **Deploy**, then open `https://game.example.com/api/health`. It should answer `"status":"ok"`.

| Variable | Needed | Default |
| --- | --- | --- |
| `DISCORD_CLIENT_ID` | For Discord | empty |
| `DISCORD_CLIENT_SECRET` | For Discord | empty |
| `DISCORD_BOT_TOKEN` | Optional, recommended with Discord | empty |
| `RECONNECT_GRACE_MS` | Optional | `60000` |

`docker-compose.yaml` publishes no host port on purpose: Coolify's proxy reaches the container over its own network. WebSockets work through the proxy without extra settings.

For Discord, continue with the [Discord guide](DISCORD.md).

## Docker on any server

```sh
git clone https://github.com/konnn04/vibe-monopoly.git
cd vibe-monopoly
cp .env.example .env
docker compose up --build --detach
```

This also reads `docker-compose.override.yaml`, which publishes the game on `PORT` (3000 by default). Put a reverse proxy with HTTPS in front of it, and make sure it passes WebSocket upgrades.

## Without Docker

```sh
pnpm install
pnpm start
```

## Limits to know about

- **Run one container only.** Rooms and matches live in memory, so two containers would not see each other's rooms.
- **A restart or a new deployment ends every match.** Deploy when nobody is playing: `activeRooms` in `/api/health` shows how many rooms are open.
- **Idle rooms** are removed after two hours.

## How the image is built

1. The first stage installs the packages with pnpm, builds the client into `dist/` and packs the server into a single file.
2. The final image holds only that file and `dist/`, on `node:24-alpine`, and runs as the non-root user `node`.

`.dockerignore` lists what may enter the build, so `.env` can never end up in an image. Docker checks `/api/health` every 15 seconds.

## Problems

| What you see | What to check |
| --- | --- |
| Bad gateway | The domain in Coolify needs `:3000` and the service `game` |
| The page opens but online play does not connect | A proxy in front is blocking WebSockets |
| Discord sign-in fails | The container log has a line starting with `[discord] sign-in failed` that gives the reason |
| The container is marked unhealthy | Read its log, then open `/api/health` |
