import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Plus,
  Droplets,
  ExternalLink,
  Loader2,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Layers,
  Trash2,
  Coins,
  Search,
  X,
  ChevronDown,
} from "lucide-react";
import { formatUnits, isAddress, parseUnits, type Address } from "viem";
import { useLaunchpadData } from "../hooks/useLaunchpadData";
import { useWallet } from "../context/WalletContext";
import { useLanguage } from "../context/LanguageContext";
import { ANCHOR_TOKEN_ABI } from "../config/abis";
import { getAnchorDecimals, getStockMeta } from "../config/stocks";
import { StockBadge, TokenAvatar, shortAddr } from "../components/Brand";
import { getChainById } from "../config/chains";

const UNISWAP_V3_FACTORY = "0x640887A9ba3A9C53Ed27D0F7e8246A4F933f3424" as Address;
const POSITION_MANAGER = "0xC0836E5B058BBE22ae2266e1AC488A1A0fD8DCE8" as Address;
const WETH_ADDR = "0x4200000000000000000000000000000000000006" as Address;
const MRDN_ADDR = "0xe7d95AF2A587407fCEfc732c8755c3A693bf37E6" as Address;
const ZERO_ADDR = "0x0000000000000000000000000000000000000000" as Address;
const MAX_UINT128 = (1n << 128n) - 1n;
const MAX_UINT256 = (1n << 256n) - 1n;

const FEE_TIERS = [
  { fee: 500, label: "0.05%", spacing: 10, minTick: -887270, maxTick: 887270, descEn: "Stable / bluechip", descZh: "稳定币 / 主流" },
  { fee: 3000, label: "0.3%", spacing: 60, minTick: -887220, maxTick: 887220, descEn: "Standard pairs", descZh: "标准交易对" },
  { fee: 10000, label: "1%", spacing: 200, minTick: -887200, maxTick: 887200, descEn: "MERIDIAN launches", descZh: "MERIDIAN 发射池" },
] as const;

const V3_FACTORY_ABI = [
  {
    type: "function",
    name: "getPool",
    stateMutability: "view",
    inputs: [
      { name: "tokenA", type: "address" },
      { name: "tokenB", type: "address" },
      { name: "fee", type: "uint24" },
    ],
    outputs: [{ name: "pool", type: "address" }],
  },
] as const;

const V3_POOL_ABI = [
  {
    type: "function",
    name: "slot0",
    stateMutability: "view",
    inputs: [],
    outputs: [
      { name: "sqrtPriceX96", type: "uint160" },
      { name: "tick", type: "int24" },
      { name: "observationIndex", type: "uint16" },
      { name: "observationCardinality", type: "uint16" },
      { name: "observationCardinalityNext", type: "uint16" },
      { name: "feeProtocol", type: "uint8" },
      { name: "unlocked", type: "bool" },
    ],
  },
  {
    type: "function",
    name: "liquidity",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "uint128" }],
  },
] as const;

const NFPM_ABI = [
  {
    type: "function",
    name: "createAndInitializePoolIfNecessary",
    stateMutability: "payable",
    inputs: [
      { name: "token0", type: "address" },
      { name: "token1", type: "address" },
      { name: "fee", type: "uint24" },
      { name: "sqrtPriceX96", type: "uint160" },
    ],
    outputs: [{ name: "pool", type: "address" }],
  },
  {
    type: "function",
    name: "mint",
    stateMutability: "payable",
    inputs: [
      {
        name: "params",
        type: "tuple",
        components: [
          { name: "token0", type: "address" },
          { name: "token1", type: "address" },
          { name: "fee", type: "uint24" },
          { name: "tickLower", type: "int24" },
          { name: "tickUpper", type: "int24" },
          { name: "amount0Desired", type: "uint256" },
          { name: "amount1Desired", type: "uint256" },
          { name: "amount0Min", type: "uint256" },
          { name: "amount1Min", type: "uint256" },
          { name: "recipient", type: "address" },
          { name: "deadline", type: "uint256" },
        ],
      },
    ],
    outputs: [
      { name: "tokenId", type: "uint256" },
      { name: "liquidity", type: "uint128" },
      { name: "amount0", type: "uint256" },
      { name: "amount1", type: "uint256" },
    ],
  },
  {
    type: "function",
    name: "balanceOf",
    stateMutability: "view",
    inputs: [{ name: "owner", type: "address" }],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "tokenOfOwnerByIndex",
    stateMutability: "view",
    inputs: [
      { name: "owner", type: "address" },
      { name: "index", type: "uint256" },
    ],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "positions",
    stateMutability: "view",
    inputs: [{ name: "tokenId", type: "uint256" }],
    outputs: [
      { name: "nonce", type: "uint96" },
      { name: "operator", type: "address" },
      { name: "token0", type: "address" },
      { name: "token1", type: "address" },
      { name: "fee", type: "uint24" },
      { name: "tickLower", type: "int24" },
      { name: "tickUpper", type: "int24" },
      { name: "liquidity", type: "uint128" },
      { name: "feeGrowthInside0LastX128", type: "uint256" },
      { name: "feeGrowthInside1LastX128", type: "uint256" },
      { name: "tokensOwed0", type: "uint128" },
      { name: "tokensOwed1", type: "uint128" },
    ],
  },
  {
    type: "function",
    name: "collect",
    stateMutability: "payable",
    inputs: [
      {
        name: "params",
        type: "tuple",
        components: [
          { name: "tokenId", type: "uint256" },
          { name: "recipient", type: "address" },
          { name: "amount0Max", type: "uint128" },
          { name: "amount1Max", type: "uint128" },
        ],
      },
    ],
    outputs: [
      { name: "amount0", type: "uint256" },
      { name: "amount1", type: "uint256" },
    ],
  },
  {
    type: "function",
    name: "decreaseLiquidity",
    stateMutability: "payable",
    inputs: [
      {
        name: "params",
        type: "tuple",
        components: [
          { name: "tokenId", type: "uint256" },
          { name: "liquidity", type: "uint128" },
          { name: "amount0Min", type: "uint256" },
          { name: "amount1Min", type: "uint256" },
          { name: "deadline", type: "uint256" },
        ],
      },
    ],
    outputs: [
      { name: "amount0", type: "uint256" },
      { name: "amount1", type: "uint256" },
    ],
  },
] as const;

