import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { parseEther } from "viem";
import {
  Activity,
  ArrowUpDown,
  Check,
  Copy,
  ExternalLink,
  Flame,
  LayoutGrid,
  RefreshCw,
  Search,
  Sparkles,
  Star,
  Table2,
  TrendingUp,
  Zap,
} from "lucide-react";
import { useLaunchpadData } from "../hooks/useLaunchpadData";
import { useWallet } from "../context/WalletContext";
import { useLanguage } from "../context/LanguageContext";

const GECKO_BASE = "https://api.geckoterminal.com/api/v2/networks/ink";
const HL_INFO_URL = "https://api.hyperliquid.xyz/info";
const SWAP_ROUTER_02 = "0x177778F19E89dD1012BdBe603F144088A95C4B53" as const;
const QUOTER_V2 = "0x96b572D2d880cf2Fa2563651BD23ADE6f5516652" as const;
const WETH_INK = "0x4200000000000000000000000000000000000006" as const;
const WATCHLIST_KEY = "meridian-watchlist-v1";

type Timeframe = "m5" | "h1" | "h6" | "h24";
type ViewMode = "discover" | "pulse";
type FilterTab = "all" | "meridian" | "new" | "trending" | "watchlist";
type SortField = "vol" | "mcap" | "liq" | "txns" | "age" | "chg";

interface TerminalToken {
  id: string;
  address: string;
  poolAddress: string;
  symbol: string;
  name: string;
  quoteSymbol: string;
  dexName: string;
  isMeridian: boolean;
  imageUrl?: string;
  priceUsd: number;
  mcapUsd: number;
  liqUsd: number;
  createdAtMs: number;
  vol: Record<Timeframe, number>;
  chg: Record<Timeframe, number>;
  buys: Record<Timeframe, number>;
  sells: Record<Timeframe, number>;
  buyers24h: number;
  sellers24h: number;
  sparkline: number[];
  source: "meridian" | "trending" | "new" | "top";
}

function fmtUsd(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return "$0";
  if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(2)}M`;
  if (n >= 1e3) return `$${(n / 1e3).toFixed(2)}K`;
  if (n >= 1) return `$${n.toFixed(2)}`;
  return `$${n.toFixed(4)}`;
}

function fmtPrice(p: number): string {
  if (!Number.isFinite(p) || p <= 0) return "$0.00";
  if (p >= 1000) return `$${p.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
  if (p >= 1) return `$${p.toFixed(3)}`;
  if (p >= 0.001) return `$${p.toFixed(5)}`;
  return `$${p.toExponential(2)}`;
}

