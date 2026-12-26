package world

func flies(kind string) bool {
	return kind == "蝴蝶" || kind == "小鸟" || kind == "蜜蜂" || kind == "猫头鹰"
}

func distance(a, b int) int {
	ax, ay := a%Width, a/Width
	bx, by := b%Width, b/Width
	return max(ax, bx) - min(ax, bx) + max(ay, by) - min(ay, by)
}

func (g *Game) emptyBank(p, standing int) int {
	for _, q := range neighbors(p) {
		if q != standing && g.Tiles[q] == "" && g.occupant(q) == nil {
			return q
		}
	}
	return -1
}

// Food is consumed only by feedAtCurrentSite. Carrying pollen or a seed is
// evidence of an actual meal, including when that meal was on tile zero.
func (g *Game) tendHabitat(a *Animal) bool {
	if g.Challenge == nil && (g.settle(a) || g.cacheFruit(a) || g.herd(a)) {
		return true
	}
	switch a.Kind {
	case "蜜蜂":
		return g.pollinate(a)
	case "小鸟":
		return g.carrySeed(a)
	case "河狸":
		return g.engineer(a)
	}
	return false
}

func (g *Game) pollinate(a *Animal) bool {
	if a.Pollen == 0 {
		return false
	}
	target := func(p int) bool {
		return p != a.Pollen-1 && g.Tiles[p] == "鲜花" && g.emptyBank(p, p) >= 0
	}
	if !target(a.Pos) {
		next, ok := g.route(a, target)
		if !ok {
			return false
		}
		a.Pos, a.Action, a.Goal = next, "携粉", "寻找另一朵花"
		return true
	}
	to := g.emptyBank(a.Pos, a.Pos)
	g.Tiles[to] = "浆果"
	a.Pollen = 0
	a.Action, a.Goal = "授粉", "让花丛结果"
	a.Thought = "把花粉送到另一朵花上，花丛旁结出了浆果。"
	g.today().Pollinations++
	g.credit(grove, a.Name)
	g.milestone(a, "给另一朵花授了粉，旁边结出了浆果")
	return true
}

// Search for a reachable perch *and* a nearby clearing. Flying back and
// forth inside the same dense canopy would never spread seeds beyond it.
func (g *Game) carrySeed(a *Animal) bool {
	if a.SeedFrom == 0 || g.Tick < a.NextWork {
		return false
	}
	if g.scatterSeed(a) {
		return true
	}
	next, ok := g.route(a, func(p int) bool { return g.plantingSite(p, a.SeedFrom-1) >= 0 })
	if !ok {
		return false
	}
	a.Pos, a.Action, a.Goal = next, "携种", "寻找林间空地"
	a.Thought = "带着种子飞远一点，找个有阳光的地方。"
	return true
}

func (g *Game) plantingSite(perch, source int) int {
	if distance(perch, source) < 2 {
		return -1
	}
	for _, p := range neighbors(perch) {
		if g.Tiles[p] != "" || g.occupant(p) != nil {
			continue
		}
		clear := true
		for _, q := range neighbors(p) {
			if tree(g.Tiles[q]) {
				clear = false
				break
			}
		}
		if clear {
			return p
		}
	}
	return -1
}

func (g *Game) scatterSeed(a *Animal) bool {
	if a.SeedFrom == 0 || g.Tick < a.NextWork {
		return false
	}
	p := g.plantingSite(a.Pos, a.SeedFrom-1)
	if p < 0 {
		return false
	}
	g.Tiles[p] = "树苗"
	a.SeedFrom, a.NextWork = 0, g.Tick+Day
	a.Action, a.Goal = "播种", "传播种子"
	a.Thought = "吃完浆果，我把种子带到了远一点的地方。"
	g.today().Seeds++
	g.milestone(a, "带来的浆果种子发了芽")
	return true
}

func tree(t string) bool { return t == "树苗" || t == "幼树" || t == "树木" }

