package server

import (
	"encoding/json"
	"fmt"
	"net/http"
	"sync"
	"time"
)

// maxLogLines caps how many recent discovery log lines are retained per
// project in memory, so reopening the panel (or a watch-mode run with no
// attached browser tab) still has recent output to show.
const maxLogLines = 500

type logLine struct {
	ProjectID string `json:"project_id"`
	Text      string `json:"text"`
	Time      string `json:"time"`
}

// discoverLog buffers recent discovery output per project and fans it out
// to any subscribers (SSE connections) currently tailing it live. It is the
// single pipe both manual (`/api/discover/stream`) and watch-mode discovery
// runs write through, so the panel sees the same output either way.
type discoverLog struct {
	mu          sync.Mutex
	lines       map[string][]logLine       // projectID -> ring buffer, oldest first
	subscribers map[string]map[chan logLine]struct{} // projectID -> subscriber set
}

func newDiscoverLog() *discoverLog {
	return &discoverLog{
		lines:       make(map[string][]logLine),
		subscribers: make(map[string]map[chan logLine]struct{}),
	}
}

// projectWriter returns an io.Writer-compatible logger scoped to projectID;
// each Write call is treated as one line of progress output.
func (l *discoverLog) projectWriter(projectID string) *projectLogWriter {
	return &projectLogWriter{log: l, projectID: projectID}
}

func (l *discoverLog) append(projectID, text string) {
	line := logLine{ProjectID: projectID, Text: text, Time: time.Now().Format(time.RFC3339Nano)}

	l.mu.Lock()
	buf := append(l.lines[projectID], line)
	if len(buf) > maxLogLines {
		buf = buf[len(buf)-maxLogLines:]
	}
	l.lines[projectID] = buf
	subs := make([]chan logLine, 0, len(l.subscribers[projectID]))
	for ch := range l.subscribers[projectID] {
		subs = append(subs, ch)
	}
	l.mu.Unlock()

	for _, ch := range subs {
		select {
		case ch <- line:
		default: // slow subscriber; drop rather than block discovery
		}
	}
}

// subscribe registers ch to receive future lines for projectID and returns
// the currently buffered backlog so a newly (re)opened panel can catch up,
// including output produced by a watch-mode run with no attached viewer.
func (l *discoverLog) subscribe(projectID string, ch chan logLine) []logLine {
	l.mu.Lock()
	defer l.mu.Unlock()

	if l.subscribers[projectID] == nil {
		l.subscribers[projectID] = make(map[chan logLine]struct{})
	}
	l.subscribers[projectID][ch] = struct{}{}

	backlog := make([]logLine, len(l.lines[projectID]))
	copy(backlog, l.lines[projectID])
	return backlog
}

func (l *discoverLog) unsubscribe(projectID string, ch chan logLine) {
	l.mu.Lock()
	defer l.mu.Unlock()
	delete(l.subscribers[projectID], ch)
}

// projectLogWriter adapts discoverLog to io.Writer so it can be assigned to
// discovery.GCPDiscovery.Progress.
type projectLogWriter struct {
	log       *discoverLog
	projectID string
}

func (w *projectLogWriter) Write(p []byte) (int, error) {
	w.log.append(w.projectID, string(p))
	return len(p), nil
}

func (s *Server) handleDiscoverLogStream(w http.ResponseWriter, r *http.Request) {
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

	ch := make(chan logLine, 64)
	backlog := s.discoverLog.subscribe(projectID, ch)
	defer s.discoverLog.unsubscribe(projectID, ch)

	for _, line := range backlog {
		writeLogLineEvent(w, line)
	}
	flusher.Flush()

	for {
		select {
		case line := <-ch:
			writeLogLineEvent(w, line)
			flusher.Flush()
		case <-r.Context().Done():
			return
		}
	}
}

func writeLogLineEvent(w http.ResponseWriter, line logLine) {
	data, _ := json.Marshal(line)
	fmt.Fprintf(w, "event: line\ndata: %s\n\n", data)
}
