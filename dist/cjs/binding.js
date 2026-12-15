"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.BINDING_RESULTS = exports.BINDING_KINDS = void 0;
exports.parseConditions = parseConditions;
exports.serializeConditions = serializeConditions;
exports.authMessage = authMessage;
exports.certId = certId;
exports.createAuthTag = createAuthTag;
exports.verifyAuthTag = verifyAuthTag;
exports.createAcceptance = createAcceptance;
exports.verifyAcceptance = verifyAcceptance;
exports.createRevocation = createRevocation;
exports.checkBinding = checkBinding;
exports.approvalMessage = approvalMessage;
exports.createApproval = createApproval;
exports.approvalEvent = approvalEvent;
exports.verifyApproval = verifyApproval;
/**
 * Owner binding (SPEC §7, optional): a NIP-OA owner certificate, an optional agent acceptance,
 * an owner-signed revocation record, and an optional per-action approval.
 *
 * Every domain string, kind number and result value lives in this file. Verifiers never throw,
 * read own data properties only, never read the clock and do no I/O. Only the builders
 * (`create*`, `serializeConditions`, `approvalEvent`) throw, with `TypeError`, on bad input.
 *
 * @packageDocumentation
 */
const secp256k1_js_1 = require("@noble/curves/secp256k1.js");
const sha2_js_1 = require("@noble/hashes/sha2.js");
const utils_js_1 = require("@noble/hashes/utils.js");
/** NIP-OA domain separator (fixed by NIP-OA). */
const AUTH_PREFIX = 'nostr:agent-auth:';
/** Domain separator for the certificate id (§7.2). */
const CERT_PREFIX = 'nostr:agent-auth-cert:';
/** Domain separator for a per-action approval (§7.6). */
const APPROVE_PREFIX = 'nostr:agent-approve:';
/**
 * Event kinds used by the binding. PROVISIONAL: regular kinds chosen for private use, not
 * registered and not proposed as a NIP. They may change before 1.0.
 */
