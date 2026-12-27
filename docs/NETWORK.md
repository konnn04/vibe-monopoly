# Network protocol

Schemas for all client messages are in `src/packages/contracts/index.ts`. Unknown fields are refused in every object marked strict there.

## HTTP

| Route | Purpose |
| --- | --- |
| `GET /api/health` | Status, number of open rooms, available maps and rules |
| `GET /api/discord/config` | The public Discord client ID, or `null` when Discord is not set up |
| `POST /api/discord/session` | Swaps a one-time Discord code for a signed ticket |

## Client to server (Socket.IO)

Every event answers with `{ ok: true, … }` or `{ ok: false, code }`.

| Event | Purpose |
| --- | --- |
| `room:create` | Open a room and become its host |
| `room:join` | Join by 6-digit code |
| `room:toggle-ready` | Ready or not |
| `room:change-bot-difficulty` | Host only |
| `room:kick-player` | Host only |
| `room:start` | Host only; bots fill the empty seats |
| `room:leave` | Give up the seat |
| `chat:send` | A message of up to 140 characters to the room, at most 5 in 8 seconds |
| `player:active` | The player is at the controls. No answer |
| `game:command` | One player action, such as rolling or buying |
| `game:reconnect` | Take a seat back with its token |
| `discord:watch` | Ask about the channel's shared room and follow it |
| `discord:enter` | Return to your seat, join the shared room, or open one |
| `net:probe` | Measure delay |

## Server to client

| Event | Purpose |
| --- | --- |
| `room:snapshot` | The whole room: seats, host, status |
| `game:snapshot` | The whole match state |
| `chat:message`, `chat:history` | A new message; the last 50 after coming back |
| `game:event` | What just happened, with the new state |
| `game:command-rejected` | Why an action was refused |
| `room:player-disconnected`, `room:player-reconnected` | Someone dropped or returned |
| `room:kicked` | The host removed you |
| `discord:table` | The channel's shared room opened, started or closed |

## Commands

A `game:command` carries the state version the player was looking at. If the match has moved on, the server answers `STALE_STATE_VERSION` and sends the current state. The server also checks that the socket owns the seat it acts for.

## Reconnect

1. On joining, a player receives a random seat token, kept in the browser.
2. When the connection drops during a match, the seat waits for `RECONNECT_GRACE_MS`, then a bot takes over.
3. The client reconnects by itself and sends the token with `game:reconnect`. The bot steps aside, even after taking over.
4. In Discord no token is needed: the ticket identifies the player, so another device works too.

If the host is gone, the next person to join or return becomes host.

## Security

- **Discord sign-in** happens on the server. The client secret and bot token never reach the browser.
- **Tickets** are signed, tied to one Discord user and one activity, and expire after 24 hours.
- **With a bot token**, the server asks Discord whether the player is really in that activity.
- **Photos** must be small inline images. Remote addresses are refused, so players cannot track each other.
- **Not included:** accounts, chat, and rate limiting. Add rate limiting in your proxy if the server is widely public.
