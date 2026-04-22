#!/bin/bash
# ai-break.sh — AI 파괴 테스트 (엣지케이스 공격)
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

echo "💣 파괴 테스트 시작..."

# --- 변경된 파일 추출 ---
CHANGED_FILES=$(git diff --name-only HEAD~1 2>/dev/null || git diff --name-only --cached 2>/dev/null || echo "")

if [ -z "$CHANGED_FILES" ]; then
    echo "ℹ️  변경된 파일이 없습니다."
    RESULT='{"stage":"ai-break","pass":true,"vulnerabilities":0,"note":"변경 없음"}'
    echo "$RESULT" > "$PROJECT_DIR/.harness/ai-break-result.json"
    echo "$RESULT"
    exit 0
fi

# --- 변경된 코드 수집 ---
CODE_CONTENT=""
while IFS= read -r file; do
    if [ -f "$file" ]; then
        CODE_CONTENT="${CODE_CONTENT}
=== ${file} ===
$(cat "$file" | head -200)
"
    fi
done <<< "$CHANGED_FILES"

# --- 수용 기준의 파괴 테스트 섹션 추출 ---
BREAK_CRITERIA=""
if [ -n "$TASK_FILE" ] && [ -f "$TASK_FILE" ]; then
    BREAK_CRITERIA=$(sed -n '/^### 파괴 테스트/,/^##\|^###/p' "$TASK_FILE" | head -30)
    echo "  📄 태스크: $(basename "$TASK_FILE")"
fi

# --- AI 프롬프트 구성 ---
PROMPT="당신은 보안 전문가이자 QA 엔지니어입니다. 변경된 코드를 파괴하려고 시도하세요.

## 변경된 파일 목록
${CHANGED_FILES}

## 코드 내용
${CODE_CONTENT}

## 태스크 파괴 테스트 기준
${BREAK_CRITERIA}

## 검증 항목
1. API 엔드포인트가 있다면:
   - 빈 body, null 값, 초대형 페이로드(10MB+), 특수문자(', \", <script>)
   - 인증 없이 접근, 잘못된 Content-Type
2. 프론트엔드 컴포넌트가 있다면:
   - 빈 배열/null 데이터 렌더링 시 크래시 여부
   - 극단적 길이 문자열, XSS 페이로드
3. 데이터베이스 쿼리가 있다면:
   - SQL 인젝션 가능성, N+1 쿼리
4. 파일/환경 의존성:
   - 환경변수 미설정 시 동작, 파일 미존재 시 동작

## 출력 형식 (반드시 이 JSON만 출력)
{
  \"stage\": \"ai-break\",
  \"pass\": true/false,
  \"vulnerabilities\": 0,
  \"findings\": [
    {\"severity\": \"high/medium/low\", \"type\": \"...\", \"file\": \"...\", \"description\": \"...\", \"exploit\": \"...\"}
  ],
  \"summary\": \"한 줄 요약\"
}"

# --- AI 호출 ---
echo "  🧠 파괴 테스트 AI 호출 중..."

RESULT=""
if command -v claude >/dev/null 2>&1; then
    RESULT=$(echo "$PROMPT" | claude --permission-mode bypassPermissions --model claude-opus-4-0-20250514 --print 2>/dev/null || true)
fi

# --- 결과 처리 ---
if [ -z "$RESULT" ]; then
    echo "⚠️  AI 호출 실패. 수동 파괴 테스트를 권고합니다."
    RESULT='{"stage":"ai-break","pass":false,"vulnerabilities":0,"note":"AI 호출 실패 — 수동 테스트 필요","findings":[],"summary":"AI 호출 실패"}'
    echo "$RESULT" > "$PROJECT_DIR/.harness/ai-break-result.json"
    echo "$RESULT"
    exit 1
fi

# JSON 추출
JSON_RESULT=$(echo "$RESULT" | sed -n '/^{/,/^}/p' | head -50)
if [ -z "$JSON_RESULT" ]; then
    JSON_RESULT=$(echo "$RESULT" | sed -n '/```json/,/```/p' | sed '1d;$d')
fi
if [ -z "$JSON_RESULT" ]; then
    JSON_RESULT="$RESULT"
fi

echo "$JSON_RESULT" > "$PROJECT_DIR/.harness/ai-break-result.json"

# pass/fail 판정
PASS=$(echo "$JSON_RESULT" | grep -o '"pass":\s*\(true\|false\)' | head -1 | grep -o 'true\|false')
VULN_COUNT=$(echo "$JSON_RESULT" | grep -o '"vulnerabilities":\s*[0-9]*' | head -1 | grep -o '[0-9]*$')

if [ "$PASS" = "true" ]; then
    echo "✅ 파괴 테스트 통과 (취약점 ${VULN_COUNT:-0}건)"
else
    echo "❌ 파괴 테스트 실패 (취약점 ${VULN_COUNT:-?}건)"
    echo "$JSON_RESULT" | python3 -m json.tool 2>/dev/null || echo "$JSON_RESULT"
fi

echo "$JSON_RESULT"
[ "$PASS" = "true" ]
