import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowDownUp,
  Loader2,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Clock,
  Globe,
} from "lucide-react";
import { createPublicClient, formatUnits, http, parseUnits, type Address } from "viem";
import { useWallet } from "../context/WalletContext";
import { useLanguage } from "../context/LanguageContext";

interface BridgeChain {
  id: number;
  name: string;
  shortName: string;
  nativeSymbol: string;
  rpc: string;
  explorer: string;
  color: string;
  usdc?: Address;
}

const ZERO_ADDR = "0x0000000000000000000000000000000000000000" as Address;

const BRIDGE_CHAINS: BridgeChain[] = [
  {
    id: 57073,
    name: "Ink Mainnet",
    shortName: "Ink",
    nativeSymbol: "ETH",
    rpc: "https://rpc-gel.inkonchain.com",
    explorer: "https://explorer.inkonchain.com",
    color: "#7C3AED",
    usdc: "0x2D270e6886d130D724215A266106e6832161EAEd",
  },
  {
    id: 8453,
    name: "Base",
    shortName: "Base",
    nativeSymbol: "ETH",
    rpc: "https://mainnet.base.org",
    explorer: "https://basescan.org",
    color: "#0052FF",
    usdc: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
  },
  {
    id: 1,
    name: "Ethereum",
    shortName: "Ethereum",
    nativeSymbol: "ETH",
    rpc: "https://eth.llamarpc.com",
    explorer: "https://etherscan.io",
    color: "#627EEA",
    usdc: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48",
  },
  {
    id: 42161,
    name: "Arbitrum One",
    shortName: "Arbitrum",
    nativeSymbol: "ETH",
    rpc: "https://arb1.arbitrum.io/rpc",
    explorer: "https://arbiscan.io",
    color: "#28A0F0",
    usdc: "0xaf88d065e77c8cC2239327C5EDb3A432268e5831",
  },
  {
    id: 10,
    name: "OP Mainnet",
    shortName: "Optimism",
    nativeSymbol: "ETH",
    rpc: "https://mainnet.optimism.io",
    explorer: "https://optimistic.etherscan.io",
    color: "#FF0420",
    usdc: "0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85",
  },
  {
    id: 137,
    name: "Polygon",
    shortName: "Polygon",
    nativeSymbol: "POL",
    rpc: "https://polygon-rpc.com",
    explorer: "https://polygonscan.com",
    color: "#8247E5",
    usdc: "0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359",
  },
  {
    id: 56,
    name: "BNB Chain",
    shortName: "BSC",
    nativeSymbol: "BNB",
    rpc: "https://bsc-dataseed.binance.org",
    explorer: "https://bscscan.com",
    color: "#F0B90B",
    usdc: "0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d",
  },
  {
    id: 43114,
    name: "Avalanche",
    shortName: "Avalanche",
    nativeSymbol: "AVAX",
    rpc: "https://api.avax.network/ext/bc/C/rpc",
    explorer: "https://snowtrace.io",
    color: "#E84142",
    usdc: "0xB97EF9Ef8734C71904D8002F8b6Bc66Dd9c48a6E",
  },
  {
    id: 59144,
    name: "Linea",
    shortName: "Linea",
    nativeSymbol: "ETH",
    rpc: "https://rpc.linea.build",
    explorer: "https://lineascan.build",
    color: "#121212",
    usdc: "0x176211869cA2b568f2A7D4EE941E073a821EE1ff",
  },
  {
    id: 534352,
    name: "Scroll",
    shortName: "Scroll",
    nativeSymbol: "ETH",
    rpc: "https://rpc.scroll.io",
    explorer: "https://scrollscan.com",
    color: "#FFEEDA",
    usdc: "0x06eFdBFf2a14a7c8E15944D1F4A48F9F95F663A4",
  },
  {
    id: 81457,
    name: "Blast",
    shortName: "Blast",
    nativeSymbol: "ETH",
    rpc: "https://rpc.blast.io",
    explorer: "https://blastscan.io",
    color: "#FCFC03",
  },
  {
    id: 130,
    name: "Unichain",
    shortName: "Unichain",
    nativeSymbol: "ETH",
    rpc: "https://mainnet.unichain.org",
    explorer: "https://uniscan.xyz",
    color: "#FF007A",
    usdc: "0x078D782b760474a361dDA0AF3839290b0EF57AD6",
  },
  {
    id: 1868,
    name: "Soneium",
    shortName: "Soneium",
    nativeSymbol: "ETH",
    rpc: "https://rpc.soneium.org",
    explorer: "https://soneium.blockscout.com",
    color: "#0EA5E9",
    usdc: "0xbA9986D2381edf1DA03B0B9c1f8b00dc4AacC369",
  },
  {
    id: 480,
    name: "World Chain",
    shortName: "World",
    nativeSymbol: "ETH",
    rpc: "https://worldchain-mainnet.g.alchemy.com/public",
    explorer: "https://worldscan.org",
    color: "#111827",
    usdc: "0x79A02482A880bCE3F13e09Da970dC34db4CD24d1",
  },
  {
    id: 7777777,
    name: "Zora",
    shortName: "Zora",
    nativeSymbol: "ETH",
    rpc: "https://rpc.zora.energy",
    explorer: "https://explorer.zora.energy",
    color: "#2563EB",
  },
  {
    id: 34443,
    name: "Mode",
    shortName: "Mode",
    nativeSymbol: "ETH",
    rpc: "https://mainnet.mode.network",
    explorer: "https://explorer.mode.network",
    color: "#DFFE00",
  },
];