exports.BINDING_KINDS = Object.freeze({ acceptance: 4171, revocation: 4172, approval: 4173 });
/** Every result {@link checkBinding} can return. Anything other than `'valid'` means "do not trust". */
exports.BINDING_RESULTS = Object.freeze(['valid', 'revoked', 'expired', 'invalid', 'conditions-not-met']);
// ---------------------------------------------------------------------------------------------
// Internal helpers (never throw)
// ---------------------------------------------------------------------------------------------
const HEX = /^[0-9a-f]*$/;
const MAX_U32 = 4294967295;
function isHex(s, len) {
    return typeof s === 'string' && s.length === len && HEX.test(s);
}
/** Own data property only: inherited fields and getters never count. */
function own(o, k) {
    if (o === null || typeof o !== 'object')
        return undefined;
    const d = Object.getOwnPropertyDescriptor(o, k);
    return d && 'value' in d ? d.value : undefined;
}
function sha256Hex(s) {
    return (0, utils_js_1.bytesToHex)((0, sha2_js_1.sha256)((0, utils_js_1.utf8ToBytes)(s)));
}
/** Snapshot a tags array into plain string arrays, or null if it is not one. */
function snapshotTags(t) {
    if (!Array.isArray(t))
        return null;
    const out = [];
    for (let i = 0; i < t.length; i++) {
        const tag = own(t, String(i));
        if (!Array.isArray(tag))
            return null;
        const row = [];
        for (let j = 0; j < tag.length; j++) {
            const v = own(tag, String(j));
            if (typeof v !== 'string')
                return null;
            row.push(v);
        }
        out.push(row);
    }
    return out;
}
function eventId(e) {
    return sha256Hex(JSON.stringify([0, e.pubkey, e.created_at, e.kind, e.tags, e.content]));
}
/** Snapshot and fully verify a NIP-01 event (shape, id, signature). Returns null when invalid. */
function readEvent(ev) {
    try {
        const id = own(ev, 'id');
        const pubkey = own(ev, 'pubkey');
        const created_at = own(ev, 'created_at');
        const kind = own(ev, 'kind');
        const content = own(ev, 'content');
        const sig = own(ev, 'sig');
        const tags = snapshotTags(own(ev, 'tags'));
        if (!isHex(id, 64) || !isHex(pubkey, 64) || !isHex(sig, 128) || tags === null)
            return null;
        if (typeof content !== 'string')
            return null;
        if (typeof created_at !== 'number' || !Number.isSafeInteger(created_at) || created_at < 0)
            return null;
        if (typeof kind !== 'number' || !Number.isInteger(kind) || kind < 0 || kind > 65535)
            return null;
        const e = { id, pubkey, created_at, kind, tags, content, sig };
        if (eventId(e) !== id)
            return null;
        return secp256k1_js_1.schnorr.verify((0, utils_js_1.hexToBytes)(sig), (0, utils_js_1.hexToBytes)(id), (0, utils_js_1.hexToBytes)(pubkey)) ? e : null;
    }
    catch {
        return null;
    }
}
function schnorrOk(sigHex, msg, pubHex) {
    try {
        return secp256k1_js_1.schnorr.verify((0, utils_js_1.hexToBytes)(sigHex), msg, (0, utils_js_1.hexToBytes)(pubHex));
    }
    catch {
        return false;
    }
}
function tagsNamed(tags, name) {
    return tags.filter((t) => t[0] === name);
}
/** The single value of a tag that must appear exactly once with exactly two elements. */
function single(tags, name) {
    const t = tagsNamed(tags, name);
    return t.length === 1 && t[0].length === 2 ? t[0][1] : null;
}
// ---------------------------------------------------------------------------------------------
// Builder helpers (throw TypeError)
// ---------------------------------------------------------------------------------------------
function secretBytes(s, what) {
    const b = s instanceof Uint8Array ? s : isHex(s, 64) ? (0, utils_js_1.hexToBytes)(s) : null;
    if (b === null || b.length !== 32)
        throw new TypeError(`${what} must be 32 bytes or 64 lowercase hex`);
    try {
        secp256k1_js_1.schnorr.getPublicKey(b);
    }
    catch {
        throw new TypeError(`${what} is not a valid secp256k1 secret key`);
    }
    return b;
}
function pubOf(secret) {
    return (0, utils_js_1.bytesToHex)(secp256k1_js_1.schnorr.getPublicKey(secret));
}
function needHex(s, len, what) {
    if (!isHex(s, len))
        throw new TypeError(`${what} must be ${len} lowercase hex characters`);
    return s;
}
function needTime(t) {
    if (typeof t !== 'number' || !Number.isSafeInteger(t) || t < 0) {
        throw new TypeError('createdAt must be a non-negative integer (unix seconds)');
    }
    return t;
}
function signEvent(secret, body, opts) {
    const pubkey = pubOf(secret);
    const id = eventId({ pubkey, ...body });
    const sig = (0, utils_js_1.bytesToHex)(secp256k1_js_1.schnorr.sign((0, utils_js_1.hexToBytes)(id), secret, opts?.auxRand));
    return { id, pubkey, ...body, sig };
}
// ---------------------------------------------------------------------------------------------
// §7.1 Conditions (NIP-OA grammar)
// ---------------------------------------------------------------------------------------------
const CLAUSE = /^(kind=|created_at<|created_at>)(0|[1-9][0-9]{0,9})$/;
/**
 * Parse a NIP-OA conditions string. `''` gives `[]`. Returns `null` for anything off-grammar:
 * whitespace, empty clauses, unknown names, non-canonical decimals or out-of-range values.
 */
