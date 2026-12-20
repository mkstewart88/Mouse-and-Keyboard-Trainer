# Security Specification — Input Arcade Firestore Rules

## 1. Data Invariants

1. **Private Profile Isolation**: `/users/{userId}` documents are strictly readable and writable only by the authenticated, email-verified user whose `request.auth.uid == userId`. Listing `/users` is denied (`allow list: if false`).
2. **One Personal-Best Leaderboard Document Per User Per Mode**: `/leaderboard_target/{userId}`, `/leaderboard_maze/{userId}`, `/leaderboard_vector/{userId}`, `/leaderboard_crossfire/{userId}`, `/leaderboard_keystone/{userId}`, `/leaderboard_apex/{userId}`, and `/leaderboard_fps/{userId}` each enforce `userId == request.auth.uid` on write, `mode` matching the collection name, and strictly positive integer `score` bounds (`1..10000000`).
3. **Zero PII on Public Leaderboards**: Leaderboard documents accept only `['userId', 'callsign', 'mode', 'score', 'level', 'precisionMetric', 'createdAt', 'updatedAt']`. Shadow fields like `email`, `isAdmin`, or `role` are rejected via `hasOnly`.
4. **Immutable Ownership & Timestamps**: `uid`/`userId`, `mode`, and `createdAt` cannot be modified after creation. `createdAt == request.time` on create; `updatedAt == request.time` on create and update.
5. **Bounded Numeric & String Values**: `callsign` is 2–16 chars matching `^[A-Za-z0-9 _\\-]+$`. Levels are integers in `1..99`. Scores are integers in `1..10000000`. `precisionMetric` is an integer in `0..100000`.
6. **Verified Email Mandate**: Every write operation requires `request.auth != null && request.auth.token.email_verified == true`.
7. **Secure List Queries**: Public leaderboard list rules evaluate `resource.data.score > 0` explicitly (paired with `where('score', '>', 0), orderBy('score', 'desc'), limit(25)`).

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Identity Spoofing on Profile Create**: Creating `/users/victimUid` as `attackerUid` with `uid: "victimUid"`.
2. **Identity Spoofing on Leaderboard Create**: Creating `/leaderboard_target/attackerUid` with `userId: "victimUid"`.
3. **Shadow Field Injection (Ghost Field)**: Creating `/leaderboard_target/attackerUid` with an extra field `isAdmin: true`.
4. **PII Leak Attempt (Cross-User Profile Read)**: Reading `/users/victimUid` as `attackerUid`.
5. **Unverified Email Write**: Creating `/users/attackerUid` with `email_verified: false`.
6. **Client Timestamp Forgery**: Creating `/leaderboard_target/attackerUid` with a backdated `createdAt` instead of `request.time`.
7. **Immutable Field Tampering**: Updating `/leaderboard_target/attackerUid` to alter `createdAt` or `mode`.
8. **Score Downgrade / Negative Score Poisoning**: Writing `score: -500` or `score: 0` or `score: 9999999999`.
9. **Resource Exhaustion / Callsign Overflow**: Writing a 500-character `callsign` or illegal characters (`<script>`).
10. **Path Variable Poisoning**: Targeting `/leaderboard_target/../../bad$id` with invalid ID characters.
11. **Value Poisoning on Update**: Updating allowed key `score` with a string `"9999"` instead of an integer.
12. **Mode Mismatch Injection**: Writing `mode: "maze"` inside `/leaderboard_target/{userId}`.
