# Discord Activity

Inside Discord, everyone who opens the game in the same channel joins one shared room, using their Discord name and picture. No room code is needed.

## 1. Create the application

Open the [Discord Developer Portal](https://discord.com/developers/applications), choose **New Application**, then:

1. **Installation:** turn on both **User Install** and **Guild Install**.
2. **OAuth2:** add the redirect `https://127.0.0.1`. Discord requires one, but the game never uses it.
3. **OAuth2:** copy the **Client ID** and **Client Secret** into `DISCORD_CLIENT_ID` and `DISCORD_CLIENT_SECRET`.
4. **Activities > Settings:** turn on **Enable Activities**. Tick iOS and Android to allow phones.
5. **Bot** (optional): copy the token into `DISCORD_BOT_TOKEN`.

Restart the server after changing these. Never share or commit the secret or the token.

## 2. Connect your server

In **Activities > URL Mappings**, set the prefix `/` to your domain without `https://`, for example `game.example.com`.

## 3. Open it

1. In Discord, open **Settings > Advanced** and turn on **Developer Mode**.
2. Join a voice channel, open the activity menu (the rocket) and choose your game.

## Try it from your own computer

Run these in two terminals:

```sh
pnpm start
```

```sh
cloudflared tunnel --url http://localhost:3000
```

The second one prints an address such as `https://abc-def.trycloudflare.com`. Use `abc-def.trycloudflare.com` in URL Mappings. While the tunnel runs, anyone with the address can open the game on your computer.

The free address changes every time you start `cloudflared`. Remove it from URL Mappings when you finish, because someone else could be given the same address later.

## Reconnecting

| What happens | Result |
| --- | --- |
| The network drops and returns | Back in the same seat |
| You close the activity and reopen it, or switch device, while others are still playing | The same seat, recognised by your Discord account |
| You are away longer than a minute | A bot plays for you until you return |
| You choose Leave room | You give up the seat |
| Everyone closes the activity | Discord starts a new session next time, so the old room is gone |
| You arrive during a match | Wait in the menu or play against bots; you join when the match ends |

## Problems

| What you see | What to check |
| --- | --- |
| A blank screen | The server is running and URL Mappings has the right address |
| "Couldn't sign in with Discord" | The server log has a line starting with `[discord] sign-in failed`. Usual causes: a wrong client secret, no redirect, or no restart after changing the settings |
| The log mentions `DISCORD_BOT_TOKEN` | The token is wrong. Leave it empty to skip that check |

Discord's own guides: [Building an Activity](https://docs.discord.com/developers/activities/building-an-activity) and [Local Development](https://docs.discord.com/developers/activities/development-guides/local-development).
