# mcphub

![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg) [![GitHub stars](https://img.shields.io/github/stars/tranhoangtu-it/mcphub)](https://github.com/tranhoangtu-it/mcphub) [![Live Directory](https://img.shields.io/badge/Live_Directory-Browse_%26_Copy_JSON-10B981?style=flat&logo=googlechrome&logoColor=white)](https://tranhoangtu-it.github.io/mcphub/)

**[Browse the Live Interactive MCP Server Directory](https://tranhoangtu-it.github.io/mcphub/)** — search 52+ servers & 6 bundles and copy ready-to-paste `mcpServers` JSON configs for Claude, Cursor, VS Code, Windsurf, and Zed in one click.

One CLI to browse, search, and install curated MCP (Model Context Protocol) servers into every AI client you use.

<p align="center">
  <img src="assets/quickstart-demo.svg" alt="mcphub Quickstart Terminal Demo" width="820" />
</p>

## Why mcphub?

Setting up MCP servers means finding the right packages, figuring out config formats for each AI client, and managing environment variables. mcphub keeps a curated registry of verified configs and writes them to the right place for each client, so a server goes from discovery to working in one command.

- **52+ curated servers** — Verified and community-contributed configs ready to install in one command
- **6 bundles** — Pre-built collections by use case (web-dev, web-research, data-science, devops, full-stack, productivity)
- **10 AI clients** — Claude Desktop, VS Code, Cursor, Windsurf, Claude Code, Zed, Gemini CLI, Roo Code, OpenCode, Continue
- **Auto-discovery** — Plus servers auto-discovered weekly by the `discover.yml` workflow
- **Zero config** — Works instantly with `npx`, no global install needed

## Quick Start

```bash
# Install a single server (multi-client, --env KEY=VALUE overrides, --dry-run, --direct, or JSON)
npx mcphub install filesystem
npx mcphub install github --client cursor,vscode --env GITHUB_PERSONAL_ACCESS_TOKEN=ghp_...
npx mcphub install filesystem --direct --dry-run --json
npx mcphub install phiguard --direct --dry-run --markdown -o install-plan.md
npx mcphub install dicomguard --direct --dry-run --summary-only --json

# Install or inspect a bundle (show Markdown/JSON card, install multiple servers, or preview first)
npx mcphub bundle show web-developer --markdown -o bundle-web.md
npx mcphub bundle show web-developer --summary-only --json
npx mcphub bundle install web-developer
npx mcphub bundle install web-developer --dry-run

# Remove a server (or preview removal first)
npx mcphub uninstall filesystem --dry-run --json
npx mcphub uninstall filesystem --dry-run --markdown -o uninstall-plan.md
npx mcphub uninstall filesystem --dry-run --summary-only --json

# Search servers (with optional category, tag, source, or verified filter)
npx mcphub search database
npx mcphub search postgres --category database --verified --json

# Summarize registry categories, tags, authors, transports, sources, links, packages, env-vars & supported AI clients
npx mcphub categories --json
npx mcphub tags --sort count --limit 10 --json
npx mcphub authors --sort count --limit 10 --json
npx mcphub transports --sort count --json
npx mcphub sources --sort count --json
npx mcphub links --sort count --json
npx mcphub packages --sort count --json
npx mcphub health --sort score --json
npx mcphub coverage --sort total --json
npx mcphub env-vars --required-only --sort count --json
npx mcphub clients --sort configured --json

# List all available servers (filter or sort by category, comma-separated tags/sources, exclude, verified, env-free, sort/order, or limit)
npx mcphub list
npx mcphub list --tag search,web --source npm,pypi --exclude brave-search --verified --sort verified
npx mcphub list --no-env --sort name --order desc --limit 10
npx mcphub search database --exclude sqlite --no-env --sort verified --limit 5 --exit-code

# Show server details, emit a ready-to-paste .mcp.json snippet, Markdown card, or .env template
npx mcphub info postgres
npx mcphub info postgres --mcp-config
npx mcphub info postgres --env-template
npx mcphub info phiguard --markdown -o phiguard-info.md
npx mcphub info dicomguard --summary-only --json

# Inspect installed AI clients and configured servers (add --exit-code for CI health checks)
npx mcphub status --detected --non-empty --client cursor,vscode --server github,postgres --exclude memory --json --exit-code
npx mcphub status --markdown -o status-report.md
npx mcphub status --summary-only --detected

# Check installed AI client configs for missing binaries, bad URLs, placeholder/plaintext env vars
npx mcphub doctor --fix-hints --detected --unhealthy --json
npx mcphub doctor --only-errors --detected --json
npx mcphub doctor --markdown --fix-hints -o doctor-report.md
npx mcphub doctor --summary-only --fail-on warning
npx mcphub doctor --client cursor,vscode --transport remote --exclude memory --fail-on error
npx mcphub doctor --server postgres --fail-on error

# Audit AI client configs for plaintext secrets, insecure http:// endpoints, unpinned npx packages, and broad root mounts
npx mcphub audit --detected --json
npx mcphub audit --sarif -o mcphub-audit.sarif
npx mcphub audit --markdown -o audit-report.md
npx mcphub audit --only-findings --severity medium --fail-on high --exclude memory --summary-only

# Export a curated bundle as portable mcpServers JSON or Markdown report (optionally filtered with --include / --exclude)
npx mcphub bundle export web-developer -o mcp-servers.json --exclude puppeteer
npx mcphub bundle export web-developer --include github,fetch -o mcp-servers.json
npx mcphub bundle export web-developer --markdown -o bundle-export.md
npx mcphub bundle export web-developer --summary-only --json

# Diff configured MCP servers between any two AI clients (filter by --server, --exclude, --only-changed, or export --markdown)
npx mcphub diff --left cursor --right vscode --server github,postgres --only-changed
npx mcphub diff --left cursor --right vscode --markdown -o diff-report.md
npx mcphub diff --left cursor --right vscode --exclude memory --summary-only --json --exit-code

# Sync configured MCP servers from one client to all other detected clients (or --to <client>, --markdown, -o)
npx mcphub sync --from cursor --dry-run --exit-code
npx mcphub sync --from cursor --to opencode --markdown -o sync-report.md
npx mcphub sync --from cursor --to opencode --server github,fetch --prune --summary-only --json
npx mcphub sync --from cursor --to opencode --exclude memory --prune --dry-run

# Export & import portable server snapshots or standard mcpServers JSON files
npx mcphub export -o mcphub-snapshot.json --exit-code
npx mcphub export --format mcp-servers --server github,fetch --exclude memory -o mcp-servers.json --exit-code
npx mcphub export --markdown -o export-report.md
npx mcphub export --summary-only --json
npx mcphub import mcp-servers.json --server github --dry-run --exit-code --json
npx mcphub import mcphub-snapshot.json --exclude memory --overwrite --json
npx mcphub import mcphub-snapshot.json --dry-run --markdown -o import-report.md
npx mcphub import mcphub-snapshot.json --dry-run --summary-only --json

# Remove a server from AI clients (supports comma-separated --client and --exit-code)
npx mcphub uninstall filesystem --client cursor,vscode --exit-code

# Summarize registry categories with optional search, env filter, minimum size, exclusions, sorting, and limit
npx mcphub categories --sort count --no-env --limit 5 --json
npx mcphub categories --min-count 3 --exclude other --sort count --order asc
npx mcphub categories --markdown -o categories.md
npx mcphub categories --summary-only --json

# Summarize registry tags with optional search, category filter, minimum size, exclusions, sorting, and limit
npx mcphub tags --sort count --limit 15 --json
npx mcphub tags -c security --min-count 2 --sort verified
npx mcphub tags --markdown -o tags.md
npx mcphub tags --summary-only --json

# Machine-readable JSON, Markdown, or summary reports for scripts
npx mcphub list --json
npx mcphub list --markdown -o servers.md
npx mcphub list --summary-only --json
npx mcphub search database --json
npx mcphub search database --markdown -o database-search.md
npx mcphub search database --summary-only --json
npx mcphub bundle list --json
npx mcphub bundle list --server postgres --json
npx mcphub bundle list -q postgres --exclude full-stack --sort servers --order asc --limit 2 --json
npx mcphub bundle list --markdown -o bundles.md
npx mcphub bundle list --summary-only --json

# Show bundle contents before installing (or as JSON, .mcp.json snippet, or combined .env template)
npx mcphub bundle show devops --json
npx mcphub bundle show devops --mcp-config
npx mcphub bundle show devops --env-template

# Preview or install a curated bundle with Markdown/JSON reporting
npx mcphub bundle install web-developer --dry-run --markdown -o bundle-plan.md
npx mcphub bundle install web-developer --dry-run --summary-only --json

# Summarize registry catalog metrics and local AI client installations
npx mcphub stats
npx mcphub stats --json --summary-only
npx mcphub stats --markdown -o hub-stats.md
```

## Available Bundles

| Bundle | Servers | Use Case |
|--------|---------|----------|
| **web-developer** | filesystem, git, github, fetch, puppeteer, postgres, sequential-thinking | Frontend & backend web dev |
| **data-science** | filesystem, postgres, sqlite, fetch, memory, sequential-thinking | Data analysis & AI workflows |
| **devops** | docker, kubectl, aws, github, git, sentry | Infrastructure & deployment |
| **full-stack** | filesystem, git, github, fetch, puppeteer, postgres, docker, sequential-thinking, memory | Complete dev setup |
| **productivity** | slack, notion, linear, jira, github | Communication & project management |
| **web-research** | playwright, firecrawl, exa, brave-search, fetch, memory | Browser automation, neural search & web extraction |

## How It Works

> [View interactive architecture diagram on Excalidraw](https://excalidraw.com/#json=yPIOD2dxsstmfz2cvqpXk,zP-lcGRPTD5Hba3CtK1Jkw)

Server and bundle definitions live as YAML files in the registry. `build-index.ts` compiles them into a single `registry/index.json`, which the CLI loads to resolve servers and bundles and install them into client configs:

```mermaid
flowchart TD
    Y["registry/servers/*.yaml\nregistry/bundles/*.yaml"] --> BI["build-index.ts"]
    BI --> IDX["registry/index.json"]
    IDX --> CLI["npx mcphub install &lt;server&gt;\nor bundle install &lt;bundle&gt;"]
    CLI --> R["Resolve server config\n(bundle expands to its servers)"]
    R --> D{"mcpman installed\nand no --client flag?"}
    D -->|YES| E["Delegate to mcpman\n(lockfile, rollback)"]
    E -->|fails| F
    D -->|NO| F["Detect AI clients"]
    F --> G["Write config to each\nclient's JSON file"]
    E --> H["Done! Restart AI client"]
    G --> H
```

The index is built locally with `build-index.ts` (`npm run build:index`). mcphub writes the resolved config to the correct file for each detected AI client:

| Client | Config Path | Root Key |
|--------|------------|----------|
| Claude Desktop | `%APPDATA%/Claude/claude_desktop_config.json` (macOS: `~/Library/Application Support/Claude/claude_desktop_config.json`) | `mcpServers` |
| Cursor | `%APPDATA%/Cursor/User/globalStorage/cursor.mcp/mcp.json` (otherwise `~/.config/Cursor/User/globalStorage/cursor.mcp/mcp.json`) | `mcpServers` |
| VS Code | `~/.vscode/mcp.json` | `servers` |
| Windsurf | `~/.windsurf/mcp.json` | `mcpServers` |
| Claude Code | `~/.claude/settings.json` | `mcpServers` |
| Zed | `~/.config/zed/settings.json` | `context_servers` |
| Gemini CLI | `~/.gemini/settings.json` | `mcpServers` |
| Roo Code | `<AppData>/Code/User/globalStorage/rooveterinaryinc.roo-cline/settings/mcp_settings.json` | `mcpServers` |
| OpenCode | `~/.config/opencode/opencode.json` (`{ type: "local"\|"remote" }`) | `mcp` |
| Continue | `~/.continue/config.json` | `mcpServers` |

## With mcpman

[mcpman](https://github.com/tranhoangtu-it/mcpman) is a full-featured MCP package manager. mcphub integrates with it seamlessly:

```mermaid
flowchart LR
    subgraph mcphub["mcphub (WHAT)"]
        R[Curated Registry]
        B[Bundles]
        D[Auto-Discovery]
        S[Quality Scoring]
    end
    subgraph mcpman["mcpman (HOW)"]
        I[Smart Installer]
        L[Lockfile]
        RB[Rollback]
        V[Vault]
    end
    DEV["Developer"] --> mcphub
    DEV --> mcpman
    mcphub -->|delegates| mcpman
    mcpman -->|resolves from| mcphub
    mcpman --> AI["AI Clients"]
    mcphub -->|fallback| AI
```

**mcphub = what to install** (curated catalog, bundles, scoring)
**mcpman = how to install** (lockfile, rollback, version management, 10+ clients)

### Option 1: Automatic (Recommended)

If mcpman is installed globally, mcphub automatically delegates to it:

```bash
npm install -g mcpman
npx mcphub install filesystem    # → automatically uses mcpman under the hood
```

### Option 2: mcpman Plugin

For richer integration (search, bundles via mcpman):

```bash
# Copy plugin to ~/.mcpman/plugins/mcphub/
mcpman install mcphub:filesystem    # Resolves from mcphub registry
```

### Standalone (No mcpman)

mcphub works perfectly without mcpman. It writes configs directly to your AI client files. mcpman just adds lifecycle features (lockfile, rollback, updates).

## Server Categories

| Category | Examples |
|----------|---------|
| **developer-tools** | filesystem, git, github, gitlab, eslint, storybook, context7, openapi |
| **database** | postgres, sqlite, supabase, redis, upstash, mongodb, qdrant |
| **web** | fetch, brave-search, puppeteer, playwright, firecrawl, exa, chrome-devtools, tavily, apify |
| **ai** | memory, sequential-thinking |
| **cloud** | aws, azure, cloudflare |
| **devops** | docker, kubectl, circleci |
| **productivity** | notion, linear, jira, clickup, salesforce, hubspot, google-calendar |
| **analytics** | sentry, datadog, dynatrace, grafana |
| **design** | figma, drawio |
| **communication** | slack |

## Contributing

Want to add an MCP server? See [CONTRIBUTING.md](./CONTRIBUTING.md).

**TL;DR:** Create a YAML file, submit a PR, CI validates automatically.

## Project Structure

```
mcphub/
├── registry/
│   ├── servers/        # 52+ curated server YAML configs
│   ├── bundles/        # 6 curated bundles
│   └── discovered/     # auto-discovered servers (generated weekly)
├── cli/                # Standalone CLI (npx mcphub)
├── website/            # GitHub Pages static site
├── schema/             # JSON Schema for validation
├── scripts/            # Validate, build, discover, health-check
└── .github/workflows/  # CI: validate PRs, build, release, discover, health
```

## Related

- **[`clawleak`](https://github.com/tranhoangtu-it/clawleak)** — Find, losslessly redact, and block plaintext secrets leaked into Claude Code, Cursor, Codex, Gemini CLI, Aider & MCP local files (`npx clawleak` · 0 deps · 100% offline).

## License

[MIT](./LICENSE)
