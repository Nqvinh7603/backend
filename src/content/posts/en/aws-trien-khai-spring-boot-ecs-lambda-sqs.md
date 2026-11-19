---
title: "Deploying Spring Boot on AWS: ECS Fargate, Lambda, SQS, CloudWatch and Secrets Manager"
description: "The ways to run a Spring Boot service on AWS (EC2, Elastic Beanstalk, ECS on Fargate with ECR, EKS, Lambda) and how to choose; SQS standard and FIFO, visibility timeout, DLQ, SNS fan-out; Lambda cold starts with Java; CloudWatch logs, metrics and alarms; Secrets Manager and Parameter Store for configuration."
date: 2026-11-20
area: devops-tooling
level: mid
kind: concept
series: backend-advanced
tags: [aws, ecs, fargate, lambda, sqs, spring-boot]
---

You have a [Docker image](/en/posts/docker-cho-spring-boot) of your Spring Boot service; the next question is "where does it run on AWS, and how do services talk asynchronously?". This post helps you choose where to run it, then walks through SQS, Lambda, CloudWatch and where secrets live.

:::summary
- A sensible default: **ECS on Fargate**, the image in **ECR**, behind an ALB. No servers to manage.
- **EKS** when the team already runs Kubernetes; **Lambda** for short, infrequent, event-driven work.
- ECS has two roles: the **execution role** pulls the image, writes logs, reads secrets; the **task role** is what your code may do.
- **SQS** standard delivers **at least once**, so consumers must be idempotent; FIFO keeps order per group.
- Messages that keep failing go to a **DLQ**; **SNS** fans one event out to several queues.
- Java on Lambda has a **cold start**; reduce it with SnapStart or provisioned concurrency.
- Trap #1: a visibility timeout shorter than the processing time, so one message is handled twice.

**Picture it:** Fargate is renting a kitchen by the hour; Lambda is calling a chef in when an order arrives; SQS is a row of order tickets, and the ticket a chef takes is hidden from the others for a while.
:::

## At a glance

```mermaid
flowchart LR
  U["Users"] --> ALB["ALB"]
  ALB --> T["ECS service: Fargate tasks"]
  ECR["ECR image"] -.-> T
  T --> DB["RDS"]
  T -->|"publish"| SNS["SNS topic"]
  SNS --> Q1["SQS: invoices"]
  SNS --> Q2["SQS: email"]
  Q1 --> W["ECS worker"]
  Q2 --> L["Lambda"]
  Q1 -.->|"failed 5 times"| DLQ["DLQ"]
```

::::sheet
### Where to run Spring Boot
The more AWS takes care of, the less you control. For an ordinary web service, **ECS on Fargate** is the balance point.

| Option | You manage | Fits when |
| --- | --- | --- |
| EC2 | Machine, OS, deploys | You need full control |
| ECS Fargate | Only containers | Web services, workers |
| EKS | A Kubernetes cluster | The team already uses Kubernetes |
| Lambda | Only functions | Short, event-driven work |

### From image to ECS
CI builds the image and pushes it to **ECR**. A **task definition** describes the container; a **service** keeps enough tasks running and replaces them gradually on deploy.

```mermaid
flowchart TD
  A["CI: build image"] --> B["ECR"]
  B --> C["New task definition"]
  C --> D["ECS service: rolling"]
  D --> E["Fargate tasks behind ALB"]
```

### How SQS works
A consumer receives a message and it is **hidden** for the visibility timeout. Delete it when done; if you don't in time, it reappears.

- Standard: at least once, no ordering guarantee
- FIFO: ordered within a message group
- Received more than `maxReceiveCount` times: to the DLQ
- SNS + several queues: one event, many receivers

### A listener in Spring Boot
Spring Cloud AWS provides `@SqsListener`: a normal return deletes the message, an exception makes it reappear. The method must be **idempotent**.

```java
@SqsListener("orders-created")
void handle(OrderCreated e) {
  if (processed.existsById(e.orderId())) return;
  invoices.createFor(e);
}
```

### Configuration and observability
Secrets live neither in the image nor in `application.yml`. Logs go to stdout; **CloudWatch** collects them and raises alarms.

| Service | Used for |
| --- | --- |
| Secrets Manager | DB passwords, with automatic rotation |
| Parameter Store | Plain config, simple secrets |
| CloudWatch | Logs, metrics, alarms |

### Remember
- Default: ECS Fargate + ECR + ALB.
- Execution role for the platform, task role for the code.
- SQS consumers: always idempotent, always a DLQ.
### Interview points
- ECS or Lambda? → Always-on: ECS; short, event-driven: Lambda.
- What is the visibility timeout? → How long a message is hidden while processed.
- Reducing Java cold starts? → SnapStart, provisioned concurrency, fewer dependencies.
### Common mistakes
- A visibility timeout shorter than the processing time.
- Granting S3 access to the execution role instead of the task role.
- A queue without a DLQ, so bad messages loop forever.
::::

