/* ═══════════════════════════════════════════════════════════════════════════════
   KullOS — Frontend Application Logic
   ═══════════════════════════════════════════════════════════════════════════════ */

const API_BASE = '';

// ─── State ────────────────────────────────────────────────────────────────────

let currentPage = 'dashboard';
let refreshInterval = null;

// ─── Navigation ───────────────────────────────────────────────────────────────

document.querySelectorAll('.nav-item').forEach(item => {
    item.addEventListener('click', (e) => {
        e.preventDefault();
        const page = item.dataset.page;
        navigateTo(page);
    });
});

function navigateTo(page) {
    currentPage = page;
    
    // Update nav
    document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
    document.querySelector(`[data-page="${page}"]`).classList.add('active');
    
    // Update pages
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    document.getElementById(`page-${page}`).classList.add('active');
    
    // Update topbar
    const titles = {
        dashboard: 'Dashboard',
        playground: 'Prompt Playground',
        agents: 'Agent Manager',
        models: 'Model Registry',
        analytics: 'Token Analytics',
        workflows: 'Workflows',
        logs: 'System Logs',
    };
    document.getElementById('page-title').textContent = titles[page] || page;
    document.getElementById('breadcrumb-page').textContent = titles[page] || page;
    
    // Close mobile sidebar
    document.getElementById('sidebar').classList.remove('open');
    const overlay = document.querySelector('.sidebar-overlay');
    if (overlay) overlay.classList.remove('active');
    
    // Refresh data for the page
    refreshData();
}

// ─── Mobile Sidebar ───────────────────────────────────────────────────────────

document.getElementById('hamburger').addEventListener('click', () => {
    const sidebar = document.getElementById('sidebar');
    sidebar.classList.toggle('open');
    
    let overlay = document.querySelector('.sidebar-overlay');
    if (!overlay) {
        overlay = document.createElement('div');
        overlay.className = 'sidebar-overlay';
        overlay.addEventListener('click', () => {
            sidebar.classList.remove('open');
            overlay.classList.remove('active');
        });
        document.body.appendChild(overlay);
    }
    overlay.classList.toggle('active');
});

// ─── API Calls ────────────────────────────────────────────────────────────────

async function api(endpoint, options = {}) {
    try {
        const resp = await fetch(`${API_BASE}${endpoint}`, {
            headers: { 'Content-Type': 'application/json' },
            ...options,
        });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        return await resp.json();
    } catch (err) {
        console.error(`API Error [${endpoint}]:`, err);
        return null;
    }
}

// ─── Dashboard ────────────────────────────────────────────────────────────────

async function refreshDashboard() {
    const stats = await api('/api/stats');
    if (!stats) return;
    
    // Update stat cards
    document.getElementById('stat-tokens').textContent = formatNumber(stats.total_tokens);
    document.getElementById('stat-requests').textContent = formatNumber(stats.total_requests);
    document.getElementById('stat-agents').textContent = stats.active_agents;
    document.getElementById('stat-latency').textContent = stats.avg_latency_ms + 'ms';
    
    // Token bar
    const pct = (stats.total_tokens / 200000000) * 100;
    document.getElementById('token-bar').style.width = Math.min(pct, 100) + '%';
    
    // Update charts
    drawTokenChart();
    drawModelChart(stats);
}

async function refreshLogs() {
    const data = await api('/api/logs?limit=50');
    if (!data) return;
    
    const container = document.getElementById('log-container');
    if (data.logs.length === 0) {
        container.innerHTML = '<div class="log-empty">No logs yet. System activity will appear here.</div>';
        return;
    }
    
    container.innerHTML = data.logs.reverse().map(log => `
        <div class="log-entry ${log.level}">
            <span class="log-time">${formatTime(log.timestamp)}</span>
            <span class="log-msg">${escapeHtml(log.message)}</span>
        </div>
    `).join('');
}

