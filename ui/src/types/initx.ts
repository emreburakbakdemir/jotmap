export interface InitxTopology {
  source: string;
  initx_rules: InitxRule[];
  pkgx_configs: PkgxConfig[];
  includes: PkgxConfig[];
}

export interface InitxRule {
  pattern: string;
  continue: boolean;
  run: string[] | null;
  registry?: string;
  supervisor?: Supervisor[];
  pkgx_config?: PkgxConfig;
}

export interface Supervisor {
  name: string;
  remove: boolean;
}

export interface PkgxConfig {
  name: string;
  source?: string;  // git:// URI for includes
  use?: PkgxConfig[];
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
