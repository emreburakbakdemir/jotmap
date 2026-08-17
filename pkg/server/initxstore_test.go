package server

import (
	"bytes"
	"encoding/json"
	"io"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
	"time"

	"jotmap/pkg/discovery"
	"jotmap/pkg/initx"
)

const sampleHostConfig = `
- hostname: "rds-dev-*"
  registry: rds.conf
  supervisor:
    - nginx
    - rm:dnsx
- hostname: "*"
  continue: true
  run:
    - /bin/bash setup.sh
`

// newTestServer returns a server whose store and uploads live under t.TempDir,
// so tests never touch the repo working directory.
func newTestServer(t *testing.T) (*Server, string) {
	t.Helper()
	dir := t.TempDir()
	storePath := filepath.Join(dir, "jotmap.yml")
	return New("", storePath, os.DirFS(dir)), dir
}

func writeConfig(t *testing.T, dir, name, body string) string {
	t.Helper()
	path := filepath.Join(dir, name)
	if err := os.WriteFile(path, []byte(body), 0644); err != nil {
		t.Fatalf("write %s: %v", name, err)
	}
	return path
}

func TestInitxStoreRoundTrip(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "jotmap.yml")

	// A missing file is the normal first-run state, not an error, and Entries
	// must be non-nil so it marshals as [] rather than null.
	store, err := loadInitxStore(path)
	if err != nil {
		t.Fatalf("load missing: %v", err)
	}
	if store.Entries == nil {
		t.Fatal("Entries is nil; would marshal as null and break the UI")
	}
	if data, _ := json.Marshal(store); !bytes.Contains(data, []byte(`"entries":[]`)) {
		t.Fatalf("empty store marshalled as %s, want entries:[]", data)
	}

	store.AutoCorrelate = true
	store.Entries = upsertSavedInitx(store.Entries, SavedInitx{Name: "a", Path: "/x"})
	store.Entries = upsertSavedInitx(store.Entries, SavedInitx{Name: "b", Path: "/y"})
	// A read-only seed comes from the --correlate flag and must never be
	// written into the user's index file.
	store.Entries = upsertSavedInitx(store.Entries, SavedInitx{Name: correlateSeedName, Path: "/z", ReadOnly: true})
	if err := saveInitxStore(path, store); err != nil {
		t.Fatalf("save: %v", err)
	}

	reloaded, err := loadInitxStore(path)
	if err != nil {
		t.Fatalf("reload: %v", err)
	}
	if !reloaded.AutoCorrelate {
		t.Error("AutoCorrelate did not survive the round trip")
	}
	if len(reloaded.Entries) != 2 {
		t.Fatalf("got %d entries, want 2 (seed should not persist)", len(reloaded.Entries))
	}
	if findSavedInitx(reloaded.Entries, correlateSeedName) != nil {
		t.Error("--correlate seed was persisted to disk")
	}

	// Upsert replaces by name rather than appending a duplicate.
	reloaded.Entries = upsertSavedInitx(reloaded.Entries, SavedInitx{Name: "a", Path: "/updated"})
	if len(reloaded.Entries) != 2 {
		t.Fatalf("upsert grew the list to %d", len(reloaded.Entries))
	}
	if got := findSavedInitx(reloaded.Entries, "a"); got.Path != "/updated" {
		t.Errorf("upsert kept stale path %q", got.Path)
	}

	remaining, ok := deleteSavedInitx(reloaded.Entries, "a")
	if !ok || len(remaining) != 1 || remaining[0].Name != "b" {
		t.Fatalf("delete produced %+v (ok=%v)", remaining, ok)
	}
	if _, ok := deleteSavedInitx(remaining, "missing"); ok {
		t.Error("deleting an absent entry reported success")
	}
}