async function refreshAgents() {
    const data = await api('/api/agents');
    if (!data) return;
    
    const grid = document.getElementById('agents-grid');
    if (data.agents.length === 0) {
        grid.innerHTML = `
            <div class="empty-state">
                <span class="empty-icon">🤖</span>
                <p>No agents running. Create one to get started.</p>
            </div>
        `;
        return;
    }
    
    grid.innerHTML = data.agents.map(agent => `
        <div class="agent-card">
            <div class="agent-card-header">
                <h4>${escapeHtml(agent.name)}</h4>
                <span class="badge ${agent.status === 'running' ? 'badge-green' : 'badge-red'}">${agent.status}</span>
            </div>
            <div class="agent-card-meta">${escapeHtml(agent.description || 'No description')}</div>
            <div class="agent-card-stats">
                <span>Model: ${agent.model}</span>
                <span>Requests: ${agent.requests}</span>
                <span>Tokens: ${formatNumber(agent.tokens_used)}</span>
            </div>
            <div class="agent-card-actions">
                <button class="btn btn-sm" onclick="toggleAgent('${agent.id}')">${agent.status === 'running' ? '⏸ Pause' : '▶ Start'}</button>
                <button class="btn btn-sm btn-danger" onclick="deleteAgent('${agent.id}')">✕ Delete</button>
            </div>
        </div>
    `).join('');
}

async function refreshModels() {
    const data = await api('/api/models');
    if (!data) return;
    
    const tbody = document.getElementById('models-table');
    tbody.innerHTML = data.models.map(m => `
        <tr>
            <td><strong>${m.name}</strong></td>
            <td>${m.provider}</td>
            <td>${formatNumber(m.context)}</td>
            <td>${m.requests}</td>
            <td>${formatNumber(m.tokens_used)}</td>
            <td><span class="badge badge-green">${m.status}</span></td>
        </tr>
    `).join('');
}

async function refreshAnalytics() {
    const data = await api('/api/analytics');
    if (!data) return;
    
    document.getElementById('stat-burn').textContent = formatNumber(data.burn_rate_per_hour);
    
    const remaining = 200000000 - (data.total.total_input + data.total.total_output);
    document.getElementById('stat-remaining').textContent = formatNumber(remaining);
    document.getElementById('stat-exhaustion').textContent = data.estimated_exhaustion;
    
    // Model breakdown
    const breakdown = document.getElementById('model-breakdown');
    if (Object.keys(data.per_model).length === 0) {
        breakdown.innerHTML = '<div class="placeholder">Send requests to see breakdown</div>';
    } else {
        breakdown.innerHTML = Object.entries(data.per_model).map(([model, stats]) => `
            <div class="projection-row">
                <span>${model}</span>
                <strong>${formatNumber(stats.tokens)} tokens (${stats.requests} reqs, ${stats.avg_latency}ms avg)</strong>
            </div>
        `).join('');
    }
    
    drawAnalyticsChart(data);
}

// ─── Refresh Router ───────────────────────────────────────────────────────────

async function refreshData() {
    switch (currentPage) {
        case 'dashboard':
            await refreshDashboard();
            await refreshActivityFeed();
            break;
        case 'playground':
            break;
        case 'agents':
            await refreshAgents();
            break;
        case 'models':
            await refreshModels();
            break;
        case 'analytics':
            await refreshAnalytics();
            break;
        case 'logs':
            await refreshLogs();
            break;
    }
}

// ─── Playground ───────────────────────────────────────────────────────────────

async function sendPrompt() {
    const model = document.getElementById('playground-model').value;
    const systemPrompt = document.getElementById('system-prompt').value;
    const userPrompt = document.getElementById('user-prompt').value;
    const temperature = parseFloat(document.getElementById('temperature').value);
    const maxTokens = parseInt(document.getElementById('max-tokens').value);
    
    if (!userPrompt.trim()) return;
    
    const responseArea = document.getElementById('response-area');
    const responseMeta = document.getElementById('response-meta');
    responseArea.innerHTML = '<div class="loading"></div> Generating...';
    responseMeta.textContent = '';
    
    const messages = [];
    if (systemPrompt.trim()) messages.push({ role: 'system', content: systemPrompt });
    messages.push({ role: 'user', content: userPrompt });
    
    const data = await api('/api/chat', {
        method: 'POST',
        body: JSON.stringify({ model, messages, temperature, max_tokens: maxTokens }),
    });
    
    if (!data) {
        responseArea.innerHTML = '<span style="color:var(--accent-red)">Error: Failed to get response</span>';
        return;
    }
    
    responseArea.textContent = data.response;
    responseMeta.textContent = `${data.model} · ${data.usage.input_tokens}+${data.usage.output_tokens} tokens · ${data.latency_ms}ms${data.demo_mode ? ' · DEMO MODE' : ''}`;
}

