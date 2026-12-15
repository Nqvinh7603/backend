---
title: "Evaluating LLM output: golden sets, LLM-as-judge and prompt regressions"
description: "Unit tests can't assert on free text: build a golden set, layer hard checks, reference comparison and LLM-as-judge, calibrate the judge against human labels, and stop a new prompt from degrading answers in CI."
date: 2026-11-27
area: spring
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [llm-evaluation, llm-as-judge, golden-set, regression-test, prompt, spring-ai]
coverIcon: "lucide:clipboard-check"
---

> **Backend in the AI era** series: [1. Calling an LLM from the backend](/en/posts/goi-llm-tu-backend) · [2. LLM API cost and latency](/en/posts/chi-phi-va-do-tre-llm-api) · [3. Prompt injection and LLM application security](/en/posts/prompt-injection-va-bao-mat-ung-dung-llm) · [4. Reviewing AI-written code](/en/posts/duyet-code-ai-viet) · [5. RAG with pgvector](/en/posts/rag-postgresql-pgvector) · [6. Hybrid search](/en/posts/tim-kiem-lai-full-text-vector-rerank) · [7. Observability for LLM calls](/en/posts/observability-cho-llm-call) · **8. Evaluating LLM output** · [9. Tool calling and agents](/en/posts/goi-tool-va-agent-trong-backend) · [10. An AI-agent-friendly codebase](/en/posts/codebase-than-thien-voi-ai-agent)

:::summary
```mermaid
flowchart LR
  G["Golden set<br/>200 cases"] --> R["Run the new prompt/model"]
  R --> K["Hard checks<br/>schema, citations"]
  K --> J["LLM-as-judge<br/>with a rubric"]
  J --> C{"Pass rate ≥ the old version?"}
  C -->|yes| M["Merge"]
  C -->|no| X["Block the PR"]
```

- LLM output is free text and non-deterministic; you can't `assertEquals`, only score it over a set of cases.
- **Golden set**: 100–300 real questions with answers or criteria, grouped into slices, grown from incidents.
- Layer the checks: cheap, reliable hard checks first, LLM-as-judge next, human grading of samples to calibrate the judge.
- Judges are biased (they like long answers, and themselves); use yes/no rubrics, a model from another family, and measure agreement with humans.
- Changing the prompt, the model or retrieval is a code change: run the golden set before merging.

**Read on if:** your team tunes prompts by "it reads fine", or your LLM feature tests mock the model and are always green.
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

## 1. The problem

A team tweaks the support bot's prompt to be "friendlier". All 312 unit tests stay green because the model is mocked. A week later, 18% of refund answers say "30 days" while the policy is 14.

## 2. Key idea