## 1. Ways to run Spring Boot on AWS and how to choose

**Key idea:** the options differ in who looks after the servers. For most web services, choose ECS on Fargate.

| Option | What it is | The price |
| --- | --- | --- |
| **EC2** | a VM; you install Java and deploy yourself | you patch the OS and scale ([EC2 and ALB](/en/posts/aws-ec2-load-balancer-auto-scaling)) |
| **Elastic Beanstalk** | upload a jar, AWS builds EC2 + ALB | less flexible |
| **ECS on Fargate** | runs containers, no visible machines | no SSH to the host |
| **EKS** | managed Kubernetes | you operate [Kubernetes](/en/posts/kubernetes-cho-backend-dev) |
| **Lambda** | runs functions on events, billed per invocation | cold starts, 15 minutes at most per run |

:::tradeoff[ECS Fargate, EKS or Lambda for a Spring Boot service]{level=mid}
- **ECS Fargate**: few concepts, wired into IAM, ALB and CloudWatch. The price: AWS only.
- **EKS**: the Kubernetes ecosystem, portable to other clouds. The price: someone must operate the cluster.
- **Lambda**: no load, no cost. The price: Spring Boot starts slowly, and each instance holds its own DB connection.
- An always-on API: ECS or EKS. Infrequent, event-driven work: Lambda.
:::

## 2. ECS on Fargate with ECR

**Key idea:** ECR is a private image registry. In ECS, a **task definition** is the description (image, CPU, RAM, environment variables, roles), a **task** is one running copy, and a **service** keeps enough tasks running and attaches them to the ALB.

```json
{
  "family": "orders", "cpu": "512", "memory": "1024",
  "taskRoleArn": "arn:aws:iam::111122223333:role/orders-task",
  "executionRoleArn": "arn:aws:iam::111122223333:role/orders-exec",
  "containerDefinitions": [{
    "name": "app",
    "image": "111122223333.dkr.ecr.ap-southeast-1.amazonaws.com/orders:sha-a1b2c3",
    "portMappings": [{ "containerPort": 8080 }],
    "secrets": [{ "name": "DB_PASSWORD",
      "valueFrom": "arn:aws:secretsmanager:ap-southeast-1:111122223333:secret:prod/orders/db-AbCdEf:password::" }],
    "logConfiguration": { "logDriver": "awslogs",
      "options": { "awslogs-group": "/ecs/orders", "awslogs-region": "ap-southeast-1", "awslogs-stream-prefix": "app" } }
  }]
}
```

- **Deploy**: register a new task definition and update the service; ECS starts new tasks, waits for health checks to pass, then stops old ones (rolling). Other strategies are in the [deployment strategies post](/en/posts/chien-luoc-deploy-rolling-blue-green-canary).
- **Graceful stop**: ECS sends SIGTERM, waits `stopTimeout` (30 seconds by default), then SIGKILL; enable `server.shutdown=graceful`.
- **Network and scaling**: each task has its own IP and security group ([VPC](/en/posts/aws-vpc-subnet-security-group)); auto scaling by CPU or queue length.

:::pitfall[Mixing up the task role and the task execution role]{level=mid}
The **execution role** is used by ECS *before* the app runs: pull the image from ECR, write logs, read secrets to inject as environment variables. The **task role** is what the code in the container may do: call S3, SQS, DynamoDB. A common failure: the app gets `AccessDenied` calling S3 although "the permission was granted", because it was put on the execution role by mistake. Details in the [IAM post](/en/posts/aws-iam-user-role-policy).
:::

## 3. SQS and SNS: queues and fan-out

**Key idea:** SQS is a managed queue: producers send, consumers pull, and delete once done. A slow or dead receiver doesn't take the sender down.

| | Standard | FIFO |
| --- | --- | --- |
| Delivery | at least once, duplicates possible | deduplicated within 5 minutes |
| Ordering | not guaranteed | ordered within a `MessageGroupId` |
| Throughput | nearly unlimited | lower |

- **Visibility timeout** (30 seconds by default): a message just received is hidden from other consumers. If it isn't deleted in time, it reappears and is delivered again.
- **DLQ** (dead-letter queue): a side queue for messages received more than `maxReceiveCount` times. Alarm on the DLQ; after fixing the bug, redrive to the main queue.
- **Long polling** (`WaitTimeSeconds` up to 20 seconds): the consumer waits for messages instead of asking repeatedly.
- **SNS** is pub/sub: publish once to a topic and every subscribed queue gets a copy.

