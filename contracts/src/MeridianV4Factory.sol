// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { DeepToken } from "./DeepToken.sol";
import { Currency, PoolId, PoolIdLibrary, PoolKey, IPoolManager } from "./interfaces/IUniswapV4.sol";
import { MeridianV4Hook } from "./MeridianV4Hook.sol";

/// @title MeridianV4Factory
/// @notice Permissionless Uniswap V4 token launcher for MERIDIAN on Ink Mainnet.
/// Deploys a plain ERC-20 token, initializes a V4 pool on the official Ink PoolManager
/// with MeridianV4Hook attached (dynamic anti-snipe fee + 60/40 creator split + 72h social claims).
contract MeridianV4Factory {
    using PoolIdLibrary for PoolKey;

    uint24 public constant DYNAMIC_FEE_FLAG = 0x800000;
    int24 public constant DEFAULT_TICK_SPACING = 60;

    IPoolManager public immutable poolManager;
    MeridianV4Hook public immutable hook;

    struct LaunchRecordV4 {
        address token;
        address quoteToken;
        PoolId poolId;
        address creator;
        uint24 baseFee;
        bool antiSnipe;
        bytes32 socialHash;
        string socials;
        uint64 launchedAt;
    }

    LaunchRecordV4[] public launches;
    mapping(address => uint256) public tokenToLaunchIndex;

    event TokenLaunchedV4(
        address indexed token,
        address indexed quoteToken,
        PoolId indexed poolId,
        address creator,
        string name,
        string symbol,
        uint256 totalSupply,
        uint24 baseFee,
        bool antiSnipe,
        bytes32 socialHash,
        string socials
    );

    error InvalidParams();

    constructor(address _poolManager, address _hook) {
        if (_poolManager == address(0) || _hook == address(0)) revert InvalidParams();
        poolManager = IPoolManager(_poolManager);
        hook = MeridianV4Hook(_hook);
    }

    struct LaunchParamsV4 {
        string name;
        string symbol;
        string imageURI;
        string description;
        uint256 totalSupply;
        address quoteToken;
        uint160 initialSqrtPriceX96;
        uint24 baseFee; // hundredths of a bip (10_000 = 1%)
        bool antiSnipe;
        address creatorRecipient; // 0x0 if routing to socialHash
        bytes32 socialHash; // optional keccak256("x:handle" | "kick:handle" | "twitch:handle" | "github:handle")
        string socials; // JSON metadata
    }

    function launchTokenV4(LaunchParamsV4 calldata p) external returns (address tokenAddr, PoolId poolId) {
        if (bytes(p.name).length == 0 || bytes(p.symbol).length == 0) revert InvalidParams();
        if (p.quoteToken == address(0) || p.totalSupply == 0 || p.initialSqrtPriceX96 == 0) revert InvalidParams();

        DeepToken token = new DeepToken(
            p.name,
            p.symbol,
            p.imageURI,
            p.description,
            p.socials,
            msg.sender,
            p.quoteToken,
            p.totalSupply
        );
        tokenAddr = address(token);

        (address c0, address c1) = tokenAddr < p.quoteToken
            ? (tokenAddr, p.quoteToken)
            : (p.quoteToken, tokenAddr);

        PoolKey memory key = PoolKey({
            currency0: Currency.wrap(c0),
            currency1: Currency.wrap(c1),
            fee: DYNAMIC_FEE_FLAG,
            tickSpacing: DEFAULT_TICK_SPACING,
            hooks: address(hook)
        });

        poolId = hook.registerPool(key, p.baseFee, p.antiSnipe, p.creatorRecipient, p.socialHash);
        poolManager.initialize(key, p.initialSqrtPriceX96);

        uint256 idx = launches.length;
        launches.push(
            LaunchRecordV4({
                token: tokenAddr,
                quoteToken: p.quoteToken,
                poolId: poolId,
                creator: msg.sender,
                baseFee: p.baseFee,
                antiSnipe: p.antiSnipe,
                socialHash: p.socialHash,
                socials: p.socials,
                launchedAt: uint64(block.timestamp)
            })
        );
        tokenToLaunchIndex[tokenAddr] = idx + 1;

        emit TokenLaunchedV4(
            tokenAddr,
            p.quoteToken,
            poolId,
            msg.sender,
            p.name,
            p.symbol,
            p.totalSupply,
            p.baseFee,
            p.antiSnipe,
            p.socialHash,
            p.socials
        );
    }

    function totalLaunches() external view returns (uint256) {
        return launches.length;
    }
}
