// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {IAccessControl} from "@openzeppelin/contracts/access/IAccessControl.sol";
import {TranscriptRegistry} from "../src/TranscriptRegistry.sol";

contract TranscriptRegistryTest is Test {
    // Harus sama persis dengan urutan abjad kunci di valid.json/invalid.json supaya
    // vm.parseJson(json) → abi.decode(Case[]) selaras (Foundry mengurutkan kunci).
    struct Case {
        bytes32[] batchProof;
        bytes32 batchRoot;
        bool expected;
        bytes32 leafHash;
        bytes32[] leafProof;
        bytes32 transcriptId;
        bytes32 transcriptRoot;
    }

    // Deklarasi ulang untuk vm.expectEmit.
    event BatchAnchored(bytes32 indexed root, address indexed issuer, string batchId, uint32 count);

    TranscriptRegistry internal registry;
    address internal admin = address(this);
    address internal issuer = address(0x15577E12);
    bytes32 internal realRoot;

    function setUp() public {
        registry = new TranscriptRegistry(admin);
        registry.grantRole(registry.ISSUER_ROLE(), issuer);

        // Akar batch asli dari fixtures; dicatat agar isValidRoot(batchRoot) = true.
        Case[] memory v = _loadCases("valid.json");
        realRoot = v[0].batchRoot;
        vm.prank(issuer);
        registry.anchorBatch(realRoot, "fixtures-2027-1", uint32(v.length));
    }

    // --- Peran: grant & revoke ---

    function test_RoleGrantAndRevoke() public {
        address alice = address(0xA11CE);
        bytes32 role = registry.ISSUER_ROLE();

        assertFalse(registry.hasRole(role, alice));
        registry.grantRole(role, alice);
        assertTrue(registry.hasRole(role, alice));

        // alice yang sudah berperan bisa mencatat.
        vm.prank(alice);
        registry.anchorBatch(bytes32(uint256(0xA1)), "a", 1);

        registry.revokeRole(role, alice);
        assertFalse(registry.hasRole(role, alice));

        // setelah dicabut, alice tidak bisa mencatat lagi.
        vm.prank(alice);
        vm.expectRevert(
            abi.encodeWithSelector(
                IAccessControl.AccessControlUnauthorizedAccount.selector, alice, role
            )
        );
        registry.anchorBatch(bytes32(uint256(0xA2)), "b", 1);
    }

    function test_AnchorRevertsForNonIssuer() public {
        address bob = address(0xB0B);
        bytes32 role = registry.ISSUER_ROLE();
        vm.prank(bob);
        vm.expectRevert(
            abi.encodeWithSelector(
                IAccessControl.AccessControlUnauthorizedAccount.selector, bob, role
            )
        );
        registry.anchorBatch(bytes32(uint256(1)), "x", 1);
    }

    // --- Galat anchorBatch ---

    function test_AnchorRevertsZeroRoot() public {
        vm.prank(issuer);
        vm.expectRevert(TranscriptRegistry.ZeroRoot.selector);
        registry.anchorBatch(bytes32(0), "2027-1", 1);
    }

    function test_AnchorRevertsEmptyBatch() public {
        vm.prank(issuer);
        vm.expectRevert(TranscriptRegistry.EmptyBatch.selector);
        registry.anchorBatch(bytes32(uint256(0xBEEF)), "2027-1", 0);
    }

    function test_AnchorRevertsAlreadyAnchored() public {
        bytes32 root = bytes32(uint256(0xC0DE));
        vm.prank(issuer);
        registry.anchorBatch(root, "2027-1", 10);

        vm.prank(issuer);
        vm.expectRevert(abi.encodeWithSelector(TranscriptRegistry.AlreadyAnchored.selector, root));
        registry.anchorBatch(root, "2027-1", 10);
    }

    // --- Event ---

    function test_AnchorEmitsBatchAnchored() public {
        bytes32 root = bytes32(uint256(0xFEED));
        vm.expectEmit(true, true, false, true);
        emit BatchAnchored(root, issuer, "2027-2", 42);
        vm.prank(issuer);
        registry.anchorBatch(root, "2027-2", 42);

        TranscriptRegistry.Batch memory b = registry.getBatch(root);
        assertEq(b.issuer, issuer);
        assertEq(b.count, uint32(42));
        assertEq(b.batchId, "2027-2");
        assertEq(b.anchoredAt, uint64(block.timestamp));
    }

    // --- isValidRoot setelah peran dicabut ---

    function test_IsValidRootFalseAfterRoleRevoked() public {
        bytes32 root = bytes32(uint256(0xDEAD));
        vm.prank(issuer);
        registry.anchorBatch(root, "2027-1", 5);
        assertTrue(registry.isValidRoot(root));

        // cabut ISSUER_ROLE si pencatat → akar otomatis tidak sah.
        registry.revokeRole(registry.ISSUER_ROLE(), issuer);
        assertFalse(registry.isValidRoot(root));

        // batch tetap tersimpan (hanya validitas yang berubah).
        TranscriptRegistry.Batch memory b = registry.getBatch(root);
        assertEq(b.issuer, issuer);
    }

    function test_IsValidRootFalseForUnanchored() public {
        assertFalse(registry.isValidRoot(bytes32(uint256(0x999))));
    }

    // --- Fixtures lintas bahasa: verifyDisclosure ---

    function test_VerifyDisclosureValidFixtures() public {
        Case[] memory cases = _loadCases("valid.json");
        assertGe(cases.length, 20, "butuh >= 20 kasus valid");
        for (uint256 i = 0; i < cases.length; i++) {
            _assertCase(cases[i], i);
        }
    }

    function test_VerifyDisclosureInvalidFixtures() public {
        Case[] memory cases = _loadCases("invalid.json");
        assertGe(cases.length, 20, "butuh >= 20 kasus tidak valid");
        for (uint256 i = 0; i < cases.length; i++) {
            _assertCase(cases[i], i);
        }
    }

    function _assertCase(Case memory c, uint256 i) internal {
        bool got = registry.verifyDisclosure(
            c.batchRoot, c.transcriptId, c.transcriptRoot, c.batchProof, c.leafHash, c.leafProof
        );
        assertEq(got, c.expected, string.concat("kasus #", vm.toString(i), " tidak cocok"));
    }

    // --- Fuzz anchorBatch ---

    function testFuzz_AnchorBatch(bytes32 root, uint32 count, string calldata batchId) public {
        vm.assume(root != bytes32(0));
        vm.assume(root != realRoot);
        vm.assume(count != 0);

        vm.prank(issuer);
        registry.anchorBatch(root, batchId, count);

        TranscriptRegistry.Batch memory b = registry.getBatch(root);
        assertEq(b.issuer, issuer);
        assertEq(b.count, count);
        assertEq(b.batchId, batchId);
        assertTrue(registry.isValidRoot(root));

        // mencatat ulang akar yang sama selalu ditolak.
        vm.prank(issuer);
        vm.expectRevert(abi.encodeWithSelector(TranscriptRegistry.AlreadyAnchored.selector, root));
        registry.anchorBatch(root, batchId, count);
    }

    // --- util ---

    function _loadCases(string memory name) internal view returns (Case[] memory) {
        string memory path = string.concat(vm.projectRoot(), "/test/fixtures/", name);
        string memory json = vm.readFile(path);
        bytes memory data = vm.parseJson(json);
        return abi.decode(data, (Case[]));
    }
}
