package world

import "slices"

// Lesson is a historical lead. It is never a guarantee that the site is
// reachable or still has food. A child must actually eat there to pass it on.
type Lesson struct {
	Cell, Tick      int
	Teacher, Origin string
	Visited         bool
}

func (g *Game) teach(parent, child *Animal) {
	if child.Age >= Day || child.Lesson != nil || parent.Kind != child.Kind ||
		!slices.Contains(child.Parents, parent.Name) || distance(child.Pos, parent.Pos) != 1 {
		return
	}
	lesson := &Lesson{Teacher: parent.Name, Origin: parent.Name, Tick: g.Tick}
	if prior := parent.Lesson; prior != nil && prior.Visited {
		lesson.Origin, lesson.Cell = prior.Origin, prior.Cell
	} else if len(parent.Forage) > 0 {
		lesson.Cell = parent.Forage[0]
	} else {
		return
	}
	child.Lesson = lesson
	g.today().Lessons++
	g.milestone(child, "跟着"+parent.Name+"，记住了家里常去找食物的地方")
}

func (g *Game) followParent(a *Animal) bool {
	if a.Age >= Day/2 || len(a.Parents) == 0 {
		return false
	}
	near := func(p int) bool {
		for _, name := range a.Parents {
			for i := range g.Animals {
				b := &g.Animals[i]
				if b.Name == name && b.Health > 0 && distance(b.Pos, p) == 1 {
					return true
				}
			}
		}
		return false
	}
	if near(a.Pos) {
		return false
	}
	next, ok := g.route(a, near)
	if !ok {
		return false
	}
	a.Pos, a.Action, a.Goal = next, "跟随双亲", "寻找家人"
	a.Thought = "等等我，我也想一起去。"
	return true
}

func (g *Game) familyFood(a *Animal) (int, bool) {
	h := a.Lesson
	if h == nil || !edible(a.Kind, g.Tiles[h.Cell]) {
		return 0, false
	}
	next, ok := g.route(a, func(p int) bool { return p == h.Cell })
	if ok {
		a.Thought = h.Teacher + "带我认过路，去那儿看看吧。"
	}
	return next, ok
}
