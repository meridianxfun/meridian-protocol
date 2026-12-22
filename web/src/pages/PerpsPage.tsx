import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import * as hl from "@nktkas/hyperliquid";
import {
  createChart,
  CandlestickSeries,
  ColorType,
  type IChartApi,
  type ISeriesApi,
  type UTCTimestamp,
} from "lightweight-charts";
import {
  ArrowUpRight,
  ChevronDown,
  RefreshCw,
  Search,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  Wallet,
  X,
  Zap,
} from "lucide-react";
import { useWallet } from "../context/WalletContext";
import { useLanguage } from "../context/LanguageContext";

const HL_INFO_URL = "https://api.hyperliquid.xyz/info";
const MERIDIAN_BUILDER_ADDR = "0xDbd24cDeDc947B820b23ac47BD7B66A81C2Bf171" as `0x${string}`;
const BUILDER_FEE_TENTHS_BP = 50; // 0.05% (5 bps)
const FEATURED_COINS = ["BTC", "ETH", "SOL", "HYPE", "SUI", "DOGE", "ARB", "XRP"];
const INTERVALS = ["1m", "5m", "15m", "1h", "4h", "1d"] as const;
type CandleInterval = (typeof INTERVALS)[number];

interface PerpMarket {
  index: number;
  name: string;
  szDecimals: number;
  maxLeverage: number;
  markPx: number;
  midPx: number;
  prevDayPx: number;
  change24hPct: number;
  dayNtlVlm: number;
  openInterest: number;
  funding: number;
}

interface BookLevel {
  px: number;
  sz: number;
  n: number;
  total: number;
}

interface RecentTrade {
  px: number;
  sz: number;
  side: "B" | "A";
  time: number;
}

interface OpenPosition {
  coin: string;
  szi: number;
  entryPx: number;
  positionValue: number;
  unrealizedPnl: number;
  returnOnEquity: number;
  liquidationPx: number | null;
  leverage: number;
  leverageType: string;
}

interface OpenOrder {
  oid: number;
  coin: string;
  side: string;
  limitPx: string;
  sz: string;
  timestamp: number;
}

interface UserFill {
  coin: string;
  px: string;
  sz: string;
  side: string;
  time: number;
  closedPnl: string;
  fee: string;
}

