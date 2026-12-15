import { describe, it, expect } from 'vitest';
import { schnorr } from '@noble/curves/secp256k1.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, hexToBytes, utf8ToBytes } from '@noble/hashes/utils.js';
import {
  BINDING_KINDS,
  BINDING_RESULTS,
  approvalEvent,
  authMessage,
  certId,
  checkBinding,
  createAcceptance,
  createApproval,
  createAuthTag,
  createRevocation,
  parseConditions,
  serializeConditions,
  verifyAcceptance,
  verifyApproval,
  verifyAuthTag,
  type AuthTag,
  type NostrEvent,
} from '../src/index.js';
import { binding as B } from './fixtures.mjs';

const zero = { auxRand: new Uint8Array(32) };
const { owner: S1, agent: S2, other: S3 } = B.secrets;
const OWNER = B.nipOa.ownerPubkey;
const AGENT = B.nipOa.agentPubkey;
const OTHER = bytesToHex(schnorr.getPublicKey(hexToBytes(S3)));
const vec = (): NostrEvent => structuredClone(B.nipOa.event) as NostrEvent;

/** Sign an agent event (test-side NIP-01 signer, independent of the library). */
function sign(secret: string, body: Omit<NostrEvent, 'id' | 'pubkey' | 'sig'>): NostrEvent {
  const pubkey = bytesToHex(schnorr.getPublicKey(hexToBytes(secret)));
  const id = bytesToHex(
    sha256(utf8ToBytes(JSON.stringify([0, pubkey, body.created_at, body.kind, body.tags, body.content]))),
  );
  const sig = bytesToHex(schnorr.sign(hexToBytes(id), hexToBytes(secret), zero.auxRand));
  return { id, pubkey, ...body, sig };
}
const agentEvent = (over: Partial<Omit<NostrEvent, 'id' | 'pubkey' | 'sig'>> = {}): NostrEvent =>
  sign(S2, { created_at: 1713956400, kind: 1, tags: vec().tags, content: 'x', ...over });

describe('NIP-OA vector', () => {
  it('derives the vector pubkeys', () => {
    expect(bytesToHex(schnorr.getPublicKey(hexToBytes(S1)))).toBe(OWNER);
    expect(bytesToHex(schnorr.getPublicKey(hexToBytes(S2)))).toBe(AGENT);
  });

  it('signs exactly the spec preimage bytes', () => {
    expect(bytesToHex(sha256(utf8ToBytes(B.nipOa.preimage)))).toBe(B.nipOa.messageHex);
    expect(bytesToHex(authMessage(AGENT, B.nipOa.conditions))).toBe(B.nipOa.messageHex);
  });

  it('verifies the spec auth signature and signed event', () => {
    expect(schnorr.verify(hexToBytes(B.nipOa.authSig), hexToBytes(B.nipOa.messageHex), hexToBytes(OWNER))).toBe(true);
    const r = verifyAuthTag(vec());
    expect(r).toEqual({
      ok: true,
      owner: OWNER,
      agent: AGENT,
      conditions: B.nipOa.conditions,
      clauses: [
        { k: 'kind', v: 1 },
        { k: 'created_at<', v: 1713957000 },
      ],
      certId: B.ownVectors.certId,
    });
    expect(certId(OWNER, AGENT, B.nipOa.conditions)).toBe(B.ownVectors.certId);
  });

  it('createAuthTag is deterministic with zero auxRand and verifies', () => {
    const t = createAuthTag(S1, AGENT, B.nipOa.conditions, zero);
    expect(t).toEqual(['auth', OWNER, B.nipOa.conditions, B.ownVectors.authSigZeroAux]);
    expect(t[3]).not.toBe(B.nipOa.authSig); // different auxRand, both valid
    expect(verifyAuthTag(agentEvent({ tags: [t] })).ok).toBe(true);
    expect(createAuthTag(hexToBytes(S1), AGENT, B.nipOa.conditions, zero)).toEqual(t);
  });

  it('createAuthTag defaults to empty conditions and fresh randomness', () => {
    const a = createAuthTag(S1, AGENT);
    const b = createAuthTag(S1, AGENT);
    expect(a[2]).toBe('');
    expect(a[3]).not.toBe(b[3]);
    expect(checkBinding(agentEvent({ tags: [a], kind: 7 }))).toBe('valid');
  });

  it('createAuthTag throws TypeError on bad input', () => {
    expect(() => createAuthTag(S2, AGENT)).toThrow(TypeError);
    expect(() => createAuthTag(S1, AGENT.toUpperCase())).toThrow(TypeError);
    expect(() => createAuthTag('00'.repeat(32), AGENT)).toThrow(TypeError);
    expect(() => createAuthTag(S1, AGENT, 'kind=01')).toThrow(TypeError);
    expect(() => createAuthTag(new Uint8Array(31), AGENT)).toThrow(TypeError);
  });
});

