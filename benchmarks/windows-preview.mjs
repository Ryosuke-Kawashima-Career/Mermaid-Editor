import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const [executable, port = '9238'] = process.argv.slice(2);
assert(executable, 'Usage: node benchmarks/windows-preview.mjs <tauri-executable> [port]');

const profile = await mkdtemp(join(tmpdir(), 'mermaid-preview-'));
const app = spawn(resolve(executable), [], {
  windowsHide: true,
  stdio: 'ignore',
  env: {
    ...process.env,
    WEBVIEW2_USER_DATA_FOLDER: profile,
    WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${port} --remote-debugging-address=127.0.0.1`,
  },
});
let launchError;
app.on('error', (error) => { launchError = error; });
let socket;
const pending = new Map();
let sequence = 0;

async function command(method, params = {}) {
  const id = ++sequence;
  let timeout;
  try {
    return await new Promise((resolve, reject) => {
      timeout = setTimeout(() => reject(new Error(`DevTools call timed out: ${method}`)), 60000);
      pending.set(id, { resolve, reject });
      socket.send(JSON.stringify({ id, method, params }));
    });
  } finally {
    clearTimeout(timeout);
    pending.delete(id);
  }
}

async function evaluate(expression) {
  const result = await command('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (result.exceptionDetails) {
    throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
  }
  return result.result.value;
}

function measurePreview() {
  const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
  const afterPaint = async () => { await frame(); await frame(); };
  const host = () => document.querySelector('.mermaid-svg-host');
  const svg = () => host()?.querySelector('svg');
  const editor = document.querySelector('textarea');
  const setCode = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
  const edit = (source) => {
    setCode.call(editor, source);
    editor.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText' }));
  };
  const waitForSvg = async (label) => {
    const deadline = performance.now() + 3000;
    while (!svg()?.textContent.includes(label)) {
      if (performance.now() > deadline) {
        throw new Error(`Preview did not render ${label}. Draft: ${editor.value.slice(0, 100)}. Text: ${document.querySelector('[aria-label="Diagram preview"]').innerText.slice(0, 300)}`);
      }
      await frame();
    }
    await afterPaint();
  };
  const flowchart = (count, label) => {
    const lines = [`flowchart TD\n  n0[${label}]`];
    for (let child = 1; child < count; child++) {
      lines.push(`  n${Math.floor((child - 1) / 2)} --> n${child}[Step ${child}]`);
    }
    return lines.join('\n');
  };
  const stats = (values) => {
    const sorted = [...values].sort((a, b) => a - b);
    const at = (fraction) => Number(sorted[Math.ceil(fraction * sorted.length) - 1].toFixed(1));
    return { p50: at(0.5), p95: at(0.95) };
  };
  const samples = 15;
  const warmups = 3;
  const tap = (title) => document.querySelector(`button[title="${title}"]`).click();
  const countReplacements = () => {
    let count = 0;
    const observer = new MutationObserver((records) => { count += records.length; });
    observer.observe(host(), { childList: true });
    return () => {
      count += observer.takeRecords().length;
      observer.disconnect();
      return count;
    };
  };

  return (async () => {
    const edits = [];
    for (const nodes of [5, 63, 255]) {
      const times = [];
      for (let i = 0; i < samples + warmups; i++) {
        const label = `Benchmark-${nodes}-sample-${i}`;
        const source = flowchart(nodes, label);
        const started = performance.now();
        edit(source);
        await waitForSvg(label);
        if (i >= warmups) times.push(performance.now() - started);
      }
      edits.push({ nodes, editToPreviewMs: stats(times) });
    }

    const interactions = {};
    let svgDimensionReads = 0;
    const originalBounds = SVGSVGElement.prototype.getBoundingClientRect;
    SVGSVGElement.prototype.getBoundingClientRect = function () {
      if (this === svg()) svgDimensionReads++;
      return originalBounds.call(this);
    };
    for (const title of ['Zoom in', 'Fit diagram to viewport']) {
      const times = [];
      let svgReplacements = 0;
      let dimensionReads = 0;
      for (let i = 0; i < samples + warmups; i++) {
        tap('Reset zoom to 100%');
        await afterPaint();
        const readReplacements = countReplacements();
        const before = host().style.transform;
        const started = performance.now();
        svgDimensionReads = 0;
        tap(title);
        await afterPaint();
        if (host().style.transform === before) throw new Error(`${title} did not update the preview`);
        const replacements = readReplacements();
        if (i >= warmups) {
          times.push(performance.now() - started);
          svgReplacements += replacements;
          dimensionReads += svgDimensionReads;
        }
      }
      interactions[title] = { throughPaintMs: stats(times), svgReplacements, svgDimensionReads: dimensionReads };
    }
    SVGSVGElement.prototype.getBoundingClientRect = originalBounds;

    const bursts = [];
    for (const nodes of [5, 255]) {
      const renderedEdits = new Set();
      const burstObserver = new MutationObserver(() => {
        const label = svg()?.textContent.match(/Burst-edit-\d+-\d+/)?.[0];
        if (label) renderedEdits.add(label);
      });
      burstObserver.observe(host(), { childList: true });
      try {
        for (let i = 0; i < 8; i++) {
          edit(flowchart(nodes, `Burst-edit-${nodes}-${i}`));
          await new Promise((resolve) => setTimeout(resolve, 45));
        }
        await waitForSvg(`Burst-edit-${nodes}-7`);
      } finally {
        burstObserver.disconnect();
      }
      bursts.push({ nodes, edits: 8, renderedEdits: renderedEdits.size });
    }
    const previous = svg();
    edit('flowchart TD\n  Start([Begin Review]) --> Check[Validate Input (Strict)]\n  Check -> Done[Publish]');
    const deadline = performance.now() + 3000;
    while (!document.body.innerText.includes('Inspect line')) {
      if (performance.now() > deadline) throw new Error('Invalid draft did not report an error');
      await frame();
    }
    if (svg()?.textContent !== previous.textContent) throw new Error('Invalid edit removed the last valid diagram');
    const errorFallback = true;
    return { samples, warmups, edits, interactions, bursts, errorFallback, userAgent: navigator.userAgent };
  })();
}

try {
  let page;
  for (let attempt = 0; attempt < 90 && !page; attempt++) {
    if (launchError) throw launchError;
    if (app.exitCode !== null) throw new Error(`Desktop app exited with code ${app.exitCode}`);
    try {
      const pages = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      page = pages.find(({ url }) => url.includes('tauri.localhost'));
    } catch {
      // WebView2 starts the DevTools endpoint asynchronously.
    }
    if (!page) await delay(300);
  }
  assert(page, 'Tauri WebView did not become available');
  socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true });
    socket.addEventListener('error', reject, { once: true });
  });
  socket.addEventListener('message', ({ data }) => {
    const { id, result, error } = JSON.parse(data);
    const entry = pending.get(id);
    if (error) entry?.reject(new Error(error.message));
    else entry?.resolve(result);
  });
  await command('Network.enable');
  await command('Network.setBlockedURLs', { urls: ['https://fonts.googleapis.com/*', 'https://fonts.gstatic.com/*'] });
  await command('Emulation.setDeviceMetricsOverride', {
    width: 1280, height: 800, deviceScaleFactor: 1, mobile: false,
  });
  await command('Page.reload', { ignoreCache: true });
  for (let attempt = 0; attempt < 100; attempt++) {
    if (await evaluate("Boolean(document.querySelector('.mermaid-svg-host svg'))")) break;
    if (attempt === 99) throw new Error('Starter preview did not render');
    await delay(100);
  }
  const results = await evaluate(`(${measurePreview.toString()})()`);

  const panStart = await evaluate(`(() => {
    const host = document.querySelector('.mermaid-svg-host');
    const viewport = host.parentElement.parentElement.getBoundingClientRect();
    window.panProbe = { style: host.style.transform, svg: host.querySelector('svg') };
    return { x: Math.round(viewport.left + viewport.width / 2), y: Math.round(viewport.top + viewport.height / 2) };
  })()`);
  await command('Input.dispatchMouseEvent', { type: 'mousePressed', button: 'left', buttons: 1, clickCount: 1, ...panStart });
  for (let step = 1; step <= 10; step++) {
    await command('Input.dispatchMouseEvent', { type: 'mouseMoved', button: 'left', buttons: 1, x: panStart.x + step * 3, y: panStart.y + step });
  }
  await command('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'left', clickCount: 1, x: panStart.x + 30, y: panStart.y + 10 });
  results.pan = await evaluate(`(() => {
    const host = document.querySelector('.mermaid-svg-host');
    return { transformChanged: host.style.transform !== panProbe.style, svgReplaced: host.querySelector('svg') !== panProbe.svg };
  })()`);
  assert(results.pan.transformChanged, 'Pointer drag did not pan the preview');
  await command('Emulation.setDeviceMetricsOverride', {
    width: 1100, height: 800, deviceScaleFactor: 1, mobile: false,
  });
  results.fitAfterResize = await evaluate(`new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const svg = document.querySelector('.mermaid-svg-host svg');
      const originalBounds = svg.getBoundingClientRect;
      let reads = 0;
      svg.getBoundingClientRect = function () {
        reads++;
        return originalBounds.call(this);
      };
      document.querySelector('button[title="Fit diagram to viewport"]').click();
      requestAnimationFrame(() => {
        delete svg.getBoundingClientRect;
        resolve(reads > 0);
      });
    }));
  })`);
  assert(results.fitAfterResize, 'Fit did not read fresh dimensions after a viewport resize');
  console.log(JSON.stringify(results, null, 2));
} finally {
  socket?.close();
  app.kill();
  try {
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 250 });
  } catch {
    // WebView2 can briefly retain its isolated profile after the app exits.
  }
}
