package world

import (
	"fmt"
	"slices"
)

const (
	woodland = "迷雾森林"
	lagoon   = "月光湿地"
	valley   = "枫叶山谷"
)

// Keep the opening clearings walkable even when a generated river bends.
func (g *Game) landscape(mode string) {
	switch mode {
	case woodland:
		for _, p := range []int{1, 4, 14, 19, 27, 33, 45, 51, 64, 82, 86, 92, 101, 109, 112, 130, 142} {
			g.Tiles[p] = "树木"
		}
		g.Tiles[18], g.Tiles[28], g.Tiles[67] = "昆虫", "昆虫", "浆果"
		g.add("松露", "刺猬", "胆小", 18)
		g.add("暮暮", "猫头鹰", "好奇", 29)
		g.add("栗子", "松鼠", "活泼", 67)
		g.add("小白", "兔子", "胆小", 68)
	case lagoon:
		g.Tick = 2*Day + Day/2
		for _, p := range []int{23, 24, 36, 37, 52, 53, 54, 68, 69, 70, 77, 85, 86, 87, 92, 104, 105, 106, 120, 121} {
			g.Tiles[p] = "池塘"
		}
		g.Tiles[71], g.Tiles[93], g.Tiles[51] = "河流", "鲜花", "青草"
		g.add("银铃", "小鱼", "好奇", 73)
		g.add("小青", "青蛙", "活泼", 85)
		g.add("木木", "河狸", "懒惰", 51)
		g.add("点点", "蝴蝶", "好奇", 93)
	case valley:
		g.Tick = 4 * Day
		for _, p := range []int{17, 29, 34, 60, 83, 97, 103, 126, 131} {
			g.Tiles[p] = "树木"
		}
		g.Tiles[2] = ""
		g.Tiles[18], g.Tiles[19], g.Tiles[67], g.Tiles[68], g.Tiles[100] = "", "浆果", "青草", "青草", "青草"
		g.add("栗子", "松鼠", "活泼", 18)
		g.add("山岚", "梅花鹿", "好奇", 67)
		g.add("小斑", "梅花鹿", "胆小", 68)
		g.add("蓝羽", "小鸟", "好奇", 34)
	}
}

func (g *Game) change(line string) {
	g.record(nil, line)
	g.highlight(line + "。")
	g.captureMoment("", line)
}

// Succession is slow and bounded on the 16 by 9 board. Never replace a
// resource under an animal, or surround a crossing with new trees.
func (g *Game) succession() {
	if g.Tick%Day != 0 || g.Challenge != nil {
		return
	}
	day := g.Tick / Day
	for p, t := range g.Tiles {
		if t != "藏果" && g.occupant(p) != nil {
			continue
		}
		switch t {
		case "藏果":
			if g.Season == "冬" {
				g.Tiles[p] = "冬粮"
				g.change("松鼠藏下的果实成了冬粮")
			}
		case "冬粮":
			if g.Season == "春" {
				g.Tiles[p] = "浆果"
				if g.roomForTree(p) {
					g.Tiles[p] = "树苗"
					g.today().Seeds++
					g.change("一颗过冬的藏果在春天发了芽")
				}
			}
		case "灌丛":
			if g.Season == "春" && g.roomForTree(p) {
				g.Tiles[p] = "树苗"
				g.change("灌丛里长出了一株树苗")
			}
		}
	}
	if g.Season == "冬" || g.Weather == "干旱" {
		return
	}
	// Grow one quiet patch per day. Paths keep meadows open.
	for i := range Size {
		p := (int(g.Seed%Size) + day*37 + i) % Size
		if g.Trails[p] > 0 || g.occupant(p) != nil {
			continue
		}
		if g.Tiles[p] == "青草" && g.habitat(p) == "林地" && day%2 == 0 && g.roomForTree(p) {
			g.Tiles[p] = "灌丛"
			g.change("林边一片无人踏过的青草长成了灌丛")
			return
		}
		if g.Tiles[p] == "" && day%2 == 1 {
			g.Tiles[p] = "青草"
			return
		}
	}
}

func (g *Game) roomForTree(p int) bool {
	count := 0
	for _, t := range g.Tiles {
		if tree(t) {
			count++
		}
	}
	if count >= Size/5 {
		return false
	}
	for _, q := range neighbors(p) {
		if water(g.Tiles[q]) || bridge(g.Tiles[q]) || g.Tiles[q] == "浅滩" || g.Tiles[q] == "木坝" {
			return false
		}
	}
	return true
}

func home(kind string) string {
	switch kind {
	case "兔子":
		return "兔洞"
	case "小鸟":
		return "鸟巢"
	}
	return ""
}

