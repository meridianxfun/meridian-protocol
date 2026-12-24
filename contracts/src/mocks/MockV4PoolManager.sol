// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { PoolId, PoolIdLibrary, PoolKey, SwapParams, BalanceDelta, BeforeSwapDelta, IPoolManager, IHooks } from "../interfaces/IUniswapV4.sol";

/// @notice Minimal mock Uniswap V4 PoolManager for unit-testing MeridianV4Hook & MeridianV4Factory
contract MockV4PoolManager is IPoolManager {
    using PoolIdLibrary for PoolKey;

    mapping(PoolId => uint160) public initializedSqrtPrice;

    function initialize(PoolKey memory key, uint160 sqrtPriceX96) external returns (int24 tick) {
        PoolId id = key.toId();
        initializedSqrtPrice[id] = sqrtPriceX96;
        return 0;
    }

    function simulateBeforeSwap(
        PoolKey calldata key,
        SwapParams calldata params
    ) external returns (bytes4 selector, BeforeSwapDelta delta, uint24 feeWithFlag) {
        return IHooks(key.hooks).beforeSwap(msg.sender, key, params, "");
    }

    function simulateAfterSwap(
        PoolKey calldata key,
        SwapParams calldata params
    ) external returns (bytes4 selector, int128 hookDelta) {
        return IHooks(key.hooks).afterSwap(msg.sender, key, params, BalanceDelta.wrap(0), "");
    }
}
