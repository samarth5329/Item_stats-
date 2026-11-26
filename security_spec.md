# FoodWise Phase 2 Security Specification

## 1. Data Invariants
1. Every `users/{userId}` document belongs strictly to the authenticated user (`request.auth.uid == userId`) and cannot contain arbitrary shadow fields or cross-user UID spoofing.
2. Every `shops/{shopId}` document must be created atomically alongside its initial owner membership document `shops/{shopId}/members/{ownerUid}`.
3. A shop's `ownerUid` and `createdAt` fields are immutable after creation; non-owners cannot read, list, update, or delete another shop's profile.
4. A shop member cannot self-escalate their `role` or set `active: true` without being the verified shop owner (`shops/{shopId}.ownerUid == request.auth.uid`).
5. All string fields enforce bounded `.size()` limits, bounded arrays enforce `.size() <= MAX` and first-element type validation, and timestamps strictly match `request.time`.

## 2. The "Dirty Dozen" Attack Payloads (Must All Return PERMISSION_DENIED)
1. **Unauthenticated Read/Write**: Reading or writing `users/u1` or `shops/s1` with `auth == null`.
2. **Cross-User Profile Read**: User `u2` attempting `get` on `users/u1`.
3. **UID Spoofing on Profile Create**: User `u2` writing `users/u2` with `uid: "u1"`.
4. **Shadow Field Injection**: User `u1` creating `users/u1` with extra ghost field `isAdmin: true`.
5. **Cross-Shop Read**: Authenticated user `u2` reading `shops/shop_of_u1`.
6. **Blanket Shop List Scraping**: User `u2` running `list` on `/shops` without filtering `where("ownerUid", "==", "u2")`.
7. **Shop Owner Hijack on Create**: User `u2` creating `shops/s2` with `ownerUid: "u1"`.
8. **Orphan Shop Without Member**: Creating `shops/s2` standalone without atomically creating `shops/s2/members/{uid}` in the same batch.
9. **Owner Transfer Attack**: Updating `shops/s1` to change `ownerUid` or `createdAt`.
10. **Role Self-Escalation**: A `staff` member updating `shops/s1/members/{staffUid}` to `role: "owner"`.
11. **Oversized String / Resource Poisoning**: Injecting a 2KB string into `shopId` path or `shop.name`.
12. **Client-Forged Timestamp**: Creating or updating a shop with a backdated `createdAt`/`updatedAt` timestamp instead of `serverTimestamp()`.