const ERC20_BAL_ABI = [
  {
    type: "function",
    name: "balanceOf",
    stateMutability: "view",
    inputs: [{ name: "a", type: "address" }],
    outputs: [{ type: "uint256" }],
  },
  {
    type: "function",
    name: "decimals",
    stateMutability: "view",
    inputs: [],
    outputs: [{ type: "uint8" }],
  },
] as const;

type BridgeAsset = "NATIVE" | "USDC";

interface RelayStepItem {
  status?: string;
  data?: {
    from?: Address;
    to: Address;
    data?: `0x${string}`;
    value?: string;
    chainId?: number;
  };
  check?: {
    endpoint?: string;
    method?: string;
  };
}

interface RelayStep {
  id: string;
  action: string;
  description?: string;
  kind: string;
  requestId?: string;
  items: RelayStepItem[];
}

interface RelayQuote {
  steps: RelayStep[];
  details?: {
    currencyOut?: {
      amountFormatted?: string;
      amountUsd?: string;
      currency?: { symbol?: string };
    };
    currencyIn?: {
      amountFormatted?: string;
      amountUsd?: string;
      currency?: { symbol?: string };
    };
    timeEstimate?: number;
    rate?: string;
  };
  fees?: {
    gas?: { amountUsd?: string };
    relayer?: { amountUsd?: string };
  };
}

