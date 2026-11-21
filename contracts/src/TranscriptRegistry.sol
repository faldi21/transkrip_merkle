// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {MerkleProof} from "@openzeppelin/contracts/utils/cryptography/MerkleProof.sol";

/// @title TranscriptRegistry
/// @notice Registri akar batch transkrip akademik (prototipe RisetMu, Base Sepolia).
///         Kontrak hanya menyimpan akar batch Merkle — tidak ada data pribadi.
///         Lihat docs/PRD.md bagian 6 untuk antarmuka dan perilaku yang diwajibkan.
contract TranscriptRegistry is AccessControl {
    bytes32 public constant ISSUER_ROLE = keccak256("ISSUER_ROLE");

    struct Batch {
        address issuer;
        uint64 anchoredAt;
        uint32 count; // jumlah transkrip dalam batch
        string batchId; // mis. "2027-1"
    }

    mapping(bytes32 => Batch) private _batches;

    event BatchAnchored(bytes32 indexed root, address indexed issuer, string batchId, uint32 count);

    error ZeroRoot();
    error AlreadyAnchored(bytes32 root);
    error EmptyBatch();

    constructor(address admin) {
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
    }

    /// @notice Catat akar batch. Hanya pemegang ISSUER_ROLE.
    ///         Gagal bila root == 0 (ZeroRoot), count == 0 (EmptyBatch), atau
    ///         akar sudah pernah dicatat (AlreadyAnchored). Akar tidak bisa ditimpa.
    function anchorBatch(bytes32 root, string calldata batchId, uint32 count)
        external
        onlyRole(ISSUER_ROLE)
    {
        if (root == bytes32(0)) revert ZeroRoot();
        if (count == 0) revert EmptyBatch();
        if (_batches[root].issuer != address(0)) revert AlreadyAnchored(root);

        // forge-lint: disable-next-line(unsafe-typecast)
        _batches[root] =
            Batch({issuer: msg.sender, anchoredAt: uint64(block.timestamp), count: count, batchId: batchId});

        emit BatchAnchored(root, msg.sender, batchId, count);
    }

    /// @notice Kembalikan metadata batch untuk sebuah akar (nol-nilai bila belum dicatat).
    function getBatch(bytes32 root) external view returns (Batch memory) {
        return _batches[root];
    }

    /// @notice true hanya bila akar tercatat DAN pencatatnya masih memegang ISSUER_ROLE.
    ///         Jika peran penerbit dicabut, akarnya otomatis tidak sah.
    function isValidRoot(bytes32 root) public view returns (bool) {
        address issuer = _batches[root].issuer;
        if (issuer == address(0)) return false;
        return hasRole(ISSUER_ROLE, issuer);
    }

    /// @notice Verifikasi lengkap pengungkapan selektif on-chain lewat eth_call (tanpa gas).
    ///         Cadangan untuk verifikasi off-chain di klien. `leafHash` dihitung klien dengan
    ///         rumus hash StandardMerkleTree, jadi kontrak tidak perlu meng-encode string.
    function verifyDisclosure(
        bytes32 batchRoot,
        bytes32 transcriptId,
        bytes32 transcriptRoot,
        bytes32[] calldata batchProof,
        bytes32 leafHash,
        bytes32[] calldata leafProof
    ) external view returns (bool) {
        // 1. leafProof membawa leafHash ke transcriptRoot.
        if (!MerkleProof.verify(leafProof, transcriptRoot, leafHash)) return false;

        // 2. batchProof membawa daun batch ke batchRoot.
        //    Daun batch = hash StandardMerkleTree dari (transcriptId, transcriptRoot).
        bytes32 batchLeaf = keccak256(bytes.concat(keccak256(abi.encode(transcriptId, transcriptRoot))));
        if (!MerkleProof.verify(batchProof, batchRoot, batchLeaf)) return false;

        // 3. akar batch tercatat oleh penerbit yang masih sah.
        return isValidRoot(batchRoot);
    }
}
