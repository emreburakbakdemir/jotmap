package discovery

import (
	"context"
	"fmt"
)

func New(projectID string) *GCPDiscovery { // Constructor
	return &GCPDiscovery{
		ProjectID: projectID,
		raw: rawTopology{
			ProjectID:       projectID,
			LoadBalancers:   []LoadBalancer{},
			BackendServices: []BackendService{},
			InstanceGroups:  []InstanceGroup{},
			Instances:       []Instance{},
			HealthChecks:    []HealthCheck{},
		},
	}
}

// DiscoverAll runs all discovery methods sequentially, embeds resources and returns the complete topology.
func (d *GCPDiscovery) DiscoverAll() (*Topology, error) {
	ctx := context.Background()
	fmt.Printf("Discovering infrastructure in project: %s\n", d.ProjectID)

	steps := []struct {
		name string
		fn   func(ctx context.Context) error
	}{
		{"backend services", func(ctx context.Context) error {
			results, err := d.DiscoverBackendServices(ctx)
			if err != nil {
				return err
			}
			d.raw.BackendServices = results
			return nil
		}},
		{"instance groups", func(ctx context.Context) error {
			results, err := d.DiscoverInstanceGroups(ctx)
			if err != nil {
				return err
			}
			d.raw.InstanceGroups = results
			return nil
		}},
		{"VM instances", func(ctx context.Context) error {
			results, err := d.DiscoverInstances(ctx)
			if err != nil {
				return err
			}
			d.raw.Instances = results
			return nil
		}},
		{"health checks", func(ctx context.Context) error {
			results, err := d.DiscoverHealthChecks(ctx)
			if err != nil {
				return err
			}
			d.raw.HealthChecks = results
			return nil
		}},
		{"load balancers", func(ctx context.Context) error {
			results, err := d.DiscoverLoadBalancers(ctx)
			if err != nil {
				return err
			}
			d.raw.LoadBalancers = results
			return nil
		}},
	}

	for _, step := range steps {
		fmt.Printf("\nDiscovering %s...\n", step.name)
		if err := step.fn(ctx); err != nil {
			fmt.Printf("Error discovering %s: %v\n", step.name, err)
		}
	}

	fmt.Println("\nEmbedding inline resources...")
	embeddedBS, embeddedLBs, embeddedGroups := embedResources(
		d.raw.Instances,
		d.raw.InstanceGroups,
		d.raw.BackendServices,
		d.raw.HealthChecks,
		d.raw.LoadBalancers,
	)

	fmt.Println("\nDiscovery complete!")
	return &Topology{
		ProjectID:       d.ProjectID,
		LoadBalancers:   embeddedLBs,
		BackendServices: embeddedBS,
		InstanceGroups:  embeddedGroups,
		Instances:       d.raw.Instances,
		HealthChecks:    d.raw.HealthChecks,
	}, nil
}
