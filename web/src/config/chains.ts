import { defineChain } from "viem";

export const inkMainnet = defineChain({
  id: 57073,
  name: "Ink",
  nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
  rpcUrls: {
    default: { http: ["https://rpc-gel.inkonchain.com"] },
  },
  blockExplorers: {
    default: { name: "Ink Explorer", url: "https://explorer.inkonchain.com" },
  },
});

export const inkSepolia = defineChain({
  id: 763373,
  name: "Ink Sepolia",
  nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
  rpcUrls: {
    default: { http: ["https://rpc-gel-sepolia.inkonchain.com"] },
  },
  blockExplorers: {
    default: { name: "Ink Sepolia Explorer", url: "https://explorer-sepolia.inkonchain.com" },
  },
  testnet: true,
});

export const SUPPORTED_CHAINS = [inkMainnet, inkSepolia] as const;

export function getChainById(chainId: number) {
  return SUPPORTED_CHAINS.find((c) => c.id === chainId) ?? inkMainnet;
}

export function getExplorerUrl(chainId: number, type: "address" | "tx", hash: string) {
  const chain = getChainById(chainId);
  const base = chain.blockExplorers.default.url;
  return `${base}/${type}/${hash}`;
}
