package cmd

import (
	"encoding/json"
	"fmt"
	"os"
	"os/signal"
	"syscall"
	"time"

	"jotmap/pkg/auth"
	"jotmap/pkg/correlate"
	"jotmap/pkg/discovery"
	"jotmap/pkg/initx"

	"github.com/spf13/cobra"
)

var (
	projectID     string
	watch         bool
	interval      time.Duration
	correlatePath string
)

func runDiscovery(projectID string) error {
	d := discovery.New(projectID)
	topology, err := d.DiscoverAll()
	if err != nil {
		return err
	}

	if correlatePath != "" {
		rules, err := initx.ParseRules(correlatePath)
		if err != nil {
			return fmt.Errorf("failed to parse initx rules: %w", err)
		}
		correlate.Correlate(topology, rules)
		fmt.Printf("\nCorrelated %d instances with %d initx rules\n", len(topology.Instances), len(rules))
	}

	outputFile := fmt.Sprintf("topology_%s.json", projectID)
	data, err := json.MarshalIndent(topology, "", "  ")
	if err != nil {
		return fmt.Errorf("failed to marshal topology: %w", err)
	}
	if err := os.WriteFile(outputFile, data, 0644); err != nil {
		return fmt.Errorf("failed to write output file: %w", err)
	}
	if err := os.WriteFile(fmt.Sprintf("ui/public/data/topology_%s.json", projectID), data, 0644); err != nil {
		return fmt.Errorf("failed to write output file: %w", err)
	}

	fmt.Println("\n============================================================")
	fmt.Printf("Topology saved to: %s\n", outputFile)
	fmt.Println("============================================================")

	fmt.Println("\nSummary:")
	fmt.Printf("  Load Balancers:   %d\n", len(topology.LoadBalancers))
	fmt.Printf("  Backend Services: %d\n", len(topology.BackendServices))
	fmt.Printf("  Instance Groups:  %d\n", len(topology.InstanceGroups))
	fmt.Printf("  VM Instances:     %d\n", len(topology.Instances))
	fmt.Printf("  Health Checks:    %d\n", len(topology.HealthChecks))
	fmt.Printf("  Firewalls:	    %d\n", len(topology.Firewalls))

	return nil
}

var discoverCmd = &cobra.Command{
	Use:   "discover",
	Short: "Discover GCP infrastructure topology",
	RunE: func(cmd *cobra.Command, args []string) error {
		fmt.Println("============================================================")
		fmt.Println("JotMap - GCP Infrastructure Discovery")
		fmt.Println("============================================================")

		fmt.Println("\nChecking GCP authentication...")
		if err := auth.Check(); err != nil {
			fmt.Printf("Authentication issue: %v\n", err)
			if !auth.Setup() {
				return fmt.Errorf("please authenticate and try again")
			}
			if err := auth.Check(); err != nil {
				return fmt.Errorf("authentication still failing: %v", err)
			}
		}
		fmt.Println("Authentication OK")

		if err := runDiscovery(projectID); err != nil {
			return err
		}

		if watch {
			ticker := time.NewTicker(interval)
			defer ticker.Stop()

			sigCh := make(chan os.Signal, 1)
			signal.Notify(sigCh, syscall.SIGINT, syscall.SIGTERM)

			fmt.Printf("\nWatching for changes every %s (Ctrl+C to stop)...\n", interval)
			for {
				select {
				case <-ticker.C:
					fmt.Printf("\n[%s] Running discovery...\n", time.Now().Format(time.RFC3339))
					if err := runDiscovery(projectID); err != nil {
						fmt.Printf("Discovery error: %v\n", err)
					}
				case <-sigCh:
					fmt.Println("\nStopping watch mode.")
					return nil
				}
			}
		}

		return nil
	},
}

func init() {
	rootCmd.AddCommand(discoverCmd)
	discoverCmd.Flags().StringVar(&projectID, "project", "", "GCP project ID (required)")
	discoverCmd.MarkFlagRequired("project")
	discoverCmd.Flags().BoolVar(&watch, "watch", false, "Run discovery periodically")
	discoverCmd.Flags().DurationVar(&interval, "interval", 10*time.Minute, "Interval between discovery runs (requires --watch)")
	discoverCmd.Flags().StringVar(&correlatePath, "correlate", "", "Path to initx.yml for hostname correlation")
}
