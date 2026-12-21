import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { parseEther, parseUnits, formatUnits, decodeEventLog, isAddress, type Address } from "viem";
import {
  Loader2,
  Check,
  Upload,
  Search,
  Shield,
  Plus,
  Trash2,
  ExternalLink,
  X,
} from "lucide-react";
import { useWallet } from "../context/WalletContext";
import { useDeployment, useLaunchpadData } from "../hooks/useLaunchpadData";
import { ANCHOR_TOKEN_ABI, DEEP_FACTORY_ABI, WETH_ABI } from "../config/abis";
import { getChainById } from "../config/chains";
import { getPairTicker, getAnchorDecimals } from "../config/stocks";
import { StockBadge, TokenAvatar, formatUsd, formatCompact } from "../components/Brand";
import { LAUNCHES_PAUSED, LAUNCHES_PAUSED_MESSAGE } from "../config/launchStatus";

type FeeRoute = "holders" | "you" | "split" | "other";

const RECOMMENDED_ANCHORS = [
  { symbol: "ETH", note: "Native Ink Wrapped Ether (WETH). Most universal crypto pair." },
  { symbol: "USDC", note: "Official Circle USDC on Ink. Stable dollar pricing & fees." },
  { symbol: "NVDA", note: "Top liquid AI equity xStock on Ink. Fees paid in NVDAx." },
];

const SUPPLY_PRESETS: Array<{ label: string; value: number }> = [
  { label: "1B", value: 1_000_000_000 },
  { label: "10B", value: 10_000_000_000 },
  { label: "100B", value: 100_000_000_000 },
  { label: "1T", value: 1_000_000_000_000 },
];

const FEE_TIERS = [1, 2, 3, 5, 10]; // %

function renderHdImageDataUrl(file: File, size = 512): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Failed to read file"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Invalid image"));
      img.onload = () => {
        const minDim = Math.min(img.width, img.height);
        const sx = (img.width - minDim) / 2;
        const sy = (img.height - minDim) / 2;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) return reject(new Error("Canvas unavailable"));
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, size, size);

        // Prefer crisp WebP; fall back to high-quality JPEG on browsers without WebP encoding (e.g. older Safari)
        const webp = canvas.toDataURL("image/webp", 0.9);
        if (webp.startsWith("data:image/webp") && webp.length < 320_000) {
          return resolve(webp);
        }
        const jpg = canvas.toDataURL("image/jpeg", 0.88);
        resolve(jpg);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

async function uploadTokenImage(file: File): Promise<string> {
  const hdDataUrl = await renderHdImageDataUrl(file, 512);
  try {
    const res = await fetch("/api/upload-image", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dataUrl: hdDataUrl }),
    });
    if (res.ok) {
      const json = (await res.json()) as { url?: string };
      if (json.url) return json.url;
    }
  } catch {}
  // Fallback if API endpoint is unavailable (e.g. local dev)
  return renderHdImageDataUrl(file, 96);
}

