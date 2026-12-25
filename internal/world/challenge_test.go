package world

import (
	"encoding/json"
	"errors"
	"reflect"
	"slices"
	"strings"
	"testing"
)

func place(t *testing.T, g *Game, tool string, p int) {
	t.Helper()
	if err := g.Apply(Command{Tool: tool, Cell: &p, Revision: g.Revision}); err != nil {
		t.Fatal(tool, p, err)
	}
}

func TestCozyStillForagesAndAgesWithoutPredationOrStarvation(t *testing.T) {
	g := Game{Mode: cozy}
	g.add("赤尾", "狐狸", "好奇", 0)
	g.add("小白", "兔子", "胆小", 1)
	for i := range g.Animals {
		g.Animals[i].Hunger = 99
	}
	g.Tiles[16] = "浆果"
	for range Day {
		g.step()
	}
	if len(g.Animals) != 2 || g.Animals[0].Food != 16 || g.Animals[1].Health != 100 {
		t.Fatal("cozy animal was harmed or did not eat")
	}
	g.Animals[0].Age = lifespan - 1
	g.step()
	if len(g.Animals) != 1 {
		t.Fatal("natural lifespan was ignored")
	}
}

func TestChallengeCanBeCompletedWithPlayerTools(t *testing.T) {
	for _, m := range Modes() {
		if m.Hint == "" || m.Name == wild {
			continue
		}
		t.Run(m.Name, func(t *testing.T) {
			for id := int64(1); id <= 6; id++ {
				g := NewHabitat(id, m.Name)
				switch m.Name {
				case grove:
					for p := 0; p < 8; p++ {
						place(t, &g, "树苗", p)
					}
					place(t, &g, "鲜花", 69)
					place(t, &g, "鲜花", 70)
				case rabbits, winter:
					p := 0
					if err := g.Apply(Command{Tool: "兔子", Cell: &p}); !errors.Is(err, ErrAction) {
						t.Fatal("illegal addition")
					}
				case balance:
					place(t, &g, "兔子", 0)
				case marsh:
					place(t, &g, "青蛙", 89)
				}
				for i := 0; i < 4*Day && g.Challenge.Status == running; i++ {
					if m.Name == balance || m.Name == winter {
						for _, a := range g.Animals {
							if a.Hunger >= 45 {
								place(t, &g, "喂养", a.Pos)
							}
						}
					}
					g.step()
				}
				if g.Challenge.Status != won {
					t.Fatalf("world %d: %+v, latest %v", id, g.Challenge, g.Events[:min(5, len(g.Events))])
				}
				ended := g.Challenge.FinishedAt
				for range 10 {
					g.step()
				}
				if g.Challenge.FinishedAt != ended || g.Challenge.Status != won {
					t.Fatal("victory was lost")
				}
			}
		})
	}
}

func TestObservationCannotBeManipulatedAndDailyAdvanceMatchesSingleSteps(t *testing.T) {
	g := NewHabitat(4, wild)
	if err := g.Apply(Command{Tool: "静观一天"}); err != ErrAction {
		t.Fatal("skipped preparation")
	}
	place(t, &g, "开始观察", 0)
	p := 0
	for _, tool := range []string{"清除", "兔子", "喂养", "性格", "开始观察"} {
		if err := g.Apply(Command{Tool: tool, Cell: &p}); err != ErrAction {
			t.Fatal(tool, err)
		}
	}
	b := NewHabitat(4, wild)
	place(t, &b, "开始观察", 0)
	place(t, &g, "静观一天", 0)
	for range Day {
		b.step()
	}
	if !reflect.DeepEqual(g, b) {
		t.Fatal("fast forward changed simulation")
	}
	g.Animals[0].EndAge = g.Animals[0].Age + 1
	place(t, &g, "静观一天", 0)
	if g.Tick != Day+1 || g.Challenge.Status != lost || g.locked() {
		t.Fatal(g.Challenge)
	}
}

func TestChallengeCannotCreditActionsThatDidNotHappen(t *testing.T) {
	g := NewHabitat(2, marsh)
	place(t, &g, "青蛙", 0)
	place(t, &g, "喂养", 0)
	if g.Challenge.Status == won || g.Challenge.Focus != "" {
		t.Fatal("credited hand feeding")
	}
	g.step()
	g.step()
	g.step()
	g.step()
	if !slices.Contains(g.Tiles[:], "木坝") || g.Challenge.Status == won {
		t.Fatal("expected only a dam", g.Challenge)
	}
	b := NewHabitat(2, balance)
	place(t, &b, "兔子", 0)
	for range 50 {
		if err := b.Apply(Command{Tool: "性格", Trait: "活泼", Cell: new(int)}); err != nil {
			t.Fatal(err)
		}
	}
	if b.Challenge.Streak != 0 {
		t.Fatal("clicks counted towards the streak")
	}
}

