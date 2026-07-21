package discovery

import (
	"context"
	"strings"

	compute "cloud.google.com/go/compute/apiv1"
	computepb "cloud.google.com/go/compute/apiv1/computepb"
)

// getBackendServiceDetails returns a BackendServiceDetails with the given backend service name.
func (d *GCPDiscovery) getBackendServiceDetails(bsName string) BackendServiceDetails {
	return BackendServiceDetails{
		BackendServices: []string{bsName},
	}
}

// resolveTargetToDetails dispatches on proxy type in the target URL, follows the chain to backend services, and returns collected instance groups + health checks.
func (d *GCPDiscovery) resolveTargetToDetails(ctx context.Context,
	targetURL string, lbType string, region string) BackendServiceDetails {

	result := BackendServiceDetails{
		BackendServices: []string{},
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
			return d.getBackendServiceDetails(lastSegment(svc))
		}
		return result

	case strings.Contains(targetURL, "targetPools"):
		return result

	case strings.Contains(targetURL, "backendServices"):
		return d.getBackendServiceDetails(targetName)

	default:
		return result
	}

	if urlMapURL != "" {
		urlMap := d.resolveURLMap(ctx, urlMapURL, region, &result)
		result.URLMap = urlMap
	}

	result.BackendServices = uniqueStrings(result.BackendServices)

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

// resolveURLMap fetches a URL map, accumulates backend service names, and returns the structured URLMap.
func (d *GCPDiscovery) resolveURLMap(ctx context.Context,
	urlMapURL, region string, result *BackendServiceDetails) *URLMap {

	urlMapName := lastSegment(urlMapURL)
	isGlobal := strings.Contains(urlMapURL, "global")

	var urlMap *computepb.UrlMap
	var err error

	if isGlobal {
		client, cerr := compute.NewUrlMapsRESTClient(ctx)
		if cerr != nil {
			return nil
		}
		defer client.Close()
		urlMap, err = client.Get(ctx, &computepb.GetUrlMapRequest{
			Project: d.ProjectID,
			UrlMap:  urlMapName,
		})
	} else {
		client, cerr := compute.NewRegionUrlMapsRESTClient(ctx)
		if cerr != nil {
			return nil
		}
		defer client.Close()
		urlMap, err = client.Get(ctx, &computepb.GetRegionUrlMapRequest{
			Project: d.ProjectID,
			Region:  region,
			UrlMap:  urlMapName,
		})
	}

	if err != nil {
		return nil
	}

	out := &URLMap{
		Name: urlMapName,
	}

	if ds := urlMap.GetDefaultService(); ds != "" {
		out.DefaultService = lastSegment(ds)
		result.BackendServices = append(result.BackendServices, out.DefaultService)
	}

	for _, pm := range urlMap.GetPathMatchers() {
		matcher := URLMapPathMatcher{
			Name: pm.GetName(),
		}
		if ds := pm.GetDefaultService(); ds != "" {
			matcher.DefaultService = lastSegment(ds)
			result.BackendServices = append(result.BackendServices, matcher.DefaultService)
		}
		for _, pr := range pm.GetPathRules() {
			bsName := lastSegment(pr.GetService())
			result.BackendServices = append(result.BackendServices, bsName)
			matcher.PathRules = append(matcher.PathRules, URLMapPathRule{
				Paths:          pr.GetPaths(),
				BackendService: bsName,
			})
		}
		out.PathMatchers = append(out.PathMatchers, matcher)
	}

	return out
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
