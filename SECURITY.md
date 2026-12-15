# Security Policy

## Supported Versions

We release patches for security vulnerabilities. Which versions are eligible for receiving such patches depends on the CVSS v3.0 Rating:

| CVSS v3.0 | Supported Versions                        |
| --------- | ---------------------------------------- |
| 9.0-10.0  | Releases within the last 6 months        |
| 4.0-8.9   | Most recent release                      |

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

## Reporting a Vulnerability

Please report security vulnerabilities through GitHub's Security Advisory feature at [https://github.com/humanjavaenterprises/nostr-agentic-identity/security/advisories/new](https://github.com/humanjavaenterprises/nostr-agentic-identity/security/advisories/new).

The team will acknowledge your report within 48 hours, and will send a more detailed response within 72 hours indicating the next steps in handling your report.

After the initial reply to your report, the security team will endeavor to keep you informed of the progress towards a fix and full announcement, and may ask for additional information or guidance.

## Disclosure Policy

When the security team receives a security bug report, they will assign it to a primary handler. This person will coordinate the fix and release process.

## Comments on this Policy

If you have suggestions on how this process could be improved please submit a pull request.