func TestSavedConfigEndpoints(t *testing.T) {
	srv, dir := newTestServer(t)
	h := srv.Handler()
	cfg := writeConfig(t, dir, "initx.yml", sampleHostConfig)

	post := func(path string, body any) *httptest.ResponseRecorder {
		data, _ := json.Marshal(body)
		req := httptest.NewRequest("POST", path, bytes.NewReader(data))
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, req)
		return rec
	}

	if rec := post("/api/initx/saved", map[string]string{"name": "rds", "path": cfg}); rec.Code != http.StatusOK {
		t.Fatalf("save: got %d, body %s", rec.Code, rec.Body)
	}

	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest("GET", "/api/initx/saved", nil))
	var store InitxStore
	if err := json.Unmarshal(rec.Body.Bytes(), &store); err != nil {
		t.Fatalf("decode list: %v", err)
	}
	if len(store.Entries) != 1 || store.Entries[0].Name != "rds" {
		t.Fatalf("unexpected entries %+v", store.Entries)
	}
	// Unspecified dirs should default rather than persist as empty strings.
	if store.Entries[0].AppsDir != "." || store.Entries[0].IncludesDir != "." {
		t.Errorf("dirs not defaulted: %+v", store.Entries[0])
	}

	// Invalid paths must be rejected before anything is stored.
	for _, tc := range []struct{ name, path string }{
		{"dir", dir},
		{"missing", filepath.Join(dir, "nope.yml")},
	} {
		if rec := post("/api/initx/saved", map[string]string{"name": tc.name, "path": tc.path}); rec.Code != http.StatusBadRequest {
			t.Errorf("%s: got %d, want 400", tc.name, rec.Code)
		}
	}

	// The --correlate seed name is reserved.
	if rec := post("/api/initx/saved", map[string]string{"name": correlateSeedName, "path": cfg}); rec.Code != http.StatusBadRequest {
		t.Errorf("reserved name: got %d, want 400", rec.Code)
	}

	// Auto-correlate persists.
	if rec := post("/api/initx/auto-correlate", map[string]bool{"enabled": true}); rec.Code != http.StatusOK {
		t.Fatalf("auto-correlate: got %d", rec.Code)
	}
	if reloaded, _ := loadInitxStore(srv.initxStorePath); !reloaded.AutoCorrelate {
		t.Error("auto_correlate was not persisted")
	}

	del := httptest.NewRecorder()
	h.ServeHTTP(del, httptest.NewRequest("DELETE", "/api/initx/saved/rds", nil))
	if del.Code != http.StatusOK {
		t.Fatalf("delete: got %d, body %s", del.Code, del.Body)
	}
	missing := httptest.NewRecorder()
	h.ServeHTTP(missing, httptest.NewRequest("DELETE", "/api/initx/saved/rds", nil))
	if missing.Code != http.StatusNotFound {
		t.Errorf("delete absent: got %d, want 404", missing.Code)
	}
}

func TestUploadEndpoint(t *testing.T) {
	srv, _ := newTestServer(t)
	h := srv.Handler()

	upload := func(filename, body string) *httptest.ResponseRecorder {
		var buf bytes.Buffer
		mw := multipart.NewWriter(&buf)
		fw, err := mw.CreateFormFile("file", filename)
		if err != nil {
			t.Fatal(err)
		}
		fw.Write([]byte(body))
		mw.Close()

		req := httptest.NewRequest("POST", "/api/initx/upload", &buf)
		req.Header.Set("Content-Type", mw.FormDataContentType())
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, req)
		return rec
	}

	rec := upload("initx.yml", sampleHostConfig)
	if rec.Code != http.StatusOK {
		t.Fatalf("upload: got %d, body %s", rec.Code, rec.Body)
	}
	var entry SavedInitx
	json.Unmarshal(rec.Body.Bytes(), &entry)
	if !entry.Uploaded {
		t.Error("entry not marked as uploaded")
	}
	// Uploads must land outside ui/public, which is served to the browser.
	wantDir := resolveConfigPath(uploadsDir)
	if got := filepath.Dir(entry.Path); got != wantDir {
		t.Errorf("stored at %q, want under %q", entry.Path, wantDir)
	}
	t.Cleanup(func() { os.RemoveAll(".jotmap") })

	// A traversing filename must not escape uploadsDir.
	rec = upload("../../../etc/evil.yml", sampleHostConfig)
	if rec.Code != http.StatusOK {
		t.Fatalf("traversal upload: got %d, body %s", rec.Code, rec.Body)
	}
	json.Unmarshal(rec.Body.Bytes(), &entry)
	if filepath.Dir(entry.Path) != wantDir {
		t.Errorf("path traversal escaped: %q", entry.Path)
	}

	// Wrong extension and malformed YAML are both rejected, leaving no file.
	before, _ := os.ReadDir(uploadsDir)
	if rec := upload("notes.txt", sampleHostConfig); rec.Code != http.StatusBadRequest {
		t.Errorf("txt upload: got %d, want 400", rec.Code)
	}
	if rec := upload("bad.yml", "\tthis: is: not: valid\n  - broken"); rec.Code != http.StatusBadRequest {
		t.Errorf("bad yaml: got %d, want 400", rec.Code)
	}
	after, _ := os.ReadDir(uploadsDir)
	if len(after) != len(before) {
		t.Errorf("rejected uploads left files behind: %d -> %d", len(before), len(after))
	}

	// A quote in the filename must still produce valid JSON.
	rec = upload(`we"ird.txt`, sampleHostConfig)
	var errBody map[string]string
	if err := json.Unmarshal(rec.Body.Bytes(), &errBody); err != nil {
		t.Errorf("error body is not valid JSON: %v (%s)", err, rec.Body)
	}
}

