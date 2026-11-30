# Art direction — Surface and Twin

## The idea

Twin is a digital twin of a codebase; Magento is its first stack. The site shows that literally: **the code is a surface, and its structure is the twin beneath it.**

Thirty real source files, printed as sheets of paper, lie on a pane of dark glass. Twin reads them, and every declaration drops through the glass as a node, still tied by a thread to the line that declares it. Below the surface, those nodes connect into the structure a developer cannot see by reading files one at a time. After the scan, the camera follows them through the glass: the structure is watched from below, with the code as its ceiling.

The page is one continuous scene that changes state as you scroll, not a sequence of separate visuals.

## Why this direction, and not the first one

The first implementation was a generic floating knowledge graph with editorial panels. In practice it read as a weaker version of GitNexus/Akon Labs: dark space, glowing particles and a network globe. That language belongs to agent-context tools and says nothing specific about Twin.

The surface/twin metaphor is product-native:

- the name is _Twin_, and the product is literally a static twin of a repository;
- Twin's core promise is **evidence**: every relation points back to a file and a line. The thread from line to node depicts that promise exactly;
- static analysis reads declarations without executing them: paper is the right material, because nothing on it runs;
- unknowns stay visible: dashed amber threads that fall from their line and end in nothing.

Three directions were compared before the rebuild:

| Direction                                                        | Verdict                                                                                                                         |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Neural galaxy (network globe, particles, bloom)                  | Rejected: it is the competitor's language and visual noise without evidence.                                                    |
| Blueprint/CAD (orthographic plans, measurement lines)            | Rejected: credible but cold; it makes Magento look like architecture drawings and does not show the jump from file to relation. |
| **Surface and twin (paper sheets above glass, structure below)** | Selected: original, literal to the product, and every visual element has a factual meaning.                                     |

## Influences, transformed

- **Lusion/Devin, Igloo:** one persistent 3D stage whose state is driven by scroll. Taken: continuity and camera choreography. Not taken: their abstract objects.
- **Cyera, Zentry:** cinematic darkness with one disciplined accent. Taken: restraint. Not taken: spectacle without information.
- **motionsites / landdding / godly trends:** oversized editorial type and an object that carries the page. Taken: a serif display at poster scale and one hero object, the ream of source files.
- **60fps.design:** micro-interaction economy on mobile. Taken: single-column bottom copy, tap-to-inspect and no hover dependency.
- **Resend:** developer-credible copy and calm UI. Taken: precise wording and the honest "potential, not a prediction" notes.

## Visual system

- **Palette:** warm ink `#0b0c0a`, paper `#ebe6db`, bone text `#efe8da`. One signal colour, `#ff5b1f`, reserved for impact and the scan. Semantic node colours are sage for configuration, bone for PHP, steel blue for GraphQL/PWA and hollow stone for externals. Unknowns use amber `#e3b661`. No violet and no gradients-as-decoration.
- **Type:** Newsreader for display (optical-size serif, italic for the word _twin_), Geist for UI and body copy, and Geist Mono for code, evidence and labels. The editorial serif sets Twin apart from the usual sans-only developer-tool aesthetic, while mono keeps it technical.
- **Material:** paper is unlit, with a faint head-to-foot gradient and a soft contact shadow. Glass is a defined pane with a crisp rim, sparse crosshair ticks, a Fresnel sheen and a faint reflection of the paper. Bloom is held above 1.0 luminance, so only the signal glows.
- **Motion:** camera moves happen between chapters, never while copy is being read. Content completes while its chapter is pinned. Relations pulse from source to target, so direction is visible. Reduced motion removes damping, drift, pulses and smooth scrolling, while keeping every state reachable.

## What must stay true

- Every number on the page is computed from the bundled specimen at build/run time.
- Every highlighted line, thread and relation corresponds to a real node, edge or diagnostic in a real Twin v0.8.0 scan of synthetic fixtures.
- Impact is labelled _potential_; the empty-result case says that no path found is not proof of independence.
