package sqlite

import (
	"database/sql"
	"errors"
	"fmt"
	"sync"
	"testing"

	"ai-terrarium/internal/world"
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

func TestInitialChallengeSnapshotAndWorldAreCommittedTogether(t *testing.T) {
	ctx := t.Context()
	path := t.TempDir() + "/challenge.db"
	s, err := Open(ctx, path)
	if err != nil {
		t.Fatal(err)
	}
	defer s.Close()
	if _, err = s.WriteDB.ExecContext(ctx, `CREATE TRIGGER reject_save BEFORE INSERT ON saves
 BEGIN SELECT RAISE(ABORT, 'snapshot rejected'); END`); err != nil {
		t.Fatal(err)
	}
	if _, err = s.CreateWithMode(ctx, "不应出现", "无人干预"); err == nil {
		t.Fatal("missing simulated failure")
	}
	var count int
	if err = s.ReadDB.QueryRowContext(ctx, "SELECT COUNT(*) FROM worlds").Scan(&count); err != nil || count != 0 {
		t.Fatal(count, err)
	}
	if _, err = s.WriteDB.ExecContext(ctx, "DROP TRIGGER reject_save"); err != nil {
		t.Fatal(err)
	}
	w, err := s.CreateWithMode(ctx, "长溪", "无人干预")
	if err != nil {
		t.Fatal(err)
	}
	g, err := s.Load(ctx, w.ID)
	if err != nil || g.Mode != "无人干预" || g.Challenge == nil || g.Challenge.Status != "准备中" || g.Revision != 0 {
		t.Fatal("missing initial challenge", err)
	}
}

func TestLegacySnapshotStartsRecordingAtCurrentTickAndSurvivesReopen(t *testing.T) {
	ctx := t.Context()
	path := t.TempDir() + "/legacy.db"
	s, err := Open(ctx, path)
	if err != nil {
		t.Fatal(err)
	}
	w, err := s.Create(ctx, "旧时光")
	if err != nil {
		t.Fatal(err)
	}
	const legacy = `{"Revision":92,"Tick":91,"Tiles":["青草","鲜花"],"Animals":[{"Name":"老朋友","Kind":"兔子","Trait":"胆小","Pos":0,"Health":100,"Energy":90,"Hunger":42,"Food":0,"Age":301,"Forage":[0],"Friends":{},"Diary":["第 1 天 · 我来到草原。"]}],"Events":["第 1 天 · 老朋友来到草原。"]}`
	if _, err = s.WriteDB.ExecContext(ctx, "INSERT INTO saves(id,revision,state)VALUES(?,92,?)", w.ID, legacy); err != nil {
		t.Fatal(err)
	}
	g, err := s.Load(ctx, w.ID)
	if err != nil || g.Tick != 91 || g.Mode != "" || g.Tiles[0] != "青草" || g.Tiles[1] != "鲜花" || len(g.Almanac) != 1 || g.Almanac[0].Start != 91 || g.Archive != nil || g.Animals[0].Lesson != nil {
		t.Fatal("changed old world or forged history", err)
	}
	if err = g.Apply(world.Command{Revision: 92, Tool: "推进"}); err != nil {
		t.Fatal(err)
	}
	g.Revision++
	if err = s.Save(ctx, w.ID, g); err != nil {
		t.Fatal(err)
	}
	if err = s.Close(); err != nil {
		t.Fatal(err)
	}
	s, err = Open(ctx, path)
	if err != nil {
		t.Fatal(err)
	}
	defer s.Close()
	got, err := s.Load(ctx, w.ID)
	if err != nil || got.Revision != 93 || got.Tick != 92 || got.Tiles[0] != "草根" || len(got.Animals) != 1 || got.Animals[0].Name != "老朋友" || got.Almanac[0].Meals != 1 || len(got.Playback().Frames) != 2 || got.Playback().Frames[0].Tick != 91 {
		t.Fatal("didn't resume the legacy snapshot", err)
	}
}

func TestChallengeBookKeepsEarnedStarsWhenAnotherWorldIsStarted(t *testing.T) {
	ctx := t.Context()
	s, err := Open(ctx, t.TempDir()+"/book.db")
	if err != nil {
		t.Fatal(err)
	}
	defer s.Close()
	service := world.Service{Store: s}
	for _, mode := range []string{"", "温馨乐园", "湿地复苏"} {
		if _, err = service.CreateWithMode(ctx, "河湾", mode); err != nil {
			t.Fatal(err)
		}
	}
	frog := 89
	g, err := service.Play(ctx, 3, world.Command{Tool: "青蛙", Cell: &frog})
	if err != nil {
		t.Fatal(err)
	}
	for range world.Day {
		if g.Challenge.Status != "进行中" {
			break
		}
		g, err = service.Play(ctx, 3, world.Command{Tool: "推进", Revision: g.Revision})
		if err != nil {
			t.Fatal(err)
		}
	}
	if _, err = service.CreateWithMode(ctx, "新河湾", "湿地复苏"); err != nil {
		t.Fatal(err)
	}
	entries, err := service.Challenges(ctx)
	entry := entries["湿地复苏"]
	if err != nil || len(entries) != 1 || !entry.Completed || entry.Latest.Status != "进行中" || entry.Latest.World.ID != 4 || entry.Latest.World.Name != "新河湾" || entry.Latest.Tick != 0 {
		t.Fatal(entries, err)
	}
}
