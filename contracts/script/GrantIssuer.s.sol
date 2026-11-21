// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console} from "forge-std/Script.sol";
import {TranscriptRegistry} from "../src/TranscriptRegistry.sol";

/// @notice Beri atau cabut ISSUER_ROLE ke alamat dari variabel lingkungan.
///         env:
///           PRIVATE_KEY       admin yang menandatangani
///           REGISTRY_ADDRESS  alamat kontrak
///           ISSUER_ADDRESS    alamat target
///           REVOKE            "true" untuk mencabut (selain itu: memberi)
contract GrantIssuer is Script {
    function run() external {
        uint256 pk = vm.envUint("PRIVATE_KEY");
        address registryAddr = vm.envAddress("REGISTRY_ADDRESS");
        address target = vm.envAddress("ISSUER_ADDRESS");
        bool revoke = vm.envOr("REVOKE", false);

        TranscriptRegistry registry = TranscriptRegistry(registryAddr);
        bytes32 role = registry.ISSUER_ROLE();

        vm.startBroadcast(pk);
        if (revoke) {
            registry.revokeRole(role, target);
        } else {
            registry.grantRole(role, target);
        }
        vm.stopBroadcast();

        console.log(revoke ? "ISSUER_ROLE dicabut dari:" : "ISSUER_ROLE diberikan ke:", target);
        console.log("masih memegang peran:", registry.hasRole(role, target));
    }
}
