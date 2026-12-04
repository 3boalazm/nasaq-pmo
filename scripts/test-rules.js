// Evaluate firestore.rules against test cases with the Firebase Rules API
// (projects.test): nothing is released, no data is read or written.
// Usage: npm run test:rules   (needs: firebase login)
// Optional: node scripts/test-rules.js [repo dir] [rules file]
const path = require("path");
const fs = require("fs");
const repo = process.argv[2] || path.join(__dirname, "..");
const ft = (m) => require(path.join(repo, "node_modules", "firebase-tools", "lib", m));
const { requireAuth } = ft("requireAuth");
const { Client } = ft("apiv2");

const PROJECT = "zadullashr";
const DB = "/databases/(default)/documents";
const BATCH = 200;
const rules = fs.readFileSync(process.argv[3] || path.join(repo, "firestore.rules"), "utf8");

const doc = (p) => `${DB}/${p}`;
// get()/exists() mocks: path -> data (or null = missing)
function mocks(docs) {
  const out = [];
  for (const [p, data] of Object.entries(docs)) {
    const full = doc(p);
    out.push({ function: "exists", args: [{ exactValue: full }], result: { value: data !== null } });
    if (data !== null) out.push({ function: "get", args: [{ exactValue: full }], result: { value: { data } } });
  }
  return out;
}
const me = (uid, email) => ({ uid, token: { email, email_verified: false } });
const profile = (o) => Object.assign({ id: "u1", email: "a@x.com", orgId: "org1", role: "consultant", isActive: true, displayName: "A" }, o);