// Deleting the config that is currently loaded must also unload it. Leaving
// initxPath pointing at a deleted file made every subsequent poll retry a
// parse that could never succeed.
func TestDeletingLoadedConfigUnloadsIt(t *testing.T) {
	srv, dir := newTestServer(t)
	h := srv.Handler()
	cfg := writeConfig(t, dir, "initx.yml", sampleHostConfig)

	post := func(path string, body any) *httptest.ResponseRecorder {
		data, _ := json.Marshal(body)
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, httptest.NewRequest("POST", path, bytes.NewReader(data)))
		return rec
	}

	if rec := post("/api/initx/saved", map[string]string{"name": "rds", "path": cfg}); rec.Code != http.StatusOK {
		t.Fatalf("save: %d %s", rec.Code, rec.Body)
	}
	if rec := post("/api/initx/configure", map[string]string{"path": cfg}); rec.Code != http.StatusOK {
		t.Fatalf("configure: %d %s", rec.Code, rec.Body)
	}
	if path, _, _ := srv.initxConfig(); path != cfg {
		t.Fatalf("config not loaded: %q", path)
	}

	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest("DELETE", "/api/initx/saved/rds", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("delete: %d %s", rec.Code, rec.Body)
	}

	if path, _, _ := srv.initxConfig(); path != "" {
		t.Errorf("still loaded after delete: %q", path)
	}
	// The UI polls this every 5s; it must report "nothing loaded" rather than
	// failing to parse a deleted path.
	status := httptest.NewRecorder()
	h.ServeHTTP(status, httptest.NewRequest("GET", "/api/initx/status", nil))
	var got initxStatusResponse
	json.Unmarshal(status.Body.Bytes(), &got)
	if got.Configured {
		t.Error("status still reports configured after the config was deleted")
	}

	topo := httptest.NewRecorder()
	h.ServeHTTP(topo, httptest.NewRequest("GET", "/api/initx/topology", nil))
	if topo.Code != http.StatusNotFound {
		t.Errorf("topology after delete: got %d, want 404", topo.Code)
	}
}

// A loaded config whose file disappears behind jotmap's back (deleted or moved
// outside the app, or a stale path from a previous run) must unload itself
// rather than fail to parse on every poll.
func TestVanishedConfigUnloadsItself(t *testing.T) {
	srv, dir := newTestServer(t)
	h := srv.Handler()
	cfg := writeConfig(t, dir, "initx.yml", sampleHostConfig)

	data, _ := json.Marshal(map[string]string{"path": cfg})
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest("POST", "/api/initx/configure", bytes.NewReader(data)))
	if rec.Code != http.StatusOK {
		t.Fatalf("configure: %d %s", rec.Code, rec.Body)
	}

	if err := os.Remove(cfg); err != nil {
		t.Fatal(err)
	}

	topo := httptest.NewRecorder()
	h.ServeHTTP(topo, httptest.NewRequest("GET", "/api/initx/topology", nil))
	if topo.Code != http.StatusNotFound {
		t.Errorf("got %d, want 404 for a vanished config", topo.Code)
	}
	if path, _, _ := srv.initxConfig(); path != "" {
		t.Errorf("vanished config still loaded: %q", path)
	}
	// The error body must be valid JSON so the UI can surface the reason.
	var body map[string]string
	if err := json.Unmarshal(topo.Body.Bytes(), &body); err != nil {
		t.Errorf("error body is not JSON: %v (%s)", err, topo.Body)
	}
}

