"use client";
import { useState } from "react";
import { sbAuthHeaders } from "@/lib/db/supabase";
type Status = { commit: string; mcp: string; integrations: { name: string; configured: boolean; model: string; health: string; quota: null }[] };
export function IntegrationStatus() {
  const [data, setData] = useState<Status | null>(null);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(false);
  async function check() {
    setLoading(true); setError(false);
    try {
      const result = await fetch("/api/integrations/status", { headers: await sbAuthHeaders(), cache: "no-store" });
      if (!result.ok) throw new Error("Status unavailable");
      setData(await result.json() as Status);
    } catch { setData(null); setError(true); }
    finally { setLoading(false); }
  }
  return <section>
    <p className="setting-section-title">Статус интеграций</p>
    <div className="settings-list">
      <div className="setting-row"><div className="setting-row-label">Конфигурация сервера</div>
      <button type="button" className="voice-sample-btn" disabled={loading} onClick={() => void check()}>{loading ? "Проверка..." : "Обновить"}</button></div>
      <div role="status" aria-live="polite">
        {error && <div className="setting-row">Статус недоступен. Требуется вход владельца.</div>}
        {data && <>
          <div className="setting-row"><div className="setting-row-main"><div className="setting-row-label">Версия: {data.commit} / MCP {data.mcp}</div><div className="setting-row-value">Наличие ключей, не проверка соединения. Квоты неизвестны. Платные запросы не выполнялись.</div></div></div>
          {data.integrations.map(item => <div key={item.name} className="setting-row"><div className="setting-row-main"><div className="setting-row-label">{item.name}</div><div className="setting-row-value">{item.model}</div></div><div className="setting-row-value">{item.configured ? "Настроено" : "Нет настройки"}</div></div>)}
        </>}
      </div>
    </div>
  </section>;
}
