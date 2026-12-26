package world

import "slices"

// Entries start when observed, including old saves opened partway through a day.
type DayNote struct {
	Start                                                     int
	Season, Weather                                           string
	Births, Deaths, Meals, Pollinations, Seeds, Dams, Lessons int
	Trees, Water, Residents                                   int
	Highlights, Wonders                                       []string
}

func (g *Game) today() *DayNote {
	if len(g.Almanac) == 0 || g.Almanac[0].Start/Day != g.Tick/Day {
		note := DayNote{Start: g.Tick, Season: g.Season, Weather: g.Weather}
		g.Almanac = append([]DayNote{note}, g.Almanac[:min(15, len(g.Almanac))]...)
	}
	return &g.Almanac[0]
}

func (g *Game) census() {
	n := g.today()
	n.Residents = len(g.Animals)
	n.Trees, n.Water = 0, 0
	for _, t := range g.Tiles {
		if t == "树木" {
			n.Trees++
		}
		if water(t) || bridge(t) {
			n.Water++
		}
	}
}

func (g *Game) highlight(line string) {
	n := g.today()
	if len(n.Highlights) > 0 && n.Highlights[0] == line {
		return
	}
	n.Highlights = append([]string{line}, n.Highlights[:min(len(n.Highlights), 4)]...)
}

// Wonders have a fixed observation window. Reloading a world cannot reroll an
// event or unlock a discovery that the simulation did not reach.
func (g *Game) skyEvent() {
	phase := g.Tick % Day
	name := ""
	switch {
	case g.Challenge == nil && g.Season == "冬" && phase >= 72 && phase < 104 && g.Tick/Day%2 == 1:
		name = "冬夜极光"
	case g.Challenge == nil && g.Season == "秋" && phase >= 30 && phase < 54 && g.today().Trees >= 4 && g.Weather != "风暴":
		name = "枫叶雨"
	case phase < 24 && g.Weather == "晴" && len(g.Almanac) > 1 && g.Almanac[1].Weather == "雨":
		name = "雨后彩虹"
	case phase >= 65 && phase < 105 && g.Season == "夏" && g.Weather != "雨" && g.today().Water >= 4:
		name = "萤火虫之夜"
	case phase >= 80 && phase < 106 && g.Weather == "晴" && (g.Tick/Day%8 == 4 || (g.Tick/Day+int(g.Seed%5))%5 == 0):
		name = "流星雨"
	case phase >= 16 && phase < 50 && g.Season == "春" && g.Weather != "雨" && g.flowerCount() >= 10:
		name = "百花盛开"
	}
	if name == g.Wonder {
		return
	}
	g.Wonder = name
	if name == "" {
		return
	}
	if g.Wonders == nil {
		g.Wonders = make(map[string]int)
	}
	if _, seen := g.Wonders[name]; !seen {
		g.Wonders[name] = g.Tick
	}
	n := g.today()
	if !slices.Contains(n.Wonders, name) {
		n.Wonders = append(n.Wonders, name)
		g.record(nil, "自然奇观 · "+name)
		g.highlight("看见了" + name + "。")
		g.captureMoment("", "自然奇观 · "+name)
	}
}

func (g *Game) flowerCount() int {
	total := 0
	for _, t := range g.Tiles {
		if t == "鲜花" || t == "花苞" {
			total++
		}
	}
	return total
}
