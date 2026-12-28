# Runnable exercises: format

Every directory here is one exercise that members run and submit on SteelReed ("Luyện code" on `/project/`, page
`/practice/<slug>/`). The API loads them at startup (`ExerciseCatalog`) and refuses to start if one is malformed; the
web app reads the public part at build time (`apps/web/src/features/practice/server/catalog.ts`). CI runs
`ExerciseCatalogTest` (`./mvnw verify`), which compiles and runs every exercise on the JDK.

The runner box has 1 vCPU and one sandbox slot. Keep exercises cheap: stdin in, stdout out, a few tests, each test well
under its time limit (aim for < 1 s including JVM start), inputs in KB, not MB.

## Directory

```
<slug>/                     slug = [a-z0-9-]{1,120}; fix-ai exercises start with "sua-ai-"
  exercise.properties       metadata, below (UTF-8)
  statement.vi.md           problem statement, Vietnamese
  statement.en.md           problem statement, English
  Main.java                 starter code shown in the editor (fix-ai: the AI's code, bug included)
  solution/Main.java        reference solution (secret: see "Solution")
  examples/1.in, 1.out …    visible tests: the member sees input and expected output
  hidden/1.in, 1.out …      hidden tests: only the verdict leaves the API, plus the note of a test that failed
```

- Tests are numbered from 1 with no gap; examples ≥ 1, examples + hidden ≤ 20. One `.in` ≤ 1 MB, all inputs ≤ 3 MB,
  one `.out` ≤ 48 KB. Prefer 2 examples and 3–4 hidden tests.
- Grading compares stdout with `.out` line by line, ignoring trailing spaces and the final newline (`Grader`). Output
  must be deterministic: no hash-order iteration, no timestamps, no randomness without a fixed seed.
- The class is always `public class Main` with `main(String[])`, Java 25, no packages, no libraries beyond the JDK.
  Exception: the beginner exercises `hoc-*` use `void main()` with `IO.readln` and `IO.println` and no class around
  it, the way the lessons write it. Other classes and records may sit below `main` in the same file.

## exercise.properties

| Key | Required | Values | Meaning |
| --- | --- | --- | --- |
| `title.vi`, `title.en` | yes | text | Name in the catalog and on the page. Say what the code does and the trap, e.g. "Phân trang: trang cuối biến mất". |
| `kind` | no (default `write`) | `write`, `fix-ai` | `write`: write code from a skeleton. `fix-ai`: the starter is code an AI wrote; find and fix the bug. |
| `difficulty` | yes | `easy`, `medium`, `hard` | Shown as Dễ / Vừa / Khó (Easy / Medium / Hard). Never use seniority words (junior, senior…) anywhere in an exercise. |
| `minutes` | yes | 1–120 | Honest estimate for someone who knows the topic. |
| `topic` | yes | `java-core`, `oop-design`, `dsa`, `database`, `api-web`, `spring`, `concurrency`, `devops-tooling`, `messaging`, `system-design`, `security` | Roadmap area (`src/lib/taxonomy.ts`); the catalog filters on it. |
| `access` | yes | `free`, `pro`, `pro_only` | `free`: any signed-in member can run and submit. `pro`: running needs Pro or a Pro trial use (3 distinct exercises a day). `pro_only`: the hardest ones, running needs Pro and never takes a trial use; guests and members without Pro see only the title, difficulty, tags and a one-line summary. Target mix: ~25% free (easy), ~20% pro_only (hardest), the rest pro. |
| `lab` | no | post slug | The MiniWallet lab this exercise belongs to; the editor then also shows on `/project/<lab>/`. Omit for standalone exercises. |
| `order` | no (default 1000) | integer | Position in the catalog (ascending, then slug). Fix-ai: 10, 20, 30…; lab exercises: 110+. |
| `hint.N.vi`, `hint.N.en` | 2–3 hints | text, inline Markdown | Progressive hints, revealed one at a time: 1 = where to look (a concrete input to try), 2 = why it breaks (the mechanism), 3 = the fix in one line. Each hint must make sense without the next one. |
| `aiClaim.vi`, `aiClaim.en` | fix-ai only (forbidden otherwise) | text | The confident claim the AI made about its code, in first person, as an AI assistant would say it: "thread-safe, đã test". It must be plausible and wrong. |
| `hiddenNote.N.vi`, `hiddenNote.N.en` | one per hidden test | text, inline `code` | What hidden test N tries and what goes wrong there, at most 200 characters. The member reads it only after that test failed on their code. Name the case and the symptom ("Hai phần tử cần xoá đứng cạnh nhau: phần tử thứ hai bị bỏ qua."), never the fix, the raw input or the whole expected output. |
| `timeLimitMs` | yes | 500–10000 | Wall time per test in the sandbox (0.5 CPU, JVM start included). 3000 is the default; ask for more only with a reason in a comment. |
| `memoryMb` | yes | 32–256 | `-Xmx` per test. 128 is the default. |

Values are Java properties: one `key=value` per line, `#` comments, no line continuations needed (keep each value on
one line). Inline Markdown in hints and statements: `` `code` ``, `**bold**`, `*italic*`.

## Statement (statement.vi.md / statement.en.md)

