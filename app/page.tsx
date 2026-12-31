"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { createClient } from "@supabase/supabase-js";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { launchToken, type LaunchResult } from "../utils/launchToken";

const WalletMultiButton = dynamic(
  async () => (await import("@solana/wallet-adapter-react-ui")).WalletMultiButton,
  { ssr: false },
);

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const supabase = url && key ? createClient(url, key) : null;

type Num = number | string | null;
interface Signal { mint: string; ticker: string; name: string; entries: number; win_rates: Num[] | null; entry_mcap_usd: Num; status: string; created_at: string }
interface Wallet { address: string; win_rate: Num; trades: number; pnl_sol: Num }
interface SolPayout { id: number; signature: string; wallet: string; sol: Num; usd_value: Num; created_at: string }
interface Airdrop { id: number; signature: string; wallet: string; token: string; amount: Num; usd_value: Num; created_at: string }
interface Dashboard { signals: Signal[]; wallets: Wallet[]; solPayouts: SolPayout[]; airdrops: Airdrop[] }

const EMPTY: Dashboard = { signals: [], wallets: [], solPayouts: [], airdrops: [] };

// Supabase caps each response, so page through every row to keep sums complete.
async function fetchAll<T>(table: string, orderBy: string, tiebreak: string): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await supabase!
      .from(table).select("*")
      .order(orderBy, { ascending: false }).order(tiebreak)
      .range(rows.length, rows.length + 999);
    if (error) throw error;
    if (!data.length) return rows;
    rows.push(...(data as T[]));
  }
}

const sum = <T,>(rows: T[], pick: (row: T) => Num) => rows.reduce((t, r) => t + Number(pick(r) ?? 0), 0);
const when = (iso: string) => new Date(iso).toLocaleString();
const age = (iso: string) => {
  const m = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 60000));
  return m < 60 ? `${m}m` : m < 1440 ? `${Math.floor(m / 60)}h` : `${Math.floor(m / 1440)}d`;
};
const account = (a: string) => <a href={`https://solscan.io/account/${a}`} target="_blank" rel="noreferrer">{short(a)}</a>;

const usd = (n: number) => `$${n.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
const num = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 3 });
const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;
const tx = (s: string) => <a href={`https://solscan.io/tx/${s}`} target="_blank" rel="noreferrer">{short(s)}</a>;

const LINKS = ["Alpha Feed", "Smart Wallets", "Launch", "Payout Ledger", "Treasury"];
const slug = (s: string) => s.toLowerCase().replace(/ /g, "-");
const PRESETS = [0, 0.1, 0.5, 1, 2, 5];

function Table({ head, rows, empty }: { head: string[]; rows: ReactNode[][]; empty: string }) {
  return (
    <div className="scroll">
      <table>
        <thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>
          {rows.length === 0 && <tr><td colSpan={head.length} className="muted">{empty}</td></tr>}
          {rows.map((row, i) => <tr key={i}>{row.map((cell, j) => <td key={j}>{cell}</td>)}</tr>)}
        </tbody>
      </table>
    </div>
  );
}

