package world

import (
	"context"
	"errors"
	"strings"
)

type World struct {
	ID   int64  `json:"id"`
	Name string `json:"name"`
}
type Store interface {
	Load(context.Context, int64) (Game, error)
	ChallengeStates(context.Context) ([]ChallengeState, error)
	Save(context.Context, int64, Game) error
	CreateWithMode(context.Context, string, string) (World, error)
	Get(context.Context, int64) (World, error)
}

var ErrMissing = errors.New("world not found")
var ErrInvalid = errors.New("expected 1 to 64 characters")

type Service struct {
	Store
	Model *Model
}

func (s Service) Create(ctx context.Context, name string) (World, error) {
	return s.CreateWithMode(ctx, name, "")
}

func (s Service) CreateWithMode(ctx context.Context, name, mode string) (World, error) {
	if _, ok := modeByName(mode); !ok {
		return World{}, ErrAction
	}
	name = strings.TrimSpace(name)
	if len([]rune(name)) < 1 || len([]rune(name)) > 64 || strings.ContainsRune(name, 0) {
		return World{}, ErrInvalid
	}
	return s.Store.CreateWithMode(ctx, name, mode)
}
