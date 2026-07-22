# JotMap

GCP infrastructure discovery and visualization tool. Discovers load balancers, backend services, instance groups, VM instances, health checks, and firewalls across a Google Cloud project, resolves their relationships, and renders the topology as an interactive graph or hierarchical list.

Optionally parses **initx** host configuration files and correlates GCP instances with hostname-matching rules to show which services run on which machines.

Ships two ways to run it: a one-shot **CLI** that writes topology JSON to disk, and a **web server** that bundles the UI, runs discovery on demand (or on a schedule, via watch mode) from the browser, and handles GCP auth interactively — no terminal required after the first build.

---

## Features

- **GCP Discovery** -- enumerates Compute Engine resources via API and builds a nested topology (LB -> Backend Service -> Instance Group -> VM + Health Check), plus firewalls correlated onto instances by target tag.
- **Initx Config Parsing** -- reads host config YAML (hostname patterns, supervisors, scripts) and pkgx app configs (apt packages, users, paths, mods), recursively resolving `git://` includes.
- **Hostname Correlation** -- matches VM instance names against initx glob patterns and enriches the GCP topology with service metadata.
- **Watch Mode** -- re-runs discovery on a configurable interval, either from the CLI (`--watch`/`--interval`) or from the web UI (start/stop a server-side ticker per project, default 5 minutes).
- **Discovery History** -- the web server retains the last 10 discoveries per project; the UI lets you browse and view any of them (list or graph) without disturbing the live topology.
- **Live Discover Console** -- step-by-step discovery output streams into the browser in real time, for both manual and watch-mode-triggered runs, backed by a server-side buffer so it survives reopening the panel.
- **Web Server** -- serves the UI and a discovery API from a single Go binary; trigger discovery, watch mode, and GCP login from the browser with live streamed progress.
- **Interactive UI** -- React frontend with list and graph views, search, type/status filtering, dark/light theme, and a detail panel for selected resources.

---

## Prerequisites

- **Go 1.25.7+**
- **Node.js 18+** and **npm**
- **gcloud CLI** (for authentication)
- A GCP project with **Compute Engine API** enabled
- Read-only Compute Engine permissions (`compute.readonly` scope)

---

## Quick Start -- Web Server (recommended)

The web server bundles everything: the UI is embedded into the Go binary at build time, and discovery + GCP authentication are driven from the browser.

```bash
./run.sh
```

This installs UI dependencies, builds the React app, builds the Go binary (embedding the UI build via `//go:embed`), and starts the server on `http://localhost:8080`.

```bash
# Custom port
./run.sh --port 9090

# With initx hostname correlation
./run.sh --correlate /path/to/initx.yml
```

Open `http://localhost:8080`:

1. The discover panel shows GCP auth status. If not authenticated, click **gcloud login** -- this runs `gcloud auth application-default login` server-side and streams the output live into the panel.
2. Click **Discover**, enter a GCP project ID, and run discovery. Output streams live into the panel's console; the result is cached both in memory and on disk (`ui/public/data/topology_<project>.json`) so it survives a server restart.
3. Optionally check **Watch mode**, pick an interval (1/5/15/30/60 min, default 5 min), and start it -- the top-right button switches to a pulsing **Watching** indicator and flashes green each time a new discovery lands. The console and the Discover panel both keep working while watch mode runs in the background.
4. Use the **Discovery History** dropdown in the sidebar to browse the last 10 discoveries for the current project and view any of them in the list/graph, without losing the live topology.

You can also run the binary directly once built:

```bash
go build -o jotmap .
./jotmap server --port 8080 --correlate /path/to/initx.yml
```

### Web Server API

