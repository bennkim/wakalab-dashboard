# R57: 프롬프트 수정 (P07 authority + P02 인물비율 + platform)

## P1: P07 trust/authority 오분류 수정

### 문제
"팀장님한테 크게 혼났습니다" → trust/authority로 분류됨
팀장은 전문가/기관/인증이 아님. 스토리텔링의 일부.

### 수정 (core/pipeline/p07_product.py PROMPT_TEMPLATE)
trust 섹션에 추가 규칙:
```
주의: 내부 직원/팀장/동료의 반응은 trust가 아니다
- "팀장님한테 혼났습니다" → value/price (가격 관련 스토리)
- "직원가보다 싸다" → value/price
- 내부 인물의 반응이 가격/혜택 맥락이면 → value
- 내부 인물의 반응이 품질 맥락이면 → function 또는 composition
```

## P2: P02 인물 노출 비율 추가

### 현재
- human_presence: {has_face, type, face_exposure(full/partial/none)}
- face_exposure_pct 필드 없음

### 추가
P02 SCAN 프롬프트에 필드 추가:
```
human_presence: {
  has_face, type, face_exposure,
  face_exposure_pct: 영상 전체 중 인물 얼굴이 보이는 시간 비율 (0~100)
}
```
- core/schemas/pipeline.py의 ScanOutput에도 필드 추가
- core/pipeline/p12_build.py에서 recipe_json.meta에 매핑

## P3: 업로드 시 platform="upload" 강제

### 현재
- 사용자가 파일 직접 업로드해도 P02가 platform을 추측 (tiktok 등)

### 수정
- backend/app/worker.py에서 upload 경로로 들어온 job은:
  - P02 실행 후 scan_output.product.platform을 "upload"로 덮어쓰기
- 또는 backend/app/routes/analyze.py의 upload 엔드포인트에서 job 메타에 is_upload=True 플래그

## 완료 기준
- [ ] P07: 내부 직원 authority 오분류 방지 규칙 추가
- [ ] P02: face_exposure_pct 필드 추가
- [ ] 업로드 영상 platform=upload 강제
- [ ] 백엔드 문법 오류 없음 (python -m py_compile)
