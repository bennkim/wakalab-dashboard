# R105: 블록 번호 1-based 통일 + "에너지" → "영상 몰입도" 라벨 변경

## 변경 1: block_index 1-based 통일

### 백엔드: `core/pipeline/p13_evaluate.py`

P13 프롬프트(_LLM_PROMPT) 수정:
1. 프롬프트 상단 `## Your Task` 아래에 다음 규칙 추가:
   ```
   - block_index는 1부터 시작합니다 (1-based). 첫 번째 블록은 block_index: 1.
   - strengths, improvements 텍스트에서 블록을 언급할 때도 "블록 1", "블록 2"처럼 1-based로 씁니다.
   ```

2. 프롬프트 예시의 block_index 수정:
   - `"block_index": 0` → `"block_index": 1`
   - `"block_index": 1` → `"block_index": 2`

3. `_build_recipe_summary()` 함수에서 blocks 생성 시:
   현재 (line ~40 부근):
   ```python
   for i, block in enumerate(blocks):
   ```
   블록 데이터에 block_index를 추가하고 있다면 0-based → 1-based로 변경:
   ```python
   "block_index": i + 1,  # 1-based
   ```

4. response_schema에서 block_index 타입은 INTEGER로 유지 (변경 없음)

### 프론트엔드: `frontend/src/components/Report/tabs/TabCoaching.tsx`

line 72: `#{c.block_index + 1}` → `#{c.block_index}`
(이제 P13이 1-based로 반환하므로 +1 제거)

---

## 변경 2: "에너지" → "영상 몰입도"

### 프론트엔드 i18n 파일 3개

`frontend/src/locales/ko.json`:
- line 237: `"visualEnergy": "에너지"` → `"visualEnergy": "영상 몰입도"`
- line 285: `"energyMinimap": "에너지 미니맵"` → `"energyMinimap": "영상 몰입도 미니맵"`
- line 935: `"title": "에너지 미니맵"` → `"title": "영상 몰입도 미니맵"`

`frontend/src/locales/en.json`:
- line 237: `"visualEnergy": "Energy"` → `"visualEnergy": "Immersion"`
- line 285: `"energyMinimap": "Energy Minimap"` → `"energyMinimap": "Immersion Minimap"`

`frontend/src/locales/ja.json`:
- line 237: `"visualEnergy": "エネルギー"` → `"visualEnergy": "映像没入度"`
- line 285: `"energyMinimap": "エネルギーミニマップ"` → `"energyMinimap": "映像没入度ミニマップ"`

### 백엔드 P13 프롬프트
프롬프트 내 "어텐션" 용어는 그대로 유지 (내부 분석 용어). 프론트 표시만 변경.

---

## 완료 기준
- [ ] P13 프롬프트 예시가 block_index 1-based
- [ ] P13 프롬프트에 "1-based" 규칙 명시
- [ ] _build_recipe_summary의 block_index가 1-based
- [ ] TabCoaching.tsx에서 `+1` 제거
- [ ] ko/en/ja 3개 locale에서 에너지 → 영상 몰입도 변경
- [ ] pnpm build 성공
- [ ] Python syntax 검증 성공

## 주의사항
- P13 프롬프트의 블록 타입별 평가 관점 텍스트는 수정하지 말 것
- response_schema 구조 변경 금지
- EnergyMinimap 컴포넌트 내부 로직 변경 없음 (라벨만 i18n으로 변경됨)
