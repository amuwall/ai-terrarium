package world

import "slices"

// A sketch freezes the seven-by-three patch around a milestone, including
// neighbours. Tile indices are local to the patch, even at map edges.
type Sketch struct {
	Line, Season, Weather string
	Tick                  int
	Tiles                 [21]string
	Subjects              []Subject
}

type Subject struct {
	Name, Kind string
	Cell, Coat int
}

func (g *Game) illustrate(a *Animal) {
	s := Sketch{Line: a.Diary[0], Tick: g.Tick, Season: g.Season, Weather: g.Weather}
	left := min(max(a.Pos%Width-3, 0), Width-7)
	top := min(max(a.Pos/Width-1, 0), Size/Width-3)
	for i := range s.Tiles {
		p := (top+i/7)*Width + left + i%7
		s.Tiles[i] = g.Tiles[p]
		if other := g.occupant(p); other != nil {
			s.Subjects = append(s.Subjects, Subject{other.Name, other.Kind, i, other.Coat})
		}
	}
	// Keep one opening scene after it would fall out of the rolling journal.
	if len(a.Sketches) == 12 && a.FirstPage == nil {
		first := a.Sketches[11]
		a.FirstPage = &first
	}
	a.Sketches = append([]Sketch{s}, a.Sketches[:min(len(a.Sketches), 11)]...)
}

func (g *Game) discover(animals []Animal) {
	if g.Discoveries == nil {
		g.Discoveries = make(map[string][]string)
	}
	for i := range animals {
		a := &animals[i]
		seen := g.Discoveries[a.Kind]
		if a.Action != "" && !slices.Contains(seen, a.Action) {
			g.Discoveries[a.Kind] = append(seen, a.Action)
		}
	}
}
