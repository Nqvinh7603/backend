---
title: "Handling production incidents and writing postmortems"
description: "The incident lifecycle (detect, triage, mitigate, resolve, learn), SEV levels, incident commander/comms/ops roles, the mitigation-first mindset, communication templates, debugging step by step from metrics to logs to traces, eight common backend incident patterns with signal, first action and fix, a blameless postmortem template with a worked example, action items that actually prevent recurrence, and on-call."
date: 2026-11-18
area: devops-tooling
level: senior
kind: practice
series: backend-advanced
tags: [incident-response, postmortem, on-call, sre, debugging]
---

At 2 a.m. the API returns 503 and five people open dashboards at once, each chasing their own theory, while nobody tells customers anything. This post is the process that avoids that scene: who does what, what comes first, the order to debug in, and how to write a postmortem so the failure doesn't repeat, plus eight backend incident patterns you will meet.

:::summary
- Lifecycle: detect → triage (SEV) → **mitigate** → resolve the root cause → learn.
- Trap #1: hunting for the root cause while users are still failing. Mitigate first: roll back, turn the feature flag off, scale, shed load.
- Three separate roles: the incident commander coordinates (and doesn't debug), comms handles updates, ops does the technical work.
- Debug in order: what just changed → metrics (where, since when) → logs (what error) → traces (which step is slow).
- Each pattern has a "signature": an exhausted pool shows `active = max` with waiters; OOMKilled shows exit code 137; a full disk that `du` can't explain means a deleted file is still open.
- A blameless postmortem asks "what let this happen", not "who did it". Action items have an owner and a due date, and prefer eliminating or automatically blocking the failure over "be more careful".

**Picture it:** a fire crew: the commander stands back and watches the whole scene, one person handles communication, the rest fight the fire; finding out what started it happens after the fire is out.
:::

**At a glance:**

```mermaid
flowchart LR
  D[Detect] --> T["Triage: SEV"]
  T --> R["Assign roles: IC, comms, ops"]
  R --> M["Mitigate: rollback, flag off, scale, shed load"]
  M --> S["Resolve root cause"]
  S --> L["Blameless postmortem"]
  L --> A["Action items: owner + due date"]
  A -.->|"prevent recurrence"| D
  M -.-> C["Regular status updates"]
```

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

## 1. The lifecycle of an incident

**Key idea:** an incident goes through five stages, each answering one question. Skip one and the incident lasts longer or comes back.

| Stage | Question | Output |
| --- | --- | --- |
| Detect | What are users experiencing? | an alert or report, an incident channel |
| Triage | How bad, who is affected? | a SEV level, an assigned IC |
| Mitigate | How do we stop the errors **now**? | service restored, root cause maybe unknown |
| Resolve | How do we fix the cause? | a fix, cleanup of bad data |
| Learn | Why did the system allow it? | postmortem, action items |

Two numbers people use: **MTTD** (failure starts → detected) and **MTTR** (→ recovered). Users reporting before the alert fires means a bad MTTD, and that by itself is an action item.

## 2. Severity levels (SEV)

**Key idea:** the SEV decides who gets paged, who gets told and how often updates go out. Every company defines its own; what matters is that the criteria are written in terms of user impact, so the on-call engineer doesn't have to deliberate at 2 a.m.

An example (my own, adjust per company):

| Level | Criteria | Response |
| --- | --- | --- |
| SEV1 | Core feature down for most users, money lost, data leaked | IC + on-call of every involved team, updates every 30 min, leadership informed |
| SEV2 | Core feature partly broken, a workaround exists | On-call + IC, hourly updates |
| SEV3 | Secondary feature broken, few users affected | On-call handles it during working hours |
| SEV4 | Nobody affected yet (risk, early warning) | Ticket |

:::til[Declaring high and downgrading is cheaper than declaring low and upgrading]{level=mid}
When unsure, pick the higher level: downgrading SEV2 to SEV3 costs a few messages. Declaring SEV3 for what is really a SEV1 loses the first 30 minutes, exactly when damage is greatest, because there aren't enough people and nobody tells customers.
:::

## 3. Roles during an incident

**Key idea:** separate the coordinator from the people fixing. One person debugging, answering the boss and updating the status page does all three badly. The model comes from the Incident Command System used by emergency services and was popularised for software by Google's SRE book.

- **Incident commander (IC):** assigns roles, picks the mitigation, decides on rollback, pulls in more people, declares the end. The IC does **not** type debugging commands; if they have to jump in, they hand the IC role to someone else explicitly.
- **Comms:** internal and customer updates on schedule, keeping questions out of the technical channel.
- **Ops / subject-matter experts:** the technical work, checking with the IC before risky actions.
- **Scribe:** keeps the timeline, the main raw material of the postmortem. In a small incident one person wears several hats, but still says "I'm the IC".

:::pitfall[Everyone debugging, nobody coordinating]{level=senior}
Two people restart the same service, one rolls back while another deploys a fix, nobody tells customers: the incident runs longer and nobody can reconstruct what happened. Rule: every production change during an incident needs the IC's go-ahead and is logged in the incident channel.
:::

## 4. Mitigate first, find the cause later

**Key idea:** the first job is that users stop failing, not that we understand why. If the failure started right after a change, reverse the change before investigating.

| Option | When | Caveat |
| --- | --- | --- |
| Roll back deploy/config | failure started after a change | migrations must be backward compatible ([expand/contract](/en/posts/chien-luoc-deploy-rolling-blue-green-canary)) |
| Turn off the feature flag | a new feature is failing | fastest if a kill switch exists |
| Scale out | real load increase, resources short | useless if the bottleneck is the DB or a downstream |
| Shed load | overload, one abusive client | rate limits, disable secondary features, fail fast with 503 ([rate limiting](/en/posts/rate-limiting-thuat-toan-va-redis)) |
| Fail over / drain a node | one node or one zone broken | the rest must have enough capacity |

:::tradeoff[Roll back or fix forward]{level=senior}
A rollback is fast and already tested (the old version ran fine yesterday), so it's the default. Fix forward only fits when rollback is unsafe (a migration dropped a column, data was written in a new format) or the fix is tiny and certain; the cost is a rushed deploy, a shallow review, and a good chance of a second incident. So every deploy should be revertible with one button.
:::

## 5. Communicating during an incident

**Key idea:** people outside need three things: what users are experiencing, what we're doing, when the next update comes. Update on the promised schedule even when there's "nothing new", because silence reads as nobody working on it.

```text
[SEV2] Card payments partly failing - INVESTIGATING
Impact: ~30% of card transactions failing since 14:05. Wallets unaffected.
Doing: rolled back the 14:00 release, watching the error rate.
IC: @an  Comms: @binh  Channel: #inc-payment
Next update: 14:45

[SEV2] Card payments - RESOLVED
Errors back to normal since 14:38 after the rollback. Impact 14:05–14:38,
no double charges. Next: reconciliation, postmortem within 5 working days.
```

The customer status page talks about impact and timing, not internal service names.

## 6. Debugging production step by step

**Key idea:** go from broad to narrow. Ask what just changed; then metrics tell you **where and since when**, logs tell you **what error**, traces tell you **which step is slow**.

```mermaid
flowchart TD
  A["Symptom: 5xx, p99 up"] --> B{"Did something just change?"}
  B -->|"deploy, config, flag"| R[Reverse the change]
  B -->|not obvious| C["RED metrics: endpoint, pod, since when"]
  C --> D["USE metrics: CPU, heap, pool, disk, downstream"]
  D --> E["Logs: what error"]
  E --> F["Traces: which span is slow"]
  F --> G["One hypothesis, one check"]
```

1. **Recent changes:** deploys, config, flags, migrations, unusual traffic, downstreams.
2. **Metrics:** **RED** (Rate, Errors, Duration) per endpoint, then **USE** (Utilization, Saturation, Errors) per resource. Look for what changed at the same moment as the symptom.
3. **Logs:** filter by time window, group by exception type, read the last `Caused by` ([reading logs and stack traces](/en/posts/loi-thuong-gap-spring-boot-va-cach-debug)).
4. **Traces:** a few slow or failed traces, see which span takes the time: query, downstream, or waiting for the pool ([distributed tracing](/en/posts/distributed-tracing-opentelemetry)).
5. **Hypothesis:** write one sentence ("the pool is exhausted because the new query is slow") and one way to check it. Don't try three changes at once.

::::deep[Handy commands for a Java service on Kubernetes]
```bash
kubectl describe pod <pod>                    # Last State: OOMKilled, Exit Code 137, probe events
kubectl logs <pod> --previous                 # logs of the container before the restart
kubectl top pod                               # actual CPU/memory (needs metrics-server)
kubectl exec <pod> -- jcmd 1 Thread.print     # thread dump: BLOCKED threads, waiting on the pool
kubectl exec <pod> -- jcmd 1 GC.heap_info
kubectl exec <pod> -- df -h
curl -s localhost:8080/actuator/metrics/hikaricp.connections.pending
```
Take 2–3 thread dumps a few seconds apart: threads stuck in the same place across dumps are the bottleneck. Save evidence **before** restarting. These commands were not run for this post (no cluster on the machine I wrote it on).
::::

## 7. Eight common backend incident patterns

**Key idea:** most backend incidents fall into a few familiar patterns; recognise the signal and you know the first action.

| Pattern | Signal | First action | Root fix |
| --- | --- | --- | --- |
| Connection pool exhausted | `Connection is not available`; `active = max`, `pending > 0` | find what holds connections long; roll back if after a deploy | faster queries, no HTTP calls inside transactions ([HikariCP](/en/posts/connection-pool-hikaricp)) |
| Slow query after deploy | p99 and DB CPU jump at deploy time | roll back | check the plan before merging ([EXPLAIN](/en/posts/explain-analyze-postgres-thuc-hanh)) |
| Cache stampede | hot key expires, DB spikes with cache misses | restore the cache, cap load on the DB | single-flight, jittered TTLs ([cache incidents](/en/posts/su-co-cache-avalanche-breakdown-penetration)) |
| Retry storm | calls to a downstream are many times real traffic | cut retries, open the circuit breaker | retry at one layer, backoff + jitter, budgets ([retries](/en/posts/timeout-retry-va-circuit-breaker)) |
| Memory leak / OOMKilled | heap after GC keeps rising; `OOMKilled`, exit 137 | heap dump, then restart, raise the limit temporarily | find what holds references ([JVM in containers](/en/posts/bo-nho-ao-page-cache-va-jvm)) |
| Disk full | `No space left on device` | clean old logs, `lsof +L1` | log rotation, alert at 80% ([file system](/en/posts/linux-file-system-va-shell)) |
| Certificate expiry | TLS errors everywhere at one exact moment | renew and reload | automatic renewal + alert 30 days ahead ([TLS](/en/posts/mang-may-tinh-cho-backend-tcp-dns-tls)) |
| Clock / time-zone bug | failures at midnight, month end; numbers off by 7 hours | stop the bad job, repair data | store `Instant`, inject a `Clock` ([time zones](/en/posts/datetime-timezone-cho-backend)) |

::::deep[Each pattern in detail: telling them apart and collecting evidence]
- **Exhausted pool:** tell "pool too small" from "connections held too long". If `hikaricp.connections.usage` (hold time) rises, the problem is queries or transactions, and raising `maximumPoolSize` just pushes more load onto the DB. `leakDetectionThreshold` logs the stack trace of whoever borrowed for too long.
- **Slow query:** a new query without an index, N+1 ([N+1](/en/posts/jpa-persistence-context-va-n-plus-1)), a plan change after statistics updated, or one long-open transaction slowing every read ([MVCC](/en/posts/transaction-ben-trong-mvcc-undo-log)).
- **Retry storm:** three layers, each doing 1 call + 3 retries, turn one request into up to 4 × 4 × 4 = 64 calls on the last layer, right when it's weakest.
- **OOM comes in two kinds.** The JVM running out of heap throws `OutOfMemoryError`; with `-XX:+ExitOnOutOfMemoryError` the process exits with code 3 (I ran an unbounded "cache" with `-Xmx64m`: `Terminating due to java.lang.OutOfMemoryError: Java heap space`, exit=3). The cgroup killing a container for exceeding its memory limit is SIGKILL, code 128 + 9 = **137** (tried `kill -9` on a process: exit=137), with no stack trace; usually caused by off-heap memory (metaspace, thread stacks, direct buffers).
- **Full disk:** `df` full while `du` finds nothing means a file was `rm`ed but is still open; truncate it or restart the process. Also check `df -i` (out of inodes).
- **Certificates:** `openssl s_client -connect host:443 -servername host </dev/null | openssl x509 -noout -enddate`; add `-checkend 2592000` to get exit code 0/1 for "at least 30 days left" (run against example.com). Under CA/Browser Forum ballot SC-081, the maximum lifetime of public TLS certificates shrinks in steps (200 days from March 2026, 47 days from 2029), so manual renewal stops being viable. Don't forget internal certificates (mTLS, truststores).
- **Time:** the failures follow the clock, not the traffic. `LocalDate.now()` in a UTC container returns "yesterday" for Vietnamese users before 7 a.m.; jobs run twice or get skipped on daylight-saving changes.
::::

:::pitfall[Restarting before collecting evidence]{level=mid}
A restart is a valid mitigation, but it wipes the heap, thread dumps and pool state, and the incident comes back with nobody knowing why. With several pods, take one failing pod out of the load balancer, grab thread dumps, a heap dump and logs, then restart the rest.
:::

## 8. Blameless postmortems

**Key idea:** a postmortem records what happened, why the system allowed it, and what will stop it recurring. "Blameless" assumes people did what was reasonable with the information they had; the question is which process or tool let the mistake through.

If telling the truth gets you punished, people hide details. "Engineer A ran the wrong command" fixes nothing; "a production delete runs without confirmation" can be fixed. Write one for every SEV1/SEV2 and for near misses.

```markdown
# Postmortem: <title> (SEV<n>, <date>)
## Summary         2–3 sentences: what happened, impact, how it was fixed
## Impact          who, how many, how long, what was lost (orders, money, SLO)
## Timeline        time (with time zone) | event
## Causes          causal chain (5 Whys), contributing factors
## Detection       who/what detected it; why alerts didn't catch it sooner
## Went well / went badly / got lucky
## Action items    task | type | owner | due | ticket
```

The "got lucky" section matters: "luckily it happened during office hours" is a gap waiting for next time. Dig for causes with 5 Whys and a causal diagram as in the [problem-solving post](/en/posts/giai-quyet-van-de-va-trade-off); there are usually **several** contributing factors, not a single "root cause".

::::deep[Example postmortem (hypothetical, illustrative numbers)]
**Postmortem: order API returned 503 after a deploy (SEV2)**

**Summary:** the 14:00 deploy added a "orders by coupon code" filter to the order history page. The new query scanned the whole `orders` table and held connections for a long time, exhausting the pool that the order API shares. A rollback at 14:36 fixed it.

**Impact:** 14:05–14:38 (33 minutes), about 40% of order requests failed; no duplicate orders.

| Time (UTC+7) | Event |
| --- | --- |
| 14:00 | Deploy v2.31 finished |
| 14:05 | 5xx on `/orders` starts rising |
| 14:12 | Customer support reports customers can't order (no alert yet) |
| 14:15 | On-call declares SEV2, acts as IC |
| 14:20 | Dashboard: `pending` 40+, `active = max = 20` |
| 14:28 | Traces: `findByCoupon` span 8–12 s; someone proposes raising the pool to 50, the IC declines (DB CPU at 90%) |
| 14:31 | IC decides to roll back; done at 14:36, errors normal at 14:38 |

**5 Whys:** orders failed because no connection was available → the pool was exhausted because the new history query ran 8–12 s → filtering on `coupon_code` had no index and scanned 30 million rows → staging had only 5,000 rows and nobody looked at `EXPLAIN` → the secondary page and ordering shared one pool with no statement timeout.

**Went well:** one-command rollback; the IC refused to grow the pool. **Went badly:** the alert fired 7 minutes after support did; 16 minutes from seeing the exhausted pool to rolling back. **Got lucky:** it didn't coincide with a sale.

| Action item | Type | Owner | Due |
| --- | --- | --- | --- |
| `statement_timeout` of 2 s for the API's read role | block | @an | 1 week |
| A separate pool for history/report queries | block | @binh | 2 weeks |
| CI runs `EXPLAIN` on production-sized data, fails on a Seq Scan over tables > 1M rows | automate | @chi | 3 weeks |
| SLO burn-rate alert for `/orders` | detect | @dung | 1 week |
| "Exhausted pool" runbook: when to roll back immediately | process | @an | 1 week |
::::

## 9. Action items that actually prevent recurrence

**Key idea:** a good action item changes the system, not people's promises. Priority: eliminate the possibility → block it automatically → detect it faster → reduce the damage → documentation and training. Each one has an owner, a due date, a ticket, and is tracked until done.

| Weak action item | Good action item |
| --- | --- |
| "Be more careful writing queries" | "CI fails if a new query scans a large table" |
| "Improve monitoring" | "Alert when `hikaricp.connections.pending > 0` for 2 minutes" |
| "Keep an eye on certificates" | "Daily job runs `openssl -checkend` for every domain, alerts under 30 days" |

Fifteen action items usually means none get done: pick the 3–5 with the biggest impact and track the completion rate. An incident that recurs because an action item wasn't done is a broken process, not bad luck.

:::pitfall[The "people will be more careful" action item]{level=senior}
"Remind the team to double-check before deploying" changes nothing: next time someone else, more tired, more rushed, makes the same mistake. A human error that reached production means an automated guard is missing. Use "training" only when there's no technical option.
:::

## 10. Sustainable on-call

**Key idea:** on-call only lasts when alerts are few and trustworthy. Every alert should mean "users are or will soon be affected and someone must act now"; alerts that need no action teach people to ignore alerts.

- **Alert on symptoms** (errors, latency against the SLO), not on causes ("CPU > 80%").
- **One runbook per alert:** what it means, which dashboard, first action, when to escalate. An alert that fires and nobody acts on gets a new threshold or gets deleted.
- **Cap the load:** Google's SRE book targets at most about 2 incidents per 12-hour shift; if you exceed that regularly, invest in reliability instead of adding people to the rotation.
- **Handovers** (open incidents, risky changes coming), and **the right to mitigate** (roll back, flip a flag) without asking permission at 2 a.m.

## Exercises

### Exercise 1: Read the signals and pick the first action

**Task:** a deploy finished at 14:02. At 14:06: `/checkout` p99 went from 180 ms to 4 s, 5xx at 15%. `hikaricp.connections.active = 30 = max`, `pending = 60`. DB CPU 95%, pod CPU 20%. You're the IC: which SEV, what's the first action, and which two proposals do you turn down?

### Exercise 2: Rewrite the action items

**Task:** a postmortem for an expired certificate has three action items: "Remember to renew certificates", "Add monitoring", "Write docs". Rewrite them properly.

::::deep[Solutions to Exercises 1 and 2]
**Exercise 1:**
- **SEV1** (checkout is where the money flows); downgrade later if few users turn out to be affected.
- It matches "slow query after deploy leading to an exhausted pool": the pool is full with waiters, DB CPU is high while pod CPU is low, and it started 4 minutes after the deploy.
- **First action:** roll back the 14:02 release; in parallel, someone grabs the long-running queries (`pg_stat_activity` sorted by `now() - query_start`) and a few slow traces as evidence.
- **Turn down:** (1) raising `maximumPoolSize` to 100: the DB is already at 95% CPU, more connections mean more concurrent queries. (2) Scaling out pods: pods aren't the bottleneck, and each new pod opens more DB connections. Also defer "let's find the exact query before deciding": roll back first.

**Exercise 2:**

| Task | Type | Owner | Due |
| --- | --- | --- | --- |
| Move every public certificate to automatic renewal (ACME/cert-manager) | eliminate | @ops-lead | 2 weeks |
| Daily job checking expiry of every TLS endpoint (internal too, truststores), alerting at 30 and 7 days | detect | @sre | 1 week |
| "Expired certificate" runbook: emergency renewal, zero-downtime reload, which clients pin certificates | reduce damage | @sre | 1 week |

"Write docs" becomes a concrete runbook; "remember to renew" is replaced by removing the manual step.
::::

## Remember

- Can you name the five stages of the incident lifecycle and the output of each?
- Explain why the IC doesn't debug, and why you mitigate before finding the cause.
- Know the debugging order: recent changes → metrics → logs → traces, and collect evidence before restarting.
- Recognise the signals of the eight patterns, especially an exhausted pool vs a small pool, and a JVM OOM vs OOMKilled.
- Write an action item with an owner, a due date, of the "eliminate" or "block automatically" kind.

## Interview questions

### Junior

:::interview[What does a "blameless" postmortem mean, and why do we need it?]{level=junior}
**It's a postmortem that focuses on the systems and processes that let the mistake through, not on who is at fault. We need it because if telling the truth gets people punished, they hide details and the organisation learns nothing.**
Blameless doesn't mean nobody is accountable: action items still have owners and due dates.
:::

### Mid

:::interview[Why shouldn't the incident commander debug?]{level=mid}
**Because the IC holds the big picture: who is doing what, whether more people are needed, whether to roll back, when to tell customers. Someone reading logs can't keep track of that.**
If the IC is the only person who knows the system, they hand the IC role over explicitly before jumping into debugging.
:::

:::interview[When do you roll back, and when do you fix forward?]{level=mid}
**Roll back by default when the incident started after a change, because the old version ran fine and rollback is fast. Fix forward only when rollback is unsafe (a non-backward-compatible migration) or the fix is tiny and certain.**
Fixing forward under pressure easily causes a second incident. Design so you can always roll back: expand/contract for schemas, feature flags for features.
:::

### Senior

:::interview[5xx errors on your API spike. Walk me through your first 15 minutes.]{level=senior}
**Declare an incident and a SEV, take or assign the IC role, ask "what just changed", mitigate if a change looks suspicious, then narrow down with metrics → logs → traces.**
- Minutes 0–3: open the channel, set the SEV and roles, send the first update with the next update time.
- Minutes 3–8: a recent deploy/config/flag? Roll it back. RED per endpoint and pod: one place or everywhere.
- Minutes 8–15: pool, heap, DB CPU, downstreams; logs grouped by exception; a few failing traces. Collect evidence before restarting.
:::

:::interview[The log says "Connection is not available, request timed out after 30000ms". How do you analyse it, and do you grow the pool?]{level=senior}
**The pool is exhausted: every connection is borrowed and requests waited longer than `connectionTimeout`. Before growing the pool, find out why connections are held so long: slow queries, long transactions, or HTTP calls inside a transaction.**
If the DB is already overloaded, a bigger pool makes it worse. Look at `hikaricp.connections.usage`, `pg_stat_activity`, and the DB spans in traces. Mitigate: roll back if it followed a deploy, add a statement timeout, split a pool off for heavy queries.
:::

:::interview[What is a retry storm and how do you prevent it?]{level=senior}
**A downstream slows down, every layer above retries, and the request count multiplies right when the downstream is weakest; three layers with 3 retries each means up to 64 calls for one request.**
Prevent it: retry at a single layer, backoff with jitter, a retry budget (for example at most 10% of requests may be retries), a circuit breaker, and retry only transient errors on idempotent operations.
:::

:::interview[What makes a good postmortem action item?]{level=senior}
**Specific, with an owner and a due date, tracked, and changing the system rather than relying on people's memory: first eliminate the possibility, then block it automatically, then detect it sooner.**
"Be more careful" and "improve monitoring" are weak action items. A few that get done beat many that get abandoned.
:::

:::interview[Your team's on-call gets woken up too often. How do you improve it?]{level=senior}
**Count alerts by type and ask of each one "does a human need to act right now"; if not, delete it or turn it into a ticket, and change cause-based alerts into symptom/SLO-based ones.**
Add a runbook to every remaining alert, give on-call the right to mitigate, and put recurring incident sources into the engineering plan instead of adding people to the rotation.
:::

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

---

Self-compiled notes from official documentation and hands-on practice.
