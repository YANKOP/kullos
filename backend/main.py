"""
KullOS — AI Agent Operating System
Backend API Server (FastAPI)
"""

from fastapi import FastAPI, HTTPException, Request
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse, JSONResponse
from fastapi.middleware.cors import CORSMiddleware
import httpx
import time
import json
import os
import uuid
from datetime import datetime, timezone
from typing import Optional
from pydantic import BaseModel

app = FastAPI(title="KullOS API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ─── In-Memory State ───────────────────────────────────────────────────────────

class AppState:
    def __init__(self):
        self.agents = []
        self.logs = []
        self.token_usage = {"total_input": 0, "total_output": 0, "total_requests": 0}
        self.request_history = []  # [{timestamp, model, input_tokens, output_tokens, latency_ms}]
        self.models = [
            {"id": "mimo-v2-flash", "name": "MiMo V2 Flash", "provider": "xiaomi", "context": 262144, "status": "active", "requests": 0, "tokens_used": 0},
            {"id": "mimo-v2-pro", "name": "MiMo V2 Pro", "provider": "xiaomi", "context": 262144, "status": "active", "requests": 0, "tokens_used": 0},
            {"id": "mimo-v2-omni", "name": "MiMo V2 Omni", "provider": "xiaomi", "context": 262144, "status": "active", "requests": 0, "tokens_used": 0},
        ]
        self.start_time = time.time()

state = AppState()

# ─── Models ────────────────────────────────────────────────────────────────────

class ChatRequest(BaseModel):
    model: str = "mimo-v2-flash"
    messages: list
    temperature: float = 0.7
    max_tokens: int = 2048
    stream: bool = False

class AgentCreate(BaseModel):
    name: str
    description: str = ""
    model: str = "mimo-v2-flash"
    system_prompt: str = "You are a helpful AI assistant."

class WorkflowCreate(BaseModel):
    name: str
    steps: list = []
    trigger: str = "manual"

# ─── Config ────────────────────────────────────────────────────────────────────

MIMO_API_KEY = os.getenv("MIMO_API_KEY", "")
MIMO_BASE_URL = "https://token-plan-sgp.xiaomimimo.com/v1"

# ─── API Routes ────────────────────────────────────────────────────────────────

@app.get("/api/health")
async def health():
    uptime = int(time.time() - state.start_time)
    return {
        "status": "operational",
        "uptime_seconds": uptime,
        "version": "1.0.0",
        "agents_active": len([a for a in state.agents if a["status"] == "running"]),
        "total_requests": state.token_usage["total_requests"],
    }


@app.get("/api/stats")
async def get_stats():
    uptime = int(time.time() - state.start_time)
    return {
        "uptime_seconds": uptime,
        "total_tokens": state.token_usage["total_input"] + state.token_usage["total_output"],
        "total_input_tokens": state.token_usage["total_input"],
        "total_output_tokens": state.token_usage["total_output"],
        "total_requests": state.token_usage["total_requests"],
        "active_agents": len([a for a in state.agents if a["status"] == "running"]),
        "total_agents": len(state.agents),
        "models_available": len(state.models),
        "avg_latency_ms": _avg_latency(),
    }


@app.get("/api/models")
async def get_models():
    return {"models": state.models}


@app.get("/api/agents")
async def get_agents():
    return {"agents": state.agents}


@app.post("/api/agents")
async def create_agent(agent: AgentCreate):
    new_agent = {
        "id": str(uuid.uuid4())[:8],
        "name": agent.name,
        "description": agent.description,
        "model": agent.model,
        "system_prompt": agent.system_prompt,
        "status": "running",
        "created_at": datetime.now(timezone.utc).isoformat(),
        "requests": 0,
        "tokens_used": 0,
    }
    state.agents.append(new_agent)
    _add_log("info", f"Agent '{agent.name}' created and started")
    return new_agent


@app.delete("/api/agents/{agent_id}")
async def delete_agent(agent_id: str):
    for i, agent in enumerate(state.agents):
        if agent["id"] == agent_id:
            state.agents.pop(i)
            _add_log("warning", f"Agent '{agent['name']}' terminated")
            return {"status": "deleted"}
    raise HTTPException(status_code=404, detail="Agent not found")


@app.post("/api/agents/{agent_id}/toggle")
async def toggle_agent(agent_id: str):
    for agent in state.agents:
        if agent["id"] == agent_id:
            agent["status"] = "stopped" if agent["status"] == "running" else "running"
            _add_log("info", f"Agent '{agent['name']}' {'started' if agent['status'] == 'running' else 'stopped'}")
            return agent
    raise HTTPException(status_code=404, detail="Agent not found")


@app.post("/api/chat")
async def chat_completion(req: ChatRequest):
    """Proxy to Mimo API with tracking"""
    if not MIMO_API_KEY:
        # Demo mode — simulate response
        return _simulate_response(req)

    start = time.time()
    try:
        async with httpx.AsyncClient(timeout=60) as client:
            resp = await client.post(
                f"{MIMO_BASE_URL}/chat/completions",
                headers={
                    "Authorization": f"Bearer {MIMO_API_KEY}",
                    "Content-Type": "application/json",
                },
                json={
                    "model": req.model,
                    "messages": [{"role": m.get("role", "user"), "content": m.get("content", "")} for m in req.messages],
                    "temperature": req.temperature,
                    "max_tokens": req.max_tokens,
                    "stream": False,
                },
            )
            resp.raise_for_status()
            data = resp.json()

        latency = int((time.time() - start) * 1000)
        usage = data.get("usage", {})
        input_tokens = usage.get("prompt_tokens", 0)
        output_tokens = usage.get("completion_tokens", 0)

        # Track usage
        _track_usage(req.model, input_tokens, output_tokens, latency)

        return {
            "response": data["choices"][0]["message"]["content"],
            "model": req.model,
            "usage": {"input_tokens": input_tokens, "output_tokens": output_tokens},
            "latency_ms": latency,
        }

    except httpx.HTTPStatusError as e:
        _add_log("error", f"Mimo API error: {e.response.status_code}")
        raise HTTPException(status_code=e.response.status_code, detail=str(e))
    except Exception as e:
        _add_log("error", f"Request failed: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/chat/compare")
async def compare_models(req: ChatRequest):
    """Send same prompt to multiple models, compare responses"""
    models_to_compare = ["mimo-v2-flash", "mimo-v2-pro"]
    results = []

    for model in models_to_compare:
        req_copy = ChatRequest(
            model=model,
            messages=req.messages,
            temperature=req.temperature,
            max_tokens=req.max_tokens,
        )
        try:
            result = await chat_completion(req_copy)
            results.append({"model": model, **result})
        except Exception as e:
            results.append({"model": model, "error": str(e)})

    return {"comparisons": results}


@app.get("/api/analytics")
async def get_analytics():
    """Token usage analytics"""
    # Last 24h breakdown by hour
    now = time.time()
    hourly = {}
    for req in state.request_history:
        hour = int((now - req["timestamp"]) / 3600)
        if hour < 24:
            key = f"{hour}h_ago"
            if key not in hourly:
                hourly[key] = {"requests": 0, "tokens": 0, "avg_latency": 0, "latencies": []}
            hourly[key]["requests"] += 1
            hourly[key]["tokens"] += req["input_tokens"] + req["output_tokens"]
            hourly[key]["latencies"].append(req["latency_ms"])

    for k, v in hourly.items():
        v["avg_latency"] = int(sum(v["latencies"]) / len(v["latencies"])) if v["latencies"] else 0
        del v["latencies"]

    # Per-model breakdown
    model_stats = {}
    for req in state.request_history:
        m = req["model"]
        if m not in model_stats:
            model_stats[m] = {"requests": 0, "tokens": 0, "avg_latency": 0, "latencies": []}
        model_stats[m]["requests"] += 1
        model_stats[m]["tokens"] += req["input_tokens"] + req["output_tokens"]
        model_stats[m]["latencies"].append(req["latency_ms"])

    for k, v in model_stats.items():
        v["avg_latency"] = int(sum(v["latencies"]) / len(v["latencies"])) if v["latencies"] else 0
        del v["latencies"]

    return {
        "total": state.token_usage,
        "hourly": hourly,
        "per_model": model_stats,
        "burn_rate_per_hour": _burn_rate(),
        "estimated_exhaustion": _estimate_exhaustion(),
    }


@app.get("/api/logs")
async def get_logs(limit: int = 50):
    return {"logs": state.logs[-limit:]}


# ─── Helpers ───────────────────────────────────────────────────────────────────

def _track_usage(model: str, input_tokens: int, output_tokens: int, latency_ms: int):
    state.token_usage["total_input"] += input_tokens
    state.token_usage["total_output"] += output_tokens
    state.token_usage["total_requests"] += 1

    state.request_history.append({
        "timestamp": time.time(),
        "model": model,
        "input_tokens": input_tokens,
        "output_tokens": output_tokens,
        "latency_ms": latency_ms,
    })

    # Update model stats
    for m in state.models:
        if m["id"] == model:
            m["requests"] += 1
            m["tokens_used"] += input_tokens + output_tokens

    # Keep only last 1000 requests in history
    if len(state.request_history) > 1000:
        state.request_history = state.request_history[-1000:]

    _add_log("success", f"[{model}] {input_tokens}+{output_tokens} tokens, {latency_ms}ms")


def _simulate_response(req: ChatRequest):
    """Demo mode when no API key configured"""
    import random
    latency = random.randint(200, 800)
    input_tokens = sum(len(m.get("content", "").split()) * 2 for m in req.messages)
    output_tokens = random.randint(50, 200)

    _track_usage(req.model, input_tokens, output_tokens, latency)

    return {
        "response": f"[Demo Mode] This is a simulated response from {req.model}. Configure MIMO_API_KEY for live responses. Your prompt had {input_tokens} estimated input tokens.",
        "model": req.model,
        "usage": {"input_tokens": input_tokens, "output_tokens": output_tokens},
        "latency_ms": latency,
        "demo_mode": True,
    }


def _add_log(level: str, message: str):
    state.logs.append({
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "level": level,
        "message": message,
    })
    if len(state.logs) > 500:
        state.logs = state.logs[-500:]


def _avg_latency():
    if not state.request_history:
        return 0
    recent = state.request_history[-50:]
    return int(sum(r["latency_ms"] for r in recent) / len(recent))


def _burn_rate():
    """Tokens per hour based on last hour"""
    now = time.time()
    last_hour = [r for r in state.request_history if now - r["timestamp"] < 3600]
    if not last_hour:
        return 0
    return sum(r["input_tokens"] + r["output_tokens"] for r in last_hour)


def _estimate_exhaustion():
    """Estimate when 200M tokens will run out"""
    rate = _burn_rate()
    if rate == 0:
        return "N/A (no usage)"
    total_used = state.token_usage["total_input"] + state.token_usage["total_output"]
    remaining = 200_000_000 - total_used
    hours_left = remaining / rate if rate > 0 else float("inf")
    if hours_left > 8760:
        return "More than 1 year"
    elif hours_left > 720:
        return f"~{int(hours_left/720)} months"
    elif hours_left > 24:
        return f"~{int(hours_left/24)} days"
    else:
        return f"~{int(hours_left)} hours"


# ─── Static Files ──────────────────────────────────────────────────────────────

app.mount("/static", StaticFiles(directory="../frontend"), name="static")

@app.get("/")
async def serve_index():
    return FileResponse("../frontend/index.html")


if __name__ == "__main__":
    import uvicorn
    port = int(os.getenv("PORT", "80"))
    uvicorn.run(app, host="0.0.0.0", port=port)
