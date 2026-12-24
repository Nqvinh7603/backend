---
status: hidden
title: "AWS CLI: which commands do you actually use day to day, and how do you sign in safely?"
level: junior
access: pro
order: 1280
subtopic: aws
tags: [aws, aws-cli, s3, ec2]
posts: []
related: [aws-iam-user-role-policy, aws-iam-role-for-ec2-no-access-keys, aws-cloudwatch-logs-metrics-alarms]
quiz:
  question: "You run `aws s3 ls` and see another client's buckets instead of the environment you meant. Which command do you run first to see who you are?"
  options:
    - "`aws sts get-caller-identity`"
    - "`aws configure list-buckets`"
    - "`aws iam whoami --verbose`"
    - "`aws s3 ls --show-account`"
  answer: 0
  why: "`aws sts get-caller-identity` prints the account and ARN you are using. The other three do not exist; the wrong profile is a common mistake on machines with several accounts."
  wrong:
    - "`aws configure` has no `list-buckets` subcommand; `aws configure list` shows the profile and key, not the account."
    - "IAM has no `whoami` command; asking who you are is the job of STS."
    - "`aws s3 ls` has no `--show-account` flag; it only lists buckets and objects."
---

## Short answer

The AWS CLI calls AWS APIs from the terminal. Sign in with **SSO** (`aws sso login`) or a **role**, never long-lived access keys. Always set **`--profile`** and **`--region`**, and check **who you are** before risky commands.

| Task | Command |
|---|---|
| Who am I | `aws sts get-caller-identity` |
| Copy files | `aws s3 cp`, `aws s3 sync` |
| List machines | `aws ec2 describe-instances` |
| Read logs | `aws logs tail <group> --follow` |
| Shell without SSH | `aws ssm start-session --target <id>` |

**3 points to say:**

1. SSO or roles, no long-lived keys.
2. Always name the profile and region.
3. `--query` and `--output` filter results.

## 1. How do you sign in?

Like a temporary access badge: you swipe each morning, it expires on its own, and losing it does not hurt for long.

```bash
aws configure sso --profile prod     # once: SSO URL, account, role
aws sso login --profile prod         # daily: signs in through the browser
aws sts get-caller-identity --profile prod
```

On EC2 or in CI, use a role attached to the machine (or OIDC); no command needed.

## 2. How do you filter output?

```bash
aws ec2 describe-instances --profile prod --region ap-southeast-1 \
  --query 'Reservations[].Instances[].[InstanceId,InstanceType,State.Name]' \
  --output table
```

`--query` uses JMESPath syntax and runs inside the CLI; no `jq` needed for simple cases.

## 3. Which commands deserve care?

- `aws s3 sync --delete` removes target files missing from the source; run `--dryrun` first.
- `aws s3 rm --recursive` does not ask twice.
- `terminate-instances` and `delete-*`: check the profile once more.

## Follow-up questions

- **A long-lived key leaked?** Deactivate it in IAM now, check CloudTrail for what it did, then move fully to SSO.
- **Default region?** `region` in the profile in `~/.aws/config`, or the `AWS_REGION` variable.
- **Trap:** forgetting `--profile`, so the CLI uses a `default` profile that points at production.
