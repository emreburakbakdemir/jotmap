package initx

import (
	"fmt"
	"os"
	"strings"

	"gopkg.in/yaml.v3"
)

// ParseRules reads a host config YAML and returns exported InitxRule values.
// No pkgx/include resolution — just pattern, continue, run, registry, supervisor.
func ParseRules(path string) ([]InitxRule, error) {
	raw, err := ParseHostConfig(path)
	if err != nil {
		return nil, err
	}

	rules := make([]InitxRule, 0, len(raw))
	for _, r := range raw {
		rules = append(rules, InitxRule{
			Pattern:    r.Hostname,
			Continue:   r.Continue,
			Run:        r.Run,
			Registry:   r.Registry,
			Supervisor: supervisorFromRaw(r.Supervisor),
		})
	}
	return rules, nil
}

// reads and unmarshals a host config yaml file
func ParseHostConfig(path string) ([]rawInitxRule, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return nil, fmt.Errorf("read host config %s: %w", path, err)
	}

	var rules []rawInitxRule
	if err := yaml.Unmarshal(data, &rules); err != nil {
		return nil, fmt.Errorf("parse host config %s: %w", path, err)
	}

	return rules, nil
}

// reads and unmarshals a single pkgx config yaml file
func ParsePkgxConfig(path string) (*rawPkgxConfig, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return nil, fmt.Errorf("read pkgx config %s: %w", path, err)
	}

	var cfg rawPkgxConfig
	if err := yaml.Unmarshal(data, &cfg); err != nil {
		return nil, fmt.Errorf("parse pkgx config %s: %w", path, err)
	}

	return &cfg, nil
}

// converts raw supervisor strings into Supervisor structs.
// entries prefixed with "rm:" are marked with Remove: true
func supervisorFromRaw(raw []string) []Supervisor {
	svs := make([]Supervisor, 0, len(raw))
	for _, s := range raw {
		if strings.HasPrefix(s, "rm:") {
			svs = append(svs, Supervisor{
				Name: strings.TrimPrefix(s, "rm:"),
				Remove: true,
			})
		} else {
			svs = append(svs, Supervisor{
				Name: s,
				Remove: false,
			})
		}
	}
	return svs
}

// extracts the filename from a git:// include URI
func IncludeNameFromURI(uri string) string {
	idx := strings.LastIndex(uri, "/")
	if idx == -1 {
		return uri
	}
	return uri[idx + 1:]
}

// converts rawPkgxConfig into the exported PkgxConfig struct, it doesnt resolve includes
func pkgxConfigFromRaw(name string, raw *rawPkgxConfig) PkgxConfig {
	cfg := PkgxConfig{
		Name: name,
		Apt: AptConfig{
			Install: raw.Apt.Install,
			Purge: raw.Apt.Purge,
		},
	}

	// convert paths map -> slice
	for p, v := range raw.Paths{
		uid := v.UID
		gid := v.GID
		cfg.Paths = append(cfg.Paths, PathConfig{
			Path: p,
			UID: &uid,
			GID: &gid,
		})
	}

	// convert users map -> slice
	for u, v := range raw.Users{
		uid := v.UID
		gid := v.GID
		cfg.Users = append(cfg.Users, UserConfig{
			Name: u,
			UID: &uid,
			GID: &gid,
		})
	}

	for modName, version := range raw.Mods {
		cfg.Mods = append(cfg.Mods, Mod{
			Name:    modName,
			Version: version,
		})
	}

	return cfg
}
