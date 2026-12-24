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

Speak in **money and things the client can see**, not service names: where the cost grew (**Cost Explorer**), why, then offer **2–3 priced options** so the client decides.

| Client asks | You answer with |
|---|---|
| Where does the money go? | The 3 biggest items, by month |
| Why did it grow? | Things they know: more users, features |
| What can we do? | Options, prices, risks |

**3 points to say:**

1. Numbers from Cost Explorer, not guesses.
2. Tie cost to business needs.
3. Offer options and let the client decide.

## 1. How do you talk to a non-technical person?

Like an electricity bill: nobody needs to understand the meter, only that the air conditioner costs most and when to turn it off.

Say "servers" instead of EC2, "file storage" instead of S3; send a monthly chart, never a raw CSV.

## 2. Where do the numbers come from?

- **Cost Explorer**: group by service and month.
- **CloudWatch**: real CPU, servers too big or too small.
- Load test (k6): which size serves how many users.

## 3. What does a sample answer sound like?

> **S**: the client asked why we needed a bigger server and why the bill grew. **T**: I had to explain it with numbers. **A**: I ran k6 with 1,000 virtual users, showed CloudWatch CPU hitting the ceiling on the old size, and used Cost Explorer to compare each option's cost. **R**: the client picked an option within budget and understood where the money went.

## Follow-up questions

- **The client wants savings now?** Stop dev environments out of hours, delete unused disks and snapshots, set an AWS Budgets alert.
- **Asked about an item you don't know?** Say you will check, and give a time for the answer.
- **Trap:** lecturing on how AWS pricing works instead of answering "where does the money go, why, and what can I choose".
