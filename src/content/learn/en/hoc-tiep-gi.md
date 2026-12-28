---
title: What to learn next
goal: Know what order to learn in, which problem leads to which technology, and how to keep what you have learned.
minutes: 20
---

Redis, Kafka, Kubernetes, microservices. Every job ad adds a few more names, and if you learn from that list you will never finish.

There is another way to choose: learn the thing that treats a pain you have felt yourself. Take medicine before anything hurts and you cannot tell what it does, yet you have one more thing to keep running.

## Send 20 requests at once

Start right away with the expense tracker. Add a "never spend more than the budget" rule: the code reads how much is left and allows the expense if there is enough. Then write something that sends 20 requests at the same moment, and add up the result.

Quite likely the total goes over the budget. Two requests both read that 100,000 is left, and both approve 80,000. Your API has been serving many people at a time since the day it went online, which is why this topic, concurrency, deserves to come first. Read [Threads in Java](https://steelreed.com/en/posts/thread-va-concurrency-co-ban/), then [Race conditions](https://steelreed.com/en/posts/race-condition-volatile-deadlock/).

## Four more pains

Someone writes "it was so slow yesterday". Which path was slow, and when? Your log does not say how long each request took, so you cannot answer. Learn to see how the system is doing, which is called observability, before you think about making it faster: [Choosing monitoring tools](https://steelreed.com/en/posts/observability-stack-prometheus-grafana-loki-tempo-hay-efk/).

Once you can measure, you may find the same monthly report being calculated thousands of times although the data has not changed. That is when you want a cache, often Redis, which keeps data in memory for several servers to share. The price is that a cached copy can be out of date, and if an index already makes it fast enough, leave the cache for later. Read [Cache-aside](https://steelreed.com/en/posts/cache-aside-va-invalidation/).

Then there is email. After sign-up you have to send one, but the mail server takes 10 seconds or is down. A message queue lets you put that job in one place for another program to do later. A job may be delivered twice, so doing it a second time must do no harm. Read [Kafka or RabbitMQ](https://steelreed.com/en/posts/kafka-vs-rabbitmq-khi-nao-chon/).

Last comes the day when one server cannot carry the load, or when it breaks and the whole service stops. Now you have to put everything above together and decide what to choose and what to give up, which is system design. Read [The four-step process](https://steelreed.com/en/posts/phong-van-system-design-quy-trinh-va-yeu-cau/).

Stages 7 to 12 of [the path](https://steelreed.com/en/roadmap/#nhieu-nguoi-cung-luc) follow this same order, with articles and exercises in each.

Add one thing at a time to the expense tracker. Put Kafka into an app with one user to decorate your CV and somebody will certainly ask "why?". If it is already there, be honest: "I added it to learn; a project this size does not need it".

## So that you do not forget

What you read once and never meet again is mostly gone in a few weeks. The cure is to ask yourself again after 1 day, 2 days, 4 days, then less and less often, each time trying to remember before you look at the answer. This is called spaced review. The [Review](https://steelreed.com/en/interview/review/) page keeps the schedule for you, and questions on the five topics above are in the [interview roadmap](https://steelreed.com/en/roadmap/interview/).

Another way to review is to read the code AI writes for you. On top of what you learned in [Working with an AI agent](https://steelreed.com/en/learn/lam-viec-voi-ai/), ask three questions of every piece:

1. What if two people call it at the same time?
2. What if it is called a second time?
3. If it fails halfway, what is left behind?

[3 questions to ask when reviewing AI-written code](https://steelreed.com/en/posts/ba-cau-tu-hoi-khi-review-code-ai/) has an example for each.

## Your turn

1. Choose one pain from above, only one.
2. Make it really happen in the expense tracker, and keep the numbers or the log.
3. Read the article, fix it, and measure again in the same way.
4. Add three lines to your README: the problem, the cure, the price.
5. Plan ten minutes of review a day for two weeks.

Then try telling it in the four steps of a "why" answer, with your own numbers.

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
