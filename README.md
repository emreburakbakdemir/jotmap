# JotMap

GCP infrastructure discovery and visualization tool. Discovers load balancers, backend services, instance groups, VM instances, and health checks across a Google Cloud project, resolves their relationships, and renders the topology as an interactive graph or hierarchical list.

Optionally parses **initx** host configuration files and correlates GCP instances with hostname-matching rules to show which services run on which machines.

Ships two ways to run it: a one-shot **CLI** that writes topology JSON to disk, and a **web server** that bundles the UI, runs discovery on demand from the browser, and handles GCP auth interactively — no terminal required after the first build.

---

## Features

- **GCP Discovery** -- enumerates Compute Engine resources via API and builds a nested topology (LB -> Backend Service -> Instance Group -> VM + Health Check).
- **Initx Config Parsing** -- reads host config YAML (hostname patterns, supervisors, scripts) and pkgx app configs (apt packages, users, paths, mods), recursively resolving `git://` includes.
- **Hostname Correlation** -- matches VM instance names against initx glob patterns and enriches the GCP topology with service metadata.
- **Watch Mode** -- re-runs discovery on a configurable interval and writes updated JSON for live UI polling (CLI mode).
- **Web Server** -- serves the UI and a discovery API from a single Go binary; trigger discovery and GCP login from the browser with live streamed progress.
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
./run.sh --correlate ./test/initx.yml
```

Open `http://localhost:8080`:

1. The sidebar/discover panel shows GCP auth status. If not authenticated, click **gcloud login** -- this runs `gcloud auth application-default login` server-side and streams the output live into the panel.
2. Click **⬡ Discover**, enter a GCP project ID, and run discovery. Progress streams live; the result is cached both in memory and on disk (`ui/public/data/topology_<project>.json`) so it survives a server restart.

You can also run the binary directly once built:

```bash
go build -o jotmap .
./jotmap server --port 8080 --correlate ./test/initx.yml
```

### Web Server API

| Endpoint | Method | Description |
|---|---|---|
| `/api/auth/status` | GET | Checks GCP Application Default Credentials; returns `{ ok, error, gcloud_present }` |
| `/api/auth/login/stream` | GET | SSE stream that runs `gcloud auth application-default login` and streams its output |
| `/api/discover` | POST | Runs discovery for `{ "project_id": "..." }`, returns a summary once complete |
| `/api/discover/stream` | GET | SSE variant of discovery; streams per-step progress lines, then a `done` event with the summary |
| `/api/topology` | GET | Returns the last discovered topology (404 if none yet this run) |
| `/` | GET | Serves the embedded React UI (SPA-aware: unknown paths fall back to `index.html`) |

Discovered topology is persisted to `ui/public/data/topology_<project>.json` after every successful run. On startup, the server loads the most recently modified `topology_*.json` from that directory so the UI has data immediately, without rerunning discovery.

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
./jotmap initx --config ./test/initx.yml --apps ./test --includes ./test
```

### 5. Start the UI in dev mode

```bash
cd ui
npm install
npm run dev
```

Open `http://localhost:5173`. The UI polls JSON files from `ui/public/data/` every 5 seconds. (This is the Vite dev server, separate from `jotmap server` -- useful for frontend development with hot reload.)

---

## CLI Reference

### `jotmap server`

Start the web server (serves the embedded UI + discovery API).

| Flag | Type | Default | Required | Description |
|---|---|---|---|---|
| `--port` | int | 8080 | No | Port to listen on |
| `--correlate` | string | -- | No | Path to initx host config YAML for hostname correlation |

