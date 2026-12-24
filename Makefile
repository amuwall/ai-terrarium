export CGO_ENABLED=1
.PHONY: build test
build:
	go build -tags 'netgo osusergo sqlite_omit_load_extension nomsgpack' -ldflags '-linkmode external -extldflags -static' -o ai-terrarium ./cmd/app
test:
	go test -race ./...
