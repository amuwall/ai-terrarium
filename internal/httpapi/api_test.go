package httpapi

import (
	"net/http/httptest"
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
