package world

import (
	"fmt"
	"math/rand/v2"
	"slices"
)

const lifespan = 12 * Day
const seasonLength = 2 * Day

// The world ID is stable even before the first saved command.
func Generated(id int64) Game { return NewHabitat(id, "") }

func NewHabitat(id int64, mode string) Game {
	g := baseMap()
	if id > 0 {
		g.Seed = uint64(id)
		rng := rand.New(rand.NewPCG(g.Seed, 17))
		col := 7 + rng.IntN(3)
		for row := 0; row < Size/Width; row++ {
			p := row*Width + col
			tile := "河流"
			if row == 2 {
				tile = "浅滩"
			}
			g.Tiles[p] = tile
			col = max(7, min(9, col+rng.IntN(3)-1))
			g.Tiles[row*Width+col] = tile
		}
		for _, p := range rng.Perm(Size) {
			if p == 0 || p == 68 || p == 44 || p == 38 || g.Tiles[p] != "" {
				continue
			}
			if p%Width >= 12 && rng.IntN(4) == 0 {
				g.Tiles[p] = "树木"
			} else if rng.IntN(8) == 0 {
				g.Tiles[p] = []string{"青草", "鲜花", "浆果"}[rng.IntN(3)]
			}
		}
	}
	g.setup(mode)
	g.forecast()
	for i := range g.Animals {
		g.illustrate(&g.Animals[i])
	}
	g.discover(g.Animals)
	g.census()
	g.checkChallenge(false)
	return g
}

func water(t string) bool { return t == "池塘" || t == "河流" || t == "瀑布" }

func (g *Game) habitat(p int) string {
	if water(g.Tiles[p]) || bridge(g.Tiles[p]) || g.Tiles[p] == "浅滩" || g.Tiles[p] == "木坝" {
		return "水域"
	}
	for _, q := range neighbors(p) {
		if water(g.Tiles[q]) || bridge(g.Tiles[q]) || g.Tiles[q] == "浅滩" || g.Tiles[q] == "木坝" {
			return "湿地"
		}
	}
	for _, q := range append(neighbors(p), p) {
		if g.Tiles[q] == "树木" {
			return "林地"
		}
	}
	return "草原"
}

func (g *Game) forecast() {
	g.Season = []string{"春", "夏", "秋", "冬"}[g.Tick/seasonLength%4]
	day := g.Tick / Day
	g.Weather = "晴"
	if (day+int(g.Seed%3))%3 == 1 {
		g.Weather = "雨"
	}
	if g.Season == "冬" {
		g.Weather = "雪"
	}
	if day%8 == 3 {
		g.Weather = "干旱"
	}
	if day%8 == 5 {
		g.Weather = "风暴"
	}
}

func (g *Game) climate() (damagedTrees [Size]bool) {
	g.forecast()
	day := g.Tick / Day
	if g.Tick%Day != 0 || g.Tick == 0 {
		return
	}
	lost := 0
	for p, t := range g.Tiles {
		switch g.Weather {
		case "干旱":
			if t == "青草" {
				g.Tiles[p] = "草根"
				lost++
			}
		case "风暴":
			if t == "树木" && (uint64(p)+g.Seed)%3 == 0 {
				g.Tiles[p] = "树苗"
				damagedTrees[p] = true
				lost++
			}
		case "雨":
			if t == "" && p%9 == day%9 {
				g.Tiles[p] = "青草"
			}
		}
	}
	msg := g.Season + "季 · " + g.Weather
	if lost > 0 {
		msg += fmt.Sprintf("，受损植被 %d 处", lost)
	}
	g.record(nil, msg)
	return damagedTrees
}

func (g *Game) milestone(a *Animal, msg string) {
	g.record(a, msg)
	g.highlight(a.Name + msg + "。")
	g.captureMoment(a.Name, msg)
	if a.Health > 0 {
		g.illustrate(a)
	}
	a.History = append([]string{a.Diary[0]}, a.History[:min(len(a.History), 11)]...)
}

func (g *Game) retire(a *Animal, reason string) {
	a.Health = 0
	g.today().Deaths++
	for i := range g.Animals {
		friend := &g.Animals[i]
		if friend.Health > 0 && friend.Friends[a.Name] >= 5 {
			friend.Missed, friend.GriefUntil = a.Name, g.Tick+Day
			g.setMood(friend, friend.Mood+friend.GriefPenalty)
			g.milestone(friend, "开始想念"+a.Name+"了")
		}
	}
	g.milestone(a, reason)
	g.keepLife(a, reason)
	g.Memorial = append([]string{a.Diary[0] + "（" + a.Name + "）"}, g.Memorial[:min(len(g.Memorial), 19)]...)
}

