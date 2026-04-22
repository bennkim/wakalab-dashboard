#!/bin/bash
# review-report.sh — 3단계 검증 결과 종합 보고서 생성
# 독립 실행 가능.
# 사용법: bash scripts/review-report.sh [task.md] [stage1_pass] [stage2_pass] [stage3_pass]
# 인자 없으면 .harness/*-result.json 파일에서 결과를 읽음
set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$PROJECT_DIR"

# --- 인자 처리 ---
TASK_FILE="${1:-}"
STAGE1="${2:-}"
STAGE2="${3:-}"
STAGE3="${4:-}"

if [ -z "$TASK_FILE" ]; then
    TASK_FILE=$(ls -t "$PROJECT_DIR"/.harness/tasks/*.md 2>/dev/null | head -1)
fi

TASK_NAME="(없음)"
if [ -n "$TASK_FILE" ] && [ -f "$TASK_FILE" ]; then
    TASK_NAME=$(basename "$TASK_FILE" .md)
fi

# --- JSON 결과 파일에서 읽기 (인자 없을 때) ---
read_stage_result() {
    local file="$1"
    if [ -f "$PROJECT_DIR/.harness/${file}" ]; then
        local pass
        pass=$(grep -o '"pass":\s*\(true\|false\)' "$PROJECT_DIR/.harness/${file}" | head -1 | grep -o 'true\|false')
        echo "${pass:-unknown}"
    else
        echo "unknown"
    fi
}

if [ -z "$STAGE1" ]; then
    STAGE1=$(read_stage_result "check-acceptance-result.json")
fi
if [ -z "$STAGE2" ]; then
    STAGE2=$(read_stage_result "ai-review-result.json")
fi
if [ -z "$STAGE3" ]; then
    STAGE3=$(read_stage_result "ai-break-result.json")
fi

# --- 아이콘 매핑 ---
icon() {
    case "$1" in
        true)    echo "✅ 통과" ;;
        false)   echo "❌ 실패" ;;
        skip)    echo "⏭️  스킵" ;;
        *)       echo "❓ 미실행" ;;
    esac
}

# --- 상세 정보 추출 ---
acceptance_detail() {
    if [ -f "$PROJECT_DIR/.harness/check-acceptance-result.json" ]; then
        local total passed
        total=$(grep -o '"total":[0-9]*' "$PROJECT_DIR/.harness/check-acceptance-result.json" | grep -o '[0-9]*')
        passed=$(grep -o '"passed":[0-9]*' "$PROJECT_DIR/.harness/check-acceptance-result.json" | grep -o '[0-9]*')
        echo "(${passed:-0}/${total:-0})"
    fi
}

review_detail() {
    if [ -f "$PROJECT_DIR/.harness/ai-review-result.json" ]; then
        local summary
        summary=$(grep -o '"summary":"[^"]*"' "$PROJECT_DIR/.harness/ai-review-result.json" | head -1 | sed 's/"summary":"//;s/"$//')
        if [ -n "$summary" ]; then
            echo "($summary)"
        fi
    fi
}

break_detail() {
    if [ -f "$PROJECT_DIR/.harness/ai-break-result.json" ]; then
        local vuln
        vuln=$(grep -o '"vulnerabilities":[0-9]*' "$PROJECT_DIR/.harness/ai-break-result.json" | head -1 | grep -o '[0-9]*$')
        echo "(취약점 ${vuln:-0}건)"
    fi
}

# --- 전체 판정 ---
OVERALL="배포 가능"
OVERALL_ICON="✅"
if [ "$STAGE1" != "true" ] || [ "$STAGE2" != "true" ] || [ "$STAGE3" != "true" ]; then
    OVERALL="배포 불가 — 수정 후 재검증 필요"
    OVERALL_ICON="❌"
fi

# --- 보고서 출력 ---
REPORT="
═══════════════════════════════════════
  ${TASK_NAME} 검증 보고서
═══════════════════════════════════════
[1단계] 결정론적 검증: $(icon "$STAGE1") $(acceptance_detail)
[2단계] AI 적대적 리뷰: $(icon "$STAGE2") $(review_detail)
[3단계] 파괴 테스트:    $(icon "$STAGE3") $(break_detail)
═══════════════════════════════════════
→ ${OVERALL_ICON} ${OVERALL}
═══════════════════════════════════════
생성 시각: $(date '+%Y-%m-%d %H:%M:%S')
"

echo "$REPORT"

# 파일로도 저장
REPORT_FILE="$PROJECT_DIR/.harness/review-report-$(date '+%Y%m%d-%H%M%S').txt"
echo "$REPORT" > "$REPORT_FILE"
echo "📄 보고서 저장: $REPORT_FILE"
