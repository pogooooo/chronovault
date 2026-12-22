// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// Sepolia test project. Only public metadata belongs here.
contract TimeCapsule {
    struct Capsule {
        address author;
        address recipient;
        uint64 unlockAt;
        uint64 openedAt;
        bytes32 digest;
        string cid;
    }
    mapping(bytes32 => Capsule) public capsules;
    mapping(address => bytes32[]) private index;
    event CapsuleCreated(bytes32 indexed id, address indexed author, address indexed recipient, uint64 unlockAt);
    event CapsuleOpened(bytes32 indexed id, address indexed recipient, uint64 openedAt);
    error Invalid();
    error Exists();
    error Locked();
    error AlreadyOpened();

    function createCapsule(bytes32 salt, address recipient, uint64 unlockAt, bytes32 digest, string calldata cid)
        external returns (bytes32 id)
    {
        if (recipient == address(0) || unlockAt <= block.timestamp ||
            unlockAt > 253402300799 || digest == bytes32(0) || !validCid(bytes(cid))) revert Invalid();
        id = keccak256(abi.encode(msg.sender, salt));
        if (capsules[id].author != address(0)) revert Exists();
        capsules[id] = Capsule(msg.sender, recipient, unlockAt, 0, digest, cid);
        index[msg.sender].push(id);
        if (msg.sender != recipient) index[recipient].push(id);
        emit CapsuleCreated(id, msg.sender, recipient, unlockAt);
    }

    // Public CIDv1, lowercase base32 only. File integrity is checked against digest on read.
    function validCid(bytes calldata value) private pure returns (bool) {
        if (value.length < 32 || value.length > 99 || value[0] != "b") return false;
        for (uint256 i = 1; i < value.length; ++i) {
            bytes1 c = value[i];
            if (!(c >= "a" && c <= "z") && !(c >= "2" && c <= "7")) return false;
        }
        return true;
    }

    function count(address user) external view returns (uint256) { return index[user].length; }
    function idAt(address user, uint256 i) external view returns (bytes32) { return index[user][i]; }

    function canUnlock(bytes32 id, address user) public view returns (bool) {
        Capsule storage c = capsules[id];
        return user != address(0) && user == c.recipient && block.timestamp >= c.unlockAt;
    }

    // Records the first opening request, not proof someone read the letter.
    function revealCapsule(bytes32 id) external {
        if (!canUnlock(id, msg.sender)) revert Locked();
        Capsule storage c = capsules[id];
        if (c.openedAt != 0) revert AlreadyOpened();
        c.openedAt = uint64(block.timestamp);
        emit CapsuleOpened(id, msg.sender, c.openedAt);
    }
}
