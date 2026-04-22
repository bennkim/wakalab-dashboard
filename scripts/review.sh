#!/bin/bash
# review.sh — 3중 에이전트 자동 검증 파이프라인 오케스트레이터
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

TASK_NAME="(없음)"
if [ -n "$TASK_FILE" ] && [ -f "$TASK_FILE" ]; then
    TASK_NAME=$(basename "$TASK_FILE" .md)
fi

echo "═══════════════════════════════════════"
echo "  3중 에이전트 자동 검증 파이프라인"
echo "  태스크: $TASK_NAME"
echo "═══════════════════════════════════════"
echo ""

STAGE1_PASS=true
STAGE2_PASS=true
STAGE3_PASS=true

# ─── 1단계: 결정론적 검증 ─────────────────
echo "━━━ [1단계] 결정론적 검증 ━━━"
echo ""

echo "▶ validate.sh 실행..."
if bash "$SCRIPT_DIR/validate.sh"; then
    echo "  ✅ validate.sh 통과"
else
    echo "  ❌ validate.sh 실패"
    STAGE1_PASS=false
fi

echo ""
echo "▶ check-acceptance.sh 실행..."
if bash "$SCRIPT_DIR/check-acceptance.sh" "$TASK_FILE"; then
    echo "  ✅ check-acceptance.sh 통과"
else
    echo "  ❌ check-acceptance.sh 실패"
    STAGE1_PASS=false
fi

if [ "$STAGE1_PASS" = "false" ]; then
    echo ""
    echo "❌ 1단계 실패 — 결정론적 검증을 먼저 통과해야 합니다."
    echo "   코딩 에이전트에게 수정 지시 후 재실행하세요."
    # 보고서는 중간 실패여도 생성
    STAGE2_PASS="skip"
    STAGE3_PASS="skip"
    bash "$SCRIPT_DIR/review-report.sh" "$TASK_FILE" "$STAGE1_PASS" "$STAGE2_PASS" "$STAGE3_PASS"
    exit 1
fi

echo ""

# ─── 2단계: AI 적대적 리뷰 ────────────────
echo "━━━ [2단계] AI 적대적 리뷰 ━━━"
echo ""

if bash "$SCRIPT_DIR/ai-review.sh" "$TASK_FILE"; then
    echo "  ✅ AI 적대적 리뷰 통과"
else
    echo "  ❌ AI 적대적 리뷰 실패"
    STAGE2_PASS=false
fi

echo ""

# ─── 3단계: 파괴 테스트 ───────────────────
echo "━━━ [3단계] 파괴 테스트 ━━━"
echo ""

if bash "$SCRIPT_DIR/ai-break.sh" "$TASK_FILE"; then
    echo "  ✅ 파괴 테스트 통과"
else
    echo "  ❌ 파괴 테스트 실패"
    STAGE3_PASS=false
fi

echo ""

# ─── 종합 보고서 ──────────────────────────
bash "$SCRIPT_DIR/review-report.sh" "$TASK_FILE" "$STAGE1_PASS" "$STAGE2_PASS" "$STAGE3_PASS"

# 전체 결과
if [ "$STAGE1_PASS" = "true" ] && [ "$STAGE2_PASS" = "true" ] && [ "$STAGE3_PASS" = "true" ]; then
    exit 0
else
    exit 1
fi
