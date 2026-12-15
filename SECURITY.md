# Security Policy

## Reporting a vulnerability

Please report security problems privately. Do not open a public issue.

Use GitHub's private reporting: https://github.com/HumanjavaEnterprises/nostr-agentic-identity/security/advisories/new

Please include what is affected, how to reproduce it, and the version you used.

## What to expect

- We acknowledge reports within **3 business days**.
- We give an initial assessment within **7 business days**.
- We agree a disclosure timeline with you before anything is made public, and credit you
  if you wish once a fix is released.

## Supported versions

Security fixes go into the latest published version on npm. Please update before
reporting.

| Version | Supported |
|---|---|
| 0.3.x | Yes |
| Older | No, please update |

## A note on this package's threat model

`nostr-agentic-identity` is a **checker, not an enforcer**. Its exports (`canActOutward`,
`isConformant`) are pure functions over a plain object you supply. They are only as trustworthy as the
object you feed them: the capability-bearing fields (`tier`, `custody`, `verified`, `funded`) MUST be
non-forgeable at the trust boundary where you enforce the gate. Re-load the identity from your store of
record and evaluate it there — never gate an outward action on a caller-supplied or freshly-deserialized
identity object (see SPEC §5). The only runtime dependencies are `@noble/curves` and `@noble/hashes`,
pinned to exact versions and used only by the owner binding (SPEC §7).

## Auth posture the standard mandates (SPEC §6)

The gate is only half the security model; the door is the other half. A conforming implementation of the
standard MUST provide **passwordless-always** access — magic link, QR bearer, or passkey; **never a stored
password**. Auth and intake responses MUST be **enumeration-safe**: identical for a known and an unknown
subject, so an attacker cannot probe which identities exist. And sessions MUST **re-load the identity from
the store of record on every request** rather than trusting a long-lived cached capability, so that
revocation (and any change to the `verified`/`funded`/`custody` fields the gate reads) takes effect
immediately. This package does not implement auth — §6 is out of scope for the thin conformance primitive —
but any system that composes it into a login or session flow is only conformant, and only safe, if it holds
this posture. See SPEC §6 and the reference `nostr-*` auth family.

## Owner binding: what it proves and what it does not (SPEC §7)

- **Backdating.** `created_at` is chosen by the signer. A NIP-OA `created_at<` bound limits the event's
  declared time, not wall-clock time, so an agent key can backdate an event into an expired window.
  Callers that need freshness must enforce it themselves (for example, by receipt time at their own relay).
- **Revocation proves withdrawal, not order.** A revocation shows the owner withdrew a certificate. With no
  trusted timestamp it cannot show which events were signed before the withdrawal, because both sides
  control their own `created_at`.
- **So revoked means revoked for every event, past ones included.** This is the fail-closed choice. An
  owner who wants earlier events to stay valid should, before revoking, issue a new certificate with a
  `created_at<` bound covering the history the owner accepts, and accept the backdating limit above.
- **Timestamp anchoring is a possible future option.** Anchoring certificates and revocations with
  OpenTimestamps (NIP-03) could give an ordering that neither key controls. It is not implemented.
- **The revocation set is the caller's job.** The library does no I/O. A revocation that the caller did not
  fetch cannot be applied, so `checkBinding` is only as current as the set it is given.
- **Pin the approver.** `verifyApproval` checks a signature by the approver key the caller names. Never
  take that key from the event or approval being checked.
- **Provisional kinds.** Kinds 4171, 4172 and 4173 are for private use and may change before 1.0.
