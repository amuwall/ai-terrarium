package world

import (
	"encoding/json"
	"slices"
	"testing"
)

func TestSketchKeepsEdgeHabitatAndDiscoveriesAfterReload(t *testing.T) {
	g := Generated(3)
	a := &g.Animals[0]
	a.Pos = Size - 1
	g.Tiles[a.Pos] = "青草"
	for range 15 {
		g.milestone(a, "看到了青草")
	}
	if err := g.Apply(Command{Tool: "喂养", Cell: &a.Pos}); err != nil {
		t.Fatal(err)
	}
	g.Tiles[a.Pos] = ""
	a.Action = "探索"
	raw, err := json.Marshal(g)
	if err != nil {
		t.Fatal(err)
	}
	var next Game
	if err = json.Unmarshal(raw, &next); err != nil {
		t.Fatal(err)
	}
	next.Restore()
	pages := next.Animals[0].Sketches
	if len(pages) != 12 || pages[0].Tiles[20] != "青草" || !slices.Contains(pages[0].Subjects, Subject{"小白", "兔子", 20, 0}) {
		t.Fatal(pages)
	}
	if !slices.Contains(next.Discoveries["兔子"], "进食") {
		t.Fatal(next.Discoveries)
	}
}

func TestNewbornInheritsCoatAndAppearsInFamilySketches(t *testing.T) {
	var g Game
	g.add("甲", "兔子", "好奇", 0)
	g.add("乙", "兔子", "胆小", 1)
	for i := range g.Animals {
		g.Animals[i].Age = Day
		g.Animals[i].Coat = i + 1
	}
	g.population()
	if len(g.Animals) != 3 {
		t.Fatal(g.Animals)
	}
	child := g.Animals[2]
	if !slices.Contains(g.Discoveries[child.Kind], child.Action) {
		t.Fatal("missing newborn action", g.Discoveries)
	}
	if child.Coat != 1 && child.Coat != 2 {
		t.Fatal(child.Coat)
	}
	for _, a := range g.Animals {
		if !slices.Contains(a.Sketches[0].Subjects, Subject{child.Name, child.Kind, 7, child.Coat}) {
			t.Fatal(a.Sketches)
		}
	}
}

func TestDiscoveriesKeepEscapeBeforeCaptureInTheSameStep(t *testing.T) {
	g := NewHabitat(1, grove)
	place(t, &g, "松鼠", 0)
	place(t, &g, "狐狸", 16)
	place(t, &g, "狐狸", 2)
	for _, p := range []int{1, 17, 32, 3, 18} {
		place(t, &g, "树苗", p)
	}
	for range 35 {
		g.step()
	}
	if slices.Contains(g.Discoveries["松鼠"], "躲避") {
		t.Fatal("squirrel escaped before the opening was cleared")
	}
	place(t, &g, "清除", 1)
	g.step()
	if len(g.Archive.Departed) != 1 || g.Archive.Departed[0].Kind != "松鼠" || g.Archive.Departed[0].Tick != 36 {
		t.Fatal("expected the escaping squirrel to be caught at tick 36")
	}
	if !slices.Contains(g.Discoveries["松鼠"], "躲避") {
		t.Fatalf("missing escape: %v, recorded moments: %v", g.Discoveries["松鼠"], g.Archive.Clips[0].Moments)
	}
}