function parseConditions(s) {
    if (typeof s !== 'string')
        return null;
    if (s === '')
        return [];
    const out = [];
    for (const part of s.split('&')) {
        const m = CLAUSE.exec(part);
        if (!m)
            return null;
        const v = Number(m[2]);
        if (m[1] === 'kind=') {
            if (v > 65535)
                return null;
            out.push({ k: 'kind', v });
        }
        else {
            if (v > MAX_U32)
                return null;
            out.push({ k: m[1] === 'created_at<' ? 'created_at<' : 'created_at>', v });
        }
    }
    return out;
}
/** Serialize clauses into a NIP-OA conditions string, in the order given. Throws `TypeError` if invalid. */
function serializeConditions(clauses) {
    if (!Array.isArray(clauses))
        throw new TypeError('clauses must be an array');
    const s = clauses.map((c) => `${c.k === 'kind' ? 'kind=' : c.k}${c.v}`).join('&');
    const back = parseConditions(s);
    if (back === null || back.length !== clauses.length || back.some((c, i) => c.k !== clauses[i].k || c.v !== clauses[i].v)) {
        throw new TypeError('invalid conditions');
    }
    return s;
}
function conditionsMatch(clauses, e) {
    let kindOk = true;
    let afterOk = true;
    let beforeOk = true;
    for (const c of clauses) {
        if (c.k === 'kind' && e.kind !== c.v)
            kindOk = false;
        if (c.k === 'created_at>' && !(e.created_at > c.v))
            afterOk = false;
        if (c.k === 'created_at<' && !(e.created_at < c.v))
            beforeOk = false;
    }
    return { kindOk, afterOk, beforeOk };
}
// ---------------------------------------------------------------------------------------------
// §7.1-7.2 Certificate (NIP-OA auth tag)
// ---------------------------------------------------------------------------------------------
/** The NIP-OA signed message: `SHA256("nostr:agent-auth:" || agentPubkey || ":" || conditions)`. */
function authMessage(agentPubkey, conditions) {
    return (0, sha2_js_1.sha256)((0, utils_js_1.utf8ToBytes)(`${AUTH_PREFIX}${agentPubkey}:${conditions}`));
}
/** Certificate id (§7.2): `hex(SHA256("nostr:agent-auth-cert:" || owner || ":" || agent || ":" || conditions))`. */
function certId(owner, agent, conditions) {
    return sha256Hex(`${CERT_PREFIX}${owner}:${agent}:${conditions}`);
}
/**
 * Build a NIP-OA `auth` tag: the owner authorizes `agentPubkey` under `conditions` (verbatim).
 * Throws `TypeError` on bad keys, owner equal to agent, or conditions off the NIP-OA grammar.
 */
function createAuthTag(ownerSecret, agentPubkey, conditions = '', opts) {
    const sk = secretBytes(ownerSecret, 'ownerSecret');
    const agent = needHex(agentPubkey, 64, 'agentPubkey');
    const owner = pubOf(sk);
    if (owner === agent)
        throw new TypeError('owner key must differ from agent key');
    if (parseConditions(conditions) === null)
        throw new TypeError('conditions are not valid NIP-OA conditions');
    const sig = (0, utils_js_1.bytesToHex)(secp256k1_js_1.schnorr.sign(authMessage(agent, conditions), sk, opts?.auxRand));
    return ['auth', owner, conditions, sig];
}
/**
 * Verify the NIP-OA `auth` tag on an agent event. Checks the event (id + sig), that there is
 * exactly one `auth` tag, its shape, owner != agent, the conditions grammar and the owner
 * signature. Does NOT evaluate the conditions against the event: {@link checkBinding} does.
 */
function verifyAuthTag(ev) {
    const e = readEvent(ev);
    return e === null ? { ok: false, reason: 'event-invalid' } : authOf(e);
}
function authOf(e) {
    const auth = tagsNamed(e.tags, 'auth');
    if (auth.length === 0)
        return { ok: false, reason: 'no-auth-tag' };
    if (auth.length > 1)
        return { ok: false, reason: 'multiple-auth-tags' };
    const t = auth[0];
    if (t.length !== 4 || !isHex(t[1], 64) || !isHex(t[3], 128))
        return { ok: false, reason: 'malformed-tag' };
    const [, owner, conditions, sig] = t;
    if (owner === e.pubkey)
        return { ok: false, reason: 'self-attestation' };
    const clauses = parseConditions(conditions);
    if (clauses === null)
        return { ok: false, reason: 'bad-conditions' };
    if (!schnorrOk(sig, authMessage(e.pubkey, conditions), owner))
        return { ok: false, reason: 'bad-signature' };
    return { ok: true, owner, agent: e.pubkey, conditions, clauses, certId: certId(owner, e.pubkey, conditions) };
}
// ---------------------------------------------------------------------------------------------
// §7.3 Agent acceptance (optional countersignature)
// ---------------------------------------------------------------------------------------------
/**
 * The agent countersigns a certificate: a kind {@link BINDING_KINDS}.acceptance event carrying the
 * same `auth` tag plus `p` (owner) and `cert` (certificate id) tags. Throws `TypeError` if the tag
 * does not verify for this agent.
 */
