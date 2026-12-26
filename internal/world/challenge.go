package world

import (
	"context"
	"slices"
)

const (
	cozy    = "温馨乐园"
	grove   = "荒芜之地"
	rabbits = "最后的兔子"
	winter  = "漫长冬季"
	balance = "失衡森林"
	marsh   = "湿地复苏"
	wild    = "无人干预"

	preparing = "准备中"
	running   = "进行中"
	won       = "已完成"
	lost      = "未达成"
)

type Mode struct {
	Name, Goal, Hint string
}

var modes = []Mode{
	{"", "自由布置和观察，自然捕食、饥饿和衰老都会影响生命。", ""},
	{cozy, "狐狸只吃浆果，动物不会因饥饿离世，仍会自然老去。", ""},
	{woodland, "晨雾笼罩树林。留意入夜后觅食的猫头鹰和准备冬眠的刺猬。", ""},
	{lagoon, "从夏夜的池塘出发，观察小鱼滤食、青蛙捕虫和河狸筑坝。", ""},
	{valley, "从秋天开始，跟随鹿群，看看松鼠埋下的浆果能否熬过冬天。", ""},
	{grove, "培育 8 棵成熟的树，让蜜蜂至少授粉一次。", "在蜜蜂附近种两朵不同的花，旁边留空。树苗需要两轮生长才能长大。"},
	{rabbits, "让一只兔宝宝回到亲本教过的地点吃到食物。", "保留可再生的青草，让两只兔子成年后相遇。挑战中不能引入新动物。"},
	{winter, "陪小白、小青和栗子一起度过整整两天的冬季。", "留意饥饿值。水边会出现昆虫，树旁会长出浆果。可以喂养，不能引入新动物。"},
	{balance, "让至少一只狐狸与 3 至 6 只兔子或松鼠连续共存一天。", "补充食物，留出逃生通道。狐狸饥饿时可以喂养，数量越界会重新计时。"},
	{marsh, "让河狸筑坝，并让一只青蛙在有木坝的世界里吃到昆虫。", "河狸会从树旁拾枝，在河流旁的空地蓄水。引入青蛙，等它自己捕虫。"},
	{wild, "停止干预后，连续十年保有至少两种动物。", "每种可先放 3 至 4 只，保留充足的食物。开始后只能观察，可逐日快进。每年 8 天。"},
}

func Modes() []Mode { return slices.Clone(modes) }

func modeByName(name string) (Mode, bool) {
	for _, m := range modes {
		if m.Name == name {
			return m, true
		}
	}
	return Mode{}, false
}

type Goal struct {
	Label         string
	Value, Target int
	Maximum       int `json:",omitempty"`
}

type Challenge struct {
	Goal, Hint            string
	Status                string
	Progress              []Goal
	StartedAt, FinishedAt int
	Reason, Focus         string
	// Streak counts consecutive simulation steps, never clicks.
	Streak int
}

