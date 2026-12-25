package world

import "slices"

func (g *Game) sadness(a *Animal) int {
	if g.Tick < a.GriefUntil {
		return 25
	}
	return 0
}

// Save the actual deduction so a mood below 25 recovers to its original value.
func (g *Game) setMood(a *Animal, base int) {
	a.GriefPenalty = min(base, g.sadness(a))
	a.Mood = base - a.GriefPenalty
}

func (g *Game) cautious(a *Animal) bool {
	return g.Tick < a.DangerUntil && a.Hunger < 70
}

// Very hungry animals will risk crossing a remembered encounter site.
func (g *Game) avoids(a *Animal, p int) bool {
	return g.cautious(a) && p == a.DangerCell
}

func (g *Game) leaveTrace(p int) {
	g.PlayerCell, g.PlayerUntil = p, g.Tick+Day/6
}

func (g *Game) approachPlayer(a *Animal) bool {
	if a.VisitedTrace == g.PlayerUntil || a.Affinity < 20 || g.Tick >= g.PlayerUntil || g.avoids(a, g.PlayerCell) {
		return false
	}
	near := func(p int) bool { return p == g.PlayerCell || slices.Contains(neighbors(p), g.PlayerCell) }
	if near(a.Pos) {
		a.VisitedTrace = g.PlayerUntil
		return false
	}
	next, ok := g.route(a, near)
	if !ok {
		return false
	}
	a.Pos = next
	a.Goal = "寻找熟悉的你"
	a.Action = "靠近你"
	a.Thought = "是喂过我的人！去看看吧。"
	if near(next) {
		a.VisitedTrace = g.PlayerUntil
		g.record(a, "认出了你的脚步声，跑到了附近")
	}
	return true
}
