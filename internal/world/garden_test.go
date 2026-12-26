package world

import (
	"encoding/json"
	"slices"
	"testing"
)

func TestBridgeOpensCrossingAndRemovalRestoresWater(t *testing.T) {
	for _, waterTile := range []string{"河流", "池塘"} {
		g := Game{}
		p := 0
		build := Command{Tool: "木桥", Cell: &p}
		if g.Apply(build) != ErrAction {
			t.Fatal("bridge on land")
		}
		g.Tiles[p] = waterTile
		if g.Apply(build) != nil || !passable("兔子", g.Tiles[p]) || !passable("小鱼", g.Tiles[p]) || g.today().Water != 1 {
			t.Fatal("crossing lost water or passage")
		}
		if g.Apply(Command{Tool: "清除", Cell: &p}) != nil || g.Tiles[p] != waterTile || passable("兔子", g.Tiles[p]) {
			t.Fatal("water was not restored")
		}
	}
}
func TestLandscapeWelcomesOneGuestWithPersistentCoatAndReplay(t *testing.T) {
	for site, kind := range map[string]string{"鸟屋": "小鸟", "花园": "蝴蝶", "瀑布": "青蛙"} {
		g := Game{Tick: 14}
		p := 0
		if err := g.Apply(Command{Tool: site, Cell: &p}); err != nil {
			t.Fatal(err)
		}
		g.step()
		if len(g.Animals) != 1 || !g.Animals[0].Guest || g.Animals[0].Kind != kind || g.Animals[0].Coat != 4 || !slices.Contains(g.Discoveries[kind], "来访") {
			t.Fatal("missing visitor", site)
		}
		if site == "鸟屋" && g.Animals[0].RestSpot != 1 {
			t.Fatal("bird did not adopt house")
		}
		data, err := json.Marshal(g)
		if err != nil {
			t.Fatal(err)
		}
		var restored Game
		if err = json.Unmarshal(data, &restored); err != nil {
			t.Fatal(err)
		}
		restored.Restore()
		if !restored.Animals[0].Guest || restored.Animals[0].Coat != 4 || restored.Archive.Clips[0].Frames[1].Subjects[0].Coat != 4 {
			t.Fatal("lost guest or coat")
		}
		restored.Animals[0].Pos = 3
		restored.Tick = 45
		restored.welcomeGuest()
		if len(restored.Animals) != 1 {
			t.Fatal("duplicate guest")
		}
	}
}
func TestGardenRespectsSeasonsOccupancyCapacityAndChallenge(t *testing.T) {
	g := Game{Tick: 15, Season: "冬"}
	g.Tiles[0] = "花园"
	g.welcomeGuest()
	g.Season = "春"
	g.Tick = 75
	g.welcomeGuest()
	if len(g.Animals) != 0 {
		t.Fatal("butterfly arrived in winter or at night")
	}
	g.Tick = 15
	g.add("兔", "兔子", "活泼", 0)
	g.welcomeGuest()
	if len(g.Animals) != 1 {
		t.Fatal("overlap")
	}
	g.Animals = make([]Animal, maxAnimals)
	g.welcomeGuest()
	if len(g.Animals) != maxAnimals {
		t.Fatal("capacity exceeded")
	}
	g.Animals = nil
	g.Challenge = &Challenge{}
	p := 1
	if g.Apply(Command{Tool: "倒木", Cell: &p}) != ErrAction {
		t.Fatal("challenge construction")
	}
	g.welcomeGuest()
	if len(g.Animals) > 0 {
		t.Fatal("challenge visitor")
	}
}
func TestHappyChildPlaysBesideParentWithoutOverridingHunger(t *testing.T) {
	g := Game{}
	g.add("母兔", "兔子", "活泼", 0)
	g.add("幼兔", "兔子", "活泼", 1)
	child := &g.Animals[1]
	child.Age, child.Parents, child.Mood = 1, []string{"母兔"}, 99
	g.act(child)
	if child.Action != "嬉戏" || child.Mood != 100 || len(child.History) == 0 || g.Animals[0].Mood != 84 {
		t.Fatal("family play", child)
	}
	child.Age, child.Hunger = 13, 45
	g.Tiles[1] = "青草"
	g.act(child)
	if child.Action != "进食" {
		t.Fatal("hungry child did not eat")
	}
}
func TestSeasonalWondersEndAndRetainDiscovery(t *testing.T) {
	for tick, name := range map[int]string{4*Day + 30: "枫叶雨", 7*Day + 72: "冬夜极光"} {
		g := baseMap()
		g.Tick = tick
		g.forecast()
		g.census()
		g.skyEvent()
		if g.Wonder != name {
			t.Fatal(g.Wonder)
		}
		g.Tick += 32
		g.skyEvent()
		if g.Wonder == name || g.Wonders[name] != tick {
			t.Fatal("discovery window", name)
		}
	}
}
