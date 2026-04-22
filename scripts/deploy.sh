#!/bin/bash
set -e

VERSION=${1:?"Usage: deploy.sh <version_number>"}
PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"

echo "🚀 WakaLab 배포 시작 (v$VERSION)..."

# 1. 검증 먼저
echo "🔍 검증 실행..."
bash "$(dirname "$0")/validate.sh"

# 2. 프론트엔드 배포
# ⚠️ app.wakalab.io = wakalab-app 프로젝트 (wakain 아님!)
CF_PAGES_PROJECT="wakalab-app"
echo "📦 Frontend → Cloudflare Pages ($CF_PAGES_PROJECT)..."
cd "$PROJECT_DIR/frontend"
npx wrangler pages deploy dist --project-name "$CF_PAGES_PROJECT" --branch main 2>&1 | tail -3

# 3. 백엔드 빌드
echo "🏗️ Backend build (v$VERSION)..."
cd "$PROJECT_DIR"
gcloud builds submit \
  --tag "asia-northeast3-docker.pkg.dev/bridge-487513/wakain/wakain-api:v$VERSION" \
  --project bridge-487513 --region asia-northeast3 2>&1 | tail -5

# 4. 백엔드 배포
echo "☁️ Backend → Cloud Run..."
gcloud run deploy wakain-api \
  --image "asia-northeast3-docker.pkg.dev/bridge-487513/wakain/wakain-api:v$VERSION" \
  --region asia-northeast3 --project bridge-487513 \
  --allow-unauthenticated --memory 2Gi --cpu 1 --concurrency 4 --timeout 600 \
  --min-instances 0 --max-instances 3 2>&1 | tail -3

echo ""
echo "🎉 배포 완료! v$VERSION"