const cases = [
  // ---- create (bootstrap)
  ["no invite: self-create as platform_admin", "DENY", { auth: me("u1", "a@x.com"), method: "create", path: doc("users/u1"),
    resource: { data: profile({ role: "platform_admin" }) } }, { "userSetupTokens/a@x.com": null, "users/u1": null }],
  ["no invite: self-create as consultant", "DENY", { auth: me("u1", "a@x.com"), method: "create", path: doc("users/u1"),
    resource: { data: profile({}) } }, { "userSetupTokens/a@x.com": null, "users/u1": null }],
  ["invite org_admin@org1: create exactly that", "ALLOW", { auth: me("u1", "a@x.com"), method: "create", path: doc("users/u1"),
    resource: { data: profile({ role: "org_admin" }) } }, { "userSetupTokens/a@x.com": { email: "a@x.com", orgId: "org1", role: "org_admin" }, "users/u1": null }],
  ["invite consultant: create as platform_admin", "DENY", { auth: me("u1", "a@x.com"), method: "create", path: doc("users/u1"),
    resource: { data: profile({ role: "platform_admin" }) } }, { "userSetupTokens/a@x.com": { email: "a@x.com", orgId: "org1", role: "consultant" }, "users/u1": null }],
  ["invite org1: create in org2", "DENY", { auth: me("u1", "a@x.com"), method: "create", path: doc("users/u1"),
    resource: { data: profile({ orgId: "org2" }) } }, { "userSetupTokens/a@x.com": { email: "a@x.com", orgId: "org1", role: "consultant" }, "users/u1": null }],
  ["create someone else's profile", "DENY", { auth: me("u1", "a@x.com"), method: "create", path: doc("users/u2"),
    resource: { data: profile({ id: "u2" }) } }, { "userSetupTokens/a@x.com": { email: "a@x.com", orgId: "org1", role: "consultant" }, "users/u1": null }],
  // ---- update (self-promotion)
  ["active consultant: promote self to platform_admin", "DENY", { auth: me("u1", "a@x.com"), method: "update", path: doc("users/u1"),
    resource: { data: profile({ role: "platform_admin" }) } }, { "users/u1": profile({}) }, profile({})],
  ["active consultant: edit own name", "ALLOW", { auth: me("u1", "a@x.com"), method: "update", path: doc("users/u1"),
    resource: { data: profile({ displayName: "B" }) } }, { "users/u1": profile({}) }, profile({})],
  ["active consultant: move self to org2", "DENY", { auth: me("u1", "a@x.com"), method: "update", path: doc("users/u1"),
    resource: { data: profile({ orgId: "org2" }) } }, { "users/u1": profile({}) }, profile({})],
  ["org_admin: change role of own-org user", "ALLOW", { auth: me("adm", "adm@x.com"), method: "update", path: doc("users/u1"),
    resource: { data: profile({ role: "project_manager" }) } }, { "users/adm": profile({ id: "adm", email: "adm@x.com", role: "org_admin" }) }, profile({})],
  ["org_admin: mint a platform_admin", "DENY", { auth: me("adm", "adm@x.com"), method: "update", path: doc("users/u1"),
    resource: { data: profile({ role: "platform_admin" }) } }, { "users/adm": profile({ id: "adm", email: "adm@x.com", role: "org_admin" }) }, profile({})],
  ["org_admin: edit a user of another org", "DENY", { auth: me("adm", "adm@x.com"), method: "update", path: doc("users/u9"),
    resource: { data: profile({ id: "u9", orgId: "org2", displayName: "Z" }) } }, { "users/adm": profile({ id: "adm", email: "adm@x.com", role: "org_admin" }) }, profile({ id: "u9", orgId: "org2" })],
  // ---- read
  ["org_admin: read user of another org", "DENY", { auth: me("adm", "adm@x.com"), method: "get", path: doc("users/u9") },
    { "users/adm": profile({ id: "adm", email: "adm@x.com", role: "org_admin" }) }, profile({ id: "u9", orgId: "org2" })],
  ["org_admin: read user of own org", "ALLOW", { auth: me("adm", "adm@x.com"), method: "get", path: doc("users/u1") },
    { "users/adm": profile({ id: "adm", email: "adm@x.com", role: "org_admin" }) }, profile({})],
  // ---- invites
  ["org_admin: invite a platform_admin", "DENY", { auth: me("adm", "adm@x.com"), method: "create", path: doc("userSetupTokens/n@x.com"),
    resource: { data: { email: "n@x.com", orgId: "org1", role: "platform_admin" } } }, { "users/adm": profile({ id: "adm", email: "adm@x.com", role: "org_admin" }) }],
  ["org_admin: invite into another org", "DENY", { auth: me("adm", "adm@x.com"), method: "create", path: doc("userSetupTokens/n@x.com"),
    resource: { data: { email: "n@x.com", orgId: "org2", role: "consultant" } } }, { "users/adm": profile({ id: "adm", email: "adm@x.com", role: "org_admin" }) }],
  ["org_admin: invite a consultant to own org", "ALLOW", { auth: me("adm", "adm@x.com"), method: "create", path: doc("userSetupTokens/n@x.com"),
    resource: { data: { email: "n@x.com", orgId: "org1", role: "consultant" } } }, { "users/adm": profile({ id: "adm", email: "adm@x.com", role: "org_admin" }) }],
  ["invited user consumes own token after profile exists", "ALLOW", { auth: me("u1", "a@x.com"), method: "delete", path: doc("userSetupTokens/a@x.com") },
    { "users/u1": profile({}) }, { email: "a@x.com", orgId: "org1", role: "consultant" }],
];

