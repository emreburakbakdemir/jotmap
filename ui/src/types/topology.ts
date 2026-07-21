export interface Topology {
  project_id: string;
  discovered_at: string;
  load_balancers: EmbeddedLoadBalancer[];
  backend_services: EmbeddedBackendService[];
  instance_groups: EmbeddedInstanceGroup[];
  instances: Instance[];
  health_checks: HealthCheck[];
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
