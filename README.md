# Tok Agent · tok_mcp

[한국어](https://github.com/SeongminJaden/tok_mcp/blob/main/README.md) · [English](https://github.com/SeongminJaden/tok_mcp/blob/main/README.en.md)

**이 PR을 병합하면 월 50달러 예산을 넘을까?**

Tok Agent는 로컬 Git 변경 전후의 배포 비용을 비교하는 무료 오픈소스 CLI입니다. Next.js 예제에서 정적 내보내기 설정을 빼고 PostgreSQL 드라이버를 추가해 봤습니다.

| AWS 서울 · 일 사용자 500명 | 월 예상 기본료 | 예산 판정 |
|---|---:|---|
| 변경 전 · 정적 파일 50GB | $1.25 | 이내 |
| 변경 후 · 서버와 DB를 포함한 구성 | $72.65 | $22.65 초과 |

월 기본료 차이는 **+$71.40**입니다. 설정과 의존성으로 추정한 후보이며 실제 배포 구성에 따라 달라집니다. 서버는 월 730시간 기준이며 전송·요청·세금 등은 제외했습니다.

[브라우저에서 두 구성 비교](https://seongminjaden.github.io/tok_mcp/explorer.html#ko) · [단일 파일 다운로드](https://github.com/SeongminJaden/tok_mcp/releases/download/v0.4.0/tok-agent.mjs) · [체크섬](https://github.com/SeongminJaden/tok_mcp/releases/download/v0.4.0/tok-agent.mjs.sha256)

## 내 프로젝트에서 확인하기

npm으로 바로 실행하려면 프로젝트에서 `npx -y tok_mcp@0.4.0 agent --platform aws --budget 50`을 실행하세요.

아래 첫 명령은 현재 작업 폴더와 마지막 커밋을 비교합니다. Git을 쓰지 않으면 `--base HEAD`를 빼세요.

Node.js 18 이상에서 실행합니다. 다운로드한 파일을 원하는 위치에 두고 분석할 Node 프로젝트에서 실행하세요. 가입, 결제, API 키, 별도 서버가 필요 없습니다.

```sh
node /path/to/tok-agent.mjs --base HEAD --platform aws --budget 50 --dau 500
node /path/to/tok-agent.mjs --base main --head HEAD --platform aws --budget 50
node /path/to/tok-agent.mjs --budget 50 --html > tok-cost.html
node /path/to/tok-agent.mjs --revenue 200 --ai-cost 30 --json
node /path/to/tok-agent.mjs --budget 50 --watch 60
node /path/to/tok-agent.mjs weekly
```

- 기본값은 현재 작업 폴더입니다. Git 비교에는 이미 내려받은 브랜치나 커밋을 사용합니다. --head 생략 시 작업 파일과 비교합니다. 원격 저장소를 가져오거나 PR에 댓글을 남기지 않습니다.
- 월 비용은 서울 리전 기준 추정치입니다. --platform auto는 같은 DB 조건의 계산 가능한 AWS·GCP 후보 중 최저가를 선택합니다. --database auto는 감지된 DB 의존성을 반영합니다. 필요하면 required 또는 none을 지정하세요. 2·5·10배 DAU 시나리오는 부하 테스트가 아닙니다.
- --budget은 월 인프라 예산(USD)입니다. --fail-on-budget과 함께 실행하면 초과 시 2, 산정 불가 시 3을 반환합니다. --revenue와 --ai-cost는 월 매출과 AI 비용입니다. 표시되는 기여액은 매출에서 AI와 예상 인프라 비용만 차감합니다.
- --record 또는 --watch 초 단위 감시에서만 프로젝트 경로 해시별로 ~/.tok-agent에 최근 10,000개 변경 표본을 저장합니다. 같은 폴더에서는 한 프로세스로 기록하세요. history로 이력, weekly로 월요일 시작 한국 시간 주간 집계를 봅니다. 감시는 Ctrl+C로 종료합니다. 실행 중에만 관측하며 데이터 지연과 3회 이상 연속 실패는 표준 오류로 알립니다.
- --html 결과는 브라우저로 직접 여는 오프라인 보고서입니다. 저장한 파일은 비용 정보가 있으므로 공개 저장소에 넣지 마세요.
- 로컬 stdio MCP 설정에서 TOK_WORKSPACE_ROOT를 지정하면 tok_agent 도구를 사용할 수 있습니다. 입력 예시는 `{"dau":500,"budget":50,"aiCost":30,"revenue":200}`입니다. MCP 클라이언트가 외부 모델을 사용하면 도구 결과가 해당 공급자에 전달될 수 있습니다. 완전 오프라인 분석은 단일 파일 CLI로 실행하세요.

소스에서 실행하려면 `npm ci && npm run build:agent` 후 `node release/tok-agent.mjs --help`로 확인합니다. 설치 패키지는 `tok-agent`와 `tok_mcp agent`를 제공합니다.

## 정적 Next.js 사이트에 서버가 필요할까?

이 데모의 설계에는 **S3 저장소만 있고 상시 서버와 DB는 없습니다.** 서울 리전에 정적 파일 50GB를 저장할 때 월 기본료는 **$1.25**입니다. 요청·전송·CDN·세금은 별도입니다.

[![30초 정적 배포 데모 보기](https://raw.githubusercontent.com/SeongminJaden/tok_mcp/main/demo/next-static/media/poster-ko.png)](https://github.com/SeongminJaden/tok_mcp/blob/main/demo/next-static/media/deployment-study.mp4)

[30초 영상 보기](https://github.com/SeongminJaden/tok_mcp/blob/main/demo/next-static/media/deployment-study.mp4) · [인터랙티브 설계 비교 내려받기](https://github.com/SeongminJaden/tok_mcp/raw/refs/heads/main/demo/next-static/sample/explorer.html) · [설계 문서 결과](https://github.com/SeongminJaden/tok_mcp/blob/main/demo/next-static/sample/ARCHITECTURE.md) · [YAML 결과](https://github.com/SeongminJaden/tok_mcp/blob/main/demo/next-static/sample/.ai-context.yaml)

**Node.js 22 이상과 npm이 있는 환경에서 새 디렉터리를 열고 실행하세요.**

```sh
git clone --depth 1 https://github.com/SeongminJaden/tok_mcp.git && cd tok_mcp/demo/next-static && npm ci && npm run demo && npm run preview
```

[로컬 데모](http://127.0.0.1:4173)에서 정적 사이트·서버와 DB·호스팅 미정을 전환하고, 각 설계의 두 파일을 받을 수 있습니다. 내려받은 비교 화면은 오프라인에서도 열립니다. 명령을 실행하면 실제 정적 빌드는 `out/`, 기본 설계 문서는 `out/results/static/`에 생성됩니다. AWS 계정은 필요 없습니다.

## 라이브러리로 사용하기

```sh
npm install tok_mcp
```

```js
import { designArchitecture, generateArchitectureDocs } from "tok_mcp";

const design = designArchitecture({
  platform: "aws",
  serviceType: "saas",
  description: "TeamNotes",
  dau: 500,
  monthlyBudget: 150,
});
const files = generateArchitectureDocs(design);
console.log(files["ARCHITECTURE.md"]);
```

프로젝트에서 파일을 저장할 경로를 정합니다. 같은 설계를 수정한 뒤 문서만 다시 만들 수도 있습니다. [스타터에서 두 파일을 저장하는 방법](https://github.com/SeongminJaden/tok_mcp/blob/main/examples/starter.mjs)

## 스타터에서 선택한 스택 전달하기

이 API는 0.3.0부터 사용할 수 있습니다. 소비 프로젝트에서 `npm install tok_mcp@0.4.0`으로 설치하세요.

```js
const design = designArchitecture({
  description: "docs-site", serviceType: "web-api", dau: 500, monthlyBudget: 150,
  platform: "aws", runtime: "static", database: "none",
  starter: {
    framework: "Next.js (App Router)", language: "typescript",
    orm: null, entrypoints: ["app/layout.tsx", "app/page.tsx"],
  },
});
```

`starter`에는 생성기에서 확인한 값을 넣습니다. ORM을 선택하지 않았으면 `null`로 지정합니다. `runtime`은 `server`, `static`, `undecided` 중 하나이고 `database`는 `required`, `none`, `undecided` 중 하나입니다. 공급자도 정해지지 않았다면 `platform: "undecided"`를 사용합니다. 기존처럼 공급자만 지정하면 서버와 DB가 있는 설계를 생성합니다.

정적 배포의 기본 DB 선택은 `none`입니다. 서울 AWS 예제는 정적 파일 50GB의 기본료로 월 $1.25를 계산합니다. DB 없는 서버는 계산에서 DB와 캐시를 제외합니다. DB 또는 배포 방식이 미정이면 총액을 보류합니다. 정적 사이트에 별도 API가 필요하면 서버 설계를 따로 만듭니다. MCP의 `estimate_cost`에도 `{ design }`을 넘길 수 있으며, 보류된 비용은 `null`입니다.

`peakConcurrent`는 부하 테스트의 동시 사용자 목표, `growthRate`는 6개월 뒤 검증할 DAU를 정합니다. `needsRealtime`은 활성 연결 수와 재연결 테스트, `needsFileUpload`는 업로드 한도, `needsAI`는 추론 용량과 비용, `isGlobal`은 지역별 지연과 복제 검토를 설계 문서에 추가합니다. 이 값만으로 필요한 서버 수나 추가 서비스 요금을 단정하지 않습니다.

[다섯 스타터 실행 및 검증](examples/starter-integrations/README.md)

## Cursor 또는 Claude Desktop에서 사용하기

MCP 설정 파일에 아래 항목을 추가합니다. 연결 후 `design_architecture`를 호출하고, 수정한 설계는 `generate_docs`에 넘깁니다. 두 도구 모두 `structuredContent.files`에 파일 본문을 반환합니다.

```json
{
  "mcpServers": {
    "tok_mcp": { "command": "npx", "args": ["-y", "tok_mcp@0.4.0"] }
  }
}
```

## 비용을 읽는 법

예제의 서울 AWS 구성은 월 $95.56입니다. Fargate ARM 태스크 1개, RDS PostgreSQL 1대, Redis 노드 1개를 월 730시간 구동하는 조건입니다. 트래픽 비용과 세금은 별도입니다. [단가표 / Price sheet](https://github.com/SeongminJaden/tok_mcp/blob/main/PRICING.md)

0.1.x에서 올릴 때는 YAML을 읽는 코드의 필드 경로를 확인하세요. 새 형식의 버전은 `schema_version: 2`이고 설계 초안에는 `status: proposed`가 붙습니다. [YAML](https://github.com/SeongminJaden/tok_mcp/blob/main/examples/teamnotes/.ai-context.yaml) · [Markdown](https://github.com/SeongminJaden/tok_mcp/blob/main/examples/teamnotes/ARCHITECTURE.md)

개발 환경에서는 `npm ci && npm test`로 빌드와 통합 테스트를 실행합니다.

[GitHub](https://github.com/SeongminJaden/tok_mcp) · [npm](https://www.npmjs.com/package/tok_mcp) · [Buy Me a Coffee](https://buymeacoffee.com/tok_coding) · MIT

## 문서 QA 설계 평가와 로컬 운영

`evaluate_context_architectures`에 다음 입력을 주면 긴 문맥 직접 입력, 검색 후 생성, 재정렬 후 생성의 실험 절차를 돌려줍니다.

```json
{"targets":{"minGroundedRate":0.9,"maxP95Ms":1500,"maxUsdPer1000":3,"minQueries":100}}
```

측정이 끝나면 `runs`에 파이프라인별 `pipeline`과 `observations` 배열을 추가합니다. 각 행은 `queryId, correct, supported, latencyMs, costUsd`입니다. 같은 질문 집합을 사용해야 합니다. 정답과 근거를 모두 만족한 비율, 최근접 순위 p95, 요청 1,000건 환산 비용을 비교합니다. 표본이 충분하면 목표를 만족한 후보 중 세 지표에서 다른 후보에 밀리지 않는 조합을 반환합니다. 모델 호출, 채점, 부하 테스트는 호출자가 수행합니다. 설계 근거는 [OpenDC-Infer-LC](https://aclanthology.org/2026.emnlp-industry.64/), [근거 기반 QA 평가 연구](https://aclanthology.org/2026.findings-emnlp.2222/), [검색 기준선 연구](https://aclanthology.org/2025.emnlp-main.1656/)입니다.

로컬 작업은 stdio 설정의 env에 `TOK_WORKSPACE_ROOT`를 절대경로로 지정해 활성화합니다. 모니터링에는 이미 실행 중인 서비스의 `TOK_HEALTH_URL`(예: `http://127.0.0.1:3000/health`)도 지정합니다.

| 도구 | 동작 |
|---|---|
| write_architecture_artifact | 요구사항으로 ARCHITECTURE.md 또는 .ai-context.yaml 한 파일을 생성합니다. 내용이 같으면 unchanged, 다르면 기존 파일을 보존합니다. |
| monitor_health | 고정된 로컬 HTTP 주소에서 1~6회 응답 헤더 도착 시간, 상태 코드, 상태 전환을 기록합니다. |
| diagnose_workspace | package.json 형식·실행 스크립트, .npmrc의 TLS 검증과 직접 기록된 인증 값, .env.local 접근 권한을 점검합니다. |

HTTP 배포에서는 파일 작업 도구를 노출하지 않습니다. Codex용 [운영 스킬](skills/tok-architecture-ops/SKILL.md)은 패키지에 포함됩니다.

## 현재 설계에서 비용 줄이기 · 소스 빌드 전용

저장소에서 `npm ci && npm run build:agent`를 실행하세요. npm 0.4.0과 기존 단일 파일에는 아직 이 기능이 없습니다.

```sh
node release/tok-agent.mjs optimize design.json
node release/tok-agent.mjs optimize design.json --json
```

`design.json`에는 현재 구성을 반영한 `design_architecture`의 `design` 객체 또는 `{ "design": ... }`을 저장합니다. MCP에서는 같은 객체를 `estimate_cost`에 `{ design }`으로 전달하세요. 설계가 없으면 기존 분석 명령이나 `tok_agent`가 프로젝트에서 추정한 예시 구성으로 비교합니다.

예를 들어 서울 AWS 웹 API(DAU 500, PostgreSQL과 Redis 포함)에서 ARM Fargate 태스크 1개와 메모리 1GB를 유지하고 0.5에서 0.25 vCPU로 낮추면 월 $72.65 → $65.85입니다. 같은 부하를 처리할 때 월 $6.80, 연 $81.60 차이입니다. [Linux 태스크 규격](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/task-cpu-memory-error.html), 피크 CPU와 p95 지연, 추가 증설 여부를 먼저 확인하세요.

`opportunities`는 각각 원본과 비교한 후보입니다. 절감액은 합산하지 마세요. 실제 사용량과 청구서를 조회하거나 인프라를 변경하지 않습니다. `cost: null`은 산정 불가이며 빈 목록은 지원 범위에서 후보를 찾지 못했다는 뜻입니다.

### 전환 비용과 예산 비교

```sh
node release/tok-agent.mjs optimize design.json --budget 70 --migration-cost 50
node release/tok-agent.mjs --platform aws --dau 500 --budget 70 --migration-cost 50 --json
node release/tok-agent.mjs --platform aws --base main --head HEAD --max-increase 10 --budget 70 --fail-on-budget
```

- 위 예제에서 전환 비용이 $50이라면 월 $6.80 절감 시 8개월째에 회수하고 첫해에는 $31.60을 절약합니다. 변경 후 월 예산을 넘는 금액은 `remainingOverBudgetUsd`입니다. 전환 비용은 각 후보에 한 번씩 독립적으로 적용하며 월 예산에서는 제외합니다. 입력을 생략하면 회수 기간과 첫해 순절감액은 `null`입니다.
- Fargate CPU 변경 후 최대 태스크 수에 여유가 있으면 태스크 한 개를 월 730시간 추가로 돌리는 경우도 비교합니다. 이 예제의 월 $75.64는 기존보다 $2.99 더 비쌉니다. `extraTask.monthlySavingsUsd`가 음수면 비용이 증가합니다.
- 프로젝트 분석은 DAU 2·5·10배에서 각각 설계를 다시 계산합니다. `traffic[].opportunities`에서 각 규모별 후보와 검증 조건을 확인하세요. 후보는 규모별로 달라질 수 있습니다. 실제 부하 테스트 결과는 아닙니다.
- MCP `tok_agent` 또는 설계를 전달하는 `estimate_cost`에 `budget`과 `migrationCost`를 지정할 수 있습니다. JS에서는 `optimizePlan(design, { budget: 70, migrationCost: 50 })`을 사용하세요.
- Git 비교의 `--max-increase 10`은 월 예상 비용 증가가 $10을 초과할 때 실패합니다. `--base`가 필요하고 `--watch`와 함께 쓸 수 없습니다. `--fail-on-budget`은 최적화 전 비용을 검사합니다. 한도 이내는 종료 코드 0, 초과는 2, 판정 불가는 3입니다. 두 검사를 함께 쓰면 판정 불가가 우선합니다.

## 기존 프로젝트 분석

저장소 루트에서 `npm ci` 후 아래 명령으로 데모를 분석합니다. npm 0.4.0부터는 분석할 프로젝트에서 `npx -y tok_mcp@0.4.0 analyze --json`도 사용할 수 있습니다.

```sh
TOK_WORKSPACE_ROOT="$PWD/demo/next-static" node dist/cli.js analyze --dau 500
TOK_WORKSPACE_ROOT="$PWD/demo/next-static" node dist/cli.js analyze --json
```

다른 Node 앱은 해당 앱 디렉터리에서 `node /절대경로/tok_mcp/dist/cli.js analyze`를 실행하세요. TOK_WORKSPACE_ROOT를 설정하면 그 경로가 우선합니다. 로컬 stdio MCP는 command로 node, args로 빌드된 cli.js 절대경로, env에 TOK_WORKSPACE_ROOT 절대경로를 지정한 뒤 `analyze_project`에 `{"dau":500}`을 전달합니다. 원격 HTTP에서는 사용할 수 없습니다.

루트 package.json과 Next.js 설정 파일(js, mjs, ts)만 읽습니다. 의존성 및 개발 의존성에서 DB, 로그인, 저장소, 캐시, AI SDK 후보를 추립니다. 설정 코드와 빌드는 실행하지 않습니다. 실제 사용 여부, SSR, Server Actions, 외부 API는 별도 확인하세요. Next.js의 명시적 정적 출력은 저장소 요금만, 서버 후보는 DB 포함 여부별 web-api 예시를 표시합니다. 해석할 수 없는 구성은 보류합니다.
