package main

import (
	"context"
	"errors"
	"fmt"
	"io"
	"os"
	"os/signal"
	"strconv"
	"strings"
	"syscall"

	"github.com/spf13/cobra"
	"github.com/spf13/viper"
	"go.yaml.in/yaml/v3"

	"ai-terrarium/internal/app"
	"ai-terrarium/internal/sqlite"
)

func main() {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	if err := command().ExecuteContext(ctx); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}

func command() *cobra.Command {
	root := &cobra.Command{Use: "ai-terrarium", SilenceUsage: true, SilenceErrors: true}
	f := root.PersistentFlags()
	f.String("config", "", "YAML config path")
	f.String("listen", "127.0.0.1:8080", "HTTP address")
	f.String("db", "ai-terrarium.db", "SQLite file")
	f.Int("rate-limit", 60, "global API requests per second (0 disables)")
	var cfg app.Config
	root.PersistentPreRunE = func(cmd *cobra.Command, _ []string) error {
		var err error
		cfg, err = load(root)
		return err
	}
	serve := &cobra.Command{Use: "serve", Short: "Start the local HTTP server", Args: cobra.NoArgs, RunE: func(cmd *cobra.Command, _ []string) error { return app.Serve(cmd.Context(), cfg) }}
	db := &cobra.Command{Use: "db", Short: "Database maintenance"}
	db.AddCommand(&cobra.Command{Use: "check", Short: "Check SQLite integrity and schema", Args: cobra.NoArgs, RunE: func(cmd *cobra.Command, _ []string) error {
		if err := sqlite.Check(cmd.Context(), cfg.DB); err != nil {
			return err
		}
		cmd.Print("ok\n")
		return nil
	}})
	api := &cobra.Command{Use: "api", Short: "API maintenance"}
	api.AddCommand(db)
	root.AddCommand(serve, api)
	return root
}

func load(root *cobra.Command) (app.Config, error) {
	var c app.Config
	v := viper.New()
	v.SetEnvPrefix("AI_TERRARIUM")
	v.SetEnvKeyReplacer(strings.NewReplacer("-", "_"))
	v.AutomaticEnv()
	v.AllowEmptyEnv(true)
	if err := v.BindPFlags(root.PersistentFlags()); err != nil {
		return c, err
	}
	if path := v.GetString("config"); path != "" {
		file, err := os.Open(path)
		if err != nil {
			return c, err
		}
		defer file.Close()
		dec := yaml.NewDecoder(file)
		var data map[string]any
		if err = dec.Decode(&data); err != nil {
			return c, err
		}
		if data == nil || dec.Decode(new(any)) != io.EOF {
			return c, errors.New("expected a single YAML mapping")
		}
		for key, value := range data {
			switch key {
			case "db", "listen":
				if _, ok := value.(string); !ok {
					return c, fmt.Errorf("%s must be a string", key)
				}
			case "rate-limit":
				if _, ok := value.(int); !ok {
					return c, errors.New("rate-limit must be an integer")
				}
			default:
				return c, fmt.Errorf("unknown field %q", key)
			}
			v.SetDefault(key, value)
		}
	}
	c.DB = v.GetString("db")
	c.Listen = v.GetString("listen")
	n, err := strconv.Atoi(v.GetString("rate-limit"))
	if err != nil || n < 0 {
		return c, errors.New("rate-limit must be a nonnegative integer")
	}
	c.RateLimit = n
	if strings.TrimSpace(c.DB) == "" || strings.TrimSpace(c.Listen) == "" {
		return c, errors.New("db and listen are required")
	}
	return c, nil
}