export function BridgePanel() {
  const { address: userAddress, isConnected, setShowConnectModal } = useWallet();
  const { t } = useLanguage();

  const [fromChainId, setFromChainId] = useState<number>(8453); // Base default -> Ink
  const [toChainId, setToChainId] = useState<number>(57073); // Ink Mainnet
  const [asset, setAsset] = useState<BridgeAsset>("NATIVE");
  const [amount, setAmount] = useState<string>("");

  const [fromBal, setFromBal] = useState<string>("0");
  const [fromDec, setFromDec] = useState<number>(18);
  const [balLoading, setBalLoading] = useState(false);

  const [quoting, setQuoting] = useState(false);
  const [quote, setQuote] = useState<RelayQuote | null>(null);
  const [quoteErr, setQuoteErr] = useState<string | null>(null);

  const [bridging, setBridging] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [txError, setTxError] = useState<string | null>(null);
  const [txHash, setTxHash] = useState<string | null>(null);
  const [destTxHash, setDestTxHash] = useState<string | null>(null);

  const fromChain = useMemo(
    () => BRIDGE_CHAINS.find((c) => c.id === fromChainId) || BRIDGE_CHAINS[1],
    [fromChainId]
  );
  const toChain = useMemo(
    () => BRIDGE_CHAINS.find((c) => c.id === toChainId) || BRIDGE_CHAINS[0],
    [toChainId]
  );

  const canUsdc = Boolean(fromChain.usdc && toChain.usdc);

  useEffect(() => {
    if (asset === "USDC" && !canUsdc) setAsset("NATIVE");
  }, [asset, canUsdc]);

  // Fetch origin chain balance directly from public RPC
  const loadOriginBalance = useCallback(async () => {
    if (!userAddress) {
      setFromBal("0");
      return;
    }
    setBalLoading(true);
    try {
      const client = createPublicClient({ transport: http(fromChain.rpc) });
      if (asset === "NATIVE") {
        const raw = await client.getBalance({ address: userAddress });
        setFromDec(18);
        setFromBal(formatUnits(raw, 18));
      } else if (fromChain.usdc) {
        const [raw, dec] = await Promise.all([
          client.readContract({
            address: fromChain.usdc,
            abi: ERC20_BAL_ABI,
            functionName: "balanceOf",
            args: [userAddress],
          }) as Promise<bigint>,
          client
            .readContract({
              address: fromChain.usdc,
              abi: ERC20_BAL_ABI,
              functionName: "decimals",
            })
            .catch(() => 6) as Promise<number>,
        ]);
        const d = Number(dec);
        setFromDec(d);
        setFromBal(formatUnits(raw, d));
      }
    } catch {
      setFromBal("0");
    } finally {
      setBalLoading(false);
    }
  }, [userAddress, fromChain, asset]);

  useEffect(() => {
    loadOriginBalance();
  }, [loadOriginBalance, txHash]);

  // Fetch live Relay cross-chain quote
  useEffect(() => {
    const num = Number(amount);
    if (!Number.isFinite(num) || num <= 0 || fromChainId === toChainId) {
      setQuote(null);
      setQuoteErr(null);
      setQuoting(false);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setQuoting(true);
      setQuoteErr(null);
      try {
        const dec = asset === "NATIVE" ? 18 : fromDec;
        const wei = parseUnits(amount, dec).toString();
        const originCurrency = asset === "NATIVE" ? ZERO_ADDR : fromChain.usdc!;
        const destinationCurrency = asset === "NATIVE" ? ZERO_ADDR : toChain.usdc!;
        const res = await fetch("https://api.relay.link/quote", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            user: userAddress || "0x000000000000000000000000000000000000dEaD",
            originChainId: fromChainId,
            destinationChainId: toChainId,
            originCurrency,
            destinationCurrency,
            amount: wei,
            tradeType: "EXACT_INPUT",
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.message || t("No bridge route found for this amount.", "未找到该数量的跨链桥路径。"));
        }
        if (!cancelled) setQuote(data as RelayQuote);
      } catch (e: any) {
        if (!cancelled) {
          setQuote(null);
          setQuoteErr(e?.message || t("Quote failed", "获取跨链报价失败"));
        }
      } finally {
        if (!cancelled) setQuoting(false);
      }
    }, 400);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [amount, asset, fromChain, toChain, fromChainId, toChainId, fromDec, userAddress, t]);

  const handleFlip = () => {
    setFromChainId(toChainId);
    setToChainId(fromChainId);
    setQuote(null);
    setTxError(null);
  };

  const ensureProviderChain = async (eth: any, target: BridgeChain) => {
    const hexId = `0x${target.id.toString(16)}`;
    try {
      await eth.request({ method: "wallet_switchEthereumChain", params: [{ chainId: hexId }] });
    } catch (err: any) {
      if (err?.code === 4902 || String(err?.message || "").includes("Unrecognized chain")) {
        await eth.request({
          method: "wallet_addEthereumChain",
          params: [
            {
              chainId: hexId,
              chainName: target.name,
              nativeCurrency: { name: target.nativeSymbol, symbol: target.nativeSymbol, decimals: 18 },
              rpcUrls: [target.rpc],
              blockExplorerUrls: [target.explorer],
            },
          ],
        });
      } else {
        throw err;
      }
    }
  };

  const handleBridge = async () => {
    if (!isConnected || !userAddress) {
      setShowConnectModal(true);
      return;
    }
    if (!quote || !quote.steps?.length) return;

    const eth = (window as any)?.ethereum;
    if (!eth) {
      setTxError(t("No injected wallet provider detected. Use MetaMask / Rabby / Coinbase Wallet.", "未检测到浏览器钱包，请使用 MetaMask / Rabby / Coinbase Wallet。"));
      return;
    }

    setBridging(true);
    setTxError(null);
    setTxHash(null);
    setDestTxHash(null);

    try {
      setStatusMsg(t(`Switching to ${fromChain.shortName}…`, `正在切换至 ${fromChain.shortName}…`));
      await ensureProviderChain(eth, fromChain);

      const originClient = createPublicClient({ transport: http(fromChain.rpc) });
      let lastRequestId: string | undefined;

      for (const step of quote.steps) {
        if (step.requestId) lastRequestId = step.requestId;
        for (const item of step.items || []) {
          if (!item.data?.to) continue;
          setStatusMsg(step.action || t("Confirming transaction in wallet…", "请在钱包中确认交易…"));
          const valueHex =
            item.data.value && BigInt(item.data.value) > 0n
              ? `0x${BigInt(item.data.value).toString(16)}`
              : "0x0";
          const hash = (await eth.request({
            method: "eth_sendTransaction",
            params: [
              {
                from: userAddress,
                to: item.data.to,
                data: item.data.data || "0x",
                value: valueHex,
              },
            ],
          })) as `0x${string}`;
          setTxHash(hash);
          setStatusMsg(t("Waiting for source chain confirmation…", "等待源链交易确认…"));
          await originClient.waitForTransactionReceipt({ hash });
        }
      }

      // Poll Relay status until destination fills (~1-10s)
      if (lastRequestId) {
        setStatusMsg(t(`Bridging to ${toChain.shortName} (~${quote.details?.timeEstimate || 3}s)…`, `正在跨链至 ${toChain.shortName} (~${quote.details?.timeEstimate || 3}秒)…`));
        for (let i = 0; i < 30; i++) {
          await new Promise((r) => setTimeout(r, 2000));
          try {
            const st = await (
              await fetch(`https://api.relay.link/intents/status/v2?requestId=${lastRequestId}`)
            ).json();
            if (st?.status === "success") {
              if (st?.txHashes?.[0]) setDestTxHash(st.txHashes[0]);
              break;
            }
            if (st?.status === "failure" || st?.status === "refund") {
              throw new Error(t("Bridge refunded or failed on destination.", "跨链失败或已自动退回源链。"));
            }
          } catch {}
        }
      }

      setStatusMsg(
        t(
          `Bridged ${amount} ${asset === "NATIVE" ? fromChain.nativeSymbol : "USDC"} → ${toChain.shortName}!`,
          `已成功跨链 ${amount} ${asset === "NATIVE" ? fromChain.nativeSymbol : "USDC"} 至 ${toChain.shortName}！`
        )
      );
      setAmount("");
      setQuote(null);
      loadOriginBalance();
    } catch (e: any) {
      setStatusMsg(null);
      setTxError(e?.shortMessage || e?.message || t("Bridge failed", "跨链失败"));
    } finally {
      setBridging(false);
    }
  };

  const fromBalNum = Number(fromBal);
  const outFormatted = quote?.details?.currencyOut?.amountFormatted || "";
  const outSymbol =
    quote?.details?.currencyOut?.currency?.symbol ||
    (asset === "NATIVE" ? toChain.nativeSymbol : "USDC");
  const feeUsd =
    Number(quote?.fees?.relayer?.amountUsd || 0) + Number(quote?.fees?.gas?.amountUsd || 0);
  const etaSec = quote?.details?.timeEstimate;

  return (
    <section className="swiss-card rounded-3xl p-4 sm:p-5 space-y-3 shadow-sm">
      <div className="flex items-center justify-between px-1">
        <div className="flex items-center gap-2">
          <Globe className="w-3.5 h-3.5 text-emerald-600" />
          <span className="text-xs font-semibold text-[#0B0D12]">
            {t("All-Chain Instant Bridge", "全链极速跨链桥")}
          </span>
        </div>
        <div className="flex items-center gap-1">
          {(["NATIVE", "USDC"] as const).map((a) => (
            <button
              key={a}
              type="button"
              disabled={a === "USDC" && !canUsdc}
              onClick={() => {
                setAsset(a);
                setQuote(null);
              }}
              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition disabled:opacity-40 ${
                asset === a
                  ? "bg-[#0B0D12] text-white border-[#0B0D12]"
                  : "bg-[#F8F9FA] text-[#525866] border-[#E6E7EC] hover:text-[#0B0D12]"
              }`}
            >
              {a === "NATIVE" ? fromChain.nativeSymbol : "USDC"}
            </button>
          ))}
        </div>
      </div>

      {/* From Chain + Amount */}
      <div className="rounded-2xl bg-[#F8F9FA] border border-[#E6E7EC] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2 text-xs text-[#6B7280]">
          <span>{t("From Chain", "源链")}</span>
          <span className="font-mono">
            {t("Balance:", "余额:")}{" "}
            <strong className="text-[#0B0D12]">
              {balLoading
                ? "…"
                : fromBalNum > 0
                ? fromBalNum.toLocaleString("en-US", { maximumFractionDigits: 5 })
                : "0"}{" "}
              {asset === "NATIVE" ? fromChain.nativeSymbol : "USDC"}
            </strong>
          </span>
        </div>

        <div className="flex items-center gap-3">
          <input
            type="number"
            inputMode="decimal"
            min="0"
            step="any"
            placeholder="0.0"
            value={amount}
            onChange={(e) => {
              setAmount(e.target.value);
              setTxError(null);
            }}
            className="flex-1 min-w-0 bg-transparent text-3xl font-mono font-semibold text-[#0B0D12] placeholder:text-[#B5BBC7] focus:outline-none"
          />
          <select
            aria-label="Origin Chain"
            value={fromChainId}
            onChange={(e) => {
              const next = Number(e.target.value);
              if (next === toChainId) setToChainId(fromChainId);
              setFromChainId(next);
              setQuote(null);
            }}
            className="shrink-0 px-3 py-2 rounded-full bg-white border border-[#E2E4EA] text-xs font-semibold text-[#0B0D12] focus:outline-none cursor-pointer"
          >
            {BRIDGE_CHAINS.map((c) => (
              <option key={c.id} value={c.id}>
                {c.shortName}
              </option>
            ))}
          </select>
        </div>

        {isConnected && fromBalNum > 0 && (
          <div className="flex items-center gap-1.5">
            {[25, 50, 75, 100].map((pct) => (
              <button
                key={pct}
                type="button"
                onClick={() => {
                  const usable =
                    asset === "NATIVE" && pct === 100
                      ? Math.max(0, fromBalNum - 0.0004)
                      : (fromBalNum * pct) / 100;
                  setAmount(usable > 0 ? usable.toFixed(6).replace(/\.?0+$/, "") : "");
                }}
                className="px-2 py-0.5 rounded-full bg-white border border-[#E2E4EA] text-[11px] font-mono text-[#525866] hover:text-[#0B0D12] transition"
              >
                {pct === 100 ? "MAX" : `${pct}%`}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Flip button */}
      <div className="flex justify-center -my-2 relative z-10">
        <button
          type="button"
          onClick={handleFlip}
          aria-label="Flip bridge direction"
          className="w-9 h-9 rounded-full bg-white border border-[#E2E4EA] shadow-xs hover:border-[#0B0D12]/30 flex items-center justify-center text-[#0B0D12] transition"
        >
          <ArrowDownUp className="w-4 h-4" />
        </button>
      </div>

      {/* To Chain + Output */}
      <div className="rounded-2xl bg-[#F8F9FA] border border-[#E6E7EC] p-4 space-y-2.5">
        <div className="flex items-center justify-between text-xs text-[#6B7280]">
          <span>{t("To Chain", "目标链")}</span>
          {etaSec ? (
            <span className="inline-flex items-center gap-1 text-emerald-700 font-mono">
              <Clock className="w-3 h-3" /> ~{etaSec}s
            </span>
          ) : null}
        </div>
        <div className="flex items-center gap-3">
          <div className="flex-1 min-w-0 text-3xl font-mono font-semibold text-[#0B0D12] truncate">
            {quoting ? (
              <span className="inline-flex items-center gap-2 text-base text-[#6B7280]">
                <Loader2 className="w-4 h-4 animate-spin" />
                {t("Quoting…", "报价中…")}
              </span>
            ) : outFormatted ? (
              Number(outFormatted).toLocaleString("en-US", { maximumFractionDigits: 6 })
            ) : (
              <span className="text-[#B5BBC7]">0.0</span>
            )}
          </div>
          <select
            aria-label="Destination Chain"
            value={toChainId}
            onChange={(e) => {
              const next = Number(e.target.value);
              if (next === fromChainId) setFromChainId(toChainId);
              setToChainId(next);
              setQuote(null);
            }}
            className="shrink-0 px-3 py-2 rounded-full bg-white border border-[#E2E4EA] text-xs font-semibold text-[#0B0D12] focus:outline-none cursor-pointer"
          >
            {BRIDGE_CHAINS.map((c) => (
              <option key={c.id} value={c.id}>
                {c.shortName}
              </option>
            ))}
          </select>
        </div>
        {quote?.details?.currencyOut?.amountUsd && (
          <div className="text-[11px] font-mono text-[#6B7280]">
            ≈ ${Number(quote.details.currencyOut.amountUsd).toFixed(2)} · {outSymbol}
          </div>
        )}
      </div>

      {/* Route Summary */}
      {quote && (
        <div className="rounded-2xl bg-[#FAFAF8] border border-[#ECEEF2] px-4 py-3 text-xs space-y-1.5">
          <div className="flex items-center justify-between text-[#525866]">
            <span>{t("Bridge Route", "跨链路由")}</span>
            <span className="font-mono font-semibold text-[#0B0D12]">
              Relay Instant ({fromChain.shortName} → {toChain.shortName})
            </span>
          </div>
          <div className="flex items-center justify-between text-[#525866]">
            <span>{t("Estimated Fee", "预估手续费")}</span>
            <span className="font-mono text-[#0B0D12]">
              {feeUsd > 0 ? `~$${feeUsd.toFixed(3)}` : "<$0.05"}
            </span>
          </div>
          <div className="flex items-center justify-between text-[#525866]">
            <span>{t("Estimated Arrival", "预计到账时间")}</span>
            <span className="font-mono text-emerald-700 font-semibold">~{etaSec || 3}s</span>
          </div>
        </div>
      )}

      {quoteErr && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{quoteErr}</span>
        </div>
      )}

      {txError && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span className="break-all">{txError}</span>
        </div>
      )}

      {statusMsg && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs text-emerald-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {bridging ? (
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            )}
            <span>{statusMsg}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {txHash && (
              <a
                href={`${fromChain.explorer}/tx/${txHash}`}
                target="_blank"
                rel="noreferrer"
                className="font-mono underline inline-flex items-center gap-0.5"
              >
                Src <ExternalLink className="w-3 h-3" />
              </a>
            )}
            {destTxHash && (
              <a
                href={`${toChain.explorer}/tx/${destTxHash}`}
                target="_blank"
                rel="noreferrer"
                className="font-mono underline inline-flex items-center gap-0.5"
              >
                Dst <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        </div>
      )}

      <button
        type="button"
        disabled={bridging || (isConnected && (!quote || quoting))}
        onClick={handleBridge}
        className="w-full py-3.5 rounded-full swiss-btn-primary text-sm font-semibold disabled:opacity-45 transition flex items-center justify-center gap-2"
      >
        {bridging && <Loader2 className="w-4 h-4 animate-spin" />}
        {!isConnected
          ? t("Connect Wallet", "连接钱包")
          : quoting
          ? t("Finding best bridge route…", "正在寻找最优跨链路径…")
          : t(`Bridge to ${toChain.shortName}`, `跨链至 ${toChain.shortName}`)}
      </button>

      {/* Quick Chain Shortcuts */}
      <div className="pt-1 flex flex-wrap items-center justify-center gap-1.5">
        {[
          { from: 8453, to: 57073, label: "Base → Ink" },
          { from: 42161, to: 57073, label: "Arbitrum → Ink" },
          { from: 10, to: 57073, label: "OP → Ink" },
          { from: 1, to: 57073, label: "ETH → Ink" },
          { from: 57073, to: 8453, label: "Ink → Base" },
        ].map((p) => (
          <button
            key={p.label}
            type="button"
            onClick={() => {
              setFromChainId(p.from);
              setToChainId(p.to);
              setQuote(null);
            }}
            className="px-2.5 py-1 rounded-full bg-[#F8F9FA] hover:bg-[#ECEEF2] border border-[#E6E7EC] text-[11px] font-medium text-[#525866] hover:text-[#0B0D12] transition"
          >
            {p.label}
          </button>
        ))}
      </div>
    </section>
  );
}
