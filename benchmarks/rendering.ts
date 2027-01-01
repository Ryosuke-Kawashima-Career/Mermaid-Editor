import '../src/index.css';
import { DEFAULT_CODE, DIAGRAM_TEMPLATES } from '../src/data/templates';
import { tokenizeMermaidLine } from '../src/lib/mermaidHighlighter';
import { validateAndRenderMermaid } from '../src/lib/mermaidValidator';

const samples = 20;
const warmups = 3;

function flowchart(nodes: number) {
  const edges: string[] = ['flowchart TD'];
  for (let node = 0; node < nodes; node++) {
    const firstChild = node * 2 + 1;
    for (const child of [firstChild, firstChild + 1]) {
      if (child < nodes) edges.push(`  n${node}[Step ${node}] --> n${child}[Step ${child}]`);
    }
  }
  return edges.join('\n');
}

function stats(values: number[]) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const percentile = (fraction: number) =>
    Number(sorted[Math.ceil(sorted.length * fraction) - 1].toFixed(2));
  return { p50: percentile(0.5), p95: percentile(0.95) };
}

async function run() {
  await document.fonts.ready;
  const preview = document.querySelector<HTMLDivElement>('#preview')!;
  preview.className = 'mermaid-svg-host';
  preview.style.cssText = 'position:absolute;left:-10000px;width:900px';
  const cases = [
    { name: 'starter flowchart', code: DEFAULT_CODE, expected: 'valid' },
    { name: '63-node flowchart', code: flowchart(63), expected: 'valid' },
    { name: '255-node flowchart', code: flowchart(255), expected: 'valid' },
    {
      name: 'invalid flowchart',
      code: DIAGRAM_TEMPLATES.find(({ id }) => id === 'error-demo')!.code,
      expected: 'error',
    },
  ];
  const casesMs = [];
  for (const { name, code, expected } of cases) {
    const times = { highlight: [], parse: [], render: [], preview: [], pipeline: [] } as Record<
      'highlight' | 'parse' | 'render' | 'preview' | 'pipeline', number[]
    >;
    for (let iteration = 0; iteration < samples + warmups; iteration++) {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      preview.replaceChildren();
      const started = performance.now();
      code.split('\n').forEach((line, index) => tokenizeMermaidLine(line, index));
      const validatedAt = performance.now();
      const result = await validateAndRenderMermaid(code, 'default', false, (phase, elapsed) => {
        if (iteration >= warmups) times[phase].push(elapsed);
      });
      if (result.status !== expected) {
        throw new Error(`${name}: expected ${expected}, got ${result.status}`);
      }
      const previewAt = performance.now();
      if (result.svg) {
        preview.innerHTML = result.svg;
        preview.getBoundingClientRect();
      }
      const finished = performance.now();
      if (iteration >= warmups) {
        times.highlight.push(validatedAt - started);
        if (result.svg) times.preview.push(finished - previewAt);
        times.pipeline.push(finished - validatedAt);
      }
    }
    casesMs.push({
      name,
      ...Object.fromEntries(Object.entries(times).map(([phase, values]) => [phase, stats(values)])),
    });
  }
  return { userAgent: navigator.userAgent, samples, warmups, casesMs };
}

const output = document.querySelector<HTMLPreElement>('#result')!;
run().then(
  (results) => { output.textContent = JSON.stringify(results, null, 2); },
  (error: unknown) => { output.textContent = String(error); },
);
