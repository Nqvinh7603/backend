// Test của các script quyết định bỏ / chạy test trên main. Chạy: node --test .github/scripts/ci-scripts.test.mjs (job web-check chạy ở CI).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { verdict } from "./ci-ok.mjs";
import { artifactName, provenApps } from "./tested-tree.mjs";

const TREE = "a".repeat(40);
const good = { path: ".github/workflows/platform.yml", event: "pull_request", status: "completed", conclusion: "success", repository: { id: 1 }, head_repository: { id: 1 } };
const artifact = (app, extra = {}) => ({ name: artifactName(app, TREE), expired: false, workflow_run: { id: 7 }, ...extra });

function fake({ artifacts = [], runs = [good], fails = false }) {
  let call = 0;
  return {
    rest: {
      actions: {
        listArtifactsForRepo: async ({ name }) => {
          if (fails) throw new Error("502");
          return { data: { artifacts: artifacts.filter((item) => item.name === name) } };
        },
        getWorkflowRun: async () => ({ data: runs[Math.min(call++, runs.length - 1)] }),
      },
    },
  };
}
const lookup = (options, tree = TREE) => provenApps({ github: fake(options), repo: {}, repositoryId: 1, tree, delayMs: 0, log: () => {} });

test("a green PR run of this repo proves exactly the apps it tested", async () => {
  assert.deepEqual(await lookup({ artifacts: [artifact("web")] }), { web: true, api: false, runner: false });
});

test("a run that is still closing is waited for", async () => {
  assert.equal((await lookup({ artifacts: [artifact("web")], runs: [{ ...good, status: "in_progress", conclusion: null }, good] })).web, true);
});

test("any doubt means the tests run", async () => {
  const none = { web: false, api: false, runner: false };
  assert.deepEqual(await lookup({}), none);
  assert.deepEqual(await lookup({ fails: true, artifacts: [artifact("web")] }), none);
  assert.deepEqual(await lookup({ artifacts: [artifact("web", { expired: true })] }), none);
  assert.deepEqual(await lookup({ artifacts: [artifact("web")] }, ""), none);
  for (const change of [{ conclusion: "failure" }, { conclusion: "cancelled" }, { status: "in_progress", conclusion: null }, { event: "workflow_dispatch" }, { path: ".github/workflows/other.yml" }, { head_repository: { id: 2 } }, { head_repository: null }]) {
    assert.deepEqual(await lookup({ artifacts: [artifact("web")], runs: [{ ...good, ...change }] }), none, JSON.stringify(change));
  }
});

const PLAN = fileURLToPath(new URL("./ci-plan.sh", import.meta.url));
const plan = (env) => Object.fromEntries(execFileSync("bash", [PLAN], { env: { PATH: process.env.PATH, ...env }, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim().split("\n").map((line) => line.split("=")));

test("plan: a PR tests every changed app, whatever is claimed as proven", () => {
  assert.deepEqual(plan({ EVENT: "pull_request", WEB: "true", API: "false", RUNNER: "false", WEB_PROVEN: "true" }), { web: "true", web_tests: "run", api: "false", api_tests: "none", runner: "false", runner_tests: "none", api_image_tag: "" });
});

test("plan: main builds a proven app without testing it again, and tests the others", () => {
  const out = plan({ EVENT: "push", WEB: "true", API: "true", RUNNER: "false", WEB_PROVEN: "true", API_PROVEN: "false", API_TAG_WANT: "src-1", API_IMAGE_EXISTS: "false" });
  assert.deepEqual(out, { web: "true", web_tests: "proven", api: "true", api_tests: "run", runner: "false", runner_tests: "none", api_image_tag: "src-1" });
});

test("plan: main tests again after a lockfile or workflow change", () => {
  assert.equal(plan({ EVENT: "push", WEB: "true", WEB_SEED: "true", WEB_PROVEN: "true" }).web_tests, "run");
});

test("plan: a missed API image is rebuilt, and tested unless proven", () => {
  const out = plan({ EVENT: "push", API: "false", API_TAG_WANT: "src-1", API_IMAGE_EXISTS: "false" });
  assert.deepEqual([out.api, out.api_tests, out.api_image_tag], ["true", "run", "src-1"]);
  assert.equal(plan({ EVENT: "push", API: "false", API_TAG_WANT: "src-1", API_IMAGE_EXISTS: "true" }).api_image_tag, "src-1");
});

test("plan: workflow_dispatch tests everything, or only the chosen app", () => {
  const all = plan({ EVENT: "workflow_dispatch", WEB_PROVEN: "true", API_PROVEN: "true", RUNNER_PROVEN: "true" });
  assert.deepEqual([all.web_tests, all.api_tests, all.runner_tests], ["run", "run", "run"]);
  const web = plan({ EVENT: "workflow_dispatch", WEB_ONLY: "true", API: "true" });
  assert.deepEqual([web.web_tests, web.api, web.api_tests], ["run", "false", "none"]);
});

const needs = (outputs, results) => ({ changes: { result: "success", outputs }, "web-check": { result: "skipped" }, "api-test": { result: "skipped" }, "runner-test": { result: "skipped" }, ...Object.fromEntries(Object.entries(results).map(([job, result]) => [job, { result }])) });
const NONE = { web_tests: "none", api_tests: "none", runner_tests: "none" };

test("ci-ok: green when planned tests passed or were proven", () => {
  assert.deepEqual(verdict(needs(NONE, {})), { errors: [], tested: [] });
  assert.deepEqual(verdict(needs({ ...NONE, web_tests: "run", api_tests: "proven" }, { "web-check": "success", deploy: "success" })), { errors: [], tested: ["web"] });
});

test("ci-ok: red on any failure, cancellation, or planned test that did not run", () => {
  const cases = [
    needs({ ...NONE, web_tests: "run" }, { "web-check": "failure" }),
    needs({ ...NONE, web_tests: "run" }, { "web-check": "cancelled" }),
    needs({ ...NONE, web_tests: "run" }, {}),
    needs(NONE, { deploy: "failure" }),
    needs({ ...NONE, web_tests: "run" }, { "web-check": "success", "web-release": "cancelled" }),
    needs({}, {}),
    { ...needs(NONE, {}), changes: { result: "failure", outputs: {} } },
  ];
  for (const item of cases) {
    const { errors, tested } = verdict(item);
    assert.ok(errors.length > 0, JSON.stringify(item));
    assert.deepEqual(tested, []);
  }
});
