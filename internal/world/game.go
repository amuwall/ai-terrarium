package world

import (
	"errors"
	"fmt"
)

const Width = 16
const Size = Width * 9
const Day = 120

type Game struct {
	Revision, Tick int
	Tiles          [Size]string
	Animals        []Animal
	Events         []string
	AI             string
}
type Animal struct {
	Name, Kind, Trait, Action                        string
	Pos, Age, Health, Hunger, Energy, Mood, Affinity int
	Food                                             int // Last successful forage, or -1.
	Friends                                          map[string]int
	Diary                                            []string
	Memory, Plan                                     string
	Inspired                                         bool
}
type Command struct {
	Revision int
	Tool     string
	Cell     *int
}

var ErrConflict = errors.New("存档已更新，请重新载入")
var ErrAction = errors.New("操作无效，请检查格子或选择动物")

func NewGame() Game {
	g := Game{AI: "本地模拟"}
	for kind, cells := range map[string][]int{
		"树木": {17, 21, 29, 66, 94, 116, 137}, "池塘": {57, 58, 59, 72, 73, 74, 75, 76, 89, 90, 91},
		"青草": {35, 52, 61, 84, 102, 121, 132}, "鲜花": {22, 40, 46, 70, 99, 108, 125}, "胡萝卜": {50, 118}, "昆虫": {56, 92}, "浆果": {30, 115},
	} {
		for _, p := range cells {
			g.Tiles[p] = kind
		}
	}
	g.add("小白", "兔子", "胆小", 68)
	g.add("赤尾", "狐狸", "好奇", 44)
	g.add("点点", "蝴蝶", "活泼", 38)
	g.add("小青", "青蛙", "懒惰", 74)
	return g
}

func (g *Game) add(name, kind, trait string, p int) {
	g.Animals = append(g.Animals, Animal{Name: name, Kind: kind, Trait: trait, Action: "观察", Pos: p, Health: 100, Energy: 92, Hunger: 35, Mood: 80, Food: -1, Friends: map[string]int{}})
	g.record(&g.Animals[len(g.Animals)-1], "来到这片草地")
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
		if g.Animals[i].Pos == p {
			return &g.Animals[i]
		}
	}
	return nil
}

func (g *Game) Apply(c Command) error {
	if c.Revision != g.Revision {
		return ErrConflict
	}
	if c.Tool == "推进" {
		g.step()
		return nil
	}
	if c.Cell == nil || *c.Cell < 0 || *c.Cell >= Size {
		return ErrAction
	}
	p := *c.Cell
	if a := g.occupant(p); a != nil {
		if c.Tool != "喂养" || a.Hunger == 0 {
			return ErrAction
		}
		a.Hunger = max(0, a.Hunger-50)
		a.Affinity = min(100, a.Affinity+10)
		a.Mood = 100
		a.Action = "进食"
		g.record(a, "吃到了你送来的食物")
		return nil
	}
	switch c.Tool {
	case "清除":
		g.Tiles[p] = ""
	case "青草", "鲜花", "胡萝卜", "树苗", "池塘":
		if g.Tiles[p] != "" {
			return ErrAction
		}
		g.Tiles[p] = c.Tool
	case "兔子", "狐狸", "青蛙", "蝴蝶":
		n := len(g.Animals)
		if n >= 20 || !passable(c.Tool, g.Tiles[p]) {
			return ErrAction
		}
		g.add(fmt.Sprintf("%s%d", c.Tool, n+1), c.Tool, traits[n%len(traits)], p)
	default:
		return ErrAction
	}
	return nil
}

func passable(kind, t string) bool {
	return kind == "蝴蝶" || (t != "树木" && t != "树苗" && t != "幼树" && (t != "池塘" || kind == "青蛙"))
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
	g.Tick++
	if g.Tick%60 == 0 {
		if g.Tick%Day == 0 {
			g.record(nil, "晨光洒满草地")
		} else {
			g.record(nil, "夜幕降临")
		}
	}
	if g.Tick%10 == 0 {
		for p, t := range g.Tiles {
			switch t {
			case "树苗":
				g.Tiles[p] = "幼树"
			case "幼树":
				g.Tiles[p] = "树木"
				g.record(nil, "一株幼树长大了")
			case "树木", "池塘":
				resource := "浆果"
				if t == "池塘" {
					resource = "昆虫"
				}
				if (p+g.Tick/10)%4 == 0 {
					for _, q := range neighbors(p) {
						if g.Tiles[q] == "" && g.occupant(q) == nil {
							g.Tiles[q] = resource
							break
						}
					}
				}
			case "草根":
				g.Tiles[p] = "青草"
			case "花苞":
				g.Tiles[p] = "鲜花"
			case "昆虫", "浆果":
				if (p+g.Tick/10)%5 == 0 {
					g.Tiles[p] = ""
				}
			}
		}
	}
	for i := range g.Animals {
		g.act(&g.Animals[i])
	}
}

