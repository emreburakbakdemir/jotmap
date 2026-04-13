package correlate

import (
	"path/filepath"

	"jotmap/pkg/discovery"
	"jotmap/pkg/initx"
)

// Correlate matches GCP instances against initx hostname rules and enriches
// the topology in place. Rules are evaluated top-to-bottom; matching stops
// at the first rule where Continue is false.
func Correlate(topology *discovery.Topology, rules []initx.InitxRule) {
	// Build match map from flat instances
	matchMap := make(map[string]*discovery.InitxMatch, len(topology.Instances))
	for i := range topology.Instances {
		match := matchInstance(topology.Instances[i].Name, rules)
		if match != nil {
			topology.Instances[i].Initx = match
			matchMap[topology.Instances[i].Name] = match
		}
	}

	// Propagate into embedded instance groups
	for i := range topology.InstanceGroups {
		propagateInstances(topology.InstanceGroups[i].Instances, matchMap)
	}

	// Propagate into embedded backend services
	for i := range topology.BackendServices {
		for j := range topology.BackendServices[i].Backends {
			propagateInstances(topology.BackendServices[i].Backends[j].Group.Instances, matchMap)
		}
	}

	// Propagate into embedded load balancers
	for i := range topology.LoadBalancers {
		for j := range topology.LoadBalancers[i].BackendServices {
			for k := range topology.LoadBalancers[i].BackendServices[j].Backends {
				propagateInstances(topology.LoadBalancers[i].BackendServices[j].Backends[k].Group.Instances, matchMap)
			}
		}
	}
}

func matchInstance(name string, rules []initx.InitxRule) *discovery.InitxMatch {
	var match discovery.InitxMatch
	matched := false

	for _, rule := range rules {
		ok, _ := filepath.Match(rule.Pattern, name)
		if !ok {
			continue
		}
		matched = true
		match.Run = append(match.Run, rule.Run...)
		if rule.Registry != "" {
			match.Registry = rule.Registry
		}
		for _, sv := range rule.Supervisor {
			match.Supervisor = append(match.Supervisor, discovery.Supervisor{
				Name:   sv.Name,
				Remove: sv.Remove,
			})
		}
		if !rule.Continue {
			break
		}
	}

	if !matched {
		return nil
	}
	return &match
}

func propagateInstances(instances []discovery.Instance, matchMap map[string]*discovery.InitxMatch) {
	for i := range instances {
		if m, ok := matchMap[instances[i].Name]; ok {
			instances[i].Initx = m
		}
	}
}
