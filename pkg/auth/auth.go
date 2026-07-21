package auth

import (
	"bufio"
	"context"
	"fmt"
	"io"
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

// GcloudAvailable reports whether the gcloud CLI is on PATH.
func GcloudAvailable() bool {
	_, err := exec.LookPath("gcloud")
	return err == nil
}

// ActiveAccount returns the email of the active gcloud account, or empty
// string if gcloud is unavailable or no account is configured.
func ActiveAccount() string {
	if !GcloudAvailable() {
		return ""
	}
	out, err := exec.Command("gcloud", "config", "get-value", "account").Output()
	if err != nil {
		return ""
	}
	return strings.TrimSpace(string(out))
}

// LoginStream runs `gcloud auth application-default login` and writes its
// combined stdout/stderr to w. Returns nil on success.
func LoginStream(w io.Writer) error {
	if !GcloudAvailable() {
		return fmt.Errorf("gcloud CLI not found — install the Google Cloud SDK or set GOOGLE_APPLICATION_CREDENTIALS manually")
	}
	cmd := exec.Command("gcloud", "auth", "application-default", "login")
	cmd.Stdout = w
	cmd.Stderr = w
	return cmd.Run()
}

// Revoke removes Application Default Credentials by revoking the token and
// deleting the credentials file. Returns nil on success.
func Revoke() error {
	if !GcloudAvailable() {
		return fmt.Errorf("gcloud CLI not found")
	}
	out, err := exec.Command("gcloud", "auth", "application-default", "revoke", "--quiet").CombinedOutput()
	if err != nil {
		return fmt.Errorf("revoke failed: %s", strings.TrimSpace(string(out)))
	}
	return nil
}
