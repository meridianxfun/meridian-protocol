import React, { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Home, Plus, Compass, Layers, ArrowLeftRight, ChevronDown, ShieldCheck, LogOut, User, Menu, X, Search, Send, KeyRound, Sun, Moon, Globe } from "lucide-react";
import { OnyxWordmark, shortAddr } from "./Brand";
import { useWallet } from "../context/WalletContext";
import { useLanguage } from "../context/LanguageContext";
import { SUPPORTED_CHAINS, getChainById } from "../config/chains";
import { ConnectModal } from "./ConnectModal";
import { FaucetModal } from "./FaucetModal";
import { Footer } from "./Footer";
import { LiveActivityTape } from "./LiveActivityTape";

export function Layout({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { address, isConnected, selectedChainId, switchChain, setShowConnectModal, disconnect, privyEnabled, privyUserLabel, hasEmbeddedWallet, exportWallet } = useWallet();
  const { lang, toggleLang, t } = useLanguage();
  const [chainMenuOpen, setChainMenuOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [xStocksOpen, setXStocksOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerSearch, setDrawerSearch] = useState("");
  const [theme, setTheme] = useState<"light" | "dark">(() => {
    try {
      return localStorage.getItem("meridian-theme") === "dark" ? "dark" : "light";
    } catch {
      return "light";
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    try {
      localStorage.setItem("meridian-theme", theme);
    } catch {}
  }, [theme]);

  const toggleTheme = () => setTheme((prev) => (prev === "dark" ? "light" : "dark"));

  const activeChain = getChainById(selectedChainId);

  const isHome = location.pathname === "/";
  const isCreate = location.pathname === "/create";
  const isSwap = location.pathname.startsWith("/swap");
  const isPerps = location.pathname.startsWith("/perps");
  const isTerminal = location.pathname.startsWith("/terminal");
  const isPools = location.pathname.startsWith("/pools");
  const isTools = location.pathname.startsWith("/tools");
  const isTokens = location.pathname.startsWith("/tokens");
  const isVaults = location.pathname.startsWith("/deepx");
  const isStake = location.pathname.startsWith("/stake");
  const isBurn = location.pathname.startsWith("/burn");
  const isLeaderboard = location.pathname.startsWith("/leaderboard");
  const isAnalytics = location.pathname.startsWith("/analytics");
  const isFlywheel = location.pathname.startsWith("/flywheel");
  const isProfile = location.pathname.startsWith("/profile");
  const isProHost =
    typeof window !== "undefined" && window.location.hostname.toLowerCase().startsWith("pro.");
  const isStandalonePro = isProHost || isTerminal;

  if (isStandalonePro) {
    const isProfileTab = location.search.includes("tab=profile");
    return (
      <div className="min-h-screen bg-[#070A10] text-slate-100 flex flex-col">
        <header className="sticky top-0 z-30 w-full border-b border-white/10 bg-[#0B0E14]/95 backdrop-blur-xl">
          <div className="max-w-[1600px] mx-auto px-3 sm:px-5 h-14 flex items-center justify-between gap-2">
            <div className="flex items-center gap-3 sm:gap-5 min-w-0">
              <Link
                to={isProHost ? "/" : "/terminal"}
                className="flex items-center gap-2 shrink-0 hover:opacity-90 transition group"
              >
                <svg
                  viewBox="0 0 68 68"
                  className="w-7 h-7 shrink-0 transition-transform duration-300 group-hover:scale-105"
                  fill="none"
                >
                  <rect width="68" height="68" rx="18" fill="#111622" stroke="rgba(16,185,129,0.45)" strokeWidth="2.5" />
                  <circle cx="34" cy="34" r="19" stroke="#FFFFFF" strokeWidth="3.2" />
                  <ellipse cx="34" cy="34" rx="8.5" ry="19" stroke="#FFFFFF" strokeWidth="2.6" />
                  <line x1="15" y1="34" x2="53" y2="34" stroke="#FFFFFF" strokeWidth="2.4" />
                  <circle cx="34" cy="34" r="4" fill="#10B981" />
                </svg>
                <span className="font-mono font-extrabold tracking-tight text-sm text-white">
                  MERIDIAN
                </span>
                <span className="px-1.5 py-0.5 rounded bg-emerald-500 text-[#070A10] font-mono font-black text-[10px] tracking-wider">
                  PRO
                </span>
              </Link>

              <nav className="hidden md:flex items-center gap-1">
                <Link
                  to={isProHost ? "/" : "/terminal"}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                    (isTerminal || (isProHost && isHome)) && !isProfileTab
                      ? "bg-white/12 text-white"
                      : "text-slate-400 hover:text-white hover:bg-white/[0.05]"
                  }`}
                >
                  {t("Ink Terminal", "Ink 终端")}
                </Link>
                <Link
                  to="/perps"
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                    isPerps
                      ? "bg-white/12 text-white"
                      : "text-slate-400 hover:text-white hover:bg-white/[0.05]"
                  }`}
                >
                  {t("Perps (40×)", "永续 (40×)")}
                </Link>
                <Link
                  to={isProHost ? "/?tab=profile" : "/terminal?tab=profile"}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                    isProfileTab
                      ? "bg-white/12 text-white"
                      : "text-slate-400 hover:text-white hover:bg-white/[0.05]"
                  }`}
                >
                  {t("Profile", "资产")}
                </Link>
                <a
                  href="https://meridianx.fun/swap"
                  className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-400 hover:text-white hover:bg-white/[0.05] transition"
                >
                  {t("Swap", "兑换")}
                </a>
                <a
                  href="https://meridianx.fun/flywheel"
                  className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-400 hover:text-white hover:bg-white/[0.05] transition"
                >
                  {t("Flywheel", "飞轮")}
                </a>
                <a
                  href="https://meridianx.fun"
                  className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-emerald-400/90 hover:text-emerald-300 hover:bg-emerald-500/10 transition"
                >
                  ← {t("Launchpad", "发射台")}
                </a>
              </nav>
            </div>

            <div className="flex items-center gap-2">
              <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/[0.05] border border-white/10 text-[11px] font-mono font-semibold text-slate-300">
                <img src="/logos/ink.svg" alt="Ink" className="w-3.5 h-3.5 rounded-full" />
                Ink
              </span>
              <Link
                to={isProHost ? "/?tab=profile" : "/terminal?tab=profile"}
                title={t("Portfolio & Profile", "我的资产")}
                className={`p-1.5 rounded-lg border transition ${
                  isProfileTab
                    ? "bg-emerald-500/20 border-emerald-400/40 text-emerald-300"
                    : "bg-white/[0.05] border-white/10 text-slate-300 hover:text-white hover:bg-white/[0.1]"
                }`}
              >
                <User className="w-4 h-4" />
              </Link>
              {isConnected && address ? (
                <button
                  type="button"
                  onClick={() => setShowConnectModal(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/30 text-emerald-300 font-mono text-xs font-bold transition"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  {address.slice(0, 6)}…{address.slice(-4)}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowConnectModal(true)}
                  className="px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#070A10] font-semibold text-xs transition"
                >
                  {t("Connect", "连接钱包")}
                </button>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 w-full">{children}</main>
        <ConnectModal />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAFAF8] text-[#0B0D12] flex flex-col relative">
      {/* Subtle Swiss architectural ambient tint */}
      <div
        aria-hidden
        className="pointer-events-none fixed inset-x-0 top-0 h-72 opacity-60 z-0 meridian-ambient"
        style={{
          background:
            "radial-gradient(ellipse 65% 50% at 50% -15%, rgba(16,185,129,0.10), rgba(109,40,217,0.06) 55%, transparent 100%)",
        }}
      />

      {/* Crisp Sticky Light Header */}
      <header className="sticky top-0 z-30 w-full border-b border-[#E6E7EC] bg-[#FAFAF8]/85 backdrop-blur-xl">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 xl:gap-6 min-w-0 shrink-0">
            <Link to="/" aria-label="MERIDIAN home" className="hover:opacity-85 transition shrink-0">
              <OnyxWordmark className="text-[13px] sm:text-base" />
            </Link>

            <nav className="hidden lg:flex items-center gap-0.5">
              <Link
                to="/tokens"
                className={`px-2.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition ${
                  isTokens
                    ? "bg-[#0B0D12] text-white"
                    : "text-[#525866] hover:text-[#0B0D12] hover:bg-black/[0.04]"
                }`}
              >
                {t("Markets", "市场")}
              </Link>
              <Link
                to="/swap"
                className={`px-2.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition ${
                  isSwap
                    ? "bg-[#0B0D12] text-white"
                    : "text-[#525866] hover:text-[#0B0D12] hover:bg-black/[0.04]"
                }`}
              >
                {t("Swap", "兑换")}
              </Link>
              <Link
                to="/terminal"
                className={`px-2.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition ${
                  isTerminal
                    ? "bg-[#0B0D12] text-white"
                    : "text-[#059669] hover:text-[#047857] hover:bg-emerald-500/10"
                }`}
              >
                {t("Terminal", "终端")}
              </Link>
              <Link
                to="/perps"
                className={`px-2.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition ${
                  isPerps
                    ? "bg-[#0B0D12] text-white"
                    : "text-[#525866] hover:text-[#0B0D12] hover:bg-black/[0.04]"
                }`}
              >
                {t("Perps", "永续")}
              </Link>
              <Link
                to="/pools"
                className={`px-2.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition ${
                  isPools
                    ? "bg-[#0B0D12] text-white"
                    : "text-[#525866] hover:text-[#0B0D12] hover:bg-black/[0.04]"
                }`}
              >
                {t("LP", "流动性")}
              </Link>
              <Link
                to="/deepx"
                className={`px-2.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition ${
                  isVaults
                    ? "bg-[#0B0D12] text-white"
                    : "text-[#525866] hover:text-[#0B0D12] hover:bg-black/[0.04]"
                }`}
              >
                {t("Vaults", "金库")}
              </Link>
              <Link
                to="/stake"
                className={`px-2.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition ${
                  isStake
                    ? "bg-[#0B0D12] text-white"
                    : "text-[#059669] hover:text-[#047857] hover:bg-emerald-50"
                }`}
              >
                {t("Stake", "质押")}
              </Link>
              <Link
                to="/create"
                className={`px-2.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition ${
                  isCreate
                    ? "bg-[#0B0D12] text-white"
                    : "text-[#525866] hover:text-[#0B0D12] hover:bg-black/[0.04]"
                }`}
              >
                {t("Launch", "发射")}
              </Link>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setMoreMenuOpen((v) => !v)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition ${
                    isTools || isBurn || isLeaderboard || isAnalytics || isFlywheel
                      ? "bg-[#0B0D12] text-white"
                      : "text-[#525866] hover:text-[#0B0D12] hover:bg-black/[0.04]"
                  }`}
                >
                  {t("More", "更多")}
                  <ChevronDown className="w-3 h-3 opacity-70" />
                </button>
                {moreMenuOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={() => setMoreMenuOpen(false)}
                    />
                    <div className="absolute left-0 mt-2 w-48 rounded-2xl bg-white border border-[#E2E4EA] shadow-xl py-1.5 z-50">
                      {[
                        { to: "/flywheel", label: t("Flywheel", "飞轮机制"), sub: t("Fees, Burns & Stakes", "手续费 · 销毁 · 质押"), active: isFlywheel },
                        { to: "/analytics", label: t("Protocol Analytics", "协议数据看板"), sub: t("TVL, Revenue & Supply", "TVL · 收入 · 通缩"), active: isAnalytics },
                        { to: "/bridge", label: t("All-Chain Bridge", "全链跨链桥"), sub: t("16+ chains ↔ Ink", "16+ 公链 ↔ Ink"), active: location.pathname.startsWith("/bridge") },
                        { to: "/tools", label: t("On-Chain Tools", "链上工具箱"), sub: t("Wrap, Burn, Airdrop", "封装 · 销毁 · 空投"), active: isTools },
                        { to: "/burn", label: t("Burn Dashboard", "销毁看板"), sub: t("$MRDN supply burn", "$MRDN 永久销毁"), active: isBurn },
                        { to: "/leaderboard", label: t("Season 1 Points", "第一季积分"), sub: t("Live leaderboard", "实时排行榜"), active: isLeaderboard },
                        { to: "/docs", label: t("Docs & Contracts", "协议文档"), sub: t("Ink Mainnet ABIs", "Ink 主网合约"), active: location.pathname.startsWith("/docs") },
                      ].map((item) => (
                        <Link
                          key={item.to}
                          to={item.to}
                          onClick={() => setMoreMenuOpen(false)}
                          className={`block px-3.5 py-2 transition ${
                            item.active
                              ? "bg-[#F3F4F6] text-[#0B0D12]"
                              : "text-[#525866] hover:bg-[#FAFAF8] hover:text-[#0B0D12]"
                          }`}
                        >
                          <div className="text-xs font-semibold text-[#0B0D12]">{item.label}</div>
                          <div className="text-[11px] text-[#6B7280]">{item.sub}</div>
                        </Link>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </nav>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Language Toggle EN / 中文 (Desktop) */}
            <button
              type="button"
              onClick={toggleLang}
              aria-label={lang === "zh" ? "Switch to English" : "切换至中文"}
              title={lang === "zh" ? "Switch to English" : "切换至中文"}
              className="hidden sm:inline-flex items-center gap-1 px-2.5 h-8 rounded-full bg-white hover:bg-[#F3F4F6] border border-[#E2E4EA] text-[11px] font-semibold text-[#525866] hover:text-[#0B0D12] transition shadow-2xs shrink-0"
            >
              <Globe className="w-3 h-3" />
              <span>{lang === "zh" ? "EN" : "中文"}</span>
            </button>

            {/* Light / Dark Theme Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode"}
              title={theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode"}
              className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-white hover:bg-[#F3F4F6] border border-[#E2E4EA] text-[#525866] hover:text-[#0B0D12] transition shadow-2xs shrink-0"
            >
              {theme === "dark" ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5" />}
            </button>

            {/* Verified xStocks */}
            <button
              type="button"
              onClick={() => setXStocksOpen(true)}
              className="hidden xl:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-white hover:bg-[#F3F4F6] border border-[#E2E4EA] text-[#059669] transition shadow-2xs shrink-0 whitespace-nowrap"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              xStocks
            </button>

            {/* Ink Chain Switcher */}
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setChainMenuOpen((v) => !v)}
                aria-label={`Network: ${activeChain.name}`}
                className="inline-flex items-center justify-center gap-1.5 px-2 sm:px-3 py-1.5 rounded-full text-xs font-semibold bg-white hover:bg-[#F3F4F6] border border-[#E2E4EA] text-[#0B0D12] transition"
              >
                <img
                  src="/logos/ink.svg"
                  alt="Ink"
                  className="w-4 h-4 rounded-full object-cover shrink-0"
                />
                <span className="hidden sm:inline">{activeChain.name}</span>
                <ChevronDown className="hidden sm:block w-3 h-3 text-[#525866]" />
              </button>

              {chainMenuOpen && (
                <div
                  className="absolute right-0 mt-2 w-48 rounded-2xl bg-white border border-[#E2E4EA] p-1.5 shadow-xl z-40"
                  onMouseLeave={() => setChainMenuOpen(false)}
                >
                  {SUPPORTED_CHAINS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        switchChain(c.id);
                        setChainMenuOpen(false);
                      }}
                      className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs transition ${
                        c.id === selectedChainId
                          ? "bg-[#F3F4F6] text-[#0B0D12] font-semibold"
                          : "text-[#525866] hover:bg-[#F8F9FA] hover:text-[#0B0D12]"
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <img src="/logos/ink.svg" alt="Ink" className="w-4 h-4 rounded-full object-cover" />
                        {c.name}
                      </span>
                      <span className="text-[10px] font-mono text-[#8A909E]">{c.id}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Connect / Account */}
            {isConnected && address ? (
              <div className="inline-flex items-center gap-1 rounded-full bg-white border border-[#E2E4EA] px-2.5 sm:pl-3 sm:pr-1.5 py-1.5 sm:py-1 shadow-2xs shrink-0">
                <Link
                  to="/profile"
                  className="inline-flex items-center gap-1.5 hover:opacity-80 transition sm:mr-1"
                  title={privyUserLabel ? `${privyUserLabel} · Open Profile` : "Open Profile"}
                >
                  <span className="w-2 h-2 rounded-full bg-[#059669] shrink-0" />
                  <span className="text-[11px] sm:text-xs font-mono font-medium text-[#0B0D12] whitespace-nowrap">
                    {shortAddr(address)}
                  </span>
                </Link>
                <Link
                  to="/profile?tab=send"
                  title="Send Token"
                  className="hidden sm:inline-flex p-1 rounded-full text-[#525866] hover:text-emerald-700 hover:bg-emerald-50 transition"
                >
                  <Send className="w-3 h-3" />
                </Link>
                {hasEmbeddedWallet && (
                  <button
                    type="button"
                    onClick={() => exportWallet().catch(() => {})}
                    title="Export Private Key (Privy)"
                    className="hidden sm:inline-flex p-1 rounded-full text-[#525866] hover:text-amber-700 hover:bg-amber-50 transition"
                  >
                    <KeyRound className="w-3 h-3" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={disconnect}
                  title="Disconnect"
                  className="hidden sm:inline-flex p-1 rounded-full text-[#525866] hover:text-[#0B0D12] hover:bg-black/5 transition"
                >
                  <LogOut className="w-3 h-3" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setShowConnectModal(true)}
                className="swiss-btn-primary px-3.5 sm:px-4 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0"
              >
                {privyEnabled ? t("Sign in", "登录") : t("Connect", "连接钱包")}
              </button>
            )}

            {/* Mobile / Tablet Slide-Over Menu Trigger */}
            <button
              type="button"
              aria-label="Open menu"
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden inline-flex items-center justify-center w-8 h-8 rounded-full bg-white border border-[#E2E4EA] text-[#0B0D12] hover:bg-[#F3F4F6] transition shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Slide-Over Mobile Menu Drawer */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex justify-end lg:hidden"
          onClick={() => setDrawerOpen(false)}
        >
          <div
            className="w-[84%] max-w-sm h-full bg-[#FAFAF8] border-l border-[#E6E7EC] shadow-2xl flex flex-col justify-between p-5 overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <Link to="/" onClick={() => setDrawerOpen(false)}>
                  <OnyxWordmark className="text-base" />
                </Link>
                <button
                  type="button"
                  aria-label="Close menu"
                  onClick={() => setDrawerOpen(false)}
                  className="p-2 rounded-full text-[#525866] hover:text-[#0B0D12] hover:bg-black/5 transition"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const q = drawerSearch.trim();
                  setDrawerOpen(false);
                  navigate(q ? `/tokens?q=${encodeURIComponent(q)}` : "/tokens");
                }}
                className="relative"
              >
                <Search className="w-4 h-4 text-[#8A909E] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={drawerSearch}
                  onChange={(e) => setDrawerSearch(e.target.value)}
                  placeholder={t("Search tokens...", "搜索代币...")}
                  className="w-full pl-10 pr-4 py-2.5 rounded-full bg-white border border-[#E2E4EA] text-sm text-[#0B0D12] placeholder:text-[#8A909E] focus:outline-none focus:border-[#0B0D12]"
                />
              </form>

              {isConnected && address && (
                <div className="rounded-2xl bg-white border border-[#E2E4EA] p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <Link
                      to="/profile"
                      onClick={() => setDrawerOpen(false)}
                      className="inline-flex items-center gap-2 text-xs font-mono font-semibold text-[#0B0D12]"
                    >
                      <span className="w-2 h-2 rounded-full bg-[#059669]" />
                      {shortAddr(address)}
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        disconnect();
                        setDrawerOpen(false);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold text-[#525866] hover:text-[#0B0D12] bg-[#F3F4F6]"
                    >
                      <LogOut className="w-3 h-3" />
                      {t("Disconnect", "断开连接")}
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <Link
                      to="/profile?tab=send"
                      onClick={() => setDrawerOpen(false)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-xl bg-emerald-50 text-emerald-700 text-xs font-semibold"
                    >
                      <Send className="w-3.5 h-3.5" />
                      {t("Send Token", "发送代币")}
                    </Link>
                    {hasEmbeddedWallet && (
                      <button
                        type="button"
                        onClick={() => {
                          setDrawerOpen(false);
                          exportWallet().catch(() => {});
                        }}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-xl bg-amber-50 text-amber-700 text-xs font-semibold"
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        {t("Export Key", "导出私钥")}
                      </button>
                    )}
                  </div>
                </div>
              )}

              <nav className="flex flex-col space-y-1">
                {[
                  { label: t("Markets", "市场"), to: "/tokens" },
                  { label: t("Ink Terminal (Pro)", "Ink 专业终端"), to: "/terminal" },
                  { label: t("Swap", "兑换"), to: "/swap" },
                  { label: t("Perps (Hyperliquid)", "永续合约 (Perps)"), to: "/perps" },
                  { label: t("Add LP (Pools)", "添加流动性 (LP)"), to: "/pools" },
                  { label: t("Tools", "链上工具箱"), to: "/tools" },
                  { label: t("MeridianX Vaults", "MeridianX 杠杆金库"), to: "/deepx" },
                  { label: t("Stake $MRDN", "质押 $MRDN"), to: "/stake" },
                  { label: t("Buyback & Burn", "回购与销毁"), to: "/burn" },
                  { label: t("Flywheel", "飞轮机制"), to: "/flywheel" },
                  { label: t("Protocol Analytics", "协议数据看板"), to: "/analytics" },
                  { label: t("Points & Leaderboard", "积分与排行榜"), to: "/leaderboard" },
                  { label: t("Launch", "发射代币"), to: "/create" },
                  { label: t("Profile", "我的资产"), to: "/profile" },
                  { label: t("Docs", "协议文档"), to: "/docs" },
                ].map((item) => (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={() => setDrawerOpen(false)}
                    className={`px-3 py-3 rounded-xl text-base font-medium transition ${
                      location.pathname.startsWith(item.to)
                        ? "bg-[#0B0D12] text-white"
                        : "text-[#0B0D12] hover:bg-black/[0.04]"
                    }`}
                  >
                    {item.label}
                  </Link>
                ))}
              </nav>
            </div>

            <div className="space-y-2.5 pt-4 border-t border-[#E6E7EC]">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={toggleTheme}
                  className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-full bg-white border border-[#E2E4EA] text-xs font-semibold text-[#0B0D12] transition"
                >
                  {theme === "dark" ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5" />}
                  {theme === "dark" ? t("Light", "浅色") : t("Dark", "深色")}
                </button>
                <button
                  type="button"
                  onClick={toggleLang}
                  className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-full bg-white border border-[#E2E4EA] text-xs font-semibold text-[#0B0D12] transition"
                >
                  <Globe className="w-3.5 h-3.5" />
                  {lang === "zh" ? "English" : "中文"}
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
              <a
                href="https://github.com/meridianxfun/meridian-protocol"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-full bg-white border border-[#E2E4EA] hover:border-[#0B0D12]/30 text-xs font-semibold text-[#0B0D12] transition"
              >
                <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 fill-current">
                  <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
                </svg>
                GitHub
              </a>
              <a
                href="https://x.com/Meridianfun"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-full bg-white border border-[#E2E4EA] hover:border-[#0B0D12]/30 text-xs font-semibold text-[#0B0D12] transition"
              >
                <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 fill-current">
                  <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                </svg>
                X
              </a>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Live On-Chain Activity Tape */}
      <LiveActivityTape />

      {/* Page Body */}
      <div className="flex-1 w-full pb-24 md:pb-12 relative z-10">
        {children}
      </div>

      {/* Editorial Footer */}
      <Footer />

      {/* Mobile-Only Floating Dock (never overlaps desktop cards!) */}
      <nav
        aria-label="Primary"
        className="md:hidden fixed bottom-4 left-1/2 -translate-x-1/2 z-40 swiss-dock rounded-2xl px-2 py-1.5 flex items-center gap-1"
      >
        <button
          type="button"
          aria-label="Home"
          onClick={() => navigate("/")}
          className={`w-11 h-10 rounded-xl flex items-center justify-center transition ${
            isHome ? "text-[#0B0D12] bg-black/[0.06]" : "text-[#6B7280] hover:text-[#0B0D12]"
          }`}
        >
          <Home className="w-[18px] h-[18px]" />
        </button>

        <button
          type="button"
          aria-label="Markets"
          onClick={() => navigate("/tokens")}
          className={`w-10 h-10 rounded-xl flex items-center justify-center transition ${
            isTokens ? "text-[#0B0D12] bg-black/[0.06]" : "text-[#6B7280] hover:text-[#0B0D12]"
          }`}
        >
          <Compass className="w-[18px] h-[18px]" />
        </button>

        <button
          type="button"
          aria-label="Swap"
          onClick={() => navigate("/swap")}
          className={`w-10 h-10 rounded-xl flex items-center justify-center transition ${
            isSwap ? "text-[#0B0D12] bg-black/[0.06]" : "text-[#6B7280] hover:text-[#0B0D12]"
          }`}
        >
          <ArrowLeftRight className="w-[18px] h-[18px]" />
        </button>

        <button
          type="button"
          aria-label="Launch"
          onClick={() => navigate("/create")}
          className={`w-11 h-10 rounded-xl flex items-center justify-center transition ${
            isCreate
              ? "swiss-btn-primary"
              : "bg-emerald-600/10 text-emerald-700 hover:bg-emerald-600/15"
          }`}
        >
          <Plus className="w-5 h-5" />
        </button>

        <button
          type="button"
          aria-label="MeridianX Vaults"
          onClick={() => navigate("/deepx")}
          className={`w-11 h-10 rounded-xl flex items-center justify-center transition ${
            isVaults ? "text-[#0B0D12] bg-black/[0.06]" : "text-[#6B7280] hover:text-[#0B0D12]"
          }`}
        >
          <Layers className="w-[18px] h-[18px]" />
        </button>

        <button
          type="button"
          aria-label="Profile"
          onClick={() => navigate("/profile")}
          className={`w-11 h-10 rounded-xl flex items-center justify-center transition ${
            isProfile ? "text-[#0B0D12] bg-black/[0.06]" : "text-[#6B7280] hover:text-[#0B0D12]"
          }`}
        >
          <User className="w-[18px] h-[18px]" />
        </button>
      </nav>

      <ConnectModal />
      <FaucetModal open={xStocksOpen} onClose={() => setXStocksOpen(false)} />
    </div>
  );
}
