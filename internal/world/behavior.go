package world

import "slices"

func (g *Game) act(a *Animal) {
	a.Age++
	if a.Affinity > 0 && g.Tick > a.LastFed && (g.Tick-a.LastFed)%Day == 0 {
		a.Affinity = max(0, a.Affinity-2)
	}
	if a.Kind == "刺猬" && g.Season == "冬" && a.Hunger < 40 && a.Plan == "" {
		if a.Action != "冬眠" {
			g.milestone(a, "蜷成一团，开始冬眠")
		}
		a.Action, a.Goal, a.Thought = "冬眠", "节省体力", ""
		a.Energy = min(100, a.Energy+1)
		if g.Tick%12 == 0 {
			a.Hunger++
		}
		return
	}
	a.Hunger = min(100, a.Hunger+1)
	if g.Mode != cozy && a.Hunger >= 95 {
		a.Health -= 2
		if a.Health <= 0 {
			g.retire(a, "因长期饥饿离世")
			return
		}
	} else if a.Hunger < 50 {
		a.Health = min(100, a.Health+2)
	}
	if a.Age%4 == 0 {
		g.setMood(a, (a.Health+100-a.Hunger+a.Energy)/3)
	}
	if a.Age%2 == 1 {
		return
	}
	a.Goal = a.goal()
	a.Thought = ""
	if g.handleEncounters(a) {
		return
	}

	// Encounters take priority and leave the plan for the next action.
	plan := a.Plan
	a.Plan = ""
	if (a.Kind == "猫头鹰" || a.Kind == "刺猬") && g.Tick%Day < Day/2 && a.Hunger < 40 && plan == "" {
		a.Goal = "恢复体力"
	}
	if g.shouldRest(a, plan) {
		if plan == "" && g.returnToRest(a) {
			return
		}
		g.shelter(a)
		a.Goal = "恢复体力"
		a.Action = "休息"
		gain := 14
		if nest := g.Tiles[a.Pos]; a.RestSpot == a.Pos+1 && isNest(a.Kind, nest) {
			gain = 24
			a.Thought = "在自己的" + nest + "里睡得更香。"
		}
		a.Energy = min(100, a.Energy+gain)
		return
	}
	a.Energy -= 2
	hungry := a.Hunger >= 40 || plan == "觅食" && a.Hunger > 10
	if hungry && g.forageNearby(a) {
		return
	}
	if hungry && edible(a.Kind, g.Tiles[a.Pos]) {
		g.feedAtCurrentSite(a)
		return
	}
	if g.Mode != cozy && a.Kind == "狐狸" && a.Hunger >= 55 && g.trackPrey(a) {
		return
	}
	if !hungry && plan == "" && g.approachPlayer(a) {
		return
	}
	if !hungry && plan == "" && (g.playWithParent(a) || g.followParent(a)) {
		return
	}
	if !hungry && plan == "" && ready(a) && g.seekMate(a) {
		return
	}
	if !hungry && plan == "" && g.tendHabitat(a) {
		return
	}
	g.move(a, hungry, plan)
}

func (a *Animal) goal() string {
	switch {
	case a.Hunger >= 40:
		return "寻找食物"
	case a.Energy < 25:
		return "恢复体力"
	}
	switch a.Kind {
	case "松鼠", "小鸟", "猫头鹰", "刺猬":
		return "寻找林地"
	case "青蛙", "河狸", "小鱼":
		return "寻找水域"
	case "蝴蝶", "蜜蜂":
		return "寻找花丛"
	default:
		return "发现新领地"
	}
}

func (g *Game) shouldRest(a *Animal, plan string) bool {
	if a.Energy < 8 || a.Goal == "恢复体力" {
		return true
	}
	if a.Hunger >= 70 {
		return false
	}
	if a.Action == "休息" && a.Energy < 90 {
		return true
	}
	night := g.Tick%Day >= Day/2
	if a.Kind == "猫头鹰" || a.Kind == "刺猬" {
		night = !night
	}
	return a.Energy < 55 && (night || a.Trait == "懒惰" || plan == "休息")
}

