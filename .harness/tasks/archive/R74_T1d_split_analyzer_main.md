# R74-T1d: analyzer/main.py 분리

## 대상
`analyzer/main.py` (973줄)

## 분리 구조
```
analyzer/
├── main.py                   → CLI 엔트리포인트 + 라우팅 (~300줄)
└── src/pipeline_runner.py    → 파이프라인 실행 로직 (~670줄)
```

## 작업 순서
1. `analyzer/main.py`를 읽고 CLI 진입점과 실행 로직 구분
2. `src/pipeline_runner.py`에 분배:
   - 파이프라인 실행 함수들
   - 결과 처리/저장 로직
3. `main.py`는 CLI 파싱 + pipeline_runner 호출만 남김

## 규칙
- `python -m analyzer.main` 또는 `python analyzer/main.py` 진입점 유지
- 기존 CLI 인터페이스 변경 없음
- 각 파일 최대 700줄 (main은 300줄 이내)
- 코드 동작 변경 없음

## 수용 기준
- [ ] `python analyzer/main.py --help` 정상 동작 (help가 있다면)
- [ ] 기존 호출 방식 유지
- [ ] git commit 하지 말 것
