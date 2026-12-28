---
title: What to learn next
goal: Know what order to learn in, which problem leads to which technology, and how to keep what you have learned.
minutes: 20
---

Many Java backend job ads list Redis, Kafka, Kubernetes and microservices. Trying to learn the whole list at once is discouraging.

Learn by problem instead: when your own project runs into a problem, learn the technology that solves it. It is easier to understand, and you have a real example to talk about in interviews.

## Learn concurrency first: send 20 requests at once

Start right away with the expense tracker. Add a "never spend more than the budget" rule: the code reads how much is left and allows the expense if there is enough. Then write some code that sends 20 requests at the same moment, and add up the expenses that were saved.

Quite likely the total goes over the budget. Two requests both read that 100,000 is left, and then both approve 80,000. This bug is called a race condition: the result is wrong because the steps of several requests are mixed together. Any API can receive many requests at once, so learn concurrency (handling several things at the same time) first. Read [Threads in Java](https://steelreed.com/en/posts/thread-va-concurrency-co-ban/), then [Race conditions](https://steelreed.com/en/posts/race-condition-volatile-deadlock/).

## Then learn observability, caching, message queues, system design

A user writes "it was so slow yesterday", but your log does not say how long each request took, so you cannot tell which path was slow. Before you make anything faster, learn observability: collecting logs and measurements to know how the system is running. Read [Choosing monitoring tools](https://steelreed.com/en/posts/observability-stack-prometheus-grafana-loki-tempo-hay-efk/).

Once you can measure, you may find the same monthly report being calculated thousands of times although the data has not changed. That is when a cache helps: it stores a result to use again, often in Redis, which keeps data in memory for several servers to share. The downside is that a cached copy can be out of date. If adding an index already makes it fast enough, you do not need a cache yet. Read [Cache-aside](https://steelreed.com/en/posts/cache-aside-va-invalidation/).

The next problem is sending email after sign-up, when the mail server may take 10 seconds or be down. With a message queue, you put that job in the queue for another program to handle later. A message may be delivered twice, so your code must avoid sending a duplicate email. Read [Kafka or RabbitMQ](https://steelreed.com/en/posts/kafka-vs-rabbitmq-khi-nao-chon/).

The last problem appears when one server cannot handle all the requests, or when it breaks and the whole service stops. Now you have to combine the technologies above, choose an approach and know its downsides. This is called system design. Read [The four-step process](https://steelreed.com/en/posts/phong-van-system-design-quy-trinh-va-yeu-cau/).

Stages 7 to 12 of [the path](https://steelreed.com/en/roadmap/#nhieu-nguoi-cung-luc) follow this same order, with articles and exercises in each.

Add one technology at a time to the expense tracker. If you add Kafka to an app with one user, an interviewer is likely to ask why. If it is already there, be honest: "I added it to learn; a project this size does not need it".

## Spaced review and reading AI-written code to remember more

If you read something once and never review it, you forget most of it within a few weeks. The fix is to ask yourself again after 1 day, 2 days, 4 days, then less and less often, each time trying to remember before you look at the answer. This is called spaced review. The [Review](https://steelreed.com/en/interview/review/) page keeps the schedule for you, and questions on the five topics above are in the [interview roadmap](https://steelreed.com/en/roadmap/interview/).

Another way to review is to read the code AI writes for you. On top of what you learned in [Working with an AI agent](https://steelreed.com/en/learn/lam-viec-voi-ai/), ask three more questions about each piece of code:

1. If two people call it at the same time, is the result correct?
2. If the same request is sent twice, does it cause an error?
3. If it fails halfway, which data has been saved?

[3 questions to ask when reviewing AI-written code](https://steelreed.com/en/posts/ba-cau-tu-hoi-khi-review-code-ai/) has an example for each.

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
