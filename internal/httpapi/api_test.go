package httpapi

import (
	"net/http/httptest"
	"reflect"
	"strings"
	"testing"

	"ai-terrarium/internal/sqlite"
	"ai-terrarium/internal/world"
)

func TestHomeAndWorldRequests(t *testing.T) {
	s, err := sqlite.Open(t.Context(), t.TempDir()+"/world.db")
	if err != nil {
		t.Fatal(err)
	}
	defer s.Close()
	h := New(world.Service{Store: s}, 0)
	for _, tc := range []struct {
		path, body string
		status     int
	}{
		{"/", "", 200}, {"/api/worlds/x", "", 400}, {"/api/worlds/1", "", 404},
		{"/api/worlds", `{"name":1}`, 400}, {"/api/worlds", `{"name":" "}`, 400},
		{"/api/worlds", `{"name":"x","extra":0}`, 400},
		{"/api/worlds", `{"name":"x"}`, 201}, {"/api/worlds/1", "", 200},
	} {
		method := "GET"
		if tc.body != "" {
			method = "POST"
		}
		req := httptest.NewRequest(method, tc.path, strings.NewReader(tc.body))
		req.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		h.ServeHTTP(w, req)
		if w.Code != tc.status || tc.path == "/" && !strings.Contains(w.Body.String(), "AI Terrarium") {
			t.Errorf("%s: %d %s", tc.path, w.Code, w.Body)
		}
	}
}

func TestGameSnapshotSurvivesReopenAndRejectsStaleCommands(t *testing.T) {
	path := t.TempDir() + "/game.db"
	s, err := sqlite.Open(t.Context(), path)
	if err != nil {
		t.Fatal(err)
	}
	w, err := s.Create(t.Context(), "草地")
	if err != nil {
		t.Fatal(err)
	}
	h := New(world.Service{Store: s}, 0)
	post := func(body string, want int) {
		t.Helper()
		req := httptest.NewRequest("POST", "/api/worlds/1/game", strings.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, req)
		if rec.Code != want {
			t.Fatalf("%d %s", rec.Code, rec.Body)
		}
	}
	post(`{"Tool":"树苗","Cell":0}`, 200)
	post(`{"Tool":"清除","Cell":0}`, 409)
	post(`{"Tool":"池塘","Cell":144,"Revision":1}`, 400)
	post(`{"Tool":"推进","Revision":1}`, 200)
	g, err := s.Load(t.Context(), w.ID)
	if err != nil || g.Tick != 1 || g.Tiles[0] != "树苗" || g.Revision != 2 {
		t.Fatal(g, err)
	}
	if err = s.Save(t.Context(), w.ID, g); err != world.ErrConflict {
		t.Fatal(err)
	}
	if err = s.Close(); err != nil {
		t.Fatal(err)
	}
	s, err = sqlite.Open(t.Context(), path)
	if err != nil {
		t.Fatal(err)
	}
	defer s.Close()
	after, err := s.Load(t.Context(), w.ID)
	if err != nil || !reflect.DeepEqual(g, after) {
		t.Fatal(after, err)
	}
}

func TestDisabledModelClearsStoredAIStatusButKeepsDiary(t *testing.T) {
	ctx := t.Context()
	s, err := sqlite.Open(ctx, t.TempDir()+"/world.db")
	if err != nil {
		t.Fatal(err)
	}
	defer s.Close()
	w, err := s.Create(ctx, "草地")
	if err != nil {
		t.Fatal(err)
	}
	g := world.NewGame()
	g.AI = "AI · 小白"
	g.Revision = 1
	g.Animals[0].Memory = "旧记忆"
	if err = s.Save(ctx, w.ID, g); err != nil {
		t.Fatal(err)
	}
	service := world.Service{Store: s, Model: &world.Model{}}
	loaded, err := service.Load(ctx, w.ID)
	if err != nil {
		t.Fatal(err)
	}
	advanced, err := service.Play(ctx, w.ID, world.Command{Revision: 1, Tool: "推进"})
	if err != nil {
		t.Fatal(err)
	}
	for _, snapshot := range []world.Game{loaded, advanced} {
		if snapshot.AI != "本地模拟" || snapshot.Animals[0].Memory != "旧记忆" || !reflect.DeepEqual(snapshot.Animals[0].Diary, g.Animals[0].Diary) {
			t.Errorf("unexpected snapshot: %s %+v", snapshot.AI, snapshot.Animals[0])
		}
	}
}