// The dam remains walkable. A new pond uses a separate unoccupied bank.
// Plan against the live map; neither the river nor the bank is reserved.
func (g *Game) engineer(a *Animal) bool {
	if g.Tick < a.NextWork {
		return false
	}
	// Keep some river in the meadow instead of converting every bend.
	dams := 0
	for _, tile := range g.Tiles {
		if tile == "木坝" {
			dams++
		}
	}
	if dams >= 3 {
		return false
	}
	site := func(p int) int {
		for _, q := range neighbors(p) {
			if !a.Twig && g.Tiles[q] == "树木" {
				return q
			}
			if a.Twig && g.Tiles[q] == "河流" && g.occupant(q) == nil && g.emptyBank(q, p) >= 0 {
				return q
			}
		}
		return -1
	}
	p := site(a.Pos)
	if p < 0 {
		next, ok := g.route(a, func(p int) bool { return site(p) >= 0 })
		if !ok {
			return false
		}
		a.Pos, a.Action, a.Goal = next, "采集", "寻找树枝"
		if a.Twig {
			a.Action, a.Goal = "运枝", "寻找可以筑坝的河岸"
		}
		return true
	}
	if !a.Twig {
		a.Twig = true
		a.Action, a.Goal = "拾枝", "收集树枝"
		a.Thought = "树下有根合用的枝条，带它去河边吧。"
		return true
	}
	bank := g.emptyBank(p, a.Pos)
	g.Tiles[p], g.Tiles[bank] = "木坝", "池塘"
	a.Twig, a.NextWork = false, g.Tick+2*Day
	a.Action, a.Goal = "筑坝", "蓄水"
	a.Thought = "水慢下来了。新池塘里会住进谁呢？"
	g.today().Dams++
	g.milestone(a, "用树枝筑起木坝，河边多了一方池塘")
	return true
}

func (g *Game) preferred(a *Animal, p int) bool {
	switch a.Kind {
	case "小鱼":
		return water(g.Tiles[p]) && g.Tick >= g.Plankton[p]
	case "青蛙", "河狸":
		return water(g.Tiles[p])
	case "小鸟", "松鼠", "刺猬", "猫头鹰":
		return g.habitat(p) == "林地"
	case "蜜蜂", "蝴蝶":
		return g.Tiles[p] == "鲜花"
	default:
		return false
	}
}

func (g *Game) walk(a *Animal) {
	if flies(a.Kind) || a.Kind == "小鱼" || water(g.Tiles[a.Pos]) {
		return
	}
	if g.Season == "冬" && !bridge(g.Tiles[a.Pos]) && g.Tiles[a.Pos] != "浅滩" && g.Tiles[a.Pos] != "木坝" {
		if g.Snowprints == nil {
			g.Snowprints = make(map[int]int)
		}
		g.Snowprints[a.Pos] = g.Tick
	}
	g.Trails[a.Pos] = min(9, g.Trails[a.Pos]+1)
}

func (g *Game) fadePaths() {
	for p, step := range g.Snowprints {
		if g.Season != "冬" || g.Tick-step >= Day/6 {
			delete(g.Snowprints, p)
		}
	}
	if len(g.Snowprints) == 0 {
		g.Snowprints = nil
	}
	if g.Tick%(Day/2) != 0 {
		return
	}
	for p, count := range g.Trails {
		if count > 0 {
			g.Trails[p]--
		}
	}
}

func (g *Game) returnToRest(a *Animal) bool {
	if a.RestSpot == 0 || a.Energy < 12 || a.Hunger >= 40 || a.Action == "休息" {
		return false
	}
	home := a.RestSpot - 1
	if home == a.Pos || distance(a.Pos, home) > 4 {
		return false
	}
	next, ok := g.route(a, func(p int) bool { return p == home })
	if !ok {
		return false
	}
	a.Pos, a.Action, a.Goal = next, "归巢", "回到常睡的地方"
	a.Thought = "我想回上次睡觉的地方歇一会儿。"
	a.Energy -= 2
	return true
}

func (g *Game) shelter(a *Animal) {
	if a.RestSpot == 0 || !passable(a.Kind, g.Tiles[a.RestSpot-1]) {
		a.RestSpot = a.Pos + 1
	}
}
