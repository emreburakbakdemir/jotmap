package discovery

import (
	"context"
	"fmt"
	"strings"

	compute "cloud.google.com/go/compute/apiv1"
	computepb "cloud.google.com/go/compute/apiv1/computepb"
	"google.golang.org/api/iterator"
)

func (d *GCPDiscovery) DiscoverInstances(ctx context.Context) ([]Instance, error) {
	client, err := compute.NewInstancesRESTClient(ctx)
	if err != nil {
		return nil, fmt.Errorf("creating instances client: %w", err)
	}
	defer client.Close()

	var results []Instance

	it := client.AggregatedList(ctx, &computepb.AggregatedListInstancesRequest{
		Project: d.ProjectID,
	})

	for {
		pair, err := it.Next()
		if err == iterator.Done {
			break
		}
		if err != nil {
			return results, fmt.Errorf("listing instances: %w", err)
		}

		zone := lastSegment(pair.Key)
		for _, inst := range pair.Value.GetInstances() {
			var machineType *string
			if mt := inst.GetMachineType(); mt != "" {
				parts := strings.Split(mt, "/")
				short := parts[len(parts)-1]
				machineType = &short
			}

			results = append(results, Instance{
				Name:        inst.GetName(),
				ID:          inst.GetId(),
				Zone:        zone,
				MachineType: machineType,
				Status:      inst.GetStatus(),
				Tags:        inst.GetTags().GetItems(),
			})
			fmt.Fprintf(d.Progress, "  Found instance: %s (zone: %s, status: %s)\n",
				inst.GetName(), zone, inst.GetStatus())
		}
	}

	if results == nil {
		results = []Instance{}
	}
	return results, nil
}
