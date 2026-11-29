# 아키텍처 문서

## 개요

- **서비스**: field-notes
- **플랫폼**: AWS
- **리전**: ap-northeast-2
- **생성일**: 2026-11-29
- **배포 방식**: static
- **DB 계획**: none

---

## 아키텍처 다이어그램

```
Users → s3 (static files)
```

---

## 구성 요소

상시 서버: 없음

데이터베이스: 없음





---

## 설계 결정 사항 (ADR)

### 1. 정적 배포

**이유**: 빌드 결과물을 정적 호스팅에 게시합니다.


---

## 예상 비용

| 항목 | 월 비용 (USD) |
|------|--------------|
| 컴퓨팅 | $0 |
| 데이터베이스 | $0 |
| 캐시 | $0 |
| 스토리지 | $1.25 |
| 네트워킹 | $0 |
| **합계** | **$1.25** |

> 2026-11-26 서울 단가, 정적 파일 50GB(AWS) 또는 50GiB(GCP) 기준. 요청·전송·CDN·세금 제외.

---

## 확장 전략



---

## 개발 가이드

### 스타터에서 확인한 값
- 언어: javascript
- 프레임워크: Next.js (App Router)
- ORM: 미선택
- 경로: app/layout.jsx
- 경로: app/page.jsx
- 경로: next.config.mjs

### 기술 스택

- **언어**: javascript
- **프레임워크**: Next.js (App Router)
- **ORM**: 미선택

### 프로젝트 구조

```
app/layout.jsx
app/page.jsx
next.config.mjs
```

### 환경 변수

```

```

### 개발 패턴



### 제약사항



---

## 참고 자료

- [AWS Well-Architected Framework](https://aws.amazon.com/architecture/well-architected/)
- [AWS Solutions Library](https://aws.amazon.com/solutions/)

---

*이 문서는 tok_mcp에 의해 자동 생성되었습니다.*
