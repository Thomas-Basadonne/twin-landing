/**
 * Page copy in English (default) and Italian. Every number is either derived from the bundled
 * world at runtime or describes a released Twin capability; nothing here is a benchmark.
 * Code vocabulary (relation types, symbol kinds, file names) stays as Twin emits it.
 */

export type Lang = 'en' | 'it';
export const LANGS: Lang[] = ['en', 'it'];
export const DEFAULT_LANG: Lang = 'en';

export type ChapterId = 'read' | 'twin' | 'impact' | 'unknowns';
export type LayerId = 'config' | 'code' | 'api' | 'external';

export interface ChapterCopy {
  id: ChapterId;
  index: string;
  kicker: string;
  title: string;
  body: string;
  note?: string;
}

interface Counts {
  files: number;
  lines: number;
  nodes: number;
  edges: number;
}

export interface Copy {
  meta: { title: string; description: string };
  nav: {
    skip: string;
    home: string;
    menu: string;
    close: string;
    primary: string;
    links: Array<[string, string]>;
    status: string;
    language: string;
  };
  hero: {
    eyebrow: string;
    /** First line, then the second line before the emphasised word, then the word. */
    title: [string, string, string];
    lede: string;
    stack: string;
    primary: string;
    secondary: string;
    specimen: (counts: Counts) => string;
    scrollCue: string;
  };
  chapters: ChapterCopy[];
  details: {
    files: { php: string; xml: string; graphql: string; pwa: string };
    layers: Record<LayerId, string>;
    relations: string;
    impact: (hits: number, excluded: number, depth: number) => [string, string];
    depth: string;
  };
  reasons: Record<string, string>;
  explore: { kicker: string; title: string; body: string; fallback: string };
  scene: {
    selected: string;
    noRelations: string;
    more: (count: number) => string;
    module: string;
    pwa: string;
    belowGlass: string;
    layers: Record<Exclude<LayerId, 'external'>, string>;
    unresolved: (count: number) => string;
    origin: string;
    depth: string;
  };
  inspector: {
    label: string;
    find: string;
    placeholder: string;
    noResult: string;
    idle: string;
    clear: string;
    back: (name: string) => string;
    external: string;
    trace: string;
    hideTrace: string;
    dependents: (count: number, known: boolean) => string;
    within: (depth: number) => string;
    excluded: (count: number) => string;
    noneFound: string;
    potential: string;
    uses: string;
    usedBy: string;
    occurrences: (count: number) => string;
    noOutgoing: string;
    noIncoming: string;
    line: string;
    steps: (count: number) => string;
    layers: Record<LayerId, string>;
  };
  engine: {
    kicker: string;
    title: string;
    steps: Array<{ name: string; detail: string }>;
    /** Around `graph.json` and `file:line`, which stay as code. */
    contract: [string, string];
  };
  scope: {
    kicker: string;
    title: string;
    today: { label: string; title: string; body: string };
    nextLabel: string;
    next: Array<{ title: string; body: string }>;
  };
  limits: { kicker: string; title: string; items: Array<{ title: string; body: string }> };
  close: {
    title: string;
    body: string;
    cta: string;
    specimen: (files: number) => string;
  };
}

const plural = (count: number, one: string, many: string) => (count === 1 ? one : many);

