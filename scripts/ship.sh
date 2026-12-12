#!/usr/bin/env bash
set -euo pipefail

site=${SITE_URL:-https://seo-check.mihb.site}
site=${site%/}

usage() {
  cat <<'TXT'
Quy trình mỗi yêu cầu: branch mới -> làm + check -> commit phần của mình -> PR -> merge main -> deploy.
  scripts/ship.sh new <branch>                          tạo branch từ origin/main; đang ở branch khác main thì làm tiếp trên đó
  scripts/ship.sh check                                 lint + typecheck + build (scripts/check.sh, bước đã xanh thì bỏ qua)
  scripts/ship.sh pr "<title>" [labels] [body] [file…]  commit đúng các file đưa vào (không đưa = phần đã git add), push, tạo PR
  scripts/ship.sh merge                                 chờ CI, squash merge PR của branch, rồi chờ workflow deploy
  scripts/ship.sh deploy                                chạy lại workflow deploy.yml cho main, chờ xong, kiểm $SITE_URL/api/rules
  scripts/ship.sh issue "<title>" <labels> "<body>"     tạo issue khi phát hiện lỗi
TXT
}

die() { echo "ship: $*" >&2; exit 1; }

cmd_new() {
  local br=${1:?branch} cur; cur=$(git branch --show-current)
  if [ -n "$cur" ] && [ "$cur" != main ]; then echo "ship: đang ở $cur, làm tiếp trên branch này"; return; fi
  git fetch -q origin main
  git switch -q --no-track -c "$br" origin/main
  echo "$br"
}

cmd_check() { bash "$(dirname "$0")/check.sh" lint typecheck build; }

cmd_pr() {
  local title=${1:?title} labels=${2:-} body=${3:-}
  shift $(( $# < 3 ? $# : 3 ))
  local br; br=$(git branch --show-current)
  [ "$br" = main ] && die "đang ở main, hãy dùng: ship.sh new <branch>"
  if [ $# -gt 0 ]; then
    git add -- "$@"
    git diff --cached --quiet -- "$@" || git commit -q -m "$title" -m "$body" -- "$@"
  else
    git diff --cached --quiet || git commit -q -m "$title" -m "$body"
  fi
  git fetch -q origin main
  git merge -q --no-edit origin/main || die "merge origin/main lỗi, xử lý conflict rồi chạy lại"
  git diff --quiet origin/main HEAD && die "branch không có thay đổi nào so với origin/main"
  git push -q -u origin "$br"
  local args=(--title "$title" --body "${body:-$title}" --base main --head "$br")
  [ -n "$labels" ] && args+=(--label "$labels")
  [ "$(gh pr view "$br" --json state -q .state 2>/dev/null)" = OPEN ] || gh pr create "${args[@]}"
  gh pr view "$br" --json url -q .url
}

cmd_merge() {
  local br sha; br=$(git branch --show-current)
  [ "$br" = main ] && die "đang ở main, không có PR để merge"
  for _ in $(seq 30); do gh pr checks "$br" >/dev/null 2>&1 && break; [ "$(gh pr checks "$br" 2>&1 | grep -c "no checks")" = 0 ] && break; sleep 10; done
  gh pr checks "$br" --watch --fail-fast || die "CI đỏ, sửa rồi chạy lại"
  [ "$(gh pr checks "$br" --json bucket -q '[.[] | select(.bucket != "pass" and .bucket != "skipping")] | length')" = 0 ] || die "CI chưa xanh hết (có check bị huỷ), chạy lại CI rồi merge"
  gh pr merge "$br" --squash --delete-branch=false
  sha=$(gh pr view "$br" --json mergeCommit -q .mergeCommit.oid)
  git push -q origin --delete "$br" 2>/dev/null || true
  git fetch -q origin main
  if [ -z "$(git status --porcelain)" ]; then
    git switch -q main && git merge -q --ff-only origin/main && git branch -q -D "$br" || true
  else
    git merge -q --no-edit origin/main || { git merge --abort 2>/dev/null; echo "ship: chưa merge được origin/main vào $br (có thay đổi dở), ship sau sẽ merge"; }
  fi
  echo "merged $br"
  if git diff --name-only "$sha^" "$sha" | grep -qv '\.md$'; then
    wait_deploy "$sha" push
  else
    echo "ship: chỉ đổi file .md, workflow deploy không chạy"
  fi
}

wait_deploy() {
  local sha=$1 event=$2 since=${3:-2000-01-01T00:00:00Z} id=""
  for _ in $(seq 30); do
    id=$(gh run list --workflow deploy.yml --commit "$sha" --event "$event" --created ">=$since" -L 1 --json databaseId -q '.[0].databaseId // empty')
    [ -n "$id" ] && break
    sleep 3
  done
  [ -n "$id" ] || die "không thấy lượt deploy nào cho ${sha:0:7}, xem: gh run list --workflow deploy.yml"
  gh run watch "$id" --exit-status --interval 5 >/dev/null || die "deploy đỏ, xem: gh run view $id --log-failed"
  for _ in $(seq 30); do curl -fsS -o /dev/null "$site/api/rules" 2>/dev/null && { echo "deployed ${sha:0:7} → $site"; return; }; sleep 2; done
  die "health lỗi: $site/api/rules"
}

cmd_deploy() {
  local since sha
  git fetch -q origin main
  sha=$(git rev-parse origin/main)
  since=$(date -u -d '-10 seconds' +%FT%TZ)
  gh workflow run deploy.yml --ref main
  wait_deploy "$sha" workflow_dispatch "$since"
}

cmd_issue() {
  gh issue create --title "${1:?title}" --label "${2:?labels}" --body "${3:?body}"
}

case "${1:-}" in
  new) shift; cmd_new "$@" ;;
  check) cmd_check ;;
  pr) shift; cmd_pr "$@" ;;
  merge) cmd_merge ;;
  deploy) cmd_deploy ;;
  issue) shift; cmd_issue "$@" ;;
  *) usage; exit 1 ;;
esac
