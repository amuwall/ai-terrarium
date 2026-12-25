package world

import (
	"reflect"
	"slices"
	"strings"
	"testing"
)

func TestGeneratedWorldRepeatsAcrossSeasons(t *testing.T) {
	a, b := Generated(7), Generated(7)
	if a.Tiles == Generated(8).Tiles || !slices.Contains(a.Tiles[:], "河流") {
		t.Fatal("missing map variation")
	}
	for range 8 * Day {
		a.step()
		b.step()
		for i, v := range a.Animals {
			if a.occupant(v.Pos) != &a.Animals[i] || !passable(v.Kind, a.Tiles[v.Pos]) {
				t.Fatal(v)
			}
		}
	}
	if !reflect.DeepEqual(a, b) {
		t.Fatal("diverged")
	}
}
func TestDroughtStopsRegrowthAndStormDamagesTrees(t *testing.T) {
	g := Game{Tick: 3*Day - 1}
	g.Tiles[0] = "青草"
	g.step()
	if g.Season != "夏" || g.Tiles[0] != "草根" {
		t.Fatal(g.Weather)
	}
	g.Tick = 5*Day - 1
	g.Tiles[0] = "树木"
	g.Tiles[1] = "树苗"
	g.step()
	if g.Season != "秋" || g.Tiles[0] != "树苗" || g.Tiles[1] != "幼树" {
		t.Fatal(g.Weather, g.Tiles[:2])
	}
	for range 10 {
		g.step()
	}
	if g.Tiles[0] != "幼树" {
		t.Fatal(g.Tick, g.Tiles[0])
	}
}
func TestBirthInheritsTraitAndRespectsKinshipAndCooldown(t *testing.T) {
	var g Game
	g.add("甲", "松鼠", "好奇", 0)
	g.add("乙", "松鼠", "胆小", 1)
	for i := range g.Animals {
		g.Animals[i].Age = Day
	}
	g.step()
	if len(g.Animals) != 3 {
		t.Fatal(g.Animals)
	}
	c := &g.Animals[2]
	if !related(c, &g.Animals[0]) || !related(c, &g.Animals[1]) || !slices.Contains([]string{"好奇", "胆小"}, c.Trait) || !c.Inspired || c.Age != 0 {
		t.Fatal(c)
	}
	g.population()
	if len(g.Animals) != 3 {
		t.Fatal("cooldown")
	}
}
func TestPredationAndExtinctionAllowRepopulation(t *testing.T) {
	var g Game
	g.add("狐", "狐狸", "好奇", 0)
	g.add("兔", "兔子", "好奇", 1)
	g.Animals[0].Hunger = 69
	g.Animals[0].Age = 1
	g.step()
	if len(g.Animals) != 1 || len(g.Memorial) != 1 || g.Animals[0].Hunger != 5 {
		t.Fatal(g.Animals)
	}
	g.Animals[0].Age = lifespan - 1
	g.step()
	g.step()
	if len(g.Animals) != 0 || len(g.Memorial) != 2 {
		t.Fatal(g.Animals)
	}
	if g.Apply(Command{Tool: "松鼠", Cell: new(int)}) != nil {
		t.Fatal("repopulation failed")
	}
}
func TestFriendSharesVerifiedFoodAndCompetitionChangesMemory(t *testing.T) {
	var g Game
	g.add("甲", "松鼠", "好奇", 0)
	g.add("乙", "松鼠", "胆小", 1)
	a, b := &g.Animals[0], &g.Animals[1]
	a.Hunger, b.Hunger = 50, 50
	a.Friends[b.Name] = 4
	b.Food = 2
	g.meet(a, b)
	if a.Food != -1 {
		t.Fatal("shared missing food")
	}
	g.Tiles[2] = "浆果"
	g.meet(a, b)
	if a.Helper != b.Name || a.Food != 2 {
		t.Fatal(a)
	}
	g.meet(a, b)
	if a.Rival != b.Name || a.Food != -1 {
		t.Fatal(a)
	}
	for range 31 {
		g.record(a, "休息")
	}
	if !strings.Contains(a.History[2], "朋友") || len(a.Diary) != 30 {
		t.Fatal(a.History)
	}
}
func TestOldSaveKeepsAgeAndCustomTraitIsValidated(t *testing.T) {
	g := NewGame()
	a := &g.Animals[0]
	a.Age = 2 * lifespan
	a.EndAge = 0
	g.Restore()
	if a.EndAge != a.Age+2*Day {
		t.Fatal(a)
	}
	cmd := Command{Cell: &a.Pos, Tool: "性格", Trait: "未知"}
	if g.Apply(cmd) != ErrAction {
		t.Fatal("accepted invalid trait")
	}
	cmd.Trait = "活泼"
	if g.Apply(cmd) != nil || a.Trait != "活泼" || !a.Inspired {
		t.Fatal(a)
	}
}