async function hlInfo<T = any>(payload: Record<string, unknown>): Promise<T> {
  const res = await fetch(HL_INFO_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(`Hyperliquid API ${res.status}`);
  return res.json();
}

function fmtPrice(p: number): string {
  if (!Number.isFinite(p) || p <= 0) return "$0.00";
  if (p >= 1000) return `$${p.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}`;
  if (p >= 1) return `$${p.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`;
  return `$${p.toFixed(6)}`;
}

function fmtCompactUsd(n: number): string {
  if (!Number.isFinite(n) || n === 0) return "$0";
  const abs = Math.abs(n);
  const sign = n < 0 ? "-" : "";
  if (abs >= 1e9) return `${sign}$${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${sign}$${(abs / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${sign}$${(abs / 1e3).toFixed(1)}K`;
  return `${sign}$${abs.toFixed(2)}`;
}

function formatSigPrice(px: number): string {
  if (!Number.isFinite(px) || px <= 0) return "0";
  if (px >= 10000) return px.toFixed(0);
  if (px >= 1000) return px.toFixed(1);
  if (px >= 10) return px.toFixed(2);
  if (px >= 1) return px.toFixed(4);
  return px.toPrecision(5);
}

export function PerpsPage() {
  const { address, isConnected, walletClient, setShowConnectModal } = useWallet();
  const { t } = useLanguage();

  const [markets, setMarkets] = useState<PerpMarket[]>([]);
  const [selectedCoin, setSelectedCoin] = useState<string>("BTC");
  const [marketPickerOpen, setMarketPickerOpen] = useState(false);
  const [marketSearch, setMarketSearch] = useState("");
  const [interval, setIntervalState] = useState<CandleInterval>("15m");

  const [bids, setBids] = useState<BookLevel[]>([]);
  const [asks, setAsks] = useState<BookLevel[]>([]);
  const [recentTrades, setRecentTrades] = useState<RecentTrade[]>([]);
  const [bookTab, setBookTab] = useState<"book" | "trades">("book");

  // Order ticket state
  const [side, setSide] = useState<"long" | "short">("long");
  const [orderType, setOrderType] = useState<"market" | "limit">("market");
  const [limitPrice, setLimitPrice] = useState<string>("");
  const [sizeUsd, setSizeUsd] = useState<string>("100");
  const [leverage, setLeverage] = useState<number>(10);
  const [isCross, setIsCross] = useState<boolean>(true);
  const [reduceOnly, setReduceOnly] = useState<boolean>(false);

  // Account state
  const [accountEquity, setAccountEquity] = useState<number>(0);
  const [withdrawable, setWithdrawable] = useState<number>(0);
  const [positions, setPositions] = useState<OpenPosition[]>([]);
  const [openOrders, setOpenOrders] = useState<OpenOrder[]>([]);
  const [userFills, setUserFills] = useState<UserFill[]>([]);
  const [portfolioTab, setPortfolioTab] = useState<"positions" | "orders" | "fills">("positions");
  const [approvedBuilderFee, setApprovedBuilderFee] = useState<number>(0);

  // Action feedback
  const [submitting, setSubmitting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [loadingMarkets, setLoadingMarkets] = useState(true);

  // Chart refs
  const chartContainerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);

  const selectedMarket = useMemo(
    () => markets.find((m) => m.name === selectedCoin) || markets[0] || null,
    [markets, selectedCoin]
  );

  useEffect(() => {
    if (selectedMarket && leverage > selectedMarket.maxLeverage) {
      setLeverage(selectedMarket.maxLeverage);
    }
  }, [selectedMarket, leverage]);

  // 1. Poll live markets (every 4s)
  const fetchMarkets = useCallback(async () => {
    try {
      const data = await hlInfo<[any, any[]]>({ type: "metaAndAssetCtxs" });
      const universe: any[] = data?.[0]?.universe || [];
      const ctxs: any[] = data?.[1] || [];
      const parsed: PerpMarket[] = universe
        .map((u, idx) => {
          const c = ctxs[idx] || {};
          const markPx = Number(c.markPx || 0);
          const prevDayPx = Number(c.prevDayPx || markPx);
          const change24hPct = prevDayPx > 0 ? ((markPx - prevDayPx) / prevDayPx) * 100 : 0;
          return {
            index: idx,
            name: String(u.name),
            szDecimals: Number(u.szDecimals ?? 4),
            maxLeverage: Number(u.maxLeverage ?? 20),
            markPx,
            midPx: Number(c.midPx || markPx),
            prevDayPx,
            change24hPct,
            dayNtlVlm: Number(c.dayNtlVlm || 0),
            openInterest: Number(c.openInterest || 0) * markPx,
            funding: Number(c.funding || 0),
          };
        })
        .filter((m) => m.markPx > 0);
      setMarkets(parsed);
    } catch {
      // ignore transient poll failures
    } finally {
      setLoadingMarkets(false);
    }
  }, []);

  useEffect(() => {
    fetchMarkets();
    const id = window.setInterval(fetchMarkets, 4000);
    return () => window.clearInterval(id);
  }, [fetchMarkets]);

  // 2. Poll L2 Orderbook & Recent Trades (every 2.5s)
  const fetchBookAndTrades = useCallback(async () => {
    try {
      const [bookRes, tradesRes] = await Promise.all([
        hlInfo<any>({ type: "l2Book", coin: selectedCoin }),
        hlInfo<any[]>({ type: "recentTrades", coin: selectedCoin }).catch(() => []),
      ]);
      const rawBids: any[] = bookRes?.levels?.[0] || [];
      const rawAsks: any[] = bookRes?.levels?.[1] || [];

      let bidCum = 0;
      const nextBids: BookLevel[] = rawBids.slice(0, 10).map((lvl) => {
        const px = Number(lvl.px);
        const sz = Number(lvl.sz);
        bidCum += sz;
        return { px, sz, n: Number(lvl.n || 1), total: bidCum };
      });

      let askCum = 0;
      const nextAsks: BookLevel[] = rawAsks.slice(0, 10).map((lvl) => {
        const px = Number(lvl.px);
        const sz = Number(lvl.sz);
        askCum += sz;
        return { px, sz, n: Number(lvl.n || 1), total: askCum };
      });

      setBids(nextBids);
      setAsks(nextAsks.reverse());

      if (Array.isArray(tradesRes)) {
        setRecentTrades(
          tradesRes.slice(0, 20).map((tr) => ({
            px: Number(tr.px),
            sz: Number(tr.sz),
            side: tr.side === "B" ? "B" : "A",
            time: Number(tr.time || Date.now()),
          }))
        );
      }
    } catch {
      // ignore transient errors
    }
  }, [selectedCoin]);

  useEffect(() => {
    fetchBookAndTrades();
    const id = window.setInterval(fetchBookAndTrades, 2500);
    return () => window.clearInterval(id);
  }, [fetchBookAndTrades]);

  // 3. Init & update Lightweight-Charts Candlestick chart
  useEffect(() => {
    const el = chartContainerRef.current;
    if (!el) return;

    const isDark = document.documentElement.classList.contains("dark");
    const chart = createChart(el, {
      layout: {
        background: { type: ColorType.Solid, color: isDark ? "#0F1218" : "#FFFFFF" },
        textColor: isDark ? "#9CA3AF" : "#525866",
        fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
        fontSize: 11,
      },
      grid: {
        vertLines: { color: isDark ? "rgba(255,255,255,0.05)" : "rgba(11,13,18,0.05)" },
        horzLines: { color: isDark ? "rgba(255,255,255,0.05)" : "rgba(11,13,18,0.05)" },
      },
      rightPriceScale: {
        borderColor: isDark ? "rgba(255,255,255,0.1)" : "#E6E7EC",
      },
      timeScale: {
        borderColor: isDark ? "rgba(255,255,255,0.1)" : "#E6E7EC",
        timeVisible: true,
        secondsVisible: false,
      },
      width: el.clientWidth,
      height: 360,
    });

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: "#059669",
      downColor: "#E11D48",
      borderUpColor: "#059669",
      borderDownColor: "#E11D48",
      wickUpColor: "#059669",
      wickDownColor: "#E11D48",
    });

    chartRef.current = chart;
    seriesRef.current = candleSeries;

    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect && rect.width > 0) {
        chart.applyOptions({ width: Math.floor(rect.width) });
      }
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      chart.remove();
      chartRef.current = null;
      seriesRef.current = null;
    };
  }, []);

  const fetchCandles = useCallback(async () => {
    try {
      const intervalMsMap: Record<CandleInterval, number> = {
        "1m": 60_000,
        "5m": 5 * 60_000,
        "15m": 15 * 60_000,
        "1h": 60 * 60_000,
        "4h": 4 * 60 * 60_000,
        "1d": 24 * 60 * 60_000,
      };
      const endTime = Date.now();
      const startTime = endTime - intervalMsMap[interval] * 160;
      const rows = await hlInfo<any[]>({
        type: "candleSnapshot",
        req: { coin: selectedCoin, interval, startTime, endTime },
      });
      if (!Array.isArray(rows) || !seriesRef.current) return;
      const formatted = rows
        .map((c) => ({
          time: Math.floor(Number(c.t) / 1000) as UTCTimestamp,
          open: Number(c.o),
          high: Number(c.h),
          low: Number(c.l),
          close: Number(c.c),
        }))
        .sort((a, b) => a.time - b.time);
      seriesRef.current.setData(formatted);
      chartRef.current?.timeScale().fitContent();
    } catch {
      // ignore transient errors
    }
  }, [selectedCoin, interval]);

  useEffect(() => {
    fetchCandles();
    const id = window.setInterval(fetchCandles, 12_000);
    return () => window.clearInterval(id);
  }, [fetchCandles]);

  // 4. Poll connected user's Hyperliquid account state
  const fetchAccount = useCallback(async () => {
    if (!address) {
      setAccountEquity(0);
      setWithdrawable(0);
      setPositions([]);
      setOpenOrders([]);
      setUserFills([]);
      setApprovedBuilderFee(0);
      return;
    }
    try {
      const [stateRes, ordersRes, fillsRes, builderRes] = await Promise.all([
        hlInfo<any>({ type: "clearinghouseState", user: address }).catch(() => null),
        hlInfo<any[]>({ type: "openOrders", user: address }).catch(() => []),
        hlInfo<any[]>({ type: "userFills", user: address }).catch(() => []),
        hlInfo<number>({
          type: "maxBuilderFee",
          user: address,
          builder: MERIDIAN_BUILDER_ADDR,
        }).catch(() => 0),
      ]);

      if (stateRes?.marginSummary) {
        setAccountEquity(Number(stateRes.marginSummary.accountValue || 0));
        setWithdrawable(Number(stateRes.withdrawable || 0));
      }
      if (Array.isArray(stateRes?.assetPositions)) {
        const parsedPos: OpenPosition[] = stateRes.assetPositions
          .map((ap: any) => ap?.position)
          .filter((p: any) => p && Number(p.szi || 0) !== 0)
          .map((p: any) => ({
            coin: String(p.coin),
            szi: Number(p.szi),
            entryPx: Number(p.entryPx || 0),
            positionValue: Number(p.positionValue || 0),
            unrealizedPnl: Number(p.unrealizedPnl || 0),
            returnOnEquity: Number(p.returnOnEquity || 0) * 100,
            liquidationPx: p.liquidationPx ? Number(p.liquidationPx) : null,
            leverage: Number(p.leverage?.value || 1),
            leverageType: String(p.leverage?.type || "cross"),
          }));
        setPositions(parsedPos);
      }
      if (Array.isArray(ordersRes)) {
        setOpenOrders(
          ordersRes.map((o: any) => ({
            oid: Number(o.oid),
            coin: String(o.coin),
            side: String(o.side),
            limitPx: String(o.limitPx),
            sz: String(o.sz),
            timestamp: Number(o.timestamp || Date.now()),
          }))
        );
      }
      if (Array.isArray(fillsRes)) {
        setUserFills(
          fillsRes.slice(0, 20).map((f: any) => ({
            coin: String(f.coin),
            px: String(f.px),
            sz: String(f.sz),
            side: String(f.side),
            time: Number(f.time || Date.now()),
            closedPnl: String(f.closedPnl || "0"),
            fee: String(f.fee || "0"),
          }))
        );
      }
      setApprovedBuilderFee(Number(builderRes || 0));
    } catch {
      // ignore transient errors
    }
  }, [address]);

  useEffect(() => {
    fetchAccount();
    if (!address) return;
    const id = window.setInterval(fetchAccount, 6000);
    return () => window.clearInterval(id);
  }, [address, fetchAccount]);

  const getExchangeClient = useCallback(() => {
    if (!walletClient) throw new Error("Connect your wallet to sign Perps orders.");
    const transport = new hl.HttpTransport();
    return new hl.ExchangeClient({ transport, wallet: walletClient as any });
  }, [walletClient]);

  const handleApproveBuilder = async () => {
    if (!isConnected || !walletClient) {
      setShowConnectModal(true);
      return;
    }
    setSubmitting(true);
    setStatusMsg(null);
    try {
      const exch = getExchangeClient();
      await exch.approveBuilderFee({
        maxFeeRate: "0.05%",
        builder: MERIDIAN_BUILDER_ADDR,
      });
      setApprovedBuilderFee(BUILDER_FEE_TENTHS_BP);
      setStatusMsg({
        kind: "ok",
        text: t(
          "MERIDIAN Builder Fee (0.05%) approved! Ready for 1-click Perps execution.",
          "MERIDIAN 路由费 (0.05%) 授权成功，可立即下单。"
        ),
      });
      fetchAccount();
    } catch (e: any) {
      setStatusMsg({ kind: "err", text: e?.shortMessage || e?.message || "Approval cancelled" });
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateLeverage = async () => {
    if (!selectedMarket || !isConnected || !walletClient) {
      setShowConnectModal(true);
      return;
    }
    setSubmitting(true);
    setStatusMsg(null);
    try {
      const exch = getExchangeClient();
      await exch.updateLeverage({
        asset: selectedMarket.index,
        isCross,
        leverage,
      });
      setStatusMsg({
        kind: "ok",
        text: `${selectedMarket.name} ${isCross ? "Cross" : "Isolated"} ${leverage}× updated.`,
      });
    } catch (e: any) {
      setStatusMsg({ kind: "err", text: e?.shortMessage || e?.message || "Leverage update failed" });
    } finally {
      setSubmitting(false);
    }
  };

  const handlePlaceOrder = async () => {
    if (!selectedMarket) return;
    if (!isConnected || !walletClient) {
      setShowConnectModal(true);
      return;
    }
    const usdVal = Number(sizeUsd);
    if (!Number.isFinite(usdVal) || usdVal < 10) {
      setStatusMsg({
        kind: "err",
        text: t("Minimum Hyperliquid order size is $10.", "Hyperliquid 最小下单金额为 $10。"),
      });
      return;
    }
    const refPx =
      orderType === "limit" && Number(limitPrice) > 0
        ? Number(limitPrice)
        : selectedMarket.markPx;
    if (!refPx || refPx <= 0) return;

    const coinQty = Number((usdVal / refPx).toFixed(selectedMarket.szDecimals));
    if (coinQty <= 0) {
      setStatusMsg({ kind: "err", text: "Order size too small for asset precision." });
      return;
    }

    // For market orders on Hyperliquid, use IOC with 2% slippage protection
    const execPx =
      orderType === "limit"
        ? formatSigPrice(refPx)
        : formatSigPrice(side === "long" ? refPx * 1.02 : refPx * 0.98);

    setSubmitting(true);
    setStatusMsg(null);
    try {
      const exch = getExchangeClient();
      const orderPayload: any = {
        orders: [
          {
            a: selectedMarket.index,
            b: side === "long",
            p: execPx,
            s: String(coinQty),
            r: reduceOnly,
            t: { limit: { tif: orderType === "market" ? "Ioc" : "Gtc" } },
          },
        ],
        grouping: "na",
      };
      if (approvedBuilderFee >= BUILDER_FEE_TENTHS_BP) {
        orderPayload.builder = { b: MERIDIAN_BUILDER_ADDR, f: BUILDER_FEE_TENTHS_BP };
      }

      const res: any = await exch.order(orderPayload);
      const firstStatus = res?.response?.data?.statuses?.[0];
      if (firstStatus?.error) {
        throw new Error(firstStatus.error);
      }
      setStatusMsg({
        kind: "ok",
        text: `${side === "long" ? "Long" : "Short"} ${coinQty} ${selectedMarket.name} (${orderType.toUpperCase()}) submitted!`,
      });
      fetchAccount();
    } catch (e: any) {
      setStatusMsg({
        kind: "err",
        text: e?.shortMessage || e?.message || "Order failed (ensure USDC margin is deposited on Hyperliquid)",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleClosePosition = async (pos: OpenPosition) => {
    const mkt = markets.find((m) => m.name === pos.coin);
    if (!mkt || !walletClient) return;
    setSubmitting(true);
    setStatusMsg(null);
    try {
      const exch = getExchangeClient();
      const isLong = pos.szi > 0;
      const closePx = formatSigPrice(isLong ? mkt.markPx * 0.98 : mkt.markPx * 1.02);
      await exch.order({
        orders: [
          {
            a: mkt.index,
            b: !isLong,
            p: closePx,
            s: Math.abs(pos.szi).toFixed(mkt.szDecimals),
            r: true,
            t: { limit: { tif: "Ioc" } },
          },
        ],
        grouping: "na",
      });
      setStatusMsg({ kind: "ok", text: `Closed ${pos.coin} position at market.` });
      fetchAccount();
    } catch (e: any) {
      setStatusMsg({ kind: "err", text: e?.shortMessage || e?.message || "Close failed" });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelOrder = async (ord: OpenOrder) => {
    const mkt = markets.find((m) => m.name === ord.coin);
    if (!mkt || !walletClient) return;
    setSubmitting(true);
    setStatusMsg(null);
    try {
      const exch = getExchangeClient();
      await exch.cancel({ cancels: [{ a: mkt.index, o: ord.oid }] });
      setStatusMsg({ kind: "ok", text: `Cancelled ${ord.coin} order #${ord.oid}.` });
      fetchAccount();
    } catch (e: any) {
      setStatusMsg({ kind: "err", text: e?.shortMessage || e?.message || "Cancel failed" });
    } finally {
      setSubmitting(false);
    }
  };

  const filteredMarkets = useMemo(() => {
    const q = marketSearch.trim().toLowerCase();
    const list = q
      ? markets.filter((m) => m.name.toLowerCase().includes(q))
      : [...markets].sort((a, b) => b.dayNtlVlm - a.dayNtlVlm);
    return list.slice(0, 60);
  }, [markets, marketSearch]);

  const numericSizeUsd = Number(sizeUsd) || 0;
  const estMargin = leverage > 0 ? numericSizeUsd / leverage : 0;
  const estEntryPx =
    orderType === "limit" && Number(limitPrice) > 0
      ? Number(limitPrice)
      : selectedMarket?.markPx || 0;
  const estQty = estEntryPx > 0 ? numericSizeUsd / estEntryPx : 0;
  const estLiqPx =
    estEntryPx > 0 && leverage > 1
      ? side === "long"
        ? estEntryPx * (1 - 0.9 / leverage)
        : estEntryPx * (1 + 0.9 / leverage)
      : 0;

  const maxBookTotal = useMemo(() => {
    const maxB = bids.length ? bids[bids.length - 1].total : 1;
    const maxA = asks.length ? asks[0].total : 1;
    return Math.max(maxB, maxA, 0.0001);
  }, [bids, asks]);

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-5 sm:py-7 space-y-5">
      {/* Top Hero Strip + Featured Market Pills */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-semibold">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            {t("MERIDIAN Perps · Hyperliquid L1 Engine", "MERIDIAN 永续合约 · Hyperliquid 流动性引擎")}
          </div>
          <span className="text-[11px] font-mono text-[#6B7280]">
            {markets.length || 235} {t("live markets", "实时合约市场")} · 0.05% {t("Builder", "路由费")}
          </span>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0">
          {FEATURED_COINS.map((coin) => {
            const m = markets.find((x) => x.name === coin);
            const active = selectedCoin === coin;
            return (
              <button
                key={coin}
                type="button"
                onClick={() => {
                  setSelectedCoin(coin);
                  setLimitPrice("");
                }}
                className={`px-2.5 py-1 rounded-full text-[11px] font-mono font-semibold whitespace-nowrap border transition ${
                  active
                    ? "bg-[#0B0D12] text-white border-[#0B0D12]"
                    : "bg-white text-[#525866] border-[#E2E4EA] hover:border-[#0B0D12]/30 hover:text-[#0B0D12]"
                }`}
              >
                {coin}-USD
                {m ? (
                  <span
                    className={`ml-1.5 ${
                      m.change24hPct >= 0 ? "text-emerald-500" : "text-rose-500"
                    }`}
                  >
                    {m.change24hPct >= 0 ? "+" : ""}
                    {m.change24hPct.toFixed(1)}%
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      {/* Market Stats Bar */}
      <div className="rounded-2xl bg-white border border-[#E6E7EC] px-4 py-3 flex flex-wrap items-center justify-between gap-4 shadow-2xs relative">
        <div className="flex items-center gap-3">
          <div className="relative">
            <button
              type="button"
              onClick={() => setMarketPickerOpen((v) => !v)}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#FAFAF8] hover:bg-[#F3F4F6] border border-[#E2E4EA] transition"
            >
              <span className="font-serif text-xl font-semibold text-[#0B0D12]">
                {selectedCoin}-USD
              </span>
              <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-mono font-bold">
                {selectedMarket?.maxLeverage || 40}×
              </span>
              <ChevronDown className="w-4 h-4 text-[#6B7280]" />
            </button>

            {marketPickerOpen && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setMarketPickerOpen(false)}
                />
                <div className="absolute left-0 mt-2 w-72 sm:w-80 rounded-2xl bg-white border border-[#E2E4EA] shadow-2xl z-40 p-2.5 space-y-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={marketSearch}
                      onChange={(e) => setMarketSearch(e.target.value)}
                      placeholder={t("Search 235+ perps (BTC, ETH, HYPE...)", "搜索 235+ 永续合约...")}
                      className="w-full pl-8 pr-3 py-2 rounded-xl bg-[#FAFAF8] border border-[#E2E4EA] text-xs outline-none focus:border-[#059669]"
                    />
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-[#F3F4F6]">
                    {filteredMarkets.map((m) => (
                      <button
                        key={m.name}
                        type="button"
                        onClick={() => {
                          setSelectedCoin(m.name);
                          setLimitPrice("");
                          setMarketPickerOpen(false);
                        }}
                        className="w-full px-2.5 py-2 flex items-center justify-between text-left hover:bg-[#FAFAF8] rounded-lg transition"
                      >
                        <div>
                          <div className="text-xs font-bold text-[#0B0D12]">
                            {m.name}-USD{" "}
                            <span className="text-[10px] font-mono text-emerald-700 font-semibold">
                              {m.maxLeverage}×
                            </span>
                          </div>
                          <div className="text-[10px] font-mono text-[#6B7280]">
                            Vol {fmtCompactUsd(m.dayNtlVlm)}
                          </div>
                        </div>
                        <div className="text-right font-mono">
                          <div className="text-xs font-semibold text-[#0B0D12]">
                            {fmtPrice(m.markPx)}
                          </div>
                          <div
                            className={`text-[10px] font-semibold ${
                              m.change24hPct >= 0 ? "text-emerald-600" : "text-rose-600"
                            }`}
                          >
                            {m.change24hPct >= 0 ? "+" : ""}
                            {m.change24hPct.toFixed(2)}%
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>

          <div>
            <div className="text-lg sm:text-xl font-mono font-bold text-[#0B0D12]">
              {selectedMarket ? fmtPrice(selectedMarket.markPx) : "—"}
            </div>
            <div
              className={`text-[11px] font-mono font-semibold ${
                (selectedMarket?.change24hPct ?? 0) >= 0 ? "text-emerald-600" : "text-rose-600"
              }`}
            >
              {(selectedMarket?.change24hPct ?? 0) >= 0 ? "+" : ""}
              {(selectedMarket?.change24hPct ?? 0).toFixed(2)}% (24h)
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 sm:gap-6 text-xs">
          <div>
            <div className="text-[10px] uppercase tracking-wider text-[#6B7280]">
              {t("24h Volume", "24h 成交量")}
            </div>
            <div className="font-mono font-semibold text-[#0B0D12]">
              {selectedMarket ? fmtCompactUsd(selectedMarket.dayNtlVlm) : "—"}
            </div>
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-wider text-[#6B7280]">
              {t("Open Interest", "未平仓合约")}
            </div>
            <div className="font-mono font-semibold text-[#0B0D12]">
              {selectedMarket ? fmtCompactUsd(selectedMarket.openInterest) : "—"}
            </div>
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-wider text-[#6B7280]">
              {t("1h Funding", "1h 资金费率")}
            </div>
            <div
              className={`font-mono font-semibold ${
                (selectedMarket?.funding ?? 0) >= 0 ? "text-emerald-600" : "text-rose-600"
              }`}
            >
              {selectedMarket ? `${(selectedMarket.funding * 100).toFixed(4)}%` : "—"}
            </div>
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-wider text-[#6B7280]">
              {t("Perps Equity", "合约账户净值")}
            </div>
            <div className="font-mono font-semibold text-[#0B0D12]">
              {isConnected ? `$${accountEquity.toFixed(2)}` : t("Not connected", "未连接")}
            </div>
          </div>
        </div>
      </div>

      {/* Main 3-Column Trading Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Candlestick Chart */}
        <div className="lg:col-span-6 rounded-2xl bg-white border border-[#E6E7EC] p-3.5 flex flex-col gap-3 shadow-2xs">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1">
              {INTERVALS.map((iv) => (
                <button
                  key={iv}
                  type="button"
                  onClick={() => setIntervalState(iv)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-semibold transition ${
                    interval === iv
                      ? "bg-[#0B0D12] text-white"
                      : "text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#0B0D12]"
                  }`}
                >
                  {iv}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                fetchMarkets();
                fetchCandles();
                fetchBookAndTrades();
              }}
              className="inline-flex items-center gap-1 text-[11px] text-[#6B7280] hover:text-[#0B0D12]"
            >
              <RefreshCw className={`w-3 h-3 ${loadingMarkets ? "animate-spin" : ""}`} />
              {t("Live", "实时")}
            </button>
          </div>
          <div ref={chartContainerRef} className="w-full h-[360px] rounded-xl overflow-hidden" />
        </div>

        {/* L2 Orderbook & Recent Trades */}
        <div className="lg:col-span-3 rounded-2xl bg-white border border-[#E6E7EC] p-3.5 flex flex-col shadow-2xs">
          <div className="flex items-center gap-1 mb-2.5 border-b border-[#F3F4F6] pb-2">
            <button
              type="button"
              onClick={() => setBookTab("book")}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                bookTab === "book" ? "bg-[#0B0D12] text-white" : "text-[#6B7280] hover:text-[#0B0D12]"
              }`}
            >
              {t("Order Book", "订单簿")}
            </button>
            <button
              type="button"
              onClick={() => setBookTab("trades")}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                bookTab === "trades" ? "bg-[#0B0D12] text-white" : "text-[#6B7280] hover:text-[#0B0D12]"
              }`}
            >
              {t("Trades", "最新成交")}
            </button>
          </div>

          {bookTab === "book" ? (
            <div className="flex-1 flex flex-col justify-between text-[11px] font-mono">
              <div className="grid grid-cols-3 text-[10px] text-[#6B7280] pb-1">
                <span>{t("Price", "价格")}</span>
                <span className="text-right">{t("Size", "数量")}</span>
                <span className="text-right">{t("Total", "累计")}</span>
              </div>

              {/* Asks */}
              <div className="space-y-0.5">
                {asks.slice(-8).map((lvl, i) => (
                  <button
                    key={`a-${i}`}
                    type="button"
                    onClick={() => {
                      setOrderType("limit");
                      setLimitPrice(String(lvl.px));
                    }}
                    className="relative w-full grid grid-cols-3 py-0.5 px-1 rounded hover:bg-rose-50/70 transition text-left overflow-hidden"
                  >
                    <div
                      aria-hidden
                      className="absolute right-0 top-0 bottom-0 bg-rose-500/10"
                      style={{ width: `${Math.min(100, (lvl.total / maxBookTotal) * 100)}%` }}
                    />
                    <span className="relative text-rose-600 font-semibold">{lvl.px.toLocaleString()}</span>
                    <span className="relative text-right text-[#0B0D12]">{lvl.sz.toFixed(3)}</span>
                    <span className="relative text-right text-[#6B7280]">{lvl.total.toFixed(2)}</span>
                  </button>
                ))}
              </div>

              {/* Mid Spread */}
              <div className="my-1.5 py-1.5 px-2 rounded-lg bg-[#FAFAF8] border border-[#E6E7EC] flex items-center justify-between">
                <span className="font-bold text-xs text-[#0B0D12]">
                  {selectedMarket ? fmtPrice(selectedMarket.markPx) : "—"}
                </span>
                <span className="text-[10px] text-[#6B7280]">MARK</span>
              </div>

              {/* Bids */}
              <div className="space-y-0.5">
                {bids.slice(0, 8).map((lvl, i) => (
                  <button
                    key={`b-${i}`}
                    type="button"
                    onClick={() => {
                      setOrderType("limit");
                      setLimitPrice(String(lvl.px));
                    }}
                    className="relative w-full grid grid-cols-3 py-0.5 px-1 rounded hover:bg-emerald-50/70 transition text-left overflow-hidden"
                  >
                    <div
                      aria-hidden
                      className="absolute right-0 top-0 bottom-0 bg-emerald-500/10"
                      style={{ width: `${Math.min(100, (lvl.total / maxBookTotal) * 100)}%` }}
                    />
                    <span className="relative text-emerald-600 font-semibold">{lvl.px.toLocaleString()}</span>
                    <span className="relative text-right text-[#0B0D12]">{lvl.sz.toFixed(3)}</span>
                    <span className="relative text-right text-[#6B7280]">{lvl.total.toFixed(2)}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto max-h-[360px] text-[11px] font-mono space-y-1">
              <div className="grid grid-cols-3 text-[10px] text-[#6B7280] pb-1">
                <span>{t("Price", "价格")}</span>
                <span className="text-right">{t("Size", "数量")}</span>
                <span className="text-right">{t("Time", "时间")}</span>
              </div>
              {recentTrades.map((tr, idx) => (
                <div key={idx} className="grid grid-cols-3 py-0.5">
                  <span className={tr.side === "B" ? "text-emerald-600 font-semibold" : "text-rose-600 font-semibold"}>
                    {tr.px.toLocaleString()}
                  </span>
                  <span className="text-right text-[#0B0D12]">{tr.sz.toFixed(4)}</span>
                  <span className="text-right text-[#6B7280]">
                    {new Date(tr.time).toLocaleTimeString([], { hour12: false })}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Non-Custodial Order Ticket */}
        <div className="lg:col-span-3 rounded-2xl bg-white border border-[#E6E7EC] p-4 flex flex-col justify-between gap-3.5 shadow-2xs">
          <div className="space-y-3">
            {/* Long / Short */}
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#FAFAF8] border border-[#E6E7EC]">
              <button
                type="button"
                onClick={() => setSide("long")}
                className={`py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1 transition ${
                  side === "long"
                    ? "bg-emerald-600 text-white shadow-xs"
                    : "text-[#525866] hover:text-[#0B0D12]"
                }`}
              >
                <TrendingUp className="w-3.5 h-3.5" />
                {t("Long", "做多")}
              </button>
              <button
                type="button"
                onClick={() => setSide("short")}
                className={`py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1 transition ${
                  side === "short"
                    ? "bg-rose-600 text-white shadow-xs"
                    : "text-[#525866] hover:text-[#0B0D12]"
                }`}
              >
                <TrendingDown className="w-3.5 h-3.5" />
                {t("Short", "做空")}
              </button>
            </div>

            {/* Market / Limit + Margin Mode */}
            <div className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-1">
                {(["market", "limit"] as const).map((ot) => (
                  <button
                    key={ot}
                    type="button"
                    onClick={() => setOrderType(ot)}
                    className={`px-2.5 py-1 rounded-lg font-semibold transition ${
                      orderType === ot
                        ? "bg-[#0B0D12] text-white"
                        : "text-[#6B7280] hover:text-[#0B0D12]"
                    }`}
                  >
                    {ot === "market" ? t("Market", "市价") : t("Limit", "限价")}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setIsCross((v) => !v)}
                className="px-2 py-1 rounded-lg bg-[#FAFAF8] border border-[#E2E4EA] text-[11px] font-mono font-semibold text-[#0B0D12]"
              >
                {isCross ? "Cross" : "Isolated"}
              </button>
            </div>

            {/* Limit Price */}
            {orderType === "limit" && (
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-[#525866]">
                  {t("Limit Price (USD)", "限价 (USD)")}
                </label>
                <input
                  type="number"
                  value={limitPrice}
                  onChange={(e) => setLimitPrice(e.target.value)}
                  placeholder={selectedMarket ? String(selectedMarket.markPx) : "0.00"}
                  className="w-full px-3 py-2 rounded-xl bg-[#FAFAF8] border border-[#E2E4EA] text-xs font-mono font-semibold outline-none focus:border-[#059669]"
                />
              </div>
            )}

            {/* Order Size USD */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-[#525866]">
                  {t("Size (USD Notional)", "仓位价值 (USD)")}
                </span>
                <span className="font-mono text-[#6B7280]">
                  ≈ {estQty.toFixed(Math.min(4, selectedMarket?.szDecimals ?? 4))} {selectedCoin}
                </span>
              </div>
              <input
                type="number"
                value={sizeUsd}
                onChange={(e) => setSizeUsd(e.target.value)}
                min="10"
                className="w-full px-3 py-2 rounded-xl bg-[#FAFAF8] border border-[#E2E4EA] text-sm font-mono font-bold outline-none focus:border-[#059669]"
              />
              <div className="grid grid-cols-4 gap-1.5">
                {[25, 50, 75, 100].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => {
                      const base = accountEquity > 0 ? accountEquity * leverage : 1000;
                      setSizeUsd(Math.max(10, Math.floor((base * pct) / 100)).toString());
                    }}
                    className="py-1 rounded-lg bg-[#FAFAF8] hover:bg-[#F3F4F6] border border-[#E2E4EA] text-[10px] font-mono font-semibold text-[#525866]"
                  >
                    {pct}%
                  </button>
                ))}
              </div>
            </div>

            {/* Leverage Slider */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-[#525866]">{t("Leverage", "杠杆倍数")}</span>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold text-[#0B0D12]">{leverage}×</span>
                  {isConnected && (
                    <button
                      type="button"
                      onClick={handleUpdateLeverage}
                      disabled={submitting}
                      className="text-[10px] font-semibold text-emerald-700 hover:underline"
                    >
                      {t("Apply", "应用")}
                    </button>
                  )}
                </div>
              </div>
              <input
                type="range"
                min={1}
                max={selectedMarket?.maxLeverage || 40}
                value={leverage}
                onChange={(e) => setLeverage(Number(e.target.value))}
                className="w-full accent-[#059669]"
              />
            </div>

            <label className="flex items-center gap-2 text-[11px] text-[#525866] cursor-pointer">
              <input
                type="checkbox"
                checked={reduceOnly}
                onChange={(e) => setReduceOnly(e.target.checked)}
                className="rounded border-[#D1D5DB] accent-[#059669]"
              />
              {t("Reduce-Only", "只减仓")}
            </label>

            {/* Summary */}
            <div className="rounded-xl bg-[#FAFAF8] border border-[#E6E7EC] p-2.5 space-y-1 text-[11px] font-mono">
              <div className="flex justify-between">
                <span className="text-[#6B7280]">{t("Margin Required", "所需保证金")}</span>
                <span className="font-semibold text-[#0B0D12]">${estMargin.toFixed(2)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B7280]">{t("Est. Liq Price", "预估强平价")}</span>
                <span className="font-semibold text-amber-600">
                  {estLiqPx > 0 ? fmtPrice(estLiqPx) : "—"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B7280]">{t("Builder Fee", "MERIDIAN 路由费")}</span>
                <span className="font-semibold text-emerald-700">0.05%</span>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            {isConnected && approvedBuilderFee < BUILDER_FEE_TENTHS_BP && (
              <button
                type="button"
                onClick={handleApproveBuilder}
                disabled={submitting}
                className="w-full py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-[11px] font-semibold flex items-center justify-center gap-1.5 transition"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                {t("Enable MERIDIAN Builder (0.05%)", "开启 MERIDIAN Builder 极速路由 (0.05%)")}
              </button>
            )}

            <button
              type="button"
              onClick={isConnected ? handlePlaceOrder : () => setShowConnectModal(true)}
              disabled={submitting}
              className={`w-full py-3 rounded-xl text-xs font-bold text-white transition flex items-center justify-center gap-1.5 shadow-xs ${
                !isConnected
                  ? "bg-[#0B0D12] hover:bg-[#1F2430]"
                  : side === "long"
                  ? "bg-emerald-600 hover:bg-emerald-700"
                  : "bg-rose-600 hover:bg-rose-700"
              }`}
            >
              {!isConnected ? (
                <>
                  <Wallet className="w-3.5 h-3.5" />
                  {t("Connect Wallet to Trade", "连接钱包开始交易")}
                </>
              ) : submitting ? (
                t("Signing...", "签名中...")
              ) : (
                <>
                  <Zap className="w-3.5 h-3.5" />
                  {side === "long" ? t("Long", "做多") : t("Short", "做空")} {selectedCoin} · {leverage}×
                </>
              )}
            </button>

            {statusMsg && (
              <div
                className={`p-2.5 rounded-xl text-[11px] border flex items-start justify-between gap-2 ${
                  statusMsg.kind === "ok"
                    ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                    : "bg-rose-50 border-rose-200 text-rose-800"
                }`}
              >
                <span className="break-words">{statusMsg.text}</span>
                <button type="button" onClick={() => setStatusMsg(null)}>
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Quick Margin Funding Helper */}
            <div className="pt-1 flex items-center justify-between text-[11px] text-[#6B7280]">
              <Link to="/bridge" className="hover:text-[#0B0D12] font-semibold inline-flex items-center gap-1">
                {t("Bridge USDC", "跨链 USDC")}
                <ArrowUpRight className="w-3 h-3" />
              </Link>
              <a
                href="https://app.hyperliquid.xyz/trade"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-emerald-700 font-semibold inline-flex items-center gap-1"
              >
                {t("Deposit Margin", "充值保证金")}
                <ArrowUpRight className="w-3 h-3" />
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Portfolio Panel: Positions / Open Orders / Trade History */}
      <div className="rounded-2xl bg-white border border-[#E6E7EC] p-4 shadow-2xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F3F4F6] pb-2.5">
          <div className="flex items-center gap-1.5">
            {(
              [
                ["positions", `${t("Positions", "当前持仓")} (${positions.length})`],
                ["orders", `${t("Open Orders", "当前挂单")} (${openOrders.length})`],
                ["fills", `${t("Trade History", "成交记录")} (${userFills.length})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setPortfolioTab(key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                  portfolioTab === key
                    ? "bg-[#0B0D12] text-white"
                    : "text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#0B0D12]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="text-[11px] font-mono text-[#6B7280]">
            {t("Withdrawable", "可提取")}: <span className="font-bold text-[#0B0D12]">${withdrawable.toFixed(2)}</span>
          </div>
        </div>

        {!isConnected ? (
          <div className="py-8 text-center text-xs text-[#6B7280]">
            {t(
              "Connect your wallet to view live Hyperliquid positions, open orders, and PnL.",
              "连接钱包即可查看实时 Hyperliquid 持仓、挂单与盈亏。"
            )}
          </div>
        ) : portfolioTab === "positions" ? (
          positions.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#6B7280]">
              {t("No open Perps positions yet.", "暂无持仓。")}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs font-mono">
                <thead>
                  <tr className="text-left text-[10px] uppercase text-[#6B7280] border-b border-[#F3F4F6]">
                    <th className="py-2 pr-3">Market</th>
                    <th className="py-2 pr-3">Size</th>
                    <th className="py-2 pr-3">Entry</th>
                    <th className="py-2 pr-3">Liq. Price</th>
                    <th className="py-2 pr-3">uPnL (ROE)</th>
                    <th className="py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F3F4F6]">
                  {positions.map((p) => (
                    <tr key={p.coin}>
                      <td className="py-2.5 pr-3 font-bold text-[#0B0D12]">
                        {p.coin}-USD{" "}
                        <span
                          className={`ml-1 px-1.5 py-0.5 rounded text-[10px] ${
                            p.szi > 0
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-rose-50 text-rose-700"
                          }`}
                        >
                          {p.szi > 0 ? "LONG" : "SHORT"} {p.leverage}×
                        </span>
                      </td>
                      <td className="py-2.5 pr-3">
                        {Math.abs(p.szi)} ({fmtCompactUsd(p.positionValue)})
                      </td>
                      <td className="py-2.5 pr-3">{fmtPrice(p.entryPx)}</td>
                      <td className="py-2.5 pr-3 text-amber-600">
                        {p.liquidationPx ? fmtPrice(p.liquidationPx) : "—"}
                      </td>
                      <td
                        className={`py-2.5 pr-3 font-bold ${
                          p.unrealizedPnl >= 0 ? "text-emerald-600" : "text-rose-600"
                        }`}
                      >
                        {p.unrealizedPnl >= 0 ? "+" : ""}
                        ${p.unrealizedPnl.toFixed(2)} ({p.returnOnEquity >= 0 ? "+" : ""}
                        {p.returnOnEquity.toFixed(1)}%)
                      </td>
                      <td className="py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => handleClosePosition(p)}
                          disabled={submitting}
                          className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-semibold"
                        >
                          {t("Close", "市价平仓")}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : portfolioTab === "orders" ? (
          openOrders.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#6B7280]">
              {t("No open limit orders.", "暂无挂单。")}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs font-mono">
                <thead>
                  <tr className="text-left text-[10px] uppercase text-[#6B7280] border-b border-[#F3F4F6]">
                    <th className="py-2 pr-3">Market</th>
                    <th className="py-2 pr-3">Side</th>
                    <th className="py-2 pr-3">Limit Price</th>
                    <th className="py-2 pr-3">Size</th>
                    <th className="py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F3F4F6]">
                  {openOrders.map((o) => (
                    <tr key={o.oid}>
                      <td className="py-2.5 pr-3 font-bold text-[#0B0D12]">{o.coin}-USD</td>
                      <td className={`py-2.5 pr-3 font-bold ${o.side === "B" ? "text-emerald-600" : "text-rose-600"}`}>
                        {o.side === "B" ? "BUY" : "SELL"}
                      </td>
                      <td className="py-2.5 pr-3">${Number(o.limitPx).toLocaleString()}</td>
                      <td className="py-2.5 pr-3">{o.sz}</td>
                      <td className="py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => handleCancelOrder(o)}
                          disabled={submitting}
                          className="px-2.5 py-1 rounded-lg bg-[#F3F4F6] hover:bg-[#E5E7EB] text-[#0B0D12] text-[11px] font-semibold"
                        >
                          {t("Cancel", "撤单")}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : userFills.length === 0 ? (
          <div className="py-8 text-center text-xs text-[#6B7280]">
            {t("No recent trade fills.", "暂无历史成交记录。")}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs font-mono">
              <thead>
                <tr className="text-left text-[10px] uppercase text-[#6B7280] border-b border-[#F3F4F6]">
                  <th className="py-2 pr-3">Market</th>
                  <th className="py-2 pr-3">Side</th>
                  <th className="py-2 pr-3">Price</th>
                  <th className="py-2 pr-3">Size</th>
                  <th className="py-2 pr-3">Closed PnL</th>
                  <th className="py-2 text-right">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F4F6]">
                {userFills.map((f, idx) => (
                  <tr key={idx}>
                    <td className="py-2 pr-3 font-bold text-[#0B0D12]">{f.coin}-USD</td>
                    <td className={`py-2 pr-3 font-bold ${f.side === "B" ? "text-emerald-600" : "text-rose-600"}`}>
                      {f.side === "B" ? "BUY" : "SELL"}
                    </td>
                    <td className="py-2 pr-3">${Number(f.px).toLocaleString()}</td>
                    <td className="py-2 pr-3">{f.sz}</td>
                    <td className={`py-2 pr-3 ${Number(f.closedPnl) >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
                      ${Number(f.closedPnl).toFixed(2)}
                    </td>
                    <td className="py-2 text-right text-[#6B7280]">
                      {new Date(f.time).toLocaleTimeString([], { hour12: false })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
