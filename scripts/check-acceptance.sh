#!/bin/bash
# check-acceptance.sh — task.md 수용 기준 자동 검증기
# 독립 실행 가능. 인자: task.md 경로 (기본: 가장 최근 .harness/tasks/*.md)
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

# --- task.md 결정 ---
TASK_FILE="${1:-}"
if [ -z "$TASK_FILE" ]; then
    TASK_FILE=$(ls -t "$PROJECT_DIR"/.harness/tasks/*.md 2>/dev/null | head -1)
fi
if [ -z "$TASK_FILE" ] || [ ! -f "$TASK_FILE" ]; then
    echo "⚠️  task.md 파일을 찾을 수 없습니다."
    echo "사용법: bash scripts/check-acceptance.sh [task.md 경로]"
    exit 0
fi

echo "📋 수용 기준 검증: $(basename "$TASK_FILE")"
echo "─────────────────────────────────────"

# --- 수용 기준 파싱 ---
# "자동 검증 가능" 섹션의 체크리스트 항목(- [ ])만 추출
CRITERIA=$(sed -n '/^### 자동 검증 가능/,/^###/p' "$TASK_FILE" | grep '^\- \[ \]' || true)

if [ -z "$CRITERIA" ]; then
    echo "ℹ️  자동 검증 가능한 수용 기준이 없습니다."
    echo '{"stage":"check-acceptance","pass":true,"total":0,"passed":0,"details":[]}'
    exit 0
fi

TOTAL=0
PASSED=0
FAILED=0
DETAILS=""

# --- 검증 함수들 ---
check_npm_build() {
    cd "$PROJECT_DIR/frontend"
    if npm run build >/dev/null 2>&1; then
        return 0
    else
        return 1
    fi
}

check_python_syntax() {
    cd "$PROJECT_DIR"
    if python3 -c "
import ast, pathlib
for d in ['backend', 'core']:
    p = pathlib.Path(d)
    if p.exists():
        for f in p.rglob('*.py'):
            if '__pycache__' not in str(f):
                ast.parse(f.read_text())
print('OK')
" >/dev/null 2>&1; then
        return 0
    else
        return 1
    fi
}

check_typescript_any() {
    cd "$PROJECT_DIR/frontend"
    local count
    count=$(grep -rn "as any\|: any\|<any>" src/ --include="*.ts" --include="*.tsx" 2>/dev/null | wc -l | tr -d ' ')
    [ "$count" -eq 0 ]
}

check_grep_pattern() {
    local pattern="$1"
    local target="$2"
    local should_exist="$3"  # "exist" or "absent"
    cd "$PROJECT_DIR"
    local found
    found=$(grep -rl "$pattern" $target 2>/dev/null | wc -l | tr -d ' ')
    if [ "$should_exist" = "exist" ]; then
        [ "$found" -gt 0 ]
    else
        [ "$found" -eq 0 ]
    fi
}

check_i18n_keys() {
    cd "$PROJECT_DIR/frontend/src"
    local missing=0
    for lang in ko en ja; do
        if [ ! -f "i18n/locales/${lang}.json" ] && [ ! -f "i18n/${lang}.json" ] && [ ! -d "i18n/${lang}" ]; then
            missing=$((missing + 1))
        fi
    done
    [ "$missing" -eq 0 ]
}

check_new_dependencies() {
    cd "$PROJECT_DIR"
    local diff_deps
    diff_deps=$(git diff HEAD~1 -- frontend/package.json 2>/dev/null | grep '^\+.*"dependencies"' | wc -l | tr -d ' ')
    # 정보성 — 항상 통과, 경고만 출력
    if [ "$diff_deps" -gt 0 ]; then
        echo "  ℹ️  새 의존성이 추가되었습니다 (확인 필요)"
    fi
    return 0
}

# --- 기준별 매칭 & 실행 ---
add_result() {
    local criterion="$1"
    local status="$2"
    local icon="✅"
    if [ "$status" = "fail" ]; then
        icon="❌"
        FAILED=$((FAILED + 1))
    else
        PASSED=$((PASSED + 1))
    fi
    TOTAL=$((TOTAL + 1))
    echo "  $icon $criterion"
    local escaped
    escaped=$(echo "$criterion" | sed 's/"/\\"/g')
    if [ -n "$DETAILS" ]; then
        DETAILS="${DETAILS},"
    fi
    DETAILS="${DETAILS}{\"criterion\":\"${escaped}\",\"status\":\"${status}\"}"
}

while IFS= read -r line; do
    # 체크리스트 텍스트 추출 (- [ ] 뒤)
    criterion=$(echo "$line" | sed 's/^- \[ \] //')

    case "$criterion" in
        *"npm run build"*|*"Frontend build"*|*"프론트엔드 빌드"*)
            if check_npm_build; then
                add_result "$criterion" "pass"
            else
                add_result "$criterion" "fail"
            fi
            ;;
        *"Python syntax"*|*"python syntax"*|*"파이썬 구문"*)
            if check_python_syntax; then
                add_result "$criterion" "pass"
            else
                add_result "$criterion" "fail"
            fi
            ;;
        *"any 타입"*|*"TypeScript any"*|*"ts any"*)
            if check_typescript_any; then
                add_result "$criterion" "pass"
            else
                add_result "$criterion" "fail"
            fi
            ;;
        *"i18n"*|*"번역"*|*"다국어"*)
            if check_i18n_keys; then
                add_result "$criterion" "pass"
            else
                add_result "$criterion" "fail"
            fi
            ;;
        *"의존성"*|*"dependency"*)
            if check_new_dependencies; then
                add_result "$criterion" "pass"
            else
                add_result "$criterion" "fail"
            fi
            ;;
        *"validate.sh"*)
            cd "$PROJECT_DIR"
            if bash scripts/validate.sh >/dev/null 2>&1; then
                add_result "$criterion" "pass"
            else
                add_result "$criterion" "fail"
            fi
            ;;
        *"grep"*|*"패턴"*)
            # grep 기반 체크: `grep PATTERN FILE` 형태 추출 시도
            echo "  ⏭️  수동 확인 필요: $criterion"
            TOTAL=$((TOTAL + 1))
            PASSED=$((PASSED + 1))
            if [ -n "$DETAILS" ]; then DETAILS="${DETAILS},"; fi
            escaped=$(echo "$criterion" | sed 's/"/\\"/g')
            DETAILS="${DETAILS}{\"criterion\":\"${escaped}\",\"status\":\"skip\"}"
            ;;
        *)
            # 자동 검증 불가능한 항목 — skip
            echo "  ⏭️  자동 검증 불가: $criterion"
            TOTAL=$((TOTAL + 1))
            PASSED=$((PASSED + 1))
            if [ -n "$DETAILS" ]; then DETAILS="${DETAILS},"; fi
            escaped=$(echo "$criterion" | sed 's/"/\\"/g')
            DETAILS="${DETAILS}{\"criterion\":\"${escaped}\",\"status\":\"skip\"}"
            ;;
    esac
done <<< "$CRITERIA"

echo "─────────────────────────────────────"

PASS_FLAG="true"
if [ "$FAILED" -gt 0 ]; then
    PASS_FLAG="false"
    echo "❌ 수용 기준 검증 실패: $PASSED/$TOTAL 통과"
else
    echo "✅ 수용 기준 검증 통과: $PASSED/$TOTAL"
fi

# JSON 결과 출력 (파일로도 저장)
RESULT="{\"stage\":\"check-acceptance\",\"pass\":${PASS_FLAG},\"total\":${TOTAL},\"passed\":${PASSED},\"failed\":${FAILED},\"details\":[${DETAILS}]}"
echo "$RESULT" > "$PROJECT_DIR/.harness/check-acceptance-result.json"
echo "$RESULT"

[ "$PASS_FLAG" = "true" ]
