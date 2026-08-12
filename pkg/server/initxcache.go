package server

import (
	"encoding/json"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"jotmap/pkg/initx"
)

// initxDataDir holds the parsed topology for each loaded initx config, so the
// result is inspectable on disk the way discovered GCP topologies are.
const initxDataDir = "ui/public/data/initx"

// initxCacheEntry is one parsed config, tagged with the source file state it
// was parsed from.
type initxCacheEntry struct {
	topology *initx.InitxTopology
	modTime  time.Time
	size     int64
}

// initxCache memoizes parsed initx topologies. The UI polls every few seconds
// and a full parse re-reads the host config, rescans the apps directory and
// re-resolves every registry — work worth doing when the file changes, and
// pure waste when it has not.
type initxCache struct {
	mu      sync.Mutex
	entries map[string]initxCacheEntry // config path -> parsed result
}

func newInitxCache() *initxCache {
	return &initxCache{entries: make(map[string]initxCacheEntry)}
}

// get returns the cached parse for path if the file is unchanged since it was
// produced. Change is detected by mtime and size together, since a same-size
// edit within the mtime resolution would otherwise slip through.
func (c *initxCache) get(path string, info os.FileInfo) (*initx.InitxTopology, bool) {
	c.mu.Lock()
	defer c.mu.Unlock()
	entry, ok := c.entries[path]
	if !ok || !entry.modTime.Equal(info.ModTime()) || entry.size != info.Size() {
		return nil, false
	}
	return entry.topology, true
}

func (c *initxCache) put(path string, info os.FileInfo, topology *initx.InitxTopology) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.entries[path] = initxCacheEntry{topology: topology, modTime: info.ModTime(), size: info.Size()}
}

// forget drops the cached parse for path, so a config that was deleted or
// replaced is not served from memory afterwards.
func (c *initxCache) forget(path string) {
	c.mu.Lock()
	defer c.mu.Unlock()
	delete(c.entries, path)
}

// initxTopologyFileName maps a config name to its on-disk parsed topology.
// Names come from user input, so anything that could escape the directory or
// collide with a path separator is replaced.
func initxTopologyFileName(name string) string {
	safe := strings.Map(func(r rune) rune {
		switch {
		case r >= 'a' && r <= 'z', r >= 'A' && r <= 'Z', r >= '0' && r <= '9':
			return r
		case r == '-', r == '_', r == '.':
			return r
		default:
			return '-'
		}
	}, name)
	safe = strings.Trim(safe, ".-")
	if safe == "" {
		safe = "config"
	}
	return filepath.Join(initxDataDir, safe+".json")
}

// saveInitxTopology writes the parsed topology so it can be inspected on disk
// alongside the discovered GCP topologies. Best-effort: a failure here must
// not fail the request that produced the data.
func saveInitxTopology(name string, topology *initx.InitxTopology) {
	if name == "" {
		return
	}
	if err := os.MkdirAll(initxDataDir, 0755); err != nil {
		fmt.Fprintf(os.Stderr, "warning: failed to create %s: %v\n", initxDataDir, err)
		return
	}
	data, err := json.MarshalIndent(topology, "", "  ")
	if err != nil {
		fmt.Fprintf(os.Stderr, "warning: failed to marshal initx topology: %v\n", err)
		return
	}
	path := initxTopologyFileName(name)
	if err := os.WriteFile(path, data, 0644); err != nil {
		fmt.Fprintf(os.Stderr, "warning: failed to write %s: %v\n", path, err)
	}
}

// removeInitxTopology deletes the persisted topology for a config that is no
// longer saved.
func removeInitxTopology(name string) {
	if name == "" {
		return
	}
	os.Remove(initxTopologyFileName(name))
}

// parseInitxTopology returns the topology for a config, parsing it only when
// the file has changed since the last parse. progress receives the parser's
// step-by-step output; pass io.Discard to keep a polled read quiet.
func (s *Server) parseInitxTopology(path, appsDir, includesDir, name string, progress io.Writer) (*initx.InitxTopology, error) {
	info, err := os.Stat(path)
	if err != nil {
		return nil, err
	}
	if cached, ok := s.initxCache.get(path, info); ok {
		return cached, nil
	}

	resolver := initx.NewResolver(appsDir, includesDir)
	d := initx.New(path, resolver)
	d.Progress = progress
	topology, err := d.ParseAll()
	if err != nil {
		return nil, err
	}

	s.initxCache.put(path, info, topology)
	saveInitxTopology(name, topology)
	return topology, nil
}