// ---- optimization runs and profiles: readable by the three management roles
// of the same organization, written by nobody (Admin SDK only).
const ADMIN_ROLES = ["platform_admin", "org_admin", "pmo_director"];
const OTHER_ROLES = ["consultant", "project_manager", "team_member", "project_sponsor", "client_executive", "client_stakeholder"];
const as = (role, extra) => ({ "users/u1": profile(Object.assign({ role }, extra)) });
const run = (orgId) => ({ orgId, status: "awaiting_approval", snapshotHash: "sha256:x" });
for (const col of ["optimizationRuns", "optimizationProfiles"]) {
  for (const role of ADMIN_ROLES) {
    cases.push([`${col}: ${role} reads own org`, "ALLOW", { auth: me("u1", "a@x.com"), method: "get", path: doc(`${col}/r1`) }, as(role), run("org1")]);
    cases.push([`${col}: ${role} reads another org`, "DENY", { auth: me("u1", "a@x.com"), method: "get", path: doc(`${col}/r1`) }, as(role), run("org2")]);
    cases.push([`${col}: ${role} lists own org`, "ALLOW", { auth: me("u1", "a@x.com"), method: "list", path: doc(`${col}/r1`) }, as(role), run("org1")]);
    cases.push([`${col}: ${role} creates`, "DENY", { auth: me("u1", "a@x.com"), method: "create", path: doc(`${col}/r9`), resource: { data: run("org1") } }, as(role)]);
    cases.push([`${col}: ${role} approves from the browser`, "DENY", { auth: me("u1", "a@x.com"), method: "update", path: doc(`${col}/r1`),
      resource: { data: Object.assign(run("org1"), { status: "approved" }) } }, as(role), run("org1")]);
    cases.push([`${col}: ${role} deletes`, "DENY", { auth: me("u1", "a@x.com"), method: "delete", path: doc(`${col}/r1`) }, as(role), run("org1")]);
  }
  for (const role of OTHER_ROLES) {
    cases.push([`${col}: ${role} reads own org`, "DENY", { auth: me("u1", "a@x.com"), method: "get", path: doc(`${col}/r1`) }, as(role), run("org1")]);
    cases.push([`${col}: ${role} writes`, "DENY", { auth: me("u1", "a@x.com"), method: "update", path: doc(`${col}/r1`),
      resource: { data: Object.assign(run("org1"), { status: "approved" }) } }, as(role), run("org1")]);
  }
  cases.push([`${col}: inactive org_admin reads own org`, "DENY", { auth: me("u1", "a@x.com"), method: "get", path: doc(`${col}/r1`) }, as("org_admin", { isActive: false }), run("org1")]);
  cases.push([`${col}: signed in without a profile`, "DENY", { auth: me("u1", "a@x.com"), method: "get", path: doc(`${col}/r1`) }, { "users/u1": null }, run("org1")]);
  cases.push([`${col}: not signed in`, "DENY", { method: "get", path: doc(`${col}/r1`) }, {}, run("org1")]);
}
for (const sub of ["events/e1", "audit/a1"]) {
  for (const role of ADMIN_ROLES) {
    cases.push([`run ${sub}: ${role} reads`, "DENY", { auth: me("u1", "a@x.com"), method: "get", path: doc(`optimizationRuns/r1/${sub}`) }, as(role), { orgId: "org1" }]);
    cases.push([`run ${sub}: ${role} writes`, "DENY", { auth: me("u1", "a@x.com"), method: "create", path: doc(`optimizationRuns/r1/${sub}`),
      resource: { data: { orgId: "org1" } } }, as(role)]);
  }
}

