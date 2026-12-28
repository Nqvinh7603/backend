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

The AWS CLI calls AWS APIs from the terminal. Sign in with SSO or a role and keep no long-lived access keys. Before a risky command, check which identity you are using.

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

## 1. Signing in to the AWS CLI with SSO

An old-style access key sits in plain text in `~/.aws/credentials`, and anyone who copies that file can use it until somebody revokes it. With SSO your machine only holds temporary credentials that expire within hours.

```bash
aws configure sso --profile prod     # once: SSO URL, account, role
aws sso login --profile prod         # daily: signs in through the browser
aws sts get-caller-identity --profile prod
```

The third command prints the account and ARN in use, so a glance at the account number tells you whether this is the right environment. On EC2, attach a role to the machine; in CI, get a role through OIDC. Neither needs a sign-in.

## 2. Filtering output with `--query` and `--output`

`describe-instances` returns a long list of fields for every machine. Usually you want the ID, the type and the state:

```bash
aws ec2 describe-instances --profile prod --region ap-southeast-1 \
  --query 'Reservations[].Instances[].[InstanceId,InstanceType,State.Name]' \
  --output table
```

`--query` takes JMESPath syntax and filters inside the CLI, so simple jobs don't need `jq`.

## 3. Testing delete commands with `--dryrun` first

`aws s3 sync --delete` removes every target file the source doesn't have, so a mistyped source folder costs you data at the target. Run it with `--dryrun` first and read the list. `aws s3 rm --recursive` has `--dryrun` too. Neither command asks for confirmation. Before `terminate-instances` or any `delete-*`, run `get-caller-identity` again with that same profile.

## Follow-up questions

- **A long-lived key leaked?** Deactivate it in IAM now, check CloudTrail for what it did, then move fully to SSO.
- **Where does the default region live?** `region` for the profile in `~/.aws/config`, or the `AWS_REGION` variable.
- **Trap:** If the `default` profile points at production, the day you forget `--profile` your experiment runs straight on production.
