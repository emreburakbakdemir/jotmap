package discovery

import (
	"context"
	"fmt"
	"strings"

	compute "cloud.google.com/go/compute/apiv1"
	computepb "cloud.google.com/go/compute/apiv1/computepb"
	"google.golang.org/api/iterator"
)

func (d *GCPDiscovery) DiscoverLoadBalancers(ctx context.Context) ([]LoadBalancer, error) {
	client, err := compute.NewForwardingRulesRESTClient(ctx)
	if err != nil {
		return nil, fmt.Errorf("creating forwarding rules client: %w", err)
	}
	defer client.Close()

	var results []LoadBalancer

	it := client.AggregatedList(ctx, &computepb.AggregatedListForwardingRulesRequest{
		Project: d.ProjectID,
	})

	for {
		pair, err := it.Next()
		if err == iterator.Done {
			break
		}
		if err != nil {
			return results, fmt.Errorf("listing forwarding rules: %w", err)
		}

		var lbType, region string
		if strings.HasPrefix(pair.Key, "regions/") {
			lbType = "regional"
			region = lastSegment(pair.Key)
		} else {
			lbType = "global"
		}

		for _, fr := range pair.Value.GetForwardingRules() {
			targetURL := ptrOrNil(fr.Target)
			bsURL := ptrOrNil(fr.BackendService)

			var details BackendServiceDetails
			if fr.Target != nil && fr.GetTarget() != "" {
				details = d.resolveTargetToDetails(ctx, fr.GetTarget(), lbType, region)
			} else if fr.BackendService != nil && fr.GetBackendService() != "" {
				bsName := lastSegment(fr.GetBackendService())
				details = d.getBackendServiceDetails(bsName)
			} else {
				details = BackendServiceDetails{
					BackendServices: []string{},
				}
			}

			lb := LoadBalancer{
				Name:                fr.GetName(),
				ID:                  fr.GetId(),
				IPAddress:           ptrOrNil(fr.IPAddress),
				Target:              targetURL,
				BackendService:      bsURL,
				Type:                lbType,
				Region:              region,
				BackendServiceNames: details.BackendServices,
				URLMap:              details.URLMap,
			}
			results = append(results, lb)
			if lbType == "global" {
				fmt.Fprintf(d.Progress, "  Found global load balancer: %s (%d backend services)\n",
					fr.GetName(), len(details.BackendServices))
			} else {
				fmt.Fprintf(d.Progress, "  Found regional load balancer: %s (region: %s, %d backend services)\n",
					fr.GetName(), region, len(details.BackendServices))
			}
		}
	}

	if results == nil {
		results = []LoadBalancer{}
	}
	return results, nil
}

func ptrOrNil(s *string) *string {
	if s == nil || *s == "" {
		return nil
	}
	return s
}
