package world

import "maps"

// The archive is part of the SQLite snapshot but fetched on demand by the
// browser. It never contains plans or live references into the animal slice.
type Archive struct {
	Years    []Year `json:",omitempty"`
	Frames   []Frame
	Clips    []Clip
	Departed []Biography
}

type RecordedSubject struct {
	Subject
	Age    int
	Action string
}

type Frame struct {
	Snowprints              map[int]int `json:",omitempty"`
	Trails                  [Size]int
	Tick                    int
	Season, Weather, Wonder string
	Tiles                   [Size]string
	Subjects                []RecordedSubject
}

type Moment struct{ Name, Line string }
type Clip struct {
	Tick       int
	Conclusion bool `json:",omitempty"`
	Moments    []Moment
	Frames     []Frame
}

type Biography struct {
	FirstPage                 *Sketch  `json:",omitempty"`
	Sketches                  []Sketch `json:",omitempty"`
	Name, Kind, Trait, Reason string
	Coat, Age, Tick           int
	Parents, History          []string
	Lesson                    *Lesson
}

func (g *Game) frame() Frame {
	f := Frame{Snowprints: maps.Clone(g.Snowprints), Trails: g.Trails, Tick: g.Tick, Season: g.Season, Weather: g.Weather, Wonder: g.Wonder, Tiles: g.Tiles, Subjects: make([]RecordedSubject, 0, len(g.Animals))}
	for _, a := range g.Animals {
		if a.Health > 0 {
			f.Subjects = append(f.Subjects, RecordedSubject{Subject{a.Name, a.Kind, a.Pos, a.Coat}, a.Age, a.Action})
		}
	}
	return f
}

func (g *Game) archive() *Archive {
	if g.Archive == nil {
		g.Archive = &Archive{}
	}
	return g.Archive
}

func (g *Game) keepLife(a *Animal, reason string) {
	r := g.archive()
	life := Biography{
		FirstPage: a.FirstPage,
		Sketches:  a.Sketches,
		Name:      a.Name, Kind: a.Kind, Trait: a.Trait, Reason: reason, Coat: a.Coat,
		Age: a.Age, Tick: g.Tick, Parents: a.Parents, History: a.History, Lesson: a.Lesson,
	}
	r.Departed = append([]Biography{life}, r.Departed[:min(len(r.Departed), 39)]...)
}

// User edits between steps belong to the start of the next interval. Terminal
// frames are frozen separately so a later edit cannot change a recorded event.
func (g *Game) startFrame() {
	r := g.archive()
	if len(r.Frames) >= 8 {
		r.Frames = r.Frames[1:]
	}
	r.Frames = append(r.Frames, g.frame())
	g.moments = make([]Moment, 0, 2)
}

func (g *Game) captureMoment(name, line string) {
	if g.moments != nil {
		g.moments = append(g.moments, Moment{name, line + "。"})
	}
}

func (g *Game) finishFrame() {
	if len(g.moments) > 0 {
		r := g.archive()
		clip := Clip{
			Tick: g.Tick, Moments: g.moments,
			Frames: append(r.Frames[:len(r.Frames):len(r.Frames)], g.frame()),
		}
		// A paused edit can end a challenge on the same tick as an earlier
		// event. Only the clip made at the point of completion is pinned.
		c := g.Challenge
		clip.Conclusion = c != nil && (c.Status == won || c.Status == lost) && c.FinishedAt == g.Tick
		// Retain the last ten events and pin the challenge ending when it
		// would otherwise roll out of this window. Never store it twice.
		recent := append([]Clip{clip}, r.Clips[:min(9, len(r.Clips))]...)
		if len(r.Clips) >= 10 && r.Clips[len(r.Clips)-1].Conclusion {
			recent = append(recent, r.Clips[len(r.Clips)-1])
		}
		r.Clips = recent
	}
	g.moments = nil
}

// Playback returns a read-only copy with the live frame appended exactly once.
func (g Game) Playback() Archive {
	var r Archive
	if g.Archive != nil {
		r = *g.Archive
	}
	r.Frames = append(r.Frames[:len(r.Frames):len(r.Frames)], g.frame())
	return r
}

// A year is a bounded sequence of end-of-day observations. Closing the
// day before advancing prevents a spring birth leaking into winter totals.
type Year struct {
	Number int
	Days   []Sunset
}
type Sunset struct {
	Note  DayNote
	Scene Frame
}

func (g *Game) closeDay() {
	r := g.archive()
	year := g.Tick/(8*Day) + 1
	if len(r.Years) == 0 || r.Years[0].Number != year {
		r.Years = append([]Year{{Number: year}}, r.Years[:min(9, len(r.Years))]...)
	}
	r.Years[0].Days = append(r.Years[0].Days, Sunset{*g.today(), g.frame()})
}
