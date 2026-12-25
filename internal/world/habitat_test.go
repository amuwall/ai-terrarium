package world

import (
	"slices"
	"testing"
)

func TestBeeCarriesPollenBetweenTwoFlowersWithoutReplacingOccupiedLand(t *testing.T) {
	var g Game
	g.Tiles[0], g.Tiles[1], g.Tiles[2] = "鲜花", "鲜花", "胡萝卜"
	g.add("蜜蜜", "蜜蜂", "活泼", 0)
	a := &g.Animals[0]
	a.Age, a.Hunger = 1, 44
	g.step()
	if a.Pollen != 1 || g.Tiles[0] != "花苞" || slices.Contains(g.Tiles[:], "浆果") {
		t.Fatal("first visit must only collect pollen", a)
	}
	for range 4 {
		g.step()
	}
	if a.Action != "授粉" || a.Pollen != 0 || g.Tiles[17] != "浆果" || g.Tiles[2] != "胡萝卜" || g.today().Pollinations != 1 {
		t.Fatal(a, g.Tiles)
	}
	g.Tiles[1] = "鲜花"
	a.Pollen = 2
	if g.pollinate(a) || a.Pollen != 2 {
		t.Fatal("single flower cannot pollinate itself")
	}
	g.Tiles[0] = "鲜花"
	a.Pollen = 1
	g.add("小白", "兔子", "活泼", 17)
	if g.pollinate(&g.Animals[0]) || g.Animals[0].Pollen != 1 {
		t.Fatal("a full patch cannot produce more berries")
	}
}

func TestBirdMustEatBerriesAndTravelBeforePlanting(t *testing.T) {
	var g Game
	g.add("小蓝", "小鸟", "好奇", 0)
	a := &g.Animals[0]
	if g.scatterSeed(a) {
		t.Fatal("no seed")
	}
	g.Tiles[0] = "浆果"
	g.feedAtCurrentSite(a)
	if a.SeedFrom != 1 || g.scatterSeed(a) {
		t.Fatal("not far enough")
	}
	g.add("小白", "兔子", "活泼", 3)
	a = &g.Animals[0]
	a.Pos = 2
	g.Tiles[18] = "池塘"
	if !g.scatterSeed(a) || g.Tiles[1] != "树苗" || g.Tiles[3] != "" || g.Tiles[18] != "池塘" || a.SeedFrom != 0 || g.today().Seeds != 1 {
		t.Fatal(a, g.Tiles)
	}
	if g.scatterSeed(a) {
		t.Fatal("seed used twice")
	}
}

func TestBeaverCollectsWoodAndFloodsOnlyVacantBank(t *testing.T) {
	var g Game
	g.Tiles[0], g.Tiles[2], g.Tiles[3], g.Tiles[4] = "树木", "浅滩", "河流", "鲜花"
	g.add("阿坝", "河狸", "活泼", 1)
	a := &g.Animals[0]
	if !g.engineer(a) || !a.Twig || g.Tiles[0] != "树木" {
		t.Fatal("collecting twigs should keep the tree")
	}
	g.add("等候", "青蛙", "活泼", 19)
	a = &g.Animals[0]
	a.Pos = 2
	if g.engineer(a) || !a.Twig || g.Tiles[3] != "河流" {
		t.Fatal("no empty bank")
	}
	g.Animals[1].Pos = 20
	if !g.engineer(a) || a.Action != "筑坝" || a.Twig || g.Tiles[3] != "木坝" || g.Tiles[19] != "池塘" || g.Tiles[2] != "浅滩" || g.Tiles[4] != "鲜花" || g.today().Dams != 1 {
		t.Fatal(a, g.Tiles)
	}
	if !passable("兔子", "木坝") || !passable("河狸", "河流") || passable("河狸", "树木") {
		t.Fatal("invalid dam or swimming routes")
	}
}

