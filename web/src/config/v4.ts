export const INK_UNISWAP_V4 = {
  chainId: 57073,
  chainName: "Ink Mainnet",
  explorerBase: "https://explorer.inkonchain.com/address",
  contracts: [
    {
      name: "PoolManager",
      address: "0x360e68faccca8ca495c1b759fd9eee466db9fb32",
      role: "Singleton Uniswap V4 pool ledger & flash accounting",
      status: "Official Ink V4 Live",
    },
    {
      name: "PositionManager",
      address: "0x1b35d13a2e2528f192637f14b05f0dc0e7deb566",
      role: "ERC-721 concentrated liquidity & hook position manager",
      status: "Official Ink V4 Live",
    },
    {
      name: "UniversalRouter",
      address: "0x112908dac86e20e7241b0927479ea3bf935d1fa0",
      role: "Unified V3 + V4 swap router on Ink Mainnet",
      status: "Official Ink V4 Live",
    },
    {
      name: "Quoter",
      address: "0x8928074CA1b241D8Ec02815881c1Af11E8bC5219",
      role: "Off-chain V4 quote simulation for dynamic hook fees",
      status: "Official Ink V4 Live",
    },
  ],
  meridianV4Modules: [
    {
      name: "MeridianV4Hook.sol",
      address: "0xf993aF2dB3F7e8214615248BDF731c765e1440c0",
      status: "Live on Ink Mainnet · Flags 0x00C0",
      summary:
        "Dynamic anti-snipe fee decay (25% → base fee via OVERRIDE_FEE_FLAG), immutable 60/40 creator/protocol split, and 72h Social Claims escrow.",
    },
    {
      name: "MeridianV4Factory.sol",
      address: "0x7Ad3869AfcDE3b400aB36Ff198f7479063e62830",
      status: "Live on Ink Mainnet · Direct unlock()",
      summary:
        "Permissionless token launcher deploying plain ERC-20 tokens with single-sided LP & Native ETH (address(0)) directly onto Ink's PoolManager.",
    },
    {
      name: "MeridianStealthRegistry.sol",
      address: "0xe90EDEB3f0d1c82C9dD31C38Ea6F00516Dd3076E",
      status: "Live on Ink Mainnet · EIP-5564",
      summary:
        "EIP-5564 / EIP-6538 inspired stealth meta-address registry & atomic ETH/ERC-20 stealth announcer for optional private creator fee payouts.",
    },
  ],
  meridianCreate2Deployer: "0x30f09AfBAB2f7f447f29Bf40d05D3bEB8618954e",
} as const;
