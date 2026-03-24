package initx

type InitxTopology struct {
	Source     string      `json:"source"` // path to the host config file
	HostRules  []HostRule  `json:"host_rules"`
	AppConfigs []AppConfig `json:"app_configs"`
	Includes   []AppConfig `json:"includes"`
}

// HostRule represents a single hostname-matching rule from the host config
type HostRule struct {
	Pattern    string       `json:"pattern"` // hostname glob
	Continue   bool         `json:"continue"` // controls rule evaluation flow
	Run        []string     `json:"run"`
	Registry   string       `json:"registry,omitempty"`
	Supervisor []Supervisor `json:"supervisor,omitempty"`
	AppConfig  *AppConfig   `json:"app_config,omitempty"`
}

// Supervisor represents a supervisor service entry.
type Supervisor struct {
	Name   string `json:"name"`
	Remove bool   `json:"remove"` // for "rm:" prefix
}

// AppConfig represents a parsed app/registry config file.
type AppConfig struct {
	Name   string      `json:"name"`
	Source string      `json:"source,omitempty"`
	Use    []AppConfig `json:"use,omitempty"` // contains nested AppConfig values
	Apt    AptConfig   `json:"apt,omitempty"`
	Paths  []PathConfig `json:"paths,omitempty"`
	Users  []UserConfig `json:"users,omitempty"`
	Mods   []Mod        `json:"mods,omitempty"`
}

// AptConfig holds apt install/purge package lists.
type AptConfig struct {
	Install []string `json:"install,omitempty"`
	Purge   []string `json:"purge,omitempty"`
}

// PathConfig represents a managed filesystem path.
type PathConfig struct {
	Path string `json:"path"`
	UID  *int   `json:"uid,omitempty"`
	GID  *int   `json:"gid,omitempty"`
}

// UserConfig represents a system user definition.
type UserConfig struct {
	Name string `json:"name"`
	UID  *int   `json:"uid,omitempty"`
	GID  *int   `json:"gid,omitempty"`
}

// Mod represents a runtime module with a pinned version.
type Mod struct {
	Name    string `json:"name"`
	Version string `json:"version"`
}

// --- Raw YAML structs (unexported, used only during parsing) ---

type rawHostRule struct {
	Hostname   string   `yaml:"hostname"`
	Continue   bool     `yaml:"continue"`
	Run        []string `yaml:"run"`
	Registry   string   `yaml:"registry"`
	Supervisor []string `yaml:"supervisor"`
}

type rawAppConfig struct {
	Use  []string `yaml:"use"`
	Apt  struct {
		Install []string `yaml:"install"`
		Purge   []string `yaml:"purge"`
	} `yaml:"apt"`
	Paths map[string]struct {
		UID int `yaml:"uid"`
		GID int `yaml:"gid"`
	} `yaml:"paths"`
	Users map[string]struct {
		UID int `yaml:"uid"`
		GID int `yaml:"gid"`
	} `yaml:"users"`
	Mods map[string]string `yaml:"mods"`
}
