package world

import (
	"encoding/json"
	"reflect"
	"strings"
	"testing"
)

func TestFamilyMemoryRequiresMeetingAndSuccessfulMealAcrossGenerations(t *testing.T) {
	g := Game{Season: "春", Weather: "晴"}
	g.add("小白", "兔子", "好奇", 0)
	g.add("团子", "兔子", "胆小", 1)
	g.add("糯米", "兔子", "活泼", 2)
	parent, child, grandchild := &g.Animals[0], &g.Animals[1], &g.Animals[2]
	child.Parents = []string{"小白", "小灰"}
	grandchild.Parents = []string{"团子", "大白"}
	parent.Food = 0
	g.meet(child, parent)
	if child.Lesson != nil {
		t.Fatal("a rumour is not a family food site")
	}
	g.Tiles[0] = "青草"
	g.feedAtCurrentSite(parent)
	g.meet(child, parent)
	if child.Lesson == nil || child.Lesson.Origin != "小白" || child.Lesson.Cell != 0 || child.Lesson.Visited {
		t.Fatal(child.Lesson)
	}
	g.meet(grandchild, child)
	if grandchild.Lesson != nil {
		t.Fatal("a lesson passed on without confirmation")
	}
	parent.Pos = 5
	child.Hunger = 60
	if _, ok := g.seek(child, true); ok {
		t.Fatal("exhausted food site still attracted child")
	}
	g.Tiles[0] = "青草"
	g.Tiles[17] = "胡萝卜"
	if n, ok := g.seek(child, true); !ok || n != 0 {
		t.Fatal("did not recognise regrown food", n, ok)
	}
	child.DangerCell = 0
	child.DangerUntil = Day
	if n, ok := g.seek(child, true); !ok || n != 17 {
		t.Fatal("a family site bypassed danger avoidance")
	}
	child.Pos = 0
	child.DangerUntil = 0
	g.feedAtCurrentSite(child)
	if !child.Lesson.Visited || !strings.Contains(child.Diary[0], "小白") {
		t.Fatal(child.Diary)
	}
	grandchild.Pos = 1
	g.meet(grandchild, child)
	if grandchild.Lesson == nil || grandchild.Lesson.Teacher != "团子" || grandchild.Lesson.Origin != "小白" || grandchild.Lesson.Visited {
		t.Fatal(grandchild.Lesson)
	}
	g.retire(parent, "走完了一生")
	g.population()
	if g.Animals[1].Lesson.Origin != "小白" || g.Archive.Departed[0].Name != "小白" {
		t.Fatal("the family lost its history")
	}
}

func TestYoungFollowsParentButHungerAndThreatTakePriority(t *testing.T) {
	var g Game
	g.add("小白", "兔子", "好奇", 4)
	g.add("小黑", "兔子", "好奇", 0)
	child := &g.Animals[1]
	child.Age = 1
	child.Parents = []string{"小白"}
	g.act(child)
	if child.Action != "跟随双亲" || child.Pos != 1 {
		t.Fatal(child)
	}
	child.Hunger = 45
	g.Tiles[17] = "胡萝卜"
	child.Age++
	g.act(child)
	if child.Action != "觅食" || child.Pos != 17 {
		t.Fatal(child)
	}
	g.add("小红", "狐狸", "好奇", 18)
	child = &g.Animals[1]
	child.Age++
	g.act(child)
	if child.Action != "躲避" || child.Pos == 17 {
		t.Fatal(child)
	}
}

func TestReplayUsesRealSnapshotsAndSurvivesSaveWithoutMutatingTheGame(t *testing.T) {
	g := Generated(1)
	g.Animals[0].EndAge = 2
	g.step()
	before := g.Tiles
	g.step()
	if len(g.Archive.Clips) != 1 {
		t.Fatal("missing clip")
	}
	clip := g.Archive.Clips[0]
	if clip.Tick != 2 || clip.Moments[0].Name != "小白" || len(clip.Frames) != 3 || len(clip.Frames[2].Subjects) != 3 || len(clip.Frames[0].Subjects) != 4 {
		t.Fatal("wrong death clip", clip.Moments)
	}
	g.Tiles[0] = "池塘"
	for range 15 {
		g.step()
	}
	if !reflect.DeepEqual(before, clip.Frames[1].Tiles) {
		t.Fatal("terrain overwritten")
	}
	if len(g.Archive.Frames) > 8 {
		t.Fatal("unbounded frame buffer")
	}
	raw, _ := json.Marshal(g)
	var next Game
	if err := json.Unmarshal(raw, &next); err != nil {
		t.Fatal(err)
	}
	next.Restore()
	if !reflect.DeepEqual(g.Archive, next.Archive) {
		t.Fatal("lost recorded history")
	}
	for range 60 {
		g.step()
		next.step()
	}
	if !reflect.DeepEqual(g, next) {
		t.Fatal("divergent replay after reload")
	}
}