```java
@SqsListener("orders-created")
void handle(OrderCreated event) {
  if (processed.existsById(event.orderId())) return;   // already handled: skip
  invoiceService.createFor(event);
}   // normal return: message deleted; exception: message reappears
```

A message can arrive twice, so consumers must be [idempotent](/en/posts/idempotency-trong-he-thong-phan-tan). Unlike Kafka, SQS cannot replay deleted messages; choosing between them is in the [message broker post](/en/posts/message-broker-va-cach-chon).

:::pitfall[A visibility timeout shorter than the processing time]{level=senior}
Processing takes 45 seconds and the timeout is left at 30: at second 30 the message reappears and another consumer handles it while the first is still working. Result: two emails, a double charge, and messages in the DLQ without any real failure. Fix: set the timeout to a few times the worst-case processing time (for Lambda, AWS recommends at least 6 times the function timeout), and extend it with `ChangeMessageVisibility` for very long jobs.
:::

## 4. Lambda and cold starts with Java

**Key idea:** Lambda runs code when an event arrives (HTTP, an SQS message, a new S3 file, a schedule) and bills for run time. The first call on a new environment must start the JVM and the framework: that is the cold start.

With Spring Boot a cold start is typically a few seconds (an estimate; it depends on the number of beans); later calls reuse the warm environment. Ways to reduce it:

- **SnapStart**: Lambda snapshots memory after initialisation when you publish a version, and later restores from that snapshot.
- **Provisioned concurrency**: pay to keep N environments warm.
- More memory (CPU scales with it), fewer dependencies.

Lambda reads SQS through an event source mapping: AWS pulls batches and invokes the function. A function that talks to RDS should go through RDS Proxy ([RDS](/en/posts/aws-rds-aurora-va-dynamodb)).

## 5. CloudWatch: logs, metrics, alarms

**Key idea:** CloudWatch receives logs and metrics from every AWS service. The app only writes to stdout; the ECS `awslogs` driver ships it to a log group.

- **Logs**: a log group (one service) holds many log streams (one per task). By default logs **never expire**: set a retention period. Write JSON logs so they are easy to filter ([structured logging](/en/posts/logging-tap-trung-elk-va-structured-log)).
- **Metrics**: service CPU and memory, ALB 5xx counts and SQS `ApproximateAgeOfOldestMessage` are built in. Application metrics are pushed through Micrometer.
- **Alarms**: when a metric crosses a threshold, notify SNS (email, on-call) or trigger auto scaling.

The first three alarms to have: ALB 5xx, age of the oldest message, messages in the DLQ.

## 6. Secrets Manager and Parameter Store

**Key idea:** configuration comes from the environment, not the image ([12-factor](/en/posts/twelve-factor-app)). Secrets live in Secrets Manager or Parameter Store and are injected into the task at start.

| | Secrets Manager | Parameter Store (SSM) |
| --- | --- | --- |
| Used for | DB passwords, API keys | plain config, simple secrets (`SecureString`) |
| Automatic rotation | yes, built in for RDS | not built in |
| Cost | charged per secret | standard tier has no storage charge |

Two ways into Spring Boot: declare `secrets` in the task definition (section 2) so ECS injects them as environment variables, or let the app read them with Spring Cloud AWS:

```yaml
spring:
  config:
    import: aws-secretsmanager:prod/orders/db   # needs read permission on the task role
```

