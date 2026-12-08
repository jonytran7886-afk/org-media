# Security Specification — Master Project Tracker Firestore Rules

## 1. Data Invariants
1. **Default Deny**: No document in Firestore is readable or writable unless an explicit rule grants access.
2. **User Isolation & PII Protection**: `/users/{userId}` documents contain `email` and `displayName` and are strictly readable/writable only by the owning verified user (`request.auth.uid == userId`) or a verified bootstrapped admin. Blanket `list` on `/users` is forbidden.
3. **Master Gate**: Subcollections `/users/{userId}/trackerProjects/{projectId}` and `/users/{userId}/trackerMeta/{metaId}` require the parent `/users/{userId}` document to exist on single-document operations (`create`, `update`, `delete`).
4. **Identity Integrity**: Every document must bind `uid` / `ownerId` strictly to `request.auth.uid`, and `ownerId`/`projectId`/`createdAt` are immutable after creation.
5. **Verified Users & Server Time**: All writes require `request.auth != null && request.auth.token.email_verified == true`, and `createdAt`/`updatedAt` must equal `request.time`.
6. **Strict Schema & Bounds**: Every write validates exact key sets (`hasAll` + `hasOnly`), string `.size()` limits, `projectId` regex `^[A-F][0-9]{2}$`, and allowed status enum values.
7. **Secure List Queries**: `allow list` on `trackerProjects` and `trackerMeta` evaluates `isOwner(userId) && resource.data.ownerId == request.auth.uid` without `get()` or `exists()` lookups.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated Read/Write**: Reading or writing `/users/u1/trackerProjects/A01` with `auth == null`.
2. **Unverified Email Write**: Creating `trackerProjects/A01` with `email_verified: false`.
3. **Cross-User Read**: User `u2` attempting `get` or `list` on `/users/u1/trackerProjects`.
4. **Cross-User Spoofed OwnerId**: User `u1` creating `/users/u1/trackerProjects/A01` with `ownerId: "u2"`.
5. **Shadow / Ghost Field Injection**: Creating or updating `trackerProjects/A01` with extra key `isAdmin: true`.
6. **Oversized Note (Denial of Wallet)**: Writing `note` with length > 500 characters.
7. **Invalid Project ID Poisoning**: Writing to `/users/u1/trackerProjects/INVALID_ID_9999` (fails `^[A-F][0-9]{2}$`).
8. **Invalid Status Enum**: Updating `status` to `"HackStatus"`.
9. **Client-Spoofed Timestamp**: Creating or updating with `updatedAt` set to a past client timestamp instead of `request.time`.
10. **Immutable Field Mutation**: Updating `createdAt` or `ownerId` on an existing `trackerProjects/A01`.
11. **Blanket Users List Scrape**: Signed-in user attempting `list` on `/users`.
12. **Unbounded Array Injection**: Writing `completedTasks` with 25 items (> 20) or `weights` with wrong length (!= 8).

---

# Security Specification — Organic Content Workspace Firestore Rules

## 1. Additional Data Invariants
1. **Owner & Verified User Isolation**: `org_content_items`, `org_content_sources`, `org_content_series`, `org_content_settings`, and subcollection `versions` are readable and writable only by the verified owner (`request.auth.uid == resource.data.ownerId`) or bootstrapped admin.
2. **Master Gate on Subcollection**: `/org_content_items/{itemId}/versions/{versionId}` verifies via `get()` that parent `/org_content_items/{itemId}` belongs to `request.auth.uid`.
3. **Immutable Ownership & Provenance**: `id`, `code`, `ownerId`, `createdAt`, `createdBy`, and `schemaVersion` cannot change after creation.
4. **No Blanket List**: `allow list` on `org_content_*` collections requires `isVerifiedUser() && existing().ownerId == request.auth.uid` (no `get()`/`exists()` inside `allow list`).
5. **Bounded Payloads**: All strings and arrays have explicit `.size()` limits and first-element type validation.

## 2. Content Workspace Attack Payloads Rejected
- Cross-user `get` / `list` / `update` / `delete` on `org_content_items`, `org_content_sources`, `org_content_series`, `org_content_settings`.
- Unverified email or unauthenticated writes.
- Creating `org_content_items` with invalid `code` or `status` outside the 10 allowed statuses.
- Mutating `originalContent`? (No, `originalContent` must remain preserved by client logic, and immutable metadata `id`/`code`/`ownerId`/`createdAt`/`createdBy`/`schemaVersion` is enforced by rules).
- Injecting shadow/ghost keys or oversized > 100KB fields.

---

# Security Specification — ADIGO Legal Compliance Checklist Firestore Rules

## 1. Additional Data Invariants
1. **Owner & Verified User Isolation**: `adigo_legal_items`, `adigo_legal_policies`, and `adigo_legal_history` are readable and writable only by the verified owner (`request.auth.uid == existing().ownerId`) or bootstrapped admin on single-document `get`.
2. **Sensitive Legal & Personal ID Isolation**: Checklist items marked `sensitive: true` (`B01.*`, `B04.*`, `B05.*`) never expose client evidence links/notes to unauthenticated users; server-side Firestore queries require `isVerifiedUser() && existing().ownerId == request.auth.uid`.
3. **Immutable Audit Trail**: `adigo_legal_history` records are strictly append-only (`allow update: if false; allow delete: if false;`) and require `createdAt == request.time`.
4. **Strict Enum & Applicability Rules**: `status` must belong to the 6 valid compliance statuses, `applicability` to the 5 allowed values, and `Không áp dụng` requires a non-empty `naReason` enforced both client-side and in Firestore rules (`data.status != 'Không áp dụng' || data.naReason.size() >= 3`).
5. **No Blanket List & Bounded Payloads**: `allow list` enforces `isVerifiedUser() && existing().ownerId == request.auth.uid`; all strings and `evidences` arrays (max 20 items) have explicit `.size()` bounds.

## 2. ADIGO Legal Attack Payloads Rejected (PERMISSION_DENIED)
- Unauthenticated or unverified-email `get`, `list`, `create`, `update`, or `delete` on `adigo_legal_items`, `adigo_legal_policies`, or `adigo_legal_history`.
- Cross-user `ownerId` spoofing on `create` or mutating `ownerId`/`itemCode`/`createdAt` on `update`.
- Setting `status: "Không áp dụng"` with empty `naReason: ""`.
- Modifying or deleting an existing `adigo_legal_history` audit entry.
- Injecting > 20 evidences or > 10KB strings or shadow keys (`isApprovedByAdmin: true`).