export function CreatePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const {
    isConnected,
    address,
    walletClient,
    publicClient,
    selectedChainId,
    setShowConnectModal,
    switchChain,
    chainId,
  } = useWallet();
  const { deployment, isDeployed } = useDeployment();
  const { anchors, refresh } = useLaunchpadData();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Step 1: Identity
  const [name, setName] = useState("");
  const [symbol, setSymbol] = useState("");
  const [imageURI, setImageURI] = useState("");
  const [imageUploading, setImageUploading] = useState(false);
  const [description, setDescription] = useState("");
  const [website, setWebsite] = useState("");
  const [twitter, setTwitter] = useState("");
  const [telegram, setTelegram] = useState("");
  const [discord, setDiscord] = useState("");

  // Step 2: The Market
  const [anchorSymbol, setAnchorSymbol] = useState(searchParams.get("anchor")?.toUpperCase() || "NVDA");
  const [stockSearch, setStockSearch] = useState("");
  const [marketTab, setMarketTab] = useState<"all" | "stock" | "crypto">("all");
  const [supplyNum, setSupplyNum] = useState<number>(1_000_000_000);
  const [supplyInput, setSupplyInput] = useState("1,000,000,000");

  // Step 3: Fees
  const [feeRoute, setFeeRoute] = useState<FeeRoute>("holders");
  const [feePct, setFeePct] = useState<number>(1);
  const [otherWallet, setOtherWallet] = useState("");
  const [splits, setSplits] = useState<Array<{ addr: string; pct: string }>>([
    { addr: "", pct: "50" },
    { addr: "", pct: "50" },
  ]);

  // Step 4: Anti-snipe
  const [antiSnipe, setAntiSnipe] = useState(false);

  // Step 5: First buy
  const [initialBuy, setInitialBuy] = useState("");
  const [slippagePct, setSlippagePct] = useState(1);
  const [anchorBalance, setAnchorBalance] = useState<number>(0);
  const [anchorBalanceRaw, setAnchorBalanceRaw] = useState<bigint>(0n);

  const [submitting, setSubmitting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const activeChain = getChainById(selectedChainId);
  const selectedAnchorObj = anchors.find((a) => a.symbol === anchorSymbol) ?? anchors[0];
  const anchorDecimals = selectedAnchorObj?.decimals ?? getAnchorDecimals(anchorSymbol);
  const WETH_ADDR = "0x4200000000000000000000000000000000000006";
  const isEthPair = selectedAnchorObj?.address?.toLowerCase() === WETH_ADDR;
  const pairTicker = isEthPair ? "ETH" : selectedAnchorObj?.xSymbol ?? getPairTicker(anchorSymbol);

  useEffect(() => {
    const param = searchParams.get("anchor")?.toUpperCase();
    if (param && anchors.some((a) => a.symbol === param)) {
      setAnchorSymbol(param);
    }
  }, [searchParams, anchors]);

  // Live anchor wallet balance (decimals-aware: 6 for USDC, 8 for kBTC, 18 for WETH/xStocks)
  useEffect(() => {
    if (!address || !selectedAnchorObj?.address) {
      setAnchorBalance(0);
      setAnchorBalanceRaw(0n);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const bal = await publicClient.readContract({
          address: selectedAnchorObj.address,
          abi: ANCHOR_TOKEN_ABI,
          functionName: "balanceOf",
          args: [address],
        });
        let totalBal = bal;
        if (selectedAnchorObj.address.toLowerCase() === WETH_ADDR) {
          const nativeBal = await publicClient.getBalance({ address });
          totalBal = bal + nativeBal;
        }
        if (!cancelled) {
          setAnchorBalanceRaw(totalBal);
          setAnchorBalance(Number(formatUnits(totalBal, anchorDecimals)));
        }
      } catch {
        if (!cancelled) {
          setAnchorBalanceRaw(0n);
          setAnchorBalance(0);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [address, selectedAnchorObj?.address, anchorDecimals, publicClient]);

  const handleFile = async (file: File | null) => {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setError("Image must be under 5 MB.");
      return;
    }
    setError(null);
    setImageUploading(true);
    try {
      const url = await uploadTokenImage(file);
      setImageURI(url);
    } catch {
      setError("Could not process image file.");
    } finally {
      setImageUploading(false);
    }
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    const item = Array.from(e.clipboardData.items).find((i) => i.type.startsWith("image/"));
    if (item) {
      const file = item.getAsFile();
      if (file) handleFile(file);
    }
  };

  const handleSupplyChange = (raw: string) => {
    const digits = raw.replace(/[^0-9]/g, "");
    if (!digits) {
      setSupplyInput("");
      setSupplyNum(1_000_000_000);
      return;
    }
    const n = Math.min(1_000_000_000_000_000, Math.max(1, Number(digits)));
    setSupplyNum(n);
    setSupplyInput(n.toLocaleString("en-US"));
  };

  const selectSupplyPreset = (val: number) => {
    setSupplyNum(val);
    setSupplyInput(val.toLocaleString("en-US"));
  };

  const stockCount = useMemo(() => anchors.filter((a) => (a.category ?? "stock") === "stock").length, [anchors]);

  const filteredAnchors = useMemo(() => {
    const q = stockSearch.trim().toLowerCase();
    return anchors.filter((a) => {
      const cat = a.category ?? "stock";
      if (marketTab !== "all" && cat !== marketTab) return false;
      if (!q) return true;
      return (
        a.symbol.toLowerCase().includes(q) ||
        (a.xSymbol ?? "").toLowerCase().includes(q) ||
        a.name.toLowerCase().includes(q) ||
        a.address.toLowerCase().includes(q)
      );
    });
  }, [anchors, stockSearch, marketTab]);

  // Opening virtual reserve & first-buy preview math ($4,000 Montra-style opening MCAP)
  const openingMarketCapUsd = 4_000;
  const anchorPriceUsd = selectedAnchorObj?.priceUsd ?? 135;
  const virtualAnchorTokens = openingMarketCapUsd / anchorPriceUsd;
  const openingPriceUsd = openingMarketCapUsd / (supplyNum || 1_000_000_000);
  const firstBuyNum = Number(initialBuy) || 0;

  const estimatedFirstBuyTokens = useMemo(() => {
    if (firstBuyNum <= 0) return 0;
    const feeFrac = feePct / 100;
    const netAnchor = firstBuyNum * (1 - feeFrac);
    let out = (netAnchor * supplyNum) / (virtualAnchorTokens + netAnchor);
    if (feeRoute === "holders") {
      out -= out * (feeFrac / 2);
    }
    return out;
  }, [firstBuyNum, feePct, supplyNum, virtualAnchorTokens, feeRoute]);

  const setBuyPct = (pct: number) => {
    if (anchorBalanceRaw <= 0n) return;
    const rawPart = pct >= 1 ? anchorBalanceRaw : (anchorBalanceRaw * BigInt(Math.round(pct * 10000))) / 10000n;
    const fullStr = formatUnits(rawPart, anchorDecimals);
    const [whole, frac = ""] = fullStr.split(".");
    const truncFrac = frac.slice(0, 6).replace(/0+$/, "");
    const val = truncFrac ? `${whole}.${truncFrac}` : whole;
    setInitialBuy(val || "0");
  };

  const feeRouteSummary =
    feeRoute === "holders"
      ? "Pays holders"
      : feeRoute === "you"
      ? "Pays you"
      : feeRoute === "split"
      ? `Split (${splits.length} wallets)`
      : "Custom wallet";

  const recipientPct = +(feePct * 0.6).toFixed(2);
  const protocolPct = +(feePct * 0.4).toFixed(2);

  const handleLaunch = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatusMsg(null);

    if (LAUNCHES_PAUSED) {
      setError(LAUNCHES_PAUSED_MESSAGE);
      return;
    }

    if (!isConnected || !walletClient || !address) {
      setShowConnectModal(true);
      return;
    }
    if (!name.trim() || !symbol.trim()) {
      setError("Enter a token name and symbol.");
      return;
    }
    if (supplyNum < 1_000_000_000 || supplyNum > 1_000_000_000_000_000) {
      setError("Supply must be between 1,000,000,000 (1B) and 1,000,000,000,000,000 (1Q).");
      return;
    }
    if (!isDeployed || !deployment || !selectedAnchorObj) {
      setError("Factory contract is not deployed on this network.");
      return;
    }

    // Build fee recipients & shares
    let feeMode = 1; // 0=wallet, 1=holders/burn, 2=split
    let feeRecipients: Address[] = [address];
    let feeSharesBps: number[] = [10000];

    if (feeRoute === "you") {
      feeMode = 0;
      feeRecipients = [address];
      feeSharesBps = [10000];
    } else if (feeRoute === "holders") {
      feeMode = 1;
      feeRecipients = [address];
      feeSharesBps = [10000];
    } else if (feeRoute === "other") {
      if (!isAddress(otherWallet.trim())) {
        setError("Enter a valid 0x recipient wallet address.");
        return;
      }
      feeMode = 0;
      feeRecipients = [otherWallet.trim() as Address];
      feeSharesBps = [10000];
    } else if (feeRoute === "split") {
      feeMode = 2;
      let totalPct = 0;
      const recips: Address[] = [];
      const shares: number[] = [];
      for (const s of splits) {
        if (!isAddress(s.addr.trim())) {
          setError("Every split recipient must be a valid 0x address.");
          return;
        }
        const p = Number(s.pct);
        if (!p || p <= 0) {
          setError("Every split share must be greater than 0%.");
          return;
        }
        totalPct += p;
        recips.push(s.addr.trim() as Address);
        shares.push(Math.round(p * 100));
      }
      if (Math.abs(totalPct - 100) > 0.01) {
        setError(`Split percentages must sum to 100% (currently ${totalPct}%).`);
        return;
      }
      const bpsSum = shares.reduce((a, b) => a + b, 0);
      shares[shares.length - 1] += 10000 - bpsSum;
      feeRecipients = recips;
      feeSharesBps = shares;
    }

    const socialsObj: Record<string, string> = {};
    if (website.trim()) socialsObj.website = website.trim();
    if (twitter.trim()) socialsObj.twitter = twitter.trim();
    if (telegram.trim()) socialsObj.telegram = telegram.trim();
    if (discord.trim()) socialsObj.discord = discord.trim();
    const socialsStr = Object.keys(socialsObj).length > 0 ? JSON.stringify(socialsObj) : "";

    setSubmitting(true);
    try {
      if (chainId !== selectedChainId) {
        setStatusMsg(`Switching wallet to ${activeChain.name}...`);
        await switchChain(selectedChainId);
      }

      let buyAmtWei = firstBuyNum > 0 ? parseUnits(String(initialBuy), anchorDecimals) : 0n;
      // Pool creation + first buy happen atomically in the same tx (zero front-run risk),
      // while V3 tickSpacing=200 shifts the starting tick by ~2-4% vs the UI preview estimate.
      const minOutWei = 0n;

      if (buyAmtWei > 0n) {
        if (selectedAnchorObj.address.toLowerCase() === WETH_ADDR) {
          const [wethBal, nativeBal] = await Promise.all([
            publicClient.readContract({
              address: selectedAnchorObj.address,
              abi: WETH_ABI,
              functionName: "balanceOf",
              args: [address],
            }),
            publicClient.getBalance({ address }),
          ]);
          const totalEthBal = wethBal + nativeBal;
          if (buyAmtWei > totalEthBal) {
            throw new Error(`Insufficient ETH balance (wallet has ${Number(formatUnits(totalEthBal, 18)).toFixed(5)} ETH).`);
          }
          if (wethBal < buyAmtWei) {
            const wrapNeeded = buyAmtWei - wethBal;
            setStatusMsg(`Wrapping ${Number(formatUnits(wrapNeeded, 18)).toFixed(5)} native ETH → WETH...`);
            const wrapHash = await walletClient.writeContract({
              address: selectedAnchorObj.address,
              abi: WETH_ABI,
              functionName: "deposit",
              value: wrapNeeded,
              chain: walletClient.chain,
              account: walletClient.account!,
            });
            await publicClient.waitForTransactionReceipt({ hash: wrapHash });
          }
        } else {
          const liveBal = await publicClient.readContract({
            address: selectedAnchorObj.address,
            abi: ANCHOR_TOKEN_ABI,
            functionName: "balanceOf",
            args: [address],
          });
          if (buyAmtWei > liveBal) {
            if (liveBal > 0n && buyAmtWei - liveBal <= liveBal / 500n) {
              buyAmtWei = liveBal;
            } else {
              throw new Error(
                `Insufficient ${pairTicker} balance (wallet has ${Number(formatUnits(liveBal, anchorDecimals)).toFixed(6).replace(/\.?0+$/, "")} ${pairTicker}).`
              );
            }
          }
        }
        const allowance = await publicClient.readContract({
          address: selectedAnchorObj.address,
          abi: ANCHOR_TOKEN_ABI,
          functionName: "allowance",
          args: [address, deployment.deepFactory],
        });
        if (allowance < buyAmtWei) {
          setStatusMsg(`Approving ${initialBuy} ${pairTicker}...`);
          const appHash = await walletClient.writeContract({
            address: selectedAnchorObj.address,
            abi: ANCHOR_TOKEN_ABI,
            functionName: "approve",
            args: [deployment.deepFactory, buyAmtWei],
            chain: walletClient.chain,
            account: walletClient.account!,
          });
          await publicClient.waitForTransactionReceipt({ hash: appHash });
        }
      }

      const totalSupplyWei = BigInt(Math.floor(supplyNum)) * 10n ** 18n;
      const safeImageURI = imageURI.trim();
      if (safeImageURI.length > 2400) {
        setError("Image data is too large for on-chain storage. Please re-upload the image or use an https:// image URL.");
        setSubmitting(false);
        return;
      }

      const launchArgs = [
        {
          name: name.trim(),
          symbol: symbol.trim().toUpperCase(),
          imageURI: safeImageURI,
          description: description.trim(),
          socials: socialsStr,
          anchorToken: selectedAnchorObj.address,
          totalSupply: totalSupplyWei,
          tradeFeeBps: feePct * 100,
          feeMode,
          feeRecipients,
          feeSharesBps,
          antiSnipe,
          initialAnchorIn: buyAmtWei,
          minFirstBuyOut: minOutWei,
        },
      ] as const;

      setStatusMsg(`Estimating gas for $${symbol.toUpperCase()}...`);
      const estGas = await publicClient.estimateContractGas({
        address: deployment.deepFactory,
        abi: DEEP_FACTORY_ABI,
        functionName: "launchWith",
        args: launchArgs,
        account: address,
      });
      const gasWithBuffer = (estGas * 120n) / 100n;

      setStatusMsg(`Launching $${symbol.toUpperCase()} on ${activeChain.name}...`);
      const launchHash = await walletClient.writeContract({
        address: deployment.deepFactory,
        abi: DEEP_FACTORY_ABI,
        functionName: "launchWith",
        args: launchArgs,
        gas: gasWithBuffer,
        chain: walletClient.chain,
        account: walletClient.account!,
      });

      const receipt = await publicClient.waitForTransactionReceipt({ hash: launchHash });
      if (receipt.status === "reverted") {
        throw new Error(`Launch transaction reverted on-chain (${launchHash.slice(0, 10)}…). Please try again.`);
      }
      let newTokenAddr: string | null = null;
      for (const log of receipt.logs) {
        try {
          const parsed = decodeEventLog({
            abi: DEEP_FACTORY_ABI,
            data: log.data,
            topics: log.topics,
          });
          if (parsed.eventName === "TokenLaunched") {
            newTokenAddr = (parsed.args as any).token;
            break;
          }
        } catch {}
      }

      if (newTokenAddr) {
        // Auto-verify child DeepToken source code on Ink Blockscout in the background
        fetch("/api/verify-token", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ address: newTokenAddr }),
          keepalive: true,
        }).catch(() => {});
      }

      await refresh();
      if (newTokenAddr) {
        navigate(`/tokens/${newTokenAddr}`);
      } else {
        navigate("/tokens");
      }
    } catch (e: any) {
      setStatusMsg(null);
      setError(e?.shortMessage || e?.message || "Launch transaction failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main onPaste={handlePaste} className="w-full max-w-6xl mx-auto px-4 sm:px-6 pt-8 pb-12 space-y-8">
      {/* Editorial Header */}
      <header className="space-y-2 max-w-2xl">
        <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
          <img src="/logos/ink.svg" alt="Ink" className="w-3.5 h-3.5 rounded-full" />
          MERIDIAN Launch Studio · {activeChain.name} Mainnet
        </div>
        <h1 className="font-serif text-4xl sm:text-5xl text-[#0B0D12] leading-tight">
          Launch a <em className="italic text-[#059669]">token</em>
        </h1>
        <p className="text-sm text-[#525866]">
          One transaction creates the token and seeds its xStock-anchored pool with the whole supply, locked for good.
        </p>
      </header>

      {LAUNCHES_PAUSED && (
        <div className="rounded-2xl bg-amber-50/90 border border-amber-200 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="mt-1 w-2 h-2 rounded-full bg-amber-500 animate-pulse shrink-0" />
            <div className="space-y-0.5">
              <div className="text-sm font-semibold text-amber-950">
                Launches paused — Testing phase
              </div>
              <p className="text-xs text-amber-800 leading-relaxed">
                {LAUNCHES_PAUSED_MESSAGE}
              </p>
            </div>
          </div>
          <span className="inline-flex items-center px-3 py-1 rounded-full bg-amber-100 border border-amber-300/70 text-[11px] font-mono font-semibold text-amber-900 self-start sm:self-center shrink-0">
            SOON
          </span>
        </div>
      )}

      <form onSubmit={handleLaunch} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 5-Step Montra Flow */}
        <div className="lg:col-span-8 space-y-5">
          {/* STEP 1: IDENTITY */}
          <section className="swiss-card rounded-3xl p-6 sm:p-7 space-y-5">
            <div className="flex items-center gap-3">
              <span className="w-7 h-7 rounded-full bg-[#0B0D12] text-white text-xs font-mono font-bold inline-flex items-center justify-center">
                1
              </span>
              <h2 className="font-serif text-2xl text-[#0B0D12]">Identity</h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-[#374151]">Name</label>
                  <span className="text-[11px] font-mono text-[#8A909E]">{name.length}/48</span>
                </div>
                <input
                  type="text"
                  required
                  maxLength={48}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Meridian AI"
                  className="w-full h-11 px-3.5 rounded-xl bg-[#F8F9FA] border border-[#E2E4EA] text-sm text-[#0B0D12] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#0B0D12] focus:bg-white transition"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-[#374151]">Symbol</label>
                  <span className="text-[11px] font-mono text-[#8A909E]">{symbol.length}/16</span>
                </div>
                <input
                  type="text"
                  required
                  maxLength={16}
                  value={symbol}
                  onChange={(e) => setSymbol(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
                  placeholder="MERIDIANAI"
                  className="w-full h-11 px-3.5 rounded-xl bg-[#F8F9FA] border border-[#E2E4EA] text-sm font-mono text-[#0B0D12] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#0B0D12] focus:bg-white transition"
                />
              </div>
            </div>

            {/* Image Drag & Drop / Upload / Paste */}
            <div>
              <label className="block text-xs font-semibold text-[#374151] mb-1.5">Token image</label>
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const f = e.dataTransfer.files?.[0];
                  if (f) handleFile(f);
                }}
                className="rounded-2xl border border-dashed border-[#D1D5DB] hover:border-[#0B0D12] bg-[#F8F9FA] p-4 flex flex-col sm:flex-row items-center gap-4 transition"
              >
                <div className="w-16 h-16 rounded-2xl bg-white border border-[#E6E7EC] flex items-center justify-center overflow-hidden shrink-0">
                  {imageURI ? (
                    <img src={imageURI} alt="Preview" className="w-full h-full object-cover" />
                  ) : (
                    <Upload className="w-5 h-5 text-[#8A909E]" />
                  )}
                </div>
                <div className="flex-1 text-center sm:text-left">
                  <div className="text-xs font-semibold text-[#0B0D12]">Image</div>
                  <div className="text-[11px] text-[#6B7280] mt-0.5">
                    PNG, JPEG, WebP or GIF, up to 2 MB. Square looks best.
                  </div>
                  <div className="mt-2.5 flex flex-wrap items-center justify-center sm:justify-start gap-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleFile(e.target.files?.[0] ?? null)}
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="px-3.5 py-1.5 rounded-full bg-white border border-[#E2E4EA] hover:border-[#0B0D12] text-xs font-semibold text-[#0B0D12] transition"
                    >
                      {imageUploading ? "Processing..." : "Choose image"}
                    </button>
                    <span className="text-[11px] text-[#8A909E]">or drop or paste it here</span>
                    {imageURI && (
                      <button
                        type="button"
                        onClick={() => setImageURI("")}
                        className="inline-flex items-center gap-1 text-[11px] text-red-600 hover:underline ml-1"
                      >
                        <X className="w-3 h-3" /> Clear
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Description */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-semibold text-[#374151]">Description</label>
                <span className="text-[11px] font-mono text-[#8A909E]">{description.length}/600</span>
              </div>
              <textarea
                rows={3}
                maxLength={600}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What is this, and why should anyone hold it?"
                className="w-full p-3.5 rounded-xl bg-[#F8F9FA] border border-[#E2E4EA] text-sm text-[#0B0D12] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#0B0D12] focus:bg-white transition resize-none"
              />
              <p className="text-[11px] text-[#8A909E] mt-1">A sentence or two. Links go in their own fields below.</p>
            </div>

            {/* Links (optional) */}
            <div className="space-y-2.5">
              <div className="text-xs font-semibold text-[#374151]">Links (optional)</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  ["Website", website, setWebsite],
                  ["Twitter / X", twitter, setTwitter],
                  ["Telegram", telegram, setTelegram],
                  ["Discord", discord, setDiscord],
                ].map(([label, val, setter]) => (
                  <div key={label as string}>
                    <label className="block text-[11px] font-medium text-[#6B7280] mb-1">{label as string}</label>
                    <input
                      type="url"
                      value={val as string}
                      onChange={(e) => (setter as (v: string) => void)(e.target.value)}
                      placeholder="https://"
                      className="w-full h-9 px-3 rounded-xl bg-[#F8F9FA] border border-[#E2E4EA] text-xs text-[#0B0D12] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#0B0D12] focus:bg-white transition"
                    />
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-[#8A909E]">Kept on the token and shown on its market page.</p>
            </div>
          </section>

          {/* STEP 2: THE MARKET */}
          <section className="swiss-card rounded-3xl p-6 sm:p-7 space-y-5">
            <div className="flex items-center gap-3">
              <span className="w-7 h-7 rounded-full bg-[#0B0D12] text-white text-xs font-mono font-bold inline-flex items-center justify-center">
                2
              </span>
              <h2 className="font-serif text-2xl text-[#0B0D12]">The market</h2>
            </div>

            {/* Recommended Anchors */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#374151]">Paired with</span>
                <span className="text-[11px] font-semibold text-emerald-700">Recommended</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {RECOMMENDED_ANCHORS.map((rec) => {
                  const active = anchorSymbol === rec.symbol;
                  const meta = anchors.find((a) => a.symbol === rec.symbol);
                  return (
                    <button
                      key={rec.symbol}
                      type="button"
                      onClick={() => setAnchorSymbol(rec.symbol)}
                      className={`p-3.5 rounded-2xl border text-left transition ${
                        active
                          ? "bg-emerald-50/70 border-emerald-400 ring-1 ring-emerald-400"
                          : "bg-[#F8F9FA] border-[#E6E7EC] hover:border-[#C7CBD4]"
                      }`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <StockBadge symbol={rec.symbol} size="sm" />
                        <span className="text-[11px] font-mono text-[#6B7280]">
                          {meta ? formatUsd(meta.priceUsd) : ""}
                        </span>
                      </div>
                      <div className="text-xs font-bold text-[#0B0D12]">{getPairTicker(rec.symbol)}</div>
                      <div className="text-[11px] text-[#6B7280] mt-0.5 leading-snug">{rec.note}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* All 46 Official Ink Pairs with Category Tabs */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1 p-1 rounded-full bg-[#F3F4F6]">
                  {(
                    [
                      ["all", `All ${anchors.length}`],
                      ["stock", `xStocks ${stockCount}`],
                      ["crypto", "Crypto"],
                    ] as const
                  ).map(([k, lbl]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setMarketTab(k)}
                      className={`px-3 py-1 rounded-full text-[11px] font-semibold transition ${
                        marketTab === k ? "bg-[#0B0D12] text-white" : "text-[#525866] hover:text-[#0B0D12]"
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
                <div className="relative w-52">
                  <Search className="w-3.5 h-3.5 text-[#8A909E] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={stockSearch}
                    onChange={(e) => setStockSearch(e.target.value)}
                    placeholder="Search symbol or address"
                    className="w-full h-8 pl-8 pr-3 rounded-full bg-[#F8F9FA] border border-[#E2E4EA] text-[11px] text-[#0B0D12] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#0B0D12]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-64 overflow-y-auto pr-1">
                {filteredAnchors.map((a) => {
                  const active = a.symbol === anchorSymbol;
                  const tick = a.xSymbol ?? getPairTicker(a.symbol);
                  return (
                    <button
                      key={a.symbol}
                      type="button"
                      onClick={() => setAnchorSymbol(a.symbol)}
                      className={`flex items-center justify-between px-3 py-2 rounded-xl border text-left transition ${
                        active
                          ? "bg-emerald-50 border-emerald-400 text-emerald-950"
                          : "bg-[#F8F9FA] border-[#E6E7EC] hover:border-[#C7CBD4]"
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <StockBadge symbol={a.symbol} size="xs" />
                        <span className="truncate">
                          <span className="block text-xs font-bold text-[#0B0D12] leading-tight">{tick}</span>
                          <span className="block text-[10px] text-[#6B7280] truncate">{a.name.replace(" xStock", "")}</span>
                        </span>
                      </span>
                      <span className="text-[11px] font-mono text-[#525866] shrink-0">
                        ${a.priceUsd >= 10 ? Math.round(a.priceUsd).toLocaleString() : a.priceUsd}
                      </span>
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-[#8A909E]">
                What people buy it with. Fees and holder rewards are paid directly in {pairTicker}.
              </p>
            </div>

            {/* Supply */}
            <div className="pt-3 border-t border-[#F0F1F4] space-y-2.5">
              <label className="block text-xs font-semibold text-[#374151]">Supply</label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={supplyInput}
                  onChange={(e) => handleSupplyChange(e.target.value)}
                  placeholder="1,000,000,000"
                  className="flex-1 h-11 px-3.5 rounded-xl bg-[#F8F9FA] border border-[#E2E4EA] text-sm font-mono text-[#0B0D12] focus:outline-none focus:border-[#0B0D12] focus:bg-white transition"
                />
                <div className="inline-flex items-center gap-1.5">
                  {SUPPLY_PRESETS.map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => selectSupplyPreset(p.value)}
                      className={`h-11 px-3.5 rounded-xl text-xs font-mono font-semibold border transition ${
                        supplyNum === p.value
                          ? "bg-[#0B0D12] text-white border-[#0B0D12]"
                          : "bg-white border-[#E2E4EA] text-[#374151] hover:border-[#0B0D12]"
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>
              <p className="text-[11px] text-[#8A909E]">Whole coins, one billion (1B) to one quadrillion (1Q).</p>
            </div>
          </section>

          {/* STEP 3: FEES */}
          <section className="swiss-card rounded-3xl p-6 sm:p-7 space-y-5">
            <div className="flex items-center gap-3">
              <span className="w-7 h-7 rounded-full bg-[#0B0D12] text-white text-xs font-mono font-bold inline-flex items-center justify-center">
                3
              </span>
              <h2 className="font-serif text-2xl text-[#0B0D12]">Fees</h2>
            </div>

            <div className="space-y-2.5">
              <label className="block text-xs font-semibold text-[#374151]">Who earns them</label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {(
                  [
                    ["holders", "Holders & Burn", "Deflationary token burns + xStock rewards on every cycle"],
                    ["you", "You", "Your connected wallet, claimable anytime via Cycle Fees"],
                    ["split", "Split", "Two to four recipients with custom percentage split"],
                    ["other", "Another wallet", "A team wallet, DAO treasury, or multisig"],
                  ] as const
                ).map(([key, title, desc]) => {
                  const active = feeRoute === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setFeeRoute(key)}
                      className={`p-3.5 rounded-2xl border text-left transition ${
                        active
                          ? "bg-emerald-50/70 border-emerald-400 ring-1 ring-emerald-400"
                          : "bg-[#F8F9FA] border-[#E6E7EC] hover:border-[#C7CBD4]"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-[#0B0D12]">{title}</span>
                        {active && <Check className="w-3.5 h-3.5 text-emerald-600" />}
                      </div>
                      <div className="text-[11px] text-[#6B7280] mt-1">{desc}</div>
                    </button>
                  );
                })}
              </div>

              {feeRoute === "other" && (
                <div className="pt-2">
                  <label className="block text-[11px] font-semibold text-[#374151] mb-1">Recipient wallet (0x...)</label>
                  <input
                    type="text"
                    value={otherWallet}
                    onChange={(e) => setOtherWallet(e.target.value)}
                    placeholder="0x..."
                    className="w-full h-10 px-3.5 rounded-xl bg-[#F8F9FA] border border-[#E2E4EA] text-xs font-mono text-[#0B0D12] focus:outline-none focus:border-[#0B0D12] focus:bg-white"
                  />
                </div>
              )}

              {feeRoute === "split" && (
                <div className="pt-2 space-y-2">
                  {splits.map((s, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={s.addr}
                        onChange={(e) =>
                          setSplits((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, addr: e.target.value } : row))
                          )
                        }
                        placeholder={`Recipient ${idx + 1} (0x...)`}
                        className="flex-1 h-9 px-3 rounded-xl bg-[#F8F9FA] border border-[#E2E4EA] text-xs font-mono text-[#0B0D12]"
                      />
                      <div className="relative w-20">
                        <input
                          type="number"
                          min="1"
                          max="99"
                          value={s.pct}
                          onChange={(e) =>
                            setSplits((prev) =>
                              prev.map((row, i) => (i === idx ? { ...row, pct: e.target.value } : row))
                            )
                          }
                          className="w-full h-9 pl-2.5 pr-6 rounded-xl bg-[#F8F9FA] border border-[#E2E4EA] text-xs font-mono text-[#0B0D12]"
                        />
                        <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-[#6B7280]">%</span>
                      </div>
                      {splits.length > 2 && (
                        <button
                          type="button"
                          onClick={() => setSplits((prev) => prev.filter((_, i) => i !== idx))}
                          className="p-2 rounded-lg text-[#8A909E] hover:text-red-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                  {splits.length < 4 && (
                    <button
                      type="button"
                      onClick={() => setSplits((prev) => [...prev, { addr: "", pct: "0" }])}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add recipient (max 4)
                    </button>
                  )}
                </div>
              )}

              <p className="text-[11px] text-[#8A909E]">
                Locked for good: this fee route can never change and the fee can never be raised or lowered after deploy.
              </p>
            </div>

            {/* Fee per trade */}
            <div className="space-y-2.5 pt-2 border-t border-[#F0F1F4]">
              <label className="block text-xs font-semibold text-[#374151]">Fee per trade</label>
              <div className="grid grid-cols-5 gap-2">
                {FEE_TIERS.map((tier) => (
                  <button
                    key={tier}
                    type="button"
                    onClick={() => setFeePct(tier)}
                    className={`py-2.5 rounded-xl text-xs font-mono font-bold border transition ${
                      feePct === tier
                        ? "bg-[#0B0D12] text-white border-[#0B0D12]"
                        : "bg-white border-[#E2E4EA] text-[#374151] hover:border-[#0B0D12]"
                    }`}
                  >
                    {tier}%
                  </button>
                ))}
              </div>
              <dl className="rounded-2xl bg-[#F8F9FA] border border-[#ECEEF2] p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <dt className="text-[#6B7280] text-[11px]">Each trade</dt>
                  <dd className="font-semibold text-[#0B0D12] mt-0.5">
                    {recipientPct}% to {feeRoute === "holders" ? "holders/burn" : "recipients"}, {protocolPct}% to MERIDIAN
                  </dd>
                </div>
                <div>
                  <dt className="text-[#6B7280] text-[11px]">Liquidity</dt>
                  <dd className="font-semibold text-[#0B0D12] mt-0.5">
                    100% of supply seeded &amp; locked for good
                  </dd>
                </div>
              </dl>
            </div>
          </section>

          {/* STEP 4: ANTI-SNIPE */}
          <section className="swiss-card rounded-3xl p-6 sm:p-7 space-y-3">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="w-7 h-7 rounded-full bg-[#0B0D12] text-white text-xs font-mono font-bold inline-flex items-center justify-center">
                  4
                </span>
                <div>
                  <h2 className="font-serif text-2xl text-[#0B0D12] leading-tight">Anti-snipe</h2>
                  <span className="text-[11px] font-medium text-[#8A909E]">Optional</span>
                </div>
              </div>

              <div className="inline-flex p-1 rounded-full bg-[#F3F4F6]">
                <button
                  type="button"
                  onClick={() => setAntiSnipe(false)}
                  className={`px-4 py-1.5 rounded-full text-xs font-semibold transition ${
                    !antiSnipe ? "bg-white text-[#0B0D12] shadow-2xs" : "text-[#6B7280]"
                  }`}
                >
                  Off
                </button>
                <button
                  type="button"
                  onClick={() => setAntiSnipe(true)}
                  className={`px-4 py-1.5 rounded-full text-xs font-semibold transition ${
                    antiSnipe ? "bg-violet-600 text-white shadow-2xs" : "text-[#6B7280]"
                  }`}
                >
                  On
                </button>
              </div>
            </div>

            <p className="text-xs text-[#525866] leading-relaxed">
              Charge buys more just after launch: buys start at <strong className="text-[#0B0D12]">25%</strong> and
              decay linearly down to your <strong className="text-[#0B0D12]">{feePct}%</strong> trade fee over the
              first 60 seconds. Sales never pay it, and neither does your first buy.
            </p>
          </section>

          {/* STEP 5: FIRST BUY */}
          <section className="swiss-card rounded-3xl p-6 sm:p-7 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <span className="w-7 h-7 rounded-full bg-[#0B0D12] text-white text-xs font-mono font-bold inline-flex items-center justify-center">
                  5
                </span>
                <div>
                  <h2 className="font-serif text-2xl text-[#0B0D12] leading-tight">First buy</h2>
                  <span className="text-[11px] font-medium text-[#8A909E]">Optional</span>
                </div>
              </div>

              {selectedAnchorObj?.address && (
                <a
                  href={`https://explorer.inkonchain.com/token/${selectedAnchorObj.address}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
                >
                  {pairTicker} Contract <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>

            <div className="rounded-2xl bg-[#F8F9FA] border border-[#E6E7EC] p-4 space-y-2.5">
              <div className="flex items-center justify-between text-[11px] text-[#6B7280]">
                <span>Amount ({pairTicker})</span>
                {isConnected && (
                  <span className="font-mono">
                    Balance: <strong className="text-[#0B0D12]">{anchorBalance.toFixed(4)} {pairTicker}</strong>
                  </span>
                )}
              </div>
              <input
                type="number"
                min="0"
                step="any"
                value={initialBuy}
                onChange={(e) => setInitialBuy(e.target.value)}
                placeholder="0"
                className="w-full bg-transparent text-2xl font-bold font-mono text-[#0B0D12] focus:outline-none"
              />
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  {[
                    ["25%", 0.25],
                    ["50%", 0.5],
                    ["MAX", 1],
                  ].map(([lbl, pct]) => (
                    <button
                      key={lbl as string}
                      type="button"
                      onClick={() => setBuyPct(pct as number)}
                      className="px-2.5 py-0.5 rounded-md bg-white border border-[#E2E4EA] hover:border-[#0B0D12] text-[10px] font-semibold text-[#374151] transition"
                    >
                      {lbl as string}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1 text-[10px] text-[#6B7280]">
                  <span>Slippage:</span>
                  {[0.5, 1, 3].map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setSlippagePct(s)}
                      className={`px-1.5 py-0.5 rounded font-mono font-semibold ${
                        slippagePct === s ? "bg-[#0B0D12] text-white" : "hover:bg-black/5"
                      }`}
                    >
                      {s}%
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <p className="text-xs text-[#525866] leading-relaxed">
              The whole supply starts in the pool, so this is how you start with some. It lands in the launch
              transaction itself — no bot gets in first — and reverts below the estimate less your slippage.
            </p>
          </section>
        </div>

        {/* Sticky Right Montra-Style Preview */}
        <aside aria-label="Preview" className="lg:col-span-4 lg:sticky lg:top-24 space-y-4">
          <div className="swiss-card rounded-3xl p-6 space-y-5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">Preview</div>

            <div className="flex items-center gap-3.5">
              <TokenAvatar symbol={symbol || "MERIDIAN"} imageURI={imageURI} size="lg" />
              <div className="min-w-0">
                <div className="text-base font-bold text-[#0B0D12] truncate">{name || "Your token"}</div>
                <div className="text-xs font-mono text-[#6B7280]">${symbol || "SYMBOL"}</div>
                <div className="text-xs font-semibold text-[#0B0D12] mt-1">
                  {formatUsd(openingMarketCapUsd)}{" "}
                  <span className="font-normal text-[#6B7280]">opening market cap</span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <span className="px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 font-semibold text-emerald-800">
                {feeRouteSummary}
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F8F9FA] border border-[#E6E7EC] font-medium text-[#374151]">
                Paired with <StockBadge symbol={anchorSymbol} size="xs" /> {pairTicker}
              </span>
            </div>

            <dl className="divide-y divide-[#F0F1F4] text-xs">
              <div className="py-2.5 flex items-center justify-between">
                <dt className="text-[#6B7280]">Opening price</dt>
                <dd className="font-mono font-semibold text-[#0B0D12]">
                  ${openingPriceUsd < 0.0001 ? openingPriceUsd.toExponential(2) : openingPriceUsd.toFixed(6)}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <dt className="text-[#6B7280]">Trading fee</dt>
                <dd className="font-mono font-semibold text-[#0B0D12]">{feePct}%</dd>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <dt className="text-[#6B7280]">Anti-snipe</dt>
                <dd className={`font-semibold ${antiSnipe ? "text-violet-700" : "text-[#6B7280]"}`}>
                  {antiSnipe ? "On · 25%→" + feePct + "% (60s)" : "Off"}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <dt className="text-[#6B7280]">You get</dt>
                <dd className="font-mono font-semibold text-[#0B0D12]">
                  {estimatedFirstBuyTokens > 0
                    ? `~${formatCompact(estimatedFirstBuyTokens)} ${symbol || "TOKEN"}`
                    : "No first buy"}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <dt className="text-[#6B7280]">Supply</dt>
                <dd className="font-mono font-semibold text-[#0B0D12]">{formatCompact(supplyNum)}</dd>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <dt className="text-[#6B7280]">You send</dt>
                <dd className="font-mono font-bold text-[#0B0D12]">
                  {firstBuyNum > 0 ? `${initialBuy} ${pairTicker}` : `0 ${pairTicker}`}
                </dd>
              </div>
            </dl>

            {LAUNCHES_PAUSED ? (
              <button
                type="button"
                disabled
                className="w-full py-3.5 rounded-full text-xs font-semibold bg-[#E6E7EC] text-[#6B7280] cursor-not-allowed flex items-center justify-center gap-2"
              >
                Launches paused · Coming soon
              </button>
            ) : isConnected ? (
              <button
                type="submit"
                disabled={submitting}
                className="w-full swiss-btn-primary py-3.5 rounded-full text-xs font-semibold disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                {submitting ? "Launching on Ink..." : `Launch $${symbol || "TOKEN"} on Ink`}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowConnectModal(true)}
                className="w-full swiss-btn-primary py-3.5 rounded-full text-xs font-semibold"
              >
                Connect wallet
              </button>
            )}

            {statusMsg && (
              <div className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">
                {statusMsg}
              </div>
            )}
            {error && (
              <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2 break-words">
                {error}
              </div>
            )}

            <div className="flex items-start gap-2 text-[11px] text-[#6B7280] pt-1">
              <Shield className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
              <span>Free to launch · plain ERC-20, no owner, mint, tax or pause.</span>
            </div>
          </div>
        </aside>
      </form>
    </main>
  );
}