**Persistence:** writes/reads `ui/public/data/topology_<project>.json`. See [Web Server API](#web-server-api) above.

### `jotmap discover`

Discover GCP infrastructure topology.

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
│   ├── discover.go             GCP discovery command (CLI)
│   └── initx.go                Initx parsing command (CLI)
├── pkg/
│   ├── auth/                   GCP authentication (ADC check, status, streamed gcloud login)
│   ├── server/                 HTTP server: discovery API, auth API, UI file serving, topology cache
│   ├── discovery/              GCP resource discovery + embedding
│   │   ├── types.go            Data model (raw + embedded + topology)
│   │   ├── discovery.go        Orchestrator (DiscoverAll)
│   │   ├── backend_services.go
│   │   ├── instance_groups.go  Managed + unmanaged, two-phase dedup
│   │   ├── instances.go
│   │   ├── health_checks.go    Multi-protocol parsing (TCP/HTTP/HTTPS/GRPC/SSL)
│   │   ├── load_balancers.go   Forwarding rule enumeration
│   │   ├── resolver.go         Target resolution chain (proxy -> URL map -> BS)
│   │   └── embed.go            Flat-to-nested hierarchy builder
│   ├── initx/                  Initx config parsing + resolution
│   │   ├── types.go            Exported + raw YAML structs
│   │   ├── parser.go           YAML reading + type conversion
│   │   ├── resolver.go         Recursive include resolution with caching
│   │   └── discovery.go        ParseAll orchestrator
│   └── correlate/              VM-to-initx hostname matching
├── ui/                         React frontend
│   ├── dist/                   Production build (embedded into the Go binary; gitignored)
│   ├── public/data/            Topology JSON cache (CLI output + web server persistence)
│   └── src/
│       ├── components/         Sidebar, views, detail panel, discover panel, custom graph nodes
│       ├── hooks/               Data fetching, discovery/auth SSE streams, filter state
│       ├── types/               TypeScript interfaces
│       └── utils/               Graph building, layout, theming, constants
├── test/                       Example YAML configs
└── docs/                       Technical documentation
```

---

## How It Works

### GCP Discovery Pipeline

1. **Enumerate** resources from Compute Engine APIs using `AggregatedList` (global + regional).
2. **Resolve** forwarding rule targets through the proxy chain: Forwarding Rule -> HTTPS/HTTP/TCP Proxy -> URL Map -> Backend Services.
3. **Embed** flat results into a nested hierarchy: LB contains BS contains IG contains VM, with health checks attached to BS.
4. **Correlate** (optional) -- match VM names against initx hostname globs and attach service metadata.
5. **Output** JSON topology to disk.

### Initx Parsing Pipeline

1. **Discover** all `*.yml` and `*.conf` files in the apps directory.
2. **Parse** the host config YAML into hostname-matching rules.
3. **Resolve** each rule's registry reference into a full pkgx config tree (recursively resolving `git://` includes with caching).
4. **Output** JSON topology to disk.

### Web Server

1. **Embed** -- `embed.go` bakes `ui/dist` into the Go binary at compile time via `//go:embed`; the server has no runtime dependency on the filesystem for UI assets.
2. **Auth** -- the UI checks `/api/auth/status` on load, which validates Application Default Credentials via the Google SDK. If invalid, the user can trigger `/api/auth/login/stream`, which runs `gcloud auth application-default login` server-side and streams its output back over SSE.
3. **Discover** -- the user enters a project ID in the Discover panel; `/api/discover/stream` runs the same `DiscoverAll` pipeline as the CLI, streaming each step's progress live via Server-Sent Events.
4. **Cache** -- on success, the topology is stored in memory (served by `/api/topology`) and written to `ui/public/data/topology_<project>.json`. On startup, the server loads the most recently modified file matching that pattern so a restart doesn't lose the last discovery.
5. **Serve** -- all other routes fall through to the embedded UI, with SPA-aware fallback to `index.html` for client-side routes.

### Frontend

- In web server mode, fetches `/api/topology` once on load and again after each discovery run (no polling).
- In CLI + Vite dev mode, polls JSON files every 5 seconds via `fetch` with `cache: 'no-store'`.
- **List view** -- expandable hierarchical tree.
- **Graph view** -- interactive node-link diagram using React Flow with Dagre layout (left-to-right).
- **Discover panel** -- GCP auth status/login and project discovery, both with live SSE progress logs.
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

## Documentation

See [docs/TECHNICAL_REFERENCE.md](docs/TECHNICAL_REFERENCE.md) for the complete technical reference covering every package, function, type, data flow, and design decision.
