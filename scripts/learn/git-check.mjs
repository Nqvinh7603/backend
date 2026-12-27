// Chạy lại các lệnh của ba bài Git trong một thư mục tạm riêng và so kết quả với khối `output` của bài.
//   node scripts/learn/git-check.mjs                     cả ba bài, vi và en
//   node scripts/learn/git-check.mjs git-nhanh           một bài
//   node scripts/learn/git-check.mjs git-nhanh --write   ghi kết quả thật vào khối `output` và cập nhật mã commit trong bài
//
// Cách ghi khối trong bài:
//   ```bash                    chạy thật từng dòng, mọi dòng phải thành công; khối `output` ngay sau (nếu có) phải khớp
//   ```bash fails              dòng cuối phải thất bại
//   ```bash skip               không chạy: cần mạng, tài khoản, hoặc chỉ dành cho một hệ điều hành
//   ```java file="Main.java"   nội dung đầy đủ của một file người học tạo hoặc sửa (ngôn ngữ nào cũng được)
//   ```text same="Main.java"   đoạn này phải nằm y nguyên trong file, dùng cho file do Git ghi ra
//
// Cách ly: HOME riêng, bỏ mọi biến GIT_* đang có, không đọc cấu hình của máy, GIT_CEILING_DIRECTORIES chặn việc dò lên repo bên ngoài.
// https://github.com/tenban/… được trỏ về repo trần trong thư mục tạm, nên push, pull và clone chạy thật mà không ra mạng.
// `gh repo create` và `gh pr create` không chạy; script chỉ làm phần việc tương ứng trên repo trần đó (xem onSkipped).
// Tác giả, giờ và múi giờ cố định. Mã commit và ngày giờ không cần trùng từng chữ, nhưng một mã trong bài luôn phải ứng với một mã thật.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../../src/content/learn");
const SLUGS = ["git-luu-lich-su", "git-nhanh", "github-va-pull-request"];
const FENCE = /^```([\w-]*)([^\n]*)\n([\s\S]*?)^```$/gm;
const ID = /\b(?=[0-9a-f]*[a-f])(?=[0-9a-f]*\d)[0-9a-f]{7,40}\b/g;
const SHOWN_HOME = "/Users/lan";
const START = Date.parse("2026-12-27T09:00:00+07:00") / 1000;
const args = process.argv.slice(2);
const isWrite = args.includes("--write");
const only = args.filter((arg) => !arg.startsWith("--"));
const unknown = only.filter((slug) => !SLUGS.includes(slug));
if (unknown.length) {
  console.error(`Không phải bài Git: ${unknown.join(", ")}`);
  process.exit(1);
}

const problems = [];
for (const slug of only.length ? only : SLUGS) for (const locale of ["vi", "en"]) checkLesson(slug, locale);
if (problems.length) {
  console.error(`\n${problems.length} lỗi:\n- ${problems.join("\n- ")}`);
  process.exit(1);
}
console.log("Không có lỗi.");

function checkLesson(slug, locale) {
  const file = join(ROOT, locale, `${slug}.md`);
  const name = `${locale}/${slug}`;
  if (!existsSync(file)) return void problems.push(`${name}: thiếu file`);
  const text = readFileSync(file, "utf8");
  const blocks = [...text.matchAll(FENCE)].map((match) => ({ lang: match[1], meta: match[2].trim(), code: match[3], source: match[0], index: match.index, line: text.slice(0, match.index).split("\n").length }));
  const lab = createLab();
  const ids = new Map(); // 7 ký tự đầu của mã trong bài → mã thật
  const outputs = new Map(); // khối output → kết quả thật
  let commands = 0;
  let skipped = 0;
  try {
    blocks.forEach((block, at) => {
      const where = `${name}:${block.line}`;
      const written = /\bfile="([^"]+)"/.exec(block.meta)?.[1];
      const same = /\bsame="([^"]+)"/.exec(block.meta)?.[1];
      if (written) return lab.write(written, block.code);
      if (same) {
        const actual = lab.read(same);
        if (!actual?.includes(block.code)) problems.push(`${where}: đoạn này không có trong ${same}. Thật:\n${actual}`);
        return;
      }
      if (block.lang !== "bash") return;
      const lines = block.code.split("\n").filter((line) => line.trim());
      if (/^skip\b/.test(block.meta)) {
        skipped += lines.length;
        for (const line of lines) lab.onSkipped(line);
        return;
      }
      const isFails = /^fails\b/.test(block.meta);
      let out = "";
      lines.forEach((line, index) => {
        const run = lab.run(line.replace(ID, (id) => ids.get(id.slice(0, 7))?.slice(0, id.length) ?? id));
        commands += 1;
        out += run.out;
        const mustFail = isFails && index === lines.length - 1;
        if (mustFail !== (run.status !== 0)) problems.push(`${where}: "${line}" ${mustFail ? "đáng lẽ phải thất bại" : `thất bại (${run.status})`}\n${run.out}`);
      });
      const next = blocks[at + 1];
      if (next?.lang !== "output") {
        // Lệnh có in ra mà bài không nói thì người học sẽ ngỡ ngàng: bắt ghi ra, trừ khi khối có dấu quiet.
        if (out.trim() && !/\bquiet\b/.test(block.meta)) problems.push(`${where}: lệnh có in ra nhưng bài không có khối output. Thật:\n${out}`);
        return;
      }
      outputs.set(next, out);
      const expected = next.code.match(ID) ?? [];
      (out.match(ID) ?? []).forEach((id, index) => {
        const key = expected[index]?.slice(0, 7);
        if (!key) return;
        if (ids.has(key) && ids.get(key).slice(0, 7) !== id.slice(0, 7)) problems.push(`${where}: mã ${key} trong bài ứng với hai commit khác nhau`);
        else if (!ids.has(key) || ids.get(key).length < id.length) ids.set(key, id);
      });
      if (!isWrite && comparable(out) !== comparable(next.code)) problems.push(`${where}: kết quả khác bài viết. Thật:\n${out}`);
    });
  } finally {
    lab.remove();
  }
  if (isWrite) {
    let result = "";
    let last = 0;
    const renamed = (part) => part.replace(ID, (id) => ids.get(id.slice(0, 7))?.slice(0, id.length) ?? id);
    for (const [block, out] of outputs) {
      result += `${renamed(text.slice(last, block.index))}\`\`\`output\n${out.trimEnd()}\n\`\`\``;
      last = block.index + block.source.length;
    }
    writeFileSync(file, result + renamed(text.slice(last)));
  }
  console.log(`${name}: ${commands} lệnh chạy thật, ${skipped} lệnh bỏ qua`);
}

