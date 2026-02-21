package discovery

import (
	"context"
	"strings"

	compute "cloud.google.com/go/compute/apiv1"
	computepb "cloud.google.com/go/compute/apiv1/computepb"
)

// getBackendServiceDetails fetches a backend service by name and extracts its instance group and health check short names.
func (d *GCPDiscovery) getBackendServiceDetails(ctx context.Context,
	bsName string, isGlobal bool, region string) BackendServiceDetails {

	result := BackendServiceDetails{
		BackendServices: []string{},
		HealthChecks:    []string{},
	}

	var bs *computepb.BackendService
	var err error

	if isGlobal { // Global
		client, cerr := compute.NewBackendServicesRESTClient(ctx)
		if cerr != nil {
			return result
		}
		defer client.Close()
		bs, err = client.Get(ctx, &computepb.GetBackendServiceRequest{
			Project:        d.ProjectID,
			BackendService: bsName,
		})
	} else { // Regional
		client, cerr := compute.NewRegionBackendServicesRESTClient(ctx)
		if cerr != nil {
			return result
		}
		defer client.Close()
		bs, err = client.Get(ctx, &computepb.GetRegionBackendServiceRequest{
			Project:        d.ProjectID,
			Region:         region,
			BackendService: bsName,
		})
	}

	if err != nil {
		return result
	}

	result.BackendServices = append(result.BackendServices, bsName)

	for _, hcURL := range bs.GetHealthChecks() {
		result.HealthChecks = append(result.HealthChecks, lastSegment(hcURL))
	}

	return result
}

// resolveTargetToDetails dispatches on proxy type in the target URL, follows the chain to backend services, and returns collected instance groups + health checks.
func (d *GCPDiscovery) resolveTargetToDetails(ctx context.Context,
	targetURL string, lbType string, region string) BackendServiceDetails {

	result := BackendServiceDetails{
		BackendServices: []string{},
		HealthChecks:    []string{},
	}

	if targetURL == "" {
		return result
	}

	targetName := lastSegment(targetURL)
	var urlMapURL string

	switch {
	case strings.Contains(targetURL, "targetHttpsProxies"):
		urlMapURL = d.resolveHTTPSProxy(ctx, targetURL, targetName, region)

	case strings.Contains(targetURL, "targetHttpProxies"):
		urlMapURL = d.resolveHTTPProxy(ctx, targetURL, targetName, region)

	case strings.Contains(targetURL, "targetTcpProxies"):
		client, err := compute.NewTargetTcpProxiesRESTClient(ctx)
		if err != nil {
			return result
		}
		defer client.Close()
		proxy, err := client.Get(ctx, &computepb.GetTargetTcpProxyRequest{
			Project:        d.ProjectID,
			TargetTcpProxy: targetName,
		})
		if err != nil {
			return result
		}
		if svc := proxy.GetService(); svc != "" {
			return d.getBackendServiceDetails(ctx, lastSegment(svc), true, "")
		}
		return result

	case strings.Contains(targetURL, "targetPools"):
		return result

	case strings.Contains(targetURL, "backendServices"):
		isGlobal := strings.Contains(targetURL, "global")
		return d.getBackendServiceDetails(ctx, targetName, isGlobal, region)

	default:
		return result
	}

	if urlMapURL != "" {
		d.resolveURLMap(ctx, urlMapURL, region, &result)
	}

	result.BackendServices = uniqueStrings(result.BackendServices)
	result.HealthChecks = uniqueStrings(result.HealthChecks)

	return result
}

// resolveHTTPSProxy fetches an HTTPS proxy (global or regional) and returns its URL map URL.
func (d *GCPDiscovery) resolveHTTPSProxy(ctx context.Context,
	targetURL, targetName, region string) string {

	if strings.Contains(targetURL, "regions") {
		client, err := compute.NewRegionTargetHttpsProxiesRESTClient(ctx)
		if err != nil {
			return ""
		}
		defer client.Close()
		proxy, err := client.Get(ctx, &computepb.GetRegionTargetHttpsProxyRequest{
			Project:          d.ProjectID,
			Region:           region,
			TargetHttpsProxy: targetName,
		})
		if err != nil {
			return ""
		}
		return proxy.GetUrlMap()
	}

	client, err := compute.NewTargetHttpsProxiesRESTClient(ctx)
	if err != nil {
		return ""
	}
	defer client.Close()
	proxy, err := client.Get(ctx, &computepb.GetTargetHttpsProxyRequest{
		Project:          d.ProjectID,
		TargetHttpsProxy: targetName,
	})
	if err != nil {
		return ""
	}
	return proxy.GetUrlMap()
}

