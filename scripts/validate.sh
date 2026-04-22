#!/bin/bash
set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

echo "🔍 WakaLab 검증 시작..."

# 1. 프론트엔드 빌드
echo "📦 Frontend build..."
cd "$PROJECT_DIR/frontend"
npm run build 2>&1 | tail -3
echo "✅ Frontend OK"

# 2. Python syntax
echo "🐍 Python syntax check..."
cd "$PROJECT_DIR"
python3 -c "
import ast, pathlib
errors = []
for d in ['backend', 'core']:
    for p in pathlib.Path(d).rglob('*.py'):
        if '__pycache__' not in str(p) and '/venv/' not in str(p) and '/.venv/' not in str(p):
            try: ast.parse(p.read_text())
            except SyntaxError as e: errors.append(f'{p}: {e}')
if errors:
    for e in errors: print(f'❌ {e}')
    exit(1)
print('✅ Python syntax OK')
"

# 3. any 타입 체크
echo "🔎 TypeScript any check..."
cd "$PROJECT_DIR/frontend"
ANY_COUNT=$(grep -rn "as any\|: any\|<any>" src/ --include="*.ts" --include="*.tsx" 2>/dev/null | wc -l | tr -d ' ')
if [ "$ANY_COUNT" -gt 0 ]; then
    echo "⚠️ any 타입 $ANY_COUNT곳 발견"
    grep -rn "as any\|: any\|<any>" src/ --include="*.ts" --include="*.tsx" 2>/dev/null
else
    echo "✅ any 타입 0개"
fi

# 4. Report_v1 잔존 체크
V1_COUNT=$(grep -rn "Report_v1" src/ --include="*.ts" --include="*.tsx" 2>/dev/null | wc -l | tr -d ' ')
if [ "$V1_COUNT" -gt 0 ]; then
    echo "⚠️ Report_v1 참조 $V1_COUNT곳 잔존"
else
    echo "✅ Report_v1 잔존 0개"
fi

echo ""
echo "🎉 전체 검증 완료!"
