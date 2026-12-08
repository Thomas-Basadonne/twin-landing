# Twin — evidence-based product brief

## Product in one sentence

Twin is local code intelligence: it reads a codebase statically and turns it into a map of how its parts connect, which developers and their AI assistants can search, inspect and explain without an LLM. Every relation points back to a file and line.

Its first and only released scanner covers Magento 2 and Adobe Commerce: PHP, XML, GraphQL and PWA analysis becomes a local Neo4j knowledge graph. The site presents Twin as code intelligence with Magento as the first stack, never as a Magento-only product, and never as a multi-stack product today.

## Why it exists

Magento architecture is distributed across PHP declarations, dependency-injection XML, plugins, events, REST routes, GraphQL schema and PWA consumers. Reading files individually hides those relationships. Manual architecture maps drift and onboarding often depends on interrupting people who already know the system.

Twin reconstructs a navigable, evidence-backed model from the repository itself. Its job is orientation and understanding, not runtime observability or automated bug detection.

## Source and maturity boundary

The product source reviewed for this site's copy is the private Twin repository at released `main` commit `6f7ff78a48e433e3483c19ca300dca026db2b5dd` (`v0.9.0`), which adds Jira context to the `v0.8.0` feature set. Primary sources: `README.md`, `IDEA.md`, `docs/ARCHITECTURE.md`, `docs/KNOWLEDGE-MODEL.md`, `docs/DECISIONS.md`, `docs/UI.md`, `docs/JIRA.md`, `docs/MCP.md`, `docs/SCANNER-RUN.md` and `assistant-ui/README.md`.

The interactive specimen is still the real `v0.8.0` scan described below; the scanner output it shows did not change in `v0.9.0`, so its provenance label stays `v0.8.0`.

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
- An Assistant that takes questions in plain Italian ("come funziona …", "cosa succede se modifico …"), recognises the intent with rules, not a model, and narrates the graph's answer with its evidence.
- Optional Jira context: tickets read through a private token, linked to the code with an evidence and a strength for each link, shown in the Explorer and the Assistant. Jira is not exposed over MCP.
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
- **Ask, then verify:** the brief's opening, "How does it work? Ask Twin.", becomes the first sentence of the hero lede. The headline _Your codebase has a twin._ stays as the site's own line.
- **Scope:** "Available today for Magento / Adobe Commerce, with Jira tickets linked to the code and AI assistants over MCP." On the site this is the hero line _First stack: Magento 2 and Adobe Commerce_ and the **Scope** section, _One map. A scanner per stack, a plugin per tool._, where the "next" items are labelled _Direction, not a release_.
- **Direction:** more stacks (Salesforce Commerce Cloud, Adobe Experience Manager, Drupal), team tools as plugins (Confluence, SharePoint), the whole team including functional analysts and PMs, release history, every project in one place. The named stacks are platforms the delivery teams already work on; none is presented as available.
- **Method:** "Start with a question. Follow the relationships. Verify at the source." The landing's chapters follow the same order: read, relate, trace and verify.
- **Trust:** runs locally, no AI in the engine, shows its sources, honest about limits. These match the released implementation.

Not adopted, and why:

- **Pilot metrics:** the brief proposes a measured pilot with no promised figure. The site makes no productivity claim.
- **Deck narrative:** the brief's worked example, _How does deliveryEstimate work?_, is a strong candidate for a future chapter. It would need a synthetic fixture that contains that feature. The current specimen does not, so the site does not stage it.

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