// resolveHTTPProxy fetches an HTTP proxy (global or regional) and returns its URL map URL.
func (d *GCPDiscovery) resolveHTTPProxy(ctx context.Context,
	targetURL, targetName, region string) string {

	if strings.Contains(targetURL, "regions") {
		client, err := compute.NewRegionTargetHttpProxiesRESTClient(ctx)
		if err != nil {
			return ""
		}
		defer client.Close()
		proxy, err := client.Get(ctx, &computepb.GetRegionTargetHttpProxyRequest{
			Project:         d.ProjectID,
			Region:          region,
			TargetHttpProxy: targetName,
		})
		if err != nil {
			return ""
		}
		return proxy.GetUrlMap()
	}

	client, err := compute.NewTargetHttpProxiesRESTClient(ctx)
	if err != nil {
		return ""
	}
	defer client.Close()
	proxy, err := client.Get(ctx, &computepb.GetTargetHttpProxyRequest{
		Project:         d.ProjectID,
		TargetHttpProxy: targetName,
	})
	if err != nil {
		return ""
	}
	return proxy.GetUrlMap()
}

// resolveURLMap fetches a URL map and accumulates instance groups + health checks from its default service and all path matchers.
func (d *GCPDiscovery) resolveURLMap(ctx context.Context,
	urlMapURL, region string, result *BackendServiceDetails) {

	urlMapName := lastSegment(urlMapURL)
	isGlobal := strings.Contains(urlMapURL, "global")

	var urlMap *computepb.UrlMap
	var err error

	if isGlobal {
		client, cerr := compute.NewUrlMapsRESTClient(ctx)
		if cerr != nil {
			return
		}
		defer client.Close()
		urlMap, err = client.Get(ctx, &computepb.GetUrlMapRequest{
			Project: d.ProjectID,
			UrlMap:  urlMapName,
		})
	} else {
		client, cerr := compute.NewRegionUrlMapsRESTClient(ctx)
		if cerr != nil {
			return
		}
		defer client.Close()
		urlMap, err = client.Get(ctx, &computepb.GetRegionUrlMapRequest{
			Project: d.ProjectID,
			Region:  region,
			UrlMap:  urlMapName,
		})
	}

	if err != nil {
		return
	}

	if ds := urlMap.GetDefaultService(); ds != "" {
		details := d.getBackendServiceDetails(ctx, lastSegment(ds), isGlobal, region)
		result.BackendServices = append(result.BackendServices, details.BackendServices...)
		result.HealthChecks = append(result.HealthChecks, details.HealthChecks...)
	}

	for _, pm := range urlMap.GetPathMatchers() {
		if ds := pm.GetDefaultService(); ds != "" {
			details := d.getBackendServiceDetails(ctx, lastSegment(ds), isGlobal, region)
			result.BackendServices = append(result.BackendServices, details.BackendServices...)
			result.HealthChecks = append(result.HealthChecks, details.HealthChecks...)
		}
	}
}

// lastSegment splits a URL by "/" and returns the last part (e.g. ".../instanceGroups/my-group" → "my-group").
func lastSegment(url string) string {
	parts := strings.Split(url, "/")
	return parts[len(parts)-1]
}

// uniqueStrings deduplicates a string slice while preserving order.
func uniqueStrings(items []string) []string {
	seen := make(map[string]bool)
	var result []string
	for _, item := range items {
		if !seen[item] {
			seen[item] = true
			result = append(result, item)
		}
	}
	if result == nil {
		result = []string{}
	}
	return result
}