function fmtAge(createdAtMs: number): string {
  if (!createdAtMs || createdAtMs <= 0) return "—";
  const sec = Math.max(1, Math.floor((Date.now() - createdAtMs) / 1000));
  if (sec < 60) return `${sec}s`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h`;
  const d = Math.floor(hr / 24);
  if (d < 365) return `${d}d`;
  return `${Math.floor(d / 365)}y`;
}

function buildSparkline(chg: { h24: number; h6: number; h1: number; m30: number; m15: number; m5: number }): number[] {
  // Reconstruct normalized price path ending at 100
  const back = (pct: number) => {
    const denom = 1 + pct / 100;
    return denom > 0.05 ? 100 / denom : 100;
  };
  const p24 = back(chg.h24);
  const p6 = back(chg.h6);
  const p1 = back(chg.h1);
  const p30 = back(chg.m30);
  const p15 = back(chg.m15);
  const p5 = back(chg.m5);
  return [
    p24,
    (p24 + p6) / 2,
    p6,
    (p6 + p1) / 2,
    p1,
    p30,
    p15,
    p5,
    100,
  ];
}

function Sparkline({ points, positive }: { points: number[]; positive: boolean }) {
  const w = 84;
  const h = 28;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;
  const coords = points.map((v, i) => {
    const x = (i / Math.max(1, points.length - 1)) * (w - 4) + 2;
    const y = h - 3 - ((v - min) / span) * (h - 6);
    return [x, y] as const;
  });
  const lineD = coords.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const areaD = `${lineD} L${coords[coords.length - 1][0].toFixed(1)},${h} L${coords[0][0].toFixed(1)},${h} Z`;
  const stroke = positive ? "#10B981" : "#F43F5E";
  const fill = positive ? "rgba(16,185,129,0.16)" : "rgba(244,63,94,0.16)";
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="overflow-visible shrink-0">
      <path d={areaD} fill={fill} />
      <path d={lineD} fill="none" stroke={stroke} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function TokenAvatar({ symbol, imageUrl, isMeridian }: { symbol: string; imageUrl?: string; isMeridian: boolean }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className="relative shrink-0">
      {imageUrl && !failed ? (
        <img
          src={imageUrl}
          alt={symbol}
          onError={() => setFailed(true)}
          className="w-9 h-9 rounded-xl object-cover bg-white/10 ring-1 ring-white/15"
          loading="lazy"
        />
      ) : (
        <div
          className={`w-9 h-9 rounded-xl flex items-center justify-center font-mono font-extrabold text-xs text-white ring-1 ring-white/15 ${
            isMeridian
              ? "bg-gradient-to-br from-emerald-500 to-teal-700"
              : "bg-gradient-to-br from-slate-600 to-slate-800"
          }`}
        >
          {symbol.slice(0, 3).toUpperCase()}
        </div>
      )}
      {isMeridian && (
        <span
          title="MERIDIAN Native V3"
          className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-emerald-500 text-[#0B0E14] text-[9px] font-black flex items-center justify-center ring-2 ring-[#0B0E14]"
        >
          M
        </span>
      )}
    </div>
  );
}

const ROUTER_ABI = [
  {
    type: "function",
    name: "exactInputSingle",
    stateMutability: "payable",
    inputs: [
      {
        name: "params",
        type: "tuple",
        components: [
          { name: "tokenIn", type: "address" },
          { name: "tokenOut", type: "address" },
          { name: "fee", type: "uint24" },
          { name: "recipient", type: "address" },
          { name: "amountIn", type: "uint256" },
          { name: "amountOutMinimum", type: "uint256" },
          { name: "sqrtPriceLimitX96", type: "uint160" },
        ],
      },
    ],
    outputs: [{ name: "amountOut", type: "uint256" }],
  },
] as const;

const QUOTER_ABI = [
  {
    type: "function",
    name: "quoteExactInputSingle",
    stateMutability: "nonpayable",
    inputs: [
      {
        name: "params",
        type: "tuple",
        components: [
          { name: "tokenIn", type: "address" },
          { name: "tokenOut", type: "address" },
          { name: "amountIn", type: "uint256" },
          { name: "fee", type: "uint24" },
          { name: "sqrtPriceLimitX96", type: "uint160" },
        ],
      },
    ],
    outputs: [
      { name: "amountOut", type: "uint256" },
      { name: "sqrtPriceX96After", type: "uint160" },
      { name: "initializedTicksCrossed", type: "uint32" },
      { name: "gasEstimate", type: "uint256" },
    ],
  },
] as const;

export function TerminalPage() {
  const { tokens: meridianTokens, publicClient, ethUsdPrice } = useLaunchpadData();
  const { address, isConnected, walletClient, chainId, selectedChainId, switchChain, setShowConnectModal } = useWallet();
  const { t } = useLanguage();
  const navigate = useNavigate();

  const [viewMode, setViewMode] = useState<ViewMode>("discover");
  const [filterTab, setFilterTab] = useState<FilterTab>("all");
  const [tf, setTf] = useState<Timeframe>("h24");
  const [sortField, setSortField] = useState<SortField>("vol");
  const [sortAsc, setSortAsc] = useState(false);
  const [search, setSearch] = useState("");
  const [quickBuyEth, setQuickBuyEth] = useState("0.05");
  const [geckoTokens, setGeckoTokens] = useState<TerminalToken[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedAddr, setCopiedAddr] = useState<string | null>(null);
  const [buyingAddr, setBuyingAddr] = useState<string | null>(null);
  const [toast, setToast] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [dockPrices, setDockPrices] = useState<{ btc: number; eth: number; sol: number; hype: number }>({
    btc: 0,
    eth: 0,
    sol: 0,
    hype: 0,
  });

  const [watchlist, setWatchlist] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(WATCHLIST_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const toggleWatch = (addr: string) => {
    const low = addr.toLowerCase();
    setWatchlist((prev) => {
      const next = prev.includes(low) ? prev.filter((x) => x !== low) : [...prev, low];
      try {
        localStorage.setItem(WATCHLIST_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const fetchInkDexPools = useCallback(async () => {
    try {
      const [trendRes, newRes, topRes] = await Promise.all([
        fetch(`${GECKO_BASE}/trending_pools?include=base_token,quote_token,dex&page=1`).then((r) => (r.ok ? r.json() : null)).catch(() => null),
        fetch(`${GECKO_BASE}/new_pools?include=base_token,quote_token,dex&page=1`).then((r) => (r.ok ? r.json() : null)).catch(() => null),
        fetch(`${GECKO_BASE}/pools?include=base_token,quote_token,dex&page=1&sort=h24_volume_usd_desc`).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      ]);

      const includedMap = new Map<string, any>();
      for (const res of [trendRes, newRes, topRes]) {
        for (const inc of res?.included || []) {
          includedMap.set(`${inc.type}:${inc.id}`, inc.attributes || {});
        }
      }

      const byToken = new Map<string, TerminalToken>();

      const ingest = (res: any, source: "trending" | "new" | "top") => {
        for (const pool of res?.data || []) {
          const a = pool?.attributes || {};
          const rel = pool?.relationships || {};
          const baseId = rel?.base_token?.data?.id || "";
          const quoteId = rel?.quote_token?.data?.id || "";
          const dexId = rel?.dex?.data?.id || "";
          const baseAttr = includedMap.get(`token:${baseId}`) || {};
          const quoteAttr = includedMap.get(`token:${quoteId}`) || {};
          const dexAttr = includedMap.get(`dex:${dexId}`) || {};

          const addr = String(baseAttr.address || baseId.replace(/^ink_/, "") || "").toLowerCase();
          if (!addr || !addr.startsWith("0x")) continue;

          const nameParts = String(a.name || "").split("/").map((s: string) => s.trim());
          const symbol = String(baseAttr.symbol || nameParts[0] || "TOKEN");
          const name = String(baseAttr.name || symbol);
          const quoteSymbol = String(quoteAttr.symbol || nameParts[1] || "ETH");
          const dexName = String(dexAttr.name || dexId || "Ink DEX");

          const pcp = a.price_change_percentage || {};
          const chgM5 = Number(pcp.m5 || 0);
          const chgM15 = Number(pcp.m15 || chgM5);
          const chgM30 = Number(pcp.m30 || chgM15);
          const chgH1 = Number(pcp.h1 || 0);
          const chgH6 = Number(pcp.h6 || chgH1);
          const chgH24 = Number(pcp.h24 || 0);

          const v = a.volume_usd || {};
          const tx = a.transactions || {};

          const item: TerminalToken = {
            id: pool.id || addr,
            address: addr,
            poolAddress: String(a.address || ""),
            symbol,
            name,
            quoteSymbol,
            dexName,
            isMeridian: false,
            imageUrl: baseAttr.image_url && baseAttr.image_url !== "missing.png" ? baseAttr.image_url : undefined,
            priceUsd: Number(a.base_token_price_usd || 0),
            mcapUsd: Number(a.market_cap_usd || a.fdv_usd || 0),
            liqUsd: Number(a.reserve_in_usd || 0),
            createdAtMs: a.pool_created_at ? new Date(a.pool_created_at).getTime() : 0,
            vol: {
              m5: Number(v.m5 || 0),
              h1: Number(v.h1 || 0),
              h6: Number(v.h6 || 0),
              h24: Number(v.h24 || 0),
            },
            chg: {
              m5: chgM5,
              h1: chgH1,
              h6: chgH6,
              h24: chgH24,
            },
            buys: {
              m5: Number(tx.m5?.buys || 0),
              h1: Number(tx.h1?.buys || 0),
              h6: Number(tx.h6?.buys || 0),
              h24: Number(tx.h24?.buys || 0),
            },
            sells: {
              m5: Number(tx.m5?.sells || 0),
              h1: Number(tx.h1?.sells || 0),
              h6: Number(tx.h6?.sells || 0),
              h24: Number(tx.h24?.sells || 0),
            },
            buyers24h: Number(tx.h24?.buyers || 0),
            sellers24h: Number(tx.h24?.sellers || 0),
            sparkline: buildSparkline({
              h24: chgH24,
              h6: chgH6,
              h1: chgH1,
              m30: chgM30,
              m15: chgM15,
              m5: chgM5,
            }),
            source,
          };

          const existing = byToken.get(addr);
          if (!existing || item.liqUsd > existing.liqUsd) {
            byToken.set(addr, item);
          }
        }
      };

      ingest(trendRes, "trending");
      ingest(topRes, "top");
      ingest(newRes, "new");

      setGeckoTokens(Array.from(byToken.values()));
    } catch {
      // ignore transient errors
    } finally {
      setLoading(false);
    }
  }, []);

  // Poll GeckoTerminal Ink pools every 15s + Hyperliquid dock prices every 15s
  useEffect(() => {
    fetchInkDexPools();
    const id = window.setInterval(fetchInkDexPools, 15_000);
    return () => window.clearInterval(id);
  }, [fetchInkDexPools]);

  useEffect(() => {
    const loadDock = async () => {
      try {
        const res = await fetch(HL_INFO_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ type: "allMids" }),
        });
        if (!res.ok) return;
        const mids = await res.json();
        setDockPrices({
          btc: Number(mids?.BTC || 0),
          eth: Number(mids?.ETH || 0),
          sol: Number(mids?.SOL || 0),
          hype: Number(mids?.HYPE || 0),
        });
      } catch {
        // ignore
      }
    };
    loadDock();
    const id = window.setInterval(loadDock, 15_000);
    return () => window.clearInterval(id);
  }, []);

  // Merge MERIDIAN V3 Factory pools + all Ink DEX pools
  const mergedTokens = useMemo<TerminalToken[]>(() => {
    const map = new Map<string, TerminalToken>();

    for (const gt of geckoTokens) {
      map.set(gt.address.toLowerCase(), gt);
    }

    for (const mt of meridianTokens) {
      const addr = mt.address.toLowerCase();
      const existing = map.get(addr);
      const mcap = mt.marketCapUsd || existing?.mcapUsd || 0;
      const vol24 = mt.volume24hUsd || existing?.vol.h24 || 0;
      const liq = mt.liquidityUsd || existing?.liqUsd || 0;
      const chg24 = mt.priceChange24h ?? existing?.chg.h24 ?? 0;

      if (existing) {
        map.set(addr, {
          ...existing,
          isMeridian: true,
          dexName: "MERIDIAN V3",
          imageUrl: mt.imageURI || existing.imageUrl,
          mcapUsd: Math.max(mcap, existing.mcapUsd),
          liqUsd: Math.max(liq, existing.liqUsd),
          createdAtMs: mt.createdAt ? mt.createdAt * 1000 : existing.createdAtMs,
        });
      } else {
        map.set(addr, {
          id: addr,
          address: addr,
          poolAddress: mt.poolAddress || "",
          symbol: mt.symbol,
          name: mt.name,
          quoteSymbol: mt.anchorSymbol || "ETH",
          dexName: "MERIDIAN V3",
          isMeridian: true,
          imageUrl: mt.imageURI || undefined,
          priceUsd: mt.priceUsd || 0,
          mcapUsd: mcap,
          liqUsd: liq,
          createdAtMs: mt.createdAt ? mt.createdAt * 1000 : 0,
          vol: { m5: vol24 * 0.02, h1: vol24 * 0.12, h6: vol24 * 0.4, h24: vol24 },
          chg: { m5: 0, h1: chg24 * 0.25, h6: chg24 * 0.6, h24: chg24 },
          buys: { m5: 0, h1: 0, h6: 0, h24: mt.txCount24h ? Math.ceil(mt.txCount24h * 0.55) : 0 },
          sells: { m5: 0, h1: 0, h6: 0, h24: mt.txCount24h ? Math.floor(mt.txCount24h * 0.45) : 0 },
          buyers24h: 0,
          sellers24h: 0,
          sparkline: buildSparkline({
            h24: chg24,
            h6: chg24 * 0.6,
            h1: chg24 * 0.25,
            m30: chg24 * 0.12,
            m15: chg24 * 0.05,
            m5: 0,
          }),
          source: "meridian",
        });
      }
    }

    return Array.from(map.values());
  }, [geckoTokens, meridianTokens]);

  const filteredTokens = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = mergedTokens.filter((tk) => {
      if (q && !tk.symbol.toLowerCase().includes(q) && !tk.name.toLowerCase().includes(q) && !tk.address.includes(q)) {
        return false;
      }
      if (filterTab === "meridian") return tk.isMeridian;
      if (filterTab === "new") return tk.source === "new" || (tk.createdAtMs > 0 && Date.now() - tk.createdAtMs < 7 * 86400_000);
      if (filterTab === "trending") return tk.source === "trending" || tk.vol.h24 > 1000;
      if (filterTab === "watchlist") return watchlist.includes(tk.address.toLowerCase());
      return true;
    });

    list = [...list].sort((a, b) => {
      let va = 0;
      let vb = 0;
      if (sortField === "vol") {
        va = a.vol[tf];
        vb = b.vol[tf];
      } else if (sortField === "mcap") {
        va = a.mcapUsd;
        vb = b.mcapUsd;
      } else if (sortField === "liq") {
        va = a.liqUsd;
        vb = b.liqUsd;
      } else if (sortField === "txns") {
        va = a.buys[tf] + a.sells[tf];
        vb = b.buys[tf] + b.sells[tf];
      } else if (sortField === "age") {
        va = a.createdAtMs;
        vb = b.createdAtMs;
      } else if (sortField === "chg") {
        va = a.chg[tf];
        vb = b.chg[tf];
      }
      return sortAsc ? va - vb : vb - va;
    });

    return list;
  }, [mergedTokens, search, filterTab, watchlist, sortField, sortAsc, tf]);

  // Pulse 3 columns
  const pulseNew = useMemo(
    () =>
      [...mergedTokens]
        .filter((x) => x.createdAtMs > 0)
        .sort((a, b) => b.createdAtMs - a.createdAtMs)
        .slice(0, 12),
    [mergedTokens]
  );
  const pulseTrending = useMemo(
    () => [...mergedTokens].sort((a, b) => b.vol.h24 - a.vol.h24).slice(0, 12),
    [mergedTokens]
  );
  const pulseMeridian = useMemo(
    () =>
      [...mergedTokens]
        .filter((x) => x.isMeridian || x.liqUsd >= 50_000)
        .sort((a, b) => (a.isMeridian === b.isMeridian ? b.mcapUsd - a.mcapUsd : a.isMeridian ? -1 : 1))
        .slice(0, 12),
    [mergedTokens]
  );

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc((v) => !v);
    } else {
      setSortField(field);
      setSortAsc(false);
    }
  };

  const handleCopy = (addr: string) => {
    navigator.clipboard?.writeText(addr);
    setCopiedAddr(addr);
    window.setTimeout(() => setCopiedAddr(null), 1500);
  };

  const handleQuickBuy = async (tk: TerminalToken) => {
    setToast(null);
    if (!isConnected || !address) {
      setShowConnectModal(true);
      return;
    }
    const amt = Number(quickBuyEth);
    if (!Number.isFinite(amt) || amt <= 0) {
      setToast({ kind: "err", text: "Enter a valid ETH Quick-Buy amount." });
      return;
    }

    setBuyingAddr(tk.address);
    try {
      if (chainId !== selectedChainId) await switchChain(selectedChainId);
      if (!walletClient) throw new Error("Wallet client not ready");

      const value = parseEther(quickBuyEth);
      // Probe Uniswap V3 fee tiers (10000 -> 3000 -> 500) via QuoterV2
      let bestFee: number | null = tk.isMeridian ? 10000 : null;
      if (!bestFee) {
        let bestOut = 0n;
        for (const feeTier of [10000, 3000, 500]) {
          try {
            const sim = await publicClient.simulateContract({
              address: QUOTER_V2,
              abi: QUOTER_ABI,
              functionName: "quoteExactInputSingle",
              args: [
                {
                  tokenIn: WETH_INK,
                  tokenOut: tk.address as `0x${string}`,
                  amountIn: value,
                  fee: feeTier,
                  sqrtPriceLimitX96: 0n,
                },
              ],
            });
            const out = sim.result[0];
            if (out > bestOut) {
              bestOut = out;
              bestFee = feeTier;
            }
          } catch {
            // pool doesn't exist for this fee tier
          }
        }
      }

      if (!bestFee) {
        // Non-Uniswap-V3 Ink DEX token -> route user smoothly to Swap page
        setToast({
          kind: "err",
          text: `$${tk.symbol} trades on ${tk.dexName}. Opening Swap / DexScreener...`,
        });
        window.open(`https://dexscreener.com/ink/${tk.poolAddress || tk.address}`, "_blank", "noopener");
        return;
      }

      const hash = await walletClient.writeContract({
        address: SWAP_ROUTER_02,
        abi: ROUTER_ABI,
        functionName: "exactInputSingle",
        args: [
          {
            tokenIn: WETH_INK,
            tokenOut: tk.address as `0x${string}`,
            fee: bestFee,
            recipient: address,
            amountIn: value,
            amountOutMinimum: 0n,
            sqrtPriceLimitX96: 0n,
          },
        ],
        value,
        account: address,
        chain: walletClient.chain,
      });

      await publicClient.waitForTransactionReceipt({ hash });
      setToast({
        kind: "ok",
        text: `Bought ${quickBuyEth} ETH of $${tk.symbol} on Ink V3!`,
      });
    } catch (e: any) {
      setToast({
        kind: "err",
        text: e?.shortMessage || e?.message || "Quick-Buy cancelled or failed",
      });
    } finally {
      setBuyingAddr(null);
    }
  };

  const mrdnToken = mergedTokens.find((x) => x.symbol.toUpperCase() === "MRDN");

  return (
    <div className="max-w-[1440px] mx-auto px-3 sm:px-5 py-4 sm:py-5 space-y-3.5">
      {/* Unified Obsidian Pro Terminal Shell */}
      <div className="rounded-3xl overflow-hidden bg-[#0B0E14] text-slate-100 border border-white/10 shadow-[0_24px_70px_-24px_rgba(0,0,0,0.65)]">
        {/* Top Command Bar */}
        <div className="px-4 sm:px-5 py-3.5 bg-gradient-to-r from-[#0F141D] via-[#0B0E14] to-[#0E1619] border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
          {/* Left: Brand + View Switcher + Filter Pills */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-[11px] font-mono font-bold">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              INK TERMINAL
            </span>

            <div className="flex items-center bg-white/[0.04] p-0.5 rounded-xl border border-white/10">
              <button
                type="button"
                onClick={() => setViewMode("discover")}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition ${
                  viewMode === "discover"
                    ? "bg-emerald-500 text-[#0B0E14]"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                <Table2 className="w-3.5 h-3.5" />
                {t("Discover", "发现")}
              </button>
              <button
                type="button"
                onClick={() => setViewMode("pulse")}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition ${
                  viewMode === "pulse"
                    ? "bg-emerald-500 text-[#0B0E14]"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                {t("Pulse", "脉冲")}
              </button>
            </div>

            {viewMode === "discover" && (
              <div className="flex flex-wrap items-center gap-1">
                {(
                  [
                    ["all", `${t("All Ink", "全网")} (${mergedTokens.length})`],
                    ["meridian", "MERIDIAN"],
                    ["trending", t("Trending", "热门")],
                    ["new", t("New Pairs", "新池")],
                    ["watchlist", `★ (${watchlist.length})`],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setFilterTab(key)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition border ${
                      filterTab === key
                        ? "bg-white/12 text-white border-white/20"
                        : "bg-transparent text-slate-400 border-transparent hover:text-white hover:bg-white/[0.04]"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right: Timeframe + Quick-Buy + Search */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Timeframe */}
            <div className="flex items-center bg-white/[0.04] p-0.5 rounded-xl border border-white/10">
              {(
                [
                  ["m5", "5m"],
                  ["h1", "1h"],
                  ["h6", "6h"],
                  ["h24", "24h"],
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setTf(k)}
                  className={`px-2 py-1 rounded-lg text-[11px] font-mono font-semibold transition ${
                    tf === k ? "bg-emerald-500/20 text-emerald-300" : "text-slate-400 hover:text-white"
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>

            {/* Global Quick-Buy Input (BasedBot Signature) */}
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-emerald-500/10 border border-emerald-400/30">
              <Zap className="w-3.5 h-3.5 text-emerald-400" />
              <span className="text-[10px] font-mono font-bold text-emerald-300 uppercase">Q.Buy</span>
              <input
                type="number"
                step="0.01"
                min="0.001"
                value={quickBuyEth}
                onChange={(e) => setQuickBuyEth(e.target.value)}
                className="w-14 bg-transparent text-xs font-mono font-bold text-white outline-none text-right"
              />
              <span className="text-[10px] font-mono text-slate-400">ETH</span>
              <div className="hidden md:flex items-center gap-0.5 pl-1 border-l border-white/10">
                {["0.01", "0.05", "0.1"].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setQuickBuyEth(preset)}
                    className={`px-1.5 py-0.5 rounded text-[10px] font-mono transition ${
                      quickBuyEth === preset
                        ? "bg-emerald-500 text-[#0B0E14] font-bold"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            {/* Search */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t("Search ticker or 0x...", "搜索代币或合约...")}
                className="w-40 sm:w-48 pl-8 pr-3 py-1.5 rounded-xl bg-white/[0.05] border border-white/10 text-xs text-white placeholder:text-slate-500 outline-none focus:border-emerald-400"
              />
            </div>

            <button
              type="button"
              onClick={fetchInkDexPools}
              title="Refresh Ink pools"
              className="p-1.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-slate-300 transition"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Toast feedback */}
        {toast && (
          <div
            className={`px-5 py-2.5 text-xs font-mono border-b flex items-center justify-between ${
              toast.kind === "ok"
                ? "bg-emerald-500/15 border-emerald-400/25 text-emerald-200"
                : "bg-rose-500/15 border-rose-400/25 text-rose-200"
            }`}
          >
            <span>{toast.text}</span>
            <button type="button" onClick={() => setToast(null)} className="text-white/70 hover:text-white">
              ✕
            </button>
          </div>
        )}

        {/* VIEW 1: DISCOVER PRO TABLE (BasedBot Signature) */}
        {viewMode === "discover" && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[980px]">
              <thead>
                <tr className="border-b border-white/10 bg-white/[0.02] text-[10px] font-mono uppercase tracking-wider text-slate-400">
                  <th className="py-2.5 pl-5 pr-3">Pair Info / Age</th>
                  <th className="py-2.5 px-3">Trend</th>
                  <th className="py-2.5 px-3">
                    <button type="button" onClick={() => handleSort("mcap")} className="inline-flex items-center gap-1 hover:text-white">
                      Market Cap <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 px-3">
                    <button type="button" onClick={() => handleSort("liq")} className="inline-flex items-center gap-1 hover:text-white">
                      Liquidity <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 px-3">
                    <button type="button" onClick={() => handleSort("vol")} className="inline-flex items-center gap-1 hover:text-white">
                      Volume ({tf.replace("h", "h").replace("m", "m")}) <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 px-3">
                    <button type="button" onClick={() => handleSort("txns")} className="inline-flex items-center gap-1 hover:text-white">
                      TXNS <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 px-3">Traders (24h)</th>
                  <th className="py-2.5 pl-3 pr-5 text-right">Quick Buy</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05] text-xs">
                {loading && filteredTokens.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-400 font-mono">
                      Loading live Ink Mainnet pools...
                    </td>
                  </tr>
                ) : filteredTokens.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-400 font-mono">
                      No Ink tokens match your filter.
                    </td>
                  </tr>
                ) : (
                  filteredTokens.map((tk) => {
                    const chgVal = tk.chg[tf];
                    const pos = chgVal >= 0;
                    const buys = tk.buys[tf];
                    const sells = tk.sells[tf];
                    const totTx = buys + sells;
                    const buyPct = totTx > 0 ? Math.round((buys / totTx) * 100) : 50;
                    const starred = watchlist.includes(tk.address.toLowerCase());

                    return (
                      <tr
                        key={tk.id}
                        className="hover:bg-white/[0.03] transition group"
                      >
                        {/* Pair Info / Age */}
                        <td className="py-3 pl-5 pr-3">
                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => toggleWatch(tk.address)}
                              className={`transition ${
                                starred ? "text-amber-400" : "text-slate-600 hover:text-slate-300"
                              }`}
                              title="Watchlist"
                            >
                              <Star className="w-3.5 h-3.5" fill={starred ? "currentColor" : "none"} />
                            </button>
                            <TokenAvatar symbol={tk.symbol} imageUrl={tk.imageUrl} isMeridian={tk.isMeridian} />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    tk.isMeridian
                                      ? navigate(`/tokens/${tk.address}`)
                                      : window.open(`https://dexscreener.com/ink/${tk.poolAddress || tk.address}`, "_blank", "noopener")
                                  }
                                  className="font-bold text-white hover:text-emerald-300 transition truncate max-w-[120px]"
                                >
                                  {tk.symbol}
                                </button>
                                <span className="text-[11px] text-slate-400 truncate max-w-[120px]">
                                  {tk.name}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleCopy(tk.address)}
                                  className="text-slate-500 hover:text-emerald-300 transition"
                                  title="Copy CA"
                                >
                                  {copiedAddr === tk.address ? (
                                    <Check className="w-3 h-3 text-emerald-400" />
                                  ) : (
                                    <Copy className="w-3 h-3" />
                                  )}
                                </button>
                              </div>
                              <div className="flex items-center gap-2 mt-0.5 text-[10px] font-mono">
                                <span className="text-emerald-400 font-semibold">{fmtAge(tk.createdAtMs)}</span>
                                <span
                                  className={`px-1.5 py-0.2 rounded ${
                                    tk.isMeridian
                                      ? "bg-emerald-500/20 text-emerald-300"
                                      : "bg-white/[0.06] text-slate-400"
                                  }`}
                                >
                                  {tk.dexName}
                                </span>
                                <span className="text-slate-500">{fmtPrice(tk.priceUsd)}</span>
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Inline Sparkline */}
                        <td className="py-3 px-3">
                          <Sparkline points={tk.sparkline} positive={pos} />
                        </td>

                        {/* Market Cap + % */}
                        <td className="py-3 px-3 font-mono">
                          <div className="font-bold text-white">{fmtUsd(tk.mcapUsd)}</div>
                          <div className={`text-[11px] font-semibold ${pos ? "text-emerald-400" : "text-rose-400"}`}>
                            {pos ? "+" : ""}
                            {chgVal.toFixed(2)}%
                          </div>
                        </td>

                        {/* Liquidity */}
                        <td className="py-3 px-3 font-mono font-semibold text-slate-200">
                          {fmtUsd(tk.liqUsd)}
                        </td>

                        {/* Volume */}
                        <td className="py-3 px-3 font-mono font-semibold text-white">
                          {fmtUsd(tk.vol[tf])}
                        </td>

                        {/* TXNS Buys/Sells */}
                        <td className="py-3 px-3 font-mono">
                          <div className="text-white font-semibold">{totTx.toLocaleString()}</div>
                          <div className="text-[10px] flex items-center gap-1">
                            <span className="text-emerald-400">{buys}</span>
                            <span className="text-slate-600">/</span>
                            <span className="text-rose-400">{sells}</span>
                          </div>
                          <div className="mt-1 w-16 h-1 rounded-full bg-rose-500/40 overflow-hidden">
                            <div className="h-full bg-emerald-400" style={{ width: `${buyPct}%` }} />
                          </div>
                        </td>

                        {/* Traders */}
                        <td className="py-3 px-3 font-mono text-[11px]">
                          <div className="text-slate-300">
                            B: <span className="text-emerald-400">{tk.buyers24h || "—"}</span>
                          </div>
                          <div className="text-slate-400">
                            S: <span className="text-rose-400">{tk.sellers24h || "—"}</span>
                          </div>
                        </td>

                        {/* 1-Click Quick-Buy */}
                        <td className="py-3 pl-3 pr-5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleQuickBuy(tk)}
                              disabled={buyingAddr === tk.address}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-[#0B0E14] font-mono font-extrabold text-[11px] shadow-md shadow-emerald-500/15 transition"
                            >
                              <Zap className="w-3.5 h-3.5" />
                              {buyingAddr === tk.address ? "Buying..." : `Buy ${quickBuyEth}`}
                            </button>
                            <a
                              href={
                                tk.isMeridian
                                  ? `/tokens/${tk.address}`
                                  : `https://dexscreener.com/ink/${tk.poolAddress || tk.address}`
                              }
                              target={tk.isMeridian ? undefined : "_blank"}
                              rel={tk.isMeridian ? undefined : "noopener noreferrer"}
                              className="p-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.12] text-slate-400 hover:text-white transition"
                              title="Inspect Chart"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* VIEW 2: PULSE 3-COLUMN TRENCH FEED */}
        {viewMode === "pulse" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-white/10">
            {[
              {
                title: t("New Ink Pairs", "最新 Ink 池子"),
                icon: <Sparkles className="w-3.5 h-3.5 text-emerald-400" />,
                items: pulseNew,
              },
              {
                title: t("Trending Volume", "热门成交量"),
                icon: <TrendingUp className="w-3.5 h-3.5 text-sky-400" />,
                items: pulseTrending,
              },
              {
                title: t("MERIDIAN & Bluechips", "MERIDIAN 与蓝筹"),
                icon: <Flame className="w-3.5 h-3.5 text-amber-400" />,
                items: pulseMeridian,
              },
            ].map((col) => (
              <div key={col.title} className="flex flex-col">
                <div className="px-4 py-3 bg-white/[0.02] border-b border-white/10 flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-bold text-white">
                    {col.icon}
                    {col.title}
                  </div>
                  <span className="text-[10px] font-mono text-slate-400">{col.items.length} pairs</span>
                </div>
                <div className="divide-y divide-white/[0.05] max-h-[680px] overflow-y-auto">
                  {col.items.map((tk) => {
                    const pos = tk.chg.h24 >= 0;
                    return (
                      <div
                        key={tk.id}
                        className="px-4 py-3 hover:bg-white/[0.03] transition flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <TokenAvatar symbol={tk.symbol} imageUrl={tk.imageUrl} isMeridian={tk.isMeridian} />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-bold text-white truncate">{tk.symbol}</span>
                              <span className="text-[10px] font-mono text-emerald-400">{fmtAge(tk.createdAtMs)}</span>
                            </div>
                            <div className="text-[10px] font-mono text-slate-400 flex items-center gap-2">
                              <span>MC {fmtUsd(tk.mcapUsd)}</span>
                              <span>V {fmtUsd(tk.vol.h24)}</span>
                              <span className={pos ? "text-emerald-400" : "text-rose-400"}>
                                {pos ? "+" : ""}
                                {tk.chg.h24.toFixed(1)}%
                              </span>
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleQuickBuy(tk)}
                          disabled={buyingAddr === tk.address}
                          className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500 text-emerald-300 hover:text-[#0B0E14] border border-emerald-400/30 font-mono font-bold text-[10px] transition"
                        >
                          <Zap className="w-3 h-3" />
                          {quickBuyEth}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Bottom Pro Status Dock (BasedBot Signature) */}
        <div className="px-4 sm:px-5 py-2.5 bg-[#080B10] border-t border-white/10 flex flex-wrap items-center justify-between gap-3 text-[11px] font-mono">
          <div className="flex flex-wrap items-center gap-3 text-slate-400">
            <span className="inline-flex items-center gap-1.5 text-emerald-400 font-semibold">
              <Activity className="w-3.5 h-3.5" />
              Ink Mainnet · {mergedTokens.length} Live Pairs
            </span>
            <Link to="/perps" className="hover:text-white transition">
              Perps Terminal →
            </Link>
            <Link to="/flywheel" className="hover:text-white transition">
              Flywheel →
            </Link>
            <Link to="/analytics" className="hover:text-white transition">
              Analytics →
            </Link>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-slate-300">
            <span>
              ETH <b className="text-white">${(dockPrices.eth || ethUsdPrice || 0).toLocaleString("en-US", { maximumFractionDigits: 1 })}</b>
            </span>
            {dockPrices.btc > 0 && (
              <span>
                BTC <b className="text-white">${dockPrices.btc.toLocaleString("en-US", { maximumFractionDigits: 0 })}</b>
              </span>
            )}
            {dockPrices.sol > 0 && (
              <span>
                SOL <b className="text-white">${dockPrices.sol.toFixed(2)}</b>
              </span>
            )}
            {dockPrices.hype > 0 && (
              <span>
                HYPE <b className="text-emerald-400">${dockPrices.hype.toFixed(2)}</b>
              </span>
            )}
            {mrdnToken && (
              <Link to={`/tokens/${mrdnToken.address}`} className="text-emerald-400 hover:underline">
                $MRDN <b>{fmtUsd(mrdnToken.mcapUsd)}</b>
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
