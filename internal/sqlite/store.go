package sqlite

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"net/url"
	"path/filepath"
	"sync"

	sqlite3 "github.com/mattn/go-sqlite3"

	"ai-terrarium/internal/world"
)

type Store struct {
	ReadDB, WriteDB *sql.DB
	mu              sync.Mutex
}

func init() {
	sql.Register("terrarium", &sqlite3.SQLiteDriver{ConnectHook: func(c *sqlite3.SQLiteConn) error {
		_, err := c.Exec(`PRAGMA synchronous=NORMAL;
 PRAGMA mmap_size=134217728;
 PRAGMA cache_size=-32000;
 PRAGMA wal_autocheckpoint=0;`, nil)
		return err
	}})
}

func pool(path string, write bool) (*sql.DB, error) {
	if path == "" {
		return nil, errors.New("empty database path")
	}
	abs, err := filepath.Abs(path)
	if err != nil {
		return nil, err
	}
	u := url.URL{Scheme: "file", Path: abs, RawQuery: "mode=ro&_query_only=on"}
	n := 6
	if write {
		u.RawQuery = "mode=rwc&_txlock=immediate&_journal_mode=WAL"
		n = 1
	}
	db, err := sql.Open("terrarium", u.String())
	if err != nil {
		return nil, err
	}
	db.SetMaxOpenConns(n)
	db.SetMaxIdleConns(n)
	return db, nil
}

func Open(ctx context.Context, path string) (*Store, error) {
	w, err := pool(path, true)
	if err != nil {
		return nil, err
	}
	s := &Store{WriteDB: w}
	var mode string
	if err = w.QueryRowContext(ctx, "PRAGMA journal_mode").Scan(&mode); err == nil && mode != "wal" {
		err = fmt.Errorf("expected WAL, got %s", mode)
	}
	if err == nil {
		err = s.write(ctx, func(tx *sql.Tx) error {
			_, e := tx.ExecContext(ctx, "CREATE TABLE IF NOT EXISTS worlds(id INTEGER PRIMARY KEY, name TEXT NOT NULL); CREATE TABLE IF NOT EXISTS saves(id INTEGER PRIMARY KEY, revision INTEGER NOT NULL, state TEXT NOT NULL)")
			return e
		})
	}
	if err == nil {
		s.ReadDB, err = pool(path, false)
	}
	if err == nil {
		err = validate(ctx, s.ReadDB)
	}
	if err != nil {
		s.Close()
		return nil, err
	}
	return s, nil
}

func validate(ctx context.Context, db *sql.DB) error {
	// INSERT omits id, so it must alias rowid. An inline INTEGER PRIMARY KEY
	// DESC has a separate primary-key index even on a rowid table.
	const query = `
		SELECT EXISTS (
			SELECT 1 FROM pragma_table_list('worlds')
			WHERE schema = 'main' AND type = 'table' AND wr = 0
		) AND NOT EXISTS (
			SELECT 1 FROM pragma_index_list('worlds') WHERE origin = 'pk'
		) AND count(*) = 2
		AND count(*) FILTER (WHERE name = 'id' AND upper(type) = 'INTEGER' AND pk = 1) = 1
		AND count(*) FILTER (WHERE name = 'name' AND upper(type) = 'TEXT' AND "notnull" = 1 AND pk = 0) = 1
		FROM pragma_table_info('worlds')`
	var valid bool
	if err := db.QueryRowContext(ctx, query).Scan(&valid); err != nil {
		return err
	}
	if !valid {
		return errors.New("missing or incompatible worlds table")
	}
	return nil
}

func Check(ctx context.Context, path string) error {
	db, err := pool(path, false)
	if err != nil {
		return err
	}
	defer db.Close()
	var status string
	if err = db.QueryRowContext(ctx, "PRAGMA integrity_check").Scan(&status); err != nil {
		return err
	}
	if status != "ok" {
		return errors.New(status)
	}
	return validate(ctx, db)
}