func (g *Game) setup(mode string) {
	g.Mode = mode
	m, _ := modeByName(mode)
	if m.Hint != "" {
		g.Challenge = &Challenge{Goal: m.Goal, Hint: m.Hint, Status: running}
	}
	switch mode {
	case woodland, lagoon, valley:
		g.landscape(mode)
	case grove:
		g.Tiles = [Size]string{}
		g.add("金豆", "蜜蜂", "活泼", 68)
	case rabbits:
		g.Tiles[68], g.Tiles[69] = "青草", "青草"
		g.add("小白", "兔子", "胆小", 68)
		g.add("小灰", "兔子", "好奇", 69)
		g.Animals[1].Coat = 2
	case winter:
		g.Tick = 6 * Day
		g.Tiles[18] = ""
		g.add("小白", "兔子", "胆小", 68)
		g.add("小青", "青蛙", "懒惰", 74)
		g.add("栗子", "松鼠", "好奇", 18)
	case balance:
		g.add("赤尾", "狐狸", "好奇", 44)
		g.add("小白", "兔子", "胆小", 68)
		g.add("栗子", "松鼠", "活泼", 50)
	case marsh:
		g.Tiles = [Size]string{}
		for row := range Size / Width {
			g.Tiles[row*Width+8] = "河流"
		}
		g.Tiles[40] = "浅滩"
		for _, p := range []int{17, 19, 29, 44, 70, 83, 98, 123, 126, 134} {
			g.Tiles[p] = "树木"
		}
		for _, p := range []int{3, 27, 35, 45, 60, 85, 94, 105, 117, 138} {
			g.Tiles[p] = "青草"
		}
		for _, p := range []int{12, 23, 33, 62, 97, 109, 116, 141} {
			g.Tiles[p] = "鲜花"
		}
		g.Tiles[71] = "青草"
		g.add("木木", "河狸", "好奇", 71)
	case wild:
		g.Challenge.Status = preparing
		g.add("小白", "兔子", "胆小", 68)
		g.add("点点", "蝴蝶", "活泼", 38)
	default:
		g.add("小白", "兔子", "胆小", 68)
		g.add("赤尾", "狐狸", "好奇", 44)
		g.add("点点", "蝴蝶", "活泼", 38)
		g.add("小青", "青蛙", "懒惰", 74)
	}
	if g.Challenge != nil {
		g.Challenge.StartedAt = g.Tick
	}
}

func (g *Game) locked() bool {
	return g.Mode == wild && g.Challenge != nil && g.Challenge.Status == running
}

func (g *Game) diversity() int {
	seen := make(map[string]bool)
	for _, a := range g.Animals {
		seen[a.Kind] = true
	}
	return len(seen)
}

func (g *Game) startObservation() error {
	if g.Mode != wild || g.Challenge == nil || g.Challenge.Status != preparing || g.diversity() < 2 {
		return ErrAction
	}
	g.Challenge.Status = running
	g.Challenge.StartedAt = g.Tick
	g.AI = "本地模拟"
	for i := range g.Animals {
		g.Animals[i].Plan = ""
	}
	g.record(nil, "从现在起，这片土地交给动物们自己照料")
	return nil
}

// Remember the first animal to achieve a goal for the result and replay.
// This is called only after the simulation has validated the action.
func (g *Game) credit(mode, name string) bool {
	c := g.Challenge
	if g.Mode != mode || c == nil || c.Status != running || c.Focus != "" {
		return false
	}
	c.Focus = name
	return true
}

func (g *Game) finish(status, reason string) {
	c := g.Challenge
	c.Status, c.Reason, c.FinishedAt = status, reason, g.Tick
	line := g.Mode + " · " + status + "，" + reason
	g.record(nil, line)
	g.highlight(line)
	// A player edit can end a challenge while the clock is paused.
	// Record that state without inventing a simulation step.
	if g.moments == nil {
		g.moments = []Moment{{Line: line + "。"}}
		g.finishFrame()
		return
	}
	g.captureMoment("", line)
}