function createAcceptance(agentSecret, authTag, createdAt, opts) {
    const sk = secretBytes(agentSecret, 'agentSecret');
    const agent = pubOf(sk);
    const t = snapshotTags([authTag])?.[0];
    if (!t || t.length !== 4 || t[0] !== 'auth' || !isHex(t[1], 64) || !isHex(t[3], 128) || t[1] === agent) {
        throw new TypeError('authTag is not a valid auth tag for this agent');
    }
    if (parseConditions(t[2]) === null || !schnorrOk(t[3], authMessage(agent, t[2]), t[1])) {
        throw new TypeError('authTag is not a valid auth tag for this agent');
    }
    return signEvent(sk, {
        created_at: needTime(createdAt),
        kind: exports.BINDING_KINDS.acceptance,
        tags: [['p', t[1]], t, ['cert', certId(t[1], agent, t[2])]],
        content: '',
    }, opts);
}
/** Verify that `acc` is the agent's valid acceptance of exactly `authTag`. Never throws. */
function verifyAcceptance(authTag, acc) {
    const e = readEvent(acc);
    if (e === null)
        return { ok: false, reason: 'event-invalid' };
    if (e.kind !== exports.BINDING_KINDS.acceptance)
        return { ok: false, reason: 'wrong-kind' };
    const v = authOf(e);
    if (!v.ok)
        return { ok: false, reason: 'bad-auth-tag' };
    const want = snapshotTags([authTag])?.[0];
    const got = ['auth', v.owner, v.conditions, tagsNamed(e.tags, 'auth')[0][3]];
    if (!want || want.length !== 4 || want.some((x, i) => x !== got[i]))
        return { ok: false, reason: 'auth-tag-mismatch' };
    if (single(e.tags, 'cert') !== v.certId || single(e.tags, 'p') !== v.owner)
        return { ok: false, reason: 'cert-mismatch' };
    return { ok: true };
}
// ---------------------------------------------------------------------------------------------
// §7.4-7.5 Revocation and the binding check
// ---------------------------------------------------------------------------------------------
/**
 * Owner-signed revocation (kind {@link BINDING_KINDS}.revocation) of one certificate by id, or of
 * every certificate this owner issued to the agent (`'*'`). Throws `TypeError` on bad input.
 */
function createRevocation(ownerSecret, agentPubkey, cert, opts) {
    const sk = secretBytes(ownerSecret, 'ownerSecret');
    const agent = needHex(agentPubkey, 64, 'agentPubkey');
    if (pubOf(sk) === agent)
        throw new TypeError('owner key must differ from agent key');
    if (cert !== '*')
        needHex(cert, 64, 'cert');
    const reason = opts?.reason;
    if (reason !== undefined && typeof reason !== 'string')
        throw new TypeError('reason must be a string');
    const tags = [['p', agent], ['cert', cert]];
    if (reason)
        tags.push(['reason', reason]);
    return signEvent(sk, { created_at: needTime(opts?.createdAt), kind: exports.BINDING_KINDS.revocation, tags, content: '' }, opts);
}
function revokes(r, owner, agent, cert) {
    const e = readEvent(r);
    if (e === null || e.kind !== exports.BINDING_KINDS.revocation || e.pubkey !== owner)
        return false;
    if (single(e.tags, 'p') !== agent)
        return false;
    const c = single(e.tags, 'cert');
    return c === cert || c === '*';
}
/**
 * Evaluate an agent event's owner binding. Fails closed, in this order:
 * `invalid` (no valid certificate) → `revoked` (any matching owner revocation in
 * `opts.revocations`) → `expired` (a `created_at<` clause fails) → `conditions-not-met`
 * (a `kind` or `created_at>` clause fails) → `valid`. Never throws, never reads the clock.
 * The caller collects `revocations`; the library does no I/O.
 */
