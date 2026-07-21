package server

import (
	"encoding/json"
	"fmt"
	"io/fs"
	"net/http"
	"os"
	"path/filepath"
	"sort"
	"sync"
	"time"

	"jotmap/pkg/auth"
	"jotmap/pkg/correlate"
	"jotmap/pkg/discovery"
	"jotmap/pkg/initx"
)

// dataDir is where discovered topology JSON is persisted, matching the
// location the CLI's `jotmap discover` command has always written to.
const dataDir = "ui/public/data"

type Server struct {
	mu        sync.RWMutex
	topology  *discovery.Topology
	initxPath string // optional path to initx.yml for correlation
	uiFS      fs.FS  // embedded or live UI file system
}

func New(initxPath string, uiFS fs.FS) *Server {
	s := &Server{initxPath: initxPath, uiFS: uiFS}
	s.loadLatestCache()
	return s
}

// loadLatestCache looks in dataDir for the most recently modified
// topology_*.json file (written either by the CLI or a prior server run)
// and loads it so the UI has data immediately after a restart.
func (s *Server) loadLatestCache() {
	matches, err := filepath.Glob(filepath.Join(dataDir, "topology_*.json"))
	if err != nil || len(matches) == 0 {
		return
	}

	sort.Slice(matches, func(i, j int) bool {
		fi, errI := os.Stat(matches[i])
		fj, errJ := os.Stat(matches[j])
		if errI != nil || errJ != nil {
			return false
		}
		return fi.ModTime().After(fj.ModTime())
	})
	latest := matches[0]

	data, err := os.ReadFile(latest)
	if err != nil {
		return
	}
	var topology discovery.Topology
	if err := json.Unmarshal(data, &topology); err != nil {
		fmt.Fprintf(os.Stderr, "warning: failed to parse cached topology at %s: %v\n", latest, err)
		return
	}
	s.topology = &topology
	fmt.Printf("Loaded cached topology from %s (project %q, discovered %s)\n", latest, topology.ProjectID, topology.DiscoveredAt.Format(time.RFC3339))
}

// saveCache persists the topology to dataDir so it survives a restart.
func (s *Server) saveCache(topology *discovery.Topology) {
	if err := os.MkdirAll(dataDir, 0755); err != nil {
		fmt.Fprintf(os.Stderr, "warning: failed to create %s: %v\n", dataDir, err)
		return
	}
	data, err := json.MarshalIndent(topology, "", "  ")
	if err != nil {
		fmt.Fprintf(os.Stderr, "warning: failed to marshal topology for cache: %v\n", err)
		return
	}
	path := filepath.Join(dataDir, fmt.Sprintf("topology_%s.json", topology.ProjectID))
	if err := os.WriteFile(path, data, 0644); err != nil {
		fmt.Fprintf(os.Stderr, "warning: failed to write topology cache to %s: %v\n", path, err)
	}
}

func (s *Server) Handler() http.Handler {
	mux := http.NewServeMux()

	mux.HandleFunc("GET /api/auth/status", s.handleAuthStatus)
	mux.HandleFunc("GET /api/auth/login/stream", s.handleAuthLoginStream)
	mux.HandleFunc("POST /api/auth/revoke", s.handleAuthRevoke)
	mux.HandleFunc("POST /api/discover", s.handleDiscover)
	mux.HandleFunc("GET /api/discover/stream", s.handleDiscoverStream)
	mux.HandleFunc("GET /api/topology", s.handleTopology)

	fileServer := http.FileServer(http.FS(s.uiFS))
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		// Fall back to index.html for SPA client-side routing
		path := r.URL.Path
		if path == "/" || path == "" {
			fileServer.ServeHTTP(w, r)
			return
		}
		_, err := fs.Stat(s.uiFS, path[1:])
		if err != nil {
			r2 := *r
			r2.URL.Path = "/"
			fileServer.ServeHTTP(w, &r2)
			return
		}
		fileServer.ServeHTTP(w, r)
	})

	return mux
}

type discoverRequest struct {
	ProjectID string `json:"project_id"`
}

type discoverResponse struct {
	ProjectID    string    `json:"project_id"`
	DiscoveredAt time.Time `json:"discovered_at"`
	Summary      struct {
		LoadBalancers   int `json:"load_balancers"`
		BackendServices int `json:"backend_services"`
		InstanceGroups  int `json:"instance_groups"`
		Instances       int `json:"instances"`
		HealthChecks    int `json:"health_checks"`
	} `json:"summary"`
}