func (s *Store) Close() error {
	var err error
	if s.ReadDB != nil {
		err = s.ReadDB.Close()
	}
	return errors.Join(err, s.WriteDB.Close())
}

func (s *Store) write(ctx context.Context, fn func(*sql.Tx) error) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	tx, err := s.WriteDB.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if err = fn(tx); err != nil {
		return err
	}
	return tx.Commit()
}

func (s *Store) Checkpoint(ctx context.Context) error {
	_, err := s.WriteDB.ExecContext(ctx, "PRAGMA wal_checkpoint(PASSIVE)")
	return err
}

func (s *Store) Create(ctx context.Context, name string) (world.World, error) {
	return s.CreateWithMode(ctx, name, "")
}

// A challenge is a separate world from its very first revision. Never leave a
// newly allocated world to fall back to the default layout on a partial write.
func (s *Store) CreateWithMode(ctx context.Context, name, mode string) (world.World, error) {
	var id int64
	err := s.write(ctx, func(tx *sql.Tx) error {
		if err := tx.QueryRowContext(ctx, "INSERT INTO worlds(name) VALUES (?) RETURNING id", name).Scan(&id); err != nil || mode == "" {
			return err
		}
		raw, err := json.Marshal(world.NewHabitat(id, mode))
		if err != nil {
			return err
		}
		_, err = tx.ExecContext(ctx, "INSERT INTO saves(id,revision,state) VALUES (?,0,?)", id, string(raw))
		return err
	})
	if err != nil {
		return world.World{}, err
	}
	return world.World{ID: id, Name: name}, nil
}

func (s *Store) Get(ctx context.Context, id int64) (world.World, error) {
	var w world.World
	err := s.ReadDB.QueryRowContext(ctx, "SELECT id,name FROM worlds WHERE id=?", id).Scan(&w.ID, &w.Name)
	if errors.Is(err, sql.ErrNoRows) {
		err = world.ErrMissing
	}
	return w, err
}

func (s *Store) Load(ctx context.Context, id int64) (world.Game, error) {
	var raw sql.NullString
	err := s.ReadDB.QueryRowContext(ctx, "SELECT state FROM worlds LEFT JOIN saves USING(id) WHERE id=?", id).Scan(&raw)
	if errors.Is(err, sql.ErrNoRows) {
		return world.Game{}, world.ErrMissing
	}
	if err != nil {
		return world.Game{}, err
	}
	if !raw.Valid {
		return world.Generated(id), nil
	}
	var g world.Game
	err = json.Unmarshal([]byte(raw.String), &g)
	if err == nil {
		g.Restore()
	}
	return g, err
}
func (s *Store) Save(ctx context.Context, id int64, g world.Game) error {
	raw, err := json.Marshal(g)
	if err != nil {
		return err
	}
	return s.write(ctx, func(tx *sql.Tx) error {
		result, err := tx.ExecContext(ctx, `INSERT INTO saves(id,revision,state)
 SELECT id,?,? FROM worlds WHERE id=?
 ON CONFLICT(id) DO UPDATE SET revision=excluded.revision,state=excluded.state
 WHERE saves.revision=excluded.revision-1`, g.Revision, string(raw), id)
		if err != nil {
			return err
		}
		n, err := result.RowsAffected()
		if err == nil && n != 1 {
			return world.ErrConflict
		}
		return err
	})
}

func (s *Store) ChallengeStates(ctx context.Context) ([]world.ChallengeState, error) {
	const query = `
 SELECT id, name, json_extract(state,'$.Mode'), json_extract(state,'$.Challenge.Status'), json_extract(state,'$.Tick')
 FROM saves JOIN worlds USING(id)
 WHERE json_valid(state) AND json_type(state,'$.Challenge')='object'`
	rows, err := s.ReadDB.QueryContext(ctx, query)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var states []world.ChallengeState
	for rows.Next() {
		var st world.ChallengeState
		if err = rows.Scan(&st.World.ID, &st.World.Name, &st.Mode, &st.Status, &st.Tick); err != nil {
			return nil, err
		}
		states = append(states, st)
	}
	return states, rows.Err()
}
