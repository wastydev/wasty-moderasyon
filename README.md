# Discord.js v14 Bot Boilerplate

A production-grade, highly scalable, and modular Discord.js v14 bot boilerplate using Node.js with ESM (`"type": "module"`). The codebase is kept clean and minimal—featuring `/ping` and a self-updating `/help` command—while the underlying architecture is enterprise-ready for future expansion.

## Features

- **ESM Modules** — Native ES modules with `"type": "module"`
- **Dynamic Command Loader** — Recursive auto-loading of slash commands from `src/commands/`, with duplicate-name and missing-`execute` validation
- **Self-Updating `/help`** — Lists every registered command grouped by category, read live from the command registry; includes per-command detail view and autocomplete
- **Dynamic Event Loader** — Recursive auto-loading of client events with `once`/`on` support
- **Component Handlers** — Modular handlers for Buttons, Select Menus, and Modals with `customId` prefix routing
- **Slash Command Deployment** — Guild-specific (dev) or global (prod) deployment via `npm run deploy`
- **Cooldown System** — Per-command, per-user cooldown management via `Collection`
- **Permission Checks** — User and bot permission validation for every command
- **Error Boundaries** — Try/catch at every level with structured error reporting
- **Graceful Shutdown** — Proper cleanup on `SIGINT`/`SIGTERM`
- **Global Error Handlers** — `unhandledRejection`, `uncaughtException`, and `client.on('error')`
- **Structured Logger** — Color-coded console output with timestamps and log levels
- **Embed Builder** — Standardized embed factory (`success`, `error`, `warn`, `info`)
- **SQLite Data Layer** — Persistent storage via `better-sqlite3` with WAL mode, a versioned migration runner, and per-guild key-value settings helpers
- **PM2 Config** — Production-ready process manager configuration
- **Strict Config Validation** — Fails fast if required env vars are missing

## Directory Structure

```
src/
├── index.js                    # Main entry point, client init, graceful shutdown
├── config/
│   └── config.js               # Environment validation and configuration
├── handlers/
│   ├── commandHandler.js       # Dynamic slash command loader
│   ├── deployCommands.js       # REST command deployment script
│   ├── eventHandler.js         # Dynamic event loader (once/on)
│   └── componentHandler.js     # Button/Select/Modal handler registry
├── commands/
│   └── utility/
│       ├── help.js               # /help — self-updating command list
│       └── ping.js               # /ping slash command
├── events/
│   ├── client/
│   │   └── ready.js            # ClientReady event
│   └── interaction/
│       └── interactionCreate.js # Unified interaction router
├── database/
│   ├── db.js                   # SQLite connection + query helpers
│   ├── migrate.js              # Versioned migration runner
│   └── guildSettings.js        # Per-guild key-value settings store
└── utils/
    ├── logger.js               # Structured color-coded logger
    └── embedBuilder.js         # Standardized embed helper factory
```

## Installation

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd discord-bot-boilerplate
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Set up environment variables**
   ```bash
   cp .env.example .env
   ```
   Edit `.env` and fill in your `DISCORD_TOKEN`, `CLIENT_ID`, and optionally `DEV_GUILD_ID`.

4. **Create a Discord application**
   - Go to the [Discord Developer Portal](https://discord.com/developers/applications)
   - Create a new application
   - Copy the **Application ID** to `CLIENT_ID`
   - Copy the **Bot Token** to `DISCORD_TOKEN`
   - Enable the following Privileged Gateway Intents:
     - `SERVER MEMBERS INTENT`
     - `MESSAGE CONTENT INTENT`

5. **Deploy slash commands**
   ```bash
   # Development (guild-specific, instant)
   NODE_ENV=development npm run deploy

   # Production (global, up to 1 hour propagation)
   NODE_ENV=production npm run deploy

   # Force global deployment even in development mode
   npm run deploy -- --global
   ```

## Running the Bot

### Development
```bash
npm run dev
```
Uses `node --watch` for automatic restarts on file changes.

### Production
```bash
npm start
```

### With PM2 (Recommended for VPS)
```bash
# Install PM2 globally
npm install -g pm2

# Start with ecosystem config
pm2 start ecosystem.config.cjs --env production

# View logs
pm2 logs discord-bot

# Monitor
pm2 monit
```

## Available Scripts

| Script | Description |
|--------|-------------|
| `npm start` | Start the bot in production mode |
| `npm run dev` | Start the bot with file watcher (development) |
| `npm run deploy` | Deploy slash commands to Discord (guild in dev, global in prod) |
| `npm run deploy -- --global` | Force global deployment regardless of environment |

## Adding New Commands

1. Create a new file in `src/commands/<category>/` (e.g., `src/commands/moderation/kick.js`)
2. Export the following properties:
   - `data` — A `SlashCommandBuilder` instance
   - `cooldown` — Cooldown in seconds (optional, defaults to 3)
   - `category` — Command category string
   - `devOnly` — Boolean, restricts to bot owner
   - `userPermissions` — Array of required Discord permissions
   - `botPermissions` — Array of required bot Discord permissions
   - `execute(interaction, client)` — Async function to run the command
   - `autocomplete(interaction, client)` — Optional autocomplete handler

The command loader will automatically discover and register your command. The `/help` command reads the live command registry, so every new command appears in its list and autocomplete without any extra work.

> **Note:** Commands missing an `execute` function or exporting invalid metadata are rejected at startup with a clear log message instead of crashing the bot later.

## Adding New Events

1. Create a new file in `src/events/client/` or `src/events/interaction/`
2. Export:
   - `name` — Event name (e.g., `ready`, `messageCreate`)
   - `once` — Boolean, whether to use `client.once()` instead of `client.on()`
   - `execute(...args, client)` — Async function to handle the event

The event loader will automatically register your event.

## Database

The bot ships with a SQLite data layer (`better-sqlite3`, WAL mode). The database file lives at `data/bot.db` and is created automatically on first run — migrations apply idempotently and are tracked in a `migrations` table.

- `src/database/db.js` — Connection and `run`/`get`/`all` query helpers
- `src/database/migrate.js` — Add a new object to the `MIGRATIONS` list to evolve the schema; never edit an already-applied migration
- `src/database/guildSettings.js` — `getGuildSetting`, `setGuildSetting`, `getAllGuildSettings` helpers. Values are stored as JSON, so any serializable value round-trips. Setting a key to `null` deletes it.

The connection is opened before commands load and closed on graceful shutdown.

## License

ISC License