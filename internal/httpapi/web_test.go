//go:build frontend

package httpapi

import (
	"net/http/httptest"
	"regexp"
	"strings"
	"testing"

	"ai-terrarium/internal/world"
)

func TestEmbeddedHomeServesBuiltAssetsAndPreservesNotFound(t *testing.T) {
	h := New(world.Service{}, 0)
	get := func(path string) *httptest.ResponseRecorder {
		w := httptest.NewRecorder()
		h.ServeHTTP(w, httptest.NewRequest("GET", path, nil))
		return w
	}
	home := get("/")
	refs := regexp.MustCompile(`(?:src|href)="(/assets/[^"]+)"`).FindAllStringSubmatch(home.Body.String(), -1)
	if len(refs) < 2 {
		t.Fatal("missing frontend scripts or styles")
	}
	// Dynamic imports such as the Phaser scene are absent from index.html.
	files, err := assets.ReadDir("web/dist/assets")
	if err != nil {
		t.Fatal(err)
	}
	paths := make(map[string]bool)
	for _, ref := range refs {
		paths[ref[1]] = true
	}
	for _, file := range files {
		if !file.IsDir() {
			paths["/assets/"+file.Name()] = true
		}
	}
	for path := range paths {
		w := get(path)
		if w.Code != 200 || w.Body.Len() == 0 || strings.Contains(w.Header().Get("Content-Type"), "text/html") {
			t.Errorf("invalid asset %s: %d", path, w.Code)
		}
	}
	for _, path := range []string{"/assets/missing.js", "/api/missing", "/src/main.ts", "/web/dist/index.html"} {
		if w := get(path); w.Code != 404 {
			t.Errorf("%s: got %d", path, w.Code)
		}
	}
}