const en: Copy = {
  meta: {
    title: 'Twin — your codebase has a twin',
    description:
      'Twin is local code intelligence. Ask it how part of a project works and it answers in plain words, pointing to the file and line behind every link, with no LLM involved. First stack: Magento 2 and Adobe Commerce; next, more stacks and the whole team.',
  },
  nav: {
    skip: 'Skip to content',
    home: 'Twin, back to top',
    menu: 'Menu',
    close: 'Close',
    primary: 'Primary',
    links: [
      ['#read', 'How it reads'],
      ['#impact', 'Impact'],
      ['#explore', 'Explore'],
      ['#limits', 'Limits'],
    ],
    status: 'v0.9.0 · internal tool',
    language: 'Language',
  },
  hero: {
    eyebrow: 'Twin · local code intelligence',
    title: ['Your codebase', 'has a', 'twin.'],
    lede: 'Ask it how part of your project works, and Twin answers in plain words, pointing to the file and line behind every link. It gets there by reading the source without running a line of it: what declares what, what depends on what, and what it cannot resolve.',
    stack: 'First stack: Magento 2 and Adobe Commerce',
    primary: 'Explore the twin',
    secondary: 'See how it reads',
    specimen: (c) =>
      `Live specimen: ${c.files} synthetic files · ${c.lines} lines · ${c.nodes} symbols · ${c.edges} relations`,
    scrollCue: 'Scroll to read it',
  },
  chapters: [
    {
      id: 'read',
      index: '01',
      kicker: 'Read, never run',
      title: 'It reads declarations. It never executes them.',
      body: 'Parsers walk the sources inside an offline, read-only container. Here, the Magento scanner reads PHP, XML, GraphQL SDL and PWA documents: no bootstrap, no database, no request to the running application. Amber marks the lines that declare something.',
      note: 'PHP through an AST parser · XML through DOM/XPath · SDL and PWA operations as documents',
    },
    {
      id: 'twin',
      index: '02',
      kicker: 'The twin',
      title: 'Each declaration drops through the glass.',
      body: 'Below the surface, every symbol becomes a node, still tied by a thread to its line. Preferences, plugins, observers, resolvers and PWA operations become directed relations you can follow both ways.',
    },
    {
      id: 'impact',
      index: '03',
      kicker: 'Potential impact',
      title: 'Ask what may move with Catalog.',
      body: 'Twin walks a typed policy toward dependents and configuration. Every hit carries the witness path that justifies it. The disabled plugin declaration is excluded, and the exclusion is reported.',
      note: 'Potential, not a prediction. No path found does not prove there is no dependency.',
    },
    {
      id: 'unknowns',
      index: '04',
      kicker: 'Unknowns',
      title: 'What it cannot resolve stays on the page.',
      body: 'Some declarations cannot be resolved statically: a resolver class that is not derivable, an argument that is not a class. Twin records each one with its reason and line instead of inventing an edge.',
    },
  ],
  details: {
    files: {
      php: 'PHP classes',
      xml: 'Magento XML',
      graphql: 'GraphQL schemas',
      pwa: 'PWA operations',
    },
    layers: {
      code: 'PHP symbols',
      config: 'configuration',
      api: 'GraphQL and PWA',
      external: 'external references',
    },
    relations: 'directed relations',
    impact: (hits, excluded, depth) => [
      `${hits} potential ${plural(hits, 'dependent', 'dependents')}`,
      ` · ${excluded} disabled ${plural(excluded, 'declaration', 'declarations')} excluded · depth ≤ ${depth}`,
    ],
    depth: 'depth',
  },
  reasons: {
    resolver_not_derivable: 'resolver class not derivable',
    argument_not_a_class: 'argument is not a class',
    field_not_in_schema: 'field not in schema',
    parent_type_unresolved: 'parent type unresolved',
    sdl_construct_unsupported: 'SDL construct not supported',
  },
  explore: {
    kicker: 'Explore',
    title: 'The twin is yours to turn.',
    body: 'Point at a node to see its relations, click to open it, drag to turn the twin.',
    fallback: 'Search a symbol to read its evidence, its relations and its potential impact.',
  },
  scene: {
    selected: 'selected',
    noRelations: 'no resolved relations',
    more: (count) => `+${count} more · click to inspect`,
    module: 'Magento module',
    pwa: 'PWA operations',
    belowGlass: 'below the glass',
    layers: { config: 'configuration', code: 'PHP symbols', api: 'GraphQL and PWA' },
    unresolved: (count) => `${count} × unresolved`,
    origin: 'origin',
    depth: 'depth',
  },
  inspector: {
    label: 'Twin inspector',
    find: 'Find a symbol',
    placeholder: 'Catalog, plugin, acmeCatalog…',
    noResult: 'No symbol in this module.',
    idle: 'Pick a node in the twin, or start from one of these.',
    clear: 'Clear selection',
    back: (name) => `← Back to ${name}`,
    external: 'External reference: named by the code, not declared in this repository.',
    trace: 'Trace potential impact',
    hideTrace: 'Hide potential impact',
    dependents: (count, known) =>
      `${known ? count : `${count}+`} potential ${plural(count, 'dependent', 'dependents')}`,
    within: (depth) => `within ${depth} steps`,
    excluded: (count) =>
      ` · ${count} disabled ${plural(count, 'declaration', 'declarations')} excluded`,
    noneFound: 'No dependent found by the policy. That is not proof that none exists.',
    potential: 'Potential, not a prediction.',
    uses: 'Uses',
    usedBy: 'Used by',
    occurrences: (count) => `${count} occurrences`,
    noOutgoing: 'No outgoing relation resolved.',
    noIncoming: 'Nothing in this module points here.',
    line: 'line',
    steps: (count) => `${count} ${plural(count, 'step', 'steps')}`,
    layers: {
      config: 'configuration',
      code: 'PHP',
      api: 'GraphQL / PWA',
      external: 'external reference',
    },
  },
  engine: {
    kicker: 'Under the glass',
    title: 'From source files to a graph that stays on your machine.',
    steps: [
      {
        name: 'Repository',
        detail:
          'PHP, Magento XML, GraphQL SDL and static PWA documents mounted read-only, plus Jira tickets if you connect them.',
      },
      {
        name: 'Static scanners',
        detail: 'PHP parsing, DOM/XPath and bounded consumer discovery in an offline container.',
      },
      {
        name: 'Versioned payload',
        detail:
          'Typed node IDs, directed occurrences, relative evidence and unresolved diagnostics.',
      },
      {
        name: 'Local graph',
        detail: 'An atomic Neo4j import with explicit external stubs and no hidden runtime claims.',
      },
      {
        name: 'Explorer, Assistant and MCP',
        detail:
          'Search, maps, Explain, potential Impact, questions in plain words and read-only tools for local AI agents.',
      },
    ],
    contract: [
      'schema v1 · typed identities · relative',
      'evidence · unresolved reasons · no LLM anywhere in the pipeline',
    ],
  },
  scope: {
    kicker: 'Scope',
    title: 'One map. A scanner per stack, a plugin per tool.',
    today: {
      label: 'Available today',
      title: 'Magento 2 and Adobe Commerce',
      body: 'PHP, dependency-injection and event XML, REST routes, GraphQL schemas and PWA operations, read statically and joined into one graph. Jira tickets link to the code with the evidence for each link, and AI assistants read the same graph over MCP.',
    },
    nextLabel: 'Direction, not a release',
    next: [
      {
        title: 'More stacks',
        body: 'Salesforce Commerce Cloud, Adobe Experience Manager and Drupal, each read by its own scanner into the same map, built with the team that knows the stack.',
      },
      {
        title: 'Team tools as plugins',
        body: 'Jira is connected today. Confluence and SharePoint would link specifications and documents to the code they describe.',
      },
      {
        title: 'The whole team',
        body: 'Functional analysts and PMs could find out how a feature works on their own, without waiting for a developer.',
      },
      {
        title: 'Release history',
        body: 'Comparing scans would show what changed between releases and which tickets asked for it.',
      },
      {
        title: 'Every project, one place',
        body: 'All of a company’s projects from one entry point, each kept separate.',
      },
    ],
  },
  limits: {
    kicker: 'Limits',
    title: 'Precise about what it knows. Explicit about what it does not.',
    items: [
      {
        title: 'Declarations, not execution',
        body: 'A resolved relation is read statically. It is not a trace, a runtime guarantee or an automatic bug verdict.',
      },
      {
        title: 'A bounded view, not omniscience',
        body: 'No path found does not prove that no dependency exists. Saturated budgets and unknown totals stay explicit.',
      },
      {
        title: 'One stack today',
        body: 'Magento 2 and Adobe Commerce are the only scanner today, and the Assistant answers in Italian. Other stacks, cross-repository analysis, release diffs and LLM answers are not current capabilities.',
      },
    ],
  },
  close: {
    title: 'Read the system through its relations.',
    body: 'Twin is an internal tool. It runs locally on macOS against a read-only copy of your repository, with no LLM anywhere. There is no hosted workspace and no public download on this page.',
    cta: 'Back to the twin',
    specimen: (files) =>
      `Specimen: ${files} synthetic fixture files scanned by Twin v0.8.0 · graph`,
  },
};