func TestForagingRemembersOlderSitesButYieldsContestedFood(t *testing.T) {
	var g Game
	g.add("栗子", "松鼠", "好奇", 0)
	a := &g.Animals[0]
	a.Forage = []int{2, 3}
	g.Tiles[3] = "浆果"
	g.Tiles[16] = "浆果"
	if next, ok := g.seek(a, true); !ok || next != 1 {
		t.Fatal("forgot older site")
	}
	a.Avoid = 3 + 1
	if next, ok := g.seek(a, true); !ok || next != 16 {
		t.Fatal("did not yield")
	}
}

func TestEscapeAndDiscoveryRequireActualMovement(t *testing.T) {
	var g Game
	g.add("兔", "兔子", "胆小", 0)
	g.add("狐", "狐狸", "好奇", 1)
	a := &g.Animals[0]
	a.Age = 1
	g.Animals[1].Hunger = 55
	g.Tiles[16] = "树木"
	g.step()
	if len(a.History) != 0 {
		t.Fatal(a.History)
	}
	g.Tiles[16] = ""
	g.Tiles[17] = "河流"
	g.step()
	g.step()
	if a.Pos != 16 || len(a.History) != 2 || !strings.Contains(a.History[0], "湿地") {
		t.Fatal(a)
	}
}

func TestRivalYieldsUntilEatingAlternativeEvenWhenCrossingContestedCell(t *testing.T) {
	var g Game
	g.add("甲", "兔子", "好奇", 0)
	g.add("乙", "兔子", "好奇", 16)
	for i := range g.Animals {
		a := &g.Animals[i]
		a.Age, a.Hunger, a.Food = 1, 50, 2
		a.Forage = []int{2}
	}
	g.Tiles[2], g.Tiles[4] = "青草", "青草"
	for range 9 {
		g.step()
	}
	a, b := g.Animals[0], g.Animals[1]
	if a.Rival != "乙" || a.Food != 4 || b.Food != 2 || b.Hunger >= 40 || a.Avoid != 0 {
		t.Fatalf("甲吃了 %d，乙吃了 %d，避让标记 %d", a.Food, b.Food, a.Avoid)
	}
}

func TestAvoidedSiteIsNotSharedAgainAndBecomesAvailableWhenAlternativeDisappears(t *testing.T) {
	var g Game
	g.add("甲", "兔子", "好奇", 0)
	g.add("乙", "兔子", "好奇", 16)
	a, b := &g.Animals[0], &g.Animals[1]
	a.Hunger, a.Avoid, b.Food = 50, 3, 2
	a.Friends[b.Name] = 5
	g.Tiles[2], g.Tiles[4] = "青草", "青草"
	g.meet(a, b)
	if a.Food != -1 {
		t.Fatal("重新分享了争夺中的食物")
	}
	a.Pos = 2
	a.Age = 1
	g.Tiles[4] = ""
	g.act(a)
	if a.Action != "进食" || a.Avoid != 0 {
		t.Fatal(a)
	}
}
