export interface InitxTopology {
  source: string;
  host_rules: HostRule[];
  app_configs: AppConfig[];
  includes: AppConfig[];
}

export interface HostRule {
  pattern: string;
  continue: boolean;
  run: string[] | null;
  registry?: string;
  supervisor?: Supervisor[];
  app_config?: AppConfig;
}

export interface Supervisor {
  name: string;
  remove: boolean;
}

export interface AppConfig {
  name: string;
  source?: string;
  use?: AppConfig[];
  apt?: AptConfig;
  paths?: PathConfig[];
  users?: UserConfig[];
  mods?: Mod[];
}

export interface AptConfig {
  install?: string[];
  purge?: string[];
}

export interface PathConfig {
  path: string;
  uid?: number;
  gid?: number;
}

export interface UserConfig {
  name: string;
  uid?: number;
  gid?: number;
}

export interface Mod {
  name: string;
  version: string;
}
