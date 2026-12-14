# 브라우저 툴킷 — 이미지·텍스트 변환 도구 4종

서버 없이 브라우저 안에서만 동작하는 정적 웹앱입니다. 이미지 변환(Canvas), JSON↔CSV 변환,
글자수·바이트 계산, 정규식 테스트를 한 페이지에서 제공하며, 애드센스·SEO 심사를 염두에 두고
메타태그, 구조화 데이터(JSON-LD), FAQ, 개인정보처리방침을 갖추었습니다.

- 빌드 도구 없음: `index.html` + `style.css` + `app.js` 만 있으면 배포됩니다.
- 외부 CDN·폰트·라이브러리 없음: 오프라인에서도 대부분의 기능이 동작합니다.
- 파일 업로드 없음: 모든 처리는 브라우저 메모리와 Canvas에서 이루어집니다.

## 폴더 구조

```
browser-tools/
├── index.html          # 마크업 + SEO 메타 + JSON-LD(WebApplication, BreadcrumbList, FAQPage)
├── guide-image.html    # 가이드: 이미지 포맷·용량 최적화 (웹페이지 수 확보 + 검색 유입)
├── guide-data.html     # 가이드: JSON↔CSV·엑셀 BOM·글자수·정규식
├── privacy.html        # 개인정보처리방침 · 쿠키/광고 고지 · 면책조항 상세
├── style.css           # 디자인 시스템(라이트/다크, 반응형 360px~)
├── app.js              # ToolsCore(순수 로직) + UI
├── favicon.svg
├── og-image.png        # SNS 공유 이미지 (1200×630)
├── robots.txt
├── sitemap.xml
├── ads.txt             # 애드센스 승인 후 pub ID 교체
├── README.md
└── tests/
    ├── run_tests.py    # 정적 검사 + 단위 테스트 + DOM 스모크 테스트
    ├── test.js         # JSON/CSV, 바이트, 정규식 등 로직 테스트
    ├── dom_shim.js     # 브라우저 없이 UI를 돌리기 위한 최소 DOM/Canvas/Image 흉내
    └── dom_smoke.js    # 실제 화면에 찍히는 값 검증
```

## 로컬에서 확인

```bash
cd browser-tools
python3 -m http.server 8080
# 브라우저에서 http://localhost:8080 열기
```

`file://`로 직접 열어도 동작하지만, 다운로드·클립보드 동작은 로컬 서버에서 확인하는 편이 정확합니다.

## 테스트 실행

Node.js 없이 QuickJS(Python 바인딩)로 돌립니다.

```bash
python3 -m pip install quickjs
python3 tests/run_tests.py
```

검사 항목:

1. **정적 검사** — 태그 구조, 중복 id, `app.js`가 찾는 id 존재, 내부 앵커, 로컬 리소스,
   외부 리소스 미사용, CSS 괄호, SEO 메타, JSON-LD 문법과 본문 FAQ 일치, 개인정보 문자열, 부속 파일.
2. **로직 단위 테스트** — JSON↔CSV 이스케이프·BOM·왕복 변환, UTF-8/EUC-KR 바이트, 원고지 매수,
   정규식 매치·캡처 그룹·오류·무한 루프 방지.
3. **DOM 스모크 테스트** — 탭 전환, 글자수 집계, JSON 샘플 변환, 정규식 하이라이트, 이미지 변환 흐름.

## 배포

### 1) GitHub Pages

1. 새 저장소를 만들고 이 폴더의 파일을 그대로 올립니다(테스트 폴더는 올리지 않아도 됩니다).
2. 저장소 → **Settings → Pages** → Source: `Deploy from a branch`, Branch: `main` / `/ (root)`.
3. 잠시 뒤 `https://<계정>.github.io/<저장소>/` 에서 열립니다.
4. 사용자 저장소(`<계정>.github.io`)에 올리면 루트 주소로 서비스됩니다.