// Bỏ những thứ khác nhau giữa các máy: mã commit, ngày giờ, số phiên bản Git, khoảng trắng cuối dòng.
function comparable(text) {
  return text
    .replace(/\b\d{10} [+-]\d{4}\b/g, "<giờ>")
    .replace(/^( ?Date: +).*$/gm, "$1<giờ>")
    .replace(/git version \S+.*/g, "git version <số>")
    .replace(ID, (id) => (id.length === 40 ? "<mã đầy đủ>" : "<mã>"))
    .split("\n")
    .map((line) => line.trimEnd())
    .join("\n")
    .trimEnd();
}

function createLab() {
  const base = realpathSync(mkdtempSync(join(tmpdir(), "learn-git-")));
  const home = join(base, "home");
  const github = join(base, "github");
  mkdirSync(home);
  mkdirSync(github);
  let cwd = home;
  let clock = START;
  let openPr = null;
  const settings = {
    "log.decorate": "short", // như khi in ra cửa sổ dòng lệnh
    [`url.file://${github}/.insteadOf`]: "https://github.com/",
  };
  const env = {
    ...Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith("GIT_") && !key.startsWith("GH_") && !key.startsWith("GITHUB_"))),
    HOME: home,
    XDG_CONFIG_HOME: join(home, ".config"),
    LC_ALL: "C",
    TZ: "Asia/Ho_Chi_Minh",
    COLUMNS: "80",
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_CEILING_DIRECTORIES: base,
    GIT_TERMINAL_PROMPT: "0",
    GIT_EDITOR: "false", // lệnh nào mở trình soạn thảo thì hỏng ngay, vì người học sẽ bị kẹt ở đó
    GIT_PAGER: "cat",
    GIT_CONFIG_COUNT: String(Object.keys(settings).length),
    ...Object.fromEntries(Object.entries(settings).flatMap(([key, value], index) => [[`GIT_CONFIG_KEY_${index}`, key], [`GIT_CONFIG_VALUE_${index}`, value]])),
  };
  const bash = (line, dir = cwd) => {
    clock += 300;
    const at = `${clock} +0700`;
    const cwdFile = join(base, "cwd");
    const run = spawnSync("bash", ["-c", `exec 2>&1\n${line}\nstatus=$?\npwd -P > "$LAB_CWD"\nexit $status`], { cwd: dir, env: { ...env, LAB_CWD: cwdFile, GIT_AUTHOR_DATE: at, GIT_COMMITTER_DATE: at }, encoding: "utf8", timeout: 20_000 });
    const out = run.stdout.replaceAll(`file://${github}/`, "https://github.com/").replaceAll(home, SHOWN_HOME);
    return { status: run.status, out, cwd: readFileSync(cwdFile, "utf8").trim() };
  };
  const mustRun = (line, dir) => {
    const run = bash(line, dir);
    if (run.status !== 0) throw new Error(`Lệnh chuẩn bị hỏng: ${line}\n${run.out}`);
    return run.out.trim();
  };
  // Bài đầu dạy ba dòng này; hai bài sau coi như người học đã làm.
  mustRun('git config --global user.name "Lan Nguyen" && git config --global user.email "lan@example.com" && git config --global init.defaultBranch main');

  // Người học đọc diff rồi bấm Merge pull request, Confirm merge, Delete branch trên trang GitHub.
  const mergeOnGitHub = () => {
    if (!openPr) return;
    const { url, branch, title } = openPr;
    openPr = null;
    const work = join(base, "merge");
    mustRun(`git clone -q ${url} ${work}`, base);
    mustRun(`git merge -q --no-ff -m "Merge pull request #1 from tenban/${branch}" -m "${title}" origin/${branch}`, work);
    mustRun(`git push -q origin main && git push -q origin --delete ${branch}`, work);
    rmSync(work, { recursive: true, force: true });
  };

  return {
    write: (name, content) => writeFileSync(join(cwd, name), content),
    read: (name) => (existsSync(join(cwd, name)) ? readFileSync(join(cwd, name), "utf8") : null),
    run(line) {
      mergeOnGitHub();
      const run = bash(line);
      cwd = run.cwd;
      return run;
    },
    onSkipped(line) {
      const repo = /^gh repo create (\S+) .*--source=\. --remote=origin/.exec(line)?.[1];
      if (repo) {
        mustRun(`git init -q --bare ${join(github, "tenban", `${repo}.git`)}`, base);
        mustRun(`git remote add origin https://github.com/tenban/${repo}.git`);
      }
      if (line.startsWith("gh pr create")) openPr = { url: "https://github.com/tenban/" + mustRun("git remote get-url origin").split("/tenban/")[1], branch: mustRun("git branch --show-current"), title: mustRun("git log -1 --format=%s") };
    },
    remove: () => rmSync(base, { recursive: true, force: true }),
  };
}