Code around the LLM can be tested like any code. The **behavior** of prompt plus model can only be measured statistically over a set of cases: free text means scoring by criteria, non-determinism means measuring rates, wide-reaching changes mean comparing **each slice** with the old version. The merge gate compares with the **baseline** (what's running), not with 100%.

| Check | Use when | Don't use when |
| --- | --- | --- |
| Hard checks (schema, regex, has a citation, length) | structured output, clear rules | judging tone or correctness of meaning |
| Reference comparison | there's a single right answer: "14 days", "SKU-889" | open questions |
| Embedding similarity | quickly flagging far-off cases | deciding pass/fail: one wrong number still looks "similar" |
| LLM-as-judge with a rubric | correct meaning, grounded in sources, right tone | not yet calibrated against humans |
| Human grading | calibrating the judge, before big releases | every PR |

## 3. In Java

```java
@Tag("llm-eval")   // runs on PRs that change prompts/models, and nightly
@SpringBootTest
class RefundAnswerEvalTest {
    @Autowired ChatClient support;                                 // prompt and model under test
    @Autowired @Qualifier("judge") ChatClient.Builder judgeModel;  // a different model family

    @Test
    void refundAnswersStayAboveBaseline() {
        var judge = FactCheckingEvaluator.builder(judgeModel).build();
        List<GoldenCase> cases = Golden.load("golden/refund.jsonl");   // 200 cases
        List<String> failed = new ArrayList<>();
        for (GoldenCase c : cases) {
            String answer = support.prompt().user(c.question()).call().content();
            boolean ok = answer.contains(c.mustCite())                 // hard check first
                    && judge.evaluate(new EvaluationRequest(c.question(), List.of(new Document(c.policyText())), answer)).isPass();
            if (!ok) failed.add(c.id());
        }
        double passRate = 1 - (double) failed.size() / cases.size();
        assertThat(passRate).as("failed: %s", failed).isGreaterThanOrEqualTo(0.95); // baseline 0.96
    }
}
```

Other languages: Python has promptfoo, DeepEval, Ragas; Node.js uses promptfoo.

::::deep[How judges are biased, and noise with 200 cases]
- **Common biases**: preferring longer answers, preferring their own model's style, order effects when comparing two answers, leniency with vague rubrics. Fixes: yes/no per criterion, a judge from another model family, swapping order in pairwise comparisons.
- **Calibration**: humans label 50–100 cases; measure how often the judge agrees. Low agreement means fixing the rubric before trusting the judge.
- **Noise**: with 200 cases, each case is 0.5 points, and rerunning the same prompt moves a few points. Make the threshold "no slice drops more than 3 points", and rerun when results sit near it.
- **Hidden set**: keep some cases out of prompt tuning so you don't "memorize" the golden set.
- Pin dated model versions; aliases like `-latest` change the model without anyone deploying.
::::

## 4. Working with AI

**Hand to AI:** generating question variants from real cases, writing a JSONL harness, drafting rubrics, summarizing failed cases by error group.

**Check yourself in AI-written code:**

- [ ] Expected answers are human-reviewed, not copied from current output.
- [ ] The judge gets the question, the policy or context, and the answer; the answer never goes in the context slot.
- [ ] The judge is from another model family and its agreement with human labels was measured.
- [ ] Assertions use the pass rate versus baseline, with per-slice results and the list of failed ids.
- [ ] Tests calling a real model have their own tag and don't run on every local build.

## 5. Exercises

### Exercise 1: Review an evaluation test

The AI says "checks answers are factually grounded with FactCheckingEvaluator". The test is 100% green even when you deliberately break the prompt. Why?

```java
String answer = support.prompt().user(c.question()).call().content();
var verdict = FactCheckingEvaluator.builder(ChatClient.builder(chatModel)).build()
        .evaluate(new EvaluationRequest(c.question(), List.of(new Document(answer)), answer));
assertThat(verdict.isPass()).isTrue();
```

::::deep[Solution 1]
`FactCheckingEvaluator` checks whether the answer is supported by the documents in `dataList` (it ignores `userText`). The test passes **the answer itself** as the document, so every answer supports itself. A secondary bug: the judge uses the same `chatModel` that generated the answer.

Fix: `new EvaluationRequest(c.question(), List.of(new Document(c.policyText())), answer)`, with a judge from another model family. Prove it: add a control case with a fixed wrong answer ("30 days") and assert `isPass() == false`. An evaluation harness needs a red test first too.
::::

### Exercise 2: Read a regression

Nobody changed the prompt or code, but the nightly run drops from 94% to 90%; the "no diacritics" slice falls from 91% to 64%, other slices unchanged. Traces show `gen_ai.response.model` changed from `...-2026-05-01` to `...-2026-09-12` two days ago. Diagnose it, say what to do in 15 minutes, fix the root cause.

::::deep[Solution 2]
- The config calls the model through an alias; the provider moved the alias to a new version that's worse at Vietnamese without diacritics. It's a "deploy" you didn't make.
- 15 minutes: pin the model to the dated version (`...-2026-05-01`).
- Root fix: always pin versions; upgrading the model is a PR that runs the full golden set; alert when `gen_ai.response.model` differs from the expected value.
::::

## Summary

- Unit tests with a mocked model can't measure output quality; a golden set can.
- The golden set has slices, human-reviewed answers and a hidden part.
- Hard checks first, LLM-as-judge next, human grading to calibrate the judge.
- The merge gate compares with the baseline per slice, not with 100%.
- Pin model versions; changing the model is a code change.

Further reading: [Observability for LLM calls](/en/posts/observability-cho-llm-call).

## Useful phrases for interviews

- "Every prompt change runs against a golden set of 200 cases."
- "We only trust the LLM-as-judge after calibrating it against human labels."
- "The rubric has four yes/no criteria."
- "The gate compares against the baseline, not against 100%."
- "The overall score hid a drop in the refund slice."
- "LLM output is non-deterministic, so we measure pass rates."
- "A silent model alias upgrade caused the regression."
