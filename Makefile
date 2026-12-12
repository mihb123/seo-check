.DEFAULT_GOAL := help
.PHONY: help install setup link dev web build check lint typecheck audit deploy health ps logs

PROD_URL ?= https://seo-check.mihb.site
HEALTH_URL ?= $(PROD_URL)
UNIT ?= seo-check-web.service
PORT ?= 4321

help: ## Danh sách lệnh
	@awk 'BEGIN {FS = ":.*?## "} /^[a-zA-Z0-9_-]+:.*?## / {printf "  \033[36m%-12s\033[0m %s\n", $$1, $$2}' $(MAKEFILE_LIST)

install: ## Cài dependency (bật pnpm qua corepack nếu chưa có)
	@command -v pnpm >/dev/null 2>&1 || corepack enable pnpm
	pnpm install

link: ## Tạo lệnh seo-check trong ~/.local/bin
	@mkdir -p $(HOME)/.local/bin
	ln -sf $(CURDIR)/bin/seo-check.mjs $(HOME)/.local/bin/seo-check

setup: install build link ## Lần đầu: cài dependency + build web UI + tạo lệnh seo-check
	@echo "Xong. Chạy: seo-check (CLI) hoặc make dev (web)"

dev: ## Chạy dev: API :4320 tự reload + Vite http://localhost:5180
	pnpm dev

web: build ## Build rồi chạy web UI như production, không mở trình duyệt (PORT=4321)
	node bin/seo-check.mjs web --port=$(PORT) --no-open

build: ## Build web UI (dist/web)
	pnpm build

check: ## lint + typecheck + build (như CI, bước đã xanh thì bỏ qua; CHECK_FORCE=1 chạy lại)
	scripts/ship.sh check

lint: ## Chỉ chạy oxlint
	pnpm lint

typecheck: ## Chỉ chạy tsc
	pnpm typecheck

audit: ## Kiểm thử một site bằng code đang sửa, không lưu lịch sử: make audit URL=example.com ARGS="--max-pages=10"
	@test -n "$(URL)" || { echo 'thiếu URL=<site>'; exit 1; }
	node bin/seo-check.mjs "$(URL)" --no-save $(ARGS)

deploy: ## Deploy lại main qua GitHub Actions, chờ xong rồi kiểm health
	scripts/ship.sh deploy

health: ## Chờ tối đa 60s tới khi /api/rules trả 200 (mặc định production; HEALTH_URL=http://127.0.0.1:4321 cho local)
	@for i in $$(seq 1 60); do curl -fsS -o /dev/null "$(HEALTH_URL)/api/rules" 2>/dev/null && { echo "OK $(HEALTH_URL)"; exit 0; }; sleep 1; done; echo "health lỗi: $(HEALTH_URL)/api/rules"; exit 1

ps: ## Trạng thái service production (chạy trên máy chủ)
	@systemctl --user --no-pager status $(UNIT) | head -12

logs: ## Log service production (chạy trên máy chủ)
	journalctl --user -u $(UNIT) -n 100 --no-pager