func TestUnattendedReserveCanSustainTwoSpeciesForTenYears(t *testing.T) {
	g := NewHabitat(1, wild)
	for i := range 3 {
		place(t, &g, "兔子", i)
		place(t, &g, "蝴蝶", Width+i)
	}
	place(t, &g, "开始观察", 0)
	for range 80 {
		place(t, &g, "静观一天", 0)
		if len(g.Animals) > g.capacity() || len(g.Archive.Departed) > 40 || len(g.Archive.Clips) > 10 || len(g.Almanac) > 16 {
			t.Fatal("exceeded reserve or recording capacity")
		}
	}
	if g.Tick != 80*Day || g.Challenge.Status != won || g.diversity() != 2 {
		t.Fatal(g.Challenge)
	}
}

func TestLastRabbitChallengeEndsWhenNoFamilyMemoryCanBeRecovered(t *testing.T) {
	g := NewHabitat(2, rabbits)
	g.Animals = g.Animals[:1]
	g.Animals[0].Parents = []string{"往昔", "长辈"}
	g.checkChallenge(true)
	if g.Challenge.Status != lost {
		t.Fatal("no parent left to teach the last rabbit")
	}
}

func TestLastSurvivingRabbitCanStillRevisitALesson(t *testing.T) {
	g := NewHabitat(2, rabbits)
	g.Animals = g.Animals[:1]
	a := &g.Animals[0]
	a.Parents = []string{"往昔", "长辈"}
	a.Lesson = &Lesson{Cell: a.Pos, Teacher: "往昔"}
	g.checkChallenge(true)
	if g.Challenge.Status != running {
		t.Fatal("there is still a chance to eat")
	}
	g.feedAtCurrentSite(a)
	g.checkChallenge(true)
	if g.Challenge.Status != won {
		t.Fatal("lesson was not counted")
	}
}

func TestChallengeConclusionStillAvailableAfterContinuingInSandbox(t *testing.T) {
	g := NewHabitat(1, marsh)
	place(t, &g, "青蛙", 89)
	for i := 0; i < Day && g.Challenge.Status == running; i++ {
		g.step()
	}
	if g.Challenge.Status != won {
		t.Fatal("test needs a finished challenge")
	}
	tick := g.Challenge.FinishedAt
	for range 15 {
		g.startFrame()
		g.Tick++
		g.milestone(&g.Animals[0], "新的经历")
		g.finishFrame()
	}
	history := g.Playback()
	for _, clip := range history.Clips {
		if clip.Tick == tick {
			return
		}
	}
	t.Fatal("conclusion lost as new events were recorded")
}

func TestMarshEndsWhenAllRiversHaveBeenRemovedBeforeConstruction(t *testing.T) {
	g := NewHabitat(4, marsh)
	for p, tile := range g.Tiles {
		if tile == "河流" {
			place(t, &g, "清除", p)
		}
	}
	if g.Challenge.Status != lost {
		t.Fatal("unwinnable wetland challenge is still running")
	}
	if g.Tick != 0 || len(g.Archive.Clips) != 1 || len(g.Archive.Clips[0].Frames) != 1 {
		t.Fatal("missing end frame or advanced the clock")
	}
	for range 2 * Day {
		g.step()
	}
	if g.Challenge.Status != lost || g.Archive.Clips[len(g.Archive.Clips)-1].Tick != 0 {
		t.Fatal("lost the ending after resuming the world")
	}
}

func TestForestStreakResetsAboveTheUpperBound(t *testing.T) {
	g := NewHabitat(2, balance)
	place(t, &g, "兔子", 0)
	g.step()
	if g.Challenge.Streak != 1 {
		t.Fatal("missing coexistence step")
	}
	for p := 1; p <= 4; p++ {
		place(t, &g, "兔子", p)
	}
	if g.Challenge.Streak != 0 || g.Challenge.Status != running {
		t.Fatal("too many rabbits", g.Challenge)
	}
}

