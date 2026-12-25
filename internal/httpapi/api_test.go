package httpapi

import (
	"encoding/json"
	"fmt"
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

func TestModesAndArchiveReadOnlyAtSavedRevision(t *testing.T) {
	ctx := t.Context()
	path := t.TempDir() + "/game.db"
	s, err := sqlite.Open(ctx, path)
	if err != nil {
		t.Fatal(err)
	}
	h := New(world.Service{Store: s}, 0)
	call := func(method, path, body string, status int) string {
		t.Helper()
		w := httptest.NewRecorder()
		q := httptest.NewRequest(method, path, strings.NewReader(body))
		q.Header.Set("Content-Type", "application/json")
		h.ServeHTTP(w, q)
		if w.Code != status {
			t.Fatalf("%s: %d %s", path, w.Code, w.Body)
		}
		return w.Body.String()
	}
	if !strings.Contains(call("GET", "/api/modes", "", 200), "湿地复苏") {
		t.Fatal("no challenge catalog")
	}
	call("POST", "/api/worlds", `{"name":"旧","mode":"未知模式"}`, 400)
	call("POST", "/api/worlds", `{"name":"河岸","mode":"湿地复苏"}`, 201)
	if err := s.Close(); err != nil {
		t.Fatal(err)
	}
	s, err = sqlite.Open(ctx, path)
	if err != nil {
		t.Fatal(err)
	}
	defer s.Close()
	h = New(world.Service{Store: s}, 0)
	const base = "/api/worlds/1"
	g, err := s.Load(ctx, 1)
	if err != nil || g.Mode != "湿地复苏" || g.Tick != 0 || g.Revision != 0 || len(g.Animals) != 1 || g.Animals[0].Name != "木木" {
		t.Fatal("challenge missing at creation", err)
	}
	for i := range 4 {
		res := call("POST", base+"/game", fmt.Sprintf(`{"Revision":%d,"Tool":"推进"}`, i), 200)
		if strings.Contains(res, `"Archive"`) {
			t.Fatal("archive sent every tick")
		}
	}
	call("GET", base+"/archive", "", 400)
	call("GET", base+"/archive?revision=3", "", 409)
	call("GET", "/api/worlds/999/archive?revision=0", "", 404)
	before, _ := s.Load(ctx, 1)
	var book map[string]world.ChallengeEntry
	if err = json.Unmarshal([]byte(call("GET", "/api/challenges", "", 200)), &book); err != nil || book["湿地复苏"].Latest.Tick != 4 || book["湿地复苏"].Completed {
		t.Fatal(book, err)
	}
	result := call("GET", base+"/archive?revision=4", "", 200)
	var record world.Archive
	if json.Unmarshal([]byte(result), &record) != nil || len(record.Frames) != 5 || len(record.Clips) == 0 || record.Clips[0].Tick != 4 {
		t.Fatal("missing recording")
	}
	if record.Frames[0].Tiles[72] != "河流" || record.Frames[4].Tiles[72] != "木坝" {
		t.Fatal("dam lost at capture")
	}
	call("POST", base+"/ask", `{"Name":"木木","Revision":3,"Topic":"今天过得怎样？"}`, 409)
	call("POST", base+"/ask", `{"Name":"小白","Revision":4,"Topic":"今天过得怎样？"}`, 400)
	call("POST", base+"/ask", `{"Name":"木木","Revision":4,"Topic":"推进"}`, 400)
	call("POST", base+"/ask", `{"Name":"木木","Revision":4,"Topic":"今天过得怎样？","Tool":"推进"}`, 400)
	if !strings.Contains(call("POST", base+"/ask", `{"Name":"木木","Revision":4,"Topic":"今天过得怎样？"}`, 200), "池塘") {
		t.Fatal("missing truthful answer")
	}
	after, _ := s.Load(ctx, 1)
	if !reflect.DeepEqual(before, after) {
		t.Fatal("read-only interaction changed state")
	}
}
