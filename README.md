# Fire, self-hosted

A modified version of [Fire](https://github.com/FireDiscordBot/bot) by GamingGeek and
contributors, changed in December 2026 to run without Fire's hosted backend.
It is not the official Fire bot and is not endorsed by its developers.

Licensed under AGPL-3.0, the same as the original (see [LICENSE](LICENSE)). If other people
use a bot running this code, give them a link to the source.

## What changed

- Server and user settings are saved in PostgreSQL.
- The IDs in `OWNER` are superusers.
- Reminders are sent by the bot itself.
- Premium features are unlocked, experiments are set in `.env`.
- Runs as one process on one shard.
- Removed: inv.wtf vanity links and redirects, server discovery, Google Assistant, code images,
  discounts and coupons. Appeals and Minecraft log solutions are switched off.

## Setup

1. Install Node.js 24.13+, pnpm 11, Git and PostgreSQL 17.
2. Create a database and load `fire_schema.sql` into it.
3. Copy `.env.example` to `.env` and fill it in.
4. Turn on the Server Members and Message Content intents in the Discord Developer Portal.
5. `pnpm install`, then `pnpm exec tsc`.
6. `pm2 start fire.config.js`, or `node --enable-source-maps dist/src/index.js`.
