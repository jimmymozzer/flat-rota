import { useState } from "react";
import { Check, X } from "lucide-react";
import { ShopItem, useShop } from "./shop";

const PC = ["#1F6F6B", "#C4572A"];

export function Shopping({ code, names, me, canEdit }: { code: string | null; names: [string, string]; me: 0 | 1 | null; canEdit: boolean }) {
  const { items: all, status, add, setGot, remove, clear } = useShop(code);
  const items = all.filter((x) => !x.clearedAt);
  const [showHistory, setShowHistory] = useState(false);
  const [text, setText] = useState("");
  const toGet = items.filter((x) => !x.gotAt);
  const got = items.filter((x) => x.gotAt).sort((a, b) => (b.gotAt! > a.gotAt! ? 1 : -1));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = text.trim().slice(0, 80);
    if (!name) return;
    setText("");
    await add(name, me);
  };

  return (
    <div className="mt-5">
      {status === "needsql" && (
        <p className="mb-3 bg-[#F1DDD6] p-3 text-[13px]">The database needs the shopping list update first (the SQL Claude sent).</p>
      )}
      <form onSubmit={submit} className="flex gap-2">
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={80} placeholder="Add an item, e.g. 2 pints milk"
          aria-label="New shopping item" disabled={!canEdit}
          className="min-w-0 flex-1 border border-[#1E1C19] bg-white px-2.5 py-2 text-[15px] outline-none" />
        <button disabled={!canEdit || !text.trim()} className="shrink-0 bg-[#1E1C19] px-4 text-[14px] font-semibold text-[#F3EFE6] disabled:opacity-40">Add</button>
      </form>

      <section className="mt-6">
        <div className="mb-2 flex items-baseline gap-2 border-b border-[#1E1C19] pb-1">
          <h2 className="font-display text-[15px] font-bold uppercase tracking-[0.08em]">To get</h2>
          <span className="text-[12px] text-[#6B655C]">{toGet.length ? `${toGet.length} item${toGet.length > 1 ? "s" : ""}` : ""}</span>
        </div>
        {status !== "loading" && toGet.length === 0 && <p className="py-2 text-[14px] text-[#6B655C]">Nothing on the list.</p>}
        <ul className="divide-y divide-[#E8E2D5]">
          {toGet.map((x) => (
            <li key={x.id} className="flex items-center gap-3 py-2">
              <button aria-label={`Got ${x.name}`} disabled={!canEdit} onClick={() => setGot(x.id, true, me)}
                className="grid h-7 w-7 shrink-0 place-items-center border-2 border-[#1E1C19] bg-white" />
              <span className="min-w-0 flex-1 text-[15px]">{x.name}</span>
              {x.addedBy !== null && <span className="shrink-0 text-[12px] font-semibold" style={{ color: PC[x.addedBy] }}>{names[x.addedBy]}</span>}
              <button aria-label={`Remove ${x.name}`} disabled={!canEdit} onClick={() => remove([x.id])} className="shrink-0 p-1 text-[#6B655C]"><X size={16} /></button>
            </li>
          ))}
        </ul>
      </section>

      {got.length > 0 && (
        <section className="mt-6">
          <div className="mb-2 flex items-baseline justify-between border-b border-[#1E1C19] pb-1">
            <h2 className="font-display text-[15px] font-bold uppercase tracking-[0.08em] text-[#6B655C]">Got</h2>
            <button disabled={!canEdit} onClick={() => clear(got.map((x) => x.id))} className="text-[12px] font-semibold underline underline-offset-2">Clear bought</button>
          </div>
          <ul className="divide-y divide-[#E8E2D5]">
            {got.map((x) => (
              <li key={x.id} className="flex items-center gap-3 py-2 text-[#6B655C]">
                <button aria-label={`Put ${x.name} back`} disabled={!canEdit} onClick={() => setGot(x.id, false, null)}
                  className="grid h-7 w-7 shrink-0 place-items-center bg-[#1E1C19] text-[#F3EFE6]"><Check size={16} /></button>
                <span className="min-w-0 flex-1 text-[15px] line-through">{x.name}</span>
                {x.gotBy !== null && <span className="shrink-0 text-[12px]">got by <b style={{ color: PC[x.gotBy] }}>{names[x.gotBy]}</b></span>}
              </li>
            ))}
          </ul>
        </section>
      )}
      <button onClick={() => setShowHistory((v) => !v)}
        className="mt-6 w-full border border-dashed border-[#1E1C19] bg-[#FBF9F4] py-2.5 text-[14px] font-semibold">
        {showHistory ? "Hide who's bought what" : "Who's bought what"}
      </button>
      {showHistory && <History items={all} names={names} />}
      <p className="mt-6 text-[11px] text-[#6B655C]">Shared live with both phones. Tap the box when you've bought something; tap it again to put it back. Put quantities in the name.</p>
    </div>
  );
}

function fmtDay(iso: string) {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}

// Everything crossed off in the last 90 days (cleared items included), newest first, filterable by person.
function History({ items, names }: { items: ShopItem[]; names: [string, string] }) {
  const [who, setWho] = useState<"all" | 0 | 1>("all");
  const bought = items.filter((x) => x.gotAt).sort((a, b) => (b.gotAt! > a.gotAt! ? 1 : -1));
  const count = [0, 1].map((p) => bought.filter((x) => x.gotBy === p).length);
  const shown = who === "all" ? bought : bought.filter((x) => x.gotBy === who);
  const chip = (active: boolean, color: string) => active
    ? { background: color, color: "white", border: `1px solid ${color}` }
    : { border: `1px solid ${color}`, color };
  return (
    <section className="mt-3 bg-[#FBF9F4] p-3 ring-1 ring-[#1E1C19]">
      <div className="font-display text-[15px] font-bold">Who's bought what</div>
      <p className="text-[12px] text-[#6B655C]">Last 90 days</p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <button onClick={() => setWho("all")} className="px-3 py-1.5 text-[13px] font-semibold" style={chip(who === "all", "#1E1C19")}>All · {bought.length}</button>
        {[0, 1].map((p) => (
          <button key={p} onClick={() => setWho(p as 0 | 1)} className="px-3 py-1.5 text-[13px] font-semibold" style={chip(who === p, PC[p])}>{names[p]} · {count[p]}</button>
        ))}
      </div>
      {shown.length === 0 ? <p className="mt-3 text-[14px] text-[#6B655C]">Nothing bought yet.</p> : (
        <ul className="mt-2 divide-y divide-[#E8E2D5]">
          {shown.map((x) => (
            <li key={x.id} className="flex items-baseline gap-3 py-1.5 text-[14px]">
              <span className="min-w-0 flex-1">{x.name}</span>
              <span className="shrink-0 text-[12px] text-[#6B655C]">
                {x.gotBy !== null ? <b style={{ color: PC[x.gotBy] }}>{names[x.gotBy]}</b> : "Someone"} · {fmtDay(x.gotAt!)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
