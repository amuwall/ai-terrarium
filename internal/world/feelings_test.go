package world

import (
	"strings"
	"testing"
)

func TestFeedingBuildsTrustAndPlantingDrawsTrustedAnimals(t *testing.T) {
	for _, trait := range []string{"胆小", "好奇"} {
		var g Game
		g.add("小白", "兔子", trait, 0)
		a := &g.Animals[0]
		for range 2 {
			a.Hunger = 25
			if err := g.Apply(Command{Tool: "喂养", Cell: &a.Pos}); err != nil {
				t.Fatal(err)
			}
		}
		if (a.Affinity < 20) != (trait == "胆小") {
			t.Fatal(trait, a.Affinity)
		}
		p := 3
		if err := g.Apply(Command{Tool: "鲜花", Cell: &p}); err != nil {
			t.Fatal(err)
		}
		g.step()
		g.step()
		if (a.Action == "靠近你") != (trait == "好奇") || trait == "好奇" && a.Pos != 1 {
			t.Fatal(a.Action, a.Pos)
		}
		before := a.Affinity
		g.Tick = Day - 1
		g.step()
		if a.Affinity >= before {
			t.Fatal("trust did not fade")
		}
	}
}

func TestFriendLossPersistsThroughMoodUpdate(t *testing.T) {
	var g Game
	g.add("小白", "兔子", "胆小", 0)
	g.add("小灰", "兔子", "好奇", 5)
	a := &g.Animals[0]
	a.Friends["小灰"] = 5
	g.Animals[1].EndAge = 1
	for range 4 {
		g.step()
	}
	if a.Mood > 65 || !strings.Contains(strings.Join(a.Diary, ""), "想念小灰") {
		t.Fatal(a.Mood, a.Diary)
	}
}

func TestFoxEncounterDivertsForagingUntilMemoryFades(t *testing.T) {
	var g Game
	g.add("小白", "兔子", "好奇", 1)
	g.add("赤尾", "狐狸", "好奇", 2)
	a := &g.Animals[0]
	if !g.handleEncounters(a) {
		t.Fatal("no escape")
	}
	g.Animals = g.Animals[:1]
	a.Pos = 0
	g.Tiles[2] = "胡萝卜"
	a.Hunger = 50
	if next, ok := g.seek(a, true); !ok || next != 16 {
		t.Fatal("unsafe route", next)
	}
	a.Hunger = 70
	if next, ok := g.seek(a, true); !ok || next != 1 {
		t.Fatal("starving animal should risk crossing", next)
	}
	a.Hunger = 50
	g.Tick = Day
	if next, ok := g.seek(a, true); !ok || next != 1 {
		t.Fatal("memory did not fade", next)
	}
}

func TestApproachRecordsArrivalOnceAndYieldsToHunger(t *testing.T) {
	var g Game
	g.add("小白", "兔子", "活泼", 0)
	a := &g.Animals[0]
	a.Affinity = 20
	g.leaveTrace(2)
	g.step()
	g.step()
	if a.Pos != 1 || !strings.Contains(a.Diary[0], "认出了你的脚步声") {
		t.Fatal(a.Pos, a.Diary)
	}
	a.Pos = 0
	if g.approachPlayer(a) {
		t.Fatal("same trace attracted twice")
	}
	g.leaveTrace(3)
	a.Hunger = 40
	g.Tiles[16] = "青草"
	g.step()
	g.step()
	if a.Pos != 16 || a.Action != "觅食" {
		t.Fatal(a.Pos, a.Action)
	}
	g.Tick = g.PlayerUntil
	a.Hunger = 0
	if g.approachPlayer(a) {
		t.Fatal("expired trace attracted animal")
	}
}

func TestGriefExpiresBeforeAnyNewLossOnSameStep(t *testing.T) {
	for _, tc := range []struct {
		name                    string
		secondLoss, friendFirst bool
	}{
		{"expires", false, false},
		{"friend acts first", true, true},
		{"survivor acts first", true, false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			g := Game{Tick: 1}
			g.add("小白", "兔子", "胆小", 0)
			g.add("小灰", "兔子", "好奇", 5)
			g.add("小黑", "兔子", "活泼", 8)
			a := &g.Animals[0]
			a.Friends["小灰"], a.Friends["小黑"] = 5, 5
			g.retire(&g.Animals[1], "走完了一生")
			g.population()
			// Resume just before expiry, between the regular four-step mood updates.
			g.Tick = Day
			a.Age = Day
			if tc.secondLoss {
				g.Animals[1].EndAge = 1
			}
			if tc.friendFirst {
				g.Animals[0], g.Animals[1] = g.Animals[1], g.Animals[0]
			}
			g.step()
			a = &g.Animals[0]
			if tc.secondLoss {
				if a.Mood != 55 || a.Missed != "小黑" || a.GriefUntil != g.Tick+Day {
					t.Fatalf("mood=%d missed=%s until=%d", a.Mood, a.Missed, a.GriefUntil)
				}
			} else if a.Mood != 80 || g.sadness(a) != 0 {
				t.Fatalf("mood=%d sadness=%d", a.Mood, g.sadness(a))
			}
		})
	}
}

func TestGriefRestoresOnlyTheActualMoodDeduction(t *testing.T) {
	var g Game
	g.add("小白", "兔子", "胆小", 0)
	g.add("小灰", "兔子", "好奇", 5)
	a := &g.Animals[0]
	a.Mood = 12
	a.Friends["小灰"] = 5
	g.retire(&g.Animals[1], "走完了一生")
	if a.Mood != 0 {
		t.Fatalf("mood during grief = %d", a.Mood)
	}
	g.Tick = Day - 1
	g.step()
	if a.Mood != 12 {
		t.Fatalf("mood after grief = %d", a.Mood)
	}
}
