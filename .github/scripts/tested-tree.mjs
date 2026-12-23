// Test nào của lần push main này ĐÃ xanh trên đúng cây file này trong một lần chạy PR (Platform, job changes gọi bằng
// actions/github-script). ci-ok của PR lưu, sau khi mọi thứ xanh, một artifact rỗng cho mỗi job test đã chạy:
//   tested-<app>-<id cây git của merge commit đã test>
// Có artifact như vậy và lần chạy sinh ra nó đúng là Platform / pull_request / của chính repo này / kết thúc xanh thì không
// phải test lại. Mọi nghi ngờ (không có, hết hạn, chưa xong, API lỗi) đều trả false = chạy test.
export const APPS = ["web", "api", "runner"];
const WORKFLOW = ".github/workflows/platform.yml";
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export const artifactName = (app, tree) => `tested-${app}-${tree}`;

/** Lần chạy sinh ra artifact có đáng tin không: "yes", "no", hoặc "pending" (PR vừa merge, lần chạy chưa kịp đóng). */
export function judgeRun(run, repositoryId) {
  const trusted = run.path?.split("@")[0] === WORKFLOW && run.event === "pull_request" && run.repository?.id === repositoryId && run.head_repository?.id === repositoryId;
  if (!trusted) return "no";
  if (run.status !== "completed") return "pending";
  return run.conclusion === "success" ? "yes" : "no";
}

async function isProven({ github, repo, repositoryId, app, tree, tries, delayMs, log }) {
  const { data } = await github.rest.actions.listArtifactsForRepo({ ...repo, name: artifactName(app, tree), per_page: 20 });
  const runIds = data.artifacts.filter((item) => item.name === artifactName(app, tree) && !item.expired && item.workflow_run?.id).map((item) => item.workflow_run.id);
  for (const run_id of new Set(runIds)) {
    for (let attempt = 1; attempt <= tries; attempt++) {
      const verdict = judgeRun((await github.rest.actions.getWorkflowRun({ ...repo, run_id })).data, repositoryId);
      log(`${app}: run ${run_id} → ${verdict}`);
      if (verdict === "yes") return true;
      if (verdict === "no") break;
      if (attempt < tries) await wait(delayMs);
    }
  }
  return false;
}

/** { web, api, runner }: true chỉ khi chắc chắn đã test xanh. Không bao giờ ném lỗi. */
export async function provenApps({ github, repo, repositoryId, tree, tries = 4, delayMs = 5000, log = console.log }) {
  const proven = Object.fromEntries(APPS.map((app) => [app, false]));
  if (!/^[0-9a-f]{40}$/.test(tree ?? "")) return proven;
  for (const app of APPS) {
    try {
      proven[app] = await isProven({ github, repo, repositoryId, app, tree, tries, delayMs, log });
    } catch (error) {
      log(`${app}: lookup failed, tests will run (${error?.message ?? error})`);
    }
  }
  return proven;
}
