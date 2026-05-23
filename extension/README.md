# ARIA Extension — Cognitive Workspace

The ARIA Chrome Extension provides the interface for your personal cognitive continuity layer. It handles both the extraction of clean content from your browsing activity and the premium GPT-style interface for interacting with your knowledge graph.

## ✨ Features

- **Readability Extraction:** Uses `@mozilla/readability` to extract pure article content, bypassing ads and UI clutter.
- **Threaded Conversation:** A high-end chat interface supporting Markdown, persistent history, and cross-questioning.
- **Visual Knowledge Graph:** A real-time view of discovered entities and their categories.
- **Smart Polling:** Automatically syncs with the backend every 10 seconds to reflect your browsing activity in real-time.

## 🛠️ Dev Setup

### Prerequisites
- Node.js 20+
- `npm`

### Installation
```bash
npm install
```

### Build
```bash
npm run build
```
This will generate the `dist` folder which should be loaded into Chrome.

### Development (Live Reload)
```bash
npm run dev
```

## 🔌 Connection
By default, the extension connects to the ARIA Backend at `http://localhost:3000`. Ensure the Docker container is running before launching the extension.
