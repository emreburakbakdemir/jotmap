package discovery

import (
	"context"
	"fmt"
	"strings"

	compute "cloud.google.com/go/compute/apiv1"
	computepb "cloud.google.com/go/compute/apiv1/computepb"
	"google.golang.org/api/iterator"
)

func (d *GCPDiscovery) DiscoverHealthChecks(ctx context.Context) ([]HealthCheck, error) {
	client, err := compute.NewHealthChecksRESTClient(ctx)
	if err != nil {
		return nil, fmt.Errorf("creating health checks client: %w", err)
	}
	defer client.Close()

	var results []HealthCheck

	it := client.AggregatedList(ctx, &computepb.AggregatedListHealthChecksRequest{
		Project: d.ProjectID,
	})

	for {
		pair, err := it.Next()
		if err == iterator.Done {
			break
		}
		if err != nil {
			return results, fmt.Errorf("listing health checks: %w", err)
		}

		var hcType, region string
		if strings.HasPrefix(pair.Key, "regions/") {
			hcType = "regional"
			region = lastSegment(pair.Key)
		} else {
			hcType = "global"
		}

		for _, hc := range pair.Value.GetHealthChecks() {
			hcData := parseHealthCheck(hc, hcType, region)
			results = append(results, hcData)
			if hcType == "global" {
				fmt.Fprintf(d.Progress, "  Found global health check: %s (%s:%s)\n",
					hcData.Name, ptrStr(hcData.Protocol), ptrInt32(hcData.Port))
			} else {
				fmt.Fprintf(d.Progress, "  Found regional health check: %s (%s:%s, region: %s)\n",
					hcData.Name, ptrStr(hcData.Protocol), ptrInt32(hcData.Port), region)
			}
		}
	}

	if results == nil {
		results = []HealthCheck{}
	}
	return results, nil
}

func parseHealthCheck(hc *computepb.HealthCheck, hcType, region string) HealthCheck {
	var protocol *string
	var port *int32
	var requestPath *string

	if tcp := hc.GetTcpHealthCheck(); tcp != nil {
		p := "TCP"
		protocol = &p
		if tcp.Port != nil {
			v := int32(tcp.GetPort())
			port = &v
		}
	} else if http := hc.GetHttpHealthCheck(); http != nil {
		p := "HTTP"
		protocol = &p
		if http.Port != nil {
			v := int32(http.GetPort())
			port = &v
		}
		if http.RequestPath != nil {
			rp := http.GetRequestPath()
			requestPath = &rp
		}
	} else if https := hc.GetHttpsHealthCheck(); https != nil {
		p := "HTTPS"
		protocol = &p
		if https.Port != nil {
			v := int32(https.GetPort())
			port = &v
		}
		if https.RequestPath != nil {
			rp := https.GetRequestPath()
			requestPath = &rp
		}
	} else if grpc := hc.GetGrpcHealthCheck(); grpc != nil {
		p := "GRPC"
		protocol = &p
		if grpc.Port != nil {
			v := int32(grpc.GetPort())
			port = &v
		}
	} else if ssl := hc.GetSslHealthCheck(); ssl != nil {
		p := "SSL"
		protocol = &p
		if ssl.Port != nil {
			v := int32(ssl.GetPort())
			port = &v
		}
	}

	result := HealthCheck{
		Name:        hc.GetName(),
		ID:          hc.GetId(),
		Type:        hcType,
		Protocol:    protocol,
		Port:        port,
		RequestPath: requestPath,
	}

	if region != "" {
		result.Region = region
	}

	if hc.CheckIntervalSec != nil {
		v := int32(hc.GetCheckIntervalSec())
		result.CheckIntervalSec = &v
	}
	if hc.TimeoutSec != nil {
		v := int32(hc.GetTimeoutSec())
		result.TimeoutSec = &v
	}
	if hc.HealthyThreshold != nil {
		v := int32(hc.GetHealthyThreshold())
		result.HealthyThreshold = &v
	}
	if hc.UnhealthyThreshold != nil {
		v := int32(hc.GetUnhealthyThreshold())
		result.UnhealthyThreshold = &v
	}

	return result
}

func ptrStr(s *string) string {
	if s == nil {
		return "<nil>"
	}
	return *s
}

func ptrInt32(i *int32) string {
	if i == nil {
		return "<nil>"
	}
	return fmt.Sprintf("%d", *i)
}
