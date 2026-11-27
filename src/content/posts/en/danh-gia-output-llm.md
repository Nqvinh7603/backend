---
title: "Evaluating LLM output: golden sets, LLM-as-judge and prompt regressions"
description: "Unit tests can't assert on free text: build a golden set, layer hard checks, reference comparison and LLM-as-judge, calibrate the judge against human labels, and stop a new prompt from degrading answers in CI."
date: 2026-11-27
area: spring
level: senior
kind: concept
series: backend-advanced
tags: [llm-evaluation, llm-as-judge, golden-set, regression-test, prompt, spring-ai]
coverIcon: "lucide:clipboard-check"
---

> **Backend in the AI era** series: [1. Calling an LLM from the backend](/en/posts/goi-llm-tu-backend) · [2. LLM API cost and latency](/en/posts/chi-phi-va-do-tre-llm-api) · [3. Prompt injection and LLM application security](/en/posts/prompt-injection-va-bao-mat-ung-dung-llm) · [4. Reviewing AI-written code](/en/posts/duyet-code-ai-viet) · [5. RAG with pgvector](/en/posts/rag-postgresql-pgvector) · [6. Hybrid search](/en/posts/tim-kiem-lai-full-text-vector-rerank) · [7. Observability for LLM calls](/en/posts/observability-cho-llm-call) · **8. Evaluating LLM output** · [9. Tool calling and agents](/en/posts/goi-tool-va-agent-trong-backend) · [10. An AI-agent-friendly codebase](/en/posts/codebase-than-thien-voi-ai-agent)

:::summary
```mermaid
flowchart LR
  G["Golden set<br/>200 cases"] --> R["Run new prompt/model"]
  R --> K["Hard checks<br/>schema, citations"]
  K --> J["LLM-as-judge<br/>with a rubric"]
  J --> C{"Pass rate ≥ old version?"}
  C -->|yes| M["Merge"]
  C -->|no| X["Block the PR"]
```

- LLM output is free text and non-deterministic; you can't `assertEquals`, only score over a set of cases.
- Golden set: 100–300 real questions with answers or criteria, split into slices, grown from incidents.
- Layer it: cheap, certain hard checks first, LLM-as-judge next, humans grade samples to calibrate the judge.
- Judges are biased (prefer long answers, prefer themselves); use yes/no rubrics, a different model family, measure agreement with humans.
- Changing the prompt, the model or retrieval is a code change: run the golden set before merging.

**Read on if:** your team edits prompts by "reads fine to me", or the tests for your LLM feature mock the model and so are always green.
:::

::::sheet
### Three layers of checks
| Layer | Example | Cost |
| --- | --- | --- |
| Hard checks | valid JSON schema, has citations, no banned phrases, length | near 0 |
| Reference comparison | numbers match, correct answer matches | low |
| LLM-as-judge | "does the answer match the policy?" | 1 call per case |

### Golden set
- 100–300 cases from real questions and incidents
- Each case: question, documents/context, answer or criteria, slice
- Never generate it from the current output

### A judge is trustworthy when
- The rubric is yes/no per criterion, not a 1–10 scale
- It's a different model family from the generator
- It agrees ≥ 80–90% with human labels on 50–100 samples

### Remember
- Compare with the old version, not with 100%.
- Run each case 2–3 times when the rate is near the threshold.
- Look per slice, not just at the total.
### Interview points
- How do you test an LLM feature? → Golden set, layered checks, baseline comparison in CI.
- Can you trust LLM-as-judge? → Once calibrated against human labels.
- Is 92% vs 90% a real difference? → Not with 200 cases; repeat runs, add cases.
### Common mistakes
- Mocking the model and calling it a test of the LLM feature.
- Using the generating model as judge, prompted "is this answer good".
- Giving the judge the answer as both context and claim.
::::

## 1. The real problem

The team rewrote the support bot's prompt to be "friendlier". All 312 unit tests stayed green because the model was mocked. A week later, 18% of refund answers said "30 days" while the policy is 14; customers filed complaints before anyone noticed.

## 2. Why tests usually miss it

**Key idea:** the code around the LLM is testable like any other code; the **behaviour** of prompt plus model can only be measured statistically over a set of cases.

