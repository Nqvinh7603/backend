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

The SSM Agent on the machine calls out to AWS, and Session Manager opens a shell over that connection. You need no port 22, bastion (jump host) or SSH keys.

| | Bastion + SSH | Session Manager |
|---|---|---|
| Inbound port | 22 on the bastion | none |
| Who gets in | whoever holds a key | IAM policy |
| Audit | up to you | CloudTrail; command logs to S3/CloudWatch if enabled |
| Extra box to patch | the bastion | none |

**3 points to say:**

1. No port 22, no SSH keys.
2. IAM access, CloudTrail audit.
3. The agent needs a way out on 443.

## 1. Fixing `TargetNotConnected` in Session Manager

You type `aws ssm start-session` and get `TargetNotConnected`, while the EC2 console still says running. AWS never dials into the machine: the agent has to call out and register first. So check three things on that instance:

- The SSM Agent is running (it comes preinstalled on Amazon Linux and Ubuntu AMIs).
- The instance profile has `AmazonSSMManagedInstanceCore`.
- HTTPS 443 reaches `ssm` and `ssmmessages`, through NAT or interface VPC endpoints. Agents before 3.3.40 also need `ec2messages`.

Your laptop needs the AWS CLI plus the Session Manager plugin; without the plugin `start-session` fails too.

## 2. Tunnelling to RDS with SSM port forwarding

```bash
aws ssm start-session --target i-0abc123 \
  --document-name AWS-StartPortForwardingSessionToRemoteHost \
  --parameters host=db.xxx.rds.amazonaws.com,portNumber=5432,localPortNumber=5432
psql -h localhost -p 5432 -U app    # the DB stays private, nothing opened to the internet
```

The connection to RDS leaves from the EC2 instance, so the RDS security group must allow that instance on port 5432.

## 3. When you still need SSH

Ansible and `scp` speak real SSH. Run SSH through Session Manager and they work, still with no open port. If you can't install the agent on a machine, EC2 Instance Connect Endpoint gives you SSH into the private subnet, again without a bastion.

## Follow-up questions

- **How do you limit who reaches which machine?** An IAM policy on instance tags, for example only `Env=dev`.
- **Can session logs leak secrets?** Yes, so encrypt them with KMS. Port forwarding and SSH sessions have no content log, only the CloudTrail event.
- **Trap:** Attach the SSM role in a subnet with no NAT or endpoints and the machine never comes online. Opening port 22 won't change that.