func (g *Game) checkChallenge(advanced bool) {
	c := g.Challenge
	if c == nil || c.Status == won || c.Status == lost {
		return
	}
	c.Progress = nil
	var outcome string
	goal := func(label string, value, target int) {
		c.Progress = append(c.Progress, Goal{Label: label, Value: value, Target: target})
	}
	switch g.Mode {
	case grove:
		outcome = "树苗长成了树林，" + c.Focus + "也完成了授粉"
		goal("成熟树木", g.today().Trees, 8)
		goal("蜜蜂授粉", flag(c.Focus != ""), 1)
	case rabbits:
		born, visited := false, false
		for _, a := range g.Animals {
			if len(a.Parents) > 0 {
				born = true
			}
			if !visited && a.Lesson != nil && a.Lesson.Visited {
				c.Focus = a.Name
				outcome = a.Name + "回到" + a.Lesson.Teacher + "教过的地方，自己找到了食物"
				visited = true
			}
		}
		goal("在世的后代", flag(born), 1)
		goal("回到家传地点进食", flag(visited), 1)
		if len(g.Animals) == 0 || len(g.Animals) == 1 && g.Animals[0].Lesson == nil {
			g.finish(lost, "已经没有能延续家族的兔子了")
			return
		}
	case winter:
		outcome = "小白、小青和栗子一起迎来了春天"
		goal("平安过冬的步数", g.Tick-c.StartedAt, 2*Day)
		if len(g.Animals) < 3 {
			g.finish(lost, "有伙伴没能熬过冬天")
			return
		}
	case balance:
		outcome = "狐狸和食草动物的数量连续一天都在目标范围内"
		foxes, herbivores := 0, 0
		for i := range g.Animals {
			a := &g.Animals[i]
			if a.Kind == "狐狸" {
				foxes++
			}
			if prey(a) {
				herbivores++
			}
		}
		if foxes == 0 || herbivores < 3 || herbivores > 6 {
			c.Streak = 0
		} else if advanced {
			c.Streak++
		}
		goal("狐狸", foxes, 1)
		c.Progress = append(c.Progress, Goal{Label: "兔子和松鼠", Value: herbivores, Target: 3, Maximum: 6})
		goal("连续共存的步数", c.Streak, Day)
	case marsh:
		dam := slices.Contains(g.Tiles[:], "木坝")
		goal("保留木坝", flag(dam), 1)
		goal("坝成后青蛙捕虫", flag(c.Focus != ""), 1)
		outcome = "河狸筑坝后，" + c.Focus + "自己捕到了昆虫"
		if !dam && !slices.Contains(g.Tiles[:], "河流") {
			g.finish(lost, "河流和木坝都已清除，河狸无法再筑坝")
			return
		}
	case wild:
		outcome = "十年过去了，这里一直有至少两种动物共同生活"
		goal("在世物种", g.diversity(), 2)
		if c.Status == preparing {
			return
		}
		goal("无人干预的步数", g.Tick-c.StartedAt, 10*8*Day)
		if g.diversity() < 2 {
			g.finish(lost, "生态中只剩不到两种动物")
			return
		}
	}
	for _, p := range c.Progress {
		if p.Value < p.Target || p.Maximum > 0 && p.Value > p.Maximum {
			return
		}
	}
	g.finish(won, outcome)
}

func flag(ok bool) int {
	if ok {
		return 1
	}
	return 0
}

func (g *Game) capacity() int {
	if g.Mode == wild {
		return 32
	}
	return maxAnimals
}

func (g *Game) rememberBirth(kind string, tick int) {
	if g.LastBirthByKind == nil {
		g.LastBirthByKind = make(map[string]int)
	}
	g.LastBirthByKind[kind] = max(g.LastBirthByKind[kind], tick)
}

// The unattended reserve leaves room for older residents and staggers births.
// A large first cohort should not occupy every nursery for its entire life.
func (g *Game) nurseryOpen(kind string) bool {
	if g.Mode != wild {
		return true
	}
	if last, ok := g.LastBirthByKind[kind]; ok && g.Tick-last < 3*Day/4 {
		return false
	}
	young := 0
	for _, a := range g.Animals {
		if a.Kind != kind || a.Age >= 9*Day {
			continue
		}
		young++
	}
	return young < 11
}

// ChallengeState contains enough information for the scenario picker without
// loading or resuming the rest of a saved world.
type ChallengeState struct {
	World        World
	Mode, Status string
	Tick         int
}

type ChallengeEntry struct {
	Latest    ChallengeState
	Completed bool
}

// Keep the most recently created world for each scenario, even if an earlier
// world is the one that earned its star.
func (s Service) Challenges(ctx context.Context) (map[string]ChallengeEntry, error) {
	states, err := s.Store.ChallengeStates(ctx)
	if err != nil {
		return nil, err
	}
	entries := make(map[string]ChallengeEntry)
	for _, state := range states {
		entry := entries[state.Mode]
		if state.World.ID > entry.Latest.World.ID {
			entry.Latest = state
		}
		entry.Completed = entry.Completed || state.Status == won
		entries[state.Mode] = entry
	}
	return entries, nil
}