export default function Page() {
  const { connection } = useConnection();
  const { publicKey, signTransaction } = useWallet();
  const [data, setData] = useState<Dashboard>(EMPTY);
  const [dataError, setDataError] = useState("");
  const [devBuy, setDevBuy] = useState(0);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<LaunchResult | null>(null);

  useEffect(() => {
    if (!supabase) {
      setDataError("Live data is not configured.");
      return;
    }
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const load = async () => {
      try {
        const [signals, wallets, solPayouts, airdrops] = await Promise.all([
          supabase.from("signals").select("*").order("created_at", { ascending: false }).limit(50)
            .then(({ data, error }) => { if (error) throw error; return data as Signal[]; }),
          fetchAll<Wallet>("tracked_wallets", "pnl_sol", "address"),
          fetchAll<SolPayout>("sol_distributions", "created_at", "id"),
          fetchAll<Airdrop>("token_airdrops", "created_at", "id"),
        ]);
        if (stopped) return;
        setData({ signals, wallets, solPayouts, airdrops });
        setDataError("");
      } catch (e) {
        console.error(e);
        if (!stopped) setDataError("Live data is unavailable. Figures may be out of date.");
      }
      if (!stopped) timer = setTimeout(load, 15000);
    };
    load();
    return () => { stopped = true; clearTimeout(timer); };
  }, []);

  async function onLaunch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!publicKey || !signTransaction) return;
    const form = new FormData(event.currentTarget);
    const text = (k: string) => String(form.get(k) ?? "").trim();
    const image = form.get("image") as File;
    setError("");
    setResult(null);
    if (image.size > 4 * 1024 * 1024) return setError("Choose an image under 4 MB.");
    setBusy(true);
    try {
      setResult(await launchToken({
        connection, publicKey, signTransaction, onStatus: setStatus,
        input: { name: text("name"), symbol: text("symbol"), description: text("description"), twitter: text("twitter"), image, devBuySol: devBuy },
      }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Launch failed");
    } finally {
      setBusy(false);
      setStatus("");
    }
  }

  const blueChipUsd = sum(data.solPayouts, (p) => p.usd_value);
  const airdropUsd = sum(data.airdrops, (a) => a.usd_value);
  const paidSol = sum(data.solPayouts, (p) => p.sol);
  const ticker = data.signals.length
    ? data.signals.map((s) => `$${s.ticker} ${s.entries}/3 smart wallets`)
    : ["Waiting for live signals", "Auto-buy threshold: 3/3 wallets", "Treasury split: 15% team, 35% blue-chips, 50% airdrops"];

  return (
    <div className="rp">
      <style>{CSS}</style>
      <div className="ticker" aria-hidden="true">
        <div>{[0, 1].map((n) => <span key={n}>{ticker.map((t) => <b key={t}>{t}</b>)}</span>)}</div>
      </div>
      <nav>
        <a href="#top" className="logo"><i />RelayPad <em>$RELAY</em></a>
        <ul>{LINKS.map((l) => <li key={l}><a href={`#${slug(l)}`}>{l}</a></li>)}</ul>
        <WalletMultiButton>{publicKey ? undefined : "Connect Wallet"}</WalletMultiButton>
      </nav>

      <main id="top">
        <h1>Smart-money Solana launchpad</h1>
        {dataError && <p role="alert" className="down">{dataError}</p>}
        <div className="grid stats">
          {[
            ["Total Paid Out", usd(blueChipUsd + airdropUsd), `${num(paidSol)} SOL`],
            ["35% SOL Blue-Chip Distributed", usd(blueChipUsd), ""],
            ["50% Smart-Money Airdrops", usd(airdropUsd), ""],
            ["Tracked Pro Wallets", num(data.wallets.length), "Active"],
          ].map(([label, value, sub]) => (
            <div className="panel" key={label}><span className="muted">{label}</span><strong>{value}</strong><span>{sub}</span></div>
          ))}
        </div>

        <section id="alpha-feed">
          <h2>Live Smart-Money Signal Feed</h2>
          <Table
            head={["Token", "Age", "Wallet entries", "Win rates", "Entry mcap", "Auto-buy"]}
            empty="No signals yet. New entries appear here when the feed is connected."
            rows={data.signals.map((s) => [
              <span key="t"><a href={`https://solscan.io/token/${s.mint}`} target="_blank" rel="noreferrer">${s.ticker}</a> <span className="muted">{s.name}</span></span>,
              age(s.created_at),
              <span key="e"><meter min={0} max={3} value={s.entries} /> {s.entries}/3</span>,
              (s.win_rates ?? []).map((w) => `${w}%`).join(", "),
              usd(Number(s.entry_mcap_usd ?? 0)),
              s.status,
            ])}
          />
        </section>

        <section id="smart-wallets">
          <h2>Smart Wallets Leaderboard</h2>
          <p className="muted">Top 5 of {data.wallets.length} tracked wallets</p>
          <Table
            head={["Rank", "Wallet", "Win rate", "Trades", "Realized PnL"]}
            empty="Wallet rankings have not loaded yet."
            rows={data.wallets.slice(0, 5).map((w, i) => [
              i + 1, account(w.address), `${w.win_rate}%`, w.trades,
              <span key="p" className={Number(w.pnl_sol) >= 0 ? "up" : "down"}>{num(Number(w.pnl_sol))} SOL</span>,
            ])}
          />
        </section>

        <section id="launch">
          <h2>Launch on RelayPad</h2>
          <form className="panel" onSubmit={onLaunch}>
            <label>Token name<input name="name" maxLength={32} required /></label>
            <label>Ticker<input name="symbol" maxLength={10} required /></label>
            <label>Description<textarea name="description" rows={3} /></label>
            <label>X / Tweet Link (optional)<input name="twitter" type="url" placeholder="https://x.com/..." pattern="https://(www\.)?(x|twitter)\.com/.+" title="An x.com or twitter.com link starting with https://" /></label>
            <label>Image (PNG, JPG or GIF, under 4 MB)<input name="image" type="file" accept="image/png,image/jpeg,image/gif" required /></label>
            <fieldset>
              <legend>Dev buy (SOL)</legend>
              {PRESETS.map((p) => (
                <button type="button" key={p} aria-pressed={devBuy === p} onClick={() => setDevBuy(p)}>{p || "None"}</button>
              ))}
            </fieldset>
            <button className="primary" disabled={busy || !publicKey || !signTransaction}>
              {busy ? status || "Launching" : publicKey ? "Launch token" : "Connect wallet to launch"}
            </button>
            {error && <p role="alert" className="down">{error}</p>}
            {result && (
              <p role="status">
                {result.confirmed ? "Token launched." : "Sent but not confirmed. Check before retrying."} Transaction {tx(result.signature)}
                <br />Mint: {result.mint}
              </p>
            )}
          </form>
        </section>

        <section id="treasury">
          <h2>Treasury Breakdown</h2>
          <div className="grid">
            {[["15%", "Team"], ["35%", "Liquid SOL Blue-Chips"], ["50%", "Smart-Money Airdrops"]].map(([pct, label]) => (
              <div className="panel" key={label}><strong>{pct}</strong><span>{label}</span></div>
            ))}
          </div>
        </section>

        <section id="payout-ledger" className="grid ledgers">
          <div>
            <h2>SOL Distributions</h2>
            <Table head={["Time", "Wallet", "SOL", "Tx"]} empty="No SOL distributions yet."
              rows={data.solPayouts.slice(0, 50).map((p) => [when(p.created_at), account(p.wallet), num(Number(p.sol)), tx(p.signature)])} />
          </div>
          <div>
            <h2>Smart-Money Token Airdrops</h2>
            <Table head={["Time", "Wallet", "Token", "Amount", "Tx"]} empty="No airdrops yet."
              rows={data.airdrops.slice(0, 50).map((a) => [when(a.created_at), account(a.wallet), a.token, num(Number(a.amount)), tx(a.signature)])} />
          </div>
        </section>
      </main>
    </div>
  );
}

