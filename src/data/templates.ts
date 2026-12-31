export interface DiagramTemplate {
  id: string;
  name: string;
  diagramType: string;
  summary: string;
  code: string;
}

export interface GrammarRule {
  title: string;
  syntax: string;
  description: string;
}

export interface GrammarGuideSection {
  diagramKey: string;
  label: string;
  headerSyntax: string;
  rules: GrammarRule[];
}

export const DEFAULT_CODE = `flowchart TD
  Start([Draft Mermaid Code]) --> Parse{Grammar Valid?}
  Parse -- Yes --> Render[Render Live SVG]
  Parse -- No --> Inspect[Check Line Diagnostic]
  Inspect --> Fix[Fix Syntax Issue]
  Fix --> Parse
  Render --> Export([Copy or Download])
`;

export const DIAGRAM_TEMPLATES: DiagramTemplate[] = [
  {
    id: 'flowchart',
    name: 'Flowchart',
    diagramType: 'flowchart',
    summary: 'Decision branches, node shapes, and subgraphs',
    code: `flowchart LR
  subgraph Client
    A([User Request]) --> B[Validate Payload]
  end

  subgraph Backend
    B --> C{Authorized?}
    C -- Yes --> D[(Database)]
    C -- No --> E[Return 401]
    D --> F[Return 200 JSON]
  end
`,
  },
  {
    id: 'sequence',
    name: 'Sequence Diagram',
    diagramType: 'sequence',
    summary: 'Actors, async arrows, loops, and alt blocks',
    code: `sequenceDiagram
  autonumber
  actor User
  participant App as Web Client
  participant API as Auth API

  User->>App: Submit credentials
  App->>API: POST /sessions
  alt Valid credentials
    API-->>App: 200 OK (JWT token)
    App-->>User: Open workspace
  else Invalid credentials
    API-->>App: 401 Unauthorized
    App-->>User: Show inline error
  end
`,
  },
  {
    id: 'class',
    name: 'Class Diagram',
    diagramType: 'class',
    summary: 'Classes, typed fields, methods, and inheritance',
    code: `classDiagram
  class Document {
    +String id
    +String title
    +Date updatedAt
    +validate() Boolean
  }
  class MermaidDoc {
    +String source
    +String diagramType
    +renderSvg() String
  }
  class Diagnostic {
    +Number line
    +String message
  }

  Document <|-- MermaidDoc
  MermaidDoc "1" --> "0..*" Diagnostic : produces
`,
  },
  {
    id: 'state',
    name: 'State Machine',
    diagramType: 'state',
    summary: 'State transitions, composite states, and endpoints',
    code: `stateDiagram-v2
  [*] --> Idle
  Idle --> Editing : user types
  Editing --> Validating : debounce 180ms
  Validating --> Valid : parse ok
  Validating --> Error : syntax error
  Error --> Editing : fix line
  Valid --> Editing : edit code
  Valid --> [*] : export
`,
  },
  {
    id: 'er',
    name: 'ER Diagram',
    diagramType: 'er',
    summary: 'Database entities, attributes, and crow-foot cardinality',
    code: `erDiagram
  USER ||--o{ PROJECT : owns
  PROJECT ||--|{ DIAGRAM : contains
  DIAGRAM ||--o{ REVISION : tracks

  USER {
    uuid id PK
    string email UK
    string name
  }
  PROJECT {
    uuid id PK
    string title
  }
  DIAGRAM {
    uuid id PK
    string kind
    text source
  }
`,
  },
  {
    id: 'gantt',
    name: 'Gantt Schedule',
    diagramType: 'gantt',
    summary: 'Sections, task durations, and dependency chains',
    code: `gantt
  title Release 2.4 Delivery Plan
  dateFormat YYYY-MM-DD
  axisFormat %b %d

  section Design
    Architecture spec      :done,    d1, 2026-05-01, 4d
    UI wireframes          :active,  d2, after d1, 3d

  section Engineering
    Core parser module     :         e1, after d1, 6d
    Export pipeline        :         e2, after e1, 4d

  section Launch
    QA & grammar suite     :crit,    q1, after e2, 3d
`,
  },
  {
    id: 'mindmap',
    name: 'Mindmap',
    diagramType: 'mindmap',
    summary: 'Indentation-based hierarchy with shaped nodes',
    code: `mindmap
  root((Mermaid Grammar))
    Structure
      Diagram header
      Indentation rules
      Subgraph blocks
    Connections
      Solid arrows
      Dotted links
      Labeled edges
    Labels
      Quoted special text
      Markdown strings
`,
  },
  {
    id: 'pie',
    name: 'Pie Chart',
    diagramType: 'pie',
    summary: 'Simple proportional data breakdown with showData',
    code: `pie showData
  title Diagram Usage by Type
  "Flowcharts" : 46
  "Sequence Diagrams" : 28
  "ER Diagrams" : 14
  "State & Class" : 12
`,
  },
  {
    id: 'error-demo',
    name: 'Grammar Error Sample',
    diagramType: 'flowchart',
    summary: 'Intentional syntax issue to test line diagnostics',
    code: `flowchart TD
  Start([Begin Review]) --> Check[Validate Input (Strict)]
  Check -> Done[Publish]
`,
  },
];