func TestConclusionNamesTheAnimalThatActuallyReachedTheGoal(t *testing.T) {
	g := NewHabitat(3, rabbits)
	for i := 0; i < Day*4 && g.Challenge.Status == running; i++ {
		g.step()
	}
	if g.Challenge.Status != won {
		t.Fatal(g.Challenge)
	}
	for _, a := range g.Animals {
		if a.Lesson == nil {
			continue
		}
		if strings.Contains(g.Challenge.Reason, a.Name) != a.Lesson.Visited {
			t.Fatalf("wrong sibling in %q, %s visited=%t", g.Challenge.Reason, a.Name, a.Lesson.Visited)
		}
	}
	g = NewHabitat(6, marsh)
	place(t, &g, "青蛙", 89)
	for i := 0; i < Day && g.Challenge.Status == running; i++ {
		g.step()
	}
	frog := g.Animals[1]
	if g.Challenge.Status != won || !strings.Contains(g.Challenge.Reason, frog.Name) || !strings.Contains(frog.Sketches[0].Line, "昆虫") {
		t.Fatal(g.Challenge.Reason, frog.Sketches[0].Line)
	}
}

func TestLossFromPausedEditIsNotReplacedByEarlierEventOnSameTick(t *testing.T) {
	g := NewHabitat(1, marsh)
	for range 4 {
		g.step()
	}
	for p, tile := range g.Tiles {
		if tile == "河流" || tile == "木坝" {
			place(t, &g, "清除", p)
		}
	}
	if g.Challenge.Status != lost || g.Challenge.FinishedAt != 4 {
		t.Fatal(g.Challenge)
	}
	for range 15 {
		g.startFrame()
		g.Tick++
		g.milestone(&g.Animals[0], "新发现")
		g.finishFrame()
	}
	pinned := g.Archive.Clips[len(g.Archive.Clips)-1]
	if !strings.Contains(pinned.Moments[0].Line, lost) || slices.Contains(pinned.Frames[len(pinned.Frames)-1].Tiles[:], "木坝") {
		t.Fatalf("an earlier event replaced the ending: %+v", pinned.Moments)
	}
}

func TestUnattendedBirthSpacingSurvivesPredationAndReload(t *testing.T) {
	g := NewHabitat(1, wild)
	for p := range 6 {
		place(t, &g, "兔子", p)
	}
	place(t, &g, "狐狸", 44)
	place(t, &g, "开始观察", 0)
	for g.Tick < 390 {
		g.step()
	}
	child := g.Animals[len(g.Animals)-1]
	if child.Kind != "兔子" || child.Age != 0 || len(child.Parents) == 0 {
		t.Fatal("expected a rabbit born at tick 390")
	}
	for g.Tick < 464 {
		g.step()
	}
	if len(g.Archive.Departed) == 0 || g.Archive.Departed[0].Name != child.Name {
		t.Fatal("expected the youngest rabbit to be caught at tick 464")
	}
	raw, err := json.Marshal(g)
	if err != nil {
		t.Fatal(err)
	}
	var restored Game
	if err = json.Unmarshal(raw, &restored); err != nil {
		t.Fatal(err)
	}
	if restored.LastBirthByKind["兔子"] != 390 {
		t.Fatal("snapshot lost the birth date", restored.LastBirthByKind)
	}
	restored.Restore()
	for restored.Tick < 479 {
		restored.step()
		for _, a := range restored.Animals {
			if a.Kind == "兔子" && a.Age == 0 {
				t.Fatalf("rabbit born at tick %d, only %d steps after the last birth", restored.Tick, restored.Tick-390)
			}
		}
	}
	if restored.nurseryOpen("兔子") {
		t.Fatal("rabbit nursery reopened before the 90th step")
	}
	restored.Tick++
	if !restored.nurseryOpen("兔子") {
		t.Fatal("rabbit nursery did not reopen on the 90th step")
	}
}

// A surviving parent or child supplies the missing date for older saves.
func TestOlderReserveRebuildsBirthSpacingPerSpecies(t *testing.T) {
	g := Game{Mode: wild, Tick: 500, Animals: []Animal{
		{Kind: "兔子", Age: 280, LastBirth: 200},
		{Kind: "兔子", Age: 460, LastBirth: 200},
		{Kind: "蝴蝶", Age: 89, Parents: []string{"点点", "小蓝"}},
		{Kind: "狐狸", Age: 20},
	}}
	g.Restore()
	if g.nurseryOpen("兔子") || g.nurseryOpen("蝴蝶") || !g.nurseryOpen("狐狸") {
		t.Fatal(g.LastBirthByKind)
	}
	g.Tick++
	if g.nurseryOpen("兔子") || !g.nurseryOpen("蝴蝶") {
		t.Fatal(g.LastBirthByKind)
	}
	g.Tick = 510
	if !g.nurseryOpen("兔子") {
		t.Fatal(g.LastBirthByKind)
	}
}
