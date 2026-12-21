import { useState, useEffect, useMemo } from "react";
import { Link } from "react-router-dom";
import { formatEther } from "viem";
import {
  ArrowLeft,
  Award,
  Crown,
  ExternalLink,
  Flame,
  Sparkles,
  Trophy,
  Users,
} from "lucide-react";
import { useLaunchpadData } from "../hooks/useLaunchpadData";
import { useWallet } from "../context/WalletContext";
import { formatUsd, shortAddr } from "../components/Brand";

const MRDN_ADDRESS = "0xe7d95AF2A587407fCEfc732c8755c3A693bf37E6";
const EXCLUDED_ADDRS = new Set([
  "0x000000000000000000000000000000000000dead",
  "0x5555457620132d1f6ed8f33a9931a7a773efefe7", // MRDN V3 pool
  "0x7c504193ce1ac4ae4c54187cb7ce526c135c88bc", // Factory
]);

interface HolderRow {
  address: string;
  balance: number;
  pct: number;
  points: number;
  isStakingContract: boolean;
}

function fmtCompact(n: number) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toFixed(0);
}

export function LeaderboardPage() {
  const { tokens } = useLaunchpadData();
  const { address } = useWallet();
  const [tab, setTab] = useState<"holders" | "creators" | "tokens">("holders");
  const [holders, setHolders] = useState<HolderRow[]>([]);
  const [loadingHolders, setLoadingHolders] = useState(true);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await fetch(
          `https://explorer.inkonchain.com/api/v2/tokens/${MRDN_ADDRESS}/holders`
        );
        if (!res.ok) return;
        const json = await res.json();
        const rows: HolderRow[] = (json?.items || [])
          .map((it: any) => {
            const addr = String(it.address?.hash || "");
            const bal = Number(formatEther(BigInt(it.value || "0")));
            const pct = (bal / 1_000_000_000) * 100;
            const isStaking = addr.toLowerCase() === "0xc2842f9e1a65c846cdb362d55fdb2e65a100577a";
            return {
              address: addr,
              balance: bal,
              pct,
              points: Math.round((bal / 1000) * (isStaking ? 3 : 1)),
              isStakingContract: isStaking,
            };
          })
          .filter((r: HolderRow) => r.address && !EXCLUDED_ADDRS.has(r.address.toLowerCase()) && r.balance > 1)
          .slice(0, 30);
        if (alive) setHolders(rows);
      } catch {
      } finally {
        if (alive) setLoadingHolders(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const creators = useMemo(() => {
    const map = new Map<
      string,
      { creator: string; launches: number; volumeUsd: number; feesUsd: number; points: number }
    >();
    for (const t of tokens) {
      const k = t.creator.toLowerCase();
      const cur = map.get(k) || {
        creator: t.creator,
        launches: 0,
        volumeUsd: 0,
        feesUsd: 0,
        points: 0,
      };
      cur.launches += 1;
      cur.volumeUsd += t.volume24hUsd;
      cur.feesUsd += t.claimedFeesUsd + t.unclaimedFeesUsd;
      cur.points = Math.round(cur.launches * 500 + cur.feesUsd * 25 + cur.volumeUsd * 0.5);
      map.set(k, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.points - a.points);
  }, [tokens]);

  const topTokens = useMemo(
    () => [...tokens].sort((a, b) => b.volume24hUsd - a.volume24hUsd || b.fdvUsd - a.fdvUsd),
    [tokens]
  );

  const myHolderRank = address
    ? holders.findIndex((h) => h.address.toLowerCase() === address.toLowerCase()) + 1
    : 0;
  const myHolderRow = myHolderRank > 0 ? holders[myHolderRank - 1] : null;

  return (
    <main className="w-full max-w-6xl mx-auto px-4 sm:px-6 pt-8 sm:pt-12 pb-16 space-y-10">
      <div className="space-y-4">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6B7280] hover:text-[#0B0D12] transition"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to markets
        </Link>

        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-[11px] font-semibold text-emerald-700">
              <Sparkles className="w-3.5 h-3.5" />
              SEASON 1 LIVE · ON-CHAIN MERIDIAN POINTS
            </div>
            <h1 className="font-serif text-4xl sm:text-5xl tracking-tight text-[#0B0D12]">
              Leaderboard &amp; <em className="italic text-[#059669]">Points</em>
            </h1>
            <p className="text-sm text-[#525866] leading-relaxed">
              Earn Season 1 Points automatically on Ink Mainnet by holding or staking{" "}
              <span className="font-semibold text-[#0B0D12]">$MRDN (3× boost)</span>, trading
              launches, or deploying top-performing tokens.
            </p>
          </div>

          <Link
            to="/stake"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#0B0D12] text-white text-xs font-semibold hover:bg-[#1F2430] transition self-start md:self-auto"
          >
            <Trophy className="w-3.5 h-3.5 text-emerald-400" />
            Boost 3× via Staking
          </Link>
        </div>
      </div>

      {/* Points Formula Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-white border border-[#E6E7EC] p-4">
          <div className="text-[11px] font-semibold text-emerald-700">Hold $MRDN</div>
          <div className="mt-1 text-xl font-bold font-mono text-[#0B0D12]">1 pt / 1K</div>
          <div className="text-[11px] text-[#6B7280] mt-0.5">Tracked live on Ink</div>
        </div>
        <div className="rounded-2xl bg-white border border-[#E6E7EC] p-4">
          <div className="text-[11px] font-semibold text-emerald-700">Stake $MRDN</div>
          <div className="mt-1 text-xl font-bold font-mono text-emerald-600">3× Boost</div>
          <div className="text-[11px] text-[#6B7280] mt-0.5">+ Real WETH yield</div>
        </div>
        <div className="rounded-2xl bg-white border border-[#E6E7EC] p-4">
          <div className="text-[11px] font-semibold text-[#0B0D12]">Launch Token</div>
          <div className="mt-1 text-xl font-bold font-mono text-[#0B0D12]">+500 pts</div>
          <div className="text-[11px] text-[#6B7280] mt-0.5">+25 pts per $1 fee</div>
        </div>
        <div className="rounded-2xl bg-[#0B0D12] text-white p-4">
          <div className="text-[11px] text-white/65">Your Season 1 Rank</div>
          <div className="mt-1 text-xl font-bold font-mono text-emerald-400">
            {myHolderRank > 0 ? `#${myHolderRank}` : address ? "Unranked" : "Connect"}
          </div>
          <div className="text-[11px] font-mono text-white/60 mt-0.5">
            {myHolderRow ? `${myHolderRow.points.toLocaleString()} pts` : "Hold or stake $MRDN"}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="space-y-4">
        <div className="inline-flex rounded-full bg-white border border-[#E6E7EC] p-1">
          {[
            ["holders", "Top $MRDN Holders", Users],
            ["creators", "Top Creators", Award],
            ["tokens", "Top Launches", Crown],
          ].map(([key, label, Icon]: any) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-semibold transition ${
                tab === key
                  ? "bg-[#0B0D12] text-white"
                  : "text-[#525866] hover:text-[#0B0D12]"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>

        <div className="rounded-3xl bg-white border border-[#E6E7EC] overflow-hidden">
          {tab === "holders" && (
            <div className="divide-y divide-[#F0F1F4]">
              {loadingHolders ? (
                <div className="p-10 text-center text-xs text-[#6B7280]">
                  Loading live $MRDN leaderboard from Ink Explorer…
                </div>
              ) : (
                holders.map((h, i) => (
                  <div
                    key={h.address}
                    className="px-6 py-3.5 flex items-center justify-between gap-4 hover:bg-[#FAFAF8] transition"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold font-mono shrink-0 ${
                          i === 0
                            ? "bg-amber-100 text-amber-800"
                            : i === 1
                            ? "bg-slate-100 text-slate-700"
                            : i === 2
                            ? "bg-orange-100 text-orange-800"
                            : "bg-[#F3F4F6] text-[#6B7280]"
                        }`}
                      >
                        {i + 1}
                      </span>
                      <div className="min-w-0">
                        <a
                          href={`https://explorer.inkonchain.com/address/${h.address}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-mono font-semibold text-[#0B0D12] hover:text-emerald-700"
                        >
                          {h.isStakingContract ? "MeridianStaking Pool" : shortAddr(h.address)}
                          <ExternalLink className="w-3 h-3 text-[#9CA3AF]" />
                        </a>
                        <div className="text-[11px] font-mono text-[#6B7280]">
                          {fmtCompact(h.balance)} $MRDN ({h.pct.toFixed(2)}%)
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="text-sm font-bold font-mono text-emerald-700">
                        {h.points.toLocaleString()} pts
                      </div>
                      <div className="text-[10px] text-[#6B7280]">
                        {h.isStakingContract ? "3× Staked Pool" : "Season 1"}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === "creators" && (
            <div className="divide-y divide-[#F0F1F4]">
              {creators.map((c, i) => (
                <div
                  key={c.creator}
                  className="px-6 py-3.5 flex items-center justify-between gap-4 hover:bg-[#FAFAF8] transition"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-7 h-7 rounded-full bg-[#F3F4F6] text-[#0B0D12] flex items-center justify-center text-xs font-bold font-mono shrink-0">
                      {i + 1}
                    </span>
                    <div className="min-w-0">
                      <a
                        href={`https://explorer.inkonchain.com/address/${c.creator}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-mono font-semibold text-[#0B0D12] hover:text-emerald-700"
                      >
                        {shortAddr(c.creator)}
                        <ExternalLink className="w-3 h-3 text-[#9CA3AF]" />
                      </a>
                      <div className="text-[11px] font-mono text-[#6B7280]">
                        {c.launches} launches · 24h Vol {formatUsd(c.volumeUsd)} · Fees{" "}
                        {formatUsd(c.feesUsd)}
                      </div>
                    </div>
                  </div>
                  <div className="text-sm font-bold font-mono text-emerald-700 shrink-0">
                    {c.points.toLocaleString()} pts
                  </div>
                </div>
              ))}
            </div>
          )}

          {tab === "tokens" && (
            <div className="divide-y divide-[#F0F1F4]">
              {topTokens.map((t, i) => (
                <Link
                  key={t.address}
                  to={`/tokens/${t.address}`}
                  className="px-6 py-3.5 flex items-center justify-between gap-4 hover:bg-[#FAFAF8] transition"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-7 h-7 rounded-full bg-[#F3F4F6] text-[#0B0D12] flex items-center justify-center text-xs font-bold font-mono shrink-0">
                      {i + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#0B0D12]">
                        ${t.symbol}{" "}
                        <span className="text-xs font-normal text-[#6B7280]">{t.name}</span>
                      </div>
                      <div className="text-[11px] font-mono text-[#6B7280] inline-flex items-center gap-2">
                        <span>MCAP {formatUsd(t.fdvUsd)}</span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-0.5 text-orange-600">
                          <Flame className="w-3 h-3" /> {fmtCompact(t.totalTokensBurned)} burned
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-sm font-bold font-mono text-[#0B0D12]">
                      {formatUsd(t.volume24hUsd)}
                    </div>
                    <div className="text-[10px] text-[#6B7280]">24h volume</div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
