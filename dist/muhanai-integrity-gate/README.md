# MuhanAI Integrity Gate

`github.com/koraussie7/MuhanAI` 루트에 이 폴더 내용을 풀면 됩니다.

## 넣는 위치

```
MuhanAI/
  .github/workflows/integrity.yml   ← 이 팩의 워크플로
  scripts/integrity-check.mjs
  scripts/integrity/
    catalog.ts
    engine.ts
    engine.test.ts
    types.ts
```

이미 `.github/workflows/ci.yml` 이 있어도 충돌하지 않습니다. 잡 이름이 `Integrity` 입니다.

## 로컬 실행

저장소 루트에서:

```bash
node --experimental-strip-types scripts/integrity-check.mjs
```

다른 체크아웃을 지정하려면:

```bash
node --experimental-strip-types scripts/integrity-check.mjs /path/to/MuhanAI
```

- 점수와 검사별 PASS/FAIL 을 stdout 에 출력합니다.
- **P0 또는 P1 실패 시 exit 1** — CI 게이트로 쓰면 됩니다.
- Node 22+ (`--experimental-strip-types`) 가 필요합니다. GitHub `ubuntu-latest` 기본값입니다.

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

워크플로의 Prisma `migrate diff --exit-code` 는 이력 재생이 스키마와 맞는지도 따로 봅니다.

## CI

푸시/PR to `main` 마다:

1. `prisma migrate diff --from-migrations --to-schema-datamodel --exit-code`
2. 위 Node 게이트 (P0/P1 실패 시 빨강)

`npx prisma` 는 agentmesh 워크스페이스에서 돌아갑니다. 해당 경로에 `schema.prisma` 가 있어야 합니다.