```mermaid
flowchart TB
  P["Change: prompt, model,<br/>RAG top-k, temperature"] --> O["Output changes<br/>for some cases"]
  O --> U["Unit tests with a mocked model:<br/>still green"]
  O --> E["Golden set of 200 cases:<br/>94% → 81%"]
  E --> S["'Refund' slice:<br/>97% → 62%"]
```

Three properties defeat traditional tests:

| Property | Consequence | How to cope |
| --- | --- | --- |
| Free text | the same meaning, a hundred phrasings | grade against criteria, don't compare strings |
| Non-deterministic | same input, right this time, wrong the next | measure rates over many cases, repeat runs |
| Wide blast radius | one sentence in the prompt affects every kind of question | slice the set, compare each slice with the old version |

This isn't specific to Java: every "machine learning in the loop" system, such as search ranking or recommendations, is evaluated offline on a fixed dataset before going to production.

## 3. Mental model

**Key idea:** use the cheapest check that's enough for each criterion; LLM-as-judge only for what code can't check, and the judge itself must be checked.

| Check | Use when | Don't use when |
| --- | --- | --- |
| Hard checks (schema, regex, has citation, length) | structured output, clear rules | judging tone, correctness of meaning |
| Reference comparison (numbers, codes, correct answer) | there's one answer: "14 days", "SKU-889" | open-ended questions |
| Embedding similarity to a sample answer | quickly flagging far-off cases | deciding pass/fail: an answer with one wrong number is still very "similar" |
| LLM-as-judge with a rubric | correct, complete, grounded in documents, right tone | not yet calibrated against humans |
| Human graders | calibrating the judge, hard cases, before big releases | every PR |
| Online: feedback, A/B | measuring real value | replacing checks before merge |

The merge gate compares with the **baseline** (the running version), not with 100%: "no slice drops more than 3 points and the total doesn't drop".

## 4. In Java

**Key idea:** one JUnit test reads the golden set, runs hard checks first, then lets Spring AI's `FactCheckingEvaluator` judge; assert on the pass rate, not on each answer.

```java
@Tag("llm-eval")   // runs when a PR changes the prompt/model, and nightly
@SpringBootTest
class RefundAnswerEvalTest {
    @Autowired ChatClient support;                          // prompt and model under test
    @Autowired @Qualifier("judge") ChatClient.Builder judgeModel; // a different model family

    @Test
    void refundAnswersStayAboveBaseline() {
        var judge = FactCheckingEvaluator.builder(judgeModel).build();
        List<GoldenCase> cases = Golden.load("golden/refund.jsonl");   // 200 cases
        List<String> failed = new ArrayList<>();
        for (GoldenCase c : cases) {
            String answer = support.prompt().user(c.question()).call().content();
            boolean ok = answer.contains(c.mustCite())              // hard checks: cheap, certain
                    && answer.length() < 1_200
                    && judge.evaluate(new EvaluationRequest(c.policyText(), List.of(), answer)).isPass();
            if (!ok) failed.add(c.id());
        }
        double passRate = 1 - (double) failed.size() / cases.size();
        assertThat(passRate).as("failed: %s", failed).isGreaterThanOrEqualTo(0.95); // baseline 0.96
    }
}
```

Other languages: Python has promptfoo, DeepEval and Ragas; Node uses promptfoo or a hand-rolled Vitest harness; the golden set and the layers are identical. Checked against the Spring AI 2.1 docs (`Evaluator`, `RelevancyEvaluator`, `FactCheckingEvaluator`).

::::deep[The golden set: format, where cases come from, keeping it clean]

```json
{"id": "refund-017", "slice": "refund", "question": "I bought it on 3 Nov; can I return it today, 20 Nov?",
 "policyText": "Customers may return goods within 14 days of delivery...", "mustCite": "refund-policy",
 "forbidden": ["30 days"], "expected": "No, more than 14 days have passed"}
```

- **Where cases come from**: real questions from logs (PII-redacted, see [Observability for LLM calls](/en/posts/observability-cho-llm-call)), 1–3 new cases per incident, edge cases written by people (Vietnamese without diacritics, out-of-scope questions, deliberate attempts to mislead the model).
- **Slices**: split by business area and by question type (no diacritics, multi-part, must refuse). The total hides a small slice dropping sharply.
- **Don't** let the AI generate expected answers from the current output and treat them as correct: the golden set then locks in today's bugs. AI may generate **questions**; people approve answers.
- Keep a part (20%) as a hidden set you never look at while tuning the prompt, to avoid overfitting to the golden set.
- The golden set lives in Git next to the prompt and changes through PRs like code.
::::