// ---- projects: portfolioDecision is written by the server only. A browser may
// create, update and delete projects as before, as long as the field is not
// added, changed or removed.
const INTERNAL_ROLES = [...ADMIN_ROLES, "consultant", "project_manager", "team_member", "project_sponsor"];
const CLIENT_ROLES = ["client_executive", "client_stakeholder"];
const decision = { runId: "r1", outcome: "selected", decidedAt: "2026-01-01T00:00:00Z", decidedBy: "adm" };
const plain = { orgId: "org1", name: "P", status: "active" };
const decided = Object.assign({}, plain, { portfolioDecision: decision });
const forged = Object.assign({}, decision, { outcome: "not_selected" });
const PROJECT_DOC = "organizations/org1/projects/p1";
// existing: the stored document (none for a create); data: what it would become
const write = (label, expectation, role, method, existing, data, { path = PROJECT_DOC, orgId = "org1", docs } = {}) => {
  const request = { auth: me("u1", "a@x.com"), method, path: doc(path) };
  if (data) request.resource = { data };
  cases.push([`${path}: ${role}${orgId === "org1" ? "" : "@" + orgId} ${label}`, expectation, request, Object.assign(as(role, { orgId }), docs), existing]);
};
const forbidden = (role, opts) => {
  write("creates with portfolioDecision", "DENY", role, "create", null, decided, opts);
  write("creates with portfolioDecision null", "DENY", role, "create", null, Object.assign({}, plain, { portfolioDecision: null }), opts);
  write("adds portfolioDecision", "DENY", role, "update", plain, decided, opts);
  write("changes portfolioDecision", "DENY", role, "update", decided, Object.assign({}, plain, { portfolioDecision: forged }), opts);
  write("changes portfolioDecision with another field", "DENY", role, "update", decided, Object.assign({}, plain, { name: "Q", portfolioDecision: forged }), opts);
  write("removes portfolioDecision", "DENY", role, "update", decided, plain, opts);
};
const allowed = (role, opts) => {
  write("creates without portfolioDecision", "ALLOW", role, "create", null, plain, opts);
  write("updates a project that has no decision", "ALLOW", role, "update", plain, Object.assign({}, plain, { name: "Q" }), opts);
  write("updates a decided project, decision untouched", "ALLOW", role, "update", decided, Object.assign({}, decided, { name: "Q", status: "on_hold" }), opts);
};
for (const role of INTERNAL_ROLES) {
  allowed(role);
  forbidden(role);
  write("deletes a decided project", ADMIN_ROLES.includes(role) ? "ALLOW" : "DENY", role, "delete", decided, null);
}
// the platform admin's shortcut into other organizations is guarded the same way
allowed("platform_admin", { orgId: "org2" });
forbidden("platform_admin", { orgId: "org2" });
for (const role of CLIENT_ROLES) {
  write("creates", "DENY", role, "create", null, plain);
  write("updates", "DENY", role, "update", plain, Object.assign({}, plain, { name: "Q" }));
}
write("updates", "DENY", "consultant", "update", plain, Object.assign({}, plain, { name: "Q" }), { orgId: "org2" });
// ---- what the narrower blocks refuse, the catch-all must not grant
const before = { orgId: "org1", title: "T" };
const after = { orgId: "org1", title: "U" };
const verdict = (ok) => (ok ? "ALLOW" : "DENY");
// every operation on one document; `can` says which of them should pass
const ops = (path, role, can, opts = {}) => {
  const o = Object.assign({ path }, opts);
  write("gets", verdict(can.includes("r")), role, "get", before, null, o);
  write("lists", verdict(can.includes("r")), role, "list", before, null, o);
  write("creates", verdict(can.includes("c")), role, "create", null, before, o);
  write("updates", verdict(can.includes("u")), role, "update", before, after, o);
  write("deletes", verdict(can.includes("d")), role, "delete", before, null, o);
};
const ORG_DOC = "organizations/org1";
const LOG_DOC = "organizations/org1/auditLogs/a1";
const MEMBER_DOC = "organizations/org1/members/m1";
const NON_ADMIN_INTERNAL = INTERNAL_ROLES.filter((r) => !ADMIN_ROLES.includes(r));

// the organization document: admin roles create and update, platform admin deletes
for (const role of INTERNAL_ROLES) {
  const can = role === "platform_admin" ? "rcud" : ADMIN_ROLES.includes(role) ? "rcu" : "r";
  ops(ORG_DOC, role, can);
}
for (const role of CLIENT_ROLES) ops(ORG_DOC, role, "r");

// audit logs: any active member of the organization appends; nobody changes one.
// Reading stays open to the organization (the dashboard shows it to every role).
for (const role of [...INTERNAL_ROLES, ...CLIENT_ROLES]) ops(LOG_DOC, role, "rc");
ops(LOG_DOC, "platform_admin", "rc", { orgId: "org2" });
ops(LOG_DOC, "org_admin", "", { orgId: "org2" });

