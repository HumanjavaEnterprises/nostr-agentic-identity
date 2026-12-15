/**
 * Event kinds used by the binding. PROVISIONAL: regular kinds chosen for private use, not
 * registered and not proposed as a NIP. They may change before 1.0.
 */
export declare const BINDING_KINDS: Readonly<{
    readonly acceptance: 4171;
    readonly revocation: 4172;
    readonly approval: 4173;
}>;
/** Every result {@link checkBinding} can return. Anything other than `'valid'` means "do not trust". */
export declare const BINDING_RESULTS: readonly ["valid", "revoked", "expired", "invalid", "conditions-not-met"];
/** Result of {@link checkBinding}. */
export type BindingResult = (typeof BINDING_RESULTS)[number];
/** A signed Nostr event (NIP-01). Hex fields are lowercase. */
export interface NostrEvent {
    id: string;
    pubkey: string;
    created_at: number;
    kind: number;
    tags: string[][];
    content: string;
    sig: string;
}
/** One NIP-OA condition clause. */
export type Clause = {
    k: 'kind';
    v: number;
} | {
    k: 'created_at<';
    v: number;
} | {
    k: 'created_at>';
    v: number;
};
/** A NIP-OA `auth` tag: `['auth', ownerPubkeyHex, conditions, sigHex]`. */
export type AuthTag = ['auth', string, string, string];
/** Result of {@link verifyAuthTag}. */
export type AuthTagResult = {
    ok: true;
    owner: string;
    agent: string;
    conditions: string;
    clauses: Clause[];
    certId: string;
} | {
    ok: false;
    reason: 'event-invalid' | 'no-auth-tag' | 'multiple-auth-tags' | 'malformed-tag' | 'self-attestation' | 'bad-conditions' | 'bad-signature';
};
/** Result of {@link verifyAcceptance}. */
export type AcceptanceResult = {
    ok: true;
} | {
    ok: false;
    reason: 'event-invalid' | 'wrong-kind' | 'bad-auth-tag' | 'auth-tag-mismatch' | 'cert-mismatch';
};
/** A detached per-action approval: the approver's signature over one event id. */
export interface Approval {
    approver: string;
    event_id: string;
    sig: string;
}
/** Signing options. Leave `auxRand` unset in production (fresh randomness); tests pass fixed bytes. */
export interface SignOptions {
    auxRand?: Uint8Array;
}
/**
 * Parse a NIP-OA conditions string. `''` gives `[]`. Returns `null` for anything off-grammar:
 * whitespace, empty clauses, unknown names, non-canonical decimals or out-of-range values.
 */
export declare function parseConditions(s: unknown): Clause[] | null;
/** Serialize clauses into a NIP-OA conditions string, in the order given. Throws `TypeError` if invalid. */
export declare function serializeConditions(clauses: readonly Clause[]): string;
/** The NIP-OA signed message: `SHA256("nostr:agent-auth:" || agentPubkey || ":" || conditions)`. */
export declare function authMessage(agentPubkey: string, conditions: string): Uint8Array;
/** Certificate id (§7.2): `hex(SHA256("nostr:agent-auth-cert:" || owner || ":" || agent || ":" || conditions))`. */
export declare function certId(owner: string, agent: string, conditions: string): string;
/**
 * Build a NIP-OA `auth` tag: the owner authorizes `agentPubkey` under `conditions` (verbatim).
 * Throws `TypeError` on bad keys, owner equal to agent, or conditions off the NIP-OA grammar.
 */
export declare function createAuthTag(ownerSecret: Uint8Array | string, agentPubkey: string, conditions?: string, opts?: SignOptions): AuthTag;
/**
 * Verify the NIP-OA `auth` tag on an agent event. Checks the event (id + sig), that there is
 * exactly one `auth` tag, its shape, owner != agent, the conditions grammar and the owner
 * signature. Does NOT evaluate the conditions against the event: {@link checkBinding} does.
 */
export declare function verifyAuthTag(ev: unknown): AuthTagResult;
/**
 * The agent countersigns a certificate: a kind {@link BINDING_KINDS}.acceptance event carrying the
 * same `auth` tag plus `p` (owner) and `cert` (certificate id) tags. Throws `TypeError` if the tag
 * does not verify for this agent.
 */
export declare function createAcceptance(agentSecret: Uint8Array | string, authTag: AuthTag, createdAt: number, opts?: SignOptions): NostrEvent;
/** Verify that `acc` is the agent's valid acceptance of exactly `authTag`. Never throws. */
export declare function verifyAcceptance(authTag: unknown, acc: unknown): AcceptanceResult;
/**
 * Owner-signed revocation (kind {@link BINDING_KINDS}.revocation) of one certificate by id, or of
 * every certificate this owner issued to the agent (`'*'`). Throws `TypeError` on bad input.
 */
export declare function createRevocation(ownerSecret: Uint8Array | string, agentPubkey: string, cert: string, opts: {
    createdAt: number;
    reason?: string;
} & SignOptions): NostrEvent;
/**
 * Evaluate an agent event's owner binding. Fails closed, in this order:
 * `invalid` (no valid certificate) → `revoked` (any matching owner revocation in
 * `opts.revocations`) → `expired` (a `created_at<` clause fails) → `conditions-not-met`
 * (a `kind` or `created_at>` clause fails) → `valid`. Never throws, never reads the clock.
 * The caller collects `revocations`; the library does no I/O.
 */
export declare function checkBinding(ev: unknown, opts?: {
    revocations?: unknown;
}): BindingResult;
/** The approval message: `SHA256("nostr:agent-approve:" || eventId)`. */
export declare function approvalMessage(eventIdHex: string): Uint8Array;
/** A detached approval: the approver signs one specific event id. Throws `TypeError` on bad input. */
export declare function createApproval(approverSecret: Uint8Array | string, eventIdHex: string, opts?: SignOptions): Approval;
/**
 * Wrap a detached approval in a kind {@link BINDING_KINDS}.approval event signed by the approver,
 * for publishing to relays. Tags: `e` (approved event id), `p` (agent), `sig` (approval signature).
 */
export declare function approvalEvent(approverSecret: Uint8Array | string, approval: Approval, agentPubkey: string, createdAt: number, opts?: SignOptions): NostrEvent;
/**
 * Verify that `approval` (detached object or approval event) is a signature by the caller-pinned
 * `approver` over the id of the valid event `ev`. The approver must differ from the event author.
 * Never throws.
 */
export declare function verifyApproval(ev: unknown, approval: unknown, opts: {
    approver: string;
}): boolean;