async function compareModels() {
    const systemPrompt = document.getElementById('system-prompt').value;
    const userPrompt = document.getElementById('user-prompt').value;
    const temperature = parseFloat(document.getElementById('temperature').value);
    const maxTokens = parseInt(document.getElementById('max-tokens').value);
    
    if (!userPrompt.trim()) return;
    
    const responseArea = document.getElementById('response-area');
    const responseMeta = document.getElementById('response-meta');
    responseArea.innerHTML = '<div class="loading"></div> Comparing models...';
    responseMeta.textContent = '';
    
    const messages = [];
    if (systemPrompt.trim()) messages.push({ role: 'system', content: systemPrompt });
    messages.push({ role: 'user', content: userPrompt });
    
    const data = await api('/api/chat/compare', {
        method: 'POST',
        body: JSON.stringify({ messages, temperature, max_tokens: maxTokens }),
    });
    
    if (!data) {
        responseArea.innerHTML = '<span style="color:var(--accent-red)">Error: Comparison failed</span>';
        return;
    }
    
    responseArea.innerHTML = data.comparisons.map(c => {
        if (c.error) return `<strong>${c.model}</strong>\n<span style="color:var(--accent-red)">Error: ${c.error}</span>\n\n`;
        return `<strong style="color:var(--accent-blue)">${c.model}</strong> (${c.latency_ms}ms, ${c.usage.input_tokens}+${c.usage.output_tokens} tokens)\n${c.response}\n\n${'─'.repeat(60)}\n\n`;
    }).join('');
    responseMeta.textContent = 'Side-by-side comparison';
}

// ─── Agents ───────────────────────────────────────────────────────────────────

function showCreateAgent() {
    document.getElementById('modal-agent').style.display = 'flex';
}

function closeModal(id) {
    document.getElementById(id).style.display = 'none';
}

async function createAgent() {
    const name = document.getElementById('agent-name').value;
    const description = document.getElementById('agent-desc').value;
    const model = document.getElementById('agent-model').value;
    const system_prompt = document.getElementById('agent-system').value;
    
    if (!name.trim()) return;
    
    await api('/api/agents', {
        method: 'POST',
        body: JSON.stringify({ name, description, model, system_prompt }),
    });
    
    closeModal('modal-agent');
    document.getElementById('agent-name').value = '';
    document.getElementById('agent-desc').value = '';
    refreshAgents();
}

async function toggleAgent(id) {
    await api(`/api/agents/${id}/toggle`, { method: 'POST' });
    refreshAgents();
}

async function deleteAgent(id) {
    await api(`/api/agents/${id}`, { method: 'DELETE' });
    refreshAgents();
}

// ─── Charts (Canvas) ──────────────────────────────────────────────────────────

