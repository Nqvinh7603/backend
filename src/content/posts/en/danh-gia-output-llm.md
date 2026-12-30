---
title: "Evaluating LLM output: golden sets, LLM-as-judge and prompt regressions"
description: "A prompt was edited to sound friendlier, 312 unit tests stayed green, and 18% of refund answers then gave the wrong number of days. How to build a set of real questions, what to check first, and how to read a 95% score."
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
Unit tests with a mocked model can't tell you whether the answers are any good. What you can measure is a set of about 200 real questions with answers approved by a person, run again whenever the prompt, the model or the document search changes. Check with code whatever code can check, let a different model grade the rest, and always compare with the version now running.
:::

::::sheet
### Three layers of LLM output checks
Check with code first, then let a model grade the rest.

| Layer | Example | Cost |
| --- | --- | --- |
| Code checks | JSON matches the schema, has citations | near 0 |
| Answer comparison | right numbers, right answer | low |
| LLM-as-judge | "does the answer match the policy?" | 1 call per question |

### What a golden set contains
A **golden set** is real questions with human-approved answers.

- Take 100–300 questions from logs and past wrong answers
- Each has documents and an answer or criteria
- Don't use current output as the answers

### When you can trust LLM-as-judge
**LLM-as-judge** means another model grades the answers.

- Each criterion is graded yes or no
- The judge is from a different model family
- It agrees with people on at least 80% of 50–100 answers

### Remember
- Compare with the running version; don't ask for 100%.
- Rerun 2–3 times when the score is near the threshold.
- Check the pass rate of each group.
### Interview points
- How do you test an LLM feature? → Run a golden set in CI and compare with the baseline.
- Can you trust LLM-as-judge? → Yes, once it agrees with human graders.
- Is 92% better than 90%? → Not certain with 200 questions, so rerun or add more.
### Common mistakes
- Mocking the model and assuming the answers are tested.
- Letting the answering model grade itself on vague criteria.
- Giving the judge the answer as its reference.
::::

A team edits the support bot's prompt to make it "friendlier". Five sample answers look fine, 312 unit tests are green, and it gets merged. A week later, 18% of refund answers say customers have 30 days, while the policy says 14. Those tests mock the model, so nobody had checked the words it writes.

## Build a golden set from real customer questions

**Measure the share of correct answers on about 200 real questions, because the same prompt gives different text on each run.**

`assertEquals` doesn't work on answers like that. The set of questions, each with an answer or criteria, is called a golden set.

- Take questions from real logs and from past wrong answers.
- Split into groups, such as refunds, delivery, questions typed without accents, because the overall number often hides one group getting worse.
- A person must approve the expected answers. If you reuse the bot's current answers, its mistakes become the expected ones.
- Keep a few dozen questions unseen while you edit the prompt, to test it on questions you haven't looked at.

## Grade answers with code and LLM-as-judge

**Check with code first, and ask another model to grade only what code can't check (LLM-as-judge).**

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

| Grading method | Use it for | Note |
| --- | --- | --- |
| Plain code | Contains "14 days", JSON matches the schema, links to a source | Almost free, always the same result |
| Embeddings | Avoid them for deciding right or wrong | "30 days" and "14 days" have very close embeddings |
| LLM-as-judge | Does the answer follow the policy | Has biases: favours long answers and its own style, passes easily when criteria are vague |

To reduce the bias:

1. Ask whether each criterion is met, instead of a score from 1 to 10.
2. Use a model from a different family than the one being evaluated.
3. Have people grade 50 to 100 answers by hand and compare. If they agree less than 80% of the time, fix the criteria first.

## Compare the pass rate with the baseline before merging

**The bar for blocking a PR is the score of the version in production. Don't demand 100%, because that version doesn't reach it either.**

```mermaid
flowchart LR
  G["Golden set<br/>200 cases"] --> R["Run the new prompt/model"]
  R --> K["Hard checks<br/>schema, citations"]
  K --> J["LLM-as-judge<br/>with a rubric"]
  J --> C{"Pass rate ≥ the old version?"}
  C -->|yes| M["Merge"]
  C -->|no| X["Block the PR"]
```

A small gap isn't enough to decide:

| Questions | How much the score moves |
| --- | --- |
| 200 | Random error is about 1.5 percentage points either way, so 95% isn't clearly worse than 96% |
| A group of 25 | One more wrong answer costs 4 points |

When the result is close to the bar, rerun it two or three times or add questions to that group, then read the failures.

Running all 200 costs money and takes a few minutes, so put the test behind its own tag. Run it only when a PR touches the prompt, the model or the document search, and once a night.

The nightly run catches changes that skip PRs, like a `-latest` model name pointing to another version. Write the exact version. With Claude, an id such as `claude-sonnet-5-6` is already fixed. Moving to a new one is a PR that must pass the golden set.

## Exercises

### Exercise 1: Fix a FactCheckingEvaluator test that never fails

AI wrote a test that "checks answers are factual using FactCheckingEvaluator". You deliberately change the prompt so the bot answers wrongly, and the test is still 100% green. Why?

```java
String answer = support.prompt().user(c.question()).call().content();
var verdict = FactCheckingEvaluator.builder(ChatClient.builder(chatModel)).build()
        .evaluate(new EvaluationRequest(c.question(), List.of(new Document(answer)), answer));
assertThat(verdict.isPass()).isTrue();
```

::::deep[Solution for Exercise 1]
`FactCheckingEvaluator` asks the grading model whether the answer is supported by the document that comes with it. It doesn't read the question. This test passes the answer itself as the document, so every answer supports itself. On top of that, the grader is the same model that is being tested.

The fix: pass the policy, `new EvaluationRequest(c.question(), List.of(new Document(c.policyText())), answer)`, and grade with a different model family.

To be sure it is really grading this time, add a fixed wrong answer ("30 days") and check that the result is `isPass() == false`. You can trust a pass from the grader only once you have seen it fail a wrong answer.
::::

### Exercise 2: Find out why the LLM evaluation score dropped

Nobody touched the prompt or the code. The nightly run fell from 94% to 90%; the group typed without accents went from 91% to 64% and the others stayed the same. Traces show `gen_ai.response.model` changing from `...-2026-05-01` to `...-2026-09-12` two days ago. Explain it, say what you do now, and how to stop it happening again.

::::deep[Solution for Exercise 2]
The configuration calls the model by a general name, and the provider has just pointed that name at a new version. The new one is weaker on Vietnamese without accents. Production switched models without the team deploying anything.

Right now, put the exact old version, `...-2026-05-01`, in the configuration.

From then on, always name an exact version, treat a model upgrade as a PR that runs the full golden set, and alert when `gen_ai.response.model` isn't the value you expect.
::::

## Useful phrases for interviews

- "Every prompt change runs against a golden set of 200 cases."
- "We only trust the LLM-as-judge after calibrating it against human labels."
- "The rubric has four yes/no criteria."
- "The gate compares against the baseline, not against 100%."
- "The overall score hid a drop in the refund slice."
- "LLM output is non-deterministic, so we measure pass rates."
- "A silent model alias upgrade caused the regression."
