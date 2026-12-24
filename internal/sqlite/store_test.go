package sqlite

import (
	"database/sql"
	"errors"
	"fmt"
	"sync"
	"testing"
)

func TestEveryConnectionUsesPragmas(t *testing.T) {
	ctx := t.Context()
	s, e := Open(ctx, t.TempDir()+"/x?#.db")
	if e != nil {
		t.Fatal(e)
	}
	defer s.Close()
	for db, n := range map[*sql.DB]int{s.ReadDB: 6, s.WriteDB: 1} {
		if db.Stats().MaxOpenConnections != n {
			t.Fatal(n)
		}
		for range n {
			c, e := db.Conn(ctx)
			if e != nil {
				t.Fatal(e)
			}
			defer c.Close()
			for key, want := range map[string]string{"journal_mode": "wal", "synchronous": "1", "mmap_size": "134217728", "cache_size": "-32000", "wal_autocheckpoint": "0", "query_only": map[int]string{1: "0", 6: "1"}[n]} {
				var got string
				if e = c.QueryRowContext(ctx, "PRAGMA "+key).Scan(&got); e != nil || got != want {
					t.Errorf("%s got %q want %q: %v", key, got, want, e)
				}
			}
			if n == 6 {
				if _, e = c.ExecContext(ctx, "DELETE FROM worlds"); e == nil {
					t.Error("reader writable")
				}
			}
		}
	}
}

func TestConcurrentWritesAndRollbackPersistOnlyCommittedRows(t *testing.T) {
	p := t.TempDir() + "/test.db"
	ctx := t.Context()
	if Check(ctx, p) == nil {
		t.Fatal("missing database")
	}
	s, e := Open(ctx, p)
	if e != nil {
		t.Fatal(e)
	}
	var wg sync.WaitGroup
	for i := range 40 {
		wg.Go(func() {
			w, e := s.Create(ctx, fmt.Sprint(i))
			if e != nil {
				t.Error(e)
				return
			}
			got, e := s.Get(ctx, w.ID)
			if e != nil || got != w {
				t.Error(got, e)
			}
		})
	}
	wg.Wait()
	abort := errors.New("abort")
	if e = s.write(ctx, func(tx *sql.Tx) error {
		if _, e := tx.Exec("DELETE FROM worlds"); e != nil {
			return e
		}
		return abort
	}); e != abort {
		t.Fatal(e)
	}
	if e = s.Close(); e != nil {
		t.Fatal(e)
	}
	if e = Check(ctx, p); e != nil {
		t.Fatal(e)
	}
	s, e = Open(ctx, p)
	if e != nil {
		t.Fatal(e)
	}
	defer s.Close()
	var n int
	if e = s.ReadDB.QueryRow("SELECT count(*) FROM worlds").Scan(&n); e != nil || n != 40 {
		t.Fatal(n, e)
	}
}

func TestCheckAndOpenRejectWorldsWithoutRowIDAlias(t *testing.T) {
	for _, tc := range []struct{ name, ddl string }{
		{"missing primary key", "CREATE TABLE worlds(id INTEGER, name TEXT NOT NULL)"},
		{"without rowid", "CREATE TABLE worlds(id INTEGER PRIMARY KEY, name TEXT NOT NULL) WITHOUT ROWID"},
		{"descending column primary key", "CREATE TABLE worlds(id INTEGER PRIMARY KEY DESC, name TEXT NOT NULL)"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			path := t.TempDir() + "/broken.db"
			db, err := pool(path, true)
			if err != nil {
				t.Fatal(err)
			}
			_, err = db.Exec(tc.ddl)
			closeErr := db.Close()
			if err != nil {
				t.Fatal(err)
			}
			if closeErr != nil {
				t.Fatal(closeErr)
			}
			if Check(t.Context(), path) == nil {
				t.Error("Check accepted invalid worlds schema")
			}
			if s, err := Open(t.Context(), path); err == nil {
				s.Close()
				t.Error("Open accepted invalid worlds schema")
			}
		})
	}
}