| Endpoint | Method | Description |
|---|---|---|
| `/api/auth/status` | GET | Checks GCP Application Default Credentials; returns `{ ok, error, gcloud_present, account }` |
| `/api/auth/login/stream` | GET | SSE stream that runs `gcloud auth application-default login` and streams its output |
| `/api/auth/revoke` | POST | Revokes GCP Application Default Credentials |
| `/api/discover` | POST | Runs discovery for `{ "project_id": "..." }`, returns a summary once complete |
| `/api/discover/stream` | GET | SSE: runs one discovery pass for `?project_id=`, emits only a `done` (with summary) or `error` event -- step-by-step progress is not duplicated here, see the log stream below |
| `/api/discover/log/stream` | GET | SSE: tails live discovery output for `?project_id=`. On connect, replays the buffered backlog (up to 500 lines) so reopening the panel -- or a run that happened while it was closed -- still shows recent output. Fed by both manual discovery and watch-mode ticks. |
| `/api/topology` | GET | Returns the last discovered (live) topology (404 if none yet) |
| `/api/topology/history` | GET | Lists retained discovery summaries for `?project_id=`, newest first (`{ id, project_id, discovered_at }[]`) |
| `/api/topology/history/{id}` | GET | Returns one full historical topology snapshot by id, for `?project_id=` |
| `/api/watch/start` | POST | Starts watch mode: `{ "project_id": "...", "interval_seconds": 300 }`. Values under 30s fall back to 5 minutes. Replaces any watch already running. |
| `/api/watch/stop` | POST | Stops watch mode. |
| `/api/watch/status` | GET | Returns `{ watching, project_id, interval_seconds, next_run, last_run, run_count, last_error }` |
| `/` | GET | Serves the embedded React UI (SPA-aware: unknown paths fall back to `index.html`) |

Discovered topology is persisted to `ui/public/data/topology_<project>.json` after every successful run (overwritten each time -- this is the "live" snapshot). On startup, the server loads the most recently modified `topology_*.json` from that directory so the UI has data immediately, without rerunning discovery.

**Discovery history:** each successful run additionally writes a timestamped snapshot to `ui/public/data/history/<project>_<timestamp>.json`. The last 10 per project are retained (both in memory and on disk); older snapshots are deleted as new ones arrive. History is reloaded from disk on server startup.

**Watch mode:** starting it spins up a `time.Ticker` goroutine on the server that re-runs discovery for the given project on the given interval, independent of any open browser tab. Only one watch can run at a time; starting a new one stops the previous.

---

## Quick Start -- CLI (terminal workflow)

### 1. Build

```bash
go build -o jotmap ./
```

### 2. Authenticate

```bash
gcloud auth application-default login
```

Or set `GOOGLE_APPLICATION_CREDENTIALS` to a service account key file.

### 3. Discover

```bash
# One-time discovery
./jotmap discover --project <PROJECT_ID>

# Watch mode (re-discovers every 5 minutes)
./jotmap discover --project <PROJECT_ID> --watch --interval 5m

# With initx hostname correlation
./jotmap discover --project <PROJECT_ID> --correlate ./path/to/initx.yml
```

### 4. Parse initx configs (standalone)

```bash
./jotmap initx --config /path/to/initx.yml --apps /path/to/apps --includes /path/to/includes
```

### 5. Start the UI in dev mode

```bash
cd ui
npm install
npm run dev
```

Open `http://localhost:5173`. The UI polls JSON files from `ui/public/data/` every 5 seconds. (This is the Vite dev server, separate from `jotmap server` -- useful for frontend development with hot reload. Watch mode and discovery history are server-only features and are not available in this mode.)

---

## CLI Reference

### `jotmap server`

Start the web server (serves the embedded UI + discovery API, including watch mode and discovery history).

| Flag | Type | Default | Required | Description |
|---|---|---|---|---|
| `--port` | int | 8080 | No | Port to listen on |
| `--correlate` | string | -- | No | Path to initx host config YAML for hostname correlation |

