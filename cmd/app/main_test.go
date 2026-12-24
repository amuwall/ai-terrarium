package main

import (
	"os"
	"testing"
)

func TestConfigPriorityAndStrictTypes(t *testing.T) {
	for _, key := range []string{"CONFIG", "DB", "LISTEN", "RATE_LIMIT"} {
		k := "AI_TERRARIUM_" + key
		t.Setenv(k, "")
		os.Unsetenv(k)
	}
	root := command()
	c, e := load(root)
	if e != nil || c.DB != "ai-terrarium.db" || c.Listen != "127.0.0.1:8080" || c.RateLimit != 60 {
		t.Fatal(c, e)
	}
	p := t.TempDir() + "/config.yaml"
	t.Setenv("AI_TERRARIUM_CONFIG", p)
	for _, bad := range []string{"bogus: 2", "db: 42", "listen: false", "rate-limit: '7'", "rate-limit: 1.5", "db: null", "db: a\n---\ndb: b"} {
		if err := os.WriteFile(p, []byte(bad), 0600); err != nil {
			t.Fatal(err)
		}
		if _, e := load(root); e == nil {
			t.Error(bad)
		}
	}
	if err := os.WriteFile(p, []byte("rate-limit: 7"), 0600); err != nil {
		t.Fatal(err)
	}
	for i, want := range []int{7, 8, 9} {
		if i == 1 {
			t.Setenv("AI_TERRARIUM_RATE_LIMIT", "8")
		}
		if i == 2 {
			root.PersistentFlags().Set("rate-limit", "9")
		}
		c, e := load(root)
		if e != nil || c.RateLimit != want {
			t.Fatal(c, e)
		}
	}
}