function checkBinding(ev, opts) {
    try {
        const e = readEvent(ev);
        if (e === null)
            return 'invalid';
        const v = authOf(e);
        if (!v.ok)
            return 'invalid';
        const revs = own(opts, 'revocations');
        if (Array.isArray(revs)) {
            for (let i = 0; i < revs.length; i++) {
                if (revokes(own(revs, String(i)), v.owner, v.agent, v.certId))
                    return 'revoked';
            }
        }
        const m = conditionsMatch(v.clauses, e);
        if (!m.beforeOk)
            return 'expired';
        if (!m.kindOk || !m.afterOk)
            return 'conditions-not-met';
        return 'valid';
    }
    catch {
        return 'invalid';
    }
}
// ---------------------------------------------------------------------------------------------
// §7.6 Per-action approval (optional)
// ---------------------------------------------------------------------------------------------
/** The approval message: `SHA256("nostr:agent-approve:" || eventId)`. */
function approvalMessage(eventIdHex) {
    return (0, sha2_js_1.sha256)((0, utils_js_1.utf8ToBytes)(`${APPROVE_PREFIX}${eventIdHex}`));
}
/** A detached approval: the approver signs one specific event id. Throws `TypeError` on bad input. */
function createApproval(approverSecret, eventIdHex, opts) {
    const sk = secretBytes(approverSecret, 'approverSecret');
    const id = needHex(eventIdHex, 64, 'eventId');
    return { approver: pubOf(sk), event_id: id, sig: (0, utils_js_1.bytesToHex)(secp256k1_js_1.schnorr.sign(approvalMessage(id), sk, opts?.auxRand)) };
}
/**
 * Wrap a detached approval in a kind {@link BINDING_KINDS}.approval event signed by the approver,
 * for publishing to relays. Tags: `e` (approved event id), `p` (agent), `sig` (approval signature).
 */
function approvalEvent(approverSecret, approval, agentPubkey, createdAt, opts) {
    const sk = secretBytes(approverSecret, 'approverSecret');
    const id = needHex(own(approval, 'event_id'), 64, 'approval.event_id');
    const sig = needHex(own(approval, 'sig'), 128, 'approval.sig');
    const agent = needHex(agentPubkey, 64, 'agentPubkey');
    const approver = pubOf(sk);
    if (own(approval, 'approver') !== approver || !schnorrOk(sig, approvalMessage(id), approver)) {
        throw new TypeError('approval was not made by this approver');
    }
    return signEvent(sk, { created_at: needTime(createdAt), kind: exports.BINDING_KINDS.approval, tags: [['e', id], ['p', agent], ['sig', sig]], content: '' }, opts);
}
/**
 * Verify that `approval` (detached object or approval event) is a signature by the caller-pinned
 * `approver` over the id of the valid event `ev`. The approver must differ from the event author.
 * Never throws.
 */
function verifyApproval(ev, approval, opts) {
    try {
        const e = readEvent(ev);
        const approver = own(opts, 'approver');
        if (e === null || !isHex(approver, 64) || approver === e.pubkey)
            return false;
        let eventIdHex;
        let sig;
        if (own(approval, 'kind') !== undefined) {
            const w = readEvent(approval);
            if (w === null || w.kind !== exports.BINDING_KINDS.approval || w.pubkey !== approver)
                return false;
            eventIdHex = single(w.tags, 'e');
            sig = single(w.tags, 'sig');
        }
        else {
            if (own(approval, 'approver') !== approver)
                return false;
            eventIdHex = own(approval, 'event_id');
            sig = own(approval, 'sig');
        }
        if (eventIdHex !== e.id || !isHex(sig, 128))
            return false;
        return schnorrOk(sig, approvalMessage(e.id), approver);
    }
    catch {
        return false;
    }
}
