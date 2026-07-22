package discovery

import (
	"fmt"
	"io"
	"strings"
)

// embedResources takes the flat discovery results and produces the final
// embedded types: LBs with full nested instance groups (with instances)
// and health checks, plus backend services with lightweight group references.
func embedResources(
	progress io.Writer,
	instances []Instance,
	groups []InstanceGroup,
	backendServices []BackendService,
	healthChecks []HealthCheck,
	loadBalancers []LoadBalancer,
) ([]EmbeddedBackendService, []EmbeddedLoadBalancer, []EmbeddedInstanceGroup) {

	// Build instance lookup by zone/name
	instanceMap := make(map[string]Instance, len(instances))
	for _, inst := range instances {
		instanceMap[inst.Zone+"/"+inst.Name] = inst
	}

	// Build health check lookup by name
	healthCheckMap := make(map[string]HealthCheck, len(healthChecks))
	for _, hc := range healthChecks {
		healthCheckMap[hc.Name] = hc
	}

	// Embed instances into instance groups
	type resolvedGroup struct {
		embedded EmbeddedInstanceGroup
		raw      InstanceGroup
	}
	embeddedGroups := make([]EmbeddedInstanceGroup, 0, len(groups))
	groupByName := make(map[string]*resolvedGroup, len(groups))
	groupByZoneName := make(map[string]*resolvedGroup, len(groups))
	for _, ig := range groups {
		eg := EmbeddedInstanceGroup{
			Name:       ig.Name,
			ID:         ig.ID,
			Zone:       ig.Zone,
			Type:       ig.Type,
			TargetSize: ig.TargetSize,
			Size:       ig.Size,
			Instances:  make([]Instance, 0, len(ig.Instances)),
		}
		for _, instName := range ig.Instances {
			key := ig.Zone + "/" + instName
			if inst, ok := instanceMap[key]; ok {
				eg.Instances = append(eg.Instances, inst)
			} else {
				fmt.Fprintf(progress, "  Warning: instance %q in group %q not found\n", instName, ig.Name)
			}
		}
		embeddedGroups = append(embeddedGroups, eg)
		rg := &resolvedGroup{embedded: eg, raw: ig}
		groupByName[ig.Name] = rg
		groupByZoneName[ig.Zone+"/"+ig.Name] = rg
	}

	// Embed instance groups into backend services as ResourceRefs
	embeddedBS := make([]EmbeddedBackendService, 0, len(backendServices))
	for _, bs := range backendServices {
		ebs := EmbeddedBackendService{
			Name:         bs.Name,
			ID:           bs.ID,
			Protocol:     bs.Protocol,
			Type:         bs.Type,
			Region:       bs.Region,
			Backends:     make([]EmbeddedBackendEntry, 0, len(bs.Backends)),
			HealthChecks: make([]HealthCheck, 0, len(bs.HealthChecks)),
		}
		for _, be := range bs.Backends {
			zone, name := parseZoneAndName(be.Group)
			var found *resolvedGroup
			if zone != "" {
				found = groupByZoneName[zone+"/"+name]
			}
			if found == nil {
				found = groupByName[name]
			}
			if found == nil {
				fmt.Fprintf(progress, "  Warning: backend group %q in service %q not found\n", be.Group, bs.Name)
				continue
			}
			ebs.Backends = append(ebs.Backends, EmbeddedBackendEntry{
				Group: found.embedded,
			})
		}
		for _, hcName := range bs.HealthChecks {
			if hc, ok := healthCheckMap[hcName]; ok {
				ebs.HealthChecks = append(ebs.HealthChecks, hc)
			} else {
				fmt.Fprintf(progress, "  Warning: health check %q in backend service %q not found\n", hcName, bs.Name)
			}
		}
		embeddedBS = append(embeddedBS, ebs)
	}

	// Build backend service lookup by name
	bsByName := make(map[string]EmbeddedBackendService, len(embeddedBS))
	for _, ebs := range embeddedBS {
		bsByName[ebs.Name] = ebs
	}

	// Embed full backend services, instance groups and health checks into load balancers
	embeddedLBs := make([]EmbeddedLoadBalancer, 0, len(loadBalancers))
	for _, lb := range loadBalancers {
		elb := EmbeddedLoadBalancer{
			Name:            lb.Name,
			ID:              lb.ID,
			IPAddress:       lb.IPAddress,
			Target:          lb.Target,
			Type:            lb.Type,
			Region:          lb.Region,
			BackendServices: make([]EmbeddedBackendService, 0, len(lb.BackendServiceNames)),
			URLMap:          lb.URLMap,
		}
		for _, bsName := range lb.BackendServiceNames {
			if ebs, ok := bsByName[bsName]; ok {
				elb.BackendServices = append(elb.BackendServices, ebs)
			} else {
				fmt.Fprintf(progress, "  Warning: backend service %q in LB %q not found\n", bsName, lb.Name)
			}
		}
		embeddedLBs = append(embeddedLBs, elb)
	}

	return embeddedBS, embeddedLBs, embeddedGroups
}

// parseZoneAndName extracts the zone and resource name from a full GCP resource URL.
func parseZoneAndName(url string) (zone, name string) {
	parts := strings.Split(url, "/")
	if len(parts) > 0 {
		name = parts[len(parts)-1]
	}
	for i, part := range parts {
		if part == "zones" && i+1 < len(parts) {
			zone = parts[i+1]
			break
		}
	}
	return
}