> `robots.txt`, `sitemap.xml`, `ads.txt`의 주소와 `index.html`의 canonical·OG URL을
> 실제 주소로 바꿔야 검색·광고 설정이 맞습니다. 하위 경로에 배포하면 `sitemap.xml`의 `loc`도
> `https://<계정>.github.io/<저장소>/` 로 맞추세요.

### 2) Cloudflare Pages

1. Cloudflare 대시보드 → **Workers & Pages → Create → Pages**.
2. Git 저장소를 연결하거나, **Upload assets**로 이 폴더를 직접 올립니다.
3. Build command는 비워 두고, Build output directory는 `/`(또는 업로드 폴더)로 지정합니다.
4. 배포 후 **Custom domains**에서 도메인을 연결합니다. 무료 플랜에서도 HTTPS가 자동 적용됩니다.

### 3) 커스텀 도메인

- DNS에 `CNAME`(예: `browsertools` → `xxx.pages.dev` 또는 `<계정>.github.io`)을 추가합니다.
- `index.html`의 `https://j-jun39.github.io/browser-tools/` 를 모두 실제 도메인으로 치환합니다.
  - `<link rel="canonical">`, `og:url`, `og:image`, `twitter:image`, JSON-LD의 `url`·`item`
  - `sitemap.xml`의 `loc`, `robots.txt`의 `Sitemap:` 줄
- Search Console·네이버 서치어드바이저에 도메인을 등록하고 `sitemap.xml`을 제출합니다.

## 배포 전 체크리스트

- [x] 사이트 주소(`https://j-jun39.github.io/browser-tools/`)로 전체 치환
- [x] 개인정보처리방침 운영자 이메일(`sam9310@naver.com`) 기입
- [x] `ads.txt`·`<head>` 로더 스크립트에 게시자 ID(`pub-1826107000092099`) 반영
- [ ] 애드센스에서 광고 단위(`data-ad-slot`) 번호를 발급받아 슬롯 주석 해제
- [ ] `og-image.png`를 원하면 브랜드에 맞게 교체(1200×630)
- [ ] `lastmod`(sitemap)와 `datePublished` 성격의 날짜 표기 갱신
- [ ] 실제 기기(360px 폰, 태블릿, 데스크톱)에서 탭·다운로드 확인
- [ ] 다크 모드에서 표·입력창 대비 확인

## 애드센스(Google AdSense) 설정

1. 사이트를 먼저 배포하고, 도구 4개와 FAQ·사용법·개인정보처리방침이 모두 노출되는지 확인합니다.
2. 애드센스 → **사이트** → 도메인 추가 → 소유권 확인(ads.txt 또는 메타 태그).
3. `index.html` `<head>`에 로더 스크립트를 넣습니다(게시자 ID `ca-pub-1826107000092099`로 반영 완료).

```html
<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-XXXXXXXXXXXXXXXX" crossorigin="anonymous"></script>
```

4. 광고를 넣을 자리의 주석을 풀고 `data-ad-client`, `data-ad-slot`을 본인 값으로 바꿉니다.
   - 상단 리더보드: `<aside class="ad-slot ad-slot--top">`
   - 도구 하단: 각 패널의 `<aside class="ad-slot ad-slot--mid">` (3곳)
   - 푸터 위: `<aside class="ad-slot ad-slot--bottom">`
5. 광고 단위를 넣은 `<ins>` 바로 뒤에 `(adsbygoogle = window.adsbygoogle || []).push({});`를 둡니다.
6. 자동 광고를 쓸 경우에도 도구 조작 영역(버튼·입력창) 위에는 배치하지 않습니다. 오클릭으로 이어져 정책 위반이 됩니다.

**정책 주의**

- 도구가 실제로 동작하는 상태로 심사받으세요. 빈 페이지·공사 중 페이지는 승인되지 않습니다.
- "다운로드를 눌러 광고를 클릭하세요" 같은 유도 문구를 넣지 않습니다.
- 개인정보처리방침과 광고 고지 문구는 실제 사용하는 도구(애널리틱스·광고)와 일치해야 합니다.
- 애널리틱스를 붙이면 방침에 해당 사실을 추가하고, EU/영국 방문자를 고려한다면 동의 배너를 검토하세요.

