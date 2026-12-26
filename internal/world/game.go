package world

import (
	"errors"
	"fmt"
	"slices"
)

const (
	Width          = 16
	Size           = Width * 9
	Day            = 120
	maxAnimals     = 20
	growthInterval = 10
)

type Game struct {
	Snowprints              map[int]int `json:",omitempty"`
	Plankton                map[int]int `json:",omitempty"`
	Wonder                  string
	Wonders                 map[string]int
	Mode                    string
	LastBirthByKind         map[string]int `json:",omitempty"`
	Challenge               *Challenge     `json:",omitempty"`
	Archive                 *Archive       `json:",omitempty"`
	moments                 []Moment
	Almanac                 []DayNote
	Trails                  [Size]int
	Discoveries             map[string][]string
	Seed                    uint64
	PlayerCell, PlayerUntil int
	Serial                  int
	Season, Weather         string
	Memorial                []string
	Revision, Tick          int
	Tiles                   [Size]string
	Animals                 []Animal
	Events                  []string
	AI                      string
}

type Animal struct {
	Guest        bool           `json:",omitempty"`
	FirstPage    *Sketch        `json:",omitempty"`
	Gift         string         `json:",omitempty"`
	LastAdjacent map[string]int `json:",omitempty"`
	Meals        map[string]int `json:",omitempty"`
	Favourite    string         `json:",omitempty"`
	Lesson       *Lesson        `json:",omitempty"`
	// All optional cell references on this line encode cell + 1.
	Pollen, SeedFrom, RestSpot                       int
	NextWork                                         int
	Twig                                             bool
	Coat                                             int
	Sketches                                         []Sketch `json:",omitempty"`
	Parents, Visited, History                        []string
	DangerCell, DangerUntil, GriefUntil, LastFed     int
	GriefPenalty, VisitedTrace                       int
	Thought, Missed                                  string
	EndAge, LastBirth                                int
	Goal, Rival, Helper                              string
	Name, Kind, Trait, Action                        string
	Pos, Age, Health, Hunger, Energy, Mood, Affinity int
	Food                                             int   // Current food lead, or -1.
	Forage                                           []int // Recent successful sites, newest first.
	Avoid                                            int   // Contested cell plus one, until a meal or no reachable alternative.
	Friends                                          map[string]int
	Diary                                            []string
	Memory, Plan                                     string
	Inspired                                         bool
}

type Command struct {
	Revision    int
	Tool, Trait string
	Cell        *int
}

var ErrConflict = errors.New("存档已更新，请重新载入")
var ErrAction = errors.New("操作无效，请检查格子或选择动物")

func NewGame() Game { return Generated(0) }

func baseMap() Game {
	g := Game{AI: "本地模拟"}
	for kind, cells := range map[string][]int{
		"树木": {17, 21, 29, 66, 94, 116, 137}, "池塘": {57, 58, 59, 72, 73, 74, 75, 76, 89, 90, 91},
		"青草": {35, 52, 61, 84, 102, 121, 132}, "鲜花": {22, 40, 46, 70, 99, 108, 125}, "胡萝卜": {50, 118}, "昆虫": {56, 92}, "浆果": {30, 115},
	} {
		for _, p := range cells {
			g.Tiles[p] = kind
		}
	}
	return g
}

func (g *Game) add(name, kind, trait string, p int) {
	g.Animals = append(g.Animals, Animal{EndAge: lifespan, Name: name, Kind: kind, Trait: trait, Action: "观察", Pos: p, Health: 100, Energy: 92, Hunger: 35, Mood: 80, Food: -1, Friends: map[string]int{}})
	a := &g.Animals[len(g.Animals)-1]
	a.Visited = []string{g.habitat(p)}
	g.record(a, "来到这片"+a.Visited[0])
}

func (g *Game) record(a *Animal, msg string) {
	stamp := fmt.Sprintf("第 %d 天 · ", g.Tick/Day+1)
	name := ""
	if a != nil {
		name = a.Name
		a.Diary = append([]string{stamp + "我" + msg + "。"}, a.Diary[:min(len(a.Diary), 29)]...)
	}
	g.Events = append([]string{stamp + name + msg + "。"}, g.Events[:min(len(g.Events), 29)]...)
}

func (g *Game) occupant(p int) *Animal {
	for i := range g.Animals {
		if g.Animals[i].Health > 0 && g.Animals[i].Pos == p {
			return &g.Animals[i]
		}
	}
	return nil
}

func (g *Game) Apply(c Command) error {
	if err := g.apply(c); err != nil {
		return err
	}
	if c.Tool != "推进" && c.Tool != "静观一天" {
		g.discover(g.Animals)
		g.census()
		g.checkChallenge(false)
	}
	return nil
}

