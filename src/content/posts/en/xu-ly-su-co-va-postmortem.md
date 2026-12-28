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
### The incident lifecycle
An incident moves through five steps, each answering one question. Measure it with **MTTD** (time to detect) and **MTTR** (time to recover).

```mermaid
flowchart TD
  A["Detect: what do users see?"] --> B["Triage: which SEV?"]
  B --> C["Mitigate: stop the errors now"]
  C --> D["Resolve the root cause"]
  D --> E["Postmortem + action items"]
  E -.->|"prevent recurrence"| A
```

### SEV levels and three roles
**SEV** criteria are written in terms of user impact and decide who gets paged and how often to update. Keep the coordinator (**IC**) separate from the fixers.

| Role | Does |
| --- | --- |
| IC | Coordinates, decides rollback, doesn't debug |
| Comms | Updates internal teams and customers |
| Ops | Technical work, tells the IC first |
| Scribe | Keeps the timeline |

### Mitigate first, find the cause later
Job one is that users **stop failing**, not that you understand why. If errors started after a change, **roll back** before investigating.

- Roll back deploy or config: the default, it worked yesterday
- Turn off the feature flag: fastest with a kill switch
- Scale out: useless if the DB is the bottleneck
- Shed load: rate limit, return 503 early

### Debug from wide to narrow
Ask what just changed, then **metrics** (where, since when), **logs** (what error), **traces** (which step is slow). One hypothesis at a time.

```mermaid
flowchart TD
  A["5xx, p99 rising"] --> B{"What just changed?"}
  B -->|"deploy, flag"| R["Revert it"]
  B -->|"unclear"| C["Metrics: RED, USE"]
  C --> D["Logs: group by exception"]
  D --> E["Traces: slow span"]
```

### Signatures of common incidents
Most backend incidents fall into a few familiar patterns; spot the **signal** and you know the first action.

| Signal | Pattern |
| --- | --- |
| `active = max`, `pending > 0` | Connection pool exhausted |
| Exit code 137, no stack trace | OOMKilled by the cgroup |
| `df` full, `du` can't explain it | Deleted file still open |
| TLS errors at one exact moment | Certificate expired |

### Blameless postmortems
Ask "**what let** this happen", not "who did it". **Action items** have an owner, a due date, and change the system.

- Priority: eliminate → block automatically → detect sooner
- Weak: "be more careful writing queries"
- Strong: "CI fails if a query scans a large table"
- Pick the 3–5 highest-impact items, track them to done

### Remember
- Five steps: detect, triage, mitigate, resolve, learn.
- When unsure, declare a higher SEV and lower it later.
- Capture thread dumps, heap dumps, logs before restarting.
- Alert on symptoms; every alert links to a runbook.
### Interview points
- Why doesn't the IC debug? → Must hold the big picture: people, rollback, updates.
- Roll back or fix forward? → Roll back by default; fix forward if rollback is unsafe.
- Pool exhausted, grow the pool? → Not yet; find what holds connections so long.
### Common mistakes
- Everyone debugs, nobody coordinates, nobody tells customers.
- Raising `maximumPoolSize` when the DB is at 95% CPU.
- Action item "remind the team to double-check": the same mistake repeats.
::::

At 14:02 a deploy finishes. At 14:06 checkout starts failing for 15% of requests. Five engineers enter the chat channel almost together. Two restart pods. One raises the connection pool to 100. One hurries out a patch. The fifth reads logs. Nobody rolls back the 14:02 deploy, and nobody tells the customers.

It takes 33 minutes for the errors to stop, when going back would have taken about 5. And when they sit down to look for the cause they are stuck, because the restarts have wiped every trace from the pods.

All five are good engineers and all of them were working. What they didn't have was an agreement, made beforehand, on who does what.

## One person who doesn't debug

The first person in the channel should take the coordinating role, called incident commander, and say so out loud. This person doesn't open the logs. They ask who is doing what, decide whether to roll back, call in more people, and make sure only one change happens at a time. If three people change three things and the errors stop, nobody knows which one did it.

Someone else handles the news. Customers and managers want to know what is broken, what is being done, and when they will hear more. With a time given, nobody has to come in and ask "is it fixed yet":