// Deleting a config that is not the loaded one must leave the loaded one alone.
func TestDeletingOtherConfigKeepsLoadedOne(t *testing.T) {
	srv, dir := newTestServer(t)
	h := srv.Handler()
	loaded := writeConfig(t, dir, "loaded.yml", sampleHostConfig)
	other := writeConfig(t, dir, "other.yml", sampleHostConfig)

	post := func(path string, body any) {
		data, _ := json.Marshal(body)
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, httptest.NewRequest("POST", path, bytes.NewReader(data)))
		if rec.Code != http.StatusOK {
			t.Fatalf("POST %s: %d %s", path, rec.Code, rec.Body)
		}
	}
	post("/api/initx/saved", map[string]string{"name": "loaded", "path": loaded})
	post("/api/initx/saved", map[string]string{"name": "other", "path": other})
	post("/api/initx/configure", map[string]string{"path": loaded})

	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest("DELETE", "/api/initx/saved/other", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("delete: %d %s", rec.Code, rec.Body)
	}

	if path, _, _ := srv.initxConfig(); path != loaded {
		t.Errorf("loaded config was cleared by deleting a different one: %q", path)
	}
}

// The UI polls the topology endpoint every few seconds. Re-parsing an
// unchanged file on every tick is pure waste, and its progress output floods
// the server log — so a repeat read must be served from cache and stay silent.
func TestRepeatedReadsAreCachedAndQuiet(t *testing.T) {
	srv, dir := newTestServer(t)
	cfg := writeConfig(t, dir, "initx.yml", sampleHostConfig)
	t.Cleanup(func() { os.RemoveAll("ui") })

	var log bytes.Buffer
	first, err := srv.parseInitxTopology(cfg, dir, dir, "rds", &log)
	if err != nil {
		t.Fatalf("first parse: %v", err)
	}
	if log.Len() == 0 {
		t.Error("a real parse should report progress")
	}

	log.Reset()
	second, err := srv.parseInitxTopology(cfg, dir, dir, "rds", &log)
	if err != nil {
		t.Fatalf("second parse: %v", err)
	}
	if log.Len() != 0 {
		t.Errorf("cached read wrote to the log: %q", log.String())
	}
	if first != second {
		t.Error("cached read returned a different value; the parse was repeated")
	}

	// An edited file must be picked up rather than served stale.
	time.Sleep(10 * time.Millisecond)
	writeConfig(t, dir, "initx.yml", sampleHostConfig+"\n- hostname: \"extra-*\"\n  registry: extra.conf\n")
	log.Reset()
	third, err := srv.parseInitxTopology(cfg, dir, dir, "rds", &log)
	if err != nil {
		t.Fatalf("third parse: %v", err)
	}
	if log.Len() == 0 {
		t.Error("an edited file should have been re-parsed")
	}
	if len(third.InitxRules) != len(first.InitxRules)+1 {
		t.Errorf("got %d rules after edit, want %d", len(third.InitxRules), len(first.InitxRules)+1)
	}
}

// Parsed topologies are written to disk so they can be inspected the way
// discovered GCP topologies are.
func TestParsedTopologyIsPersisted(t *testing.T) {
	srv, dir := newTestServer(t)
	cfg := writeConfig(t, dir, "initx.yml", sampleHostConfig)
	t.Cleanup(func() { os.RemoveAll("ui") })

	if _, err := srv.parseInitxTopology(cfg, dir, dir, "rds-dev", io.Discard); err != nil {
		t.Fatalf("parse: %v", err)
	}

	path := initxTopologyFileName("rds-dev")
	data, err := os.ReadFile(path)
	if err != nil {
		t.Fatalf("expected a persisted topology at %s: %v", path, err)
	}
	var persisted initx.InitxTopology
	if err := json.Unmarshal(data, &persisted); err != nil {
		t.Fatalf("persisted file is not valid JSON: %v", err)
	}
	if len(persisted.InitxRules) == 0 {
		t.Error("persisted topology has no rules")
	}

	removeInitxTopology("rds-dev")
	if _, err := os.Stat(path); !os.IsNotExist(err) {
		t.Error("persisted topology outlived its saved config")
	}
}

