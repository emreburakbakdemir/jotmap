package auth

import (
	"bufio"
	"context"
	"fmt"
	"os"
	"os/exec"
	"strings"

	"golang.org/x/oauth2/google"
)

// Check verifies Application Default Credentials are present and valid.
func Check() error {
	ctx := context.Background()
	creds, err := google.FindDefaultCredentials(ctx, "https://www.googleapis.com/auth/compute.readonly")
	if err != nil {
		return fmt.Errorf("no credentials found: %w", err)
	}
	_, err = creds.TokenSource.Token()
	if err != nil {
		errMsg := strings.ToLower(err.Error())
		if strings.Contains(errMsg, "reauth") || strings.Contains(errMsg, "refresh") || strings.Contains(errMsg, "expired") {
			return fmt.Errorf("credentials expired or need refresh")
		}
		return fmt.Errorf("authentication error: %w", err)
	}
	return nil
}

// Setup interactively prompts the user to run gcloud auth.
func Setup() bool {
	if _, err := exec.LookPath("gcloud"); err != nil {
		fmt.Println("\ngcloud CLI not found. Please install it or set GOOGLE_APPLICATION_CREDENTIALS.")
		return false
	}

	fmt.Print("\nWould you like to run 'gcloud auth application-default login' now? [y/N]: ")
	reader := bufio.NewReader(os.Stdin)
	response, err := reader.ReadString('\n')
	if err != nil {
		fmt.Println("\nSkipped.")
		return false
	}
	response = strings.TrimSpace(strings.ToLower(response))
	if response != "y" && response != "yes" {
		return false
	}

	fmt.Println("\nLaunching authentication flow...")
	cmd := exec.Command("gcloud", "auth", "application-default", "login")
	cmd.Stdout = os.Stdout
	cmd.Stderr = os.Stderr
	cmd.Stdin = os.Stdin
	if err := cmd.Run(); err != nil {
		fmt.Println("\nAuthentication failed or was cancelled.")
		return false
	}
	fmt.Println("\nAuthentication successful!")
	return true
}
