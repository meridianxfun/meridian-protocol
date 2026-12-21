import { useState } from "react";
import { Link } from "react-router-dom";
import { parseEther } from "viem";
import { ArrowRight, Crown, Flame, Loader2, Sparkles, Zap } from "lucide-react";
import { getPairTicker } from "../config/stocks";
import { StockBadge, formatUsd } from "../components/Brand";
import { TokenExplorer } from "../components/TokenExplorer";
import { LiveActivityFeed } from "../components/LiveActivityFeed";
import { useLaunchpadData } from "../hooks/useLaunchpadData";
import { useWallet } from "../context/WalletContext";
import { useLanguage } from "../context/LanguageContext";
import { getChainById } from "../config/chains";

export function HomePage() {
  const { tokens, vaults, anchors, loading, refresh } = useLaunchpadData();
  const {
    address,
    isConnected,
    selectedChainId,
    chainId,
    publicClient,
    walletClient,
    switchChain,
    setShowConnectModal,
  } = useWallet();
  const { lang, t } = useLanguage();
  const activeChain = getChainById(selectedChainId);
  const [quickBusy, setQuickBusy] = useState<string | null>(null);
  const [quickMsg, setQuickMsg] = useState<string | null>(null);

  const kingToken =
    [...tokens].sort((a, b) => b.volume24hUsd - a.volume24hUsd || b.fdvUsd - a.fdvUsd)[0] ?? null;

  const handleQuickBuyEth = async (ethAmount: string) => {
    if (!kingToken) return;
    setQuickMsg(null);
    if (!isConnected || !address) {
      setShowConnectModal(true);
      return;
    }
    setQuickBusy(ethAmount);
    try {
      if (chainId !== selectedChainId) await switchChain(selectedChainId);
      if (!walletClient) throw new Error("Wallet client not ready");
      const SWAP_ROUTER_02 = "0x177778F19E89dD1012BdBe603F144088A95C4B53" as const;
      const WETH = "0x4200000000000000000000000000000000000006" as const;
      const routerAbi = [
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
      const value = parseEther(ethAmount);
      const hash = await walletClient.writeContract({
        address: SWAP_ROUTER_02,
        abi: routerAbi,
        functionName: "exactInputSingle",
        args: [
          {
            tokenIn: WETH,
            tokenOut: kingToken.address,
            fee: 10000,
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
      setQuickMsg(`Bought ${ethAmount} ETH of $${kingToken.symbol}!`);
      await refresh();
    } catch (e: any) {
      setQuickMsg(e?.shortMessage || e?.message || "Quick buy failed");
    } finally {
      setQuickBusy(null);
    }
  };

  const totalVolume24h = tokens.reduce((s, t) => s + t.volume24hUsd, 0);
  const totalTrades = tokens.reduce((s, t) => s + t.tradeCount, 0);
  const totalFeesUsd = tokens.reduce((s, t) => s + t.claimedFeesUsd + t.unclaimedFeesUsd, 0);
  const totalVolumeAllTime = Math.max(totalVolume24h, totalFeesUsd * 200);
  const totalBurnedTokens = tokens.reduce((s, t) => s + t.totalTokensBurned, 0);
  const totalBurnedUsd = tokens.reduce((s, t) => s + t.totalTokensBurned * t.priceUsd, 0);
  const mrdnToken = tokens.find(
    (t) => t.address.toLowerCase() === "0xe7d95af2a587407fcefc732c8755c3a693bf37e6"
  );
  const mrdnBurned = mrdnToken?.totalTokensBurned ?? 0;
  const mrdnBurnPct =
    mrdnToken && mrdnToken.totalSupply > 0 ? (mrdnBurned / mrdnToken.totalSupply) * 100 : 0;
  const totalVaultTvl = vaults.reduce((s, v) => s + v.tvlUsd, 0);

  const fmtCompact = (n: number) => {
    if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(2)}B`;
    if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
    if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
    return n.toFixed(0);
  };

  return (
    <main className="w-full max-w-6xl mx-auto px-4 sm:px-6 pt-8 sm:pt-12 space-y-12">
      {/* Montra-Style Editorial Hero with Living Alpine-Meridian Visual Centerpiece */}
      <section className="space-y-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          <div className="lg:col-span-7 space-y-5">
            <div className="inline-flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-full bg-white border border-[#E2E4EA] shadow-2xs max-w-full overflow-hidden">
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-50 text-emerald-700 whitespace-nowrap shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                {t("Live on Ink", "Ink 主网已上线")}
              </span>
              <span className="hidden xs:flex sm:flex items-center -space-x-1.5 shrink-0">
                {["ETH", "USDC", "QUOTRON", "NVDA", "AAPL"].map((s) => (
                  <StockBadge key={s} symbol={s} size="xs" />
                ))}
              </span>
              <span className="text-[11px] sm:text-xs font-medium text-[#525866] truncate">
                {anchors.length || 30} {t("verified Ink pairs · Uniswap V3", "个已验证 Ink 交易对 · Uniswap V3")}
              </span>
            </div>

            <h1
              className={`font-serif tracking-tight text-[#0B0D12] max-w-3xl ${
                lang === "zh"
                  ? "text-3xl sm:text-5xl lg:text-[52px] leading-[1.15]"
                  : "text-4xl sm:text-6xl lg:text-[62px] leading-[1.04]"
              }`}
            >
              {lang === "zh" ? (
                <>
                  Ink 链上的全资产<em className="italic text-[#059669]">发射台</em>。
                </>
              ) : (
                <>
                  The house of all <em className="italic text-[#059669]">launches</em> on Ink.
                </>
              )}
            </h1>

            <p className="max-w-xl text-sm sm:text-base text-[#525866] leading-relaxed">
              {lang === "zh" ? (
                <>
                  在官方 Uniswap V3 联合曲线上无许可发射代币，支持配对{" "}
                  <span className="font-semibold text-[#0B0D12]">ETH、USDC、QUOTRON</span> 或官方 Ink{" "}
                  <span className="font-semibold text-[#0B0D12]">xStocks</span> 美股代币 — 首个区块即被 DexScreener 实时收录。
                </>
              ) : (
                <>
                  Launch permissionless coins on an official Uniswap V3 bonding curve paired with{" "}
                  <span className="font-semibold text-[#0B0D12]">ETH, USDC, QUOTRON</span>, or official Ink{" "}
                  <span className="font-semibold text-[#0B0D12]">xStocks</span> — indexed live on DexScreener from block one.
                </>
              )}
            </p>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-3 pt-1">
              <Link
                to="/create"
                className="swiss-btn-primary inline-flex items-center gap-2 px-6 py-3 rounded-full text-xs sm:text-sm font-semibold"
              >
                {t("Launch a token", "发射代币")}
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/swap"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-white border border-[#E2E4EA] hover:border-[#0B0D12]/30 text-xs sm:text-sm font-semibold text-[#0B0D12] transition"
              >
                {t("Swap pairs", "交易对兑换")}
              </Link>
              <a
                href="#markets-title"
                className="text-sm font-medium text-[#0B0D12] underline underline-offset-4 decoration-[#D1D5DB] hover:decoration-[#0B0D12] transition"
              >
                {t("See what's trading", "查看实时交易")}
              </a>
            </div>
          </div>

          {/* Living Painterly Alpine + Animated MERIDIAN Globe Centerpiece */}
          <div className="lg:col-span-5">
            <div className="relative h-60 sm:h-72 lg:h-[340px] rounded-3xl overflow-hidden border border-[#E2E4EA] shadow-md bg-[#0F3147] group">
              <img
                src="/hero-alpine.jpg"
                alt="MERIDIAN Alpine Horizon"
                className="absolute inset-0 w-full h-full object-cover meridian-slow-zoom select-none pointer-events-none"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0B171D]/70 via-[#0F3147]/20 to-transparent" />

              {/* Animated Luminous Wireframe MERIDIAN Globe */}
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <svg
                  viewBox="0 0 220 220"
                  className="w-44 h-44 sm:w-52 sm:h-52 lg:w-56 lg:h-56 drop-shadow-[0_0_24px_rgba(255,255,255,0.45)]"
                >
                  <g className="meridian-spin-slow">
                    <circle cx="110" cy="110" r="88" fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth="1.4" />
                    <ellipse cx="110" cy="110" rx="42" ry="88" fill="none" stroke="rgba(255,255,255,0.42)" strokeWidth="1.2" />
                    <ellipse cx="110" cy="110" rx="88" ry="30" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="1" />
                    <line x1="110" y1="22" x2="110" y2="198" stroke="rgba(255,255,255,0.38)" strokeWidth="1.2" />
                    <line x1="22" y1="110" x2="198" y2="110" stroke="rgba(255,255,255,0.38)" strokeWidth="1.2" />
                  </g>
                  <circle cx="110" cy="110" r="14" fill="rgba(16,185,129,0.25)" className="meridian-pulse-dot" />
                  <circle cx="110" cy="110" r="6.5" fill="#10B981" className="meridian-pulse-dot" />
                </svg>
              </div>

              {/* Floating Frosted Glass Pair Pills */}
              <div className="absolute top-3.5 left-3.5 meridian-float-a">
                <Link
                  to="/swap"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/85 backdrop-blur-md border border-white/60 shadow-sm text-[11px] font-semibold text-[#0B0D12] hover:bg-white transition"
                >
                  <StockBadge symbol="NVDA" size="xs" />
                  <span>wNVDAx</span>
                  <span className="text-emerald-600 font-mono">V3/V4</span>
                </Link>
              </div>

              <div className="absolute top-3.5 right-3.5 meridian-float-b">
                <Link
                  to="/create"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#0B0D12]/75 backdrop-blur-md border border-white/15 text-[11px] font-mono font-semibold text-white hover:bg-[#0B0D12] transition"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  <span>$4K Curve</span>
                </Link>
              </div>

              {/* Bottom Editorial Caption Bar */}
              <div className="absolute bottom-3.5 inset-x-3.5 flex items-end justify-between gap-2">
                <div>
                  <div className="font-serif text-xl sm:text-2xl text-white leading-none tracking-wide drop-shadow">
                    MERIDIAN
                  </div>
                  <div className="text-[10px] font-mono uppercase tracking-[0.18em] text-white/80 mt-1">
                    Ink Mainnet · 0s DexScreener
                  </div>
                </div>
                <div className="flex items-center -space-x-1.5 bg-white/85 backdrop-blur-md px-2 py-1 rounded-full border border-white/60">
                  {["ETH", "USDC", "TSLA", "SPY"].map((s) => (
                    <StockBadge key={s} symbol={s} size="xs" />
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Montra 4-Column Hairline Platform Figures */}
        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-x-6 gap-y-6 pt-2">
          <div className="border-t border-[#E6E7EC] pt-4">
            <dt className="text-xs text-[#6B7280]">{t("Total Volume", "总交易量")}</dt>
            <dd className="mt-1.5 text-2xl sm:text-3xl font-bold font-mono text-[#0B0D12] tracking-tight">
              {formatUsd(totalVolumeAllTime)}
            </dd>
            <dd className="mt-1 text-xs text-[#6B7280] font-mono">
              24h {formatUsd(totalVolume24h)} · {totalTrades} {t("trades", "笔交易")}
            </dd>
          </div>

          <Link to="/burn" className="border-t border-[#E6E7EC] pt-4 group block">
            <dt className="inline-flex items-center gap-1 text-xs text-[#6B7280] group-hover:text-orange-600 transition">
              <Flame className="w-3.5 h-3.5 text-orange-500" />
              {t("Buyback & Burn", "回购与销毁")}
            </dt>
            <dd className="mt-1.5 text-2xl sm:text-3xl font-bold font-mono text-orange-600 tracking-tight">
              {fmtCompact(totalBurnedTokens)}
            </dd>
            <dd className="mt-1 text-xs text-[#6B7280] font-mono">
              {mrdnBurned > 0
                ? `${mrdnBurnPct.toFixed(2)}% $MRDN · ${formatUsd(totalBurnedUsd)}`
                : `${formatUsd(totalBurnedUsd)} ${t("burned", "已销毁")}`}
            </dd>
          </Link>

          <div className="border-t border-[#E6E7EC] pt-4">
            <dt className="text-xs text-[#6B7280]">{t("Creator & burn fees", "创作者与销毁手续费")}</dt>
            <dd className="mt-1.5 text-2xl sm:text-3xl font-bold font-mono text-[#059669] tracking-tight">
              {formatUsd(totalFeesUsd)}
            </dd>
            <dd className="mt-1 text-xs text-[#6B7280]">1% Uniswap V3 LP</dd>
          </div>

          <div className="border-t border-[#E6E7EC] pt-4">
            <dt className="text-xs text-[#6B7280]">{t("Tokens & pairs", "代币与交易对")}</dt>
            <dd className="mt-1.5 text-2xl sm:text-3xl font-bold font-mono text-[#0B0D12] tracking-tight">
              {tokens.length}
            </dd>
            <dd className="mt-1 text-xs text-[#6B7280]">
              {anchors.length || 31} {t("verified Ink pairs", "个已验证 Ink 交易对")}
            </dd>
          </div>
        </dl>
      </section>

      {/* Montra-Style Sleek Horizontal Vaults Banner with Animated Meridian Watermark */}
      <Link
        to="/deepx"
        className="group relative flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl bg-[#0B0D12] text-white px-6 py-5 overflow-hidden shadow-sm hover:shadow-md transition"
      >
        <div className="pointer-events-none absolute -right-12 -top-12 w-56 h-56 rounded-full bg-emerald-500/20 blur-3xl group-hover:bg-emerald-400/30 transition-colors duration-500" />
        <svg
          viewBox="0 0 180 180"
          className="pointer-events-none absolute -right-6 -bottom-10 w-44 h-44 opacity-[0.14] meridian-spin-slow"
        >
          <circle cx="90" cy="90" r="78" fill="none" stroke="#10B981" strokeWidth="1.2" />
          <ellipse cx="90" cy="90" rx="36" ry="78" fill="none" stroke="#FFFFFF" strokeWidth="1" />
          <line x1="90" y1="12" x2="90" y2="168" stroke="#FFFFFF" strokeWidth="1" />
          <line x1="12" y1="90" x2="168" y2="90" stroke="#FFFFFF" strokeWidth="1" />
        </svg>
        <div className="flex items-center gap-4 min-w-0 relative z-10">
          <div className="w-12 h-12 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5 text-emerald-400" />
          </div>
          <div className="min-w-0">
            <div className="font-serif text-xl sm:text-2xl leading-tight">
              {lang === "zh" ? (
                <>
                  MeridianX 杠杆金库，<em className="italic text-emerald-400">3× 与 5× 杠杆</em>
                </>
              ) : (
                <>
                  MeridianX Vaults, <em className="italic text-emerald-400">3× &amp; 5× leverage</em>
                </>
              )}
            </div>
            <div className="text-xs text-white/65 mt-0.5">
              {t("Zero liquidations · Backed by official Ink xStocks", "零清算 · 由官方 Ink xStocks 美股资产支撑")}
              {totalVaultTvl > 0 ? ` · TVL ${formatUsd(totalVaultTvl)}` : ` · ${vaults.length} ${t("active vaults", "个活跃金库")}`}
            </div>
          </div>
        </div>
        <span className="relative z-10 inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white text-[#0B0D12] group-hover:bg-emerald-400 text-xs font-semibold transition self-start sm:self-center shrink-0">
          {t("Open vaults", "打开金库")}
          <ArrowRight className="w-3.5 h-3.5" />
        </span>
      </Link>

      {/* Living Official Pairs Marquee */}
      <section className="relative overflow-hidden py-1 -mx-4 sm:mx-0">
        <div className="pointer-events-none absolute inset-y-0 left-0 w-12 bg-gradient-to-r from-[#FAFAF8] to-transparent z-10" />
        <div className="pointer-events-none absolute inset-y-0 right-0 w-12 bg-gradient-to-l from-[#FAFAF8] to-transparent z-10" />
        <div className="meridian-marquee-track gap-2">
          {[0, 1].map((dup) => (
            <div key={dup} className="flex items-center gap-2 pr-2">
              {["ETH", "USDC", "BEAST", "QUOTRON", "NVDA", "AAPL", "TSLA", "MSFT", "COIN", "GOOGL", "AMZN", "KBTC", "WEETH", "PLTR", "MSTR", "WSPY"].map(
                (sym) => (
                  <Link
                    key={`${dup}-${sym}`}
                    to={`/create?anchor=${sym}`}
                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white border border-[#E6E7EC] hover:border-[#0B0D12]/30 transition text-xs font-semibold text-[#0B0D12] shrink-0"
                  >
                    <StockBadge symbol={sym} size="xs" />
                    <span>{getPairTicker(sym)}</span>
                  </Link>
                )
              )}
            </div>
          ))}
        </div>
      </section>

      {/* King of Meridian Spotlight + 1-Click Quick-Buy */}
      {kingToken && (
        <section className="rounded-3xl bg-white border border-[#E6E7EC] p-5 sm:p-6 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0">
              <Crown className="w-6 h-6 text-amber-600" />
            </div>
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-amber-700">
                <span>{t("King of Meridian", "MERIDIAN 榜首")}</span>
                <span>·</span>
                <span>{t("#1 Trending on Ink", "Ink 链热度第一")}</span>
              </div>
              <div className="flex flex-wrap items-baseline gap-2.5 mt-0.5">
                <Link
                  to={`/tokens/${kingToken.address}`}
                  className="font-serif text-2xl text-[#0B0D12] hover:text-emerald-700 transition"
                >
                  ${kingToken.symbol}
                </Link>
                <span className="text-xs font-mono font-semibold text-[#0B0D12]">
                  {t("MCAP", "市值")} {formatUsd(kingToken.fdvUsd)}
                </span>
                <span className="text-xs font-mono text-emerald-700">
                  {t("24h Vol", "24h 成交")} {formatUsd(kingToken.volume24hUsd)}
                </span>
                <span className="text-xs font-mono text-orange-600">
                  {fmtCompact(kingToken.totalTokensBurned)} {t("burned", "已销毁")}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {kingToken.anchorSymbol === "ETH" && (
              <>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#6B7280] mr-1">
                  <Zap className="w-3.5 h-3.5 text-emerald-600" />
                  {t("Quick Buy:", "一键闪购：")}
                </span>
                {["0.01", "0.05", "0.1"].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    disabled={quickBusy !== null}
                    onClick={() => handleQuickBuyEth(amt)}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-full bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-xs font-mono font-bold text-emerald-800 transition disabled:opacity-50"
                  >
                    {quickBusy === amt && <Loader2 className="w-3 h-3 animate-spin" />}
                    {amt} ETH
                  </button>
                ))}
              </>
            )}
            <Link
              to={`/tokens/${kingToken.address}`}
              className="inline-flex items-center gap-1 px-4 py-2 rounded-full bg-[#0B0D12] text-white text-xs font-semibold hover:bg-[#1F2430] transition"
            >
              {t("Trade", "交易")}
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          {quickMsg && (
            <div className="text-xs font-mono text-emerald-700 lg:hidden">{quickMsg}</div>
          )}
        </section>
      )}

      {/* Live On-Chain Buy / Sell Activity Feed */}
      <LiveActivityFeed
        tokens={tokens}
        anchors={anchors}
        explorerUrl={activeChain.blockExplorers.default.url}
      />

      {/* Montra Trending Carousel + Markets Explorer (with Mcap / New / Vol + Pair Tiles) */}
      <TokenExplorer
        tokens={tokens}
        anchors={anchors}
        loading={loading}
        onRefresh={refresh}
        title={t("Markets", "代币市场")}
        explorerUrl={activeChain.blockExplorers.default.url}
        syncUrl
        showTrending
      />
    </main>
  );
}
