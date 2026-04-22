# R37: SEO/GEO 정비

## 태스크 1: BASE_URL 변경

**파일:** `frontend/src/components/SEOHead.tsx`

```typescript
const BASE_URL = 'https://wakalab.io';
```

## 태스크 2: OG 이미지 생성

**파일:** `frontend/public/og-image.png` (1200×630)

- 간결한 디자인: 흰 배경 + WakaLab 로고(FlaskConical 아이콘) + 태그라인
- 한국어/영어 혼용 가능하지만 심플하게
- Canvas나 SVG → PNG 변환으로 생성

**파일:** `frontend/public/favicon.svg`
- FlaskConical 아이콘 기반 SVG favicon
- index.html의 `<link rel="icon">` 업데이트

## 태스크 3: sitemap.xml 수정

**파일:** `frontend/public/sitemap.xml`

- BASE_URL → `https://wakalab.io`
- `/analyze` 경로 제거 (로그인 필요한 앱 내부 페이지)
- 남길 페이지: `/` (랜딩), `/contact`, `/demo`
- 각각 ko/en/ja 3벌 + x-default hreflang

## 태스크 4: robots.txt 수정

**파일:** `frontend/public/robots.txt`

```
User-agent: *
Allow: /
Disallow: /app/
Disallow: /ctrl-8k3x7/
Disallow: /dashboard

Sitemap: https://wakalab.io/sitemap.xml
```

## 태스크 5: index.html 기본 title 영문화

**파일:** `frontend/index.html`

```html
<title>WakaLab — Short-form Video Intelligence</title>
```

React Helmet이 페이지별로 덮어쓰므로 기본값만 영문으로.

## 태스크 6: DemoReportPage SEOHead 추가

**파일:** `frontend/src/pages/DemoReportPage.tsx`

- `import SEOHead from '../components/SEOHead';`
- 컴포넌트 최상단에 `<SEOHead page="demo" />` 추가

## 태스크 7: favicon 생성 + index.html 연결

**파일:** `frontend/public/favicon.svg`

FlaskConical 아이콘 기반 심플한 SVG:
```svg
<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#111827" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
  <path d="M10 2v7.527a2 2 0 0 1-.211.896L4.72 20.55a1 1 0 0 0 .9 1.45h12.76a1 1 0 0 0 .9-1.45l-5.069-10.127A2 2 0 0 1 14 9.527V2"/>
  <path d="M8.5 2h7"/>
  <path d="M7 16h10"/>
</svg>
```

**파일:** `frontend/index.html` — favicon link 변경:
```html
<link rel="icon" type="image/svg+xml" href="/favicon.svg" />
```

## 공통 규칙
- 빌드 에러 없이 `npm run build` 통과할 것
- 기존 기능에 영향 없도록 할 것