// member cards: admin-managed
for (const role of ADMIN_ROLES) ops(MEMBER_DOC, role, "rcud");
for (const role of NON_ADMIN_INTERNAL) ops(MEMBER_DOC, role, "r");
for (const role of CLIENT_ROLES) ops(MEMBER_DOC, role, "r");
ops(MEMBER_DOC, "platform_admin", "rcu", { orgId: "org2" });
ops(MEMBER_DOC, "org_admin", "", { orgId: "org2" });

// ---- the rest of the catch-all is unchanged, directly in a sub-collection and deeper
for (const path of [
  "organizations/org1/risks/k1",
  "organizations/org1/projects/p1/notes/n1",
  "organizations/org1/standardFrameworks/f1/controls/c1",
  "organizations/org1/auditLogs/a1/notes/n1",
  "organizations/org1/clients/c1/engagements/e1/items/i1",
]) {
  for (const role of ADMIN_ROLES) ops(path, role, "rcud");
  for (const role of NON_ADMIN_INTERNAL) ops(path, role, "rcu");
  for (const role of CLIENT_ROLES) ops(path, role, "r");
  ops(path, "platform_admin", "rcu", { orgId: "org2" });
  ops(path, "org_admin", "", { orgId: "org2" });
}
write("creates with portfolioDecision", "DENY", "consultant", "create", null, decided, { path: "organizations/org1/projects/p1/notes/n1" });
write("creates with portfolioDecision", "DENY", "consultant", "create", null, decided, { path: "organizations/org1/risks/k1" });

// ---- one organization cannot reach another's documents
const OUTSIDERS = ["org_admin", "pmo_director", "consultant", "client_executive"];
const OTHER = { orgId: "org2" };

// the organization document
for (const role of [...INTERNAL_ROLES, ...CLIENT_ROLES].filter((r) => r !== "platform_admin")) ops(ORG_DOC, role, "", OTHER);
ops(ORG_DOC, "platform_admin", "rcud", OTHER);

// top-level legacy collections: the document's orgId decides
const LEGACY = ["projects", "clients", "decisions", "actionItems", "risks", "deliverables", "reports", "projectRequests"];
for (const col of LEGACY) {
  const path = `${col}/x`;
  const clientCan = col === "projectRequests" ? "rcu" : "ru";
  for (const role of ADMIN_ROLES) ops(path, role, "rcud");
  for (const role of NON_ADMIN_INTERNAL) ops(path, role, "rcu");
  for (const role of CLIENT_ROLES) ops(path, role, clientCan);
  for (const role of OUTSIDERS) ops(path, role, "", OTHER);
  ops(path, "platform_admin", "rud", OTHER);
  const moved = Object.assign({}, before, { orgId: "org2" });
  write("moves it to another org", "DENY", "org_admin", "update", before, moved, { path });
  write("takes it into their org", "DENY", "org_admin", "update", before, moved, { path, orgId: "org2" });
  write("moves it to another org", "ALLOW", "platform_admin", "update", before, moved, { path });
  write("gets one with no orgId", "DENY", "org_admin", "get", { title: "T" }, null, { path });
  write("gets one with no orgId", "ALLOW", "platform_admin", "get", { title: "T" }, null, { path });
}

// versions of a legacy deliverable follow the deliverable's orgId
const VERSION = "deliverables/d1/versions/v1";
const parent = { docs: { "deliverables/d1": { orgId: "org1" } } };
for (const role of ADMIN_ROLES) ops(VERSION, role, "rcud", parent);
for (const role of NON_ADMIN_INTERNAL) ops(VERSION, role, "rcu", parent);
for (const role of CLIENT_ROLES) ops(VERSION, role, "r", parent);
for (const role of OUTSIDERS) ops(VERSION, role, "", Object.assign({}, parent, OTHER));
ops(VERSION, "platform_admin", "rcud", Object.assign({}, parent, OTHER));
ops(VERSION, "org_admin", "", { docs: { "deliverables/d1": null } });

// legacy audit logs
const OLD_LOG = "auditLogs/x";
for (const role of ADMIN_ROLES) ops(OLD_LOG, role, "rc");
for (const role of [...NON_ADMIN_INTERNAL, ...CLIENT_ROLES]) ops(OLD_LOG, role, "c");
for (const role of OUTSIDERS) ops(OLD_LOG, role, "", OTHER);
ops(OLD_LOG, "platform_admin", "rc", OTHER);

