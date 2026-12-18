# DisciplineOS Security Specification (Phase 0)

## 1. Data Invariants
1. **Strict User Ownership**: Every document under `/users/{userId}/...` can only be read, listed, created, updated, or deleted by the authenticated, email-verified user whose `request.auth.uid == userId`.
2. **Identity Integrity**: Every document containing `userId` or `uid` must match `userId` in the path AND `request.auth.uid`, and these ownership fields are immutable on update.
3. **Path Variable Hardening**: All document IDs (`userId`, `routineId`, `templateId`, `instanceId`, `date`, `entryId`, `achievementId`, `recId`) must pass `isValidId(id)` (`^[a-zA-Z0-9_\\-]+$`, length `<= 128`).
4. **Volumetric & Type Bounds**: Every string has explicit `.size()` upper bounds matching `firebase-blueprint.json`; every array is bounded (`focusGoals <= 12`, `weekdays <= 7`, `activities <= 30`).
5. **Temporal Integrity**: `createdAt` equals `request.time` on creation and is immutable on update; `updatedAt` equals `request.time` on creation and update.
6. **Verified Identity**: All read/write operations require `request.auth != null && request.auth.token.email_verified == true`.
7. **Historical Immutability**: Activity instances preserve their `date`, `routineId`, `activityId`, and `createdAt` across status updates (`pending`, `completed`, `missed`, `skipped`).
8. **Zero Shadow Fields**: Every `create` checks `keys().hasAll(...) && keys().hasOnly(...)`; every `update` checks `affectedKeys().hasOnly(...)` inside named action branches.

## 2. Dirty Dozen Attack Payloads (Expected: PERMISSION_DENIED)
1. **Cross-User Read**: User B attempts `get(/users/userA/routines/r1)` -> DENIED (`uid != userId`).
2. **Cross-User List**: User B attempts `list(/users/userA/activityInstances)` -> DENIED.
3. **UID Spoofing on Create**: User A writes `/users/userA/routines/r1` with `userId: "userB"` -> DENIED.
4. **Shadow Field Injection**: User A creates routine with extra `{ isAdmin: true, role: "superadmin" }` -> DENIED (`hasOnly`).
5. **Unverified Email Write**: User with `email_verified: false` attempts to create profile -> DENIED.
6. **ID Poisoning**: User A writes `/users/userA/routines/${"a".repeat(300)}` -> DENIED (`isValidId`).
7. **Client Timestamp Forgery**: User A writes routine with `createdAt: Timestamp(2020-01-01)` instead of `serverTimestamp()` -> DENIED (`== request.time`).
8. **Immutable Ownership Mutation**: User A updates routine changing `userId` or `createdAt` -> DENIED.
9. **Array Exhaustion (Denial of Wallet)**: User A writes routine with `activities` array of 100 items -> DENIED (`<= 30`).
10. **Invalid Status Enum**: User A updates `activityInstance` with `status: "hacked"` -> DENIED.
11. **Oversized Journal Payload**: User A writes `journalEntries` with `wentWell` of 10,000 chars -> DENIED (`<= 2000`).
12. **Unscoped Root Write**: Any user attempts write to `/routines/r1` or `/users/userA/unknownCollection/doc1` -> DENIED (catch-all `allow read, write: if false`).
