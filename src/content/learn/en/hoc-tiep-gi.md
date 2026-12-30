---
title: What to learn next
goal: Know what order to learn in, which problem leads to which technology, and how to keep what you have learned.
minutes: 20
---

Many Java backend job ads list Redis, Kafka, Kubernetes and microservices. Trying to learn them all at once is discouraging. Learn by problem instead: when your project runs into one, learn the technology that solves it, and you also get a real example to talk about in interviews.

## Learn concurrency first: send 20 requests at once

**Learn concurrency (handling several things at the same time) first, because any API can receive many requests at once.**

1. Add a "never spend more than the budget" rule to the expense tracker: the code reads how much is left and allows the expense if there is enough.
2. Write some code that sends 20 requests at the same moment.
3. Add up the expenses that were saved. Quite likely the total goes over the budget.

Two requests both read that 100,000 is left, and then both approve 80,000. This bug is called a race condition: the result is wrong because the steps of several requests are mixed together.

Read [Threads in Java](https://steelreed.com/en/posts/thread-va-concurrency-co-ban/), then [Race conditions](https://steelreed.com/en/posts/race-condition-volatile-deadlock/).

## Then learn observability, caching, message queues, system design

**Be able to measure the system first, then look for ways to speed it up. Add only one technology at a time to the expense tracker.**

| Problem | What to learn | Article |
| --- | --- | --- |
| A user says it is slow, and your log does not say how long each request took | Observability: collecting logs and measurements to know how the system is running | [Choosing monitoring tools](https://steelreed.com/en/posts/observability-stack-prometheus-grafana-loki-tempo-hay-efk/) |
| A monthly report is calculated thousands of times although the data has not changed | Caching: storing a result to use again, often in Redis, which keeps data in memory for several servers to share | [Cache-aside](https://steelreed.com/en/posts/cache-aside-va-invalidation/) |
| You send email at sign-up, and the mail server may take 10 seconds or be down | A message queue: put the job in a queue for another program to handle later | [Kafka or RabbitMQ](https://steelreed.com/en/posts/kafka-vs-rabbitmq-khi-nao-chon/) |
| One server cannot handle all the requests, or it breaks and the whole service stops | System design: combining the technologies above and weighing their downsides | [The four-step process](https://steelreed.com/en/posts/phong-van-system-design-quy-trinh-va-yeu-cau/) |

- A cached copy can be out of date. If adding an index already makes it fast enough, you do not need a cache yet.
- A message may be delivered twice, so your code must avoid sending a duplicate email.

Stages 8 to 13 of [the path](https://steelreed.com/en/roadmap/#nhieu-nguoi-cung-luc) follow this same order. If you add Kafka to an app with one user, an interviewer is likely to ask why, so be honest: "I added it to learn; a project this size does not need it".

## Spaced review and reading AI-written code to remember more

**Read something once without reviewing it and you forget most of it within weeks. Ask yourself again after 1 day, 2 days, 4 days, then less and less often.**

This is called spaced review; each time, try to remember before you look at the answer. The [Review](https://steelreed.com/en/interview/review/) page keeps the schedule for you, and questions on the five topics above are in the [interview roadmap](https://steelreed.com/en/roadmap/interview/).

Reading the code AI writes for you is review too. On top of what you learned in [Working with an AI agent](https://steelreed.com/en/learn/lam-viec-voi-ai/), ask three more questions; [3 questions to ask when reviewing AI-written code](https://steelreed.com/en/posts/ba-cau-tu-hoi-khi-review-code-ai/) has examples:

1. If two people call it at the same time, is the result correct?
2. If the same request is sent twice, does it cause an error?
3. If it fails halfway, which data has been saved?

## Your turn

1. Choose one problem from above, only one.
2. Make that problem really happen in the expense tracker, and keep the measurements or the log.
3. Read the article, fix it, and measure again in the same way.
4. Add three lines to your README: the problem, the solution, the downside.
5. Plan ten minutes of review a day for two weeks.

Then try explaining it in the four steps of a "why" answer (the need, the options, why this one, what it costs), with your own measurements.

## Check yourself

::::deep[The report page takes 3 seconds. Why not add Redis straight away?]
You do not know yet which step takes the 3 seconds. If the cause is a missing index or an N+1 problem (one more SQL query for each row of a list), fixing that is simpler.
::::

::::deep[Why is it risky to send the email during sign-up itself?]
You do not control the mail server. When it is slow, sign-up is slow too; when it is down, sign-up may return an error.
::::

::::deep[Why is trying to remember better than rereading the answer?]
Rereading only makes the answer feel familiar. Trying to recall it shows what you really know and helps you remember for longer.
::::

## When an interviewer asks

:::interview[What are you learning now, and why that?]{level=junior}
**Name one topic you are learning, and the problem that made you need it.**

For example: "I'm learning about concurrency. I sent 20 requests at once to my expense tracker and the total went over the budget, although the code checked it. So I'm looking at how to lock rows in PostgreSQL."
:::
