---
title: "Handling production incidents and writing postmortems"
description: "Four minutes after a deploy, 15% of checkouts fail. Five engineers jump in and it still takes 33 minutes. Walk through that afternoon again to see who should do what, why you roll back before you look for the cause, what to save before a restart, and how to write a postmortem that stops it happening again."
date: 2026-11-18
area: devops-tooling
level: senior
access: pro
kind: practice
series: backend-advanced
tags: [incident-response, postmortem, on-call, sre, debugging]
---

:::summary
In an incident the first job is to make the errors stop for users; understanding why comes later. One person coordinates and doesn't debug, one keeps customers informed, and the rest fix. Afterwards, write down what happened, ask how the system let the mistake through, and hand out specific tasks with names on them.
:::

::::sheet
### Five incident response steps, MTTD and MTTR
An incident moves through five steps. **MTTD** is the mean time to detect, and **MTTR** is the mean time to recover.

```mermaid
flowchart TD
  A["Detect: what do users see?"] --> B["Triage: which SEV?"]
  B --> C["Mitigate: stop the errors now"]
  C --> D["Resolve the root cause"]
  D --> E["Postmortem + action items"]
  E -.->|"prevent recurrence"| A
```

### SEV levels and the IC, Comms, Ops and Scribe roles
SEV is the severity, judged by how users are affected. The coordinator (**incident commander**, IC) shouldn't also be the one fixing it.

| Role | Does |
| --- | --- |
| IC | Coordinates, decides on rollback, doesn't debug |
| Comms | Updates internal teams and customers |
| Ops | Makes the fixes, tells the IC first |
| Scribe | Keeps the timeline |

### Mitigate with a rollback, then find the root cause
First stop the errors for users. If they started after a change, roll it back, then investigate.

- Rolling back is the default because the old version worked.
- Turning off a feature flag is even faster.
- Adding pods doesn't help if the database is the bottleneck.
- Shedding load means rate limiting or returning 503 early.

### Debug with metrics, then logs, then traces
Metrics tell you which service is failing and since when. Logs tell you what the error is, and traces show which step is slow.

```mermaid
flowchart TD
  A["5xx, p99 rising"] --> B{"What just changed?"}
  B -->|"deploy, flag"| R["Revert it"]
  B -->|"unclear"| C["Metrics: RED, USE"]
  C --> D["Logs: group by exception"]
  D --> E["Traces: slow span"]
```

### Signs of pool exhaustion, OOMKilled, full disks, TLS errors
Many incidents have a sign that points to the cause.

| Sign | Usual cause |
| --- | --- |
| `active = max`, `pending > 0` | Connection pool exhausted |
| Exit code 137, no stack trace | OOMKilled, over the memory limit |
| `df` says full, `du` finds no large file | Deleted file still held open |
| TLS errors all start at once | Certificate expired |

### Blameless postmortems and action items
A **blameless** postmortem asks how the system let the mistake through and blames nobody. Each action item has an owner and a due date.

- Prefer removing the cause, then blocking it, then detecting it sooner.
- Weak action item: "be more careful writing queries".
- Strong action item: "CI fails if a query scans a large table".
- Pick the 3–5 highest-impact items and track them until done.

### Remember
- The five steps are detect, triage, mitigate, resolve and write the postmortem.
- When unsure, declare the higher SEV and lower it later.
- Save thread dumps, heap dumps and logs before restarting.
- Alert on symptoms and link every alert to a runbook.
### Interview points
- Why doesn't the IC debug? → The IC must track who does what and decide on rollback.
- Roll back or fix forward? → Roll back by default, and fix forward only if a rollback is unsafe.
- Do you grow an exhausted pool? → Not yet, find what holds connections so long.
### Common mistakes
- Everyone debugs while nobody coordinates or tells customers.
- Raising `maximumPoolSize` when the database is at 95% CPU adds load.
- An action item like "remind the team to double-check" doesn't stop a repeat.
::::

At 14:02 a deploy finishes. At 14:06 checkout starts failing for 15% of requests. Five engineers jump in: two restart pods, one raises the connection pool to 100, one pushes a patch, one reads logs. Nobody rolls back the deploy or tells the customers, so it takes 33 minutes for the errors to stop, when going back would have taken about 5.

## Assign an incident commander and comms, declare the SEV

**One person coordinates, one handles communication, the rest fix. Only one change happens at a time.**

| Role | Job |
| --- | --- |
| Incident commander (IC), usually the first person in the channel | Doesn't open the logs. Asks who is doing what, decides whether to roll back, calls in more people |
| Comms | Tells customers and managers what is broken, what is being done, and when they will hear more |

If three people change three things and the errors stop, nobody knows which one did it. Give a time for the next update, so nobody has to come in and ask "is it fixed yet":

```text
[SEV2] Card payments partially failing - IN PROGRESS
Impact: ~30% of card transactions failing since 14:05. E-wallets unaffected.
Doing: rolled back the 14:00 release, watching the error rate.
IC: @an  Comms: @binh  Channel: #inc-payment  Next update: 14:45
```

SEV is the severity, judged by the effect on users. If you aren't sure, go high. Lowering a SEV2 to a SEV3 costs a few messages, while calling a big incident too low costs the first half hour, because too few people come.

```mermaid
flowchart LR
  D["Detect"] --> T["Classify the SEV"]
  T --> R["Assign roles: IC, comms, ops"]
  R --> M["Mitigate: rollback, flag off, shed load"]
  M --> F["Fix the root cause"]
  F --> P["Blameless postmortem"]
```