function drawTokenChart() {
    const canvas = document.getElementById('chart-tokens');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);
    canvas.style.width = rect.width + 'px';
    canvas.style.height = rect.height + 'px';
    
    const w = rect.width;
    const h = rect.height;
    const padding = { top: 20, right: 20, bottom: 30, left: 50 };
    const chartW = w - padding.left - padding.right;
    const chartH = h - padding.top - padding.bottom;
    
    // Generate sample data (24 hours)
    const data = Array.from({ length: 24 }, (_, i) => Math.random() * 50000 + 10000);
    const max = Math.max(...data) * 1.2;
    
    ctx.clearRect(0, 0, w, h);
    
    // Grid lines
    ctx.strokeStyle = '#2a2a3a';
    ctx.lineWidth = 0.5;
    for (let i = 0; i <= 4; i++) {
        const y = padding.top + (chartH / 4) * i;
        ctx.beginPath();
        ctx.moveTo(padding.left, y);
        ctx.lineTo(w - padding.right, y);
        ctx.stroke();
    }
    
    // Draw area
    const gradient = ctx.createLinearGradient(0, padding.top, 0, h - padding.bottom);
    gradient.addColorStop(0, 'rgba(77, 142, 255, 0.3)');
    gradient.addColorStop(1, 'rgba(77, 142, 255, 0)');
    
    ctx.beginPath();
    ctx.moveTo(padding.left, h - padding.bottom);
    data.forEach((val, i) => {
        const x = padding.left + (chartW / (data.length - 1)) * i;
        const y = padding.top + chartH - (val / max) * chartH;
        if (i === 0) ctx.lineTo(x, y);
        else ctx.lineTo(x, y);
    });
    ctx.lineTo(padding.left + chartW, h - padding.bottom);
    ctx.closePath();
    ctx.fillStyle = gradient;
    ctx.fill();
    
    // Draw line
    ctx.beginPath();
    data.forEach((val, i) => {
        const x = padding.left + (chartW / (data.length - 1)) * i;
        const y = padding.top + chartH - (val / max) * chartH;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = '#4d8eff';
    ctx.lineWidth = 2;
    ctx.stroke();
    
    // Labels
    ctx.fillStyle = '#5555700';
    ctx.font = '10px Inter';
    ctx.textAlign = 'center';
    for (let i = 0; i < 24; i += 4) {
        const x = padding.left + (chartW / 23) * i;
        ctx.fillText(`${24 - i}h`, x, h - 8);
    }
    
    // Y-axis labels
    ctx.textAlign = 'right';
    for (let i = 0; i <= 4; i++) {
        const y = padding.top + (chartH / 4) * i;
        const val = max - (max / 4) * i;
        ctx.fillText(formatNumber(Math.round(val)), padding.left - 8, y + 4);
    }
}

function drawModelChart(stats) {
    const canvas = document.getElementById('chart-models');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);
    canvas.style.width = rect.width + 'px';
    canvas.style.height = rect.height + 'px';
    
    const w = rect.width;
    const h = rect.height;
    const cx = w / 2;
    const cy = h / 2;
    const radius = Math.min(w, h) / 2 - 40;
    
    const colors = ['#4d8eff', '#a78bfa', '#34d399'];
    const models = ['MiMo V2 Flash', 'MiMo V2 Pro', 'MiMo V2 Omni'];
    const values = [60, 25, 15]; // Default distribution
    const total = values.reduce((a, b) => a + b, 0);
    
    ctx.clearRect(0, 0, w, h);
    
    let startAngle = -Math.PI / 2;
    values.forEach((val, i) => {
        const sliceAngle = (val / total) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, radius, startAngle, startAngle + sliceAngle);
        ctx.closePath();
        ctx.fillStyle = colors[i];
        ctx.fill();
        
        // Label
        const midAngle = startAngle + sliceAngle / 2;
        const labelX = cx + (radius * 0.65) * Math.cos(midAngle);
        const labelY = cy + (radius * 0.65) * Math.sin(midAngle);
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 12px Inter';
        ctx.textAlign = 'center';
        ctx.fillText(`${val}%`, labelX, labelY);
        
        startAngle += sliceAngle;
    });
    
    // Center hole (donut)
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.5, 0, Math.PI * 2);
    ctx.fillStyle = '#1a1a25';
    ctx.fill();
    
    // Legend
    const legendY = h - 20;
    models.forEach((model, i) => {
        const x = (w / models.length) * i + 40;
        ctx.fillStyle = colors[i];
        ctx.fillRect(x, legendY, 10, 10);
        ctx.fillStyle = '#8888a0';
        ctx.font = '11px Inter';
        ctx.textAlign = 'left';
        ctx.fillText(model, x + 14, legendY + 9);
    });
}