Short Markdown: paragraphs, `-` lists, `|` tables, inline code, `**bold**`. No `#` headings, no code fences (the code
is in the editor), no examples (the page shows `examples/*.in`/`.out`). Every statement has the same fixed shape; a
paragraph that is only `**X**` is a section heading (the web renders it as one), so keep a blank line before and
after it. Aim for ≤ ~110 words, but never drop a fact needed to solve it (formats, rounding, ordering, tie rules).

| vi | en | Content |
| --- | --- | --- |
| (no heading) | (no heading) | One sentence of context in domain terms, with a concrete number ("Kế toán đối soát 2.000 hoá đơn mỗi ngày…"). |
| `**Yêu cầu**` | `**Task**` | 1–3 lines: what to print or which function to write. Fix-ai: what must hold, then the fixed sentence "Code bên dưới do AI viết. Ví dụ chạy đúng, nhưng có test ẩn sai. Tìm lỗi và sửa, giữ nguyên định dạng vào ra." / "An AI wrote the code below. The examples pass, but some hidden tests fail. Find the bug and fix it, keeping the input and output format." If part of the code is a harness, add which class to fix. |
| `**Đầu vào / Đầu ra**` | `**Input / Output**` | `-` bullets: `Đầu vào:` / `Input:` (stdin lines), `Đầu ra:` / `Output:` (stdout lines, exact format). Extra one-line bullets for commands or precise definitions (how a percentile is computed…). |
| `**Giới hạn**` | `**Constraints**` | `-` bullets with the numeric limits: counts, value ranges. Never a limit the tests break. |

`aiClaim.vi`/`aiClaim.en`: at most ~2 lines (≤ 150 characters).

Style: `docs/content-style.md` (short sentences, no filler). vi and en say the same thing; neither is a loose
translation.

## Fix-ai exercises: the rules

A fix-ai exercise trains the habit of not trusting a confident claim. Each one is one realistic bug an AI assistant
writes, in code that looks finished.

- **One bug**, the one named in the title. Everything else in the starter is correct, idiomatic code; no TODOs, no
  hints in comments, no obviously wrong lines. Comments describe intent, the way the AI would write them.
- **The examples pass on the starter.** They are "the AI's tests": the happy path that hides the bug. The hidden tests
  expose it. `ExerciseCatalogTest` enforces both.
- **The starter fails at least one hidden test** (wrong answer, runtime error or time limit), and the reference
  solution passes all of them. Enforced for every exercise, not only fix-ai.
- **The fix is small** (one to five lines). The solution keeps the starter's structure and explains the fix in a
  `// Sửa: …` comment right above the changed lines (Vietnamese, as in the existing ones).
- **Deterministic, never flaky.** Race conditions are forced, not hoped for: the harness makes the bad interleaving
  happen with latches (see `sua-ai-lazy-cache-check-then-act`: thread B starts only when thread A is inside the slow
  call, and the slow call waits with a timeout for a second caller, so the buggy code always double-loads and the fixed
  code always loads once). No `Thread.sleep` to "make it likely", no reliance on hash order, GC or JIT. Run the buggy
  starter 15+ times locally and check the output never changes.
- **Harness vs. code to fix.** When the exercise needs a harness (threads, counters), put it below a
  `// ===== Phần dưới là harness của bài (không cần sửa).` line and say in the statement which class to fix.

Good bug families for the next ones: equals/hashCode contracts, BigDecimal scale and rounding, `==` on boxed types or
strings, integer overflow, off-by-one in ranges and pagination, mutation while iterating, check-then-act races,
non-atomic counters, `SimpleDateFormat` shared across threads, time zones and `LocalDate` vs `Instant`, swallowed
exceptions, resource leaks, N+1 in a loop over a fake repository, `Optional.get()`, `String.split` with regex
characters, `substring`/`indexOf` edge cases, mutable keys in a `HashSet`, `Arrays.asList` immutability, retries
without idempotency keys.

## Solution

`solution/Main.java` is never part of an exercise response. `GET /api/code/exercises/<slug>/solution` returns it only
once the member's submission passed every test, or after 3 submissions that compiled and failed (compile errors and
example runs do not count). The rule is enforced in `CodeRunService.solution`, and the UI shows the counter from
`progress.failedSubmits`. Progress lives in `code_progress` (V14), not in `code_job`, which is purged after 30 days.

## Checklist for a new exercise

1. Create the directory and the files above; copy an existing `sua-ai-*` exercise as a template.
2. Write the starter, then the solution as a copy with the fix.
3. Write `examples/*.in` (pass on the starter) and `hidden/*.in` (at least one fails on the starter). Generate every
   `.out` by running the solution, then read the outputs and check them by hand against the statement. Write one
   `hiddenNote.N` per hidden test; only say the AI's code breaks there if you saw it break.
4. Run `./mvnw -q test -Dtest=ExerciseCatalogTest` in `apps/api`: it checks metadata, that the solution passes all
   tests, that the starter compiles and fails a hidden test, and (fix-ai) that the starter passes the examples.
5. Build the web app (`npx next build` in `apps/web`): the page `/practice/<slug>/` and the catalog row appear on
   their own. No web code changes are needed for a new exercise.
