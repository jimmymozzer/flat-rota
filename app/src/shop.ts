import { useCallback, useEffect, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { sb, sha256 } from "./store";

// Shared shopping list. Kept apart from the rota store: its own RPCs, its own broadcast channel.
export type ShopItem = { id: string; name: string; addedBy: 0 | 1 | null; gotBy: 0 | 1 | null; gotAt: string | null; clearedAt: string | null; at: string };
export type ShopStatus = "loading" | "ok" | "needsql" | "offline";
const POLL_MS = 15000;
const who = (v: unknown) => (v === 0 || v === 1 ? v : null);
const needsSql = (e: any) => /rota_shop|function|schema cache/i.test(String(e?.message || ""));

export function useShop(code: string | null) {
  const [items, setItems] = useState<ShopItem[]>([]);
  const [status, setStatus] = useState<ShopStatus>("loading");
  const chan = useRef<RealtimeChannel | null>(null);
  const pending = useRef(0);

  const refresh = useCallback(async (c: string) => {
    const { data, error } = await sb.rpc("rota_shop_list", { p_code: c });
    if (error) { setStatus(needsSql(error) && !/wrong flat code/.test(error.message) ? "needsql" : "offline"); return; }
    if (pending.current === 0) {
      setItems((Array.isArray(data) ? data : [])
        .filter((x: any) => x && typeof x.id === "string" && typeof x.name === "string")
        .map((x: any) => ({ id: x.id, name: x.name, addedBy: who(x.added_by), gotBy: who(x.got_by), gotAt: x.got_at ? String(x.got_at) : null, clearedAt: x.cleared_at ? String(x.cleared_at) : null, at: String(x.at || "") })));
    }
    setStatus("ok");
  }, []);

  useEffect(() => {
    if (!code) return;
    let stopped = false;
    let channel: RealtimeChannel | null = null;
    refresh(code);
    sha256(code).then((h) => {
      if (stopped) return;
      channel = sb.channel("shop-" + h);
      channel.on("broadcast", { event: "changed" }, () => refresh(code)).subscribe();
      chan.current = channel;
    });
    const poll = setInterval(() => { if (document.visibilityState === "visible") refresh(code); }, POLL_MS);
    const onVis = () => { if (document.visibilityState === "visible") refresh(code); };
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("focus", onVis);
    return () => {
      stopped = true; clearInterval(poll);
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("focus", onVis);
      if (channel) sb.removeChannel(channel);
      chan.current = null;
    };
  }, [code, refresh]);

  // Optimistic update, then the RPC, then a broadcast so the other phone refreshes.
  const run = useCallback(async (local: (prev: ShopItem[]) => ShopItem[], fn: string, args: Record<string, unknown>) => {
    if (!code) return false;
    setItems(local);
    pending.current++;
    const { error } = await sb.rpc(fn, { p_code: code, ...args });
    pending.current--;
    if (error) setStatus(needsSql(error) ? "needsql" : "offline");
    else chan.current?.send({ type: "broadcast", event: "changed", payload: {} });
    refresh(code);
    return !error;
  }, [code, refresh]);

  const add = useCallback((name: string, by: 0 | 1 | null) => {
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const item: ShopItem = { id, name, addedBy: by, gotBy: null, gotAt: null, clearedAt: null, at: new Date().toISOString() };
    return run((p) => [...p, item], "rota_shop_add", { p_id: id, p_name: name, p_by: by });
  }, [run]);

  const setGot = useCallback((id: string, got: boolean, by: 0 | 1 | null) =>
    run((p) => p.map((x) => x.id === id ? { ...x, gotBy: got ? by : null, gotAt: got ? new Date().toISOString() : null } : x),
      "rota_shop_got", { p_id: id, p_got: got, p_by: by }), [run]);

  const remove = useCallback((ids: string[]) =>
    run((p) => p.filter((x) => !ids.includes(x.id)), "rota_shop_delete", { p_ids: ids }), [run]);

  const clear = useCallback((ids: string[]) => {
    const now = new Date().toISOString();
    return run((p) => p.map((x) => ids.includes(x.id) ? { ...x, clearedAt: now } : x), "rota_shop_clear", { p_ids: ids });
  }, [run]);

  return { items, status, add, setGot, remove, clear };
}