## Roll back first, find the root cause later

**Ask first what just changed. If errors start after a deploy, roll it back without waiting to know what is wrong with it.**

| Situation | What to do |
| --- | --- |
| Just deployed | Roll back. Yesterday's version ran all day, while a patch written in 10 minutes has been tried by nobody |
| The feature has a flag | Turn the flag off, which is faster still |
| You can't go back, for example a migration dropped a column the old version needs | Fix forward with a very small patch |
| The load has really grown | Add pods. If the database is the bottleneck, more pods only slow it down further |
| Nothing has changed | Check metrics (which service, since when), logs (what error), then traces (which step is slow) |

## Save thread dumps, heap dumps and logs before a pod restart

**A restart erases the data that shows why it failed. If you have a few minutes, keep one broken pod for its data and restart the others.**

```bash
kubectl describe pod <pod>                    # Last State: OOMKilled, Exit Code 137
kubectl logs <pod> --previous                 # logs from the container before the restart
kubectl exec <pod> -- jcmd 1 Thread.print     # thread dumps: take 2–3 a few seconds apart
kubectl exec <pod> -- jcmd 1 GC.heap_dump /tmp/heap.hprof
openssl s_client -connect host:443 -servername host </dev/null \
  | openssl x509 -noout -checkend 2592000     # exit 1 if it expires within 30 days
```

- Take that pod out of the load balancer first, because a heap dump freezes the JVM for a while.
- `jcmd` needs a JDK in the image. With only a JRE, `kill -3 1` also prints a thread dump into the container's log.
- Exit code 137 means the container is dead and has no heap left. Take it from another pod whose memory is climbing.
- The last command checks when a TLS certificate expires. Use it when many connections fail at the same moment and nobody deployed anything.

## Write a blameless postmortem with action items

**Within a day or two, write down how the system let the mistake through, without blaming anyone.**

::::deep[Postmortem outline]
```markdown
# Postmortem: <title> (SEV<n>, <date>)
## Summary          2–3 sentences: what happened, impact, how it was fixed
## Impact           who, how many, how long, what was lost (orders, money, SLO)
## Timeline         time (with time zone) | event
## Contributing factors   usually several, not one "root cause"
## What went well / where we got lucky
## Action items     task | owner | due | ticket
```
::::

| Part | Doesn't help | Write this |
| --- | --- | --- |
| Cause | "Engineer A ran the wrong command"; next time A will hide it | "The delete command in production doesn't ask for confirmation" |
| Action item | "Be more careful next time" | CI rejects a certain kind of query |

Pick three to five tasks, each with a name and a date. Write down the luck as well: "luckily it happened during office hours" means it would have been worse at night, and that is something to work on.

If an AI puts the timeline together from the chat channel, check it against the logs and the deploy history, because it tends to mix up time zones.

## Exercises

### Exercise 1: Be the incident commander for a 15% checkout failure

The same 14:02 incident, now with numbers. The p99 of `/checkout` went from 180 ms to 4 seconds, 5xx is 15%. `hikaricp.connections.active` is 30, which is the maximum, and `pending` is 60. Database CPU is 95%, pod CPU 20%. Which SEV do you declare, what do you do first, and which two suggestions do you turn down?

::::deep[Solution to Exercise 1]
Declare SEV1, because customers can't buy anything when checkout fails. Lower it later if few people are affected.

Roll back the 14:02 deploy right away. Meanwhile ask one person to save evidence: the long-running queries in `pg_stat_activity` and a few slow traces. The numbers suggest the new version has a heavy query. The database is busy, the query holds its connection for a long time, the pool runs dry and requests queue.

Turn down raising the pool to 100. The database is already at 95% CPU, and more connections mean more queries at once. Turn down adding pods too, because the pods are idle and each new one opens another set of connections to the database.
::::

### Exercise 2: Rewrite action items after a certificate expiry

After an expired certificate, the postmortem lists three tasks: "Remember to renew certificates", "Add monitoring", "Write documentation". Rewrite them so someone can do them.

::::deep[Solution to Exercise 2]
The most valuable one is to stop having to remember: let every public domain renew itself through ACME, for example with cert-manager. The maximum lifetime of public certificates is being cut step by step, so renewing by hand will only get more painful.

The second is to know early when that fails: a daily job runs `openssl ... -checkend 2592000` for every domain, internal certificates included, and raises an alert below 30 days.

The third is a runbook called "expired certificate", linked from that alert, with the command to check, how to renew by hand and how to reload.

Each task gets one person's name, one date and one ticket.
::::

Many incidents spread because one service keeps waiting for another. Continue with [Timeouts, retries and circuit breakers](https://steelreed.com/en/posts/timeout-retry-va-circuit-breaker/).

## Useful phrases for interviews

- "As incident commander, I coordinate instead of debugging."
- "We mitigated first by rolling back, and looked for the root cause once users were fine."
- "When in doubt, I declare a higher severity; downgrading is cheap."
- "We shed load by turning off recommendations during the peak."
- "A blameless postmortem asks what let the mistake through, not who made it."
- "The missing index was one contributing factor; the shared pool was another."
- "Every action item has an owner and a due date, and we track completion."
- "Each alert links to a runbook with the first steps."
- "Non-actionable alerts cause alert fatigue, so we delete them."
