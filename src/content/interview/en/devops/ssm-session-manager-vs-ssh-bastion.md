---
status: hidden
title: "Getting into EC2 in a private subnet: SSM Session Manager or SSH through a bastion? How do you tunnel to RDS without opening port 22?"
level: mid
access: pro
order: 1410
subtopic: aws-deep
tags: [aws, ssm, ssh, security]
posts: []
related: [ssh-hardening-ufw-fail2ban, aws-vpc-subnet-security-group, aws-iam-role-for-ec2-no-access-keys]
quiz:
  question: "An instance in a private subnet has no NAT and no VPC endpoints, but has the SSM role. Session Manager says it isn't online. Why?"
  options:
    - "The security group doesn't allow inbound port 22"
    - "Session Manager only works with a public IP"
    - "The instance has no SSH key pair"
    - "The SSM Agent can't reach the SSM endpoints: it needs NAT or interface endpoints"
  answer: 3
  why: "The agent calls out to ssm and ssmmessages over HTTPS 443. With no way out (NAT or VPC endpoint) the instance never registers. Session Manager needs no port 22, public IP or SSH key."
  wrong:
    - "Session Manager does not use SSH. The agent calls out over HTTPS 443, so no inbound rule is needed."
    - "Private instances work too, as long as the agent has a way out to SSM through NAT or VPC endpoints."
    - "Session Manager authenticates with IAM, not with an SSH key pair."
---

## Short answer

**Session Manager** (part of AWS Systems Manager) opens a shell through the **SSM Agent** on the machine, which **calls out** to AWS. No port 22, no bastion (jump host), no SSH keys; **IAM** decides who gets in, and **CloudTrail** records who opened each session.

| | Bastion + SSH | Session Manager |
|---|---|---|
| Inbound port | 22 on the bastion | none |
| Who gets in | whoever holds a key | IAM policy |
| Audit | your problem | CloudTrail; command logs to S3/CloudWatch if enabled |
| Extra box to patch | the bastion | none |

**3 points to say:**

1. No port 22, no SSH keys.
2. IAM access, CloudTrail audit.
3. The agent needs a way out on 443.

## 1. What does it need?

Like a receptionist who calls you, instead of a back door left open.

- The SSM Agent (preinstalled on Amazon Linux and Ubuntu AMIs).
- An instance profile with `AmazonSSMManagedInstanceCore`.
- Outbound HTTPS to `ssm` and `ssmmessages`: NAT or **interface VPC endpoints**. Agents before 3.3.40 also need `ec2messages`.
- Your laptop: the AWS CLI plus the **Session Manager plugin**, or `start-session` fails.

## 2. How do you tunnel to RDS?

```bash
aws ssm start-session --target i-0abc123 \
  --document-name AWS-StartPortForwardingSessionToRemoteHost \
  --parameters host=db.xxx.rds.amazonaws.com,portNumber=5432,localPortNumber=5432
psql -h localhost -p 5432 -U app    # the DB stays private, nothing opened
```

## 3. When do you still use SSH?

- Tools that need real SSH (Ansible, `scp`): run SSH **through** Session Manager, still no open port.
- No agent possible: **EC2 Instance Connect Endpoint** gives SSH into private subnets without a bastion.

## Follow-up questions

- **Limit who reaches which machine?** IAM policy on instance tags, e.g. only `Env=dev`.
- **Can session logs leak secrets?** Yes; encrypt them with KMS. Port forwarding and SSH sessions have no content log, only the CloudTrail event.
- **Trap:** attaching the SSM role but forgetting the agent's way out, so the machine never comes online.