interface PoolToken {
  address: Address;
  symbol: string;
  displaySymbol: string;
  name: string;
  decimals: number;
  category: "stock" | "crypto" | "launchpad";
  isNativeEth?: boolean;
  imageURI?: string;
}

interface LpPosition {
  tokenId: bigint;
  token0: Address;
  token1: Address;
  symbol0: string;
  symbol1: string;
  decimals0: number;
  decimals1: number;
  fee: number;
  tickLower: number;
  tickUpper: number;
  liquidity: bigint;
  tokensOwed0: bigint;
  tokensOwed1: bigint;
}

function encodeSqrtPriceX96(price1Per0Human: number, dec0: number, dec1: number): bigint {
  const rawPrice = price1Per0Human * Math.pow(10, dec1 - dec0);
  if (!Number.isFinite(rawPrice) || rawPrice <= 0) return 1n << 96n;
  const sqrtVal = Math.sqrt(rawPrice);
  const scaled = BigInt(Math.max(1, Math.floor(sqrtVal * Math.pow(2, 48))));
  return scaled << 48n;
}

function sqrtPriceX96ToHumanPrice(sqrtPriceX96: bigint, dec0: number, dec1: number): number {
  const num = Number(sqrtPriceX96) / Math.pow(2, 96);
  return num * num * Math.pow(10, dec0 - dec1);
}

function fmtNum(n: number, maxFrac = 6): string {
  if (!Number.isFinite(n) || n === 0) return "0";
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return n.toLocaleString("en-US", { maximumFractionDigits: 2 });
  if (n >= 1) return n.toFixed(Math.min(4, maxFrac)).replace(/0+$/, "").replace(/\.$/, "");
  return n.toPrecision(4).replace(/0+$/, "").replace(/\.$/, "");
}

function nearestTick(tick: number, spacing: number, minTick: number, maxTick: number): number {
  const snapped = Math.round(tick / spacing) * spacing;
  return Math.max(minTick, Math.min(maxTick, snapped));
}