func (g *Game) act(a *Animal) {
	a.Age++
	a.Hunger = min(100, a.Hunger+1)
	if a.Hunger >= 95 {
		a.Health = max(1, a.Health-2)
	} else if a.Hunger < 50 {
		a.Health = min(100, a.Health+2)
	}
	if a.Age%4 == 0 {
		a.Mood = (a.Health + 100 - a.Hunger + a.Energy) / 3
	}
	if a.Age%2 == 1 {
		return
	}
	for _, q := range neighbors(a.Pos) {
		if b := g.occupant(q); b != nil {
			if a.Kind == "兔子" && b.Kind == "狐狸" {
				for _, r := range neighbors(a.Pos) {
					if g.free(a, r) {
						a.Pos = r
						a.Action = "躲避"
						return
					}
				}
			}
			if a.Kind == "狐狸" && b.Kind == "兔子" {
				if a.Hunger < 55 || a.Hunger >= 70 {
					continue
				}
				a.Action = "追踪猎物"
				g.record(a, "发现了"+b.Name+"的踪迹")
				return
			}
			a.Friends[b.Name]++
			if a.Friends[b.Name] == 5 {
				g.record(a, "和"+b.Name+"成了朋友")
			}
		}
	}
	plan := a.Plan
	a.Plan = ""
	if a.Energy < 8 || (a.Hunger < 70 && (a.Action == "休息" && a.Energy < 90 || a.Energy < 55 && (g.Tick%Day >= 60 || a.Trait == "懒惰" || plan == "休息"))) {
		a.Action = "休息"
		a.Energy = min(100, a.Energy+14)
		return
	}
	a.Energy -= 2
	hungry := a.Hunger >= 40 || plan == "觅食" && a.Hunger > 10
	if hungry && edible(a.Kind, g.Tiles[a.Pos]) {
		food := g.Tiles[a.Pos]
		g.Tiles[a.Pos] = map[string]string{"青草": "草根", "鲜花": "花苞"}[food]
		a.Food = a.Pos
		a.Hunger = max(0, a.Hunger-55)
		a.Energy = min(100, a.Energy+20)
		a.Action = "进食"
		g.record(a, "享用了"+food)
		return
	}
	if a.Kind == "狐狸" && a.Hunger >= 55 && a.Hunger < 70 {
		if next, ok := g.route(a, func(p int) bool {
			for _, q := range neighbors(p) {
				if b := g.occupant(q); b != nil && b.Kind == "兔子" {
					return true
				}
			}
			return false
		}); ok {
			a.Pos = next
			a.Action = "追踪猎物"
			return
		}
	}
	if hungry || (plan != "探索" && (a.Kind == "蝴蝶" || a.Kind == "青蛙")) {
		if next, ok := g.seek(a, hungry); ok {
			a.Pos = next
			a.Action = "觅食"
			if !hungry {
				a.Action = "栖息"
			}
			return
		}
	}
	a.Action = "探索"
	if (a.Trait == "懒惰" || a.Trait == "胆小") && a.Age%4 != 0 {
		return
	}
	ns := neighbors(a.Pos)
	offset := (a.Age/2 + a.Pos + len(a.Diary)) % len(ns)
	if a.Trait == "好奇" {
		offset = (a.Age/6 + 1) % len(ns)
	}
	for i := range ns {
		q := ns[(i+offset)%len(ns)]
		if g.free(a, q) {
			a.Pos = q
			break
		}
	}
}

func edible(k, t string) bool {
	switch k {
	case "兔子":
		return t == "青草" || t == "胡萝卜" || t == "浆果"
	case "狐狸":
		return t == "浆果"
	case "蝴蝶":
		return t == "鲜花"
	case "青蛙":
		return t == "昆虫"
	}
	return false
}

func (g *Game) free(a *Animal, p int) bool {
	return passable(a.Kind, g.Tiles[p]) && g.occupant(p) == nil
}

// Breadth-first search keeps only the first step of each reachable route.
func (g *Game) route(a *Animal, match func(int) bool) (int, bool) {
	var seen [Size]bool
	var first [Size]int
	queue := []int{a.Pos}
	seen[a.Pos] = true

	for len(queue) > 0 {
		p := queue[0]
		queue = queue[1:]
		if p != a.Pos && match(p) {
			return first[p], true
		}
		for _, q := range neighbors(p) {
			if seen[q] || !g.free(a, q) {
				continue
			}
			seen[q] = true
			first[q] = first[p]
			if p == a.Pos {
				first[q] = q
			}
			queue = append(queue, q)
		}
	}
	return 0, false
}

func (g *Game) seek(a *Animal, hungry bool) (int, bool) {
	if hungry {
		if a.Food >= 0 && edible(a.Kind, g.Tiles[a.Food]) {
			if next, ok := g.route(a, func(p int) bool { return p == a.Food }); ok {
				return next, true
			}
		}
		if a.Kind == "兔子" {
			if next, ok := g.route(a, func(p int) bool { return g.Tiles[p] == "胡萝卜" }); ok {
				return next, true
			}
		}
		return g.route(a, func(p int) bool { return edible(a.Kind, g.Tiles[p]) })
	}
	return g.route(a, func(p int) bool {
		return a.Kind == "青蛙" && g.Tiles[p] == "池塘" || a.Kind == "蝴蝶" && g.Tiles[p] == "鲜花"
	})
}
