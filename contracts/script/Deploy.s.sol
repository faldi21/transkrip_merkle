// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console} from "forge-std/Script.sol";
import {TranscriptRegistry} from "../src/TranscriptRegistry.sol";

/// @notice Deploy TranscriptRegistry ke Base Sepolia. Admin = alamat dari PRIVATE_KEY,
///         sekaligus diberi ISSUER_ROLE. Alamat kontrak ditulis ke
///         deployments/base-sepolia.json.
contract Deploy is Script {
    function run() external {
        uint256 pk = vm.envUint("PRIVATE_KEY");
        address deployer = vm.addr(pk);

        vm.startBroadcast(pk);
        TranscriptRegistry registry = new TranscriptRegistry(deployer);
        registry.grantRole(registry.ISSUER_ROLE(), deployer);
        vm.stopBroadcast();

        console.log("TranscriptRegistry:", address(registry));
        console.log("deployer/admin/issuer:", deployer);

        _writeDeployment(address(registry), deployer);
    }

    function _writeDeployment(address registry, address deployer) internal {
        string memory obj = "deployment";
        vm.serializeUint(obj, "chainId", block.chainid);
        vm.serializeString(obj, "network", "base-sepolia");
        vm.serializeAddress(obj, "registry", registry);
        vm.serializeAddress(obj, "deployer", deployer);
        string memory json = vm.serializeUint(obj, "deployedAt", block.timestamp);

        string memory path = string.concat(vm.projectRoot(), "/../deployments/base-sepolia.json");
        vm.writeJson(json, path);
        console.log("deployment ditulis ke:", path);
    }
}