func (s *Server) handleDiscover(w http.ResponseWriter, r *http.Request) {
	var req discoverRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || req.ProjectID == "" {
		http.Error(w, `{"error":"project_id is required"}`, http.StatusBadRequest)
		return
	}

	if err := auth.Check(); err != nil {
		http.Error(w, fmt.Sprintf(`{"error":"gcp auth failed: %v"}`, err), http.StatusUnauthorized)
		return
	}

	d := discovery.New(req.ProjectID)
	topology, err := d.DiscoverAll()
	if err != nil {
		http.Error(w, fmt.Sprintf(`{"error":"%v"}`, err), http.StatusInternalServerError)
		return
	}

	if s.initxPath != "" {
		rules, err := initx.ParseRules(s.initxPath)
		if err == nil {
			correlate.Correlate(topology, rules)
		}
	}

	s.mu.Lock()
	s.topology = topology
	s.mu.Unlock()
	s.saveCache(topology)

	resp := discoverResponse{
		ProjectID:    topology.ProjectID,
		DiscoveredAt: topology.DiscoveredAt,
	}
	resp.Summary.LoadBalancers = len(topology.LoadBalancers)
	resp.Summary.BackendServices = len(topology.BackendServices)
	resp.Summary.InstanceGroups = len(topology.InstanceGroups)
	resp.Summary.Instances = len(topology.Instances)
	resp.Summary.HealthChecks = len(topology.HealthChecks)

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(resp)
}

func (s *Server) handleTopology(w http.ResponseWriter, r *http.Request) {
	s.mu.RLock()
	topology := s.topology
	s.mu.RUnlock()

	if topology == nil {
		http.Error(w, `{"error":"no topology available, run /api/discover first"}`, http.StatusNotFound)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(topology)
}

func (s *Server) handleDiscoverStream(w http.ResponseWriter, r *http.Request) {
	projectID := r.URL.Query().Get("project_id")
	if projectID == "" {
		http.Error(w, `{"error":"project_id query param required"}`, http.StatusBadRequest)
		return
	}

	w.Header().Set("Content-Type", "text/event-stream")
	w.Header().Set("Cache-Control", "no-cache")
	w.Header().Set("Connection", "keep-alive")
	flusher, ok := w.(http.Flusher)
	if !ok {
		http.Error(w, "streaming not supported", http.StatusInternalServerError)
		return
	}

	if err := auth.Check(); err != nil {
		fmt.Fprintf(w, "event: error\ndata: gcp auth failed: %v\n\n", err)
		flusher.Flush()
		return
	}

	pw := &sseWriter{w: w, flusher: flusher}
	d := discovery.New(projectID)
	d.Progress = pw

	topology, err := d.DiscoverAll()
	if err != nil {
		fmt.Fprintf(w, "event: error\ndata: %v\n\n", err)
		flusher.Flush()
		return
	}

	if s.initxPath != "" {
		rules, err := initx.ParseRules(s.initxPath)
		if err == nil {
			correlate.Correlate(topology, rules)
		}
	}

	s.mu.Lock()
	s.topology = topology
	s.mu.Unlock()
	s.saveCache(topology)

	data, _ := json.Marshal(map[string]interface{}{
		"project_id":    topology.ProjectID,
		"discovered_at": topology.DiscoveredAt,
		"summary": map[string]int{
			"load_balancers":   len(topology.LoadBalancers),
			"backend_services": len(topology.BackendServices),
			"instance_groups":  len(topology.InstanceGroups),
			"instances":        len(topology.Instances),
			"health_checks":    len(topology.HealthChecks),
		},
	})
	fmt.Fprintf(w, "event: done\ndata: %s\n\n", data)
	flusher.Flush()
}

func (s *Server) handleAuthStatus(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	gcloudPresent := auth.GcloudAvailable()
	account := auth.ActiveAccount()
	if err := auth.Check(); err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"ok":             false,
			"error":          err.Error(),
			"gcloud_present": gcloudPresent,
			"account":        account,
		})
		return
	}
	json.NewEncoder(w).Encode(map[string]interface{}{
		"ok":             true,
		"gcloud_present": gcloudPresent,
		"account":        account,
	})
}

func (s *Server) handleAuthRevoke(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	if err := auth.Revoke(); err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]interface{}{"error": err.Error()})
		return
	}
	json.NewEncoder(w).Encode(map[string]interface{}{"ok": true})
}

func (s *Server) handleAuthLoginStream(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "text/event-stream")
	w.Header().Set("Cache-Control", "no-cache")
	w.Header().Set("Connection", "keep-alive")
	flusher, ok := w.(http.Flusher)
	if !ok {
		http.Error(w, "streaming not supported", http.StatusInternalServerError)
		return
	}

	pw := &sseWriter{w: w, flusher: flusher}
	if err := auth.LoginStream(pw); err != nil {
		fmt.Fprintf(w, "event: error\ndata: %v\n\n", err)
		flusher.Flush()
		return
	}
	fmt.Fprintf(w, "event: done\ndata: authenticated\n\n")
	flusher.Flush()
}

// sseWriter wraps an http.ResponseWriter to emit each write as an SSE data line.
type sseWriter struct {
	w       http.ResponseWriter
	flusher http.Flusher
}

func (sw *sseWriter) Write(p []byte) (int, error) {
	fmt.Fprintf(sw.w, "data: %s\n\n", p)
	sw.flusher.Flush()
	return len(p), nil
}