## SEO 메모

- 메타 제목·설명은 도구 이름과 검색 의도를 함께 담았습니다. 도메인 성격에 맞게 다듬어도 됩니다.
- 가이드 서브페이지(`guide-image.html`, `guide-data.html`, `privacy.html`)는 각자 canonical·OG·JSON-LD·애드센스 로더를 갖고, 상단 `subnav`와 푸터에서 서로 연결됩니다. 페이지를 추가하면 `sitemap.xml`과 모든 페이지의 `subnav`·푸터 목록에 함께 넣으세요.
- 가이드에서 `./#json` 처럼 들어오면 `app.js`의 `initTabs`가 해시를 읽어 해당 탭을 엽니다.
- FAQ 10개는 본문 `<details>`와 JSON-LD `FAQPage`가 **같은 문장**이어야 합니다. 문구를 고치면 양쪽을 함께 고치세요(테스트가 검사합니다).
- 탭으로 숨겨진 패널도 HTML에 그대로 있어 크롤러가 읽을 수 있습니다.
- 이미지 검색 유입을 노리고 싶다면 도구 사용 예시 스크린샷을 `alt`와 함께 추가하는 것을 권합니다.

## 영문판(`/en/`) 확장 팁

1. `en/index.html`을 만들고 `lang="en"`, canonical을 `https://도메인/en/`로, 본문·FAQ·JSON-LD를 영어로 번역합니다.
2. `app.js`는 그대로 재사용합니다. 화면 문구는 HTML에 있으므로 별도 번역 파일 없이 복제해도 됩니다.
3. 두 페이지에 상호 `hreflang`을 넣습니다.

```html
<link rel="alternate" hreflang="ko" href="https://도메인/">
<link rel="alternate" hreflang="en" href="https://도메인/en/">
<link rel="alternate" hreflang="x-default" href="https://도메인/">
```

4. `sitemap.xml`에 `/en/` URL을 추가합니다.
5. 단위·바이트 설명은 시장에 맞게 바꿉니다(예: EUC-KR 대신 Shift_JIS, 원고지 대신 word count).

## 커스터마이징

- **색·타이포**: `style.css`의 `:root` 변수(`--brand`, `--bg`, `--ink` 등)와 다크 모드 블록만 바꾸면 전체 톤이 바뀝니다.
- **도구 로직**: `app.js` 상단 `ToolsCore`에 순수 함수로 모여 있습니다. `tests/test.js`에 사례를 추가하고 `python3 tests/run_tests.py`로 검증하세요.
- **도구 추가**: 탭 버튼과 패널을 복제하고 `activateTab` 목록(HTML의 `data-tab`)에 이름을 추가합니다.

## 알려진 한계

- GIF는 첫 프레임만 변환됩니다. 애니메이션 보존은 지원하지 않습니다.
- HEIC/HEIF(아이폰 기본 사진 형식)는 브라우저가 디코딩하지 못하면 열리지 않습니다. 그럴 때는 아이폰 설정의 '호환성 우선' 촬영이나 JPEG 변환 후 사용하세요.
- EUC-KR 바이트는 "한글 2바이트·그 외 2바이트(ASCII 1)" 규칙의 추정치입니다. 이모지 등은 실제 저장 시 깨질 수 있습니다.
- 정규식 매치는 최대 500개까지 표시합니다(브라우저 멈춤 방지).
- 이미지 변환 한계는 기기 메모리입니다. 50MB가 넘는 파일은 실패할 수 있습니다.
- Safari 아주 오래된 버전에서 WebP 인코딩이 안 되면 PNG로 저장되고, 화면에 그 사실을 알려 줍니다.
- CSV → JSON의 `숫자 자동 변환`은 15자리 이하 숫자만 숫자로 바꿉니다(전화번호·계좌번호 보호).

## 라이선스

이 폴더의 코드는 사이트 운영자가 자유롭게 수정·배포할 수 있습니다. 폰트는 시스템 폰트를 사용하며
외부 폰트 파일을 포함하지 않습니다.
