"use client";

import { useState } from "react";
import { publicApi } from "@/lib/public-api";

type Turn = { role: "user" | "assistant"; text: string };

export function MarketingGuideChat() {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [input, setInput] = useState("");
  const [turns, setTurns] = useState<Turn[]>([
    {
      role: "assistant",
      text: "Hola. Pregúntame sobre planes, mensajes, integraciones o cómo arrancar con Desk.",
    },
  ]);
  const [error, setError] = useState<string | null>(null);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const text = input.trim();
    if (!text || busy) return;
    setInput("");
    setError(null);
    const nextTurns: Turn[] = [...turns, { role: "user", text }];
    setTurns(nextTurns);
    setBusy(true);
    try {
      const history = nextTurns.slice(-8).map((t) => ({ role: t.role, text: t.text }));
      const { reply } = await publicApi<{ reply: string }>("/v1/public/marketing-guide", {
        method: "POST",
        body: JSON.stringify({ message: text, history: history.slice(0, -1) }),
      });
      setTurns((prev) => [...prev, { role: "assistant", text: reply }]);
    } catch {
      setError("No pude responder ahora. Prueba de nuevo o escribe a contact@rekov.co");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        className="btn-primary marketing-guide-fab px-4 py-3.5 shadow-lg"
        onClick={() => setOpen((v) => !v)}
      >
        ● Habla con Desk
      </button>
      {open ? (
        <div className="marketing-guide-panel overflow-hidden rounded-[17px] bg-white text-[#17191d] shadow-[0_20px_60px_rgba(0,0,0,0.18)]">
          <div className="flex items-center justify-between bg-[var(--desk-ink)] px-3.5 py-3 text-sm font-extrabold text-white">
            Desk · Guía
            <button
              type="button"
              className="border-0 bg-transparent text-white"
              onClick={() => setOpen(false)}
              aria-label="Cerrar"
            >
              ✕
            </button>
          </div>
          <div className="max-h-64 space-y-2 overflow-y-auto p-3.5 text-[13px]">
            {turns.map((t, i) => (
              <div
                key={i}
                className={
                  t.role === "user"
                    ? "ml-6 rounded-xl bg-[#fff0e9] p-2.5"
                    : "rounded-xl bg-[var(--soft)] p-2.5"
                }
              >
                {t.text}
              </div>
            ))}
            {error ? <p className="text-xs text-red-600">{error}</p> : null}
          </div>
          <form className="flex border-t border-[var(--line)] p-2" onSubmit={send}>
            <input
              className="min-w-0 flex-1 border-0 bg-transparent px-2 py-2 text-sm outline-none"
              placeholder="Escribe un mensaje…"
              value={input}
              onChange={(ev) => setInput(ev.target.value)}
              disabled={busy}
            />
            <button
              type="submit"
              className="rounded-[9px] bg-[var(--signal)] px-3 py-2 text-xs font-extrabold text-[#111] disabled:opacity-50"
              disabled={busy}
            >
              Enviar
            </button>
          </form>
        </div>
      ) : null}
    </>
  );
}