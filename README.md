# Mermaid Ink

A lightweight Mermaid diagram writer playground with live syntax highlighting, real-time grammar validation, interactive SVG preview, and a resizable side-by-side Grammar Guide.

## How to Run the Code

### Prerequisites

- [Node.js](https://nodejs.org/) 24
- [Bun](https://bun.sh/) for the committed lockfile

### 1. Install Dependencies

```bash
bun install --frozen-lockfile
```

### 2. Start the Development Server

```bash
bun run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### Additional Scripts

```bash
# Type-check with TypeScript
bun run lint

# Create a production build
bun run build

# Preview the production build locally
bun run preview
```

## Screenshot of the UI

![Mermaid Ink UI](./docs/ui-screenshot.svg)

## Windows desktop pilot

Install Node 24, Bun, Rust 1.97 or later with the Windows MSVC target, Microsoft C++ Build
Tools, and WebView2. From the repository root:

```powershell
bun install --frozen-lockfile
bun tauri dev
bun tauri build
```

Quit the dev window before running the build. The NSIS installer is written to
`src-tauri/target/release/bundle/nsis/` by default. If `CARGO_TARGET_DIR`
is set, look under its `release/bundle/nsis/` instead. The pilot bundles the Vite frontend.
Drafts in the desktop WebView use separate local storage from the Vercel site.
The UI can use system font fallbacks if Google Fonts is unavailable.

### Rendering benchmark

Start Vite with `bun run dev`, then open
`http://localhost:3000/benchmarks/rendering.html`. The page reports p50 and
p95 milliseconds over 20 warm samples per case after three warm-ups. It
measures syntax tokenization, the app's Mermaid parse and render calls, and
SVG insertion with a forced layout read. Pipeline time includes validation
through that layout read. The editor's debounce, React updates, and the
browser's final paint are outside this benchmark.

To measure the full Windows preview path, run the same benchmark command
against each release executable you want to compare:

```powershell
node benchmarks/windows-preview.mjs path/to/mermaid-ink.exe
```

This launches the executable in a disposable WebView2 profile. It reports
edit-to-preview latency through two animation frames, and counts SVG sizing
reads and replacements during preview interactions. It also checks that a
short typing burst settles on its final draft, invalid drafts retain the last
valid diagram, and fit remeasures after a viewport resize.
