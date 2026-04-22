# R35-B: 랜딩 페이지 i18n 적용

> 상태: Plan → 주인님 검토 대기
> 생성일: 2026-03-15

## 목적
랜딩 페이지 전체 한국어 하드코딩 → t() 변환. 언어 전환 시 즉시 반영.

## 현재 문제
로케일 파일에 키가 이미 있지만(hero 7키, features 10키, cta 5키, demo 9키, workflow 3키 등) 랜딩 컴포넌트에서 `t()` 호출 안 함.

## 대상 파일 (11개)

| 파일 | 현재 t() | 하드코딩 | 작업 |
|------|---------|---------|------|
| FeaturesSection.tsx | 0 | features 배열 전체 | t() 전환 |
| WorkflowSection.tsx | 0 | 전체 | t() 전환 |
| CTASection.tsx | 0 | 전체 | t() 전환 |
| ProblemSection.tsx | 0 | 전체 | t() 전환 |
| EnterpriseSection.tsx | 0 | 11곳 | t() 전환 |
| PricingSection.tsx | 부분 | 6곳 잔여 | 잔여분 t() |
| SocialProofSection.tsx | 부분 | 2곳 잔여 | 잔여분 t() |
| ContactSection.tsx | 부분 | 3곳 잔여 | 잔여분 t() |
| DemoSection.tsx | 부분 | 1곳 잔여 | 잔여분 t() |
| HeroSection.tsx | 부분(?) | 확인 필요 | 점검 |
| UrlInput.tsx | 부분(?) | 확인 필요 | 점검 |

## 로케일 현황
- ko.json에 hero/features/cta/demo/workflow 키 이미 존재
- 부족한 키: problem, enterprise, pricing 잔여, socialProof 잔여, contact 잔여
- en.json/ja.json 동기화 필요

## 완료 기준
- [ ] 랜딩 11개 컴포넌트 한국어 하드코딩 0개
- [ ] ko/en/ja 로케일 동기화
- [ ] 언어 전환 시 랜딩 전체 즉시 반영
- [ ] `npm run build` 통과
