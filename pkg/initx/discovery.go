package initx

import (
	"fmt"
	"io"
	"os"
)

// Discovery orchestrates initx config parsing and resolution.
type Discovery struct {
	hostConfigPath string
	resolver       *Resolver

	// Progress receives step-by-step parsing output. Defaults to stderr for
	// the CLI; callers that parse on a timer set io.Discard so a routine
	// re-read does not spam the log.
	Progress io.Writer
}

// New creates a Discovery instance.
func New(hostConfigPath string, resolver *Resolver) *Discovery {
	return &Discovery{
		hostConfigPath: hostConfigPath,
		resolver:       resolver,
		Progress:       os.Stderr,
	}
}

// progress returns the configured writer, tolerating a zero-value Discovery
// built without New.
func (d *Discovery) progress() io.Writer {
	if d.Progress == nil {
		return io.Discard
	}
	return d.Progress
}

// ParseAll runs the full pipeline: parse -> resolve -> embed -> return topology
func (d *Discovery) ParseAll() (*InitxTopology, error) {
	fmt.Fprintf(d.progress(), "parsing host config: %s\n", d.hostConfigPath)

	// The resolver logs warnings of its own; keep them on the same writer so
	// a quiet parse is actually quiet.
	if d.resolver != nil {
		d.resolver.Progress = d.progress()
	}

	fmt.Fprintln(d.progress(), "\tDiscovering pkgx configs...")
	if err := d.resolver.DiscoverAllPkgxConfigs(); err != nil {
		fmt.Fprintf(d.progress(), "\twarning: pkgx config discovery failed: %v\n", err)
	}

	rawRules, err := ParseHostConfig(d.hostConfigPath)
	if err != nil {
		return nil, err
	}
	fmt.Fprintf(d.progress(), "\tFound %d initx rules\n", len(rawRules))

	initxRules := make([]InitxRule, 0, len(rawRules))
	for _, raw := range rawRules {
		rule := InitxRule{
			Pattern:    raw.Hostname,
			Continue:   raw.Continue,
			Run:        raw.Run,
			Registry:   raw.Registry,
			Supervisor: supervisorFromRaw(raw.Supervisor),
		}

		if raw.Registry != "" {
			fmt.Fprintf(d.progress(), "\tResolving registry: %s\n", raw.Registry)
			pkgxCfg, err := d.resolver.ResolvePkgxConfig(raw.Registry)
			if err != nil {
				fmt.Fprintf(d.progress(), "\twarning: couldnt resolve registry %s: %v\n", raw.Registry, err)
			} else {
				rule.PkgxConfig = pkgxCfg
			}
		}

		initxRules = append(initxRules, rule)
	}

	pkgxConfigs, includes := d.resolver.AllCached()

	totalSupervisors := 0
	for _, r := range initxRules {
		totalSupervisors += len(r.Supervisor)
	}

	fmt.Fprintf(d.progress(), "\nParsing complete:\n")
	fmt.Fprintf(d.progress(), "  Initx Rules:  %d\n", len(initxRules))
	fmt.Fprintf(d.progress(), "  Supervisors:  %d\n", totalSupervisors)
	fmt.Fprintf(d.progress(), "  Pkgx Configs: %d\n", len(pkgxConfigs))
	fmt.Fprintf(d.progress(), "  Includes:     %d\n", len(includes))

	return &InitxTopology{
		Source:      d.hostConfigPath,
		InitxRules:  initxRules,
		PkgxConfigs: pkgxConfigs,
		Includes:    includes,
	}, nil
}
