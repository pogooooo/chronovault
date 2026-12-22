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
    mapping(bytes32 => address[]) private guests;
    mapping(bytes32 => mapping(address => bool)) private shared;
    mapping(bytes32 => mapping(address => uint64)) public openedBy;
    event CapsuleCreated(bytes32 indexed id, address indexed author, address indexed recipient, uint64 unlockAt);
    event CapsuleOpened(bytes32 indexed id, address indexed recipient, uint64 openedAt);
    error Invalid();
    error Exists();
    error Locked();
    error AlreadyOpened();

    function createCapsule(bytes32 salt, address recipient, uint64 unlockAt, bytes32 digest, string calldata cid)
        external returns (bytes32 id)
    {
        return create(salt, recipient, unlockAt, digest, cid);
    }

    // A shared letter always includes its author. Direct letters remain recipient-only.
    function createSharedCapsule(bytes32 salt, address[] calldata list, uint64 unlockAt, bytes32 digest, string calldata cid)
        external returns (bytes32 id)
    {
        if (list.length == 0 || list.length > 10) revert Invalid();
        id = create(salt, msg.sender, unlockAt, digest, cid);
        for (uint256 i; i < list.length; ++i) {
            address guest = list[i];
            if (guest == address(0) || guest == msg.sender || shared[id][guest]) revert Invalid();
            guests[id].push(guest);
            shared[id][guest] = true;
            index[guest].push(id);
        }
    }

    function readers(bytes32 id) external view returns (address[] memory) { return guests[id]; }

    function create(bytes32 salt, address recipient, uint64 unlockAt, bytes32 digest, string calldata cid)
        private returns (bytes32 id)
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
        return user != address(0) && (user == c.recipient || shared[id][user]) && block.timestamp >= c.unlockAt;
    }

    // Each authorized wallet independently confirms its first request.
    function revealCapsule(bytes32 id) external {
        if (!canUnlock(id, msg.sender)) revert Locked();
        Capsule storage c = capsules[id];
        if (openedBy[id][msg.sender] != 0) revert AlreadyOpened();
        uint64 nowAt = uint64(block.timestamp);
        openedBy[id][msg.sender] = nowAt;
        if (c.openedAt == 0) c.openedAt = nowAt;
        emit CapsuleOpened(id, msg.sender, nowAt);
    }
}