export function PoolsPage() {
  const { anchors, tokens } = useLaunchpadData();
  const {
    address: userAddress,
    isConnected,
    publicClient,
    walletClient,
    selectedChainId,
    chainId,
    switchChain,
    setShowConnectModal,
  } = useWallet();
  const { t } = useLanguage();
  const activeChain = getChainById(selectedChainId);

  const [tab, setTab] = useState<"add" | "positions">("add");
  const [customTokens, setCustomTokens] = useState<PoolToken[]>([]);

  const allTokens = useMemo<PoolToken[]>(() => {
    const list: PoolToken[] = [];
    const seen = new Set<string>();
    for (const a of anchors) {
      const lower = a.address.toLowerCase();
      if (seen.has(lower)) continue;
      seen.add(lower);
      const isEth = lower === WETH_ADDR.toLowerCase();
      const meta = getStockMeta(a.symbol);
      list.push({
        address: a.address,
        symbol: a.symbol,
        displaySymbol: isEth ? "ETH" : a.xSymbol || meta.xSymbol || a.symbol,
        name: isEth ? "Ether (Ink)" : a.name,
        decimals: a.decimals ?? getAnchorDecimals(a.symbol),
        category: a.category ?? meta.category ?? "stock",
        isNativeEth: isEth,
      });
    }
    for (const tk of tokens) {
      const lower = tk.address.toLowerCase();
      if (seen.has(lower)) continue;
      seen.add(lower);
      list.push({
        address: tk.address,
        symbol: tk.symbol,
        displaySymbol: tk.symbol,
        name: tk.name,
        decimals: 18,
        category: "launchpad",
        imageURI: tk.imageURI,
      });
    }
    for (const ct of customTokens) {
      const lower = ct.address.toLowerCase();
      if (seen.has(lower)) continue;
      seen.add(lower);
      list.push(ct);
    }
    return list;
  }, [anchors, tokens, customTokens]);

  const [addrA, setAddrA] = useState<string>(WETH_ADDR);
  const [addrB, setAddrB] = useState<string>(MRDN_ADDR);
  const [feeTier, setFeeTier] = useState<number>(10000);
  const [rangeMode, setRangeMode] = useState<"full" | "custom">("full");
  const [rangePct, setRangePct] = useState<number>(50);
  const [amountA, setAmountA] = useState<string>("");
  const [amountB, setAmountB] = useState<string>("");
  const [initPriceBPerA, setInitPriceBPerA] = useState<string>("");

  const [pickerSide, setPickerSide] = useState<"A" | "B" | null>(null);
  const [pickerSearch, setPickerSearch] = useState("");

  const [balA, setBalA] = useState<bigint>(0n);
  const [balB, setBalB] = useState<bigint>(0n);

  const [poolAddr, setPoolAddr] = useState<Address | null>(null);
  const [poolTick, setPoolTick] = useState<number | null>(null);
  const [poolPriceBPerA, setPoolPriceBPerA] = useState<number | null>(null);
  const [poolLoading, setPoolLoading] = useState(false);

  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [txHash, setTxHash] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [positions, setPositions] = useState<LpPosition[]>([]);
  const [loadingPos, setLoadingPos] = useState(false);
  const [posBusyId, setPosBusyId] = useState<string | null>(null);

  const tokenA = useMemo(
    () => allTokens.find((x) => x.address.toLowerCase() === addrA.toLowerCase()) || allTokens[0],
    [allTokens, addrA]
  );
  const tokenB = useMemo(
    () => allTokens.find((x) => x.address.toLowerCase() === addrB.toLowerCase()) || allTokens[1],
    [allTokens, addrB]
  );

  const feeConfig = FEE_TIERS.find((f) => f.fee === feeTier) || FEE_TIERS[2];

  // Fetch balances
  const loadBalances = useCallback(async () => {
    if (!userAddress || !tokenA || !tokenB) {
      setBalA(0n);
      setBalB(0n);
      return;
    }
    try {
      const readOne = async (tk: PoolToken) => {
        if (tk.isNativeEth) return publicClient.getBalance({ address: userAddress });
        return (await publicClient.readContract({
          address: tk.address,
          abi: ANCHOR_TOKEN_ABI,
          functionName: "balanceOf",
          args: [userAddress],
        })) as bigint;
      };
      const [a, b] = await Promise.all([readOne(tokenA), readOne(tokenB)]);
      setBalA(a);
      setBalB(b);
    } catch {
      setBalA(0n);
      setBalB(0n);
    }
  }, [publicClient, userAddress, tokenA, tokenB]);

  useEffect(() => {
    loadBalances();
  }, [loadBalances]);

  // Fetch pool state
  const loadPool = useCallback(async () => {
    if (!tokenA || !tokenB || tokenA.address.toLowerCase() === tokenB.address.toLowerCase()) {
      setPoolAddr(null);
      setPoolTick(null);
      setPoolPriceBPerA(null);
      return;
    }
    setPoolLoading(true);
    try {
      const aIs0 = BigInt(tokenA.address) < BigInt(tokenB.address);
      const t0 = aIs0 ? tokenA : tokenB;
      const t1 = aIs0 ? tokenB : tokenA;
      const pool = (await publicClient.readContract({
        address: UNISWAP_V3_FACTORY,
        abi: V3_FACTORY_ABI,
        functionName: "getPool",
        args: [t0.address, t1.address, feeTier],
      })) as Address;
      if (!pool || pool.toLowerCase() === ZERO_ADDR) {
        setPoolAddr(null);
        setPoolTick(null);
        setPoolPriceBPerA(null);
      } else {
        setPoolAddr(pool);
        const slot0 = (await publicClient.readContract({
          address: pool,
          abi: V3_POOL_ABI,
          functionName: "slot0",
        })) as readonly [bigint, number, number, number, number, number, boolean];
        const sqrtPriceX96 = slot0[0];
        const tick = Number(slot0[1]);
        if (sqrtPriceX96 > 0n) {
          const price1Per0 = sqrtPriceX96ToHumanPrice(sqrtPriceX96, t0.decimals, t1.decimals);
          const priceBPerA = aIs0 ? price1Per0 : price1Per0 > 0 ? 1 / price1Per0 : 0;
          setPoolTick(tick);
          setPoolPriceBPerA(priceBPerA);
        } else {
          setPoolTick(null);
          setPoolPriceBPerA(null);
        }
      }
    } catch {
      setPoolAddr(null);
      setPoolTick(null);
      setPoolPriceBPerA(null);
    } finally {
      setPoolLoading(false);
    }
  }, [publicClient, tokenA, tokenB, feeTier]);

  useEffect(() => {
    loadPool();
  }, [loadPool]);

  // Auto-sync amounts based on active spot price (or initial price)
  const effectivePriceBPerA = poolPriceBPerA || (Number(initPriceBPerA) > 0 ? Number(initPriceBPerA) : null);

  const handleAmountAChange = (val: string) => {
    setAmountA(val);
    const num = Number(val);
    if (effectivePriceBPerA && Number.isFinite(num) && num > 0) {
      setAmountB(fmtNum(num * effectivePriceBPerA, 6).replace(/,/g, ""));
    } else if (!val) {
      setAmountB("");
    }
  };

  const handleAmountBChange = (val: string) => {
    setAmountB(val);
    const num = Number(val);
    if (effectivePriceBPerA && Number.isFinite(num) && num > 0) {
      setAmountA(fmtNum(num / effectivePriceBPerA, 6).replace(/,/g, ""));
    } else if (!val) {
      setAmountA("");
    }
  };

  // Load user's Uniswap V3 LP positions
  const loadPositions = useCallback(async () => {
    if (!userAddress) {
      setPositions([]);
      return;
    }
    setLoadingPos(true);
    try {
      const countBig = (await publicClient.readContract({
        address: POSITION_MANAGER,
        abi: NFPM_ABI,
        functionName: "balanceOf",
        args: [userAddress],
      })) as bigint;
      const count = Math.min(Number(countBig), 25);
      if (count === 0) {
        setPositions([]);
        return;
      }
      const idResults = await Promise.all(
        Array.from({ length: count }, (_, i) =>
          publicClient
            .readContract({
              address: POSITION_MANAGER,
              abi: NFPM_ABI,
              functionName: "tokenOfOwnerByIndex",
              args: [userAddress, BigInt(i)],
            })
            .catch(() => null)
        )
      );
      const tokenIds = idResults.filter((x): x is bigint => typeof x === "bigint");

      const posRes = await Promise.all(
        tokenIds.map((id) =>
          publicClient
            .readContract({
              address: POSITION_MANAGER,
              abi: NFPM_ABI,
              functionName: "positions",
              args: [id],
            })
            .then((result) => ({ status: "success" as const, result }))
            .catch(() => ({ status: "failure" as const, result: null }))
        )
      );

      const metaMap = new Map<string, { symbol: string; decimals: number }>();
      for (const tk of allTokens) {
        metaMap.set(tk.address.toLowerCase(), { symbol: tk.displaySymbol, decimals: tk.decimals });
      }

      const list: LpPosition[] = [];
      for (let i = 0; i < tokenIds.length; i++) {
        const r = posRes[i];
        if (!r || r.status !== "success") continue;
        const p = r.result as readonly [
          bigint,
          Address,
          Address,
          Address,
          number,
          number,
          number,
          bigint,
          bigint,
          bigint,
          bigint,
          bigint,
        ];
        const liq = p[7];
        const owed0 = p[10];
        const owed1 = p[11];
        if (liq === 0n && owed0 === 0n && owed1 === 0n) continue;
        const m0 = metaMap.get(p[2].toLowerCase()) || { symbol: shortAddr(p[2]), decimals: 18 };
        const m1 = metaMap.get(p[3].toLowerCase()) || { symbol: shortAddr(p[3]), decimals: 18 };
        list.push({
          tokenId: tokenIds[i],
          token0: p[2],
          token1: p[3],
          symbol0: m0.symbol,
          symbol1: m1.symbol,
          decimals0: m0.decimals,
          decimals1: m1.decimals,
          fee: Number(p[4]),
          tickLower: Number(p[5]),
          tickUpper: Number(p[6]),
          liquidity: liq,
          tokensOwed0: owed0,
          tokensOwed1: owed1,
        });
      }
      setPositions(list.reverse());
    } catch {
      setPositions([]);
    } finally {
      setLoadingPos(false);
    }
  }, [publicClient, userAddress, allTokens]);

  useEffect(() => {
    if (userAddress) loadPositions();
  }, [userAddress, tab, loadPositions]);

  // Import custom ERC-20 token in picker
  const handleImportCustom = async (addr: string) => {
    if (!isAddress(addr)) return;
    try {
      const [sym, nm, dec] = await Promise.all([
        publicClient.readContract({ address: addr as Address, abi: ANCHOR_TOKEN_ABI, functionName: "symbol" }),
        publicClient.readContract({ address: addr as Address, abi: ANCHOR_TOKEN_ABI, functionName: "name" }),
        publicClient.readContract({ address: addr as Address, abi: ANCHOR_TOKEN_ABI, functionName: "decimals" }),
      ]);
      const next: PoolToken = {
        address: addr as Address,
        symbol: String(sym),
        displaySymbol: String(sym),
        name: String(nm),
        decimals: Number(dec),
        category: "launchpad",
      };
      setCustomTokens((prev) => [...prev, next]);
      if (pickerSide === "A") setAddrA(next.address);
      if (pickerSide === "B") setAddrB(next.address);
      setPickerSide(null);
      setPickerSearch("");
    } catch {
      setErrorMsg(t("Could not read ERC-20 contract at that address.", "无法读取该地址的 ERC-20 代币信息。"));
    }
  };

  // Submit Add Liquidity
  const handleAddLiquidity = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    setTxHash(null);

    if (!isConnected || !userAddress) {
      setShowConnectModal(true);
      return;
    }
    if (!tokenA || !tokenB || tokenA.address.toLowerCase() === tokenB.address.toLowerCase()) {
      setErrorMsg(t("Select two different tokens.", "请选择两种不同的代币。"));
      return;
    }
    const amtANum = Number(amountA);
    const amtBNum = Number(amountB);
    if ((!amtANum || amtANum <= 0) && (!amtBNum || amtBNum <= 0)) {
      setErrorMsg(t("Enter deposit amounts.", "请输入注入数量。"));
      return;
    }
    if (!poolAddr && (!initPriceBPerA || Number(initPriceBPerA) <= 0)) {
      setErrorMsg(t("This pool doesn't exist yet — enter an initial price first.", "该池子尚未创建，请先输入初始价格。"));
      return;
    }

    setBusy(true);
    try {
      if (chainId !== selectedChainId) await switchChain(selectedChainId);
      if (!walletClient) throw new Error("Wallet client not ready");

      const aIs0 = BigInt(tokenA.address) < BigInt(tokenB.address);
      const t0 = aIs0 ? tokenA : tokenB;
      const t1 = aIs0 ? tokenB : tokenA;
      const amt0Desired = parseUnits(aIs0 ? amountA || "0" : amountB || "0", t0.decimals);
      const amt1Desired = parseUnits(aIs0 ? amountB || "0" : amountA || "0", t1.decimals);

      // Step 1: Create & initialize pool if needed
      if (!poolAddr) {
        setStatusMsg(t("Initializing Uniswap V3 pool…", "正在初始化 Uniswap V3 资金池…"));
        const pBPerA = Number(initPriceBPerA);
        const p1Per0 = aIs0 ? pBPerA : 1 / pBPerA;
        const sqrtPriceX96 = encodeSqrtPriceX96(p1Per0, t0.decimals, t1.decimals);
        const initHash = await walletClient.writeContract({
          address: POSITION_MANAGER,
          abi: NFPM_ABI,
          functionName: "createAndInitializePoolIfNecessary",
          args: [t0.address, t1.address, feeTier, sqrtPriceX96],
          account: userAddress,
          chain: walletClient.chain,
        });
        await publicClient.waitForTransactionReceipt({ hash: initHash });
      }

      // Step 2: Approve non-ETH tokens
      const ensureApprove = async (tk: PoolToken, needed: bigint) => {
        if (tk.isNativeEth || needed <= 0n) return;
        const cur = (await publicClient.readContract({
          address: tk.address,
          abi: ANCHOR_TOKEN_ABI,
          functionName: "allowance",
          args: [userAddress, POSITION_MANAGER],
        })) as bigint;
        if (cur < needed) {
          setStatusMsg(t(`Approving ${tk.displaySymbol}…`, `正在授权 ${tk.displaySymbol}…`));
          const ah = await walletClient.writeContract({
            address: tk.address,
            abi: ANCHOR_TOKEN_ABI,
            functionName: "approve",
            args: [POSITION_MANAGER, MAX_UINT256],
            account: userAddress,
            chain: walletClient.chain,
          });
          await publicClient.waitForTransactionReceipt({ hash: ah });
        }
      };

      await ensureApprove(t0, amt0Desired);
      await ensureApprove(t1, amt1Desired);

      // Step 3: Compute ticks
      let tickLower: number = feeConfig.minTick;
      let tickUpper: number = feeConfig.maxTick;
      if (rangeMode === "custom" && poolTick !== null) {
        const factor = 1 + rangePct / 100;
        const deltaTicks = Math.round(Math.log(factor) / Math.log(1.0001));
        tickLower = nearestTick(poolTick - deltaTicks, feeConfig.spacing, feeConfig.minTick, feeConfig.maxTick);
        tickUpper = nearestTick(poolTick + deltaTicks, feeConfig.spacing, feeConfig.minTick, feeConfig.maxTick);
        if (tickLower >= tickUpper) {
          tickLower = feeConfig.minTick;
          tickUpper = feeConfig.maxTick;
        }
      }

      // Native ETH value if either token is native ETH
      const ethValue = t0.isNativeEth ? amt0Desired : t1.isNativeEth ? amt1Desired : 0n;
      const deadline = BigInt(Math.floor(Date.now() / 1000) + 1200);

      setStatusMsg(t("Adding liquidity on Uniswap V3…", "正在向 Uniswap V3 注入流动性…"));
      const mintHash = await walletClient.writeContract({
        address: POSITION_MANAGER,
        abi: NFPM_ABI,
        functionName: "mint",
        args: [
          {
            token0: t0.address,
            token1: t1.address,
            fee: feeTier,
            tickLower,
            tickUpper,
            amount0Desired: amt0Desired,
            amount1Desired: amt1Desired,
            amount0Min: 0n,
            amount1Min: 0n,
            recipient: userAddress,
            deadline,
          },
        ],
        value: ethValue,
        account: userAddress,
        chain: walletClient.chain,
      });
      await publicClient.waitForTransactionReceipt({ hash: mintHash });

      setTxHash(mintHash);
      setStatusMsg(t("Liquidity position minted on Ink!", "流动性头寸已在 Ink 主网铸造成功！"));
      setAmountA("");
      setAmountB("");
      await Promise.all([loadBalances(), loadPool(), loadPositions()]);
    } catch (e: any) {
      setErrorMsg(e?.shortMessage || e?.message || t("Add liquidity failed", "添加流动性失败"));
    } finally {
      setBusy(false);
    }
  };

  // Collect fees on a position
  const handleCollect = async (pos: LpPosition) => {
    if (!walletClient || !userAddress) return;
    setPosBusyId(`collect-${pos.tokenId}`);
    setErrorMsg(null);
    try {
      if (chainId !== selectedChainId) await switchChain(selectedChainId);
      const h = await walletClient.writeContract({
        address: POSITION_MANAGER,
        abi: NFPM_ABI,
        functionName: "collect",
        args: [
          {
            tokenId: pos.tokenId,
            recipient: userAddress,
            amount0Max: MAX_UINT128,
            amount1Max: MAX_UINT128,
          },
        ],
        account: userAddress,
        chain: walletClient.chain,
      });
      await publicClient.waitForTransactionReceipt({ hash: h });
      setStatusMsg(t(`Fees collected for LP #${pos.tokenId}`, `已领取 LP #${pos.tokenId} 手续费`));
      await loadPositions();
    } catch (e: any) {
      setErrorMsg(e?.shortMessage || e?.message || "Collect failed");
    } finally {
      setPosBusyId(null);
    }
  };

  // Remove liquidity (50% or 100%) + collect
  const handleRemove = async (pos: LpPosition, pct: number) => {
    if (!walletClient || !userAddress || pos.liquidity === 0n) return;
    setPosBusyId(`rm-${pos.tokenId}-${pct}`);
    setErrorMsg(null);
    try {
      if (chainId !== selectedChainId) await switchChain(selectedChainId);
      const liqToRemove = pct >= 100 ? pos.liquidity : (pos.liquidity * BigInt(pct)) / 100n;
      const deadline = BigInt(Math.floor(Date.now() / 1000) + 1200);
      const h1 = await walletClient.writeContract({
        address: POSITION_MANAGER,
        abi: NFPM_ABI,
        functionName: "decreaseLiquidity",
        args: [
          {
            tokenId: pos.tokenId,
            liquidity: liqToRemove,
            amount0Min: 0n,
            amount1Min: 0n,
            deadline,
          },
        ],
        account: userAddress,
        chain: walletClient.chain,
      });
      await publicClient.waitForTransactionReceipt({ hash: h1 });

      const h2 = await walletClient.writeContract({
        address: POSITION_MANAGER,
        abi: NFPM_ABI,
        functionName: "collect",
        args: [
          {
            tokenId: pos.tokenId,
            recipient: userAddress,
            amount0Max: MAX_UINT128,
            amount1Max: MAX_UINT128,
          },
        ],
        account: userAddress,
        chain: walletClient.chain,
      });
      await publicClient.waitForTransactionReceipt({ hash: h2 });
      setStatusMsg(t(`Removed ${pct}% liquidity from LP #${pos.tokenId}`, `已从 LP #${pos.tokenId} 移除 ${pct}% 流动性`));
      await Promise.all([loadPositions(), loadBalances()]);
    } catch (e: any) {
      setErrorMsg(e?.shortMessage || e?.message || "Remove failed");
    } finally {
      setPosBusyId(null);
    }
  };

  const filteredPickerTokens = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    if (!q) return allTokens;
    return allTokens.filter(
      (tk) =>
        tk.displaySymbol.toLowerCase().includes(q) ||
        tk.name.toLowerCase().includes(q) ||
        tk.address.toLowerCase().includes(q)
    );
  }, [allTokens, pickerSearch]);

  const balAHuman = tokenA ? Number(formatUnits(balA, tokenA.decimals)) : 0;
  const balBHuman = tokenB ? Number(formatUnits(balB, tokenB.decimals)) : 0;

  return (
    <main className="w-full max-w-4xl mx-auto px-4 sm:px-6 pt-10 sm:pt-14 pb-20 space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[11px] font-semibold text-emerald-700">
            <Droplets className="w-3 h-3" />
            {t("Uniswap V3 Liquidity · Ink Mainnet", "Uniswap V3 流动性 · Ink 主网")}
          </div>
          <h1 className="font-serif text-4xl sm:text-5xl tracking-tight text-[#0B0D12]">
            {t("Add Liquidity", "添加流动性")}
          </h1>
          <p className="text-sm text-[#525866] max-w-xl">
            {t(
              "Provide Uniswap V3 LP to any MERIDIAN token, $MRDN, xStock, or custom Ink ERC-20 pair and earn trading fees directly on-chain.",
              "为任意 MERIDIAN 代币、$MRDN、xStocks 美股代币或自定义 Ink ERC-20 交易对提供 Uniswap V3 流动性，直接链上赚取手续费。"
            )}
          </p>
        </div>
        <a
          href={`${activeChain.blockExplorers.default.url}/address/${POSITION_MANAGER}`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-[#E2E4EA] text-xs font-mono text-[#525866] hover:text-[#0B0D12] self-start sm:self-end shrink-0"
        >
          NFPM {shortAddr(POSITION_MANAGER)}
          <ExternalLink className="w-3 h-3" />
        </a>
      </div>

      {/* Mode Tabs */}
      <div className="inline-flex items-center p-1 rounded-full bg-white border border-[#E2E4EA] shadow-2xs">
        <button
          type="button"
          onClick={() => setTab("add")}
          className={`px-4 py-1.5 rounded-full text-xs font-semibold transition inline-flex items-center gap-1.5 ${
            tab === "add" ? "bg-[#0B0D12] text-white" : "text-[#525866] hover:text-[#0B0D12]"
          }`}
        >
          <Plus className="w-3.5 h-3.5" />
          {t("Add LP", "添加流动性")}
        </button>
        <button
          type="button"
          onClick={() => setTab("positions")}
          className={`px-4 py-1.5 rounded-full text-xs font-semibold transition inline-flex items-center gap-1.5 ${
            tab === "positions" ? "bg-[#0B0D12] text-white" : "text-[#525866] hover:text-[#0B0D12]"
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          {t("My LP Positions", "我的 LP 头寸")}
          {positions.length > 0 && (
            <span className="px-1.5 py-0.2 rounded-full bg-emerald-500/20 text-emerald-700 text-[10px] font-mono">
              {positions.length}
            </span>
          )}
        </button>
      </div>

      {tab === "add" ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Main Add LP Card */}
          <section className="lg:col-span-7 swiss-card rounded-3xl p-5 sm:p-6 space-y-5">
            {/* Token Pair Selection */}
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[#525866]">{t("1. Select Pair", "1. 选择交易对")}</div>
              <div className="grid grid-cols-2 gap-3">
                {(["A", "B"] as const).map((side) => {
                  const tk = side === "A" ? tokenA : tokenB;
                  return (
                    <button
                      key={side}
                      type="button"
                      onClick={() => setPickerSide(side)}
                      className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-[#FAFAF8] hover:bg-[#F3F4F6] border border-[#E2E4EA] transition text-left"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        {tk?.category === "launchpad" ? (
                          <TokenAvatar symbol={tk.symbol} imageURI={tk.imageURI} size="sm" />
                        ) : (
                          <StockBadge symbol={tk?.symbol || "ETH"} size="sm" />
                        )}
                        <span className="text-sm font-semibold text-[#0B0D12] truncate">
                          {tk?.displaySymbol || "Select"}
                        </span>
                      </span>
                      <ChevronDown className="w-4 h-4 text-[#6B7280] shrink-0" />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Fee Tier */}
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[#525866]">{t("2. Fee Tier", "2. 手续费档位")}</div>
              <div className="grid grid-cols-3 gap-2">
                {FEE_TIERS.map((ft) => (
                  <button
                    key={ft.fee}
                    type="button"
                    onClick={() => setFeeTier(ft.fee)}
                    className={`p-3 rounded-2xl border text-left transition ${
                      feeTier === ft.fee
                        ? "border-[#0B0D12] bg-[#0B0D12] text-white"
                        : "border-[#E2E4EA] bg-white hover:border-[#0B0D12]/40 text-[#0B0D12]"
                    }`}
                  >
                    <div className="text-sm font-bold font-mono">{ft.label}</div>
                    <div className={`text-[11px] mt-0.5 ${feeTier === ft.fee ? "opacity-75" : "text-[#6B7280]"}`}>
                      {t(ft.descEn, ft.descZh)}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Range Mode */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#525866]">{t("3. Price Range", "3. 价格区间")}</span>
                <div className="inline-flex rounded-full bg-[#F3F4F6] p-0.5 border border-[#E2E4EA]">
                  <button
                    type="button"
                    onClick={() => setRangeMode("full")}
                    className={`px-3 py-1 rounded-full text-[11px] font-semibold transition ${
                      rangeMode === "full" ? "bg-white text-[#0B0D12] shadow-2xs" : "text-[#6B7280]"
                    }`}
                  >
                    {t("Full Range", "全区间")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setRangeMode("custom")}
                    disabled={poolTick === null}
                    className={`px-3 py-1 rounded-full text-[11px] font-semibold transition disabled:opacity-40 ${
                      rangeMode === "custom" ? "bg-white text-[#0B0D12] shadow-2xs" : "text-[#6B7280]"
                    }`}
                  >
                    {t("Concentrated", "集中流动性")}
                  </button>
                </div>
              </div>
              {rangeMode === "custom" && poolTick !== null && (
                <div className="flex items-center gap-2 pt-1">
                  {[10, 25, 50, 100].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => setRangePct(pct)}
                      className={`flex-1 py-1.5 rounded-xl border text-xs font-mono font-semibold transition ${
                        rangePct === pct
                          ? "border-[#0B0D12] bg-[#0B0D12] text-white"
                          : "border-[#E2E4EA] bg-white text-[#525866]"
                      }`}
                    >
                      ±{pct}%
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Initial price if pool doesn't exist */}
            {!poolLoading && !poolAddr && tokenA && tokenB && (
              <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3.5 space-y-2">
                <div className="text-xs font-semibold text-amber-900">
                  {t("New Pool — Set Starting Price", "新资金池 — 设置初始价格")}
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono text-amber-800 shrink-0">1 {tokenA.displaySymbol} =</span>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={initPriceBPerA}
                    onChange={(e) => setInitPriceBPerA(e.target.value)}
                    placeholder="0.00"
                    className="flex-1 px-3 py-1.5 rounded-xl bg-white border border-amber-300 text-sm font-mono font-semibold text-[#0B0D12] focus:outline-none"
                  />
                  <span className="text-xs font-mono text-amber-800 shrink-0">{tokenB.displaySymbol}</span>
                </div>
              </div>
            )}

            {/* Deposit Amounts */}
            <div className="space-y-3">
              <div className="text-xs font-semibold text-[#525866]">{t("4. Deposit Amounts", "4. 注入数量")}</div>

              <div className="rounded-2xl bg-[#FAFAF8] border border-[#E2E4EA] p-3.5 space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-[#6B7280]">
                  <span className="font-semibold text-[#0B0D12]">{tokenA?.displaySymbol}</span>
                  <button
                    type="button"
                    onClick={() => handleAmountAChange(fmtNum(tokenA?.isNativeEth ? Math.max(0, balAHuman - 0.0005) : balAHuman, 6).replace(/,/g, ""))}
                    className="font-mono hover:text-[#0B0D12]"
                  >
                    {t("Bal:", "余额:")} {fmtNum(balAHuman)} MAX
                  </button>
                </div>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={amountA}
                  onChange={(e) => handleAmountAChange(e.target.value)}
                  placeholder="0.00"
                  className="w-full bg-transparent text-2xl font-bold font-mono text-[#0B0D12] focus:outline-none"
                />
              </div>

              <div className="rounded-2xl bg-[#FAFAF8] border border-[#E2E4EA] p-3.5 space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-[#6B7280]">
                  <span className="font-semibold text-[#0B0D12]">{tokenB?.displaySymbol}</span>
                  <button
                    type="button"
                    onClick={() => handleAmountBChange(fmtNum(tokenB?.isNativeEth ? Math.max(0, balBHuman - 0.0005) : balBHuman, 6).replace(/,/g, ""))}
                    className="font-mono hover:text-[#0B0D12]"
                  >
                    {t("Bal:", "余额:")} {fmtNum(balBHuman)} MAX
                  </button>
                </div>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={amountB}
                  onChange={(e) => handleAmountBChange(e.target.value)}
                  placeholder="0.00"
                  className="w-full bg-transparent text-2xl font-bold font-mono text-[#0B0D12] focus:outline-none"
                />
              </div>
            </div>

            {errorMsg && (
              <div className="flex items-start gap-2 rounded-2xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}
            {statusMsg && (
              <div className="flex items-center justify-between gap-2 rounded-2xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs text-emerald-800">
                <span className="inline-flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  {statusMsg}
                </span>
                {txHash && (
                  <a
                    href={`${activeChain.blockExplorers.default.url}/tx/${txHash}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-mono underline shrink-0"
                  >
                    Tx <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            )}

            <button
              type="button"
              disabled={busy}
              onClick={handleAddLiquidity}
              className="w-full swiss-btn-primary py-3.5 rounded-full text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              {!isConnected
                ? t("Connect Wallet", "连接钱包")
                : !poolAddr
                  ? t("Create Pool & Add Liquidity", "创建池子并添加流动性")
                  : t("Add Liquidity", "确认添加流动性")}
            </button>
          </section>

          {/* Right Info Panel */}
          <aside className="lg:col-span-5 space-y-4">
            <div className="swiss-card rounded-3xl p-5 space-y-3.5">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
                  {t("Pool Status", "资金池状态")}
                </h2>
                {poolLoading && <Loader2 className="w-3.5 h-3.5 animate-spin text-[#6B7280]" />}
              </div>
              <div className="space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[#6B7280]">{t("Status", "状态")}</span>
                  <span className={`font-semibold ${poolAddr ? "text-emerald-600" : "text-amber-600"}`}>
                    {poolAddr ? t("Active V3 Pool", "活跃 V3 池") : t("Not Initialized", "尚未初始化")}
                  </span>
                </div>
                {poolAddr && (
                  <div className="flex items-center justify-between">
                    <span className="text-[#6B7280]">{t("Pool Contract", "池子合约")}</span>
                    <a
                      href={`${activeChain.blockExplorers.default.url}/address/${poolAddr}`}
                      target="_blank"
                      rel="noreferrer"
                      className="font-mono text-[#0B0D12] hover:underline inline-flex items-center gap-1"
                    >
                      {shortAddr(poolAddr)} <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                )}
                {poolPriceBPerA && tokenA && tokenB && (
                  <div className="flex items-center justify-between">
                    <span className="text-[#6B7280]">{t("Spot Price", "当前现货价")}</span>
                    <span className="font-mono font-semibold text-[#0B0D12]">
                      1 {tokenA.displaySymbol} = {fmtNum(poolPriceBPerA)} {tokenB.displaySymbol}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between">
                  <span className="text-[#6B7280]">{t("Range", "流动性区间")}</span>
                  <span className="font-mono text-[#0B0D12]">
                    {rangeMode === "full" ? t("Full Range (0 → ∞)", "全区间 (0 → ∞)") : `±${rangePct}%`}
                  </span>
                </div>
              </div>
            </div>

            <div className="swiss-card rounded-3xl p-5 space-y-2 text-xs text-[#525866] leading-relaxed">
              <div className="font-semibold text-[#0B0D12]">{t("Direct On-Chain Uniswap V3", "官方 Uniswap V3 链上直连")}</div>
              <p>
                {t(
                  "LP positions are minted directly as official Uniswap V3 NFTs to your wallet on Ink Mainnet. MERIDIAN never custodies your LP tokens — claim fees or remove liquidity anytime.",
                  "流动性头寸直接以官方 Uniswap V3 NFT 形式铸造至您的钱包，MERIDIAN 零托管，您可随时领取手续费或移除流动性。"
                )}
              </p>
            </div>
          </aside>
        </div>
      ) : (
        /* My LP Positions Tab */
        <section className="swiss-card rounded-3xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#0B0D12]">{t("Your Uniswap V3 LP NFTs", "我的 Uniswap V3 LP NFT")}</h2>
            <button
              type="button"
              onClick={loadPositions}
              disabled={loadingPos}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-[#E2E4EA] text-xs font-semibold text-[#525866] hover:text-[#0B0D12]"
            >
              <RefreshCw className={`w-3 h-3 ${loadingPos ? "animate-spin" : ""}`} />
              {t("Refresh", "刷新")}
            </button>
          </div>

          {!isConnected ? (
            <div className="py-10 text-center space-y-3">
              <p className="text-sm text-[#525866]">{t("Connect your wallet to view and manage your LP positions.", "连接钱包查看并管理您的 LP 头寸。")}</p>
              <button
                type="button"
                onClick={() => setShowConnectModal(true)}
                className="swiss-btn-primary px-5 py-2.5 rounded-full text-xs font-semibold"
              >
                {t("Connect Wallet", "连接钱包")}
              </button>
            </div>
          ) : loadingPos ? (
            <div className="py-10 text-center text-xs font-mono text-[#6B7280]">{t("Loading on-chain positions…", "正在加载链上 LP 头寸…")}</div>
          ) : positions.length === 0 ? (
            <div className="py-10 text-center space-y-3">
              <p className="text-sm text-[#6B7280]">{t("No active Uniswap V3 LP positions found for this wallet.", "该钱包暂无活跃的 Uniswap V3 LP 头寸。")}</p>
              <button
                type="button"
                onClick={() => setTab("add")}
                className="swiss-btn-primary px-5 py-2 rounded-full text-xs font-semibold"
              >
                {t("Add Your First LP", "添加第一笔流动性")}
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#ECEEF2]">
              {positions.map((pos) => {
                const isFull = pos.tickLower <= -887200 && pos.tickUpper >= 887200;
                const owed0 = Number(formatUnits(pos.tokensOwed0, pos.decimals0));
                const owed1 = Number(formatUnits(pos.tokensOwed1, pos.decimals1));
                return (
                  <div key={pos.tokenId.toString()} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-base font-bold text-[#0B0D12]">
                          {pos.symbol0} / {pos.symbol1}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-[#F3F4F6] text-[11px] font-mono font-semibold text-[#525866]">
                          {(pos.fee / 10000).toFixed(pos.fee < 1000 ? 2 : 1).replace(/\.0$/, "")}%
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-semibold">
                          {isFull ? t("Full Range", "全区间") : `${pos.tickLower} → ${pos.tickUpper}`}
                        </span>
                        <span className="text-xs font-mono text-[#8A909E]">#{pos.tokenId.toString()}</span>
                      </div>
                      <div className="text-xs font-mono text-[#6B7280]">
                        {t("Unclaimed:", "待领手续费:")} {fmtNum(owed0)} {pos.symbol0} · {fmtNum(owed1)} {pos.symbol1}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={posBusyId !== null}
                        onClick={() => handleCollect(pos)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-xs font-semibold text-emerald-800 transition disabled:opacity-50"
                      >
                        {posBusyId === `collect-${pos.tokenId}` ? <Loader2 className="w-3 h-3 animate-spin" /> : <Coins className="w-3 h-3" />}
                        {t("Claim Fees", "领取手续费")}
                      </button>
                      {pos.liquidity > 0n && (
                        <>
                          <button
                            type="button"
                            disabled={posBusyId !== null}
                            onClick={() => handleRemove(pos, 50)}
                            className="px-3 py-1.5 rounded-full bg-white border border-[#E2E4EA] hover:border-[#0B0D12] text-xs font-semibold text-[#0B0D12] transition disabled:opacity-50"
                          >
                            {posBusyId === `rm-${pos.tokenId}-50` ? "…" : t("Remove 50%", "移除 50%")}
                          </button>
                          <button
                            type="button"
                            disabled={posBusyId !== null}
                            onClick={() => handleRemove(pos, 100)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-red-50 hover:bg-red-100 border border-red-200 text-xs font-semibold text-red-700 transition disabled:opacity-50"
                          >
                            {posBusyId === `rm-${pos.tokenId}-100` ? <Loader2 className="w-3 h-3 animate-spin" /> : <Trash2 className="w-3 h-3" />}
                            {t("Remove 100%", "全部移除")}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Token Picker Modal */}
      {pickerSide && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPickerSide(null)}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-white border border-[#E2E4EA] p-5 shadow-2xl space-y-4 max-h-[82vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#0B0D12]">{t("Select a token", "选择代币")}</h3>
              <button
                type="button"
                onClick={() => setPickerSide(null)}
                className="p-1.5 rounded-full hover:bg-black/5 text-[#525866]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="relative">
              <Search className="w-4 h-4 text-[#8A909E] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={pickerSearch}
                onChange={(e) => setPickerSearch(e.target.value)}
                placeholder={t("Search ticker or paste 0x address…", "搜索代码或粘贴 0x 合约地址…")}
                className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-[#FAFAF8] border border-[#E2E4EA] text-sm text-[#0B0D12] focus:outline-none focus:border-[#0B0D12]"
              />
            </div>

            {isAddress(pickerSearch.trim()) && filteredPickerTokens.length === 0 && (
              <button
                type="button"
                onClick={() => handleImportCustom(pickerSearch.trim())}
                className="w-full py-2.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 transition"
              >
                {t("Import Custom ERC-20:", "导入自定义 ERC-20：")} {shortAddr(pickerSearch.trim())}
              </button>
            )}

            <div className="overflow-y-auto divide-y divide-[#F0F1F4] flex-1">
              {filteredPickerTokens.map((tk) => (
                <button
                  key={tk.address}
                  type="button"
                  onClick={() => {
                    if (pickerSide === "A") setAddrA(tk.address);
                    else setAddrB(tk.address);
                    setPickerSide(null);
                    setPickerSearch("");
                  }}
                  className="w-full flex items-center justify-between py-2.5 px-2 hover:bg-[#FAFAF8] rounded-xl transition text-left"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    {tk.category === "launchpad" ? (
                      <TokenAvatar symbol={tk.symbol} imageURI={tk.imageURI} size="sm" />
                    ) : (
                      <StockBadge symbol={tk.symbol} size="sm" />
                    )}
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-[#0B0D12] truncate">{tk.displaySymbol}</span>
                      <span className="block text-[11px] text-[#6B7280] truncate">{tk.name}</span>
                    </span>
                  </span>
                  <span className="text-[11px] font-mono text-[#8A909E] shrink-0">{shortAddr(tk.address)}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
