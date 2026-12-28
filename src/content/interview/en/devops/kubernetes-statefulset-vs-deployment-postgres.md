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

A Deployment treats pods as interchangeable. A StatefulSet gives each pod a fixed name and its own disk. For production Postgres, default to a managed one such as RDS.

| | Deployment | StatefulSet |
| --- | --- | --- |
| Pod name | random | fixed `db-0`, `db-1` |
| Disk | shared or none | one PVC per pod |
| Fits | APIs, workers | Kafka, Postgres, Redis cluster |

**3 points to say:**

1. StatefulSet keeps identity, not backups.
2. Managed DB is the safe default.
3. Inside Kubernetes, use an operator.

## 1. StatefulSets keep pod names and PVCs

A recreated `postgres-0` keeps its name and gets its old disk back with the data intact. That comes from `volumeClaimTemplates`: each pod has its own PVC, and deleting the pod doesn't delete the PVC.

A fixed name brings a fixed address through a headless Service, such as `postgres-0.postgres.db.svc`, so the pods can find each other. Pods also start in order: `0` is ready before `1` starts, and shutdown goes the other way.

## 2. StatefulSets don't handle failover or backups

All a StatefulSet can do is start the pod again. It knows nothing about Postgres, so it won't promote a replica, take continuous backups, restore to a point in time or handle version upgrades. If you write those parts yourself, your team is also on call when they break.

## 3. Choosing a managed database or an operator

In the cloud, and especially with a small team, choose RDS or Cloud SQL: it costs more, but someone else handles failover and backups. On-premise, with a person who knows Postgres well, use an operator such as CloudNativePG, which automates the work in section 2. In dev and test, where losing data is acceptable, a plain StatefulSet is enough.

## Follow-up questions

- **Does deleting a StatefulSet delete its PVCs?** Not by default; delete them separately.
- **A node dies: does `db-0` move at once?** No, the pod hangs in `Terminating`. The StatefulSet can't be sure the old copy stopped, so it won't start a second one and risk two Postgres writing the same disk. Once you are certain the node is off, delete the node or force delete the pod.
- **Trap:** Setting `replicas: 3` and assuming high availability. Without replication configured, those are three separate databases, each with its own data.
