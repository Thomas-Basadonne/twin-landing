# Twin — evidence-based product brief

## Product in one sentence

Twin is local code intelligence: it reads a codebase statically and turns it into a map of how its parts connect, which developers and their AI assistants can search, inspect and explain without an LLM. Every relation points back to a file and line.

Its first and only released scanner covers Magento 2 and Adobe Commerce: PHP, XML, GraphQL and PWA analysis becomes a local Neo4j knowledge graph. The site presents Twin as code intelligence with Magento as the first stack, never as a Magento-only product, and never as a multi-stack product today.

## Why it exists

Magento architecture is distributed across PHP declarations, dependency-injection XML, plugins, events, REST routes, GraphQL schema and PWA consumers. Reading files individually hides those relationships. Manual architecture maps drift and onboarding often depends on interrupting people who already know the system.

Twin reconstructs a navigable, evidence-backed model from the repository itself. Its job is orientation and understanding, not runtime observability or automated bug detection.

## Source and maturity boundary

The product source reviewed for this site is the private Twin repository at released `main` commit `8e105d02e7044dce4130e27502fd7f40a6d3406a` (`v0.8.0`). Primary sources: `README.md`, `IDEA.md`, `docs/ARCHITECTURE.md`, `docs/KNOWLEDGE-MODEL.md`, `docs/DECISIONS.md`, `docs/UI.md` and `docs/SCANNER-RUN.md`.

`origin/develop` was at `5ac3481aabcaa751aeac7d3402d9802a57af6217` during discovery. It contains later work including Jira context and Leiden clustering. Those changes are not presented as released product capabilities on this site.

Twin is currently an internal tool, driven through a guided macOS/Docker flow. The product UI and Assistant are Italian. This public site uses English for a broader technical audience, but does not imply public product availability, hosted access, a demo account or open-source licensing.

## Implemented capabilities safe to communicate

- Guided local setup for a chosen Magento repository, with preflight, explicit confirmation and scan status.
- Static PHP extraction for classes, interfaces, traits, enums, methods, properties, dependencies and supported call sites.
- Magento discovery for preferences, virtual types, plugins, observers, events, REST routes and GraphQL resolver declarations.
- Static GraphQL/PWA consumer discovery for operations, fragments, spreads and recognized field usage.
- A versioned graph payload with typed identities, directed physical relations, relative file/line evidence, external references and explicit unresolved gaps.
- Atomic, idempotent import into a local Neo4j graph for an unchanged payload. Import does not prune a different snapshot.
- Explorer search, global graph overview, grouping, symbol inspection, local multigraph navigation and evidence.
- Deterministic Explain and potential Impact readings from graph queries and typed policies; no LLM.
- A local, read-only MCP stdio server exposing bounded graph-reading tools.
- Read-only target mounts, an offline scanner container, loopback-only host bindings and private instance data.

## What the graph means

The graph represents declarations and statically resolved relationships. It does not represent an execution trace. `resolved` is not proof of runtime behavior; a found path is not proof that no other dependency exists.

Physical relations retain direction and occurrence identity. Visual grouping is a reversible presentation layer, not new physical architecture. External references remain distinguishable from code analyzed inside the target. Ambiguity produces an unresolved diagnostic with a reason and evidence instead of an invented edge.

Explain narrates declarations. Impact identifies potential dependents according to a typed policy, with reasons and witness paths. Neither claims that a change will definitely break runtime behavior.

## Audience and use cases

Primary audience: developers joining or working in an existing Magento codebase, especially where custom modules, XML configuration and a PWA frontend need to be understood together.

Concrete jobs:

1. Find a class, field, endpoint or operation without already knowing its path.
2. Understand which declarations and relationships surround a symbol.
3. Move between a global architectural view and a symbol's local neighborhood.
4. Follow evidence back to relative source file and line.
5. Ask what a declaration does or what could potentially depend on a change.
6. Let a local agent read the same bounded graph through MCP without exposing the target filesystem.

## Differentiation

Twin is not a universal code indexer, a hosted AI coding agent, a code city, a runtime tracer or a generic chatbot. Its credible differentiation is the combination of Magento-aware static discovery, PHP-to-PWA relationships, local/private operation, deterministic answers and explicit uncertainty.

GitNexus/Akon and Grappl are useful comparison points, but their broader or different promises must not be copied into Twin's positioning.

## Positioning adopted from the product brief and deck

The neutral product brief and deck (private presentation sources kept in the Twin repository's local, untracked presentation folder) define the product's public voice. The site adopts their positioning, not their files: no deck asset, screenshot or illustrative ticket is copied here.

- **Core promise:** "Know the code before you change it." Every answer points back to the exact file and line it came from.
- **Scope:** "Available today for Magento / Adobe Commerce. Next: any stack, every project." On the site this becomes the hero line _First stack: Magento 2 and Adobe Commerce_ and the **Scope** section, _One engine. A scanner per stack._, where the "next" items are labelled _Direction, not a release_.
- **Expansion model:** "Each new technology needs its own scanner, not a new product. A scanner per stack, built with the team that knows it." Followed by "Every project, one place" and "A shared asset ... for people and AI assistants".
- **Method:** "Start with a question. Follow the relationships. Verify at the source." The landing's chapters follow the same order: read, relate, trace and verify.
- **Trust:** runs locally, no AI in the engine, shows its sources, honest about limits. These match the released implementation.

Not adopted, and why:

- **Ticket → code (Jira):** listed in the brief, but Jira context is on `develop`, not in released `v0.8.0`. It stays off the site until released.
- **Pilot metrics:** the brief proposes a measured pilot with no promised figure. The site makes no productivity claim.
- **Deck narrative:** the deck's question-led story, _Where does the delivery estimate come from?_, is a strong candidate for a future chapter. It would need a synthetic fixture that contains that feature. The current specimen does not, so the site does not stage it.

## Long-term vision, clearly not current product

The strategy document proposes broader compatibility, incremental analysis, snapshot comparisons, richer architectural analyses and eventually modular scanners for other stacks. These are candidates requiring separate decisions. The original vision also points from onboarding toward a broader project-intelligence platform. None of these roadmap items should appear as available features.

## Demonstration data and public-safety constraint

No customer repository, customer graph, host path, credential, private screenshot or internal presentation is a public site asset.

On 2026-11-30 the released scanner was run locally against Twin's own synthetic `tests/fixtures` tree. The real output contained:

- 340 nodes;
- 211 directed edges across 16 relation types;
- 67 unresolved diagnostics;
- 68 selected files, 67 processed and one intentional parse failure in the fixture corpus.

The scan completed without source execution, database access or LLM use. Its graph SHA-256 was `94c23c500a231d9af5a20f67e1f1fbc1f930919bff6796bf4bd89e1d86cd9818`. The website may derive a static specimen from this synthetic output after auditing identifiers and paths. Counts must always be labeled as this specimen, never as product performance or customer scale.

## Site positioning and honest calls to action

Headline: **Your codebase has a twin.** Eyebrow: _local code intelligence_. Scope line: _First stack: Magento 2 and Adobe Commerce_.

The primary action is an on-page interactive specimen. Secondary actions explain the engine and the product's current boundaries. No signup, trial, booking, download or public product-repository link is promised. The public repository linked from the site is the website's own source, not the private product codebase.
