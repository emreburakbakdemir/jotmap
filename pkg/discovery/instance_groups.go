package discovery

import (
	"context"
	"fmt"
	"strings"

	compute "cloud.google.com/go/compute/apiv1"
	computepb "cloud.google.com/go/compute/apiv1/computepb"
	"google.golang.org/api/iterator"
)

func (d *GCPDiscovery) DiscoverInstanceGroups(ctx context.Context) ([]InstanceGroup, error) {
	var results []InstanceGroup

	// Track managed group names per zone for deduplication
	managedNames := make(map[string]map[string]bool)

	// Phase 1: Discover managed instance groups
	managedClient, err := compute.NewInstanceGroupManagersRESTClient(ctx)
	if err != nil {
		return nil, fmt.Errorf("creating instance group managers client: %w", err)
	}
	defer managedClient.Close()

	managedIt := managedClient.AggregatedList(ctx, &computepb.AggregatedListInstanceGroupManagersRequest{
		Project: d.ProjectID,
	})

	for {
		pair, err := managedIt.Next()
		if err == iterator.Done {
			break
		}
		if err != nil {
			return results, fmt.Errorf("listing managed instance groups: %w", err)
		}

		zone := lastSegment(pair.Key)
		for _, ig := range pair.Value.GetInstanceGroupManagers() {
			instances := d.listManagedInstanceNames(ctx, managedClient, zone, ig.GetName())

			targetSize := int32(ig.GetTargetSize())
			results = append(results, InstanceGroup{
				Name:       ig.GetName(),
				ID:         ig.GetId(),
				Zone:       zone,
				Type:       "managed",
				TargetSize: &targetSize,
				Instances:  instances,
			})
			fmt.Fprintf(d.Progress, "Found managed instance group: %s (zone: %s, %d instances)\n",
				ig.GetName(), zone, len(instances))

			if managedNames[zone] == nil {
				managedNames[zone] = make(map[string]bool)
			}
			managedNames[zone][ig.GetName()] = true
		}
	}

	// Phase 2: Discover unmanaged instance groups, skipping managed ones
	unmanagedClient, err := compute.NewInstanceGroupsRESTClient(ctx)
	if err != nil {
		return results, fmt.Errorf("creating instance groups client: %w", err)
	}
	defer unmanagedClient.Close()

	unmanagedIt := unmanagedClient.AggregatedList(ctx, &computepb.AggregatedListInstanceGroupsRequest{
		Project: d.ProjectID,
	})

	for {
		pair, err := unmanagedIt.Next()
		if err == iterator.Done {
			break
		}
		if err != nil {
			return results, fmt.Errorf("listing unmanaged instance groups: %w", err)
		}

		zone := lastSegment(pair.Key)
		for _, ig := range pair.Value.GetInstanceGroups() {
			if managedNames[zone][ig.GetName()] {
				continue
			}

			instances := d.listUnmanagedInstanceNames(ctx, unmanagedClient, zone, ig.GetName())
			size := int32(ig.GetSize())
			results = append(results, InstanceGroup{
				Name:      ig.GetName(),
				ID:        ig.GetId(),
				Zone:      zone,
				Type:      "unmanaged",
				Size:      &size,
				Instances: instances,
			})
			fmt.Fprintf(d.Progress, "Found unmanaged instance group: %s (zone: %s, %d instances)\n",
				ig.GetName(), zone, len(instances))
		}
	}

	if results == nil {
		results = []InstanceGroup{}
	}
	return results, nil
}

func (d *GCPDiscovery) listManagedInstanceNames(ctx context.Context,
	client *compute.InstanceGroupManagersClient, zone, name string) []string {

	var names []string
	it := client.ListManagedInstances(ctx, &computepb.ListManagedInstancesInstanceGroupManagersRequest{
		Project:              d.ProjectID,
		Zone:                 zone,
		InstanceGroupManager: name,
	})
	for {
		mi, err := it.Next()
		if err != nil {
			break
		}
		inst := mi.GetInstance()
		if inst != "" {
			parts := strings.Split(inst, "/")
			names = append(names, parts[len(parts)-1])
		}
	}
	if names == nil {
		names = []string{}
	}
	return names
}

func (d *GCPDiscovery) listUnmanagedInstanceNames(ctx context.Context,
	client *compute.InstanceGroupsClient, zone, name string) []string {

	var names []string
	it := client.ListInstances(ctx, &computepb.ListInstancesInstanceGroupsRequest{
		Project:                                     d.ProjectID,
		Zone:                                        zone,
		InstanceGroup:                               name,
		InstanceGroupsListInstancesRequestResource: &computepb.InstanceGroupsListInstancesRequest{},
	})
	for {
		gi, err := it.Next()
		if err != nil {
			break
		}
		inst := gi.GetInstance()
		if inst != "" {
			parts := strings.Split(inst, "/")
			names = append(names, parts[len(parts)-1])
		}
	}
	if names == nil {
		names = []string{}
	}
	return names
}