// old invitation records
const INVITED = "invitedUsers/i1";
for (const role of ADMIN_ROLES) ops(INVITED, role, "rcud");
for (const role of [...NON_ADMIN_INTERNAL, ...CLIENT_ROLES]) ops(INVITED, role, "");
for (const role of OUTSIDERS) ops(INVITED, role, "", OTHER);
ops(INVITED, "platform_admin", "rcud", OTHER);

// invitation tokens: only the inviting organization changes or revokes one
const TOKEN = "userSetupTokens/n@x.com";
const invite = { email: "n@x.com", orgId: "org1", role: "consultant" };
const taken = Object.assign({}, invite, { orgId: "org2" });
for (const role of ADMIN_ROLES) {
  write("re-invites", "ALLOW", role, "update", invite, Object.assign({}, invite, { role: "project_manager" }), { path: TOKEN });
  write("revokes", "ALLOW", role, "delete", invite, null, { path: TOKEN });
}
for (const role of ["org_admin", "pmo_director"]) {
  write("takes over the invitation", "DENY", role, "update", invite, taken, { path: TOKEN, orgId: "org2" });
  write("edits another org's invitation", "DENY", role, "update", invite, Object.assign({}, invite, { role: "org_admin" }), { path: TOKEN, orgId: "org2" });
  write("revokes another org's invitation", "DENY", role, "delete", invite, null, { path: TOKEN, orgId: "org2" });
  write("moves it to another org", "DENY", role, "update", invite, taken, { path: TOKEN });
  write("raises it to platform_admin", "DENY", role, "update", invite, Object.assign({}, invite, { role: "platform_admin" }), { path: TOKEN });
}
write("edits another org's invitation", "ALLOW", "platform_admin", "update", invite, taken, { path: TOKEN, orgId: "org2" });
write("revokes another org's invitation", "ALLOW", "platform_admin", "delete", invite, null, { path: TOKEN, orgId: "org2" });
write("revokes", "DENY", "consultant", "delete", invite, null, { path: TOKEN });

(async () => {
  const acct = ft("auth").getGlobalDefaultAccount();
  await requireAuth({ project: PROJECT, user: acct.user, tokens: acct.tokens });
  const client = new Client({ urlPrefix: "https://firebaserules.googleapis.com", apiVersion: "v1" });
  const testCases = cases.map(([, expectation, request, docs, existing]) => {
    const tc = { expectation, request: { ...request, time: new Date().toISOString() }, functionMocks: mocks(docs) };
    if (existing) tc.resource = { data: existing };
    return tc;
  });
  // the API refuses a request with too many cases, so they go in batches
  const results = [];
  let issues;
  for (let from = 0; from < testCases.length; from += BATCH) {
    const res = await client.post(`/projects/${PROJECT}:test`, {
      source: { files: [{ name: "firestore.rules", content: rules }] },
      testSuite: { testCases: testCases.slice(from, from + BATCH) },
    });
    results.push(...(res.body.testResults || []));
    issues = issues || res.body.issues;
  }
  let failed = 0;
  results.forEach((r, i) => {
    const ok = r.state === "SUCCESS";
    if (!ok) failed++;
    console.log(`${ok ? "PASS" : "FAIL"}  ${cases[i][1].padEnd(5)}  ${cases[i][0]}${ok ? "" : "  -> " + JSON.stringify(r.debugMessages || r.errorPosition || r)}`);
  });
  if (issues) console.log("issues:", JSON.stringify(issues).slice(0, 600));
  console.log(`${results.length - failed}/${results.length} passed`);
  // a case that got no result has not passed
  process.exit(failed || results.length !== cases.length ? 1 : 0);
})().catch((e) => { console.error("ERR", e.message, e.context && JSON.stringify(e.context.body).slice(0, 800)); process.exit(2); });