export const GRAMMAR_GUIDE: GrammarGuideSection[] = [
  {
    diagramKey: 'flowchart',
    label: 'Flowchart',
    headerSyntax: 'flowchart TD  (TD, LR, RL, BT)',
    rules: [
      {
        title: 'Node shapes',
        syntax: 'A[Rectangle]  B(Rounded)  C([Stadium])  D{Decision}  E[(Database)]',
        description: 'Wrap labels with parentheses or special characters in quotes: A["Save (v2)"].',
      },
      {
        title: 'Arrows & links',
        syntax: 'A --> B   |   A -.-> B   |   A ==> B   |   A --- B',
        description: 'Use double dashes (-->) for arrows; single -> is invalid in flowcharts.',
      },
      {
        title: 'Edge labels',
        syntax: 'A -->|Yes| B   or   A -- Yes --> B',
        description: 'Attach text directly to transitions using pipe delimiters or dashed text.',
      },
      {
        title: 'Subgraph block',
        syntax: 'subgraph Title\n  A --> B\nend',
        description: 'Every subgraph must close with a matching lowercase end on its own line.',
      },
    ],
  },
  {
    diagramKey: 'sequence',
    label: 'Sequence',
    headerSyntax: 'sequenceDiagram',
    rules: [
      {
        title: 'Participants & aliases',
        syntax: 'participant API as Auth Service\nactor User',
        description: 'Declare participants in display order before sending messages.',
      },
      {
        title: 'Message arrows',
        syntax: 'User->>API: Sync call\nAPI-->>User: Dashed reply',
        description: 'Always include a colon (:) after the target participant before message text.',
      },
      {
        title: 'Control blocks',
        syntax: 'alt Condition\n  A->>B: Path 1\nelse Fallback\n  A->>B: Path 2\nend',
        description: 'Supports loop, alt/else, opt, par/and, and critical — always close with end.',
      },
      {
        title: 'Notes',
        syntax: 'Note right of API: Validates JWT signature',
        description: 'Attach notes with left of, right of, or over ParticipantA,ParticipantB.',
      },
    ],
  },
  {
    diagramKey: 'class',
    label: 'Class',
    headerSyntax: 'classDiagram',
    rules: [
      {
        title: 'Class block',
        syntax: 'class Order {\n  +String id\n  -Number total\n  +submit() void\n}',
        description: 'Visibility prefixes: + public, - private, # protected, ~ package.',
      },
      {
        title: 'Relationships',
        syntax: 'Parent <|-- Child\nA "1" --> "*" B : owns',
        description: 'Inheritance (<|--), composition (*--), aggregation (o--), association (-->).',
      },
    ],
  },
  {
    diagramKey: 'state',
    label: 'State',
    headerSyntax: 'stateDiagram-v2',
    rules: [
      {
        title: 'Start, end & transitions',
        syntax: '[*] --> Draft\nDraft --> Published : approve\nPublished --> [*]',
        description: 'Use [*] for initial and terminal pseudo-states.',
      },
      {
        title: 'Composite state',
        syntax: 'state Active {\n  [*] --> Running\n  Running --> Paused\n}',
        description: 'Group nested sub-states inside curly braces.',
      },
    ],
  },
  {
    diagramKey: 'er',
    label: 'ER Diagram',
    headerSyntax: 'erDiagram',
    rules: [
      {
        title: 'Cardinality syntax',
        syntax: 'USER ||--o{ ORDER : places',
        description: 'Zero/one (|o), exactly one (||), zero/many (}o), one/many (}|).',
      },
      {
        title: 'Entity attributes',
        syntax: 'USER {\n  uuid id PK\n  string email UK\n}',
        description: 'Each field takes type, name, and optional PK / FK / UK key markers.',
      },
    ],
  },
  {
    diagramKey: 'gantt',
    label: 'Gantt',
    headerSyntax: 'gantt',
    rules: [
      {
        title: 'Date format & tasks',
        syntax: 'dateFormat YYYY-MM-DD\nsection Phase 1\n  Spec :done, t1, 2026-05-01, 4d',
        description: 'Task tags: done, active, crit, milestone. Chain tasks with after <id>.',
      },
    ],
  },
];
