package server

import (
	"fmt"
	"os"
	"path/filepath"

	"gopkg.in/yaml.v3"
)

// InitxStore is the on-disk index of saved initx configs plus the settings
// that apply across all of them. Entries hold a pointer to the config file
// rather than a cached parse: parsing is cheap, always reflects the current
// file, and keeps the index readable and hand-editable.
type InitxStore struct {
	AutoCorrelate bool         `yaml:"auto_correlate" json:"auto_correlate"`
	Entries       []SavedInitx `yaml:"entries" json:"entries"`
}

// SavedInitx is one named initx config the user can select or correlate against.
type SavedInitx struct {
	Name        string `yaml:"name" json:"name"`
	Path        string `yaml:"path" json:"path"`
	AppsDir     string `yaml:"apps_dir,omitempty" json:"apps_dir,omitempty"`
	IncludesDir string `yaml:"includes_dir,omitempty" json:"includes_dir,omitempty"`
	Uploaded    bool   `yaml:"uploaded,omitempty" json:"uploaded,omitempty"`

	// ReadOnly marks the entry seeded from the --correlate startup flag. It
	// lives in memory only, so it is never written back to the index file.
	ReadOnly bool `yaml:"-" json:"readonly,omitempty"`
}

// correlateSeedName is the name given to the entry seeded from --correlate.
const correlateSeedName = "--correlate"

// loadInitxStore reads the index from disk. A missing file is not an error —
// it just means nothing has been saved yet. Entries is always non-nil so it
// marshals as [] rather than null, which the UI would choke on.
func loadInitxStore(file string) (InitxStore, error) {
	store := InitxStore{Entries: []SavedInitx{}}

	data, err := os.ReadFile(file)
	if err != nil {
		if os.IsNotExist(err) {
			return store, nil
		}
		return store, fmt.Errorf("read initx store %s: %w", file, err)
	}

	if err := yaml.Unmarshal(data, &store); err != nil {
		return InitxStore{Entries: []SavedInitx{}}, fmt.Errorf("parse initx store %s: %w", file, err)
	}
	if store.Entries == nil {
		store.Entries = []SavedInitx{}
	}
	return store, nil
}

// saveInitxStore writes the index out via a temp file and an atomic rename, so
// an interrupted write cannot leave a half-written index behind. Entries
// seeded from --correlate are dropped: they come from a flag, not the file.
func saveInitxStore(file string, store InitxStore) error {
	persisted := InitxStore{
		AutoCorrelate: store.AutoCorrelate,
		Entries:       make([]SavedInitx, 0, len(store.Entries)),
	}
	for _, e := range store.Entries {
		if e.ReadOnly {
			continue
		}
		persisted.Entries = append(persisted.Entries, e)
	}

	data, err := yaml.Marshal(persisted)
	if err != nil {
		return fmt.Errorf("marshal initx store: %w", err)
	}

	if dir := filepath.Dir(file); dir != "" && dir != "." {
		if err := os.MkdirAll(dir, 0755); err != nil {
			return fmt.Errorf("create dir for initx store: %w", err)
		}
	}

	tmp := file + ".tmp"
	if err := os.WriteFile(tmp, data, 0644); err != nil {
		return fmt.Errorf("write initx store: %w", err)
	}
	if err := os.Rename(tmp, file); err != nil {
		os.Remove(tmp)
		return fmt.Errorf("replace initx store: %w", err)
	}
	return nil
}

// findSavedInitx returns the entry with the given name, or nil.
func findSavedInitx(entries []SavedInitx, name string) *SavedInitx {
	for i := range entries {
		if entries[i].Name == name {
			return &entries[i]
		}
	}
	return nil
}

// upsertSavedInitx replaces the entry sharing entry's name, or appends it.
func upsertSavedInitx(entries []SavedInitx, entry SavedInitx) []SavedInitx {
	for i := range entries {
		if entries[i].Name == entry.Name {
			entries[i] = entry
			return entries
		}
	}
	return append(entries, entry)
}

// deleteSavedInitx removes the named entry, reporting whether it was found.
func deleteSavedInitx(entries []SavedInitx, name string) ([]SavedInitx, bool) {
	for i := range entries {
		if entries[i].Name == name {
			return append(entries[:i:i], entries[i+1:]...), true
		}
	}
	return entries, false
}