```text
[SEV2] Card payments partially failing - IN PROGRESS
Impact: ~30% of card transactions failing since 14:05. E-wallets unaffected.
Doing: rolled back the 14:00 release, watching the error rate.
IC: @an  Comms: @binh  Channel: #inc-payment  Next update: 14:45
```

SEV is the severity, judged by how users are affected. If you aren't sure, go high. Lowering a SEV2 to a SEV3 costs a few messages, while calling a big incident SEV3 costs the first half hour, because too few people come.

```mermaid
flowchart LR
  D["Detect"] --> T["Classify the SEV"]
  T --> R["Assign roles: IC, comms, ops"]
  R --> M["Mitigate: rollback, flag off, shed load"]
  M --> F["Fix the root cause"]
  F --> P["Blameless postmortem"]
```

## Go back first, understand later

The first question is what just changed. If errors start 4 minutes after a deploy, roll that deploy back without waiting to know what is wrong with it. Yesterday's version ran all day, and a patch written in 10 minutes has been tried by nobody. If the feature is behind a flag, turning the flag off is faster still.

Sometimes you can't go back, for example when a migration has dropped a column the old version needs. Only then fix forward, with a very small patch. Adding pods helps only when the load has really grown. If the database is the bottleneck, more pods are just more people pushing at the same door.

When nothing has changed, go from wide to narrow. Metrics tell you which service is failing and since when. Logs tell you what the error is. Traces tell you which step is slow.

## Save the evidence, then restart

A restart often stops the errors, and it also erases what would have told you why. If you have a few minutes, take one broken pod out of the load balancer and collect these from it. Restart the others.

```bash
kubectl describe pod <pod>                    # Last State: OOMKilled, Exit Code 137
kubectl logs <pod> --previous                 # logs from the container before the restart
kubectl exec <pod> -- jcmd 1 Thread.print     # thread dumps: take 2–3 a few seconds apart
kubectl exec <pod> -- jcmd 1 GC.heap_dump /tmp/heap.hprof
openssl s_client -connect host:443 -servername host </dev/null \
  | openssl x509 -noout -checkend 2592000     # exit 1 if it expires within 30 days
```

The two `jcmd` commands need a JDK in the image. If the image only has a JRE, `kill -3 1` also prints a thread dump into the container's log. A heap dump freezes the JVM for a while, so take the pod out of traffic first. If you see exit code 137, that container is already dead and has no heap left to dump: take it from another pod whose memory is climbing.

The last command is for the kind of incident where everything breaks at the same moment and nobody deployed anything. It is usually an expired certificate.

## Write it down so it doesn't come back

Within a day or two, while people still remember, write the postmortem. The outline is short:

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

The hard part is writing it without blaming anyone. "Engineer A ran the wrong command" gives you nothing to fix, and next time A will hide it. "The delete command in production doesn't ask for confirmation" can be fixed. Ask how the system let the mistake through.

The part about luck is worth writing too. "Luckily it happened during office hours" means it would have been worse at night, and you have just found something to do.

Finally pick three to five tasks, each with a name and a date. A good task changes the system, such as making CI reject a certain kind of query. "Be more careful next time" is forgotten within weeks. An AI can put the timeline together from the chat channel, but check it against the logs and the deploy history, because it tends to mix up time zones.

## Exercises

### Exercise 1: You are coordinating

The same 14:02 incident, now with numbers. The p99 of `/checkout` went from 180 ms to 4 seconds, 5xx is 15%. `hikaricp.connections.active` is 30, which is the maximum, and `pending` is 60. Database CPU is 95%, pod CPU 20%. Which SEV do you declare, what do you do first, and which two suggestions do you turn down?

::::deep[Solution to Exercise 1]
Declare SEV1, because checkout is where the money comes in. Lower it later if few people are affected.

Roll back the 14:02 deploy right away. Meanwhile ask one person to save evidence: the long-running queries in `pg_stat_activity` and a few slow traces. The numbers suggest the new version has a heavy query. The database is busy, the query holds its connection for a long time, the pool runs dry and requests queue.

Turn down raising the pool to 100. The database is already at 95% CPU, and more connections mean more queries at once. Turn down adding pods too, because the pods are idle and each new one opens another set of connections to the database.
::::

### Exercise 2: Rewrite the action items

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
