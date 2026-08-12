package cmd

import (
	"fmt"
	"io/fs"
	"net/http"

	"jotmap/pkg/server"

	"github.com/spf13/cobra"
)

var (
	serverPort       int
	serverInitx      string
	serverInitxStore string
	ServerUI         fs.FS // set by main before Execute()
)

var serverCmd = &cobra.Command{
	Use:   "server",
	Short: "Start the JotMap web server (serves UI + discovery API)",
	RunE: func(cmd *cobra.Command, args []string) error {
		srv := server.New(serverInitx, serverInitxStore, ServerUI)
		addr := fmt.Sprintf(":%d", serverPort)
		fmt.Printf("JotMap server listening on http://localhost%s\n", addr)
		return http.ListenAndServe(addr, srv.Handler())
	},
}

func init() {
	rootCmd.AddCommand(serverCmd)
	serverCmd.Flags().IntVar(&serverPort, "port", 8080, "Port to listen on")
	serverCmd.Flags().StringVar(&serverInitx, "correlate", "", "Path to initx.yml, offered in the UI as a preselected config")
	serverCmd.Flags().StringVar(&serverInitxStore, "initx-store", "jotmap.yml", "Path to the saved initx config index")
}
