# TODO — nostr-agentic-identity

## Before publishing 0.3.0

- [ ] Merge `owner-binding` to `main`, then publish 0.3.0 to npm (built and QA'd locally, unpublished).
- [ ] Round-trip an owner-bound event through a relay that requires NIP-42 AUTH (not yet tested).

## Later

- [ ] Publish the reference implementations that ride under the standard (`vhaiku`, the identity
      composer) and cross-link them from SPEC.md.
- [ ] Add a machine-readable conformance fixture set (valid/invalid identity vectors) that consumers
      and other implementations can test against — the analog of the peer's `test/vectors/`.