::::deep[Going deeper: secrets are read only at start, and SnapStart's limits]
:::til[Secrets injected as environment variables are read only when the task starts]{level=mid}
ECS reads the secret once, when it creates the task. When Secrets Manager rotates the DB password, running tasks keep the old value; they only get the new one when replaced by new tasks. So after a rotation you must force a redeploy (`aws ecs update-service --force-new-deployment`), or use the alternating-users rotation strategy so the old password stays valid during the switch.
:::

SnapStart works for Java 11 and later, only on published versions, and cannot be combined with provisioned concurrency. Since many environments restore from the same snapshot, values created during initialisation (random IDs, network connections, temporary credentials) must be recreated after the restore.
::::

## Exercise

**Task.** Write the CLI sequence that ships a new version of the `orders` service to ECS: an image tagged by commit, pushed to ECR, a rolling deploy, and a wait until it is stable. State what it takes for the deploy not to drop requests.

::::deep[Solution: build, push to ECR, register the task definition and update the service]
Not run on a real AWS account; commands follow the AWS CLI v2 documentation.

```bash
REPO=111122223333.dkr.ecr.ap-southeast-1.amazonaws.com
SHA=$(git rev-parse --short HEAD)

aws ecr get-login-password --region ap-southeast-1 \
  | docker login --username AWS --password-stdin $REPO
docker build -t $REPO/orders:sha-$SHA .
docker push $REPO/orders:sha-$SHA

# taskdef.json points at the image just pushed
aws ecs register-task-definition --cli-input-json file://taskdef.json
aws ecs update-service --cluster prod --service orders --task-definition orders
aws ecs wait services-stable --cluster prod --services orders
```

- `--task-definition orders` without a revision number picks the latest ACTIVE revision.
- No dropped requests requires: the target group health check on `/actuator/health/readiness`; `minimumHealthyPercent` 100 and `maximumPercent` 200 so new tasks come up before old ones stop; `server.shutdown=graceful`; an ALB deregistration delay not much longer than `stopTimeout`.
- Enable the deployment circuit breaker so ECS rolls back when new tasks are unhealthy.
- In practice this sequence lives in a [CI/CD pipeline](/en/posts/ci-cd-pipeline-cho-backend), running under a temporary role via OIDC rather than access keys.
::::

## Remember

- Say why you'd choose ECS Fargate, EKS or Lambda for a given problem.
- Tell task definition, task and service apart; execution role and task role too.
- Explain the visibility timeout, the DLQ, and why consumers must be idempotent.
- Know what a cold start is and three ways to reduce it with Java.

## Interview questions

:::interview[How do you deploy a Spring Boot service to AWS?]{level=junior}
**Package it as a Docker image, push it to ECR, and run it as an ECS service on Fargate behind an ALB; configuration and secrets are injected as environment variables.**

CI builds and tests, pushes an image tagged by commit, registers a new task definition and updates the service for a rolling deploy. The database is RDS in a private subnet, and logs go to CloudWatch. A team that already has Kubernetes swaps ECS for EKS; the rest is the same.
:::

:::interview[What's the difference between SQS standard and FIFO queues?]{level=junior}
**Standard delivers at least once with no ordering guarantee and nearly unlimited throughput; FIFO keeps order within each message group and deduplicates, at the cost of lower throughput.**

Choose standard for most background work and make consumers idempotent. Choose FIFO when order is mandatory, such as the events of one order, with the order ID as `MessageGroupId`.
:::

:::interview[What's the difference between the ECS task role and the task execution role?]{level=mid}
**The execution role is what ECS uses to set the task up: pull the image, write logs, read secrets. The task role is what the code in the container uses when calling AWS services.**

The AWS SDK in the app picks up the task role's temporary credentials automatically, so no access keys are needed. Keeping the two apart supports least privilege: the code doesn't need to pull images, and the platform doesn't need to read business buckets.
:::

:::interview[What is a Lambda cold start and how do you reduce it for Java?]{level=mid}
**It is the delay of the first call on a new environment: loading the code, starting the JVM and initialising the framework. Reduce it with SnapStart, provisioned concurrency and lighter initialisation.**

SnapStart restores from a snapshot of initialised memory; provisioned concurrency keeps warm environments ready and costs money even without requests. Also: more memory for more CPU, fewer dependencies, SDK clients created once outside the handler.
:::

:::interview[One message keeps making the consumer fail. What happens and how do you design for it?]{level=mid}
**Without a DLQ the message reappears after every visibility timeout and is retried until its retention expires, wasting resources and hiding the bug. You need a DLQ with `maxReceiveCount`.**

After the configured number of receives, SQS moves the message to the DLQ. Alarm when the DLQ has messages, log enough to find the cause, fix it, then redrive to the main queue. On FIFO, a failing message also blocks the rest of its message group.
:::

:::interview[Design post-order processing: send an email, issue an invoice, update stock, without slowing the API.]{level=senior}
**The API saves the order and publishes one event to an SNS topic; each job has its own SQS queue subscribed to that topic, each with its own consumer and DLQ.**

- Fan-out separates the three jobs: slow email doesn't affect stock, and a fourth job is just another queue.
- The DB write and the publish aren't one transaction: use an [outbox](/en/posts/distributed-transaction-saga-2pc-outbox) so no event is lost.
- Consumers are idempotent by `orderId`; the visibility timeout exceeds the processing time.
- Scale consumers by queue length; alarm on the oldest message's age and on the DLQ.
- Infrequent, short email sending can be a Lambda; heavy invoice generation runs as an ECS worker.
:::

## Useful phrases for interviews

- "We run the service on ECS Fargate behind an ALB, so there are no servers to patch."
- "Each deploy registers a new task definition revision and the service rolls it out."
- "The execution role pulls the image and reads secrets; the task role is what the code can do."
- "Delivery is at-least-once, so consumers are idempotent."
- "The visibility timeout must exceed the worst-case processing time."
- "After five receives the message moves to the dead-letter queue, and we alarm on that."
- "We fan out through SNS to one queue per consumer."
- "SnapStart or provisioned concurrency takes care of the Java cold start."

---

Self-compiled notes from official documentation and hands-on practice.