const it: Copy = {
  meta: {
    title: 'Twin — il tuo codice ha un twin',
    description:
      'Twin è code intelligence locale. Gli chiedi come funziona una parte del progetto e risponde in parole semplici, indicando file e riga di ogni collegamento, senza nessun LLM. Primo stack: Magento 2 e Adobe Commerce; poi altri stack e tutto il team.',
  },
  nav: {
    skip: 'Vai al contenuto',
    home: 'Twin, torna all’inizio',
    menu: 'Menu',
    close: 'Chiudi',
    primary: 'Principale',
    links: [
      ['#read', 'Come legge'],
      ['#impact', 'Impatto'],
      ['#explore', 'Esplora'],
      ['#limits', 'Limiti'],
    ],
    status: 'v0.9.0 · strumento interno',
    language: 'Lingua',
  },
  hero: {
    eyebrow: 'Twin · code intelligence locale',
    title: ['Il tuo codice', 'ha un', 'twin.'],
    lede: 'Chiedigli come funziona una parte del progetto: Twin risponde in parole semplici, indicando file e riga di ogni collegamento. Ci arriva leggendo il codice senza eseguirne una riga: cosa dichiara cosa, cosa dipende da cosa e cosa non riesce a risolvere.',
    stack: 'Primo stack: Magento 2 e Adobe Commerce',
    primary: 'Esplora il twin',
    secondary: 'Guarda come legge',
    specimen: (c) =>
      `Campione dal vivo: ${c.files} file sintetici · ${c.lines} righe · ${c.nodes} simboli · ${c.edges} relazioni`,
    scrollCue: 'Scorri per leggerlo',
  },
  chapters: [
    {
      id: 'read',
      index: '01',
      kicker: 'Legge, non esegue',
      title: 'Legge le dichiarazioni. Non le esegue mai.',
      body: 'I parser percorrono i sorgenti in un container offline e in sola lettura. Qui lo scanner Magento legge PHP, XML, GraphQL SDL e documenti PWA: nessun bootstrap, nessun database, nessuna richiesta all’applicazione in esecuzione. L’ambra segna le righe che dichiarano qualcosa.',
      note: 'PHP con un parser AST · XML con DOM/XPath · SDL e operazioni PWA come documenti',
    },
    {
      id: 'twin',
      index: '02',
      kicker: 'Il twin',
      title: 'Ogni dichiarazione scende attraverso il vetro.',
      body: 'Sotto la superficie ogni simbolo diventa un nodo, ancora legato da un filo alla sua riga. Preference, plugin, observer, resolver e operazioni PWA diventano relazioni orientate, da seguire in entrambe le direzioni.',
    },
    {
      id: 'impact',
      index: '03',
      kicker: 'Impatto potenziale',
      title: 'Chiedi cosa potrebbe muoversi con Catalog.',
      body: 'Twin percorre una policy tipizzata verso dipendenti e configurazione. Ogni risultato porta con sé il percorso testimone che lo giustifica. La dichiarazione del plugin disabilitato è esclusa, e l’esclusione viene riportata.',
      note: 'Potenziale, non una previsione. Se non trova un percorso, non prova che la dipendenza non esista.',
    },
    {
      id: 'unknowns',
      index: '04',
      kicker: 'Incognite',
      title: 'Ciò che non riesce a risolvere resta sulla pagina.',
      body: 'Alcune dichiarazioni non si possono risolvere staticamente: una classe resolver non derivabile, un argomento che non è una classe. Twin le registra una per una con motivo e riga, invece di inventare un arco.',
    },
  ],
  details: {
    files: {
      php: 'classi PHP',
      xml: 'XML Magento',
      graphql: 'schemi GraphQL',
      pwa: 'operazioni PWA',
    },
    layers: {
      code: 'simboli PHP',
      config: 'configurazione',
      api: 'GraphQL e PWA',
      external: 'riferimenti esterni',
    },
    relations: 'relazioni orientate',
    impact: (hits, excluded, depth) => [
      `${hits} ${plural(hits, 'dipendente potenziale', 'dipendenti potenziali')}`,
      ` · ${excluded} ${plural(excluded, 'dichiarazione disabilitata esclusa', 'dichiarazioni disabilitate escluse')} · profondità ≤ ${depth}`,
    ],
    depth: 'profondità',
  },
  reasons: {
    resolver_not_derivable: 'classe resolver non derivabile',
    argument_not_a_class: 'l’argomento non è una classe',
    field_not_in_schema: 'campo assente dallo schema',
    parent_type_unresolved: 'tipo padre non risolto',
    sdl_construct_unsupported: 'costrutto SDL non supportato',
  },
  explore: {
    kicker: 'Esplora',
    title: 'Il twin è nelle tue mani.',
    body: 'Punta un nodo per vederne le relazioni, cliccalo per aprirlo, trascina per ruotare il twin.',
    fallback: 'Cerca un simbolo per leggerne evidenze, relazioni e impatto potenziale.',
  },
  scene: {
    selected: 'selezionato',
    noRelations: 'nessuna relazione risolta',
    more: (count) => `+${count} ${plural(count, 'altra', 'altre')} · clicca per ispezionare`,
    module: 'Modulo Magento',
    pwa: 'Operazioni PWA',
    belowGlass: 'sotto il vetro',
    layers: { config: 'configurazione', code: 'simboli PHP', api: 'GraphQL e PWA' },
    unresolved: (count) => `${count} × non risolto`,
    origin: 'origine',
    depth: 'profondità',
  },
  inspector: {
    label: 'Inspector di Twin',
    find: 'Cerca un simbolo',
    placeholder: 'Catalog, plugin, acmeCatalog…',
    noResult: 'Nessun simbolo in questo modulo.',
    idle: 'Scegli un nodo nel twin, oppure parti da uno di questi.',
    clear: 'Annulla la selezione',
    back: (name) => `← Torna a ${name}`,
    external: 'Riferimento esterno: citato dal codice, non dichiarato in questo repository.',
    trace: 'Traccia l’impatto potenziale',
    hideTrace: 'Nascondi l’impatto potenziale',
    dependents: (count, known) =>
      `${known ? count : `${count}+`} ${plural(count, 'dipendente potenziale', 'dipendenti potenziali')}`,
    within: (depth) => `entro ${depth} passi`,
    excluded: (count) =>
      ` · ${count} ${plural(count, 'dichiarazione disabilitata esclusa', 'dichiarazioni disabilitate escluse')}`,
    noneFound: 'La policy non trova dipendenti. Non è la prova che non ne esistano.',
    potential: 'Potenziale, non una previsione.',
    uses: 'In uscita',
    usedBy: 'In entrata',
    occurrences: (count) => `${count} occorrenze`,
    noOutgoing: 'Nessuna relazione in uscita risolta.',
    noIncoming: 'Niente in questo modulo punta qui.',
    line: 'riga',
    steps: (count) => `${count} ${plural(count, 'passo', 'passi')}`,
    layers: {
      config: 'configurazione',
      code: 'PHP',
      api: 'GraphQL / PWA',
      external: 'riferimento esterno',
    },
  },
  engine: {
    kicker: 'Sotto il vetro',
    title: 'Dai file sorgente a un grafo che resta sulla tua macchina.',
    steps: [
      {
        name: 'Repository',
        detail:
          'PHP, XML Magento, GraphQL SDL e documenti PWA statici montati in sola lettura, più i ticket Jira se li colleghi.',
      },
      {
        name: 'Scanner statici',
        detail: 'Parsing PHP, DOM/XPath e discovery limitata dei consumer in un container offline.',
      },
      {
        name: 'Payload versionato',
        detail:
          'ID dei nodi tipizzati, occorrenze orientate, evidenze relative e diagnostiche dei non risolti.',
      },
      {
        name: 'Grafo locale',
        detail:
          'Import atomico in Neo4j, con stub esterni espliciti e nessuna affermazione runtime nascosta.',
      },
      {
        name: 'Explorer, Assistente e MCP',
        detail:
          'Ricerca, mappe, Spiega, Impatto potenziale, domande in parole semplici e strumenti in sola lettura per agenti AI locali.',
      },
    ],
    contract: [
      'schema v1 · identità tipizzate · evidenze relative',
      '· motivi dei non risolti · nessun LLM in tutta la pipeline',
    ],
  },
  scope: {
    kicker: 'Perimetro',
    title: 'Una mappa. Uno scanner per stack, un plugin per strumento.',
    today: {
      label: 'Disponibile oggi',
      title: 'Magento 2 e Adobe Commerce',
      body: 'PHP, XML di dependency injection ed eventi, route REST, schemi GraphQL e operazioni PWA, letti staticamente e uniti in un unico grafo. I ticket Jira si collegano al codice con la prova di ogni collegamento, e gli assistenti AI leggono lo stesso grafo via MCP.',
    },
    nextLabel: 'Direzione, non un rilascio',
    next: [
      {
        title: 'Altri stack',
        body: 'Salesforce Commerce Cloud, Adobe Experience Manager e Drupal, ciascuno letto dal proprio scanner nella stessa mappa, costruito con il team che conosce lo stack.',
      },
      {
        title: 'Strumenti del team come plugin',
        body: 'Jira è già collegato. Con Confluence e SharePoint anche specifiche e documenti rimanderebbero al codice che descrivono.',
      },
      {
        title: 'Tutto il team',
        body: 'Analisti funzionali e PM potrebbero capire da soli come funziona una feature, senza aspettare uno sviluppatore.',
      },
      {
        title: 'Storico dei rilasci',
        body: 'Confrontando le scansioni si vedrebbe cosa è cambiato tra un rilascio e l’altro e quali ticket l’hanno richiesto.',
      },
      {
        title: 'Tutti i progetti, un solo posto',
        body: 'I progetti dell’azienda da un unico accesso, ciascuno separato.',
      },
    ],
  },
  limits: {
    kicker: 'Limiti',
    title: 'Preciso su ciò che sa. Esplicito su ciò che non sa.',
    items: [
      {
        title: 'Dichiarazioni, non esecuzione',
        body: 'Una relazione risolta è letta staticamente. Non è una traccia, una garanzia a runtime né un verdetto automatico sui bug.',
      },
      {
        title: 'Una vista limitata, non onnisciente',
        body: 'Se non trova un percorso, non prova che la dipendenza non esista. Budget saturi e totali ignoti restano espliciti.',
      },
      {
        title: 'Un solo stack, oggi',
        body: 'Oggi l’unico scanner è per Magento 2 e Adobe Commerce, e l’Assistente risponde in italiano. Altri stack, analisi tra repository, diff tra release e risposte LLM non sono capacità attuali.',
      },
    ],
  },
  close: {
    title: 'Leggi il sistema attraverso le sue relazioni.',
    body: 'Twin è uno strumento interno. Gira in locale su macOS, su una copia in sola lettura del tuo repository, senza nessun LLM. Non c’è un workspace ospitato né un download pubblico in questa pagina.',
    cta: 'Torna al twin',
    specimen: (files) =>
      `Campione: ${files} file di fixture sintetiche scansionati da Twin v0.8.0 · grafo`,
  },
};

export const COPY: Record<Lang, Copy> = { en, it };
