# KullOS — AI Agent Operating System

<div align="center">

![KullOS](https://img.shields.io/badge/KullOS-v1.0-blue?style=for-the-badge)
![MiMo](https://img.shields.io/badge/Powered%20by-MiMo%20V2.5-orange?style=for-the-badge)
![Python](https://img.shields.io/badge/Python-3.11+-green?style=for-the-badge)
![License](https://img.shields.io/badge/License-MIT-purple?style=for-the-badge)

**A full-stack AI agent orchestration platform built on Xiaomi MiMo V2.5**

[Live Demo](https://kullos.example.com) · [Documentation](#documentation) · [API Reference](#api-reference)

</div>

---

## Overview

KullOS is an intelligent operating system for AI agents — a unified platform to deploy, monitor, orchestrate, and analyze multiple AI agents powered by Xiaomi MiMo V2.5 model family. Built for developers who need to manage complex AI infrastructure at scale.

### Why KullOS?

- **Multi-Model Routing** — Intelligently route requests across MiMo V2 Flash, Pro, and Omni based on task complexity
- **Real-Time Analytics** — Track token usage, latency, burn rate, and cost projections in real-time
- **Agent Lifecycle Management** — Spawn, configure, monitor, and terminate AI agents from a single dashboard
- **Prompt Playground** — Test and compare model responses side-by-side with full parameter control
- **Workflow Automation** — Visual workflow builder for chaining LLM operations
- **Production-Ready API** — OpenAI-compatible REST API with built-in rate limiting and error handling

---

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        KullOS Frontend                           │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐          │
│  │Dashboard │ │Playground│ │  Agents  │ │Analytics │          │
│  └────┬─────┘ └────┬─────┘ └────┬─────┘ └────┬─────┘          │
│       └─────────────┴────────────┴─────────────┘                │
│                          REST API                                │
├─────────────────────────────────────────────────────────────────┤
│                      KullOS Backend (FastAPI)                    │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────────┐        │
│  │ Model Router │ │Agent Manager │ │ Token Analytics  │        │
│  └──────┬───────┘ └──────────────┘ └──────────────────┘        │
│         │                                                        │
│  ┌──────┴───────────────────────────────────────────────┐       │
│  │              MiMo API Gateway (Proxy)                 │       │
│  └──────────────────────┬────────────────────────────────┘       │
├─────────────────────────┼───────────────────────────────────────┤
│                         ▼                                        │
│  ┌─────────────┐ ┌─────────────┐ ┌─────────────┐               │
│  │MiMo V2 Flash│ │MiMo V2 Pro  │ │MiMo V2 Omni │               │
│  │  (15B MoE)  │ │  (Reasoning)│ │ (Multimodal) │               │
│  └─────────────┘ └─────────────┘ └─────────────┘               │
│              Xiaomi MiMo V2.5 Model Family                      │
└─────────────────────────────────────────────────────────────────┘
```

---

## Features

### 📊 Real-Time Dashboard
- Live token consumption metrics with animated counters
- Request throughput and latency monitoring
- Active agent status overview
- 24-hour usage charts with Canvas rendering

### 🧪 Prompt Playground
- Interactive prompt testing with system/user message support
- Temperature, max tokens, and model selection controls
- **Side-by-side model comparison** — send the same prompt to multiple models simultaneously
- Response metadata (tokens, latency, model info)

### 🤖 Agent Manager
- Create, configure, and deploy AI agents with custom system prompts
- Start/stop/delete agents with one click
- Per-agent token tracking and request counting
- Model assignment per agent

### 🧠 Model Registry
- Full MiMo V2.5 model family catalog
- Capability comparison (context length, features, speed)
- Per-model usage statistics
- Health status monitoring

### 📈 Token Analytics
- Burn rate calculation (tokens/hour)
- Budget exhaustion projection
- Per-model usage breakdown
- Cost projection and plan management
- Historical usage visualization

### ⚙️ Workflow Builder
- Visual node-based workflow editor
- Trigger → Process → Action → Output pipeline
- Pre-built workflow templates (Summarizer, Code Reviewer, Data Extractor)
- Workflow status management (Running/Paused)

### 📋 System Logs
- Color-coded log levels (info, success, warning, error)
- Real-time log streaming
- Filterable by level
- Timestamp and source tracking

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Backend | Python 3.11+, FastAPI, Uvicorn, httpx |
| Frontend | Vanilla HTML5, CSS3, JavaScript (ES6+) |
| AI Models | Xiaomi MiMo V2.5 (Flash, Pro, Omni) |
| API Protocol | OpenAI-compatible REST API |
| Charts | Custom Canvas 2D rendering (DPR-aware) |
| Design | Dark theme, Inter + JetBrains Mono fonts |

**Zero external JS dependencies.** Pure vanilla implementation for maximum performance and minimal attack surface.

---

## Quick Start

### Prerequisites
- Python 3.11+
- MiMo API key ([Get one here](https://platform.xiaomimimo.com))

### Installation

```bash
# Clone the repository
git clone https://github.com/YANKOP/kullos.git
cd kullos

# Install dependencies
pip install -r backend/requirements.txt

# Set your MiMo API key
export MIMO_API_KEY="your-api-key-here"

# Start the server
cd backend
python main.py
```

Visit `http://localhost:8080` to access the dashboard.

### Docker (Optional)

```bash
docker build -t kullos .
docker run -p 8080:8080 -e MIMO_API_KEY=your-key kullos
```

---

## API Reference

### Health Check
```
GET /api/health
```

### Chat Completion (MiMo Proxy)
```
POST /api/chat
{
  "model": "mimo-v2-flash",
  "messages": [{"role": "user", "content": "Hello"}],
  "temperature": 0.7,
  "max_tokens": 2048
}
```

### Model Comparison
```
POST /api/chat/compare
{
  "messages": [{"role": "user", "content": "Explain quantum computing"}],
  "temperature": 0.7
}
```

### Agent Management
```
GET    /api/agents          — List all agents
POST   /api/agents          — Create new agent
POST   /api/agents/:id/toggle — Start/stop agent
DELETE /api/agents/:id      — Delete agent
```

### Analytics
```
GET /api/analytics          — Token usage analytics
GET /api/stats              — System statistics
GET /api/models             — Available models
GET /api/logs               — System logs
```

---

## Documentation

### Environment Variables

| Variable | Description | Required |
|----------|-------------|----------|
| `MIMO_API_KEY` | MiMo API key from platform.xiaomimimo.com | Yes |
| `PORT` | Server port (default: 8080) | No |
| `HOST` | Server host (default: 0.0.0.0) | No |

### Demo Mode

If `MIMO_API_KEY` is not set, KullOS runs in **Demo Mode** — all API calls return simulated responses with realistic token counts and latency. Perfect for testing the UI without consuming tokens.

---

## Project Structure

```
kullos/
├── backend/
│   ├── main.py              # FastAPI application (13KB)
│   └── requirements.txt     # Python dependencies
├── frontend/
│   ├── index.html           # Single-page application (23KB)
│   ├── css/
│   │   └── style.css        # Design system (23KB)
│   └── js/
│       └── app.js           # Application logic (26KB)
├── docs/
│   └── api.md               # API documentation
├── Dockerfile               # Container deployment
├── README.md                # This file
└── LICENSE                  # MIT License
```

**Total size: ~85KB** — Lightweight, fast, zero bloat.

---

## Roadmap

- [ ] WebSocket real-time streaming
- [ ] Multi-tenant support
- [ ] Plugin system for custom tools
- [ ] RAG pipeline integration
- [ ] Voice interface (MiMo TTS)
- [ ] Mobile PWA support
- [ ] Kubernetes deployment manifests

---

## Built With MiMo

This project is built entirely using **Xiaomi MiMo V2.5** model family as part of the MiMo Orbit: 100T Token Grant for Builders program. KullOS demonstrates the full capabilities of MiMo models:

- **MiMo V2 Flash** (309B params, 15B active MoE) — Fast inference for real-time chat
- **MiMo V2 Pro** — Deep reasoning for complex analysis
- **MiMo V2 Omni** — Multimodal understanding (text + vision + audio)

---

## License

MIT License — see [LICENSE](LICENSE) for details.

---

<div align="center">

**Built with ⚡ by [YANKOP](https://github.com/YANKOP)**

Powered by Xiaomi MiMo V2.5 | Part of MiMo Orbit 100T Program

</div>
