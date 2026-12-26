package world

import (
	"encoding/json"
	"reflect"
	"strings"
	"testing"
)

func TestSeasonalWorldsStartWithLegalResidentsAndResumeIdentically(t *testing.T) {
	for _, m := range []string{woodland, valley, lagoon} {
		for id := int64(1); id < 9; id++ {
			g := NewHabitat(id, m)
			if g.Challenge != nil {
				t.Fatal("unexpected challenge")
			}
			for range 8*Day + 30 {
				for _, a := range g.Animals {
					if !passable(a.Kind, g.Tiles[a.Pos]) || g.occupant(a.Pos).Name != a.Name {
						t.Fatalf("%s %d %d %s %s", m, id, g.Tick, a.Name, g.Tiles[a.Pos])
					}
				}
				g.step()
			}
			data, err := json.Marshal(g)
			if err != nil {
				t.Fatal(err)
			}
			var h Game
			if err = json.Unmarshal(data, &h); err != nil {
				t.Fatal(err)
			}
			h.Restore()
			g.step()
			h.step()
			if !reflect.DeepEqual(g, h) {
				t.Fatalf("world changed on restore: %s %d", m, id)
			}
		}
	}
}

func TestOnlyUnconsumedWinterFoodCanSprout(t *testing.T) {
	g := NewHabitat(1, valley)
	g.step()
	g.step()
	if g.Animals[0].Action != "藏果" || g.Tiles[2] != "藏果" || g.Tiles[19] != "" {
		t.Fatal(g.Animals[0], g.Tiles[2], g.Tiles[19])
	}
	g.Tick = 6 * Day
	g.forecast()
	g.succession()
	if g.Tiles[2] != "冬粮" {
		t.Fatal("no winter stores")
	}
	g.Tiles[4] = "冬粮"
	a := &g.Animals[0]
	a.Pos = 4
	a.Hunger = 60
	g.feedAtCurrentSite(a)
	g.Tick = 8 * Day
	g.forecast()
	g.succession()
	if g.Tiles[2] != "树苗" || g.Tiles[4] != "" || g.today().Seeds != 1 {
		t.Fatal(g.Tiles[2], g.Tiles[4])
	}
}

func TestFishCannotCrossLandOrEatTwiceInDepletedPool(t *testing.T) {
	g := Game{}
	g.Tiles[0] = "池塘"
	p := 1
	if g.Apply(Command{Tool: "小鱼", Cell: &p}) == nil {
		t.Fatal("fish on land")
	}
	g.add("银铃", "小鱼", "好奇", 0)
	a := &g.Animals[0]
	if !g.forageNearby(a) || g.forageNearby(a) || g.today().Meals != 1 {
		t.Fatal("duplicate meal")
	}
	g.Tick = Day / 2
	if !g.forageNearby(a) {
		t.Fatal("missing replenishment")
	}
}

func TestHomeUsesEmptyGroundAndAcceleratesRest(t *testing.T) {
	g := Game{}
	g.add("白", "兔子", "胆小", 0)
	a := &g.Animals[0]
	a.Age = 31
	g.Tiles[0] = "鲜花"
	if g.settle(a) {
		t.Fatal("replaced resource")
	}
	g.Tiles[0] = ""
	if !g.settle(a) || a.RestSpot != 1 || g.Tiles[0] != "兔洞" {
		t.Fatal("no home")
	}
	a.Energy = 4
	g.act(a)
	if a.Energy != 28 {
		t.Fatal("no rest bonus")
	}
}

func TestYearClosesBeforeSpringAndDepartedKeepIllustrations(t *testing.T) {
	g := NewGame()
	g.Tick = 8*Day - 1
	g.forecast()
	g.census()
	g.Animals[0].EndAge = 1
	g.step()
	r := g.Playback()
	if len(r.Years) != 1 || len(r.Years[0].Days) != 1 || r.Years[0].Days[0].Scene.Tick != 8*Day-1 || r.Years[0].Days[0].Note.Deaths != 0 || g.today().Deaths != 1 || len(r.Departed[0].Sketches) == 0 {
		t.Fatal("year or biography lost")
	}
	for i := 1; i < 12; i++ {
		g.Tick = (i+1)*8*Day - 1
		g.closeDay()
	}
	if len(g.Archive.Years) != 10 || g.Archive.Years[0].Number != 12 {
		t.Fatal("unbounded history")
	}
}

