// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title TimeCapsule
 * @notice Immutable on-chain time capsule. Once created, nothing can be modified.
 * @dev Data lives on IPFS, encrypted via Lit Protocol. This contract manages access control.
 */
contract TimeCapsule {

    struct Capsule {
        uint256 id;
        address creator;
        string ipfsCID;
        uint256 unlockTime;
        address[] sharedWith;
        bool isRevealed;
    }

    uint256 private _nextId;
    mapping(uint256 => Capsule) private _capsules;
    mapping(address => uint256[]) private _creatorCapsules;
    mapping(address => uint256[]) private _sharedCapsules;

    event CapsuleCreated(
        uint256 indexed id,
        address indexed creator,
        string ipfsCID,
        uint256 unlockTime,
        address[] sharedWith
    );

    event CapsuleRevealed(uint256 indexed id, address indexed revealer, uint256 timestamp);

    error UnlockTimeMustBeFuture();
    error CapsuleNotFound();
    error NotAuthorized();
    error TooEarlyToUnlock(uint256 unlockTime, uint256 currentTime);
    error AlreadyRevealed();

    function createCapsule(
        string calldata _ipfsCID,
        uint256 _unlockTime,
        address[] calldata _sharedWith
    ) external returns (uint256) {
        if (_unlockTime <= block.timestamp) revert UnlockTimeMustBeFuture();

        uint256 id = _nextId++;
        Capsule storage cap = _capsules[id];
        cap.id = id;
        cap.creator = msg.sender;
        cap.ipfsCID = _ipfsCID;
        cap.unlockTime = _unlockTime;
        cap.isRevealed = false;

        for (uint256 i = 0; i < _sharedWith.length; i++) {
            cap.sharedWith.push(_sharedWith[i]);
            _sharedCapsules[_sharedWith[i]].push(id);
        }

        _creatorCapsules[msg.sender].push(id);

        emit CapsuleCreated(id, msg.sender, _ipfsCID, _unlockTime, _sharedWith);
        return id;
    }

    /**
     * @notice Lit Protocol calls this off-chain to verify access conditions.
     * @dev Returns true if caller is authorized AND unlock time has passed.
     */
    function canUnlock(uint256 _id, address _caller) external view returns (bool) {
        Capsule storage cap = _capsules[_id];
        if (bytes(cap.ipfsCID).length == 0) return false;
        if (block.timestamp < cap.unlockTime) return false;
        if (_caller == cap.creator) return true;
        for (uint256 i = 0; i < cap.sharedWith.length; i++) {
            if (cap.sharedWith[i] == _caller) return true;
        }
        return false;
    }

    /**
     * @notice Records the permanent on-chain proof of opening. Gas paid by caller.
     */
    function revealCapsule(uint256 _id) external {
        Capsule storage cap = _capsules[_id];
        if (bytes(cap.ipfsCID).length == 0) revert CapsuleNotFound();
        if (block.timestamp < cap.unlockTime) revert TooEarlyToUnlock(cap.unlockTime, block.timestamp);
        if (cap.isRevealed) revert AlreadyRevealed();

        bool authorized = (msg.sender == cap.creator);
        if (!authorized) {
            for (uint256 i = 0; i < cap.sharedWith.length; i++) {
                if (cap.sharedWith[i] == msg.sender) {
                    authorized = true;
                    break;
                }
            }
        }
        if (!authorized) revert NotAuthorized();

        cap.isRevealed = true;
        emit CapsuleRevealed(_id, msg.sender, block.timestamp);
    }

    function getCapsule(uint256 _id) external view returns (
        uint256 id,
        address creator,
        string memory ipfsCID,
        uint256 unlockTime,
        address[] memory sharedWith,
        bool isRevealed
    ) {
        Capsule storage cap = _capsules[_id];
        return (cap.id, cap.creator, cap.ipfsCID, cap.unlockTime, cap.sharedWith, cap.isRevealed);
    }

    function getCreatorCapsules(address _creator) external view returns (uint256[] memory) {
        return _creatorCapsules[_creator];
    }

    function getSharedCapsules(address _user) external view returns (uint256[] memory) {
        return _sharedCapsules[_user];
    }

    function totalCapsules() external view returns (uint256) {
        return _nextId;
    }
}