**Persistence:** writes/reads `ui/public/data/topology_<project>.json` (live) and `ui/public/data/history/<project>_<timestamp>.json` (last 10 per project). See [Web Server API](#web-server-api) above.

### `jotmap discover`

Discover GCP infrastructure topology from the terminal.

| Flag | Type | Default | Required | Description |
|---|---|---|---|---|
| `--project` | string | -- | Yes | GCP project ID |
| `--watch` | bool | false | No | Re-run discovery on a timer |
| `--interval` | duration | 10m | No | Polling interval (requires `--watch`) |
| `--correlate` | string | -- | No | Path to initx host config YAML for hostname correlation |

**Output:** `topology_<project>.json` (root) + `ui/public/data/topology_<project>.json`

### `jotmap initx`

Parse initx host config and produce topology JSON.

| Flag | Type | Default | Required | Description |
|---|---|---|---|---|
| `--config` | string | -- | Yes | Path to host config YAML |
| `--apps` | string | `.` | No | Directory containing pkgx registry/app config files |
| `--includes` | string | `.` | No | Directory containing local `git://apps/` include files |

**Output:** `initx_topology.json` (root) + `ui/public/data/initx_topology.json`

---

## Project Structure

```
jotmap/
├── main.go                     Entry point; wires embedded UI FS into cmd
├── embed.go                    //go:embed ui/dist -- bundles the UI build into the binary
├── run.sh                      Build UI + binary, start the web server
├── cmd/
│   ├── root.go                 Cobra root command
│   ├── server.go               Web server command
│   ├── discover.go             GCP discovery command (CLI, incl. --watch)
│   └── initx.go                Initx parsing command (CLI)
├── pkg/
│   ├── auth/                   GCP authentication (ADC check, status, streamed gcloud login/revoke)
│   ├── server/                 HTTP server: discovery/watch/history/auth APIs, UI file serving, topology cache
│   │   ├── server.go           Routes, topology cache, discovery history, watch-mode ticker
│   │   └── discoverlog.go      Per-project discovery output buffer + SSE broadcaster
│   ├── discovery/               GCP resource discovery + embedding
│   │   ├── types.go            Data model (raw + embedded + topology)
│   │   ├── discovery.go        Orchestrator (DiscoverAll)
│   │   ├── backend_services.go
│   │   ├── instance_groups.go  Managed + unmanaged, two-phase dedup
│   │   ├── instances.go
│   │   ├── health_checks.go    Multi-protocol parsing (TCP/HTTP/HTTPS/GRPC/SSL)
│   │   ├── load_balancers.go   Forwarding rule enumeration
│   │   ├── firewalls.go        Firewall rule enumeration, correlated onto instances by target tag
│   │   ├── resolver.go         Target resolution chain (proxy -> URL map -> BS)
│   │   └── embed.go            Flat-to-nested hierarchy builder
│   ├── initx/                  Initx config parsing + resolution
│   │   ├── types.go            Exported + raw YAML structs
│   │   ├── parser.go           YAML reading + type conversion
│   │   ├── resolver.go         Recursive include resolution with caching
│   │   └── discovery.go        ParseAll orchestrator
│   └── correlate/              VM-to-initx hostname matching
└── ui/                          React frontend
    ├── dist/                    Production build (embedded into the Go binary; gitignored)
    ├── public/data/              Topology JSON cache (live snapshot + history/, CLI output + web server persistence)
    └── src/
        ├── components/          Sidebar, views, detail panel, discover panel, custom graph nodes
        │   └── nodes/            Custom React Flow node renderers (one per resource type)
        ├── hooks/                 Data fetching, watch mode, discovery history, discovery/auth SSE streams, filter state
        ├── types/                 TypeScript interfaces
        └── utils/                 Graph building, layout, theming, constants

```

---

## How It Works

### GCP Discovery Pipeline

1. **Enumerate** resources from Compute Engine APIs using `AggregatedList` (global + regional): backend services, instance groups, VM instances, health checks, load balancers, firewalls.
2. **Resolve** forwarding rule targets through the proxy chain: Forwarding Rule -> HTTPS/HTTP/TCP Proxy -> URL Map -> Backend Services.
3. **Correlate firewalls** onto instances by matching target tags.
4. **Embed** flat results into a nested hierarchy: LB contains BS contains IG contains VM, with health checks attached to BS.
5. **Correlate initx** (optional) -- match VM names against initx hostname globs and attach service metadata.
6. **Output** JSON topology to disk (CLI) and/or serve it over the API (web server), which also persists it to the live cache and, on the web server, appends a snapshot to discovery history.

### Initx Parsing Pipeline

1. **Discover** all `*.yml` and `*.conf` files in the apps directory.
2. **Parse** the host config YAML into hostname-matching rules.
3. **Resolve** each rule's registry reference into a full pkgx config tree (recursively resolving `git://` includes with caching).
4. **Output** JSON topology to disk.

### Web Server

1. **Embed** -- `embed.go` bakes `ui/dist` into the Go binary at compile time via `//go:embed`; the server has no runtime dependency on the filesystem for UI assets.
2. **Auth** -- the UI checks `/api/auth/status` on load, which validates Application Default Credentials via the Google SDK. If invalid, the user can trigger `/api/auth/login/stream`, which runs `gcloud auth application-default login` server-side and streams its output back over SSE; `/api/auth/revoke` logs out.
3. **Discover** -- the user enters a project ID in the Discover panel; discovery runs the same `DiscoverAll` pipeline as the CLI. Step-by-step progress is written to a per-project log buffer (`pkg/server/discoverlog.go`) and tailed live by the panel's console over `/api/discover/log/stream`; `/api/discover/stream` separately reports only completion (summary) or failure.
4. **Watch** -- starting watch mode (`/api/watch/start`) spins up a server-side ticker that re-runs discovery for a project on an interval, independent of any open browser tab; its output flows into the same discover log, so the console shows watch-triggered runs too.
5. **Cache & history** -- on every successful run, the topology is stored in memory (served by `/api/topology`), written to `ui/public/data/topology_<project>.json` (live snapshot, overwritten each time), and appended to that project's discovery history (`ui/public/data/history/`, capped at the last 10, oldest deleted). On startup, the server reloads the most recent live snapshot and the on-disk history so a restart doesn't lose recent discoveries.
6. **Serve** -- all other routes fall through to the embedded UI, with SPA-aware fallback to `index.html` for client-side routes.

### Frontend

- In web server mode, fetches `/api/topology` once on load and again after each discovery run; watch-mode ticks and history selections are handled separately (see below) without polling.
- In CLI + Vite dev mode, polls JSON files every 5 seconds via `fetch` with `cache: 'no-store'`.
- **List view** (`ResourceBrowser`) -- expandable hierarchical tree of GCP resources; **Graph view** (`GraphView`) -- interactive node-link diagram using React Flow with Dagre layout (left-to-right). Initx topology has its own equivalents, `InitxResourceBrowser` and `InitxView`.
- **Discover panel** -- GCP auth status/login, project discovery, watch-mode controls (enable/interval/stop), and a live console pinned to the bottom that tails discovery output for both manual and watch-mode runs and persists across the panel being closed and reopened.
- **Discovery history** -- a dropdown in the sidebar lists the last 10 discoveries for the current project; selecting one loads and displays that snapshot (list or graph) without disturbing the live topology, and the display only swaps once the selected snapshot has actually finished loading.
- **Watch indicator** -- the top-right Discover button turns into a pulsing green "Watching" indicator while watch mode is active, and flashes on each new discovery.
- Supports search (case-insensitive substring), resource type visibility toggles, VM status filters, and selection dimming.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Backend | Go 1.25.7, Cobra, GCP Compute Engine client library, `net/http` + SSE |
| Frontend | React 19, TypeScript 5.9, Vite 7, Tailwind CSS 4 |
| Graph | @xyflow/react (React Flow) 12, @dagrejs/dagre 2 |
| Auth | Google Application Default Credentials, streamed `gcloud` CLI invocation |
| UI delivery | `//go:embed` -- UI build embedded directly into the Go binary |

---
