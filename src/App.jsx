import { useState, useEffect, useRef, useCallback } from "react";

const EVENT_TYPES = ["ORDER_PLACED", "PAYMENT_PROCESSED", "FULFILLMENT_STARTED", "SHIPPED", "DELIVERED", "REFUND_INITIATED"];
const PRODUCTS = ["Wireless Earbuds", "Laptop Stand", "Mechanical Keyboard", "USB-C Hub", "Monitor", "Webcam", "Desk Lamp", "Mouse Pad"];
const REGIONS = ["us-east-1", "us-west-2", "eu-west-1", "ap-southeast-1"];

let orderId = 1000;
const generateEvent = () => {
  const type = EVENT_TYPES[Math.floor(Math.random() * EVENT_TYPES.length)];
  return {
    id: `evt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    orderId: `ORD-${(orderId++).toString().padStart(6, "0")}`,
    type,
    product: PRODUCTS[Math.floor(Math.random() * PRODUCTS.length)],
    amount: +(Math.random() * 400 + 20).toFixed(2),
    region: REGIONS[Math.floor(Math.random() * REGIONS.length)],
    timestamp: new Date().toISOString(),
    latency: Math.floor(Math.random() * 80 + 5),
    status: type === "REFUND_INITIATED" ? "refund" : type === "DELIVERED" ? "success" : "processing",
  };
};

const TYPE_COLOR = {
  ORDER_PLACED: "#3b82f6",
  PAYMENT_PROCESSED: "#10b981",
  FULFILLMENT_STARTED: "#f59e0b",
  SHIPPED: "#8b5cf6",
  DELIVERED: "#06d6a0",
  REFUND_INITIATED: "#ef4444",
};

const TYPE_ICON = {
  ORDER_PLACED: "⬡",
  PAYMENT_PROCESSED: "◈",
  FULFILLMENT_STARTED: "⟳",
  SHIPPED: "→",
  DELIVERED: "✓",
  REFUND_INITIATED: "↩",
};

function Sparkline({ data, color }) {
  if (!data || data.length < 2) return null;
  const max = Math.max(...data);
  const min = Math.min(...data);
  const range = max - min || 1;
  const w = 80, h = 24;
  const pts = data.map((v, i) => {
    const x = (i / (data.length - 1)) * w;
    const y = h - ((v - min) / range) * h;
    return `${x},${y}`;
  }).join(" ");
  return (
    <svg width={w} height={h} style={{ display: "block" }}>
      <polyline points={pts} fill="none" stroke={color} strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}

export default function ShopPulse() {
  const [events, setEvents] = useState([]);
  const [running, setRunning] = useState(true);
  const [query, setQuery] = useState("");
  const [llmResponse, setLlmResponse] = useState("");
  const [llmLoading, setLlmLoading] = useState(false);
  const [throughputHistory, setThroughputHistory] = useState(Array(20).fill(0));
  const [latencyHistory, setLatencyHistory] = useState(Array(20).fill(0));
  const [chatHistory, setChatHistory] = useState([]);
  const intervalRef = useRef(null);
  const eventsRef = useRef([]);
  eventsRef.current = events;

  const pushEvent = useCallback(() => {
    const batch = Array.from({ length: Math.floor(Math.random() * 3) + 1 }, generateEvent);
    setEvents(prev => [...batch, ...prev].slice(0, 200));
    setThroughputHistory(prev => [...prev.slice(1), batch.length]);
    setLatencyHistory(prev => [...prev.slice(1), batch[0].latency]);
  }, []);

  useEffect(() => {
    if (running) {
      intervalRef.current = setInterval(pushEvent, 800);
    } else {
      clearInterval(intervalRef.current);
    }
    return () => clearInterval(intervalRef.current);
  }, [running, pushEvent]);

  const stats = (() => {
    const all = eventsRef.current;
    const total = all.length;
    const revenue = all.filter(e => e.type === "PAYMENT_PROCESSED").reduce((s, e) => s + e.amount, 0);
    const refunds = all.filter(e => e.type === "REFUND_INITIATED").length;
    const delivered = all.filter(e => e.type === "DELIVERED").length;
    const avgLatency = total ? Math.round(all.reduce((s, e) => s + e.latency, 0) / total) : 0;
    const byRegion = REGIONS.map(r => ({ r, count: all.filter(e => e.region === r).length }));
    const byType = EVENT_TYPES.map(t => ({ t, count: all.filter(e => e.type === t).length }));
    return { total, revenue, refunds, delivered, avgLatency, byRegion, byType };
  })();

  const askLLM = async () => {
    if (!query.trim() || llmLoading) return;
    setLlmLoading(true);
    const userMsg = query.trim();
    setQuery("");
    setChatHistory(prev => [...prev, { role: "user", text: userMsg }]);

    const snapshot = {
      totalEvents: stats.total,
      totalRevenue: stats.revenue.toFixed(2),
      refunds: stats.refunds,
      delivered: stats.delivered,
      avgLatencyMs: stats.avgLatency,
      byRegion: stats.byRegion,
      byType: stats.byType,
      recentEvents: eventsRef.current.slice(0, 10).map(e => ({
        type: e.type, product: e.product, amount: e.amount, region: e.region, latency: e.latency
      })),
    };

    try {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "claude-sonnet-4-20250514",
          max_tokens: 1000,
          system: `You are ShopPulse, an intelligent analytics agent for a real-time e-commerce order event pipeline. 
You answer questions about live order data concisely and insightfully. 
Current pipeline data: ${JSON.stringify(snapshot)}
Be specific with numbers. Keep answers to 2-4 sentences. Sound like a senior data engineer.`,
          messages: [{ role: "user", content: userMsg }],
        }),
      });
      const data = await res.json();
      const answer = data.content?.[0]?.text || "No response.";
      setChatHistory(prev => [...prev, { role: "assistant", text: answer }]);
      setLlmResponse(answer);
    } catch (e) {
      setChatHistory(prev => [...prev, { role: "assistant", text: "Pipeline query failed. Check API connectivity." }]);
    }
    setLlmLoading(false);
  };

  const chatEndRef = useRef(null);
  useEffect(() => { chatEndRef.current?.scrollIntoView({ behavior: "smooth" }); }, [chatHistory]);

  const maxRegion = Math.max(...stats.byRegion.map(r => r.count), 1);

  return (
    <div style={{
      fontFamily: "'DM Mono', 'Fira Code', monospace",
      background: "#060a0f",
      minHeight: "100vh",
      color: "#c9d1d9",
      padding: "0",
    }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Mono:wght@300;400;500&family=Syne:wght@700;800&display=swap');
        * { box-sizing: border-box; margin: 0; padding: 0; }
        ::-webkit-scrollbar { width: 4px; }
        ::-webkit-scrollbar-track { background: #0d1117; }
        ::-webkit-scrollbar-thumb { background: #30363d; border-radius: 2px; }
        @keyframes pulse-dot { 0%,100% { opacity:1; } 50% { opacity:0.3; } }
        @keyframes slide-in { from { opacity:0; transform:translateY(-8px); } to { opacity:1; transform:translateY(0); } }
        @keyframes scan { 0% { transform:translateY(-100%); } 100% { transform:translateY(400%); } }
        .event-row { animation: slide-in 0.25s ease; }
        .stat-card { transition: border-color 0.2s; }
        .stat-card:hover { border-color: #30363d !important; }
        .ask-btn:hover { background: #1f6feb !important; }
        .toggle-btn:hover { opacity: 0.8; }
        input:focus { outline: none; border-color: #1f6feb !important; }
      `}</style>

      {/* Header */}
      <div style={{ borderBottom: "1px solid #161b22", padding: "16px 24px", display: "flex", alignItems: "center", justifyContent: "space-between", background: "#0d1117" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
          <div style={{ width: 32, height: 32, background: "linear-gradient(135deg, #1f6feb, #388bfd)", borderRadius: 6, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14 }}>⬡</div>
          <div>
            <div style={{ fontFamily: "'Syne', sans-serif", fontSize: 16, fontWeight: 800, color: "#f0f6fc", letterSpacing: "-0.5px" }}>ShopPulse</div>
            <div style={{ fontSize: 10, color: "#6e7681", letterSpacing: "0.05em" }}>EVENT-DRIVEN ORDER PIPELINE</div>
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: 11 }}>
            <div style={{ width: 6, height: 6, borderRadius: "50%", background: running ? "#3fb950" : "#6e7681", animation: running ? "pulse-dot 1.5s infinite" : "none" }} />
            <span style={{ color: running ? "#3fb950" : "#6e7681" }}>{running ? "LIVE" : "PAUSED"}</span>
          </div>
          <button className="toggle-btn" onClick={() => setRunning(r => !r)} style={{
            background: running ? "#21262d" : "#1f6feb", border: "1px solid #30363d", borderRadius: 6,
            color: "#f0f6fc", padding: "6px 14px", fontSize: 11, cursor: "pointer", fontFamily: "inherit", letterSpacing: "0.05em"
          }}>
            {running ? "⏸ PAUSE" : "▶ RESUME"}
          </button>
        </div>
      </div>

      <div style={{ padding: "20px 24px", display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: 12 }}>
        {[
          { label: "EVENTS PROCESSED", value: stats.total.toLocaleString(), sub: `${throughputHistory[throughputHistory.length-1]}/tick`, color: "#388bfd", spark: throughputHistory, icon: "⬡" },
          { label: "REVENUE CAPTURED", value: `$${stats.revenue.toLocaleString("en", { maximumFractionDigits: 0 })}`, sub: "PAYMENT_PROCESSED", color: "#3fb950", spark: null, icon: "◈" },
          { label: "AVG LATENCY", value: `${stats.avgLatency}ms`, sub: "pipeline p50", color: "#d29922", spark: latencyHistory, icon: "⟳" },
          { label: "REFUND RATE", value: stats.total ? `${((stats.refunds / stats.total) * 100).toFixed(1)}%` : "0%", sub: `${stats.refunds} events`, color: "#f85149", spark: null, icon: "↩" },
        ].map(s => (
          <div key={s.label} className="stat-card" style={{ background: "#0d1117", border: "1px solid #21262d", borderRadius: 8, padding: "14px 16px" }}>
            <div style={{ fontSize: 9, color: "#6e7681", letterSpacing: "0.1em", marginBottom: 8 }}>{s.icon} {s.label}</div>
            <div style={{ fontFamily: "'Syne', sans-serif", fontSize: 22, fontWeight: 800, color: s.color, letterSpacing: "-1px" }}>{s.value}</div>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 6 }}>
              <span style={{ fontSize: 10, color: "#484f58" }}>{s.sub}</span>
              {s.spark && <Sparkline data={s.spark} color={s.color} />}
            </div>
          </div>
        ))}
      </div>

      <div style={{ padding: "0 24px 20px", display: "grid", gridTemplateColumns: "1fr 340px", gap: 16 }}>

        {/* Event Feed */}
        <div style={{ background: "#0d1117", border: "1px solid #21262d", borderRadius: 8, overflow: "hidden" }}>
          <div style={{ padding: "12px 16px", borderBottom: "1px solid #161b22", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <span style={{ fontSize: 10, color: "#6e7681", letterSpacing: "0.1em" }}>◈ KAFKA CONSUMER · ORDER-EVENTS-TOPIC</span>
            <span style={{ fontSize: 10, color: "#484f58" }}>{events.length} buffered</span>
          </div>
          <div style={{ height: 320, overflowY: "auto", position: "relative" }}>
            {/* Scanline effect */}
            <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: "30%", background: "linear-gradient(180deg, transparent, rgba(56,139,253,0.03), transparent)", animation: "scan 3s linear infinite", pointerEvents: "none", zIndex: 1 }} />
            {events.slice(0, 40).map((e) => (
              <div key={e.id} className="event-row" style={{ display: "grid", gridTemplateColumns: "140px 1fr 90px 80px 60px", gap: 0, padding: "7px 16px", borderBottom: "1px solid #0d1117", fontSize: 11, alignItems: "center" }}>
                <span style={{ color: TYPE_COLOR[e.type], fontWeight: 500 }}>
                  <span style={{ marginRight: 5 }}>{TYPE_ICON[e.type]}</span>
                  {e.type.replace(/_/g, " ")}
                </span>
                <span style={{ color: "#8b949e", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{e.product}</span>
                <span style={{ color: "#3fb950" }}>${e.amount.toFixed(2)}</span>
                <span style={{ color: "#484f58", fontSize: 10 }}>{e.region}</span>
                <span style={{ color: e.latency > 60 ? "#f85149" : "#6e7681", fontSize: 10, textAlign: "right" }}>{e.latency}ms</span>
              </div>
            ))}
          </div>
        </div>

        {/* Right panel */}
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>

          {/* Region distribution */}
          <div style={{ background: "#0d1117", border: "1px solid #21262d", borderRadius: 8, padding: "14px 16px" }}>
            <div style={{ fontSize: 9, color: "#6e7681", letterSpacing: "0.1em", marginBottom: 12 }}>→ REGION DISTRIBUTION</div>
            {stats.byRegion.map(({ r, count }) => (
              <div key={r} style={{ marginBottom: 8 }}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10, marginBottom: 3 }}>
                  <span style={{ color: "#8b949e" }}>{r}</span>
                  <span style={{ color: "#6e7681" }}>{count}</span>
                </div>
                <div style={{ height: 3, background: "#161b22", borderRadius: 2 }}>
                  <div style={{ height: "100%", width: `${(count / maxRegion) * 100}%`, background: "linear-gradient(90deg, #1f6feb, #388bfd)", borderRadius: 2, transition: "width 0.5s ease" }} />
                </div>
              </div>
            ))}
          </div>

          {/* Event type breakdown */}
          <div style={{ background: "#0d1117", border: "1px solid #21262d", borderRadius: 8, padding: "14px 16px" }}>
            <div style={{ fontSize: 9, color: "#6e7681", letterSpacing: "0.1em", marginBottom: 10 }}>⬡ EVENT TYPE BREAKDOWN</div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
              {stats.byType.map(({ t, count }) => (
                <div key={t} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 10 }}>
                  <span style={{ color: TYPE_COLOR[t] }}>{TYPE_ICON[t]}</span>
                  <span style={{ color: "#6e7681", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: 1 }}>{t.split("_")[0]}</span>
                  <span style={{ color: "#8b949e" }}>{count}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* LLM Query Layer */}
      <div style={{ padding: "0 24px 24px" }}>
        <div style={{ background: "#0d1117", border: "1px solid #21262d", borderRadius: 8, overflow: "hidden" }}>
          <div style={{ padding: "12px 16px", borderBottom: "1px solid #161b22", display: "flex", alignItems: "center", gap: 8 }}>
            <div style={{ width: 6, height: 6, borderRadius: "50%", background: "#3fb950", animation: "pulse-dot 2s infinite" }} />
            <span style={{ fontSize: 10, color: "#6e7681", letterSpacing: "0.1em" }}>LLM QUERY AGENT · claude-sonnet-4</span>
            <span style={{ marginLeft: "auto", fontSize: 10, color: "#484f58" }}>RAG over live pipeline state</span>
          </div>

          {/* Chat history */}
          <div style={{ height: 180, overflowY: "auto", padding: "12px 16px", display: "flex", flexDirection: "column", gap: 10 }}>
            {chatHistory.length === 0 && (
              <div style={{ color: "#484f58", fontSize: 11, fontStyle: "italic" }}>
                Ask about the pipeline: "What's the refund rate?", "Which region has highest latency?", "How's revenue trending?"
              </div>
            )}
            {chatHistory.map((m, i) => (
              <div key={i} style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
                <span style={{ fontSize: 10, color: m.role === "user" ? "#388bfd" : "#3fb950", minWidth: 20, marginTop: 1 }}>
                  {m.role === "user" ? ">" : "◈"}
                </span>
                <span style={{ fontSize: 11, color: m.role === "user" ? "#c9d1d9" : "#8b949e", lineHeight: 1.5 }}>{m.text}</span>
              </div>
            ))}
            {llmLoading && (
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <span style={{ fontSize: 10, color: "#3fb950" }}>◈</span>
                <span style={{ fontSize: 11, color: "#484f58" }}>querying pipeline state...</span>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          {/* Input */}
          <div style={{ borderTop: "1px solid #161b22", padding: "12px 16px", display: "flex", gap: 8 }}>
            <input
              value={query}
              onChange={e => setQuery(e.target.value)}
              onKeyDown={e => e.key === "Enter" && askLLM()}
              placeholder="Query the pipeline..."
              style={{ flex: 1, background: "#161b22", border: "1px solid #21262d", borderRadius: 6, padding: "8px 12px", color: "#c9d1d9", fontSize: 11, fontFamily: "inherit" }}
            />
            <button className="ask-btn" onClick={askLLM} disabled={llmLoading} style={{
              background: "#1f6feb", border: "none", borderRadius: 6, color: "#fff", padding: "8px 16px",
              fontSize: 11, cursor: "pointer", fontFamily: "inherit", opacity: llmLoading ? 0.5 : 1
            }}>
              {llmLoading ? "..." : "ASK →"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}