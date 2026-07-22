package discovery

import (
	"context"
	"fmt"
	"time"
)

// DiscoverAll runs all discovery methods sequentially, embeds resources and returns the complete topology.
func (d *GCPDiscovery) DiscoverAll() (*Topology, error) {
	ctx := context.Background()
	fmt.Fprintf(d.Progress, "Discovering infrastructure in project: %s\n", d.ProjectID)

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
		{"firewalls", func(ctx context.Context) error {
			results, err := d.DiscoverFirewalls(ctx)
			if err != nil {
				return err
			}
			d.raw.Firewalls = results
			return nil
		}},
	}

	for _, step := range steps {
		fmt.Fprintf(d.Progress, "\nDiscovering %s...\n", step.name)
		if err := step.fn(ctx); err != nil {
			fmt.Fprintf(d.Progress, "Error discovering %s: %v\n", step.name, err)
		}
	}

	instances := correlateFirewalls(d.raw.Instances, d.raw.Firewalls)

	fmt.Fprintf(d.Progress, "\nEmbedding inline resources...\n")
	embeddedBS, embeddedLBs, embeddedGroups := embedResources(
		d.Progress,
		instances,
		d.raw.InstanceGroups,
		d.raw.BackendServices,
		d.raw.HealthChecks,
		d.raw.LoadBalancers,
	)

	now := time.Now().UTC()
	d.DiscoveredAt = now
	fmt.Fprintf(d.Progress, "\nDiscovery complete!\n")
	return &Topology{
		ProjectID:       d.ProjectID,
		DiscoveredAt:    now,
		LoadBalancers:   embeddedLBs,
		BackendServices: embeddedBS,
		InstanceGroups:  embeddedGroups,
		Instances:       instances,
		HealthChecks:    d.raw.HealthChecks,
		Firewalls:       d.raw.Firewalls,
	}, nil
}
