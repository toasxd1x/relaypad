'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { Radio, Wallet, Zap, Upload, Rocket, Globe, Send, ExternalLink, CheckCircle2 } from 'lucide-react';

const usd = (n: number) => '$' + Math.round(n).toLocaleString('en-US');

const NAV = [
  ['Alpha Feed', 'feed'],
  ['Smart Wallets', 'wallets'],
  ['Launch on RelayPad', 'launch'],
  ['Payout Ledger', 'ledger'],
  ['Treasury', 'treasury'],
];

// Demo data: replace with your indexer / API responses.
const SIGNALS = [
  { ticker: 'PIXL', name: 'Pixel Llama', age: '2m', mcap: 18400, entries: 2, rates: [78, 71] },
  { ticker: 'ORBT', name: 'Orbit Otter', age: '4m', mcap: 42100, entries: 3, rates: [82, 69, 74] },
  { ticker: 'MOCHI', name: 'Mochi Mode', age: '6m', mcap: 12900, entries: 2, rates: [66, 80] },
  { ticker: 'VOLT', name: 'Volt Toad', age: '9m', mcap: 27600, entries: 1, rates: [73] },
  { ticker: 'KELP', name: 'Kelp Cat', age: '11m', mcap: 9800, entries: 1, rates: [64] },
];

const WALLETS = [
  { addr: '7xKq…9fPa', rate: 82, trades: 214, pnl: '+1,284 SOL' },
  { addr: 'Bn3T…w2Lc', rate: 80, trades: 167, pnl: '+941 SOL' },
  { addr: 'F9mZ…4kRe', rate: 78, trades: 302, pnl: '+876 SOL' },
  { addr: 'Qd8V…h7Ns', rate: 74, trades: 121, pnl: '+512 SOL' },
  { addr: '3pLx…Ty6M', rate: 71, trades: 189, pnl: '+430 SOL' },
];

const SOL_LOG = [
  ['Dec 29, 14:00', '42.8 SOL', '3,912 holders', '5Hd2…qP1x'],
  ['Dec 29, 08:00', '37.1 SOL', '3,870 holders', '9aWm…Lk3v'],
  ['Dec 28, 20:00', '51.4 SOL', '3,801 holders', '2RtY…mN8c'],
  ['Dec 28, 14:00', '29.6 SOL', '3,744 holders', 'Ce7B…x4Ju'],
];

const DROP_LOG = [
  ['Dec 29, 13:42', '1.2M ORBT', '25 wallets tracked', '8kPf…2sDa'],
  ['Dec 29, 09:15', '860K FERN', '23 wallets tracked', 'Hq4n…Vb9e'],
  ['Dec 28, 22:07', '2.4M DUNE', '25 wallets tracked', 'Mz6c…T1ro'],
  ['Dec 28, 16:30', '540K NOVA', '24 wallets tracked', '4yGu…Wd5h'],
];

const SPLIT = [
  { label: 'Team', pct: 15, bar: 'bg-zinc-500', text: 'text-zinc-300' },
  { label: 'Liquid SOL blue-chips', pct: 35, bar: 'bg-emerald-400', text: 'text-emerald-400' },
  { label: 'Smart-Money airdrops', pct: 50, bar: 'bg-cyan-400', text: 'text-cyan-400' },
];

// Simulation: the order in which wallets "enter" coins (row indexes).
const SEQ = [0, 3, 2, 4, 3, 4];
const EXTRA = [76, 70];
const AVATARS = ['from-emerald-400 to-cyan-500', 'from-fuchsia-500 to-orange-400', 'from-amber-300 to-rose-500', 'from-sky-400 to-indigo-500', 'from-lime-300 to-emerald-600'];

const CSS = `
@keyframes tape { to { transform: translateX(-50%); } }
@keyframes pop { from { transform: translateY(16px); opacity: 0; } }
@keyframes flash { from { background: rgba(52, 211, 153, .35); } }
.tape { animation: tape 30s linear infinite; }
.tape:hover { animation-play-state: paused; }
.pop { animation: pop .35s ease-out; }
.flash { animation: flash 1.6s ease-out; }
@media (prefers-reduced-motion: reduce) { .tape, .pop, .flash { animation: none; } }
`;

