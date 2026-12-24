package app

import (
	"context"
	"errors"
	"log"
	"net"
	"net/http"
	"os"
	"time"

	"ai-terrarium/internal/httpapi"
	"ai-terrarium/internal/sqlite"
	"ai-terrarium/internal/world"
)

type Config struct {
	Listen, DB string
	RateLimit  int
}

func Serve(ctx context.Context, c Config) (err error) {
	ln, err := net.Listen("tcp", c.Listen)
	if err != nil {
		return err
	}
	defer ln.Close()
	s, err := sqlite.Open(ctx, c.DB)
	if err != nil {
		return err
	}
	defer func() { err = errors.Join(err, s.Close()) }()
	srv := &http.Server{
		Handler:           httpapi.New(world.Service{Store: s, Model: &world.Model{URL: os.Getenv("TERRARIUM_AI_URL"), Key: os.Getenv("TERRARIUM_AI_KEY"), Name: os.Getenv("TERRARIUM_AI_MODEL")}}, c.RateLimit),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       10 * time.Second,
		WriteTimeout:      15 * time.Second,
		IdleTimeout:       60 * time.Second,
	}
	done := make(chan error, 1)
	go func() { done <- srv.Serve(ln) }()
	log.Printf("listening on %s", ln.Addr())
	ticker := time.NewTicker(time.Minute)
	defer ticker.Stop()
	for {
		select {
		case err = <-done:
			return errors.Join(err, srv.Close())
		case <-ticker.C:
			if e := s.Checkpoint(ctx); e != nil {
				log.Printf("checkpoint: %v", e)
			}
		case <-ctx.Done():
			timeout, cancel := context.WithTimeout(context.Background(), 15*time.Second)
			defer cancel()
			err = srv.Shutdown(timeout)
			if err != nil {
				err = errors.Join(err, srv.Close())
			}
			if e := <-done; !errors.Is(e, http.ErrServerClosed) {
				err = errors.Join(err, e)
			}
			return err
		}
	}
}