func (g *Game) handleEncounters(a *Animal) bool {
	for _, q := range neighbors(a.Pos) {
		b := g.occupant(q)
		if b == nil {
			continue
		}
		if g.Mode != cozy && prey(a) && b.Kind == "狐狸" {
			a.DangerCell, a.DangerUntil = a.Pos, g.Tick+Day
			for _, r := range neighbors(a.Pos) {
				if g.free(a, r) {
					a.Pos = r
					a.Action = "躲避"
					a.Goal = "远离狐狸"
					g.milestone(a, "遇见"+b.Name+"，赶紧躲到了"+g.habitat(r))
					return true
				}
			}
			continue
		}
		if g.Mode != cozy && a.Kind == "狐狸" && prey(b) {
			if a.Hunger >= 70 {
				g.retire(b, "被"+a.Name+"捕获")
				a.Avoid = 0
				a.Goal = "寻找猎物"
				a.Action = "捕食"
				g.today().Meals++
				a.Hunger -= 65
				a.Energy = min(100, a.Energy+20)
				g.milestone(a, "捕食了"+b.Name)
				return true
			}
			if a.Hunger < 55 {
				continue
			}
			a.Goal = "寻找猎物"
			a.Action = "追踪猎物"
			g.record(a, "发现了"+b.Name+"的踪迹")
			return true
		}
		g.meet(a, b)
	}
	return false
}

func (g *Game) feedAtCurrentSite(a *Animal) {
	food := g.Tiles[a.Pos]
	if !edible(a.Kind, food) {
		return
	}
	// A shortest path to another meal can cross the contested site.
	if a.Avoid == a.Pos+1 {
		if next, ok := g.alternative(a); ok {
			a.Pos = next
			a.Action = "觅食"
			return
		}
	}
	g.today().Meals++
	catch := a.Kind == "青蛙" && food == "昆虫" && slices.Contains(g.Tiles[:], "木坝") && g.credit(marsh, a.Name)
	if a.Kind == "蜜蜂" && food == "鲜花" {
		a.Pollen = a.Pos + 1
	}
	if a.Kind == "小鸟" && food == "浆果" {
		a.SeedFrom = a.Pos + 1
	}
	g.Tiles[a.Pos] = map[string]string{"青草": "草根", "鲜花": "花苞"}[food]
	a.Food = a.Pos
	a.Forage = slices.DeleteFunc(a.Forage, func(p int) bool { return p == a.Pos })
	a.Forage = append([]int{a.Pos}, a.Forage[:min(3, len(a.Forage))]...)
	a.Avoid = 0
	a.Hunger = max(0, a.Hunger-55)
	a.Energy = min(100, a.Energy+20)
	a.Action = "进食"
	if g.Challenge == nil {
		g.taste(a, food)
	}
	if h := a.Lesson; h != nil && h.Cell == a.Pos && !h.Visited {
		h.Visited = true
		g.milestone(a, "回到"+h.Teacher+"教我认的地方，吃到了"+food)
	} else if catch {
		g.milestone(a, "在河狸筑坝后，自己捉到了昆虫")
	} else {
		g.record(a, "享用了"+food)
	}
}

func (g *Game) trackPrey(a *Animal) bool {
	if next, ok := g.route(a, func(p int) bool {
		for _, q := range neighbors(p) {
			if b := g.occupant(q); b != nil && prey(b) {
				return true
			}
		}
		return false
	}); ok {
		a.Pos = next
		a.Goal = "寻找猎物"
		a.Action = "追踪猎物"
		return true
	}
	return false
}

