export interface Topology {
  project_id: string;
  discovered_at: string;
  load_balancers: EmbeddedLoadBalancer[];
  backend_services: EmbeddedBackendService[];
  instance_groups: EmbeddedInstanceGroup[];
  instances: Instance[];
  health_checks: HealthCheck[];
  firewalls: Firewall[];
}

export interface EmbeddedLoadBalancer {
  name: string;
  id: string;
  ip_address: string | null;
  target: string | null;
  type: string;              // "global" | "regional"
  region?: string;
  backend_services: EmbeddedBackendService[];
}

export interface EmbeddedBackendService {
  name: string;
  id: string;
  protocol: string;          // "TCP" | "HTTP" | "HTTPS" | "SSL"
  type: string;
  region?: string;
  backends: EmbeddedBackendEntry[];
  health_checks: HealthCheck[];
}

export interface EmbeddedBackendEntry {
  group: EmbeddedInstanceGroup;
}

export interface EmbeddedInstanceGroup {
  name: string;
  id: string;
  zone: string;
  type: string;              // "managed" | "unmanaged"
  target_size?: number;
  size?: number;
  instances: Instance[];
}

export interface Instance {
  name: string;
  id: string;
  zone: string;
  machine_type: string | null;
  status: string;            // "RUNNING" | "TERMINATED" | "STOPPED"
  tags?: string[];
  initx?: InitxMatch;
  firewalls?: Firewall[];
}

export interface InitxMatch {
  run?: string[];
  registry?: string;
  supervisor?: Supervisor[];
}

export interface Supervisor {
  name: string;
  remove: boolean;
}

export interface FirewallAllowed {
  protocol: string;
  ports?: string[];
}

export interface FirewallDenied {
  protocol: string;
  ports?: string[];
}

export interface Firewall {
  name: string;
  id: string;
  network: string;
  direction: string;
  priority: number;
  disabled: boolean;
  source_ranges?: string[];
  dest_ranges?: string[];
  source_tags?: string[];
  target_tags?: string[];
  allowed?: FirewallAllowed[];
  denied?: FirewallDenied[];
}

export interface HealthCheck {
  name: string;
  id: string;
  type: string;
  region?: string;
  protocol: string | null;
  port: number | null;
  request_path: string | null;
  check_interval_sec: number | null;
  timeout_sec: number | null;
  healthy_threshold: number | null;
  unhealthy_threshold: number | null;
}