# R110: 처음 3초 프레임 추출 3fps

## 목표
훅 구간(처음 3초)의 분석 정밀도를 높이기 위해 처음 3초는 3fps, 나머지는 기존 1fps로 추출.
빠른 장면 전환 영상에서 인물/텍스트/비주얼을 놓치는 문제 해결.

## 파일
`core/pipeline/p03_extract.py`

## 현재 동작
`_extract_and_analyze()` 함수:
- `frame_interval = int(round(video_fps / fps))` 로 고정 간격 추출
- fps=1이면 30fps 영상에서 매 30프레임마다 1장 → 1초에 1장
- 처음 3초 동안 3장만 추출 → 빠른 전환 놓침

## 변경 내용

### `_extract_and_analyze()` 수정

기존:
```python
frame_interval = int(round(video_fps / fps))
...
while True:
    ...
    if frame_idx % frame_interval == 0:
        timestamp = round(frame_idx / video_fps, 1)
```

변경:
```python
HOOK_DURATION = 3.0   # 처음 3초
HOOK_FPS = 3          # 훅 구간 fps

hook_interval = max(1, int(round(video_fps / HOOK_FPS)))
normal_interval = max(1, int(round(video_fps / fps)))

...
while True:
    ...
    current_time = frame_idx / video_fps
    interval = hook_interval if current_time < HOOK_DURATION else normal_interval
    
    if frame_idx % interval == 0:
        timestamp = round(frame_idx / video_fps, 2)  # 3fps면 소수점 2자리 필요
```

### 주의사항
- timestamp 소수점: 1fps일 때 0.0, 1.0, 2.0 → 3fps일 때 0.0, 0.33, 0.67, 1.0, 1.33, ...
  - `round(frame_idx / video_fps, 2)` 로 변경 (기존 1자리 → 2자리)
- JPEG 파일명: `frame_{timestamp:.2f}.jpg` 로 변경 (기존 1f → 2f)
- P04(classify)가 frames 디렉토리의 JPEG를 읽으므로, 파일명 포맷 변경이 P04에 영향 있는지 확인 필요

### P04 영향 확인
```python
# orchestrator.py에서 P04 호출:
p04_classify.run(frames_dir, timestamps, ...)
```
- timestamps는 P03에서 추출한 float 리스트 → 2자리로 바뀌어도 문제 없음
- P04가 frames_dir에서 파일을 직접 읽는 경우 파일명 포맷 확인 필요

### 로그 메시지 변경
기존: `Extracting frames: video_fps=%.1f, target_fps=%d, interval=%d, total=%d`
변경: `Extracting frames: video_fps=%.1f, hook_fps=%d(%.1fs), normal_fps=%d, total=%d`

### P04 파일명 포맷 수정 필요
`core/pipeline/p04_classify.py` line 242:
```python
# 변경 전
filename = f"frame_{ts:.1f}.jpg"
# 변경 후  
filename = f"frame_{ts:.2f}.jpg"
```

## 영향 범위
- 프레임 수 증가: 처음 3초에서 3장→9장 (6장 증가)
- P04 비용: 6장분의 Gemini API 추가 (~$0.001 미만)
- 에너지 커브: 처음 3초 해상도 3배 증가 → 훅 구간 분석 정밀도 향상
- 다른 파이프라인 변경 없음

## 완료 기준
- [ ] 처음 3초에서 3fps로 프레임 추출됨
- [ ] 3초 이후는 기존 1fps 유지
- [ ] 파일명 충돌 없음 (frame_0.00.jpg, frame_0.33.jpg, ...)
- [ ] P04가 증가된 프레임을 정상 처리
- [ ] Python syntax 검증 성공
- [ ] 기존 테스트/파이프라인 깨지지 않음

## 주의사항
- run() 함수의 인터페이스(파라미터, 반환값) 변경 없음
- PipelineConfig.fps는 그대로 유지 (hook fps는 상수로 내부 처리)
- _detect_scenes()는 변경 없음 (PySceneDetect는 자체 프레임 처리)