func (g *Game) seekMate(a *Animal) bool {
	nearby := func(p int) bool {
		for _, q := range neighbors(p) {
			b := g.occupant(q)
			if b != nil && b != a && canMateWith(a, b) {
				return true
			}
		}
		return false
	}
	if nearby(a.Pos) {
		a.Goal = "寻找伴侣"
		a.Action = "陪伴"
		return true
	}
	if next, ok := g.route(a, nearby); ok {
		a.Goal = "寻找伴侣"
		a.Action = "靠近同伴"
		a.Pos = next
		return true
	}
	return false
}

func (g *Game) move(a *Animal, hungry bool, plan string) {
	if hungry {
		a.Goal = "寻找食物"
	}
	if hungry || (plan != "探索" && (flies(a.Kind) || a.Kind == "青蛙" || a.Kind == "松鼠" || a.Kind == "河狸" || a.Kind == "小鱼" || a.Kind == "刺猬")) {
		if next, ok := g.seek(a, hungry); ok {
			a.Pos = next
			a.Action = "觅食"
			if hungry && g.cautious(a) && a.Thought == "" {
				a.Thought = "找吃的也要绕开遇见狐狸的地方。"
			}
			if !hungry {
				a.Action = "栖息"
			}
			return
		}
	}
	a.Action = "探索"
	if g.cautious(a) {
		a.Thought = "上次在那儿遇见狐狸，还是绕开吧。"
	}
	if !hungry && a.Trait == "好奇" {
		if next, ok := g.route(a, func(p int) bool { return !slices.Contains(a.Visited, g.habitat(p)) }); ok {
			a.Pos = next
			return
		}
	}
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
		if !g.avoids(a, q) && g.free(a, q) {
			a.Pos = q
			break
		}
	}
}

func prey(a *Animal) bool { return a.Kind == "兔子" || a.Kind == "松鼠" }
func edible(k, t string) bool {
	if t == "冬粮" {
		return k == "松鼠" || k == "小鸟" || k == "刺猬"
	}
	switch k {
	case "梅花鹿":
		return t == "青草" || t == "灌丛"
	case "刺猬", "猫头鹰":
		return t == "昆虫"
	case "兔子":
		return t == "青草" || t == "胡萝卜" || t == "浆果"
	case "河狸":
		return t == "青草" || t == "浆果"
	case "狐狸", "松鼠", "小鸟":
		return t == "浆果"
	case "蝴蝶", "蜜蜂":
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
			if seen[q] || g.avoids(a, q) || !g.free(a, q) {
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

func (g *Game) alternative(a *Animal) (int, bool) {
	contested := a.Avoid - 1
	return g.route(a, func(p int) bool { return p != contested && edible(a.Kind, g.Tiles[p]) })
}

func (g *Game) seek(a *Animal, hungry bool) (int, bool) {
	if hungry {
		if a.Kind == "小鱼" {
			return g.route(a, func(p int) bool { return g.preferred(a, p) })
		}
		if a.Avoid != 0 {
			if next, ok := g.alternative(a); ok {
				return next, true
			}
			a.Avoid = 0
		}
		if next, ok := g.familyFood(a); ok {
			return next, true
		}
		if a.Favourite != "" && a.Hunger < 70 && edible(a.Kind, a.Favourite) {
			if next, ok := g.route(a, func(p int) bool { return distance(a.Pos, p) <= 4 && g.Tiles[p] == a.Favourite }); ok {
				a.Thought = "附近有我最喜欢的" + a.Favourite + "！"
				return next, true
			}
		}
		for _, site := range append([]int{a.Food}, a.Forage...) {
			if site < 0 || !edible(a.Kind, g.Tiles[site]) {
				continue
			}
			if next, ok := g.route(a, func(p int) bool { return p == site }); ok {
				a.Thought = "我记得哪里有" + g.Tiles[site] + "。"
				if g.cautious(a) {
					a.Thought = "去找" + g.Tiles[site] + "，避开遇见狐狸的地方。"
				}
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
		return g.preferred(a, p)
	})
}
