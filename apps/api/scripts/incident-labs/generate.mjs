// Dựng metrics.json + logs.json của incident labs từ labs/<slug>.mjs (tất định: chạy lại ra đúng file cũ).
//   node apps/api/scripts/incident-labs/generate.mjs            # mọi lab
//   node apps/api/scripts/incident-labs/generate.mjs <slug>     # một lab
// Định dạng (IncidentLabCatalog kiểm khi khởi động):
//   metrics.json { start, stepSec, alertAt, incident: { from, to }, panels: [{ id, title: { vi, en }, unit, threshold?,
//                  series: [{ id, label, values: number[] }] }] }   (mọi series cùng số điểm)
//   logs.json    { entries: [{ ts, level: DEBUG|INFO|WARN|ERROR, logger, thread, message, traceId?, stack? }] } (theo ts)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as lib from "./lib.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const resources = path.resolve(here, "../../src/main/resources/incident-labs");
const only = process.argv[2];

const labs = fs
  .readdirSync(path.join(here, "labs"))
  .filter((f) => f.endsWith(".mjs"))
  .map((f) => f.replace(/\.mjs$/, ""))
  .filter((slug) => !only || slug === only);

if (only && labs.length === 0) {
  console.error(`no labs/${only}.mjs`);
  process.exit(1);
}

for (const slug of labs) {
  const spec = (await import(path.join(here, "labs", `${slug}.mjs`))).default;
  const { metrics, logs } = spec({ lib });
  const dir = path.join(resources, slug);
  if (!fs.existsSync(dir)) throw new Error(`no lab directory ${dir}`);
  const lengths = new Set(metrics.panels.flatMap((p) => p.series.map((s) => s.values.length)));
  if (lengths.size !== 1) throw new Error(`${slug}: series lengths differ ${[...lengths]}`);
  lib.sortLogs(logs.entries);
  fs.writeFileSync(path.join(dir, "metrics.json"), JSON.stringify(metrics) + "\n");
  fs.writeFileSync(path.join(dir, "logs.json"), JSON.stringify(logs) + "\n");
  console.log(`${slug}: ${metrics.panels.length} panels × ${[...lengths][0]} points, ${logs.entries.length} log lines`);
}
