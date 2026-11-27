// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title Stamp
/// @notice Records that a file existed at a point in time, by its SHA-256 hash.
///         The file never leaves the user's computer; only the 32-byte hash is
///         stored. On QoreChain the stamping transaction is sent inside an EVM
///         authorisation window that was opened with a hybrid (secp256k1 +
///         ML-DSA-87) signature, so a stolen classical key alone cannot stamp
///         in the account's name.
contract Stamp {
    struct Record {
        address stamper;
        uint64 time;
        uint64 blockNumber;
        string label;
    }

    /// @notice Labels are short notes such as "contract-v2.pdf".
    uint256 public constant MAX_LABEL_BYTES = 64;

    mapping(bytes32 => Record) private records;

    /// @notice How many hashes each address has stamped.
    mapping(address => uint256) public stampCount;

    event Stamped(bytes32 indexed fileHash, address indexed stamper, uint64 time, string label);

    error EmptyHash();
    error LabelTooLong(uint256 length);
    error AlreadyStamped(bytes32 fileHash, address stamper, uint64 time);

    /// @notice Stamp a file hash. A hash can be stamped only once, so the first
    ///         stamp is the proof of the earliest time.
    function stamp(bytes32 fileHash, string calldata label) external {
        if (fileHash == bytes32(0)) revert EmptyHash();
        if (bytes(label).length > MAX_LABEL_BYTES) revert LabelTooLong(bytes(label).length);
        Record storage r = records[fileHash];
        if (r.stamper != address(0)) revert AlreadyStamped(fileHash, r.stamper, r.time);
        uint64 t = uint64(block.timestamp);
        records[fileHash] = Record(msg.sender, t, uint64(block.number), label);
        stampCount[msg.sender] += 1;
        emit Stamped(fileHash, msg.sender, t, label);
    }

    /// @notice Read the stamp of a hash. stamper is the zero address when the
    ///         hash was never stamped.
    function lookup(bytes32 fileHash)
        external
        view
        returns (address stamper, uint64 time, uint64 blockNumber, string memory label)
    {
        Record storage r = records[fileHash];
        return (r.stamper, r.time, r.blockNumber, r.label);
    }
}
