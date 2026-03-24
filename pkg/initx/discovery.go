package initx

import "fmt"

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
	fmt.Printf("parsing host config: %s\n", d.hostConfigPath)

	// 1. parse raw host rules from yaml
	rawRules, err := ParseHostConfig(d.hostConfigPath)
	if err != nil {
		return nil, err
	}
	fmt.Printf("	Found %d host rules\n", len(rawRules))

	// 2. convert raw rules to exported HostRule structs
	hostRules := make([]HostRule, 0, len(rawRules))
	for _, raw := range rawRules {
		rule := HostRule{
			Pattern:		raw.Hostname,
			Continue:		raw.Continue,
			Run:			raw.Run,
			Registry:		raw.Registry,
			Supervisor:		supervisorFromRaw(raw.Supervisor),
		}

		// 3. for each rule with a registry, resolve the app config
		if raw.Registry != "" {
			fmt.Printf("	Resolving registry: %s\n", raw.Registry)
			
			appCfg, err := d.resolver.ResolveAppConfig(raw.Registry)
			if err != nil {
				fmt.Printf("warning: couldnt resolve registry %s: %v\n", raw.Registry, err)
			} else {
				rule.AppConfig = appCfg
			}
		}

		hostRules = append(hostRules, rule)
	}

	// 4. collect flat inventory lists from resolver cache
	appConfigs, includes := d.resolver.AllCached()

	totalSupervisors := 0
	for _, r := range hostRules {
		totalSupervisors += len(r.Supervisor)
	}

	fmt.Printf("\nParsing complete:\n")
	fmt.Printf("  Host Rules:   %d\n", len(hostRules))
	fmt.Printf("  Supervisors:  %d\n", totalSupervisors)
	fmt.Printf("  App Configs:  %d\n", len(appConfigs))
	fmt.Printf("  Includes:     %d\n", len(includes))

	return &InitxTopology{
		Source:     d.hostConfigPath,
		HostRules:  hostRules,
		AppConfigs: appConfigs,
		Includes:   includes,
	}, nil

}