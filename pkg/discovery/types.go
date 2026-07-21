package discovery

import (
	"io"
	"os"
	"time"
)

// GCPDiscovery holds the project context and accumulates results.
type GCPDiscovery struct {
	ProjectID   string
	Progress    io.Writer // receives step-level log lines; defaults to os.Stdout
	raw         rawTopology
	DiscoveredAt time.Time
}

func New(projectID string) *GCPDiscovery {
	return &GCPDiscovery{
		ProjectID: projectID,
		Progress:  os.Stdout,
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

// rawTopology holds flat discovery results before embedding.
type rawTopology struct {
	ProjectID       string
	LoadBalancers   []LoadBalancer
	BackendServices []BackendService
	InstanceGroups  []InstanceGroup
	Instances       []Instance
	HealthChecks    []HealthCheck
	Firewalls       []Firewall
}

// Topology is the top-level output structure.
// Load balancers contain the full nested hierarchy (instance groups → instances + health checks).
// Backend services are listed separately with lightweight group references.
// Top-level arrays provide a flat inventory of all discovered resources.
type Topology struct {
	ProjectID       string                   `json:"project_id"`
	DiscoveredAt    time.Time                `json:"discovered_at"`
	LoadBalancers   []EmbeddedLoadBalancer   `json:"load_balancers"`
	BackendServices []EmbeddedBackendService `json:"backend_services"`
	InstanceGroups  []EmbeddedInstanceGroup  `json:"instance_groups"`
	Instances       []Instance               `json:"instances"`
	HealthChecks    []HealthCheck            `json:"health_checks"`
	Firewalls       []Firewall               `json:"firewalls"`
}

// Raw types (used during discovery)

type LoadBalancer struct {
	Name                string   `json:"name"`
	ID                  uint64   `json:"id,string"`
	IPAddress           *string  `json:"ip_address"`
	Target              *string  `json:"target"`
	BackendService      *string  `json:"backend_service"`
	Type                string   `json:"type"`
	Region              string   `json:"region,omitempty"`
	BackendServiceNames []string `json:"backend_service_names"`
	URLMap              *URLMap  `json:"url_map,omitempty"`
}

type BackendService struct {
	Name     string         `json:"name"`
	ID       uint64         `json:"id,string"`
	Protocol string         `json:"protocol"`
	Type     string         `json:"type"`
	Region   string         `json:"region,omitempty"`
	Backends     []BackendEntry `json:"backends"`
	HealthChecks []string       `json:"health_checks"`
}

type BackendEntry struct {
	Group string `json:"group"`
}

type InstanceGroup struct {
	Name       string   `json:"name"`
	ID         uint64   `json:"id,string"`
	Zone       string   `json:"zone"`
	Type       string   `json:"type"`
	TargetSize *int32   `json:"target_size,omitempty"` // Only for managed groups
	Size       *int32   `json:"size,omitempty"`	// Only for unmanaged groups
	Instances  []string `json:"instances"`
}

type Instance struct {
	Name        string      `json:"name"`
	ID          uint64      `json:"id,string"`
	Zone        string      `json:"zone"`
	MachineType *string     `json:"machine_type"`
	Status      string      `json:"status"`
	Tags        []string    `json:"tags,omitempty"`
	Initx       *InitxMatch `json:"initx,omitempty"`
	Firewalls   []Firewall  `json:"firewalls,omitempty"`
}

type InitxMatch struct {
	Run        []string     `json:"run,omitempty"`
	Registry   string       `json:"registry,omitempty"`
	Supervisor []Supervisor `json:"supervisor,omitempty"`
}

type Supervisor struct {
	Name   string `json:"name"`
	Remove bool   `json:"remove"`
}

type HealthCheck struct {
	Name               string  `json:"name"`
	ID                 uint64  `json:"id,string"`
	Type               string  `json:"type"`
	Region             string  `json:"region,omitempty"`
	Protocol           *string `json:"protocol"`
	Port               *int32  `json:"port"`
	RequestPath        *string `json:"request_path"`
	CheckIntervalSec   *int32  `json:"check_interval_sec"`
	TimeoutSec         *int32  `json:"timeout_sec"`
	HealthyThreshold   *int32  `json:"healthy_threshold"`
	UnhealthyThreshold *int32  `json:"unhealthy_threshold"`
}

// Embedded types (used in final output with inline children)

// EmbeddedInstanceGroup contains full Instance objects inline.
type EmbeddedInstanceGroup struct {
	Name       string     `json:"name"`
	ID         uint64     `json:"id,string"`
	Zone       string     `json:"zone"`
	Type       string     `json:"type"`
	TargetSize *int32     `json:"target_size,omitempty"`
	Size       *int32     `json:"size,omitempty"`
	Instances  []Instance `json:"instances"`
}

// EmbeddedBackendEntry contains a full instance group with inline instances.
type EmbeddedBackendEntry struct {
	Group EmbeddedInstanceGroup `json:"group"`
}

// EmbeddedBackendService lists its backend instance groups with full inline instances.
type EmbeddedBackendService struct {
	Name     string                 `json:"name"`
	ID       uint64                 `json:"id,string"`
	Protocol string                 `json:"protocol"`
	Type     string                 `json:"type"`
	Region   string                 `json:"region,omitempty"`
	Backends     []EmbeddedBackendEntry `json:"backends"`
	HealthChecks []HealthCheck          `json:"health_checks"`
}

// EmbeddedLoadBalancer contains the full nested hierarchy:
// backend services (with full instance groups, instances, and health checks) inline.
type EmbeddedLoadBalancer struct {
	Name            string                   `json:"name"`
	ID              uint64                   `json:"id,string"`
	IPAddress       *string                  `json:"ip_address"`
	Target          *string                  `json:"target"`
	Type            string                   `json:"type"`
	Region          string                   `json:"region,omitempty"`
	BackendServices []EmbeddedBackendService `json:"backend_services"`
	URLMap          *URLMap                  `json:"url_map,omitempty"`
}

// FirewallAllowed holds a permitted protocol+ports combination.
type FirewallAllowed struct {
	Protocol string   `json:"protocol"`
	Ports    []string `json:"ports,omitempty"`
}

// FirewallDenied holds a denied protocol+ports combination.
type FirewallDenied struct {
	Protocol string   `json:"protocol"`
	Ports    []string `json:"ports,omitempty"`
}

// Firewall represents a single VPC firewall rule.
type Firewall struct {
	Name         string            `json:"name"`
	ID           uint64            `json:"id,string"`
	Network      string            `json:"network"`
	Direction    string            `json:"direction"`
	Priority     int32             `json:"priority"`
	Disabled     bool              `json:"disabled"`
	SourceRanges []string          `json:"source_ranges,omitempty"`
	DestRanges   []string          `json:"dest_ranges,omitempty"`
	SourceTags   []string          `json:"source_tags,omitempty"`
	TargetTags   []string          `json:"target_tags,omitempty"`
	Allowed      []FirewallAllowed `json:"allowed,omitempty"`
	Denied       []FirewallDenied  `json:"denied,omitempty"`
}

// URLMapPathRule holds a single path rule from a URL map path matcher.
type URLMapPathRule struct {
	Paths          []string `json:"paths"`
	BackendService string   `json:"backend_service"`
}

// URLMapPathMatcher holds one path matcher from a URL map.
type URLMapPathMatcher struct {
	Name           string           `json:"name,omitempty"`
	DefaultService string           `json:"default_service,omitempty"`
	PathRules      []URLMapPathRule `json:"path_rules,omitempty"`
}

// URLMap holds the resolved URL map attached to a load balancer.
type URLMap struct {
	Name           string              `json:"name"`
	DefaultService string              `json:"default_service,omitempty"`
	PathMatchers   []URLMapPathMatcher `json:"path_matchers,omitempty"`
}

// BackendServiceDetails is used internally by the resolver.
type BackendServiceDetails struct {
	BackendServices []string
	URLMap          *URLMap
}
