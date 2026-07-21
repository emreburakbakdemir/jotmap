package discovery

import (
	"context"
	"fmt"

	compute "cloud.google.com/go/compute/apiv1"
	computepb "cloud.google.com/go/compute/apiv1/computepb"
	"google.golang.org/api/iterator"
)

func (d *GCPDiscovery) DiscoverFirewalls(ctx context.Context) ([]Firewall, error) {
	client, err := compute.NewFirewallsRESTClient(ctx)
	if err != nil {
		return nil, fmt.Errorf("creating firewalls client: %w", err)
	}
	defer client.Close()

	var results []Firewall

	it := client.List(ctx, &computepb.ListFirewallsRequest{
		Project: d.ProjectID,
	})

	for {
		fw, err := it.Next()
		if err == iterator.Done {
			break
		}
		if err != nil {
			return results, fmt.Errorf("listing firewalls: %w", err)
		}

		f := Firewall{
			Name:         fw.GetName(),
			ID:           fw.GetId(),
			Network:      lastSegment(fw.GetNetwork()),
			Direction:    fw.GetDirection(),
			Priority:     fw.GetPriority(),
			Disabled:     fw.GetDisabled(),
			SourceRanges: fw.GetSourceRanges(),
			DestRanges:   fw.GetDestinationRanges(),
			SourceTags:   fw.GetSourceTags(),
			TargetTags:   fw.GetTargetTags(),
		}

		for _, a := range fw.GetAllowed() {
			f.Allowed = append(f.Allowed, FirewallAllowed{
				Protocol: a.GetIPProtocol(),
				Ports:    a.GetPorts(),
			})
		}
		for _, dn := range fw.GetDenied() {
			f.Denied = append(f.Denied, FirewallDenied{
				Protocol: dn.GetIPProtocol(),
				Ports:    dn.GetPorts(),
			})
		}

		results = append(results, f)
		fmt.Fprintf(d.Progress, "  Found firewall: %s (direction: %s, priority: %d)\n",
			f.Name, f.Direction, f.Priority)
	}

	if results == nil {
		results = []Firewall{}
	}
	return results, nil
}

// correlateFirewalls attaches matching firewall rules to each instance based on network tags.
// A firewall rule applies to an instance if targetTags is empty (applies to all) or
// if any of the instance's tags appear in the rule's targetTags.
func correlateFirewalls(instances []Instance, firewalls []Firewall) []Instance {
	result := make([]Instance, len(instances))
	for i, inst := range instances {
		inst.Firewalls = []Firewall{}
		for _, fw := range firewalls {
			if len(fw.TargetTags) == 0 {
				inst.Firewalls = append(inst.Firewalls, fw)
				continue
			}
			for _, instTag := range inst.Tags {
				for _, fwTag := range fw.TargetTags {
					if instTag == fwTag {
						inst.Firewalls = append(inst.Firewalls, fw)
						goto nextFirewall
					}
				}
			}
		nextFirewall:
		}
		result[i] = inst
	}
	return result
}
