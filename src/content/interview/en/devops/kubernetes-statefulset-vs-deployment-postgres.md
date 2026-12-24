---
status: hidden
title: "How does a StatefulSet differ from a Deployment? Should you run PostgreSQL in Kubernetes?"
level: senior
access: pro
order: 600
subtopic: kubernetes
tags: [kubernetes, statefulset, postgresql, storage]
posts: [kubernetes-cho-backend-dev-phan-2, kubernetes-cho-backend-dev]
related: [kubernetes-pod-deployment-service, aws-rds-multi-az-vs-read-replica, kubernetes-service-discovery-dns]
quiz:
  question: "Pod `postgres-0` of a StatefulSet is deleted. How is the new pod created?"
  options:
    - "A new random name and a fresh empty disk, like a Deployment pod"
    - "A new random name, but the old disk is reattached"
    - "It isn't; the StatefulSet waits for someone to create it by hand"
    - "Still named `postgres-0`, reattached to its own old PVC"
  answer: 3
  why: "A StatefulSet keeps identity: a fixed ordinal name and one PVC per pod, so a recreated pod gets its old disk back. Deployment pods are interchangeable with random names."
  wrong:
    - "That is how a Deployment behaves. A StatefulSet keeps the ordinal name and each pod's own PVC."
    - "The old disk is reattached, true, but the name also stays `postgres-0` instead of being random."
    - "The StatefulSet controller recreates the missing pod by itself; nobody has to do it by hand."
---

## Short answer

A **Deployment** treats pods as interchangeable. A **StatefulSet** gives each pod a **fixed name** and **its own disk** (PVC). For production Postgres, default to **managed** (RDS); inside Kubernetes, use an **operator**.

| | Deployment | StatefulSet |
| --- | --- | --- |
| Pod name | random | fixed `db-0`, `db-1` |
| Disk | shared or none | one PVC per pod |
| Fits | APIs, workers | Kafka, Postgres, Redis cluster |

**3 points to say:**

1. StatefulSet keeps identity, not backups.
2. Managed DB is the safe default.
3. Inside Kubernetes, use an operator.

## 1. What does a StatefulSet add?

Like named seats in a classroom: a student who comes back sits in the same seat with the same drawer.

- **Stable DNS names** via a headless Service: `postgres-0.postgres.db.svc`.
- **`volumeClaimTemplates`**: one PVC per pod; deleting the pod keeps the disk.
- **Ordering**: `0` is up before `1` starts; shutdown goes in reverse.

## 2. Why isn't a StatefulSet enough for a database?

It knows nothing about Postgres. Who handles **failover** (promoting a new primary), continuous **backups**, point-in-time restore, version upgrades? Building that yourself means owning the on-call.

## 3. How do you choose?

| Situation | Choose |
| --- | --- |
| In the cloud, small team | RDS / Cloud SQL |
| On-prem, someone knows Postgres well | an operator (CloudNativePG) |
| Dev and test environments | a plain StatefulSet is fine |

## Follow-up questions

- **Does deleting a StatefulSet delete its PVCs?** Not by default; delete them separately.
- **Node dies: does `db-0` move at once?** No. The pod hangs in `Terminating`: a StatefulSet never starts a second copy until it knows the old one stopped (so two Postgres never write the same disk). Delete the node or force delete the pod once you are sure the node is off.
- **Trap:** "A StatefulSet gives high availability." Three Postgres pods don't copy data to each other without replication.
