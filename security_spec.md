# QuiMo Firestore Security Specification

## 1. Data Invariants
1. **User Isolation & Verified Identity**: All user documents (`/users/{userId}`), mini-models (`/users/{userId}/models/{modelId}`), and execution runs (`/users/{userId}/runs/{runId}`) are strictly private to the verified owner (`request.auth.uid == userId && request.auth.token.email_verified == true`).
2. **Referential Integrity**: A `ModelRun` cannot be created unless its referenced `modelId` exists under `/users/{userId}/models/{modelId}` and the parent model's `lastUsedAt` is atomically updated in the same batch (`getAfter`).
3. **Immutability & Temporal Integrity**: `uid`, `id`, `ownerId`, `modelId`, `createdAt`, and `executedAt` are immutable after creation. All server timestamps (`createdAt`, `updatedAt`, `executedAt`, `lastUsedAt`) must equal `request.time`.
4. **Volumetric Bounds**: Every string, ID, and array (`inputSchema.fields` max 12 items) is strictly bounded to prevent oversized payloads and ghost fields.

## 2. Adversarial "Dirty Dozen" Payloads
1. Unauthenticated read/write to `/users/uidA/models/model1` -> `PERMISSION_DENIED`
2. Unverified email user (`email_verified: false`) writing `/users/uidA/models/model1` -> `PERMISSION_DENIED`
3. Cross-user read/list/write (`uidB` accessing `/users/uidA/models`) -> `PERMISSION_DENIED`
4. Identity spoofing (`uidA` writing `/users/uidA/models/m1` with `ownerId: "uidB"`) -> `PERMISSION_DENIED`
5. Shadow/ghost field injection (`isAdmin: true` or `extra: "x"`) on user/model/run create or update -> `PERMISSION_DENIED`
6. Oversized document ID (>128 chars or invalid chars like `../foo`) -> `PERMISSION_DENIED`
7. Client-forged timestamp (`createdAt` or `executedAt` != `request.time`) -> `PERMISSION_DENIED`
8. Immortal field mutation (`ownerId` or `createdAt` modified on model update) -> `PERMISSION_DENIED`
9. Invalid `outputType` (`"executable_js"`) -> `PERMISSION_DENIED`
10. Unbounded/empty `inputSchema.fields` array (`[]` or 25 items) -> `PERMISSION_DENIED`
11. Orphaned `ModelRun` pointing to a non-existent `modelId` -> `PERMISSION_DENIED`
12. Non-atomic `ModelRun` write that skips updating parent model `lastUsedAt` -> `PERMISSION_DENIED`
