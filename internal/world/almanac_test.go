package world

import (
	"slices"
	"strings"
	"testing"
)

func TestEveryHabitatHasAChanceToWitnessAllFourWonders(t *testing.T) {
	for id := int64(1); id <= 24; id++ {
		g := Game{Seed: uint64(id)}
		for i := 0; i < 10; i++ {
			g.Tiles[i] = "鲜花"
		}
		for i := 10; i < 14; i++ {
			g.Tiles[i] = "池塘"
		}
		for d := 0; d < 8*3; d++ {
			for _, phase := range []int{0, 20, 70, 88, 119} {
				g.Tick = d*Day + phase
				g.forecast()
				g.census()
				g.skyEvent()
			}
		}
		for _, name := range []string{"百花盛开", "雨后彩虹", "萤火虫之夜", "流星雨"} {
			if _, ok := g.Wonders[name]; !ok {
				t.Fatalf("seed %d after 3 years: missing %s, found %v", id, name, g.Wonders)
			}
		}
	}
}

func TestAlmanacRecordsWondersAndClipsOnceWithoutForgingHistoryOnRestore(t *testing.T) {
	g := Game{Seed: 2, Tick: 15}
	for i := 0; i < 10; i++ {
		g.Tiles[i] = "鲜花"
	}
	g.Restore()
	if g.Wonder != "" || len(g.Wonders) != 0 || g.Almanac[0].Start != 15 {
		t.Fatal("invented prior events", g.Almanac)
	}
	g.step()
	g.step()
	if g.Wonder != "百花盛开" || g.Wonders["百花盛开"] != 16 || len(g.today().Wonders) != 1 || len(g.Archive.Clips) != 1 {
		t.Fatal("missing or repeated wonder", g.Wonders, g.today(), len(g.Archive.Clips))
	}
	if !strings.Contains(g.Archive.Clips[0].Moments[0].Line, "百花盛开") {
		t.Fatal("missing wonder caption")
	}
	g.Restore()
	if len(g.today().Wonders) != 1 || g.Wonders["百花盛开"] != 16 {
		t.Fatal("reassigned first sighting")
	}
	for range Day * 17 {
		g.step()
	}
	if len(g.Almanac) != 16 || g.Wonders["百花盛开"] != 16 || slices.Contains(g.today().Wonders, "雨后彩虹") && g.Almanac[1].Weather != "雨" {
		t.Fatal("incorrect history retention", g.Almanac)
	}
}

func TestFootpathsWearAwayAndFlyingAnimalsLeaveNoTracks(t *testing.T) {
	var g Game
	for _, kind := range []string{"蜜蜂", "小鸟", "蝴蝶"} {
		g.walk(&Animal{Kind: kind, Pos: 0})
	}
	if g.Trails[0] != 0 {
		t.Fatal(g.Trails[0])
	}
	for range 12 {
		g.walk(&Animal{Kind: "兔子", Pos: 0})
	}
	if g.Trails[0] != 9 {
		t.Fatal(g.Trails[0])
	}
	for range Day * 5 {
		g.step()
	}
	if g.Trails[0] != 0 {
		t.Fatal("trail never fades")
	}
}