const CSS = `
@import url("https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;600&display=swap");
html{scroll-behavior:smooth}
body{margin:0;background:#090c12}
.rp{color-scheme:dark;min-height:100vh;background:#090c12;color:#dce3ee;font:14px/1.5 "IBM Plex Mono",ui-monospace,monospace}
.rp a{color:#14f195;text-decoration:none}
.rp main{max-width:1200px;margin:0 auto;padding:24px 16px}
.rp h1{font-size:28px}.rp h2{font-size:18px;margin:0 0 12px}
.rp section{margin-top:40px;scroll-margin-top:90px}
.ticker{overflow:hidden;white-space:nowrap;border-bottom:1px solid #222a3a;padding:6px 0}
.ticker>div{display:inline-flex;animation:roll 30s linear infinite}
.ticker b{font-weight:400;margin-right:48px;color:#14f195}
@keyframes roll{to{transform:translateX(-50%)}}
@media(prefers-reduced-motion:reduce){.ticker>div{animation:none}html{scroll-behavior:auto}}
.rp nav{position:sticky;top:0;z-index:5;display:flex;flex-wrap:wrap;gap:16px;align-items:center;justify-content:space-between;padding:12px 16px;background:#090c12;border-bottom:1px solid #222a3a}
.rp nav ul{display:flex;flex-wrap:wrap;gap:16px;list-style:none;margin:0;padding:0}
.logo{font-weight:600;font-size:18px}.logo i{display:inline-block;width:12px;height:12px;margin-right:8px;background:linear-gradient(135deg,#9945ff,#14f195)}
.logo em{font-style:normal;color:#8d99ae}
.rp .grid{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(220px,1fr))}
.rp .ledgers{grid-template-columns:repeat(auto-fit,minmax(min(100%,460px),1fr))}
.panel{background:#111722;border:1px solid #222a3a;border-radius:6px;padding:16px;display:flex;flex-direction:column;gap:6px}
.panel strong{font-size:30px}
.muted{color:#8d99ae}.up{color:#14f195}.down{color:#ff6b81}
.scroll{overflow-x:auto;border:1px solid #222a3a;border-radius:6px;background:#111722}
.rp table{width:100%;border-collapse:collapse;white-space:nowrap}
.rp th,.rp td{text-align:left;padding:10px 12px;border-bottom:1px solid #222a3a}
.rp th{color:#8d99ae;font-weight:400}
.rp form{max-width:640px;gap:14px;overflow-wrap:anywhere}
.rp label{display:grid;gap:4px}
.rp input,.rp textarea{font:inherit;color:inherit;background:#090c12;border:1px solid #2d374b;border-radius:4px;padding:10px}
.rp fieldset{border:0;padding:0;margin:0;display:flex;flex-wrap:wrap;gap:8px}
.rp fieldset button,.rp .primary{font:inherit;color:inherit;background:#090c12;border:1px solid #2d374b;border-radius:4px;padding:8px 14px;cursor:pointer}
.rp fieldset button[aria-pressed="true"]{border-color:#14f195;color:#14f195}
.rp .primary{background:#14f195;color:#06110c;border:0;font-weight:600}
.rp .primary:disabled{opacity:.45;cursor:not-allowed}
.rp :focus-visible{outline:2px solid #9945ff;outline-offset:2px}
`;