::::deep[LLM-as-judge: biases and calibration]
| Bias | What it looks like | Reduce it with |
| --- | --- | --- |
| Verbosity | long, rambling answers score higher | a "concise" criterion in the rubric, a length limit in the hard checks |
| Self-preference | a judge rates its own model's answers higher | a judge from a different model family |
| Position | in A/B comparisons it favours the first one | grade both orders, count only when they agree |
| Scale drift | a 7/10 today differs from a 7/10 next week | yes/no questions per criterion |

Calibration: two people label 50–100 answers pass/fail, run the judge on the same set, measure agreement (or Cohen's kappa). Below about 80%, fix the rubric before making the judge a merge gate. Recalibrate whenever the judge model changes.

Spring AI's `RelevancyEvaluator` checks whether the answer is relevant to the question and the retrieved context, which suits RAG:

```java
EvaluationRequest req = new EvaluationRequest(
        question,
        chatResponse.getMetadata().get(RetrievalAugmentationAdvisor.DOCUMENT_CONTEXT),
        chatResponse.getResult().getOutput().getText());
boolean relevant = new RelevancyEvaluator(ChatClient.builder(judgeChatModel)).evaluate(req).isPass();
```

The `RelevancyEvaluator` template can be replaced through the builder's `.promptTemplate()`; it must contain `query`, `response` and `context`. The docs page still shows `new FactCheckingEvaluator(builder)`, but in Spring AI 2.1.0 that constructor is `protected`; use `FactCheckingEvaluator.builder(chatClientBuilder).build()` (checked by compiling against the 2.1.0 jar).
::::

::::deep[Statistical noise, cost and where it sits in CI]
- 200 cases, true rate 92%: each run may land anywhere from 89–95% by chance alone (standard error about 1.9 points). A 2-point gap between two prompts says nothing yet. What to do: run each case 3 times and take the majority, compare on the same set, set an explicit allowed drop.
- Use a low `temperature` in evaluation if production uses a low one; evaluating at a different temperature measures a different system.
- Cost: 200 cases × (1 generation call + 1 judge call) × 3 runs ≈ 1,200 calls. With a small model that's a few USD per run; run it when a PR touches prompt files, the model or RAG config, and nightly on main.
- The hard-check layer and tests of the code around the LLM (JSON parsing, error handling, timeouts) stay mocked unit tests as in [Unit testing with JUnit 5 and Mockito](/en/posts/unit-test-junit-5-va-mockito), run on every PR.
- Also measure duration and tokens of the evaluation run: a prompt that scores 1 point higher with twice the tokens may not be worth it (the same thinking as in [Performance testing](/en/posts/performance-test-load-stress-soak)).
::::

## 5. Working with AI

**Key idea:** AI is good at generating questions, writing the harness and drafting rubrics; people must own the correct answers, the judge calibration and the threshold.

**Hand to the AI:** generating question variants from real cases, a harness that reads JSONL, a draft rubric, summarising failed cases by error type.

**Check yourself in AI-written code:**

- [ ] Expected answers were approved by a person, not copied from the current output.
- [ ] The judge gets exactly three things: question, context or policy, answer; the answer never sits in the context slot.
- [ ] The judge uses a different model family, a yes/no rubric, and its agreement with human labels was measured.
- [ ] Assertions are on the pass rate against a baseline, with the list of failed ids.
- [ ] Results are reported per slice.
- [ ] Tests calling a real model have their own tag and don't run on every local build.
- [ ] There's a hidden set not used while tuning the prompt.

**Sample prompt:**

```text
Here are 20 real refund questions and the current policy.
1. Generate 60 variants: no diacritics, multi-part, out of scope, deliberately misleading.
2. For each, give the slice and yes/no pass criteria; DO NOT write sample answers.
3. Write a judge rubric: 4 yes/no criteria, one sentence each.
4. Point out which questions need a person to write the answer because the policy is ambiguous.
```

## 6. Exercises for the AI era

**Key idea:** train judgment: find the bug in an evaluation harness, choose the merge gate, read a regression result.

### Exercise 1: Review an evaluation test the AI wrote

The AI wrote the test below, described as "checks answers stay factual with FactCheckingEvaluator". It's 100% green even when you deliberately break the prompt. Why?

```java
String answer = support.prompt().user(c.question()).call().content();
var verdict = FactCheckingEvaluator.builder(ChatClient.builder(chatModel)).build()
        .evaluate(new EvaluationRequest(answer, List.of(), answer));
assertThat(verdict.isPass()).isTrue();
```

::::deep[Solution to Exercise 1]
`FactCheckingEvaluator` checks whether the "claim" (`responseContent`) is supported by the "document" (`userText`). The test passes **the answer itself** in both slots, so every answer supports itself. A secondary bug: the judge uses the same `chatModel` as the generator.

Fix: `new EvaluationRequest(c.policyText(), List.of(), answer)` with the policy from the golden set, and a judge from a different model family. Prove it: add a "control" case with a fixed wrong answer ("30 days") and assert the judge returns `isPass() == false`. An evaluation harness needs a red test first too.
::::

### Exercise 2: Choose the merge gate

A team of 6, 10 prompt-changing PRs a week. The AI proposes (A) every PR runs 300 cases with LLM-as-judge and is blocked below 95%. Or (B) every PR runs hard checks on 300 cases plus the judge on the 60 cases of the affected slice, compared with the baseline; the full run happens nightly. Choose, and say what would change your mind.

::::deep[Solution to Exercise 2]
Choose **B**. A's absolute 95% threshold will block unrelated PRs when noise pushes the result to 94%, and the team will learn to rerun until green. B is about 5 times cheaper, gives fast feedback, and compares with the baseline so noise rarely blocks wrongly; the nightly run catches cross-slice effects.

Switch to A when the feature is high-risk (medical, financial, legal), prompt-changing PRs are rare, or an incident already slipped through because a slice wasn't run in the PR.
::::

### Exercise 3: Read a regression result

Nobody changed a prompt or code, but the nightly run: total from 94% to 90%; the "no diacritics" slice from 91% to 64%, other slices unchanged. Traces show `gen_ai.response.model` changed from `...-2026-05-01` to `...-2026-09-12` two days ago. Diagnose, what to do in 15 minutes, root fix.

::::deep[Solution to Exercise 3]
The config calls the model through an alias (`-latest` or an undated name), and the provider moved the alias to a new version that handles Vietnamese without diacritics worse. It's a "deploy" you didn't make.

15 minutes: pin the model to the dated version (`...-2026-05-01`) in configuration. Root fix: always pin model versions; upgrading the model is a PR that runs the full golden set; alert when `gen_ai.response.model` differs from the expected value. Add more no-diacritics cases if that slice is thin.
::::

## Remember

- [ ] Explain why unit tests with a mocked model can't measure output quality.
- [ ] Build a golden set with slices, human-approved answers and a hidden set.
- [ ] Layer the checks: hard checks, reference comparison, LLM-as-judge, human graders.
- [ ] Name four judge biases and how to calibrate against human labels.
- [ ] Gate merges against a baseline and understand the statistical noise of 200 cases.
- [ ] Review AI-written evaluation harnesses with the checklist in section 5; demand a control case that turns the judge red.

## References

- [Spring AI: Evaluation testing](https://docs.spring.io/spring-ai/reference/api/testing.html) (`Evaluator`, `RelevancyEvaluator`, `FactCheckingEvaluator`)

Related: [Unit testing with JUnit 5 and Mockito](/en/posts/unit-test-junit-5-va-mockito), [Performance testing: load, stress, soak](/en/posts/performance-test-load-stress-soak).

## Useful phrases for interviews

- "Every prompt change runs against a golden set of 200 cases."
- "We only trust the LLM-as-judge after calibrating it against human labels."
- "The rubric has four yes/no criteria."
- "The gate compares against the baseline, not against 100%."
- "The overall score hid a drop in the refund slice."
- "LLM output is non-deterministic, so we measure pass rates."
- "A silent model alias upgrade caused the regression."
