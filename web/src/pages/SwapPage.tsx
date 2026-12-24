import React, { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Globe, Sparkles } from "lucide-react";
import { useLanguage } from "../context/LanguageContext";
import { BridgePanel } from "../components/BridgePanel";
import { V4DirectSwapPanel } from "../components/V4DirectSwapPanel";

export function SwapPage({ initialMode = "swap" }: { initialMode?: "swap" | "bridge" }) {
  const { t } = useLanguage();
  const [searchParams] = useSearchParams();
  const v4TokenParam = searchParams.get("v4Token");

  const [activeMode, setActiveMode] = useState<"v4" | "bridge">(
    initialMode === "bridge" && !v4TokenParam ? "bridge" : "v4"
  );

  useEffect(() => {
    setActiveMode(initialMode === "bridge" && !v4TokenParam ? "bridge" : "v4");
  }, [initialMode, v4TokenParam]);

  return (
    <main className="w-full max-w-xl mx-auto px-4 sm:px-6 pt-8 pb-16 space-y-6">
      {/* Header */}
      <header className="text-center space-y-2.5">
        <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
          <img src="/logos/ink.svg" alt="Ink" className="w-3.5 h-3.5 rounded-full" />
          {activeMode === "bridge"
            ? t("16+ EVM Chains ↔ Ink Mainnet · Relay Instant", "16+ 条公链 ↔ Ink 主网 · Relay 极速跨链")
            : t("Uniswap V4 Direct Router · Ink Mainnet", "Uniswap V4 直连路由 · Ink 主网")}
        </div>
        <h1 className="font-serif text-4xl sm:text-5xl text-[#0B0D12] leading-tight">
          {activeMode === "bridge" ? (
            <>
              {t("Bridge", "全链跨链")}{" "}
              <em className="italic text-[#059669]">{t("any chain", "直达 Ink")}</em>
            </>
          ) : (
            <>
              {t("Swap", "极速")}{" "}
              <em className="italic text-[#059669]">{t("on Uniswap V4", "V4 兑换")}</em>
            </>
          )}
        </h1>

        {/* V4 Swap | Bridge Mode Toggle */}
        <div className="pt-1 flex justify-center">
          <div className="inline-flex items-center gap-1 p-1 rounded-full bg-white border border-[#E2E4EA] shadow-2xs">
            <button
              type="button"
              onClick={() => setActiveMode("v4")}
              className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-semibold transition ${
                activeMode === "v4"
                  ? "bg-[#0B0D12] text-white"
                  : "text-[#525866] hover:text-[#0B0D12]"
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              {t("Swap V4", "V4 兑换")}
            </button>
            <button
              type="button"
              onClick={() => setActiveMode("bridge")}
              className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-semibold transition ${
                activeMode === "bridge"
                  ? "bg-[#0B0D12] text-white"
                  : "text-[#525866] hover:text-[#0B0D12]"
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              {t("Bridge All-Chain", "全链跨链桥")}
            </button>
          </div>
        </div>
      </header>

      {activeMode === "bridge" ? (
        <BridgePanel />
      ) : (
        <V4DirectSwapPanel initialV4Token={v4TokenParam} />
      )}
    </main>
  );
}

export default SwapPage;
