package world

import (
	"encoding/json"
	"io"
	"net/http"
	"reflect"
	"strings"
	"testing"
)

func TestFoxTracksNearbyRabbitBeforeLookingForBerries(t *testing.T) {
	var g Game
	g.add("狐狸", "狐狸", "好奇", 0)
	g.add("兔", "兔子", "胆小", 3)
	g.Tiles[16] = "浆果"
	a := &g.Animals[0]
	a.Age = 1
	a.Hunger = 55
	g.act(a)
	if a.Action != "追踪猎物" || a.Pos != 1 {
		t.Fatal(a)
	}
}
func TestDepletedFoodMemoryCannotCreateMeal(t *testing.T) {
	var g Game
	g.add("小白", "兔子", "胆小", 5)
	a := &g.Animals[0]
	a.Age = 1
	a.Food = 5
	a.Hunger = 60
	g.act(a)
	if a.Energy >= 92 || len(g.Events) != 1 || a.Hunger != 61 {
		t.Fatal(a)
	}
}
func TestGrowthAndBlockedRoutes(t *testing.T) {
	var g Game
	g.add("小白", "兔子", "胆小", 0)
	g.Tiles[1] = "树苗"
	g.Tiles[16] = "池塘"
	g.Tiles[2] = "胡萝卜"
	for range 20 {
		g.step()
	}
	if g.Tiles[1] != "树木" || g.Animals[0].Pos != 0 || g.Tiles[2] != "胡萝卜" {
		t.Fatal(g)
	}
}
func TestDeterministicDaysWithoutCollisions(t *testing.T) {
	a, b := NewGame(), NewGame()
	for range Day * 8 {
		a.step()
		b.step()
		for i, v := range a.Animals {
			if a.occupant(v.Pos) != &a.Animals[i] || !passable(v.Kind, a.Tiles[v.Pos]) || v.Energy < 0 || v.Energy > 100 {
				t.Fatal(v)
			}
		}
	}
	if !reflect.DeepEqual(a, b) {
		t.Fatal("diverged")
	}
	for _, v := range a.Animals {
		if v.Food < 0 {
			t.Error("never ate", v.Name)
		}
	}
}

type transport func(*http.Request) (*http.Response, error)

func (f transport) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }
func TestModelUsesVerifiedMemoriesAndRejectsInventedFacts(t *testing.T) {
	m := Model{URL: "https://example.invalid", Name: "test"}
	for _, ending := range []string{"我很开心。", "我吃了胡萝卜。"} {
		client := &http.Client{Transport: transport(func(r *http.Request) (*http.Response, error) {
			content, _ := json.Marshal(advice{Trait: "好奇", Plan: "休息", Memory: new(int), Ending: ending})
			data, _ := json.Marshal(map[string]any{"choices": []any{map[string]any{"message": map[string]string{"content": string(content)}}}})
			return &http.Response{StatusCode: 200, Body: io.NopCloser(strings.NewReader(string(data)))}, nil
		})}
		m.Client = client
		g := NewGame()
		g.step()
		m.advise(t.Context(), &g)
		a := g.Animals[0]
		if ending == "我很开心。" {
			if !a.Inspired || a.Plan != "休息" || a.Memory == "" || !strings.Contains(g.Events[0], ending) {
				t.Fatal(a)
			}
		} else if a.Inspired || a.Plan != "" || len(g.Events) != 4 {
			t.Fatal(a)
		}
	}
}