const input =
  'w-full rounded-md border border-zinc-800 bg-black px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-400 focus:outline-none';

function Panel({ id, title, aside, children }: { id: string; title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-32 rounded-lg border border-zinc-800 bg-zinc-950 lg:scroll-mt-20">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 px-4 py-3">
        <h2 className="font-semibold text-zinc-100">{title}</h2>
        {aside && <span className="text-xs text-zinc-500">{aside}</span>}
      </header>
      {children}
    </section>
  );
}

function Table({ head, children }: { head: string[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full whitespace-nowrap text-left text-sm">
        <thead className="text-xs text-zinc-500">
          <tr>{head.map((h) => <th key={h} className="px-4 py-2 font-normal">{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-zinc-900 font-mono">{children}</tbody>
      </table>
    </div>
  );
}

export default function Page() {
  const [tab, setTab] = useState('feed');
  const [connected, setConnected] = useState(false);
  const [fees, setFees] = useState(1482600);
  const [preview, setPreview] = useState<string | null>(null);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const t = setInterval(() => setFees((f) => f + 140), 3000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const [presets, setPresets] = useState(['0.1', '0.5', '1', '2', '5']);
  const [picked, setPicked] = useState(-1); // -1 means no first buy
  const [editing, setEditing] = useState(false);
  const firstBuy = picked < 0 ? 0 : Number(presets[picked]) || 0;

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('relaypad-presets') || 'null');
      if (Array.isArray(saved) && saved.length === 5) setPresets(saved.map(String));
    } catch {}
  }, []);

  const toggleEditing = () => {
    if (editing) {
      const clean = presets.map((v) => (Number(v) > 0 ? String(Number(v)) : '0.1'));
      setPresets(clean);
      try {
        localStorage.setItem('relaypad-presets', JSON.stringify(clean));
      } catch {}
    }
    setEditing(!editing);
  };
  const [tweet, setTweet] = useState('');
  const [reply, setReply] = useState('');
  const tweetId = tweet.trim().match(/^(?:https?:\/\/)?(?:www\.|mobile\.)?(?:x|twitter)\.com\/\w+\/status\/(\d+)(?:[/?#]|$)/i)?.[1];
  const replyUrl = `https://x.com/intent/tweet?in_reply_to=${tweetId}&text=${encodeURIComponent(reply)}`;

  const [tick, setTick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTick((n) => n + 1), 3500);
    return () => clearInterval(t);
  }, []);

  const step = tick % (SEQ.length + 2);
  const done = SEQ.slice(0, step);
  const hit = step > 0 && step <= SEQ.length ? SEQ[step - 1] : -1;
  const signals = SIGNALS.map((c, i) => {
    const added = done.filter((x) => x === i).length;
    return {
      ...c,
      entries: c.entries + added,
      rates: [...c.rates, ...EXTRA.slice(0, added)],
      mcap: c.mcap * (1 + added * 0.12),
    };
  });
  const bought = hit >= 0 && signals[hit].entries === 3 ? signals[hit] : null;
  const tape = signals.map((c) => `$${c.ticker} ${c.entries}/3 wallets at ${usd(c.mcap)}`);

  const paid = fees * 0.85;

  return (
    <div className="min-h-screen bg-black text-zinc-300 antialiased">
      <style>{CSS}</style>
      <div className="overflow-hidden border-b border-zinc-800 bg-zinc-950 py-1.5 font-mono text-xs">
        <div className="tape flex w-max">
          {[...tape, ...tape].map((t, i) => (
            <span key={i} className={`px-6 ${i % 2 ? 'text-cyan-300' : 'text-emerald-300'}`}>{t}</span>
          ))}
        </div>
      </div>
      {bought && (
        <div key={tick} role="status" className="pop fixed bottom-4 right-4 z-20 flex items-center gap-3 rounded-lg border border-emerald-400 bg-black px-4 py-3 shadow-lg shadow-emerald-500/30">
          <Zap className="h-5 w-5 text-emerald-400" />
          <p className="text-sm text-white">Demo auto-buy triggered: <b>${bought.ticker}</b><span className="block text-xs text-zinc-400">3 of 3 smart wallets entered</span></p>
        </div>
      )}
      <nav className="sticky top-0 z-10 border-b border-zinc-800 bg-black/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <a href="#" className="flex items-center gap-2 font-mono text-lg font-bold text-white">
            <Zap className="h-5 w-5 text-emerald-400" /> RelayPad
          </a>
          <div className="order-last flex w-full gap-1 overflow-x-auto text-sm lg:order-none lg:w-auto">
            {NAV.map(([label, id]) => (
              <button key={id} type="button" onClick={() => setTab(id)} aria-current={tab === id ? 'page' : undefined} className={`whitespace-nowrap rounded px-3 py-1.5 ${tab === id ? 'bg-emerald-400/15 text-emerald-300' : 'text-zinc-400 hover:bg-zinc-900 hover:text-cyan-300'}`}>
                {label}
              </button>
            ))}
          </div>
          <button onClick={() => setConnected(!connected)} className="ml-auto flex items-center gap-2 rounded-md border border-emerald-400/50 px-3 py-1.5 text-sm text-emerald-300 hover:bg-emerald-400/10">
            <Wallet className="h-4 w-4" /> {connected ? 'Demo…W4ll' : 'Connect Wallet'}
          </button>
        </div>
      </nav>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6">
        <div hidden={tab !== 'feed'} className="space-y-6">
        <div className="rounded-lg border border-emerald-400/30 bg-gradient-to-br from-emerald-500/15 via-zinc-950 to-cyan-500/15 shadow-2xl shadow-emerald-500/10">
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5">
            <p className="flex items-center gap-2 font-mono text-sm text-cyan-300">
              <Radio className="h-4 w-4 motion-safe:animate-pulse" /> Scanning Smart Wallets...
            </p>
            <span className="rounded border border-amber-400/40 px-2 py-0.5 text-xs text-amber-300">Demo data</span>
          </div>
          <div className="px-5 py-5">
            <h1 className="text-sm text-zinc-400">Total Paid Out ($)</h1>
            <p className="font-mono text-5xl font-bold tabular-nums text-emerald-400 drop-shadow-[0_0_24px_rgba(52,211,153,0.5)] sm:text-7xl">{usd(paid)}</p>
          </div>
          <dl className="grid border-t border-zinc-800 sm:grid-cols-3 sm:divide-x sm:divide-zinc-800">
            {[
              ['35% SOL Blue-Chip Distributed', usd(fees * 0.35), 'text-emerald-300'],
              ['50% Smart-Money Airdrops', usd(fees * 0.5), 'text-cyan-300'],
              ['Tracked Pro Wallets', '25 Active', 'text-white'],
            ].map(([k, v, c]) => (
              <div key={k} className="px-5 py-4">
                <dt className="text-xs text-zinc-500">{k}</dt>
                <dd className={`mt-1 font-mono text-2xl tabular-nums ${c}`}>{v}</dd>
              </div>
            ))}
          </dl>
        </div>

        <Panel id="feed" title="Live Smart-Money Signal Feed" aside="Auto-buy triggers at 3 smart wallets">
          <Table head={['Pump.fun coin', 'Signals', 'Wallet win rates', 'Entry market cap', 'Auto-buy status']}>
            {signals.map((s, i) => (
              <tr key={`${s.ticker}-${s.entries}`} className={`${i === hit ? 'flash' : ''} ${s.entries === 2 ? 'bg-cyan-400/5' : ''}`}>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <span className={`flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br font-bold text-black ${AVATARS[i]}`}>{s.ticker[0]}</span>
                    <span>
                      <span className="font-bold text-white">${s.ticker}</span>
                      <span className="block font-sans text-xs text-zinc-500">{s.name}, {s.age} old</span>
                    </span>
                  </div>
                </td>
                <td className="px-4 py-3">
                  <div className="mb-1 flex gap-1" aria-hidden>
                    {[0, 1, 2].map((i) => (
                      <span key={i} className={`h-2 w-7 rounded-sm ${i < s.entries ? 'bg-emerald-400' : 'bg-zinc-800'}`} />
                    ))}
                  </div>
                  <span className="text-xs text-zinc-400">{s.entries}/3 Smart Wallets Entered</span>
                </td>
                <td className="px-4 py-3 text-emerald-300">{s.rates.map((r) => r + '%').join('  ')}</td>
                <td className="px-4 py-3">{usd(s.mcap)}</td>
                <td className="px-4 py-3">
                  {s.entries === 3 ? (
                    <span className="flex items-center gap-1 text-emerald-400"><CheckCircle2 className="h-4 w-4" /> Auto-bought</span>
                  ) : s.entries === 2 ? (
                    <span className="text-cyan-300">1 Signal Away from Auto-Buy</span>
                  ) : (
                    <span className="text-zinc-500">Watching</span>
                  )}
                </td>
              </tr>
            ))}
          </Table>
        </Panel>

        </div>

        <div hidden={tab !== 'wallets'}>
          <Panel id="wallets" title="Smart Wallets" aside="Top 5 of 25, last 30 days">
            <Table head={['Wallet', 'Win rate', 'Trades', 'Realized PnL']}>
              {WALLETS.map((w) => (
                <tr key={w.addr}>
                  <td className="px-4 py-3 text-cyan-300">{w.addr}</td>
                  <td className="px-4 py-3">{w.rate}%</td>
                  <td className="px-4 py-3">{w.trades}</td>
                  <td className="px-4 py-3 text-emerald-400">{w.pnl}</td>
                </tr>
              ))}
            </Table>
          </Panel>

        </div>

        <div hidden={tab !== 'launch'} className="mx-auto max-w-2xl">
          <Panel id="launch" title="Launch on RelayPad">
            <form
              className="grid gap-3 p-4 sm:grid-cols-2"
              onSubmit={(e) => {
                e.preventDefault();
                setConnected(true);
                setNotice(`Demo only: first buy of ${firstBuy} SOL selected. No token was created and no SOL was spent.`);
              }}
            >
              <label className="flex cursor-pointer items-center gap-3 rounded-md border border-dashed border-zinc-700 p-3 hover:border-cyan-400 sm:col-span-2">
                <span className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-md bg-zinc-900">
                  {preview ? <img src={preview} alt="Token preview" className="h-full w-full object-cover" /> : <Upload className="h-5 w-5 text-zinc-500" />}
                </span>
                <span className="text-sm text-zinc-400">Upload token image (PNG, JPG or GIF)</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/gif"
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) setPreview(URL.createObjectURL(f));
                  }}
                />
              </label>
              <input required aria-label="Name" placeholder="Name" maxLength={32} className={input} />
              <input required aria-label="Ticker" placeholder="Ticker" maxLength={10} className={`${input} uppercase`} />
              <div className="space-y-2 sm:col-span-2">
                <input aria-label="Tweet link" placeholder="Paste a tweet link (x.com/user/status/...)" value={tweet} onChange={(e) => setTweet(e.target.value)} className={input} />
                {tweet && !tweetId && <p className="text-xs text-amber-300">That isn’t a tweet link. Copy the link from the post’s share menu.</p>}
                {tweetId && (
                  <div className="space-y-2 rounded-md border border-cyan-400/30 bg-cyan-400/5 p-3">
                    <a href={`https://x.com/i/status/${tweetId}`} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-xs text-cyan-300">
                      View the linked tweet <ExternalLink className="h-3 w-3" />
                    </a>
                    <textarea aria-label="Your reply" placeholder="Write your reply" rows={3} maxLength={280} value={reply} onChange={(e) => setReply(e.target.value)} className={input} />
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-zinc-500">{reply.length}/280</span>
                      {reply.trim() && (
                        <a href={replyUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 rounded-md bg-cyan-400 px-3 py-1.5 text-sm font-semibold text-black hover:bg-cyan-300">
                          <Send className="h-4 w-4" /> Reply on X
                        </a>
                      )}
                    </div>
                  </div>
                )}
              </div>
              {([[Globe, 'Website'], [Send, 'Telegram']] as const).map(([Icon, label]) => (
                <div key={label} className="relative">
                  <Icon className="absolute left-3 top-2.5 h-4 w-4 text-zinc-600" />
                  <input aria-label={label} placeholder={label} className={`${input} pl-9`} />
                </div>
              ))}
              <fieldset className="sm:col-span-2">
                <legend className="mb-2 text-sm text-zinc-400">First buy (SOL)</legend>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                  {['None', ...presets].map((value, i) =>
                    editing && i > 0 ? (
                      <input
                        key={i}
                        type="number"
                        min="0"
                        step="any"
                        aria-label={`Preset ${i} in SOL`}
                        value={value}
                        onChange={(e) => setPresets(presets.map((p, j) => (j === i - 1 ? e.target.value : p)))}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            toggleEditing();
                          }
                        }}
                        className="w-full rounded-md border border-cyan-400/60 bg-black py-2 text-center font-mono text-sm text-cyan-300"
                      />
                    ) : (
                      <label key={i} className="cursor-pointer">
                        <input type="radio" name="firstBuy" checked={picked === i - 1} onChange={() => setPicked(i - 1)} className="peer sr-only" />
                        <span className="block rounded-md border border-zinc-800 bg-black py-2 text-center font-mono text-sm hover:border-cyan-400 peer-checked:border-emerald-400 peer-checked:bg-emerald-400/15 peer-checked:text-emerald-300 peer-focus-visible:ring-2 peer-focus-visible:ring-cyan-400">
                          {value}
                        </span>
                      </label>
                    ),
                  )}
                </div>
                <button type="button" onClick={toggleEditing} className="mt-2 text-xs text-cyan-300 hover:underline">
                  {editing ? 'Save amounts' : 'Edit amounts'}
                </button>
              </fieldset>
              <button className="flex items-center justify-center gap-2 rounded-md bg-emerald-400 py-2.5 font-semibold text-black hover:bg-emerald-300 sm:col-span-2">
                <Rocket className="h-4 w-4" /> Connect Wallet & Launch
              </button>
              {notice && <p role="status" className="text-sm text-cyan-300 sm:col-span-2">{notice}</p>}
            </form>
          </Panel>
        </div>

        <div hidden={tab !== 'treasury'}>
        <Panel id="treasury" title="Treasury" aside={`${usd(fees)} total inflow`}>
          <div className="p-4">
            <div className="flex h-4 overflow-hidden rounded">
              {SPLIT.map((s) => <div key={s.label} className={s.bar} style={{ width: `${s.pct}%` }} />)}
            </div>
            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              {SPLIT.map((s) => (
                <div key={s.label}>
                  <p className="text-sm text-zinc-500">{s.pct}% {s.label}</p>
                  <p className={`font-mono text-2xl tabular-nums ${s.text}`}>{usd((fees * s.pct) / 100)}</p>
                </div>
              ))}
            </div>
          </div>
        </Panel>

        </div>

        <div hidden={tab !== 'ledger'}>
        <div className="grid gap-6 lg:grid-cols-2">
          {[
            { id: 'sol', title: 'SOL Distributions', rows: SOL_LOG, color: 'text-emerald-400' },
            { id: 'drops', title: 'Smart-Money Token Airdrops', rows: DROP_LOG, color: 'text-cyan-300' },
          ].map((log) => (
            <Panel key={log.id} id={log.id} title={log.title} aside="Recent payouts">
              <Table head={['Time (UTC)', 'Amount', 'Recipients', 'Tx']}>
                {log.rows.map(([time, amount, to, tx]) => (
                  <tr key={tx}>
                    <td className="px-4 py-3 text-zinc-500">{time}</td>
                    <td className={`px-4 py-3 ${log.color}`}>{amount}</td>
                    <td className="px-4 py-3">{to}</td>
                    <td className="px-4 py-3 text-zinc-500">
                      <span className="flex items-center gap-1">{tx} <ExternalLink className="h-3 w-3" /></span>
                    </td>
                  </tr>
                ))}
              </Table>
            </Panel>
          ))}
        </div>
        </div>
      </main>
    </div>
  );
}
