package initx

import (
	"fmt"
	"os"
)

// Discovery orchestrates initx config parsing and resolution.
type Discovery struct {
	hostConfigPath string
	resolver       *Resolver
}

// New creates a Discovery instance.
func New(hostConfigPath string, resolver *Resolver) *Discovery {
	return &Discovery{
		hostConfigPath: hostConfigPath,
		resolver:       resolver,
	}
}

// ParseAll runs the full pipeline: parse -> resolve -> embed -> return topology
func (d *Discovery) ParseAll() (*InitxTopology, error) {
	fmt.Fprintf(os.Stderr, "parsing host config: %s\n", d.hostConfigPath)

	fmt.Fprintln(os.Stderr, "\tDiscovering pkgx configs...")
	if err := d.resolver.DiscoverAllPkgxConfigs(); err != nil {
		fmt.Fprintf(os.Stderr, "\twarning: pkgx config discovery failed: %v\n", err)
	}

	rawRules, err := ParseHostConfig(d.hostConfigPath)
	if err != nil {
		return nil, err
	}
	fmt.Fprintf(os.Stderr, "\tFound %d initx rules\n", len(rawRules))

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
			fmt.Fprintf(os.Stderr, "\tResolving registry: %s\n", raw.Registry)
			pkgxCfg, err := d.resolver.ResolvePkgxConfig(raw.Registry)
			if err != nil {
				fmt.Fprintf(os.Stderr, "\twarning: couldnt resolve registry %s: %v\n", raw.Registry, err)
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

	fmt.Fprintf(os.Stderr, "\nParsing complete:\n")
	fmt.Fprintf(os.Stderr, "  Initx Rules:  %d\n", len(initxRules))
	fmt.Fprintf(os.Stderr, "  Supervisors:  %d\n", totalSupervisors)
	fmt.Fprintf(os.Stderr, "  Pkgx Configs: %d\n", len(pkgxConfigs))
	fmt.Fprintf(os.Stderr, "  Includes:     %d\n", len(includes))

	return &InitxTopology{
		Source:      d.hostConfigPath,
		InitxRules:  initxRules,
		PkgxConfigs: pkgxConfigs,
		Includes:    includes,
	}, nil
}
