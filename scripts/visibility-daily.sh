#!/bin/bash
# 검색 제외 하루 검토 — 하루 한 번 도는 틀(launchd 가 부른다).
#
# 전용 사본에서 origin/master 를 받아 검토를 적용하고, 바뀐 것이 있으면 작은 PR 을 열어 합친다.
# 숨길지 말지의 판단·멈춤선은 전부 scripts/visibility-review.mjs 안에 있다 — 이 파일은 나르기만 한다.
# 사이트 반영은 다음 발행 배포 때 된다(이 틀은 배포하지 않는다).
# 멈추기: visibility/control.json 의 paused 를 true 로. 근거: wiki/decisions/0008 3라운드.
set -euo pipefail

CLONE="${VISIBILITY_CLONE:-$HOME/modooilbo-visibility}"
export PATH="$HOME/.local/bin:/usr/bin:/bin:/usr/local/bin:/opt/homebrew/bin"
export WRANGLER_BIN="${WRANGLER_BIN:-$HOME/aiagent/platforms/modooilbo/node_modules/.bin/wrangler}"
TODAY="$(TZ=Asia/Seoul date +%Y-%m-%d)"
BRANCH="visibility/$TODAY"

cd "$CLONE"
git fetch --quiet origin master
git checkout --quiet -B "$BRANCH" origin/master

if [ -f "visibility/reports/$TODAY.md" ]; then
  echo "$TODAY 이미 검토함 — 건너뜀"
  exit 0
fi

node scripts/visibility-review.mjs --apply

git add visibility
if git diff --cached --quiet; then
  echo "$TODAY 바뀐 것 없음"
  exit 0
fi

HIDDEN="$(node -e 'console.log(Object.keys(require("./visibility/noindex.json").slugs).length)')"
git commit --quiet -m "chore(visibility): $TODAY 하루 검토 — 검색 제외 누적 ${HIDDEN}편"
git push --quiet origin "$BRANCH"
gh pr create --base master --head "$BRANCH" \
  --title "chore(visibility): $TODAY 하루 검토 — 검색 제외 누적 ${HIDDEN}편" \
  --body "하루 검토 자동 실행. 기록: visibility/reports/$TODAY.md · 되돌리기: visibility/noindex.json 에서 줄 삭제 · 멈추기: visibility/control.json paused=true"
gh pr merge "$BRANCH" --squash --delete-branch
echo "$TODAY 합침 — 검색 제외 누적 ${HIDDEN}편"