func TestBirdTakesSeedBeyondDenseCanopyInsteadOfCirclingOneTree(t *testing.T) {
	g := Generated(3)
	place(t, &g, "小鸟", 30)
	for range Day - 1 {
		g.step()
	}
	if g.today().Seeds != 1 || !slices.Contains(g.Discoveries["小鸟"], "播种") {
		t.Fatalf("ate at %v, planted %d seeds", g.Animals[4].Forage, g.today().Seeds)
	}
}

func TestBeaverCannotUseItsFutureStandingPlaceAsTheOnlyBank(t *testing.T) {
	var g Game
	g.Tiles[2], g.Tiles[3], g.Tiles[18] = "河流", "树木", "树木"
	g.add("阿坝", "河狸", "活泼", 0)
	a := &g.Animals[0]
	a.Twig = true
	if g.engineer(a) && a.Pos == 1 {
		t.Fatal("beaver took up the only place to store water")
	}
}

func TestBeaverLeavesOpenWaterInDevelopedStreams(t *testing.T) {
	var g Game
	g.Tiles[0], g.Tiles[2], g.Tiles[18], g.Tiles[34], g.Tiles[50] = "树木", "河流", "木坝", "木坝", "木坝"
	g.add("木木", "河狸", "活泼", 1)
	a := &g.Animals[0]
	a.Twig = true
	if g.engineer(a) || g.Tiles[2] != "河流" {
		t.Fatal("kept damming an already developed stream")
	}
}

func TestUnsuitableFoodNeverConfirmsLessonOrCountsAsMeal(t *testing.T) {
	var g Game
	g.add("小白", "兔子", "好奇", 0)
	a := &g.Animals[0]
	a.Lesson = &Lesson{Cell: 0, Teacher: "小灰"}
	for _, tile := range []string{"", "草根", "鲜花"} {
		g.Tiles[0] = tile
		g.feedAtCurrentSite(a)
		if a.Lesson.Visited || g.today().Meals != 0 || g.Tiles[0] != tile || a.Hunger != 35 {
			t.Fatalf("credited a meal of %q", tile)
		}
	}
}

func TestAllEightSpeciesShareSeededHabitatsWithoutCollisionOrInvalidMoves(t *testing.T) {
	for id := int64(1); id <= 4; id++ {
		g := Generated(id)
		for i, kind := range []string{"河狸", "蜜蜂", "小鸟", "松鼠"} {
			place(t, &g, kind, i)
		}
		for range 8 * Day {
			previous := map[string]int{}
			for _, a := range g.Animals {
				previous[a.Name] = a.Pos
			}
			g.step()
			for i, a := range g.Animals {
				old, exists := previous[a.Name]
				if g.occupant(a.Pos) != &g.Animals[i] || !passable(a.Kind, g.Tiles[a.Pos]) || exists && distance(a.Pos, old) > 1 {
					t.Fatalf("world %d, tick %d, %s: %d -> %d on %s", id, g.Tick, a.Name, old, a.Pos, g.Tiles[a.Pos])
				}
			}
		}
	}
}

func TestReturnToRestHonorsBlockageAndHunger(t *testing.T) {
	var g Game
	g.add("阿栗", "松鼠", "活泼", 0)
	a := &g.Animals[0]
	a.Age = 1
	a.Energy = 18
	g.act(a)
	if a.Action != "休息" || a.RestSpot != 1 {
		t.Fatal("first sleep was not remembered")
	}
	a.Pos = 2
	a.Action = "探索"
	if !g.returnToRest(a) || a.Pos != 1 || a.Action != "归巢" {
		t.Fatal("did not return")
	}
	a.Hunger = 45
	if g.returnToRest(a) {
		t.Fatal("ignored hunger")
	}
	a.Hunger = 5
	g.Tiles[0] = "池塘"
	if g.returnToRest(a) {
		t.Fatal("returned to a flooded home")
	}
	g.shelter(a)
	if a.RestSpot != 2 {
		t.Fatal("did not relocate")
	}
}
