---
status: hidden
title: "A non-technical client asks why the AWS bill went up: how do you explain infrastructure cost?"
level: mid
access: pro
order: 720
subtopic: ops-stories
tags: [aws, cost, communication, stakeholder]
posts: []
related: [architecture-tradeoffs-with-business, deadline-pressure-estimate-communication]
quiz:
  question: "A client asks why this month's AWS bill rose 40%. Where should a good answer start?"
  options:
    - "Show which item grew in Cost Explorer, tie it to something they see, then offer priced options"
    - "Send the full detailed billing CSV so they can read it and ask again"
    - "Explain how AWS bills EC2 per second and the instance families"
    - "Promise to bring cost back down before looking at why it grew"
  answer: 0
  why: "The client needs to know where the money goes, why, and what they can choose. A raw file or a lecture on AWS pricing doesn't answer that; promising cuts before knowing the cause is an empty promise."
  wrong:
    - "A non-technical client cannot read thousands of lines. You are handing your analysis job to them."
    - "True about the pricing, but it is a lecture and does not say where this month's money went or why."
    - "Without the cause you cannot know it can come down. The rise may come from their own user growth."
---

## Short answer

Talk about money and things the client can see: where the cost grew, why, then 2–3 options with prices.

| Client asks | You answer with |
|---|---|
| Where does the money go? | The 3 biggest items, by month |
| Why did it grow? | Things they know: more users, features |
| What can we do? | Options, prices, risks |

**3 points to say:**

1. Numbers from Cost Explorer, not guesses.
2. Tie cost to business needs.
3. Offer options and let the client decide.

## 1. Find the increase in AWS Cost Explorer

The bill goes from $500 to $700 and the client sends one line: "Why is it up 40%?" You open Cost Explorer, group by service and put the two months side by side. Say $160 of the extra $200 is EC2. Now you can answer:

> Most of the increase is servers. More people used the site this month, so we moved to a bigger one.

Say "servers" for EC2 and "file storage" for S3, and attach a monthly chart. The raw CSV is for you to read.

## 2. Justify the server size with CloudWatch and k6

CloudWatch shows how much CPU is in use, so you know whether the old server was too big or too small. A k6 load test shows how many users each size can handle.

With those numbers, lay out a few options, each with a monthly price and a risk. Then let the client choose.

## 3. A sample answer: explaining the AWS bill to a client

A sample to replace with your own work:

> The client asked why we needed a bigger server. I ran k6 with 1,000 virtual users, showed CloudWatch CPU hitting the ceiling on the old size, then used Cost Explorer to compare what each option would cost. The client picked one within budget and understood where the money went.

## Follow-up questions

- **The client wants savings now?** Stop dev environments out of hours, delete unused disks and snapshots, set an AWS Budgets alert.
- **Asked about an item you don't know?** Say you will check, and give a time for the answer.
- **Trap:** A lecture on per-second EC2 billing can be entirely correct and still leave the client wondering where the $200 went.