describe('verifyAuthTag rejections', () => {
  const tag = (): string[] => [...vec().tags[0]];
  const withTags = (tags: string[][]) => agentEvent({ tags });
  it.each([
    ['two auth tags', () => withTags([tag(), tag()]), 'multiple-auth-tags'],
    ['three elements', () => withTags([tag().slice(0, 3)]), 'malformed-tag'],
    ['five elements', () => withTags([[...tag(), 'x']]), 'malformed-tag'],
    ['uppercase owner', () => withTags([['auth', OWNER.toUpperCase(), tag()[2], tag()[3]]]), 'malformed-tag'],
    ['uppercase sig', () => withTags([['auth', OWNER, tag()[2], tag()[3].toUpperCase()]]), 'malformed-tag'],
    ['owner not on curve', () => withTags([['auth', 'f'.repeat(64), tag()[2], tag()[3]]]), 'bad-signature'],
    ['self attestation', () => withTags([['auth', AGENT, tag()[2], tag()[3]]]), 'self-attestation'],
    ['bad conditions', () => withTags([['auth', OWNER, 'kind=1&', tag()[3]]]), 'bad-conditions'],
    ['reordered conditions', () => withTags([['auth', OWNER, 'created_at<1713957000&kind=1', tag()[3]]]), 'bad-signature'],
    ['no auth tag', () => withTags([['p', OWNER]]), 'no-auth-tag'],
    ['tampered id', () => ({ ...vec(), id: '0'.repeat(64) }), 'event-invalid'],
    ['tampered sig', () => ({ ...vec(), sig: '0'.repeat(128) }), 'event-invalid'],
    ['tampered content', () => ({ ...vec(), content: 'y' }), 'event-invalid'],
    ['non-string tag element', () => ({ ...vec(), tags: [['auth', OWNER, 1, tag()[3]]] }), 'event-invalid'],
  ])('%s', (_n, make, reason) => {
    expect(verifyAuthTag(make())).toEqual({ ok: false, reason });
    expect(checkBinding(make())).toBe('invalid');
  });

  it('self attestation with owner secret = agent secret is refused by the builder', () => {
    expect(() => createAuthTag(S2, AGENT, '')).toThrow(TypeError);
  });
});

describe('conditions', () => {
  it.each(B.conditions.valid as string[])('round-trips %j', (s) => {
    const c = parseConditions(s);
    expect(c).not.toBeNull();
    expect(serializeConditions(c!)).toBe(s);
  });
  it.each(B.conditions.invalid as string[])('rejects %j', (s) => {
    expect(parseConditions(s)).toBeNull();
  });
  it('rejects non-strings and bad clause objects', () => {
    expect(parseConditions(1)).toBeNull();
    expect(parseConditions(null)).toBeNull();
    expect(() => serializeConditions([{ k: 'kind', v: 70000 }])).toThrow(TypeError);
    expect(() => serializeConditions([{ k: 'kind', v: 1.5 }])).toThrow(TypeError);
    expect(() => serializeConditions([{ k: 'nope', v: 1 } as never])).toThrow(TypeError);
  });
  it('kind=1&kind=2 parses but can never be met', () => {
    const t = createAuthTag(S1, AGENT, 'kind=1&kind=2', zero);
    expect(checkBinding(agentEvent({ tags: [t], kind: 1 }))).toBe('conditions-not-met');
  });
});

