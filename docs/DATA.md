# Specimen provenance and safety

## Source

The specimen was generated locally on 2026-11-30 with released Twin `main@8e105d02e7044dce4130e27502fd7f40a6d3406a` (`v0.8.0`):

```text
php backend/bin/console twin:scan --root=<twin>/tests/fixtures --out=<private-output>
```

Twin reported static analysis only: no target execution, database access or LLM. The source corpus consists entirely of Twin's synthetic test fixtures.

## Fingerprint and counts

- graph SHA-256: `94c23c500a231d9af5a20f67e1f1fbc1f930919bff6796bf4bd89e1d86cd9818`
- scanned nodes: 340
- directed edges: 211
- relation types: 16
- unresolved diagnostics: 67
- selected files: 68; processed: 67; one intentional fixture parse failure
- external reference stubs added by the website projection: 17
- total drawable nodes: 357

The fixture parse failure and unresolved diagnostics are part of the test corpus. They are not product performance, customer scale or quality benchmarks.

## Projection

`scripts/prepare-graph.ts` (`pnpm data:prepare`) validates the schema, preserves physical IDs, edge directions, relation types, evidence and unresolved reasons, materializes external endpoints and sorts nodes by ID, so regeneration is stable. It adds no geometry. The scene's layout is computed in the browser by `src/scene/twin/model.ts`, from the files and lines that declare each node, and never changes graph identity.

`scripts/prepare-sources.ts <twin>/tests/fixtures` copies the synthetic source files that the sheets print into `src/data/sources.json`. It refuses files longer than one sheet and lines containing private markers.

The browser uses the released `ImpactPolicy` directions and disabled-edge exclusion, with one budget for the story, the scene and the inspector (`IMPACT_OPTIONS`: depth 3, 200 hits). Witness highlights use the exact edge IDs traversed by each result, not every edge induced between involved nodes.

## Public-content audit

The source and derived JSON contain synthetic `Acme` identifiers and relative test paths only. A case-insensitive scan for known organization, customer, developer and absolute-host markers returned no matches. No raw source files, private screenshots, credentials, cookies, host paths, Neo4j data or internal presentation material are included.

Before replacing the specimen, repeat the audit against the new payload. Never use a real customer scan for this public site.
