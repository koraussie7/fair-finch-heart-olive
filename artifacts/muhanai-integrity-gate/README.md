# MuhanAI Integrity Gate

`github.com/koraussie7/MuhanAI` 루트에 이 폴더 내용을 풀면 됩니다.

## 넣는 위치

```
MuhanAI/
  .github/workflows/integrity.yml    ← CI (P0/P1 실패 시 빨간불)
  tools/integrity/                   ← 로컬 17개 검사 엔진
```

## 로컬 실행

저장소 루트에서:

```bash
node --experimental-strip-types tools/integrity/check.mjs .
```

- 점수, PASS/FAIL/WARN 목록을 stdout에 출력합니다.
- **P0 또는 P1 실패 시 exit 1** — 같은 규칙을 CI도 씁니다.
- 첫 번째 인자는 스캔할 git 루트입니다. 생략하면 `cwd` / `MUHANAI_REPO` 를 찾습니다.

단위 테스트:

```bash
node --experimental-strip-types --test tools/integrity/engine.test.ts
```

## CI

`.github/workflows/integrity.yml` 은 checkout 후 다음을 강제합니다.

| 검사 | 실패 조건 |
|---|---|
| Prisma replay | `migrate diff --from-migrations --to-schema --exit-code` ≠ 0 |
| 12,482 | ts/tsx/md에 하드코딩 (mesh-stats / integrity 제외) |
| lockfile | pnpm/npm/yarn lock이 1개가 아님 |
| Wrangler | `.wrangler/` 또는 `wrangler-account.json` 이 트래킹됨 |
| Auth hook | `return reply.code(401)` 또는 `timingSafeEqual` 없음 |
| Public surface | PUBLIC_PATH에 `/api/computer-use` `/api/llm` `/api/quorum` |

로컬 엔진은 여기에 LICENSE, docker-compose, `_demo` UI 소비, THIRD_PARTY 경로 등 P2를 더 붙입니다.

## 현재 main 에서 실패하는 항목 (예상)

- `peer-count-constant` — Sidebar/README 12,482
- `demo-flag-ui` — API `_demo: true` 를 웹이 안 읽음
- `license-identity` — Token-Free Gateway 저작권
- `docker-compose` — 파일 없음
- `third-party-paths` — 삭제된 `types/*.js` 경로
- `ci-junit-path` — reporter가 루트 `junit.xml` 을 봄

Prisma 순서·API_ORIGIN·auth return 은 이미 고친 커밋 기준 pass 여야 합니다.