describe('checkBinding', () => {
  const rev = (secret: string, cert: string, extra: Record<string, unknown> = {}) =>
    createRevocation(secret, AGENT, cert, { createdAt: 1713956500, ...zero, ...extra });

  it('vector event is valid', () => expect(checkBinding(vec())).toBe('valid'));
  it('created_at at the bound is expired', () => expect(checkBinding(agentEvent({ created_at: 1713957000 }))).toBe('expired'));
  it('wrong kind is conditions-not-met', () => expect(checkBinding(agentEvent({ kind: 7 }))).toBe('conditions-not-met'));
  it('created_at> failing is conditions-not-met', () => {
    const t = createAuthTag(S1, AGENT, 'created_at>1713956400', zero);
    expect(checkBinding(agentEvent({ tags: [t] }))).toBe('conditions-not-met');
  });
  it('owner revocation by cert id revokes', () =>
    expect(checkBinding(vec(), { revocations: [rev(S1, B.ownVectors.certId, { reason: 'retired' })] })).toBe('revoked'));
  it("owner '*' revocation revokes", () => expect(checkBinding(vec(), { revocations: [rev(S1, '*')] })).toBe('revoked'));
  it('revocation by another key is ignored', () => expect(checkBinding(vec(), { revocations: [rev(S3, '*')] })).toBe('valid'));
  it('revocation of a different cert is ignored', () =>
    expect(checkBinding(vec(), { revocations: [rev(S1, 'a'.repeat(64))] })).toBe('valid'));
  it('revocation for a different agent is ignored', () => {
    const r = createRevocation(S1, OTHER, '*', { createdAt: 1, ...zero });
    expect(checkBinding(vec(), { revocations: [r] })).toBe('valid');
  });
  it('tampered revocation is ignored', () => {
    const r = { ...rev(S1, '*'), created_at: 2 };
    expect(checkBinding(vec(), { revocations: [r] })).toBe('valid');
  });
  it('wrong-kind owner event naming the cert is ignored', () => {
    const r = sign(S1, { created_at: 1, kind: 1, tags: [['p', AGENT], ['cert', '*']], content: '' });
    expect(checkBinding(vec(), { revocations: [r] })).toBe('valid');
  });
  it('garbage revocations are skipped', () => {
    expect(checkBinding(vec(), { revocations: [null, 1, 'x', {}, [], { kind: 4172 }] })).toBe('valid');
    expect(checkBinding(vec(), { revocations: 'nope' as never })).toBe('valid');
  });
  it('revoked takes precedence over expired', () => {
    expect(checkBinding(agentEvent({ created_at: 1713957001 }), { revocations: [rev(S1, '*')] })).toBe('revoked');
  });
  it('createRevocation validates input', () => {
    expect(() => createRevocation(S1, AGENT, 'nope', { createdAt: 1 })).toThrow(TypeError);
    expect(() => createRevocation(S2, AGENT, '*', { createdAt: 1 })).toThrow(TypeError);
    expect(() => createRevocation(S1, AGENT, '*', { createdAt: -1 })).toThrow(TypeError);
    const r = rev(S1, '*');
    expect(r.kind).toBe(BINDING_KINDS.revocation);
    expect(r.tags).toEqual([
      ['p', AGENT],
      ['cert', '*'],
    ]);
  });
  it('result list is frozen and complete', () => {
    expect(BINDING_RESULTS).toEqual(['valid', 'revoked', 'expired', 'invalid', 'conditions-not-met']);
    expect(Object.isFrozen(BINDING_RESULTS)).toBe(true);
    expect(Object.isFrozen(BINDING_KINDS)).toBe(true);
  });
});

describe('agent acceptance', () => {
  const tag = vec().tags[0] as AuthTag;
  it('agent countersignature verifies', () => {
    const acc = createAcceptance(S2, tag, 1713956000, zero);
    expect(acc.kind).toBe(BINDING_KINDS.acceptance);
    expect(acc.pubkey).toBe(AGENT);
    expect(acc.tags).toEqual([['p', OWNER], tag, ['cert', B.ownVectors.certId]]);
    expect(verifyAcceptance(tag, acc)).toEqual({ ok: true });
  });
  it('fails when signed by a key the tag was not issued to', () => {
    expect(() => createAcceptance(S3, tag, 1)).toThrow(TypeError);
    const forged = sign(S3, { created_at: 1, kind: BINDING_KINDS.acceptance, tags: [['p', OWNER], tag, ['cert', B.ownVectors.certId]], content: '' });
    expect(verifyAcceptance(tag, forged)).toEqual({ ok: false, reason: 'bad-auth-tag' });
  });
  it('fails on a cert mismatch', () => {
    const bad = sign(S2, { created_at: 1, kind: BINDING_KINDS.acceptance, tags: [['p', OWNER], tag, ['cert', 'b'.repeat(64)]], content: '' });
    expect(verifyAcceptance(tag, bad)).toEqual({ ok: false, reason: 'cert-mismatch' });
  });
  it('fails for a different certificate or wrong kind', () => {
    const acc = createAcceptance(S2, tag, 1, zero);
    const other = createAuthTag(S1, AGENT, '', zero);
    expect(verifyAcceptance(other, acc)).toEqual({ ok: false, reason: 'auth-tag-mismatch' });
    expect(verifyAcceptance(tag, vec())).toEqual({ ok: false, reason: 'wrong-kind' });
    expect(verifyAcceptance(tag, { ...acc, sig: '0'.repeat(128) })).toEqual({ ok: false, reason: 'event-invalid' });
  });
});

