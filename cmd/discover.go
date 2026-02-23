package cmd

import (
	"encoding/json"
	"fmt"
	"os"

	"jotmap/pkg/auth"
	"jotmap/pkg/discovery"

	"github.com/spf13/cobra"
)

var projectID string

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

		d := discovery.New(projectID)
		topology, err := d.DiscoverAll()
		if err != nil {
			return err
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

		return nil
	},
}

func init() {
	rootCmd.AddCommand(discoverCmd)
	discoverCmd.Flags().StringVar(&projectID, "project", "", "GCP project ID (required)")
	discoverCmd.MarkFlagRequired("project")
}