function drawAnalyticsChart(data) {
    const canvas = document.getElementById('chart-analytics');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);
    canvas.style.width = rect.width + 'px';
    canvas.style.height = rect.height + 'px';
    
    const w = rect.width;
    const h = rect.height;
    const padding = { top: 20, right: 20, bottom: 30, left: 60 };
    const chartW = w - padding.left - padding.right;
    const chartH = h - padding.top - padding.bottom;
    
    // Generate usage projection data
    const days = 30;
    const dailyBurn = data.burn_rate_per_hour * 24 || 1000000;
    const projData = Array.from({ length: days }, (_, i) => Math.min(dailyBurn * (i + 1), 200000000));
    const max = 200000000;
    
    ctx.clearRect(0, 0, w, h);
    
    // Grid
    ctx.strokeStyle = '#2a2a3a';
    ctx.lineWidth = 0.5;
    for (let i = 0; i <= 4; i++) {
        const y = padding.top + (chartH / 4) * i;
        ctx.beginPath();
        ctx.moveTo(padding.left, y);
        ctx.lineTo(w - padding.right, y);
        ctx.stroke();
    }
    
    // Budget line
    ctx.strokeStyle = 'rgba(248, 113, 113, 0.5)';
    ctx.lineWidth = 1;
    ctx.setLineDash([5, 5]);
    const budgetY = padding.top;
    ctx.beginPath();
    ctx.moveTo(padding.left, budgetY);
    ctx.lineTo(w - padding.right, budgetY);
    ctx.stroke();
    ctx.setLineDash([]);
    
    ctx.fillStyle = '#f87171';
    ctx.font = '10px Inter';
    ctx.textAlign = 'left';
    ctx.fillText('200M Budget Limit', padding.left + 5, budgetY - 5);
    
    // Area
    const gradient = ctx.createLinearGradient(0, padding.top, 0, h - padding.bottom);
    gradient.addColorStop(0, 'rgba(167, 139, 250, 0.3)');
    gradient.addColorStop(1, 'rgba(167, 139, 250, 0)');
    
    ctx.beginPath();
    ctx.moveTo(padding.left, h - padding.bottom);
    projData.forEach((val, i) => {
        const x = padding.left + (chartW / (days - 1)) * i;
        const y = padding.top + chartH - (val / max) * chartH;
        ctx.lineTo(x, y);
    });
    ctx.lineTo(padding.left + chartW, h - padding.bottom);
    ctx.closePath();
    ctx.fillStyle = gradient;
    ctx.fill();
    
    // Line
    ctx.beginPath();
    projData.forEach((val, i) => {
        const x = padding.left + (chartW / (days - 1)) * i;
        const y = padding.top + chartH - (val / max) * chartH;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = '#a78bfa';
    ctx.lineWidth = 2;
    ctx.stroke();
    
    // X labels
    ctx.fillStyle = '#555570';
    ctx.font = '10px Inter';
    ctx.textAlign = 'center';
    for (let i = 0; i < days; i += 5) {
        const x = padding.left + (chartW / (days - 1)) * i;
        ctx.fillText(`Day ${i + 1}`, x, h - 8);
    }
    
    // Y labels
    ctx.textAlign = 'right';
    for (let i = 0; i <= 4; i++) {
        const y = padding.top + (chartH / 4) * i;
        const val = max - (max / 4) * i;
        ctx.fillText(formatNumber(Math.round(val)), padding.left - 8, y + 4);
    }
}

// ─── Activity Feed ────────────────────────────────────────────────────────────

async function refreshActivityFeed() {
    const data = await api('/api/logs?limit=10');
    if (!data || data.logs.length === 0) return;
    
    const feed = document.getElementById('activity-feed');
    const colors = { info: 'blue', success: 'green', warning: 'purple', error: 'purple' };
    
    feed.innerHTML = data.logs.reverse().map(log => `
        <div class="activity-item">
            <span class="activity-dot ${colors[log.level] || 'blue'}"></span>
            <span class="activity-text">${escapeHtml(log.message)}</span>
            <span class="activity-time">${formatTime(log.timestamp)}</span>
        </div>
    `).join('');
}

// ─── Logs ─────────────────────────────────────────────────────────────────────

function filterLogs() {
    const filter = document.getElementById('log-filter').value;
    const entries = document.querySelectorAll('.log-entry');
    entries.forEach(entry => {
        if (filter === 'all' || entry.classList.contains(filter)) {
            entry.style.display = 'flex';
        } else {
            entry.style.display = 'none';
        }
    });
}

function clearLogs() {
    document.getElementById('log-container').innerHTML = '<div class="log-empty">Logs cleared.</div>';
}

// ─── Workflows ────────────────────────────────────────────────────────────────

function addDemoWorkflow() {
    // Just a visual demo
    const canvas = document.getElementById('workflow-canvas');
    const node = document.createElement('div');
    node.className = 'workflow-node process';
    node.innerHTML = '<div class="node-header">New Step</div><div class="node-body">Configure...</div>';
    canvas.appendChild(node);
}

// ─── Utilities ────────────────────────────────────────────────────────────────

function formatNumber(num) {
    if (num === undefined || num === null) return '0';
    if (num >= 1000000000) return (num / 1000000000).toFixed(1) + 'B';
    if (num >= 1000000) return (num / 1000000).toFixed(1) + 'M';
    if (num >= 1000) return (num / 1000).toFixed(1) + 'K';
    return num.toString();
}

function formatTime(timestamp) {
    const d = new Date(timestamp);
    return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
}

function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
}

// ─── Auto Refresh ─────────────────────────────────────────────────────────────

function startAutoRefresh() {
    refreshInterval = setInterval(() => {
        refreshData();
    }, 10000); // Every 10 seconds
}

// ─── Init ─────────────────────────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', () => {
    refreshData();
    startAutoRefresh();
});
