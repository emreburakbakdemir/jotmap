package initx

import (
	"fmt"
	"path/filepath"
)

// Resolver resolves registry files and git:// include URIs into full AppConfig trees.
type Resolver struct {
	appConfigDir string            // directory containing registry files (rds.conf etc)
	includeDir   string            // local mirror of git://apps/ files
	cache        map[string]*AppConfig
}

// NewResolver creates a Resolver with the given directories
func NewResolver(appConfigDir, includeDir string) *Resolver {
	return &Resolver{
		appConfigDir: appConfigDir,
		includeDir: includeDir,
		cache: make(map[string]*AppConfig),
	}
}

// ResolveAppConfig parses a registry file and recursivelt resolves its use: includes
func (r *Resolver) ResolveAppConfig(filename string) (*AppConfig, error) {
	if cached, ok := r.cache[filename]; ok {
		return cached, nil
	}

	path := filepath.Join(r.appConfigDir, filename)
	raw, err := ParseAppConfig(path)
	if err != nil {
		return nil, fmt.Errorf("resolve app config %s: %w", filename, err)
	}

	cfg := appConfigFromRaw(filename, raw)

	r.cache[filename] = &cfg

	// Resolve use: includes recursively
	for _, uri := range raw.Use {
		inc, err := r.ResolveInclude(uri)
		if err != nil {
			fmt.Printf("	warning: couldnt resolve include %s: %v\n", uri, err)
			continue
		}
		cfg.Use = append(cfg.Use, *inc)
	}

	r.cache[filename] = &cfg

	return &cfg, nil
}

// ResolveInclude resolves a git:// URI to an AppConfig, returns a stub if the file doesnt
// exist locally (resilient parsing)
func (r *Resolver) ResolveInclude(uri string) (*AppConfig, error) {
	name := IncludeNameFromURI(uri)

	if cached, ok := r.cache[uri]; ok {
		return cached, nil
	}

	path := filepath.Join(r.includeDir, name)
	raw, err := ParseAppConfig(path)
	if err != nil {
		stub := &AppConfig{
			Name: name,
			Source: uri,
		}
		r.cache[uri] = stub
		return stub, nil
	}

	cfg := appConfigFromRaw(name, raw)
	cfg.Source = uri

	r.cache[uri] = &cfg

	// recursively resolve nested use: entries
	for _, nestedURI := range raw.Use {
		inc, err := r.ResolveInclude(nestedURI)
		if err != nil {
			fmt.Printf("	warning: couldnt resolve nested include %s: %v\n", nestedURI, err)
			continue
		}
		cfg.Use = append(cfg.Use, *inc)
	}

	r.cache[uri] = &cfg

	return &cfg, nil
}

// AllCached return all resolved configs for building inventory lists
func (r *Resolver) AllCached() (appConfigs []AppConfig, includes []AppConfig) {
	for key, cfg := range r.cache {
		if cfg.Source != "" {
			// has a git:// source
			includes = append(includes, *cfg)
		} else if key == cfg.Name {
			// key matches name, not an uri, (it is a registry/app config)
			appConfigs = append(appConfigs, *cfg)
		}
	}
	return appConfigs, includes
}