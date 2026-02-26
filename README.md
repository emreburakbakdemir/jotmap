# JotMap

A tool that automatically discovers and visualizes GCP infrastructure. It queries Google Cloud APIs to build a live topology of your resources and presents them in an interactive web UI.

## What It Does

- Discovers GCP resources: load balancers, backend services, instance groups, VMs, health checks
- Resolves relationships between resources
- Outputs topology as JSON
- Visualizes infrastructure in a hierarchical browser with detail panels

## Tech Stack

- **Backend:** Go (Cobra CLI) + Google Cloud APIs
- **Frontend:** React + TypeScript + Vite + Tailwind CSS

## Prerequisites

- Go 1.25+
- Node.js
- GCP credentials via `gcloud auth application-default login` or `GOOGLE_APPLICATION_CREDENTIALS` env var
- Read access to GCP Compute Engine APIs

## Usage

### Discover Infrastructure

```bash
go build -o jotmap ./
./jotmap discover --project <GCP_PROJECT_ID>
```

### Periodic Discovery
```bash
# Every 10 minutes (default)
./jotmap discover --project <GCP_PROJECT_ID> --watch

# Every 5 minutes
./jotmap discover --project <GCP_PROJECT_ID> --watch --interval 5m

# Every 30 seconds
./jotmap discover --project <GCP_PROJECT_ID> --watch --interval 30s
```

This queries GCP APIs and writes topology JSON to `ui/public/data/`.

### Run the UI

```bash
cd ui
npm install
npm run dev
```

## Project Structure

```
cmd/           # CLI commands (discover)
pkg/auth/      # GCP authentication
pkg/discovery/ # Resource discovery and relationship resolution
ui/            # Frontend
```