describe('per-action approval', () => {
  const ev = vec();
  const ap = createApproval(S3, ev.id, zero);
  it('approval by a pinned approver verifies (detached and wrapped)', () => {
    expect(ap.approver).toBe(OTHER);
    expect(verifyApproval(ev, ap, { approver: OTHER })).toBe(true);
    const w = approvalEvent(S3, ap, AGENT, 1713956401, zero);
    expect(w.kind).toBe(BINDING_KINDS.approval);
    expect(verifyApproval(ev, w, { approver: OTHER })).toBe(true);
  });
  it('fails for a different event id', () => {
    const ev2 = agentEvent({ content: 'other' });
    expect(verifyApproval(ev2, ap, { approver: OTHER })).toBe(false);
    expect(verifyApproval(ev2, approvalEvent(S3, ap, AGENT, 1, zero), { approver: OTHER })).toBe(false);
  });
  it('fails when a different approver is pinned', () => {
    expect(verifyApproval(ev, ap, { approver: OWNER })).toBe(false);
    expect(verifyApproval(ev, { ...ap, approver: OWNER }, { approver: OWNER })).toBe(false);
  });
  it('the agent cannot approve its own event', () => {
    const self = createApproval(S2, ev.id, zero);
    expect(verifyApproval(ev, self, { approver: AGENT })).toBe(false);
  });
  it('approvalEvent refuses an approval by another key', () => {
    expect(() => approvalEvent(S1, ap, AGENT, 1)).toThrow(TypeError);
  });
});

describe('robustness: verifiers never throw, read own data properties only', () => {
  const trap = new Proxy(
    {},
    {
      get() {
        throw new Error('trap');
      },
      getOwnPropertyDescriptor() {
        throw new Error('trap');
      },
      ownKeys() {
        throw new Error('trap');
      },
    },
  );
  const inputs: Array<[string, unknown]> = [
    ['null', null],
    ['undefined', undefined],
    ['number', 0],
    ['string', 'x'],
    ['array', []],
    ['object', {}],
    ['trap proxy', trap],
  ];
  it.each(inputs)('%s', (_n, bad) => {
    expect(verifyAuthTag(bad).ok).toBe(false);
    expect(checkBinding(bad)).toBe('invalid');
    // A hostile options object fails closed; plain non-objects are treated as "no revocations".
    expect(checkBinding(vec(), bad as never)).toBe(bad === trap ? 'invalid' : 'valid');
    expect(checkBinding(vec(), { revocations: [bad] })).toBe('valid');
    expect(verifyAcceptance(bad, bad).ok).toBe(false);
    expect(verifyApproval(bad, bad, { approver: OTHER })).toBe(false);
    expect(verifyApproval(vec(), bad, bad as never)).toBe(false);
    expect(parseConditions(bad)).toBeNull();
  });
  it('ignores inherited fields', () => {
    expect(checkBinding(Object.create(vec()))).toBe('invalid');
    const proto = Object.prototype as Record<string, unknown>;
    proto.revocations = [createRevocation(S1, AGENT, '*', { createdAt: 1, ...zero })];
    try {
      expect(checkBinding(vec(), {})).toBe('valid');
    } finally {
      delete proto.revocations;
    }
  });
  it('getter-backed event fields do not count', () => {
    const e = vec() as unknown as Record<string, unknown>;
    const id = e.id;
    delete e.id;
    Object.defineProperty(e, 'id', { get: () => id, enumerable: true });
    expect(checkBinding(e)).toBe('invalid');
  });
});
