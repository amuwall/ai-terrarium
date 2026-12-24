export CGO_ENABLED=1
.PHONY: build test frontend dev
build: frontend
	go build -tags 'frontend netgo osusergo sqlite_omit_load_extension nomsgpack' -ldflags '-linkmode external -extldflags -static' -o ai-terrarium ./cmd/app

test: frontend
	go test -race -tags frontend ./...

frontend/node_modules/.installed: frontend/package.json frontend/package-lock.json
	cd frontend && npm ci --no-fund --no-audit
	touch $@

frontend: frontend/node_modules/.installed
	cd frontend && npm run build

dev: frontend/node_modules/.installed
	cd frontend && npm run dev
