# Firestore Security Specification — Worm Arena

## 1. Data Invariants
1. `/leaderboard/{entryId}` is publicly readable (`get`/`list` bounded `limit <= 60`, zero PII) and writable exclusively by the authenticated, email-verified owner (`userId == request.auth.uid`), with `entryId == "${request.auth.uid}_${mode}"` (`mode` in `battle`, `single`, `ranked_battle`, `ranked_single`), and immutable `createdAt`, `userId`, and `mode`.
2. `/player_ranks/{userId}` is publicly readable (`get`/`list` bounded `limit <= 60`, zero PII), belongs exclusively to `userId == request.auth.uid` on write, enforces monotonic progression (`rp`, `playerExp`, `bestScore`, `totalKills`, `totalGames`, `highestLevel`), and caps per-update deltas (`rp <= 50000`, `playerExp <= 100000`).
3. `/worm_market/{ticker}` is publicly readable (`get`/`list` bounded `limit <= 30`, zero PII) and tracks global stock prices (`currentPrice`, `prevPrice`, `dayHigh`, `dayLow`, `totalShares`, `volume`, bounded `priceHistory` up to 12 numeric items). Immutable `ticker`, `skinId`, `basePrice`, and `createdAt`; per-trade price movement is bounded to `[0.7x, 1.4x]` of `existing().currentPrice` and requires `lastTraderUid == request.auth.uid`.
4. `/worm_market_trades/{tradeId}` is a publicly readable, immutable trade ledger (`allow update, delete: if false;`), requires `traderUid == request.auth.uid` on create, and enforces atomic co-execution with `/worm_market/{ticker}` via `getAfter`.
5. `/app_settings/global` is publicly readable via `get` (`allow list, delete: if false;`, zero PII) and writable exclusively by `isAdmin()` (email-verified bootstrapped admin or `/admins/{uid}` holder) with bounded economy parameters (`rankedCoinRatePct` 0.1..100, `rankedKillCoinRatePct` 0.1..25, `luckySpinCostCoins` 10..50000, `betSpinOdds` strict 7-tier map `{p25, p50, p200, p300, p400, p500, p1000}` with each 0..100 and sum > 0, `topUpPackages` strict 5-package map with `baseCoins` 10..1000000, `bonusCoins` 0..500000, `priceIdr` 1000..50000000, `topUpQrisLabel` <= 60 chars, `topUpQrisImage` empty or validated HTTPS/base64 image <= 45000 chars, `topUpQrisNote` <= 160 chars, `stockSellFeePct` 0..30, `withdrawFeePct` 0..30, etc.).
6. `/admins/{userId}` denies all client writes/listings; only the owner can `get` their own doc (`userId == request.auth.uid`).
7. `/lobby_chat/{messageId}` is publicly readable (`get`/`list` bounded `limit <= 80`, zero PII) and stores lobby chat messages (`userId == request.auth.uid`, `text` 1..200 chars, immutable `createdAt == request.time`, no updates allowed, delete restricted to message author or `isAdmin()`).
8. `/lucky_spin_winners/{winnerId}` is publicly readable (`get`/`list` bounded `limit <= 40`, zero PII) so all players can view notable and weekly grand Lucky Spin winners; creates require `isVerifiedUser()`, `userId == request.auth.uid`, valid prize metadata, and `createdAt == request.time`; updates are forbidden; delete is restricted to `isAdmin()` or the winner.
9. All `list` queries enforce bounded `limit` and query-aligned `resource.data` filters.

## 2. Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated Write/List**: Unauthenticated request creating/updating/listing `/leaderboard`, `/player_ranks`, or `/worm_market`.
2. **Unverified Email Write**: Authenticated user with `email_verified: false` writing to any collection.
3. **UID Spoofing**: User `uid1` creating `/player_ranks/uid2` or `/leaderboard/uid2_battle` with `userId: "uid2"`.
4. **Shadow / Ghost Field Injection**: Including extra field `isAdmin: true` or `email: "a@b.com"` in any collection.
5. **Timestamp Forgery**: Providing a client-side `createdAt` or `updatedAt` instead of `serverTimestamp()`.
6. **Rank Inflation Attack**: Updating `/player_ranks/{uid}` with `rp > existing().rp + 50000` or decreasing `rp`.
7. **Market Price Manipulation**: Updating `/worm_market/{ticker}` with `currentPrice > existing().currentPrice * 1.4` or modifying `basePrice` / `skinId`.
8. **Market Deletion**: Attempting to delete `/worm_market/{ticker}`.
9. **Unbounded Array / Query Scraping**: Sending `priceHistory` with `> 12` items or `list` without `limit`.
10. **Oversized String**: Sending `playerName > 16` chars or invalid `skinId` pattern.
11. **Invalid Document ID**: Document ID containing `.` or `$` or `> 128` chars.
12. **Cross-Owner Update / Delete**: User `uid1` modifying or deleting `uid2` rank/leaderboard document.
