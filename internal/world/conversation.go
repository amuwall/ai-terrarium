package world

import (
	"context"
	"fmt"
	"slices"
	"strings"
)

type Question struct {
	Revision    int
	Name, Topic string
}
type Answer struct {
	Text string
	AI   bool
}

// Only send the selected animal's possible answers. Even with a model enabled,
// the response is drawn verbatim from the same factual options as offline play.
func (s Service) Ask(ctx context.Context, id int64, q Question) (Answer, error) {
	g, err := s.Load(ctx, id)
	if err != nil {
		return Answer{}, err
	}
	if q.Revision != g.Revision {
		return Answer{}, ErrConflict
	}
	for i := range g.Animals {
		a := &g.Animals[i]
		if a.Name != q.Name {
			continue
		}
		options := g.answers(a, q.Topic)
		if len(options) == 0 {
			return Answer{}, ErrAction
		}
		if len(options) > 1 {
			choice, ok := s.Model.choose(ctx, q.Topic, a.Trait, options)
			if ok {
				return Answer{Text: options[choice], AI: true}, nil
			}
		}
		return Answer{Text: options[0]}, nil
	}
	return Answer{}, ErrAction
}

func (m *Model) choose(ctx context.Context, topic, voice string, options []string) (int, bool) {
	const prompt = `从 Options 选择最契合 Topic 和 Voice 的一句。只返回 JSON，Index 是从 0 开始的整数编号。`
	var selection struct{ Index *int }
	ok := m.complete(ctx, prompt, map[string]any{"Topic": topic, "Voice": voice, "Options": options}, &selection)
	if !ok || selection.Index == nil || *selection.Index < 0 || *selection.Index >= len(options) {
		return 0, false
	}
	return *selection.Index, true
}

func (g *Game) answers(a *Animal, topic string) []string {
	var lines []string
	switch topic {
	case "纪录片旁白":
		lines = append(lines, a.Name+"曾经到过"+g.habitat(a.Pos)+"。")
		if a.Favourite != "" {
			lines = append(lines, a.Name+"曾多次吃到"+a.Favourite+"。")
		}
		if a.RestSpot != 0 {
			lines = append(lines, a.Name+"曾在"+location(a.RestSpot-1)+"安顿下来。")
		}
		if a.Lesson != nil {
			lines = append(lines, a.Lesson.Teacher+"曾带"+a.Name+"认过路。")
		}
		if len(a.Parents) > 0 {
			lines = append(lines, a.Name+"的双亲是"+strings.Join(a.Parents, "和")+"。")
		}
	case "这里发生了什么？":
		n := g.today()
		lines = append(lines, fmt.Sprintf("这里现在有 %d 只动物、%d 棵树和 %d 格深水。", len(g.Animals), n.Trees, n.Water))
		lines = append(lines, n.Highlights...)
		lines = append(lines, fmt.Sprintf("今天到现在，有 %d 只幼崽出生，%d 位伙伴离世。", n.Births, n.Deaths))
	case "今天过得怎样？":
		if a.Thought != "" {
			lines = append(lines, a.Thought)
		}
		if a.Hunger >= 70 {
			lines = append(lines, "肚子饿得咕咕响，得赶快找点吃的。")
		}
		if a.Energy < 25 {
			lines = append(lines, "今天走得有点累，想找个地方打个盹。")
		}
		if g.Tick < a.GriefUntil {
			lines = append(lines, "今天也会想起"+a.Missed+"。")
		}
		if len(lines) == 0 {
			place := g.habitat(a.Pos)
			switch a.Action {
			case "躲避":
				lines = append(lines, "刚才碰到狐狸，得赶快躲开！")
			case "休息":
				lines = append(lines, "我在"+place+"歇脚，等会儿再出发。")
			case "觅食":
				lines = append(lines, "我正在"+place+"找吃的。")
			case "进食", "捕食":
				lines = append(lines, "刚在"+place+"吃了点东西。")
			case "靠近同伴", "陪伴":
				lines = append(lines, "我想跟同伴多待一会儿。")
			default:
				lines = append(lines, "我在"+place+"，想再看看四周。")
			}
		}
		lines = append(lines, "现在是"+g.Season+"季，我在"+g.habitat(a.Pos)+"。这会儿的天气是"+g.Weather+"。")
	case "你记得哪些地方？":
		if h := a.Lesson; h != nil {
			line := h.Teacher + "教我认得" + location(h.Cell) + "。"
			if h.Visited {
				line += "我也在那里吃到过东西！"
			}
			lines = append(lines, line)
		}
		if g.Tick < a.DangerUntil {
			lines = append(lines, "在"+location(a.DangerCell)+"遇见过狐狸，我还记得。")
		}
		if a.RestSpot > 0 {
			lines = append(lines, "困了的时候，我会想念"+location(a.RestSpot-1)+"的睡窝。")
		}
		for _, p := range a.Forage {
			lines = append(lines, "我在"+location(p)+"找到过吃的，不知道现在还有没有。")
		}
		if len(lines) == 0 {
			lines = []string{"我还没找到常去的地方，陪我再走走吧。"}
		}
	case "你想念谁？":
		if a.Missed != "" && g.Tick < a.GriefUntil {
			return []string{"我有点想念" + a.Missed + "。", "我还记得和" + a.Missed + "在一起的时候。"}
		}
		var friends []string
		for name, n := range a.Friends {
			if n >= 5 {
				friends = append(friends, name)
			}
		}
		slices.Sort(friends)
		if len(friends) > 0 {
			lines = append(lines, "说起朋友，我想到了"+strings.Join(friends, "、")+"。")
		}
		if len(a.Parents) > 0 {
			lines = append(lines, "我的家人有"+strings.Join(a.Parents, "和")+"。")
		}
		if len(lines) == 0 {
			lines = []string{"还没有想起谁。我们在这里坐一会儿吧。"}
		}
	case "你还记得我吗？":
		switch {
		case a.Affinity >= 20:
			lines = []string{"我认得你的脚步声。等我忙完，会去找找你。", "当然啦，你喂过我呢！"}
		case a.Affinity > 0:
			lines = []string{"你曾经给过我吃的，让我再熟悉一下你吧。", "上次的食物是你送的吧？"}
		default:
			lines = []string{"我们先慢慢认识吧。", "让我先从远处看看你。"}
		}
	case "讲一件难忘的事吧。":
		if a.Memory != "" {
			lines = append(lines, a.Memory)
		}
		lines = append(lines, a.History...)
		if len(lines) == 0 {
			lines = append(lines, a.Diary...)
		}
		if len(lines) == 0 {
			lines = append(lines, "我的日记还是空白的。")
		}
	}
	return lines
}

func location(p int) string {
	return fmt.Sprintf("第 %d 列第 %d 行", p%Width+1, p/Width+1)
}
