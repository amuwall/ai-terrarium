package world

import "slices"

// Preserve the underlying water in the tile itself, including in older frames.
func bridge(t string) bool { return t == "河上木桥" || t == "池上木桥" }

func (g *Game) build(p int, tool string) error {
	if g.Challenge != nil {
		return ErrAction
	}
	t := g.Tiles[p]
	if tool == "木桥" {
		switch t {
		case "河流":
			g.Tiles[p] = "河上木桥"
		case "池塘":
			g.Tiles[p] = "池上木桥"
		default:
			return ErrAction
		}
	} else {
		if t != "" {
			return ErrAction
		}
		g.Tiles[p] = tool
	}
	g.record(nil, "布置了"+tool)
	return nil
}

// One arrival per window. Rotate eligible sites so a single habitat cannot
// monopolize every visit. Guests become residents and use normal life rules.
func (g *Game) welcomeGuest() {
	if g.Challenge != nil || g.Tick%(Day/4) != 15 || len(g.Animals) >= g.capacity() {
		return
	}
	for offset := range Size {
		p := (int(g.Seed%Size) + g.Tick/(Day/4)*37 + offset) % Size
		site := g.Tiles[p]
		var kind string
		switch site {
		case "花园":
			if g.Season == "冬" || g.Tick%Day >= Day/2 {
				continue
			}
			kind = "蝴蝶"
		case "鸟屋":
			kind = "小鸟"
		case "瀑布":
			if g.Season == "冬" {
				continue
			}
			kind = "青蛙"
		default:
			continue
		}
		if g.occupant(p) != nil || slices.ContainsFunc(g.Animals, func(a Animal) bool { return a.Guest && a.Kind == kind }) {
			continue
		}
		g.add(g.nextName(kind), kind, traits[p%len(traits)], p)
		a := &g.Animals[len(g.Animals)-1]
		a.Guest, a.Age, a.Action = true, Day, "来访"
		a.Coat = g.Serial % 4
		description := "被" + site + "吸引，来到这里定居"
		if (g.Seed+uint64(p)+uint64(g.Tick/(Day/4)))%8 == 0 {
			a.Coat = 4
			description += "，身上有罕见的星辉花纹"
		}
		if site == "鸟屋" {
			a.RestSpot = p + 1
		}
		g.milestone(a, description)
		g.discover(g.Animals[len(g.Animals)-1:])
		return
	}
}

func (g *Game) playWithParent(a *Animal) bool {
	if g.Challenge != nil || a.Age >= Day/2 || a.Age%12 != 2 || a.Energy < 55 || a.Hunger >= 40 {
		return false
	}
	for _, p := range neighbors(a.Pos) {
		b := g.occupant(p)
		if b == nil || !slices.Contains(a.Parents, b.Name) || b.Hunger >= 40 || b.Energy < 55 || b.Action == "休息" || b.Action == "冬眠" || b.Action == "躲避" {
			continue
		}
		a.Action, a.Goal, a.Thought = "嬉戏", "陪伴家人", b.Name+"，看我跳得多高！"
		g.setMood(a, min(100, a.Mood+a.GriefPenalty+8))
		g.setMood(b, min(100, b.Mood+b.GriefPenalty+4))
		g.milestone(a, "在"+b.Name+"身边开心地玩了一会儿")
		return true
	}
	return false
}