func TestRepeatedMealsTeachPreferenceAndReunionRequiresSeparation(t *testing.T) {
	var g Game
	g.add("白", "兔子", "胆小", 0)
	g.add("栗", "松鼠", "好奇", 16)
	a, b := &g.Animals[0], &g.Animals[1]
	for range 3 {
		a.Hunger = 55
		g.Tiles[0] = "青草"
		g.feedAtCurrentSite(a)
	}
	g.Tiles[0] = ""
	g.Tiles[2] = "青草"
	b.Pos = 18
	g.Tiles[16] = "胡萝卜"
	a.Food = 16
	if next, ok := g.seek(a, true); a.Favourite != "青草" || !ok || next != 1 {
		t.Fatal("preference lost")
	}
	b.Pos = 16
	a.Friends[b.Name] = 5
	g.trackReunions()
	for _, steps := range []int{Day/2 - 1, Day / 2} {
		b.Pos = 18
		for range steps {
			g.Tick++
			g.trackReunions()
		}
		b.Pos = 16
		g.Tick++
		g.trackReunions()
		if steps < Day/2 && strings.Contains(strings.Join(a.History, ""), "重逢") {
			t.Fatal("reunited too early")
		}
	}
	if a.Mood != 100 || !strings.Contains(a.History[0], "重逢") {
		t.Fatal(a.History)
	}
	n := len(a.History)
	g.Tick++
	g.trackReunions()
	if len(a.History) != n {
		t.Fatal("adjacent animals keep reuniting")
	}
}

func TestHibernationSlowsHungerAndDoesNotLeaveStaleThought(t *testing.T) {
	g := Game{Season: "冬", Tick: 6 * Day}
	g.add("松露", "刺猬", "胆小", 0)
	a := &g.Animals[0]
	a.Thought = "去找吃的"
	for range 12 {
		g.step()
	}
	if a.Hunger != 36 || a.Action != "冬眠" || a.Thought == "去找吃的" {
		t.Fatal(a.Hunger, a.Action, a.Thought)
	}
}

func TestTrustedBirdGivesOneKeepsakeOnReachingPlayer(t *testing.T) {
	var g Game
	g.add("蓝羽", "小鸟", "好奇", 0)
	a := &g.Animals[0]
	a.Affinity = 30
	g.leaveTrace(2)
	g.step()
	g.step()
	if a.Action != "赠礼" || a.Pos != 1 || g.Tiles[2] != "" || len(a.History) != 1 {
		t.Fatal(a)
	}
	g.leaveTrace(3)
	g.step()
	g.step()
	if len(a.History) != 1 {
		t.Fatal("gift repeated")
	}
}

func TestNewSnowCoversOnlyWinterTracksAndLeavesRecordedSceneIntact(t *testing.T) {
	g := Game{Season: "冬", Tick: 6 * Day}
	g.walk(&Animal{Kind: "兔子", Pos: 0})
	g.walk(&Animal{Kind: "猫头鹰", Pos: 1})
	f := g.frame()
	if len(g.Snowprints) != 1 || g.Snowprints[0] != g.Tick {
		t.Fatal(g.Snowprints)
	}
	g.Tick += Day / 6
	g.fadePaths()
	if len(g.Snowprints) != 0 || len(f.Snowprints) != 1 || g.Trails[0] != 1 {
		t.Fatal(g.Snowprints, f.Snowprints)
	}
}