func (g *Game) apply(c Command) error {
	if c.Revision != g.Revision {
		return ErrConflict
	}
	if c.Tool == "推进" {
		g.step()
		return nil
	}
	if c.Tool == "开始观察" {
		return g.startObservation()
	}
	if g.locked() {
		if c.Tool != "静观一天" {
			return ErrAction
		}
		for i := 0; i < Day && g.locked(); i++ {
			g.step()
		}
		return nil
	}
	if c.Cell == nil || *c.Cell < 0 || *c.Cell >= Size {
		return ErrAction
	}
	p := *c.Cell
	if a := g.occupant(p); a != nil {
		if c.Tool == "性格" && slices.Contains(traits, c.Trait) {
			a.Trait = c.Trait
			a.Inspired = true
			g.record(a, "变得"+a.Trait+"了")
			return nil
		}
		if c.Tool != "喂养" || a.Hunger == 0 {
			return ErrAction
		}
		a.Avoid = 0
		a.Hunger = max(0, a.Hunger-50)
		gain := 10
		if a.Trait == "胆小" {
			gain = 5
		}
		a.LastFed = g.Tick
		a.Affinity = min(100, a.Affinity+gain)
		g.leaveTrace(p)
		a.Goal = "接受喂养"
		a.Thought = "你送来的食物真好吃！"
		g.setMood(a, 100)
		a.Action = "进食"
		g.record(a, "吃到了你送来的食物")
		return nil
	}
	switch c.Tool {
	case "清除":
		switch g.Tiles[p] {
		case "河上木桥":
			g.Tiles[p] = "河流"
		case "池上木桥":
			g.Tiles[p] = "池塘"
		default:
			g.Tiles[p] = ""
		}
	case "木桥", "花园", "鸟屋", "瀑布", "倒木":
		return g.build(p, c.Tool)
	case "青草", "鲜花", "胡萝卜", "树苗", "池塘":
		if g.Tiles[p] != "" {
			return ErrAction
		}
		g.Tiles[p] = c.Tool
		if c.Tool != "池塘" {
			g.leaveTrace(p)
		}
	case "兔子", "狐狸", "青蛙", "蝴蝶", "松鼠", "蜜蜂", "小鸟", "河狸", "小鱼", "刺猬", "猫头鹰", "梅花鹿":
		if (g.Mode == rabbits || g.Mode == winter) && g.Challenge != nil && g.Challenge.Status == running {
			return ErrAction
		}
		n := len(g.Animals)
		if n >= g.capacity() || !passable(c.Tool, g.Tiles[p]) {
			return ErrAction
		}
		g.add(g.nextName(c.Tool), c.Tool, traits[n%len(traits)], p)
		g.Animals[n].Coat = g.Serial % 4
		g.illustrate(&g.Animals[n])
	default:
		return ErrAction
	}
	return nil
}

func passable(kind, t string) bool {
	if kind == "小鱼" {
		return water(t) || bridge(t) || t == "浅滩"
	}
	return flies(kind) || (!tree(t) && (!water(t) || kind == "青蛙" || kind == "河狸"))
}

func neighbors(p int) []int {
	var out []int
	for _, q := range []int{p - Width, p + 1, p + Width, p - 1} {
		if q >= 0 && q < Size && (q/Width == p/Width || q%Width == p%Width) {
			out = append(out, q)
		}
	}
	return out
}

func (g *Game) step() {
	g.startFrame()
	if (g.Tick+1)%Day == 0 {
		g.closeDay()
	}
	g.Serial = max(g.Serial, len(g.Animals))
	g.Tick++
	// Clear expired penalties before any animal can lose another friend.
	for i := range g.Animals {
		a := &g.Animals[i]
		if a.GriefUntil == g.Tick {
			a.Mood += a.GriefPenalty
			a.GriefPenalty = 0
			a.Missed = ""
		}
	}
	damagedTrees := g.climate()
	g.fadePaths()
	g.succession()
	if g.Tick%(Day/2) == 0 {
		if g.Tick%Day == 0 {
			g.record(nil, "晨光洒满草地")
		} else {
			g.record(nil, "夜幕降临")
		}
	}
	if g.Tick%growthInterval == 0 {
		g.growResources(damagedTrees)
	}
	for i := range g.Animals {
		a := &g.Animals[i]
		if a.Health == 0 {
			continue
		}
		if a.Age >= a.EndAge-1 {
			a.Age++
			g.retire(a, "走完了一生")
			continue
		}
		old := a.Pos
		g.act(a)
		if a.Health == 0 {
			continue
		}
		if a.Age == Day {
			g.milestone(a, "长大成年了")
		}
		if old != a.Pos {
			g.walk(a)
			g.visit(a)
		}
	}
	// A later predator can catch an animal that already acted this step.
	g.discover(g.Animals)
	g.population()
	g.welcomeGuest()
	if g.Challenge == nil {
		g.trackReunions()
	}
	g.census()
	g.skyEvent()
	g.checkChallenge(true)
	g.finishFrame()
}

func (g *Game) growResources(damagedTrees [Size]bool) {
	cycle := g.Tick / growthInterval
	for p, t := range g.Tiles {
		switch t {
		case "树苗":
			if !damagedTrees[p] {
				g.Tiles[p] = "幼树"
			}
		case "幼树":
			g.Tiles[p] = "树木"
			g.record(nil, "一株幼树长大了")
		case "树木", "池塘", "河流", "木坝", "河上木桥", "池上木桥", "倒木", "瀑布", "花园":
			resource := "浆果"
			if t == "花园" {
				resource = "鲜花"
			} else if t != "树木" {
				resource = "昆虫"
			}
			if (p+cycle)%4 == 0 {
				for _, q := range neighbors(p) {
					if g.Tiles[q] == "" && g.occupant(q) == nil {
						g.Tiles[q] = resource
						break
					}
				}
			}
		case "草根":
			if g.Weather != "干旱" && (g.Weather != "雪" || g.Tick%30 == 0) {
				g.Tiles[p] = "青草"
			}
		case "花苞":
			g.Tiles[p] = "鲜花"
		case "昆虫", "浆果":
			if (p+cycle)%5 == 0 {
				g.Tiles[p] = ""
			}
		}
	}
}
