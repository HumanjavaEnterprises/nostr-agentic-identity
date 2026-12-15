"use strict";
/**
 * nostr-agentic-identity — the thin conformance primitive for the agentic identity standard.
 *
 * The authoritative standard is SPEC.md. This package ships the types, the act-outward gate
 * predicate (§5), a pure structural conformance checker, and the optional owner binding (§7).
 * It does not talk to relays, store keys, render vhaikus, or log anyone in.
 *
 * @packageDocumentation
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.verifyApproval = exports.approvalEvent = exports.createApproval = exports.approvalMessage = exports.checkBinding = exports.createRevocation = exports.verifyAcceptance = exports.createAcceptance = exports.verifyAuthTag = exports.createAuthTag = exports.certId = exports.authMessage = exports.serializeConditions = exports.parseConditions = exports.BINDING_RESULTS = exports.BINDING_KINDS = exports.describeStandard = exports.isConformant = exports.canActOutward = exports.CUSTODIES = exports.TIERS = void 0;
var types_js_1 = require("./types.js");
Object.defineProperty(exports, "TIERS", { enumerable: true, get: function () { return types_js_1.TIERS; } });
Object.defineProperty(exports, "CUSTODIES", { enumerable: true, get: function () { return types_js_1.CUSTODIES; } });
var gate_js_1 = require("./gate.js");
Object.defineProperty(exports, "canActOutward", { enumerable: true, get: function () { return gate_js_1.canActOutward; } });
var conformance_js_1 = require("./conformance.js");
Object.defineProperty(exports, "isConformant", { enumerable: true, get: function () { return conformance_js_1.isConformant; } });
Object.defineProperty(exports, "describeStandard", { enumerable: true, get: function () { return conformance_js_1.describeStandard; } });
var binding_js_1 = require("./binding.js");
Object.defineProperty(exports, "BINDING_KINDS", { enumerable: true, get: function () { return binding_js_1.BINDING_KINDS; } });
Object.defineProperty(exports, "BINDING_RESULTS", { enumerable: true, get: function () { return binding_js_1.BINDING_RESULTS; } });
Object.defineProperty(exports, "parseConditions", { enumerable: true, get: function () { return binding_js_1.parseConditions; } });
Object.defineProperty(exports, "serializeConditions", { enumerable: true, get: function () { return binding_js_1.serializeConditions; } });
Object.defineProperty(exports, "authMessage", { enumerable: true, get: function () { return binding_js_1.authMessage; } });
Object.defineProperty(exports, "certId", { enumerable: true, get: function () { return binding_js_1.certId; } });
Object.defineProperty(exports, "createAuthTag", { enumerable: true, get: function () { return binding_js_1.createAuthTag; } });
Object.defineProperty(exports, "verifyAuthTag", { enumerable: true, get: function () { return binding_js_1.verifyAuthTag; } });
Object.defineProperty(exports, "createAcceptance", { enumerable: true, get: function () { return binding_js_1.createAcceptance; } });
Object.defineProperty(exports, "verifyAcceptance", { enumerable: true, get: function () { return binding_js_1.verifyAcceptance; } });
Object.defineProperty(exports, "createRevocation", { enumerable: true, get: function () { return binding_js_1.createRevocation; } });
Object.defineProperty(exports, "checkBinding", { enumerable: true, get: function () { return binding_js_1.checkBinding; } });
Object.defineProperty(exports, "approvalMessage", { enumerable: true, get: function () { return binding_js_1.approvalMessage; } });
Object.defineProperty(exports, "createApproval", { enumerable: true, get: function () { return binding_js_1.createApproval; } });
Object.defineProperty(exports, "approvalEvent", { enumerable: true, get: function () { return binding_js_1.approvalEvent; } });
Object.defineProperty(exports, "verifyApproval", { enumerable: true, get: function () { return binding_js_1.verifyApproval; } });
