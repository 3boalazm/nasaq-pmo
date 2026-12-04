// Evaluate storage.rules against test cases with the Firebase Rules API
// (projects.test): nothing is released, no file or document is read or written.
// Usage: npm run test:rules   (needs: firebase login)
// Optional: node scripts/test-storage-rules.js [repo dir] [rules file]
const path = require("path");
const fs = require("fs");
const repo = process.argv[2] || path.join(__dirname, "..");
const ft = (m) => require(path.join(repo, "node_modules", "firebase-tools", "lib", m));
const { requireAuth } = ft("requireAuth");
const { Client } = ft("apiv2");

const PROJECT = "zadullashr";
const rules = fs.readFileSync(process.argv[3] || path.join(repo, "storage.rules"), "utf8");

const USER = "/databases/(default)/documents/users/u1";
const object = (p) => `/b/${PROJECT}.appspot.com/o/${p}`;
// firestore.get() of the caller's profile; null: there is none
const mocks = (profile) => (profile
  ? [{ function: "firestore.get", args: [{ exactValue: USER }], result: { value: { data: profile } } }]
  : [{ function: "firestore.get", args: [{ exactValue: USER }], result: { undefined: {} } }]);
const profile = (role, extra) => Object.assign({ orgId: "org1", role, isActive: true }, extra);
const pdf = { size: 1000, contentType: "application/pdf" };

const cases = [];
const add = (label, ok, method, file, who, { upload = null, existing = null, signedIn = true } = {}) => {
  const request = { method, path: object(file) };
  if (signedIn) request.auth = { uid: "u1", token: {} };
  if (upload) request.resource = upload;
  cases.push([`${file}: ${label}`, ok ? "ALLOW" : "DENY", request, who, existing]);
};

const INTERNAL = ["org_admin", "pmo_director", "consultant", "project_manager", "team_member", "project_sponsor"];
const CLIENT = ["client_executive", "client_stakeholder"];
const MINE = "organizations/org1/files/a.pdf";
const THEIRS = "organizations/org2/files/a.pdf";

for (const role of [...INTERNAL, ...CLIENT]) {
  const who = profile(role);
  const internal = INTERNAL.includes(role);
  add(`${role} reads own org`, true, "get", MINE, who, { existing: pdf });
  add(`${role} uploads to own org`, internal, "create", MINE, who, { upload: pdf });
  add(`${role} replaces in own org`, internal, "update", MINE, who, { upload: pdf, existing: pdf });
  add(`${role} deletes in own org`, false, "delete", MINE, who, { existing: pdf });
  add(`${role} reads another org`, false, "get", THEIRS, who, { existing: pdf });
  add(`${role} uploads to another org`, false, "create", THEIRS, who, { upload: pdf });
  add(`${role} replaces in another org`, false, "update", THEIRS, who, { upload: pdf, existing: pdf });
}
const platform = profile("platform_admin");
add("platform_admin reads another org", true, "get", THEIRS, platform, { existing: pdf });
add("platform_admin uploads to another org", true, "create", THEIRS, platform, { upload: pdf });
add("platform_admin deletes", false, "delete", THEIRS, platform, { existing: pdf });
add("uploads a file of another type", false, "create", MINE, profile("org_admin"), { upload: { size: 1000, contentType: "text/html" } });
add("uploads a file over the limit", false, "create", MINE, profile("org_admin"), { upload: { size: 51 * 1024 * 1024, contentType: "application/pdf" } });
add("inactive org_admin reads own org", false, "get", MINE, profile("org_admin", { isActive: false }), { existing: pdf });
add("inactive platform_admin reads", false, "get", THEIRS, profile("platform_admin", { isActive: false }), { existing: pdf });
add("signed in without a profile reads", false, "get", MINE, null, { existing: pdf });
add("signed in without a profile uploads", false, "create", MINE, null, { upload: pdf });
add("not signed in reads", false, "get", MINE, null, { existing: pdf, signedIn: false });
add("anyone reads a public asset", true, "get", "public/logo.png", null, { signedIn: false, existing: { size: 1, contentType: "image/png" } });
add("org_admin writes a public asset", false, "create", "public/logo.png", profile("org_admin"), { upload: { size: 1, contentType: "image/png" } });

(async () => {
  const acct = ft("auth").getGlobalDefaultAccount();
  await requireAuth({ project: PROJECT, user: acct.user, tokens: acct.tokens });
  const client = new Client({ urlPrefix: "https://firebaserules.googleapis.com", apiVersion: "v1" });
  const testCases = cases.map(([, expectation, request, who, existing]) => {
    const tc = { expectation, request: { ...request, time: new Date().toISOString() }, functionMocks: mocks(who) };
    if (existing) tc.resource = existing;
    return tc;
  });
  const res = await client.post(`/projects/${PROJECT}:test`, {
    source: { files: [{ name: "storage.rules", content: rules }] },
    testSuite: { testCases },
  });
  const results = res.body.testResults || [];
  let failed = 0;
  results.forEach((r, i) => {
    const ok = r.state === "SUCCESS";
    if (!ok) failed++;
    console.log(`${ok ? "PASS" : "FAIL"}  ${cases[i][1].padEnd(5)}  ${cases[i][0]}${ok ? "" : "  -> " + JSON.stringify(r.debugMessages || r.errorPosition || r)}`);
  });
  if (res.body.issues) console.log("issues:", JSON.stringify(res.body.issues).slice(0, 600));
  console.log(`${results.length - failed}/${results.length} passed`);
  // a case that got no result has not passed
  process.exit(failed || results.length !== cases.length ? 1 : 0);
})().catch((e) => { console.error("ERR", e.message, e.context && JSON.stringify(e.context.body).slice(0, 800)); process.exit(2); });
