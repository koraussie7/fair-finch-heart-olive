# MuhanAI Integrity Gate

`github.com/koraussie7/MuhanAI` **저장소 루트**에 이 zip을 푸세요.

```bash
cd /path/to/MuhanAI
unzip muhanai-integrity-gate.zip
# 이미 있는 파일과 겹치면 덮어씁니다. ci.yml 은 건드리지 않습니다.
```

## 풀린 위치

```
MuhanAI/
  README.md                         ← 이 파일 (원하면 삭제)
  .github/workflows/integrity.yml
  scripts/integrity-check.mjs
  scripts/integrity/
    catalog.ts
    engine.ts
    engine.test.ts
    types.ts
```

## 로컬 실행

```bash
node --experimental-strip-types scripts/integrity-check.mjs
```

다른 체크아웃:

```bash
node --experimental-strip-types scripts/integrity-check.mjs /path/to/MuhanAI
```

- 점수와 검사별 PASS/FAIL 을 stdout 에 출력합니다.
- **P0 또는 P1 실패 시 exit 1** — CI 게이트로 쓰면 됩니다.
- Node 22+ (`--experimental-strip-types`) 가 필요합니다.

단위 테스트:

```bash
node --experimental-strip-types --test scripts/integrity/engine.test.ts
```

## 검사 목록

| ID | 심각도 | 내용 |
|---|---|---|
| prisma-order | P0 | ALTER User 가 CREATE User 보다 앞선 타임스탬프인지 |
| prisma-password-hash | P0 | schema 의 passwordHash 가 마이그레이션 SQL 에 있는지 |
| peer-count-constant | P0 | `12,482` 하드코딩 |
| demo-flag-ui | P0 | API `_demo: true` 를 웹이 읽는지 |
| api-origin | P0 | wrangler `API_ORIGIN` 이 죽은 호스트인지 |
| auth-hook-return | P1 | Fastify 401 이후 `return` |
| timing-safe-key | P1 | API 키 `timingSafeEqual` |
| public-surface | P1 | computer-use / llm / quorum 공개 여부 |
| wrangler-cache | P1 | `.wrangler/` 커밋 |
| env-gitignore | P1 | `.env` gitignore |
| single-lockfile | P2 | lockfile 하나 |
| build-artifacts | P2 | `packages/*/types/*.js` 커밋 |
| third-party-paths | P2 | THIRD_PARTY 경로 실존 |
| license-identity | P2 | LICENSE 가 MuhanAI / 2026 |
| docker-compose | P2 | compose 파일 |
| ci-junit-path | P2 | dorny reporter 경로 |
| platform-stubs | P2 | 빈 네이티브 패키지 정직성 |
