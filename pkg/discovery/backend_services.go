package discovery

import (
	"context"
	"fmt"
	"strings"

	compute "cloud.google.com/go/compute/apiv1"
	computepb "cloud.google.com/go/compute/apiv1/computepb"
	"google.golang.org/api/iterator"
)

func (d *GCPDiscovery) DiscoverBackendServices(ctx context.Context) ([]BackendService, error) {
	client, err := compute.NewBackendServicesRESTClient(ctx)
	if err != nil {
		return nil, fmt.Errorf("creating backend services client: %w", err)
	}
	defer client.Close()

	var results []BackendService

	it := client.AggregatedList(ctx, &computepb.AggregatedListBackendServicesRequest{
		Project: d.ProjectID,
	})

	for {
		pair, err := it.Next()
		if err == iterator.Done {
			break
		}
		if err != nil {
			return results, fmt.Errorf("listing backend services: %w", err)
		}

		var bsType, region string
		if strings.HasPrefix(pair.Key, "regions/") {
			bsType = "regional"
			region = lastSegment(pair.Key)
		} else {
			bsType = "global"
		}

		for _, bs := range pair.Value.GetBackendServices() {
			hcNames := make([]string, 0, len(bs.GetHealthChecks()))
			for _, hcURL := range bs.GetHealthChecks() {
				hcNames = append(hcNames, lastSegment(hcURL))
			}

			bsData := BackendService{
				Name:         bs.GetName(),
				ID:           bs.GetId(),
				Protocol:     bs.GetProtocol(),
				Type:         bsType,
				Region:       region,
				Backends:     []BackendEntry{},
				HealthChecks: hcNames,
			}

			for _, backend := range bs.GetBackends() {
				if backend.GetGroup() != "" {
					bsData.Backends = append(bsData.Backends, BackendEntry{
						Group: backend.GetGroup(),
					})
				}
			}

			results = append(results, bsData)
			if bsType == "global" {
				fmt.Fprintf(d.Progress, "  Found global backend service: %s\n", bs.GetName())
			} else {
				fmt.Fprintf(d.Progress, "  Found regional backend service: %s (region: %s)\n", bs.GetName(), region)
			}
		}
	}

	if results == nil {
		results = []BackendService{}
	}
	return results, nil
}
