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

// historyDir stores a bounded number of past discovery snapshots per
// project so the UI can let users browse recent discoveries over time.
const historyDir = "ui/public/data/history"

// maxHistoryPerProject caps how many past discoveries are retained per
// project, both in memory and on disk.
const maxHistoryPerProject = 10

// historyEntry is one retained discovery snapshot.
type historyEntry struct {
	ID           string              `json:"id"` // topology.DiscoveredAt in RFC3339Nano, unique per discovery
	ProjectID    string              `json:"project_id"`
	DiscoveredAt time.Time           `json:"discovered_at"`
	Topology     *discovery.Topology `json:"-"`
}

type historySummary struct {
	ID           string `json:"id"`
	ProjectID    string `json:"project_id"`
	DiscoveredAt string `json:"discovered_at"`
}

type Server struct {
	mu          sync.RWMutex
	topology    *discovery.Topology
	uiFS        fs.FS // embedded or live UI file system
	discoverLog *discoverLog

	initxMu          sync.RWMutex
	initxPath        string // path to initx.yml for correlation and topology discovery
	initxAppsDir     string // directory containing registry/app config files
	initxIncludesDir string // directory containing git://apps/ include files

	historyMu sync.Mutex
	history   map[string][]historyEntry // projectID -> entries, oldest first, capped at maxHistoryPerProject

	watchMu       sync.Mutex
	watching      bool
	watchProject  string
	watchInterval time.Duration
	watchNextRun  time.Time
	watchLastRun  time.Time
	watchRunCount int
	watchLastErr  string
	watchStop     chan struct{}
}

func New(initxPath string, uiFS fs.FS) *Server {
	s := &Server{
		initxPath:        initxPath,
		initxAppsDir:     ".",
		initxIncludesDir: ".",
		uiFS:             uiFS,
		history:          make(map[string][]historyEntry),
		discoverLog:      newDiscoverLog(),
	}
	s.loadLatestCache()
	s.loadHistoryFromDisk()
	return s
}

