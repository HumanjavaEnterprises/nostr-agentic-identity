/**
 * nostr-agentic-identity — the thin conformance primitive for the agentic identity standard.
 *
 * The authoritative standard is SPEC.md. This package ships the types, the act-outward gate
 * predicate (§5), a pure structural conformance checker, and the optional owner binding (§7).
 * It does not talk to relays, store keys, render vhaikus, or log anyone in.
 *
 * @packageDocumentation
 */
export { TIERS, CUSTODIES, } from './types.js';
export { canActOutward } from './gate.js';
export { isConformant, describeStandard, } from './conformance.js';
export { BINDING_KINDS, BINDING_RESULTS, parseConditions, serializeConditions, authMessage, certId, createAuthTag, verifyAuthTag, createAcceptance, verifyAcceptance, createRevocation, checkBinding, approvalMessage, createApproval, approvalEvent, verifyApproval, } from './binding.js';
