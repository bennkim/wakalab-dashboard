#!/bin/bash
# ai-review.sh — AI 적대적 리뷰 (claude CLI 사용)
# 독립 실행 가능. 인자: task.md 경로 (기본: 가장 최근 .harness/tasks/*.md)
set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$PROJECT_DIR"

# --- task.md 결정 ---
TASK_FILE="${1:-}"
if [ -z "$TASK_FILE" ]; then
    TASK_FILE=$(ls -t "$PROJECT_DIR"/.harness/tasks/*.md 2>/dev/null | head -1)
fi
if [ -z "$TASK_FILE" ] || [ ! -f "$TASK_FILE" ]; then
    echo "⚠️  task.md 파일을 찾을 수 없습니다."
    echo '{"stage":"ai-review","pass":true,"note":"task.md 없음, 스킵"}'
    exit 0
fi

echo "🤖 AI 적대적 리뷰 시작..."
echo "  📄 태스크: $(basename "$TASK_FILE")"

# --- diff 추출 ---
DIFF=$(git diff HEAD~1 2>/dev/null || git diff --cached 2>/dev/null || echo "No diff available")
CHANGED_FILES=$(git diff --name-only HEAD~1 2>/dev/null || git diff --name-only --cached 2>/dev/null || echo "")

if [ -z "$CHANGED_FILES" ] && [ "$DIFF" = "No diff available" ]; then
    echo "ℹ️  변경된 파일이 없습니다."
    RESULT='{"stage":"ai-review","pass":true,"note":"변경 없음"}'
    echo "$RESULT" > "$PROJECT_DIR/.harness/ai-review-result.json"
    echo "$RESULT"
    exit 0
fi

# --- 수용 기준 추출 ---
ACCEPTANCE=$(sed -n '/^## 수용 기준/,/^## [^수]/p' "$TASK_FILE" | head -100)

# --- AI 프롬프트 구성 ---
PROMPT="당신은 시니어 코드 리뷰어입니다. 코딩 에이전트의 결과물을 적대적으로 검증하세요.

## 수용 기준
${ACCEPTANCE}

## 변경된 파일
${CHANGED_FILES}

## Diff
${DIFF}

## 검증 항목
1. 수용 기준 각 항목별 pass/fail 판정 (근거 포함)
2. 보안 취약점 (하드코딩된 시크릿, 인젝션, XSS 등)
3. 하드코딩된 값 (URL, 키, 매직넘버)
4. 기존 코드와의 호환성 깨짐 여부
5. 에러 핸들링 누락

## 출력 형식 (반드시 이 JSON만 출력)
{
  \"stage\": \"ai-review\",
  \"pass\": true/false,
  \"criteria_results\": [
    {\"criterion\": \"...\", \"status\": \"pass/fail\", \"reason\": \"...\"}
  ],
  \"security_issues\": [],
  \"hardcoded_values\": [],
  \"compatibility_issues\": [],
  \"summary\": \"한 줄 요약\"
}"

# --- AI 호출 ---
echo "  🧠 AI 리뷰 호출 중..."

RESULT=""
if command -v claude >/dev/null 2>&1; then
    RESULT=$(echo "$PROMPT" | claude --permission-mode bypassPermissions --model claude-opus-4-0-20250514 --print 2>/dev/null || true)
fi

# --- 결과 처리 ---
if [ -z "$RESULT" ]; then
    echo "⚠️  AI 호출 실패. 수동 리뷰를 권고합니다."
    RESULT='{"stage":"ai-review","pass":false,"note":"AI 호출 실패 — 수동 리뷰 필요","criteria_results":[],"security_issues":[],"summary":"AI 호출 실패"}'
    echo "$RESULT" > "$PROJECT_DIR/.harness/ai-review-result.json"
    echo "$RESULT"
    exit 1
fi

# JSON 추출 (AI 응답에 마크다운 래핑이 있을 수 있음)
JSON_RESULT=$(echo "$RESULT" | sed -n '/^{/,/^}/p' | head -50)
if [ -z "$JSON_RESULT" ]; then
    # ```json ... ``` 블록에서 추출 시도
    JSON_RESULT=$(echo "$RESULT" | sed -n '/```json/,/```/p' | sed '1d;$d')
fi
if [ -z "$JSON_RESULT" ]; then
    # 전체 응답을 그대로 사용
    JSON_RESULT="$RESULT"
fi

echo "$JSON_RESULT" > "$PROJECT_DIR/.harness/ai-review-result.json"

# pass/fail 판정
PASS=$(echo "$JSON_RESULT" | grep -o '"pass":\s*\(true\|false\)' | head -1 | grep -o 'true\|false')
if [ "$PASS" = "true" ]; then
    echo "✅ AI 적대적 리뷰 통과"
else
    echo "❌ AI 적대적 리뷰 실패"
    echo "$JSON_RESULT" | python3 -m json.tool 2>/dev/null || echo "$JSON_RESULT"
fi

echo "$JSON_RESULT"
[ "$PASS" = "true" ]
