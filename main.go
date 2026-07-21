package main

import "jotmap/cmd"

func main() {
	cmd.ServerUI = uiFS()
	cmd.Execute()
}