// A relative path resolves against the server's working directory, and must
// normalize to the same value a saved entry holds — otherwise the UI cannot
// tell that the loaded config and the saved one are the same file.
func TestRelativePathsNormalizeToSavedEntries(t *testing.T) {
	srv, dir := newTestServer(t)
	h := srv.Handler()
	cfg := writeConfig(t, dir, "initx.yml", sampleHostConfig)
	t.Cleanup(func() { os.RemoveAll("ui") })

	// Save with a clean absolute path, then load the same file by a path
	// spelled differently.
	data, _ := json.Marshal(map[string]string{"name": "rds", "path": cfg})
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest("POST", "/api/initx/saved", bytes.NewReader(data)))
	if rec.Code != http.StatusOK {
		t.Fatalf("save: %d %s", rec.Code, rec.Body)
	}

	messy := filepath.Join(dir, ".", "..", filepath.Base(dir), "initx.yml")
	data, _ = json.Marshal(map[string]string{"path": messy})
	rec = httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest("POST", "/api/initx/configure", bytes.NewReader(data)))
	if rec.Code != http.StatusOK {
		t.Fatalf("configure with %q: %d %s", messy, rec.Code, rec.Body)
	}

	var status initxStatusResponse
	json.Unmarshal(rec.Body.Bytes(), &status)
	if status.Path != cfg {
		t.Errorf("path stored as %q, want the cleaned %q", status.Path, cfg)
	}
	// The UI matches loaded-vs-saved on this value to label the dropdown.
	if got := srv.savedNameForPath(status.Path); got != "rds" {
		t.Errorf("loaded config did not match its saved entry: got %q", got)
	}
}

// Names come from user input and are used to build a filename.
func TestInitxTopologyFileNameIsContained(t *testing.T) {
	for _, name := range []string{"../../etc/passwd", "a/b", "..", "", "with space"} {
		got := initxTopologyFileName(name)
		if filepath.Dir(got) != initxDataDir {
			t.Errorf("name %q escaped to %q", name, got)
		}
	}
}

func TestCorrelationLeavesStoredTopologyPristine(t *testing.T) {
	srv, dir := newTestServer(t)
	h := srv.Handler()
	cfg := writeConfig(t, dir, "initx.yml", sampleHostConfig)

	data, _ := json.Marshal(map[string]string{"name": "rds", "path": cfg})
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest("POST", "/api/initx/saved", bytes.NewReader(data)))
	if rec.Code != http.StatusOK {
		t.Fatalf("save config: %d %s", rec.Code, rec.Body)
	}

	// One instance, reachable both from the flat list and nested inside an
	// instance group — the aliasing that makes a shallow copy unsafe.
	inst := discovery.Instance{Name: "rds-dev-1"}
	srv.topology = &discovery.Topology{
		ProjectID:      "p",
		Instances:      []discovery.Instance{inst},
		InstanceGroups: []discovery.EmbeddedInstanceGroup{{Name: "g", Instances: []discovery.Instance{inst}}},
	}

	get := func(url string) *discovery.Topology {
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, httptest.NewRequest("GET", url, nil))
		if rec.Code != http.StatusOK {
			t.Fatalf("GET %s: %d %s", url, rec.Code, rec.Body)
		}
		var got discovery.Topology
		if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
			t.Fatalf("decode: %v", err)
		}
		return &got
	}

	// Without ?initx= the topology is served uncorrelated.
	if got := get("/api/topology"); got.Instances[0].Initx != nil {
		t.Error("uncorrelated read returned enrichment")
	}

	correlated := get("/api/topology?initx=rds")
	if correlated.Instances[0].Initx == nil {
		t.Fatal("correlated read returned no enrichment")
	}
	if correlated.Instances[0].Initx.Registry != "rds.conf" {
		t.Errorf("got registry %q, want rds.conf", correlated.Instances[0].Initx.Registry)
	}
	// The nested copy must be enriched too, not just the flat list.
	if correlated.InstanceGroups[0].Instances[0].Initx == nil {
		t.Error("nested instance was not enriched")
	}

	// The regression this guards: correlation must not write through into the
	// stored topology via the shared pointer field.
	if srv.topology.Instances[0].Initx != nil {
		t.Error("stored topology was mutated by a correlated read")
	}
	if got := get("/api/topology"); got.Instances[0].Initx != nil {
		t.Error("stored topology stayed correlated after a correlated read")
	}

	// An unknown name is a client error, not a 500 or a silent pass-through.
	rec = httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest("GET", "/api/topology?initx=nope", nil))
	if rec.Code != http.StatusBadRequest {
		t.Errorf("unknown config: got %d, want 400", rec.Code)
	}
}
