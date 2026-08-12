package initx

import (
	"fmt"
	"io"
	"os"
	"path/filepath"
)

// Resolver resolves pkgx registry files and git:// include URIs into full PkgxConfig trees.
type Resolver struct {
	appConfigDir string            // directory containing pkgx registry files (rds.yml etc)
	includeDir   string            // local mirror of git://apps/ files
	cache        map[string]*PkgxConfig

	// Progress receives resolution warnings. Defaults to stderr; Discovery
	// points it at its own writer so one setting covers the whole parse.
	Progress io.Writer
}

// NewResolver creates a Resolver with the given directories
func NewResolver(appConfigDir, includeDir string) *Resolver {
	return &Resolver{
		appConfigDir: appConfigDir,
		includeDir:   includeDir,
		cache:        make(map[string]*PkgxConfig),
		Progress:     os.Stderr,
	}
}

// progress returns the configured writer, tolerating a zero-value Resolver.
func (r *Resolver) progress() io.Writer {
	if r.Progress == nil {
		return io.Discard
	}
	return r.Progress
}

// ResolvePkgxConfig parses a registry file and recursively resolves its use: includes
func (r *Resolver) ResolvePkgxConfig(filename string) (*PkgxConfig, error) {
	if cached, ok := r.cache[filename]; ok {
		return cached, nil
	}

	path := filepath.Join(r.appConfigDir, filename)
	raw, err := ParsePkgxConfig(path)
	if err != nil {
		return nil, fmt.Errorf("resolve pkgx config %s: %w", filename, err)
	}

	cfg := pkgxConfigFromRaw(filename, raw)

	for _, uri := range raw.Use {
		inc, err := r.ResolveInclude(uri)
		if err != nil {
			fmt.Fprintf(r.progress(), "\twarning: couldnt resolve include %s: %v\n", uri, err)
			continue
		}
		cfg.Use = append(cfg.Use, *inc)
	}

	r.cache[filename] = &cfg

	return &cfg, nil
}

// ResolveInclude resolves a git:// URI to a PkgxConfig, returns a stub if the file doesnt
// exist locally (resilient parsing)
func (r *Resolver) ResolveInclude(uri string) (*PkgxConfig, error) {
	name := IncludeNameFromURI(uri)

	if cached, ok := r.cache[uri]; ok {
		return cached, nil
	}

	path := filepath.Join(r.includeDir, name)
	raw, err := ParsePkgxConfig(path)
	if err != nil {
		stub := &PkgxConfig{
			Name:   name,
			Source: uri,
		}
		r.cache[uri] = stub
		return stub, nil
	}

	cfg := pkgxConfigFromRaw(name, raw)
	cfg.Source = uri

	for _, nestedURI := range raw.Use {
		inc, err := r.ResolveInclude(nestedURI)
		if err != nil {
			fmt.Fprintf(r.progress(), "\twarning: couldnt resolve nested include %s: %v\n", nestedURI, err)
			continue
		}
		cfg.Use = append(cfg.Use, *inc)
	}

	r.cache[uri] = &cfg

	return &cfg, nil
}

// DiscoverAllPkgxConfigs scans the appConfigDir for all .yml and .conf files
// and resolves each one. Files that fail to parse (e.g. host configs) are skipped.
func (r *Resolver) DiscoverAllPkgxConfigs() error {
	for _, pattern := range []string{"*.yml", "*.conf"} {
		matches, err := filepath.Glob(filepath.Join(r.appConfigDir, pattern))
		if err != nil {
			return fmt.Errorf("glob pkgx configs %s: %w", pattern, err)
		}
		for _, match := range matches {
			filename := filepath.Base(match)
			if _, err := r.ResolvePkgxConfig(filename); err != nil {
				fmt.Fprintf(r.progress(), "\tskipping %s: %v\n", filename, err)
			}
		}
	}
	return nil
}

// AllCached return all resolved configs for building inventory lists
func (r *Resolver) AllCached() (pkgxConfigs []PkgxConfig, includes []PkgxConfig) {
	pkgxConfigs = []PkgxConfig{}
	includes = []PkgxConfig{}
	for key, cfg := range r.cache {
		if cfg.Source != "" {
			includes = append(includes, *cfg)
		} else if key == cfg.Name {
			pkgxConfigs = append(pkgxConfigs, *cfg)
		}
	}
	return pkgxConfigs, includes
}
