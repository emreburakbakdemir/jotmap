package cmd

import (
	"encoding/json"
	"fmt"
	"os"

	"jotmap/pkg/initx"

	"github.com/spf13/cobra"
)

var (
	configPath 		string
	appsDir			string
	includesDir		string
)

var initxCmd = &cobra.Command{
	Use:	"initx",
	Short:	"Parse initx host config and produce topology JSON",
	RunE:	func(cmd *cobra.Command, args []string) error {
		fmt.Println("=================================")
		fmt.Println("JotMap - initx Config Discovery")
		fmt.Println("=================================")

		resolver := initx.NewResolver(appsDir, includesDir)
		d := initx.New(configPath, resolver)

		topology, err := d.ParseAll()
		if err != nil {
			return err
		}

		data, err := json.MarshalIndent(topology, "", "	")
		if err != nil {
			return fmt.Errorf("failed to marshall topology: %w", err)
		}

		outputFile := "initx_topology.json"
		if err := os.WriteFile(outputFile, data, 0644); err != nil {
			return fmt.Errorf("failed to write output file: %w", err)
		}
		if err := os.WriteFile("ui/public/data/initx_topology.json", data, 0644); err != nil {
			return fmt.Errorf("failed to write ui output file: %w", err)
		}

		fmt.Println("\n============================================================")
		fmt.Printf("Topology saved to: %s\n", outputFile)
		fmt.Println("============================================================")

		return nil
	},
}

func init() {
	rootCmd.AddCommand(initxCmd)
	initxCmd.Flags().StringVar(&configPath, "config", "", "Path to host config YAML file (required)")
	initxCmd.MarkFlagRequired("config")
	initxCmd.Flags().StringVar(&appsDir, "apps", ".", "Directory containing registry/app config files")
	initxCmd.Flags().StringVar(&includesDir, "includes", ".", "Directory containing git://apps/ include files")
}