// initxConfig returns the currently configured initx.yml path and resolver
// directories, safe for concurrent use.
func (s *Server) initxConfig() (path, appsDir, includesDir string) {
	s.initxMu.RLock()
	defer s.initxMu.RUnlock()
	return s.initxPath, s.initxAppsDir, s.initxIncludesDir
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

// historyFileName builds the on-disk name for a history snapshot. The
// discovery timestamp is embedded so files sort chronologically and double
// as the entry's unique ID.
func historyFileName(projectID string, discoveredAt time.Time) string {
	return filepath.Join(historyDir, fmt.Sprintf("%s_%s.json", projectID, discoveredAt.Format("20060102T150405.000000000Z0700")))
}

// loadHistoryFromDisk repopulates in-memory history from historyDir so
// recent discoveries remain browsable across a server restart.
func (s *Server) loadHistoryFromDisk() {
	matches, err := filepath.Glob(filepath.Join(historyDir, "*.json"))
	if err != nil || len(matches) == 0 {
		return
	}
	sort.Strings(matches) // filenames embed timestamps, so lexical sort is chronological

	s.historyMu.Lock()
	defer s.historyMu.Unlock()

	for _, path := range matches {
		data, err := os.ReadFile(path)
		if err != nil {
			continue
		}
		var topology discovery.Topology
		if err := json.Unmarshal(data, &topology); err != nil {
			continue
		}
		entry := historyEntry{
			ID:           topology.DiscoveredAt.Format(time.RFC3339Nano),
			ProjectID:    topology.ProjectID,
			DiscoveredAt: topology.DiscoveredAt,
			Topology:     &topology,
		}
		entries := s.history[entry.ProjectID]
		entries = append(entries, entry)
		if len(entries) > maxHistoryPerProject {
			evicted := entries[:len(entries)-maxHistoryPerProject]
			entries = entries[len(entries)-maxHistoryPerProject:]
			for _, ev := range evicted {
				os.Remove(historyFileName(ev.ProjectID, ev.DiscoveredAt))
			}
		}
		s.history[entry.ProjectID] = entries
	}
}

// addHistory records a new discovery snapshot for projectID, persists it to
// disk, and evicts the oldest entry once more than maxHistoryPerProject are
// retained. Returns the new entry's ID.
func (s *Server) addHistory(topology *discovery.Topology) string {
	entry := historyEntry{
		ID:           topology.DiscoveredAt.Format(time.RFC3339Nano),
		ProjectID:    topology.ProjectID,
		DiscoveredAt: topology.DiscoveredAt,
		Topology:     topology,
	}

	if err := os.MkdirAll(historyDir, 0755); err != nil {
		fmt.Fprintf(os.Stderr, "warning: failed to create %s: %v\n", historyDir, err)
	} else if data, err := json.MarshalIndent(topology, "", "  "); err == nil {
		if err := os.WriteFile(historyFileName(entry.ProjectID, entry.DiscoveredAt), data, 0644); err != nil {
			fmt.Fprintf(os.Stderr, "warning: failed to write history snapshot: %v\n", err)
		}
	}

	s.historyMu.Lock()
	defer s.historyMu.Unlock()

	entries := append(s.history[entry.ProjectID], entry)
	if len(entries) > maxHistoryPerProject {
		evicted := entries[0]
		entries = entries[1:]
		os.Remove(historyFileName(evicted.ProjectID, evicted.DiscoveredAt))
	}
	s.history[entry.ProjectID] = entries

	return entry.ID
}

// historyList returns lightweight summaries of retained discoveries, most
// recent first. An empty projectID means "every project", which lets the UI
// browse snapshots across projects rather than only the last-discovered one.
func (s *Server) historyList(projectID string) []historySummary {
	s.historyMu.Lock()
	defer s.historyMu.Unlock()

	var collected []historyEntry
	if projectID != "" {
		collected = append(collected, s.history[projectID]...)
	} else {
		for _, entries := range s.history {
			collected = append(collected, entries...)
		}
	}

	// Newest first. Across projects the per-project slices interleave, so
	// sort explicitly rather than relying on each slice's own ordering.
	sort.Slice(collected, func(i, j int) bool {
		return collected[i].DiscoveredAt.After(collected[j].DiscoveredAt)
	})

	summaries := make([]historySummary, 0, len(collected))
	for _, e := range collected {
		summaries = append(summaries, historySummary{
			ID:           e.ID,
			ProjectID:    e.ProjectID,
			DiscoveredAt: e.DiscoveredAt.Format(time.RFC3339),
		})
	}
	return summaries
}

// historyProjects lists every project with retained snapshots, alphabetically.
func (s *Server) historyProjects() []string {
	s.historyMu.Lock()
	defer s.historyMu.Unlock()

	projects := make([]string, 0, len(s.history))
	for projectID, entries := range s.history {
		if len(entries) > 0 {
			projects = append(projects, projectID)
		}
	}
	sort.Strings(projects)
	return projects
}

// historyGet finds a retained topology snapshot by entry ID. An empty
// projectID searches every project, so the UI can load a snapshot chosen
// from a cross-project listing without tracking which project it came from.
func (s *Server) historyGet(projectID, id string) *discovery.Topology {
	s.historyMu.Lock()
	defer s.historyMu.Unlock()

	if projectID != "" {
		for _, e := range s.history[projectID] {
			if e.ID == id {
				return e.Topology
			}
		}
		return nil
	}

	for _, entries := range s.history {
		for _, e := range entries {
			if e.ID == id {
				return e.Topology
			}
		}
	}
	return nil
}

func (s *Server) Handler() http.Handler {
	mux := http.NewServeMux()

	mux.HandleFunc("GET /api/auth/status", s.handleAuthStatus)
	mux.HandleFunc("GET /api/auth/login/stream", s.handleAuthLoginStream)
	mux.HandleFunc("POST /api/auth/revoke", s.handleAuthRevoke)
	mux.HandleFunc("POST /api/discover", s.handleDiscover)
	mux.HandleFunc("GET /api/discover/stream", s.handleDiscoverStream)
	mux.HandleFunc("GET /api/discover/log/stream", s.handleDiscoverLogStream)
	mux.HandleFunc("GET /api/topology", s.handleTopology)
	mux.HandleFunc("GET /api/initx/status", s.handleInitxStatus)
	mux.HandleFunc("POST /api/initx/configure", s.handleInitxConfigure)
	mux.HandleFunc("GET /api/initx/topology", s.handleInitxTopology)
	mux.HandleFunc("GET /api/topology/projects", s.handleTopologyProjects)
	mux.HandleFunc("GET /api/topology/history", s.handleTopologyHistoryList)
	mux.HandleFunc("GET /api/topology/history/{id}", s.handleTopologyHistoryGet)
	mux.HandleFunc("POST /api/watch/start", s.handleWatchStart)
	mux.HandleFunc("POST /api/watch/stop", s.handleWatchStop)
	mux.HandleFunc("GET /api/watch/status", s.handleWatchStatus)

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

	topology, err := s.runDiscovery(req.ProjectID)
	if err != nil {
		http.Error(w, fmt.Sprintf(`{"error":"%v"}`, err), http.StatusInternalServerError)
		return
	}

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

// handleTopologyHistoryList returns retained snapshots. project_id is
// optional: omitting it lists snapshots across every known project.
func (s *Server) handleTopologyHistoryList(w http.ResponseWriter, r *http.Request) {
	projectID := r.URL.Query().Get("project_id")

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(s.historyList(projectID))
}

// handleTopologyProjects lists every project that has retained snapshots, so
// the UI can offer them independently of whichever project is loaded now.
func (s *Server) handleTopologyProjects(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(s.historyProjects())
}

func (s *Server) handleTopologyHistoryGet(w http.ResponseWriter, r *http.Request) {
	projectID := r.URL.Query().Get("project_id")
	id := r.PathValue("id")
	if id == "" {
		http.Error(w, `{"error":"id is required"}`, http.StatusBadRequest)
		return
	}

	topology := s.historyGet(projectID, id)
	if topology == nil {
		http.Error(w, `{"error":"history entry not found"}`, http.StatusNotFound)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(topology)
}

type initxStatusResponse struct {
	Configured  bool   `json:"configured"`
	Path        string `json:"path,omitempty"`
	AppsDir     string `json:"apps_dir,omitempty"`
	IncludesDir string `json:"includes_dir,omitempty"`
}

func (s *Server) handleInitxStatus(w http.ResponseWriter, r *http.Request) {
	path, appsDir, includesDir := s.initxConfig()
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(initxStatusResponse{
		Configured:  path != "",
		Path:        path,
		AppsDir:     appsDir,
		IncludesDir: includesDir,
	})
}

type initxConfigureRequest struct {
	Path        string `json:"path"`
	AppsDir     string `json:"apps_dir"`
	IncludesDir string `json:"includes_dir"`
}

func (s *Server) handleInitxConfigure(w http.ResponseWriter, r *http.Request) {
	var req initxConfigureRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || req.Path == "" {
		http.Error(w, `{"error":"path is required"}`, http.StatusBadRequest)
		return
	}
	if info, err := os.Stat(req.Path); err != nil {
		http.Error(w, fmt.Sprintf(`{"error":"cannot read %s: %v"}`, req.Path, err), http.StatusBadRequest)
		return
	} else if info.IsDir() {
		http.Error(w, fmt.Sprintf(`{"error":"%s is a directory, expected a host config YAML file"}`, req.Path), http.StatusBadRequest)
		return
	}
	if _, err := initx.ParseHostConfig(req.Path); err != nil {
		http.Error(w, fmt.Sprintf(`{"error":"invalid host config: %v"}`, err), http.StatusBadRequest)
		return
	}
	appsDir := req.AppsDir
	if appsDir == "" {
		appsDir = "."
	}
	includesDir := req.IncludesDir
	if includesDir == "" {
		includesDir = "."
	}

	s.initxMu.Lock()
	s.initxPath = req.Path
	s.initxAppsDir = appsDir
	s.initxIncludesDir = includesDir
	s.initxMu.Unlock()

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(initxStatusResponse{
		Configured:  true,
		Path:        req.Path,
		AppsDir:     appsDir,
		IncludesDir: includesDir,
	})
}

func (s *Server) handleInitxTopology(w http.ResponseWriter, r *http.Request) {
	path, appsDir, includesDir := s.initxConfig()
	if path == "" {
		http.Error(w, `{"error":"no initx config path set, POST /api/initx/configure first"}`, http.StatusNotFound)
		return
	}

	resolver := initx.NewResolver(appsDir, includesDir)
	topology, err := initx.New(path, resolver).ParseAll()
	if err != nil {
		http.Error(w, fmt.Sprintf(`{"error":"failed to parse initx config: %v"}`, err), http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(topology)
}

// handleDiscoverStream runs one discovery pass and reports only completion
// or failure over SSE; step-by-step progress is tailed separately by the
// panel via /api/discover/log/stream, which also covers watch-mode runs
// with no attached browser tab.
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

	topology, err := s.runDiscovery(projectID)
	if err != nil {
		fmt.Fprintf(w, "event: error\ndata: %v\n\n", err)
		flusher.Flush()
		return
	}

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

// runDiscovery performs one discovery pass for projectID, applying initx
// correlation and updating/caching the server's topology. It is shared by
// the one-shot discover handlers and the watch-mode ticker.
func (s *Server) runDiscovery(projectID string) (*discovery.Topology, error) {
	d := discovery.New(projectID)
	d.Progress = s.discoverLog.projectWriter(projectID)
	topology, err := d.DiscoverAll()
	if err != nil {
		s.discoverLog.append(projectID, fmt.Sprintf("Error: %v", err))
		return nil, err
	}

	if initxPath, _, _ := s.initxConfig(); initxPath != "" {
		rules, err := initx.ParseRules(initxPath)
		if err == nil {
			correlate.Correlate(topology, rules)
			s.discoverLog.append(projectID, fmt.Sprintf("\nCorrelated %d instances with %d initx rules", len(topology.Instances), len(rules)))
		}
	}

	s.discoverLog.append(projectID, fmt.Sprintf(
		"\nSummary:\n  Load Balancers:   %d\n  Backend Services: %d\n  Instance Groups:  %d\n  VM Instances:     %d\n  Health Checks:    %d\n  Firewalls:        %d",
		len(topology.LoadBalancers),
		len(topology.BackendServices),
		len(topology.InstanceGroups),
		len(topology.Instances),
		len(topology.HealthChecks),
		len(topology.Firewalls),
	))

	s.mu.Lock()
	s.topology = topology
	s.mu.Unlock()
	s.saveCache(topology)
	s.addHistory(topology)

	return topology, nil
}

type watchRequest struct {
	ProjectID      string `json:"project_id"`
	IntervalSecond int    `json:"interval_seconds"`
}

type watchStatusResponse struct {
	Watching        bool   `json:"watching"`
	ProjectID       string `json:"project_id,omitempty"`
	IntervalSeconds int    `json:"interval_seconds,omitempty"`
	NextRun         string `json:"next_run,omitempty"`
	LastRun         string `json:"last_run,omitempty"`
	RunCount        int    `json:"run_count"`
	LastError       string `json:"last_error,omitempty"`
}

func (s *Server) handleWatchStart(w http.ResponseWriter, r *http.Request) {
	var req watchRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || req.ProjectID == "" {
		http.Error(w, `{"error":"project_id is required"}`, http.StatusBadRequest)
		return
	}
	interval := time.Duration(req.IntervalSecond) * time.Second
	if interval < 30*time.Second {
		interval = 5 * time.Minute
	}

	if err := auth.Check(); err != nil {
		http.Error(w, fmt.Sprintf(`{"error":"gcp auth failed: %v"}`, err), http.StatusUnauthorized)
		return
	}

	s.watchMu.Lock()
	if s.watching {
		close(s.watchStop)
	}
	stop := make(chan struct{})
	s.watching = true
	s.watchProject = req.ProjectID
	s.watchInterval = interval
	s.watchNextRun = time.Now().Add(interval)
	s.watchLastRun = time.Time{}
	s.watchRunCount = 0
	s.watchLastErr = ""
	s.watchStop = stop
	s.watchMu.Unlock()

	go s.watchLoop(req.ProjectID, interval, stop)

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(s.watchStatus())
}

func (s *Server) watchLoop(projectID string, interval time.Duration, stop chan struct{}) {
	ticker := time.NewTicker(interval)
	defer ticker.Stop()

	for {
		select {
		case <-ticker.C:
			s.discoverLog.append(projectID, fmt.Sprintf("\n=== Watch mode: scheduled discovery at %s ===", time.Now().Format(time.RFC3339)))
			_, err := s.runDiscovery(projectID)
			s.watchMu.Lock()
			if err != nil {
				s.watchLastErr = err.Error()
			} else {
				s.watchLastErr = ""
				s.watchLastRun = time.Now()
				s.watchRunCount++
			}
			s.watchNextRun = time.Now().Add(interval)
			s.watchMu.Unlock()
		case <-stop:
			return
		}
	}
}

func (s *Server) handleWatchStop(w http.ResponseWriter, r *http.Request) {
	s.watchMu.Lock()
	if s.watching {
		close(s.watchStop)
		s.watching = false
	}
	s.watchMu.Unlock()

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(s.watchStatus())
}

func (s *Server) handleWatchStatus(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(s.watchStatus())
}

func (s *Server) watchStatus() watchStatusResponse {
	s.watchMu.Lock()
	defer s.watchMu.Unlock()
	if !s.watching {
		return watchStatusResponse{Watching: false}
	}
	resp := watchStatusResponse{
		Watching:        true,
		ProjectID:       s.watchProject,
		IntervalSeconds: int(s.watchInterval / time.Second),
		NextRun:         s.watchNextRun.Format(time.RFC3339),
		RunCount:        s.watchRunCount,
		LastError:       s.watchLastErr,
	}
	if !s.watchLastRun.IsZero() {
		resp.LastRun = s.watchLastRun.Format(time.RFC3339)
	}
	return resp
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