func isNest(kind, t string) bool {
	return kind == "小鸟" && t == "鸟屋" || t != "" && home(kind) == t
}
func (g *Game) settle(a *Animal) bool {
	nest := home(a.Kind)
	if nest == "" || a.Age < Day/4 || a.RestSpot > 0 && isNest(a.Kind, g.Tiles[a.RestSpot-1]) {
		return false
	}
	site := func(p int) bool {
		return isNest(a.Kind, g.Tiles[p]) || g.Tiles[p] == "" && (nest == "兔洞" || g.habitat(p) == "林地")
	}
	if !site(a.Pos) {
		return false
	}
	a.RestSpot = a.Pos + 1
	a.Goal = "安家"
	if isNest(a.Kind, g.Tiles[a.Pos]) {
		a.Action = "入住"
		g.milestone(a, "在旧"+g.Tiles[a.Pos]+"里安了家")
	} else {
		g.Tiles[a.Pos] = nest
		a.Action = map[string]string{"兔洞": "挖洞", "鸟巢": "筑巢"}[nest]
		g.milestone(a, "在"+g.habitat(a.Pos)+"建好了自己的"+nest)
	}
	a.Thought = "以后累了，就回这里睡觉。"
	return true
}

func (g *Game) cacheFruit(a *Animal) bool {
	if a.Kind != "松鼠" || g.Season != "秋" || g.Tick < a.NextWork {
		return false
	}
	for _, p := range neighbors(a.Pos) {
		if g.Tiles[p] != "浆果" || g.occupant(p) != nil {
			continue
		}
		// Move one actual berry, never create a second meal.
		bank := g.emptyBank(a.Pos, a.Pos)
		if bank < 0 {
			return false
		}
		g.Tiles[p], g.Tiles[bank] = "", "藏果"
		a.NextWork = g.Tick + Day
		a.Action, a.Goal = "藏果", "储备冬粮"
		a.Thought = "我把浆果埋起来，等冬天再吃。"
		g.milestone(a, "在"+location(bank)+"埋下了一颗浆果")
		return true
	}
	return false
}

// Observe final positions even on inactive steps, including hibernation.
// Both adjacent endpoints are excluded from the time spent apart.
func (g *Game) trackReunions() {
	for i := range g.Animals {
		a := &g.Animals[i]
		for _, p := range neighbors(a.Pos) {
			b := g.occupant(p)
			if b == nil || a.Friends[b.Name] < 5 {
				continue
			}
			if a.LastAdjacent == nil {
				a.LastAdjacent = make(map[string]int)
			}
			last, known := a.LastAdjacent[b.Name]
			a.LastAdjacent[b.Name] = g.Tick
			if known && g.Tick-last-1 >= Day/2 {
				g.setMood(a, 100)
				g.milestone(a, "和分别了半天以上的老朋友"+b.Name+"重逢了")
			}
		}
	}
}

// Learn a favourite from actual meals, not tips or player feeding.
func (g *Game) taste(a *Animal, food string) {
	if a.Meals == nil {
		a.Meals = make(map[string]int)
	}
	a.Meals[food]++
	if a.Meals[food] >= 3 && food != a.Favourite && a.Meals[food] > a.Meals[a.Favourite] {
		a.Favourite = food
		g.milestone(a, fmt.Sprintf("已经吃过 %d 次%s，它成了我的最爱", a.Meals[food], food))
	}
}

func (g *Game) forageNearby(a *Animal) bool {
	// Fish feed on drifting plankton in deep water. Each patch needs time
	// to replenish and is shared by all fish.
	if a.Kind == "小鱼" && water(g.Tiles[a.Pos]) && g.Tick >= g.Plankton[a.Pos] {
		if g.Plankton == nil {
			g.Plankton = make(map[int]int)
		}
		g.Plankton[a.Pos] = g.Tick + Day/2
		a.Action, a.Goal = "滤食", "寻找浮游生物"
		a.Hunger = max(0, a.Hunger-45)
		g.today().Meals++
		g.record(a, "在水中吃到了浮游生物")
		return true
	}
	return false
}

func (g *Game) herd(a *Animal) bool {
	if a.Kind != "梅花鹿" {
		return false
	}
	// Check the whole herd before choosing a leader in arrival order.
	for i := range g.Animals {
		b := &g.Animals[i]
		if b != a && b.Kind == a.Kind && b.Health > 0 && distance(a.Pos, b.Pos) <= 2 {
			return false
		}
	}
	for i := range g.Animals {
		b := &g.Animals[i]
		if b == a {
			break
		}
		if b.Kind != a.Kind || b.Health <= 0 {
			continue
		}
		if next, ok := g.route(a, func(p int) bool { return slices.Contains(neighbors(b.Pos), p) }); ok {
			a.Pos, a.Action, a.Goal = next, "结伴", "跟上鹿群"
			return true
		}
	}
	return false
}