func (g *Game) population() {
	g.Animals = slices.DeleteFunc(g.Animals, func(a Animal) bool { return a.Health == 0 })
	alive := make(map[string]bool, len(g.Animals))
	for i := range g.Animals {
		alive[g.Animals[i].Name] = true
	}
	for i := range g.Animals {
		friends := g.Animals[i].Friends
		for name := range friends {
			if !alive[name] {
				delete(friends, name)
				delete(g.Animals[i].LastAdjacent, name)
				if len(g.Animals[i].LastAdjacent) == 0 {
					g.Animals[i].LastAdjacent = nil
				}
			}
		}
	}
	if len(g.Animals) >= g.capacity() {
		return
	}
	for i := range g.Animals {
		a := &g.Animals[i]
		if !ready(a) || !g.nurseryOpen(a.Kind) {
			continue
		}
		nearby := neighbors(a.Pos)
		for j := i + 1; j < len(g.Animals); j++ {
			b := &g.Animals[j]
			if !slices.Contains(nearby, b.Pos) || !canMateWith(a, b) {
				continue
			}
			for _, p := range nearby {
				if g.free(a, p) {
					g.birth(i, j, p)
					return
				}
			}
		}
	}
}

func (g *Game) birth(i, j, p int) {
	a, b := &g.Animals[i], &g.Animals[j]
	g.today().Births++
	if g.Mode == wild {
		g.rememberBirth(a.Kind, g.Tick)
	}
	a.LastBirth = a.Age
	b.LastBirth = b.Age
	name := g.nextName(a.Kind)
	trait := a.Trait
	if (p+g.Tick)%2 == 1 {
		trait = b.Trait
	}
	parents := []string{a.Name, b.Name}
	index := len(g.Animals)
	g.add(name, a.Kind, trait, p)
	g.discover(g.Animals[index:])
	child := &g.Animals[index]
	child.Parents = parents
	child.Coat = a.Coat
	if (g.Serial+g.Tick)%2 == 1 {
		child.Coat = b.Coat
	}
	// Appending the newborn may have reallocated Animals.
	g.milestone(&g.Animals[i], "和"+parents[1]+"迎来了孩子"+name)
	g.milestone(&g.Animals[j], "和"+parents[0]+"迎来了孩子"+name)
	child.Inspired = true
	g.milestone(child, "出生了，父母是"+parents[0]+"和"+parents[1]+"，继承了"+trait+"的性格")
	g.teach(&g.Animals[i], child)
	g.teach(&g.Animals[j], child)
}

// The caller has already checked that a is ready.
func canMateWith(a, b *Animal) bool {
	return a.Kind == b.Kind && ready(b) && !related(a, b)
}

func related(a, b *Animal) bool {
	if slices.Contains(a.Parents, b.Name) || slices.Contains(b.Parents, a.Name) {
		return true
	}
	for _, n := range a.Parents {
		if slices.Contains(b.Parents, n) {
			return true
		}
	}
	return false
}

func ready(a *Animal) bool {
	return a.Age >= Day && a.Age < 9*Day && a.Health >= 80 && a.Hunger < 55 && (a.LastBirth == 0 || a.Age-a.LastBirth >= Day)
}

func (g *Game) nextName(kind string) string {
	g.Serial = max(g.Serial, len(g.Animals)) + 1
	return fmt.Sprintf("%s%d", kind, g.Serial)
}

func (g *Game) visit(a *Animal) {
	h := g.habitat(a.Pos)
	if !slices.Contains(a.Visited, h) {
		a.Visited = append(a.Visited, h)
		g.milestone(a, "第一次来到"+h+"，在这里发现了新的领地")
	}
}

func (g *Game) meet(a, b *Animal) {
	g.teach(b, a)
	g.teach(a, b)
	a.Friends[b.Name]++
	if a.Friends[b.Name] == 5 {
		g.milestone(a, "在"+g.habitat(a.Pos)+"又遇到了"+b.Name+"。这是第五次打照面，我们成了朋友")
	}
	if a.Kind != b.Kind || a.Hunger < 40 {
		return
	}
	hasFood := a.Food >= 0 && edible(a.Kind, g.Tiles[a.Food])
	if hasFood && b.Hunger >= 40 && a.Food == b.Food {
		if a.Rival != b.Name {
			a.Rival = b.Name
			g.milestone(a, "和"+b.Name+"争夺同一处食物，决定另找一处")
		}
		a.Avoid = a.Food + 1
		a.Food = -1
		return
	}
	if hasFood || b.Food < 0 || a.Avoid == b.Food+1 {
		return
	}
	trusted := a.Friends[b.Name] >= 5 || related(a, b)
	if trusted && edible(a.Kind, g.Tiles[b.Food]) {
		a.Food = b.Food
		a.Helper = b.Name
		g.milestone(a, "从"+b.Name+"那里得知了"+g.Tiles[b.Food]+"的位置")
	}
}

// Older snapshots predate finite lifespans. Preserve ages and allow at least
// two more days before natural death, without rerolling any terrain.
func (g *Game) Restore() {
	if g.Mode == wild && g.LastBirthByKind == nil {
		// Earlier saves tracked age at parenthood, not the world's birth tick.
		// A surviving parent can still establish the date after a child's death.
		for i := range g.Animals {
			a := &g.Animals[i]
			if a.LastBirth > 0 {
				g.rememberBirth(a.Kind, g.Tick-(a.Age-a.LastBirth))
			}
			if len(a.Parents) > 0 {
				g.rememberBirth(a.Kind, g.Tick-a.Age)
			}
		}
	}
	g.discover(g.Animals)
	g.forecast()
	g.census()
	for i := range g.Animals {
		a := &g.Animals[i]
		if a.EndAge == 0 {
			a.EndAge = max(lifespan, a.Age+2*Day)
			a.Visited = []string{g.habitat(a.Pos)}
		}
	}
}
