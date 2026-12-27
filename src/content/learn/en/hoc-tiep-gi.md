---
title: What to learn next
goal: Know what order to learn in, which problem leads to which technology, and how to keep what you have learned.
minutes: 20
skip: Try it, Inside the machine
---

Redis, Kafka, microservices: a list of names never ends. A list of **problems** has an order, and it helps you remember why each thing exists.

## In plain words

Every technology was made to treat a pain. Take the medicine before it hurts and you cannot tell what it does, yet you still have one more thing to keep running.

Before you learn a name, ask: what does it treat, and how can I see that happen for myself?

### Five topics, in order

**1. Many things happening at once (concurrency).** Your API already serves many requests at a time, so this comes first.

- The pain: two requests both read that 100,000 is left in the budget, and both approve 80,000.
- See it yourself: add a "never spend more than the budget" rule, send 20 requests at once, and check whether the total goes over.
- Read: [Threads in Java](https://steelreed.com/en/posts/thread-va-concurrency-co-ban/), then [Race conditions](https://steelreed.com/en/posts/race-condition-volatile-deadlock/).

**2. Seeing how the system is doing (observability).** Measure before you talk about making things faster.

- The pain: someone says "it was so slow yesterday", and your log does not say how long each request took.
- See it yourself: try to answer "which path was slowest yesterday, and when?".
- Read: [Choosing monitoring tools](https://steelreed.com/en/posts/observability-stack-prometheus-grafana-loki-tempo-hay-efk/).

**3. Caching and Redis.** Redis keeps data in memory, reads it very fast, and several servers can share it.

- The pain: the same monthly report is calculated thousands of times although the data has not changed.
- The price: a cached copy can be out of date. If an index already makes it fast enough, you do not need a cache yet.
- Read: [Cache-aside](https://steelreed.com/en/posts/cache-aside-va-invalidation/).

**4. Message queues, then Kafka.** Put work in one place, and another program picks it up later.

- The pain: after sign-up you have to send an email, but the mail server takes 10 seconds or is down.
- The price: a job may be delivered twice, so doing it a second time must do no harm.
- Read: [Kafka or RabbitMQ](https://steelreed.com/en/posts/kafka-vs-rabbitmq-khi-nao-chon/).

**5. System design.** Combine the four above for one big problem: what to choose, what to leave out, what to give up.

- The pain: one server cannot carry the load, or when it breaks the whole service stops.
- Read: [The four-step process](https://steelreed.com/en/posts/phong-van-system-design-quy-trinh-va-yeu-cau/).

You will find questions on each topic in the [interview roadmap](https://steelreed.com/en/roadmap/interview/).

### Keep what you have learned

What you read once and never meet again fades. The cure is **spaced review**: ask yourself again after 1 day, 2 days, 4 days, then less and less often. Each time, try to remember before you look at the answer. The [Review](https://steelreed.com/en/interview/review/) page keeps that schedule for you.

### Reading code written by AI

[Working with an AI agent](https://steelreed.com/en/learn/lam-viec-voi-ai/) showed how to hand over a task and read the diff. For each piece, ask three more questions:

1. What if two people call it at the same time?
2. What if it is called a second time?
3. If it fails halfway, what is left behind?

[3 questions to ask when reviewing AI-written code](https://steelreed.com/en/posts/ba-cau-tu-hoi-khi-review-code-ai/) has an example for each.

## Common mistakes

**Learning five things at once.** Add one thing to the expense tracker, understand it, then move on.

**Adding technology to decorate your CV.** Kafka in an app with one user leads straight to "why?". If that happens, be honest: "I added it to learn; a project this size does not need it".

## Your turn

1. Choose **one** topic from above.
2. Make the pain really happen in the expense tracker, and keep the numbers or the log.
3. Read the article, fix it, and measure again in the same way.
4. Add three lines to your README: the problem, the cure, the price.
5. Plan ten minutes of review a day for two weeks.

You are done when you can explain the topic in the four steps of a "why" answer, with your own numbers.

## Check yourself

::::deep[The report page takes 3 seconds. Why not add Redis straight away?]
You do not know yet where the 3 seconds go. If it is a missing index or an N+1 problem, fixing the cause is cheaper.
::::

::::deep[Why is it risky to send the email during sign-up itself?]
You do not control the mail server. When it is slow, sign-up is slow; when it is down, sign-up may fail with it.
::::

::::deep[Why is trying to remember better than rereading the answer?]
Rereading only makes it feel familiar. Trying to remember shows whether you really do.
::::

## When an interviewer asks

:::interview[What are you learning now, and why that?]{level=junior}
**Name one thing, and the problem that led you to it.**

For example: "I'm learning about concurrency. I sent 20 requests at once to my expense tracker and the total went over the budget, although the code checked it. So I'm looking at how to lock rows in PostgreSQL."
:::