func TestLifeStoryKeepsEarliestSketchWithTwelveRecentScenes(t *testing.T) {
	g := NewGame()
	a := &g.Animals[0]
	original := a.Sketches[0]
	for range 20 {
		g.Tick++
		g.milestone(a, "在草地散步")
	}
	g.retire(a, "走完了一生")
	story := g.Archive.Departed[0]
	if len(story.Sketches) != 12 || story.FirstPage == nil || !reflect.DeepEqual(*story.FirstPage, original) {
		t.Fatal("lost opening scene")
	}
}

func TestAutumnCacheAndNestDoNotReplaceOccupiedSites(t *testing.T) {
	g := Game{Season: "秋", Tick: 4 * Day}
	g.add("栗子", "松鼠", "好奇", 0)
	g.add("同伴", "小鸟", "活泼", 1)
	g.Tiles[1] = "浆果"
	g.Tiles[2] = "树木"
	a, b := &g.Animals[0], &g.Animals[1]
	b.Age = Day
	if g.cacheFruit(a) || g.settle(b) || g.Tiles[1] != "浆果" {
		t.Fatal("occupied berries were overwritten")
	}
	b.Pos = 3
	if !g.cacheFruit(a) || g.Tiles[16] != "藏果" || g.Tiles[1] != "" {
		t.Fatal("failed to move one berry")
	}
	if !g.settle(b) || g.Tiles[3] != "鸟巢" || b.RestSpot != 4 {
		t.Fatal("missing nest")
	}
}

func TestSeasonalStorytellerUsesOnlyRecordedEvidence(t *testing.T) {
	g := NewHabitat(3, valley)
	a := &g.Animals[0]
	if list := g.answers(a, "纪录片旁白"); len(list) != 1 {
		t.Fatal("unverified memory", list)
	}
	g.step()
	g.step()
	if !strings.Contains(strings.Join(g.answers(a, "这里发生了什么？"), ""), "埋下") {
		t.Fatal("missing verified activity")
	}
}

func TestUnattendedForestCanGrowButDoesNotSealCrossing(t *testing.T) {
	g := Game{Season: "春", Tick: 8 * Day}
	g.Tiles[0], g.Tiles[1], g.Tiles[2], g.Tiles[3] = "灌丛", "浅滩", "冬粮", "灌丛"
	g.succession()
	if g.Tiles[0] != "灌丛" || g.Tiles[2] != "浆果" || g.Tiles[3] != "树苗" {
		t.Fatal(g.Tiles)
	}
}

func TestAdjacentHedgehogsNeverReuniteAfterHibernatingTogether(t *testing.T) {
	g := Game{Tick: 6*Day - 12}
	g.add("甲", "刺猬", "胆小", 0)
	g.add("乙", "刺猬", "胆小", 1)
	g.Tiles[2], g.Tiles[16], g.Tiles[17] = "树木", "树木", "树木"
	for i := range g.Animals {
		g.Animals[i].Hunger = 14
	}
	for range 2*Day + 18 {
		g.step()
		if len(g.Animals) != 2 || distance(g.Animals[0].Pos, g.Animals[1].Pos) != 1 {
			t.Fatal("animals separated")
		}
		if strings.Contains(strings.Join(g.Events, ""), "重逢") {
			t.Fatalf("false reunion at %d: %v", g.Tick, g.Events[0])
		}
	}
	if g.Animals[0].Friends["乙"] < 5 {
		t.Fatal("not friends")
	}
}

func TestDeerOnlyFollowsWhenAwayFromAllCompanions(t *testing.T) {
	var g Game
	g.add("甲", "梅花鹿", "胆小", 0)
	g.add("乙", "梅花鹿", "胆小", 5)
	g.add("丙", "梅花鹿", "胆小", 6)
	for _, i := range []int{1, 2} {
		a := &g.Animals[i]
		before := a.Pos
		if g.herd(a) || a.Pos != before {
			t.Errorf("%s left nearby companion for %d", a.Name, a.Pos)
		}
		a.Pos = before
	}
	g.Animals[2].Pos = 10
	if !g.herd(&g.Animals[2]) || g.Animals[2].Action != "结伴" {
		t.Fatal("isolated deer did not follow")
	}
}
