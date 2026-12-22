---
title: "Let Claude Code work with AWS safely: set up the Agent Toolkit for AWS with the AWS CLI"
description: "The Agent Toolkit for AWS is made of skills, the AWS MCP Server and AWS CLI commands. How to set it up with Claude Code, how to check it, why the agent needs its own read-only role, common errors, and how to talk about it in an interview."
date: 2026-12-22
area: devops-tooling
level: mid
access: free
kind: practice
series: backend-advanced
coverIcon: "lucide:cloud"
tags: [aws, aws-cli, mcp, iam, ai-agent, claude-code, interview]
---

:::summary
```mermaid
flowchart LR
  A["Claude Code"] --> P["MCP Proxy: signs with SigV4"]
  P --> M["AWS MCP Server"]
  M --> I{"IAM: does the role allow it?"}
  I -->|"yes"| S["AWS services"]
  I -->|"no"| X["AccessDenied"]
```

- The **Agent Toolkit for AWS** connects a coding agent to AWS. It is not an agent and it adds no permissions.
- You need **AWS CLI 2.35.0 or later**. The main setup command is `aws configure agent-toolkit`.
- Give the agent its **own read-only role**, never an admin key.
- Run `aws sts get-caller-identity` first, and **read each script before you approve it**.
- Block access in IAM. Conditions written for MCP **don't stop** the agent from calling `aws` in Bash.

**Read on if:** you want an agent to inspect your AWS setup without worrying that it deletes something.
:::

## 1. What's in it

The three parts you'll meet in this post:

| Part | What it does |
|---|---|
| **Skills** | Step-by-step guides written by AWS, loaded only when the agent needs them |
| **AWS MCP Server** | A server run by AWS. The agent uses it to look up docs and call AWS APIs |
| **AWS CLI commands** | `aws configure agent-toolkit` for setup, `aws agent-toolkit` to manage skills |

The AWS MCP Server has two groups of tools:

- **Lookup**, such as `aws___search_documentation` and `aws___retrieve_skill`. Searching docs and skills needs no AWS sign-in.
- **API calls**, mainly `aws___run_script`: it runs a piece of Python in a sandbox with your IAM permissions. `aws___get_presigned_url` creates S3 upload and download links.

AWS announced general availability (GA) of the AWS MCP Server in May 2026. The toolkit has no additional charge; you pay only for the AWS resources your agent creates or uses.

## 2. Prepare a read-only role

Do this before the setup. The wizard uses the **default** AWS credentials on your machine, and those are often the broadest ones you have.

Create a role called `AgentReadOnly`, let your user assume it, then attach an AWS managed policy:

```bash
aws iam attach-role-policy \
  --role-name AgentReadOnly \
  --policy-arn arn:aws:iam::aws:policy/job-function/ViewOnlyAccess
```

`ViewOnlyAccess` can list and describe resources but not read the data inside them. `ReadOnlyAccess` is broader; use it only when the agent really has to read data.

Add a profile to `~/.aws/config`:

```ini
[profile agent-readonly]
role_arn = arn:aws:iam::<ACCOUNT_ID>:role/AgentReadOnly
source_profile = default
region = ap-southeast-1
```

Check who you are:

```bash
aws sts get-caller-identity --profile agent-readonly
```

The `Arn` must contain the role name `AgentReadOnly`. If you see another name, stop and fix the profile.

## 3. Setup

**Step 1. Check the version.** Update the AWS CLI if it is older than 2.35.0.

```bash
aws --version
```

**Step 2. Run the wizard.** It finds the agents on your machine, installs the default skills and configures the AWS MCP Server.

```bash
aws configure agent-toolkit
```

Don't add `--yes` the first time. That flag skips every question: it selects all detected agents and turns on automatic skill updates. Skills are installed for the whole machine, not per project.

**Step 3. Point the MCP server at the read-only profile.** See which servers are configured:

```bash
claude mcp list
```

Open the AWS server's config and add `--profile agent-readonly` right after the URL. To write the config yourself instead of using the wizard, install `uv` and run:

```bash
claude mcp add-json aws-mcp '{
  "type": "stdio",
  "command": "uvx",
  "args": [
    "mcp-proxy-for-aws-cli@latest",
    "https://aws-mcp.ap-southeast-1.api.aws/mcp",
    "--profile", "agent-readonly",
    "--metadata", "AWS_REGION=ap-southeast-1"
  ]
}'
```

**Step 4.** Restart Claude Code to load the new config.

There is another way to sign in: OAuth in the browser, with no need for `uv`. This post uses SigV4 because the AWS docs recommend it for terminal agents, and it lets you choose the profile and the default region.

## 4. Check that it works

Look at the skill catalog. These commands don't touch your resources:

```bash
aws agent-toolkit search-skills --search-query serverless --region us-east-1
aws agent-toolkit get-skill-metadata --skill-name aws-serverless --region us-east-1
aws agent-toolkit list-installed-skills --region us-east-1
```

Then open Claude Code:

1. Type `/mcp`. The AWS server should show as connected.
2. Ask: "What AWS Regions are available?". This tests lookup.
3. Ask: "Use the AWS MCP Server to call sts get-caller-identity and show me the Arn". This tests API calls and shows which role the agent is using.

## 5. Keep it safe

**Assume every permission you grant could be used.** That is AWS's advice, because an agent can misread a request or be steered by prompt injection. If the role can't delete, the agent can't delete, whichever path it takes.

**Separate the agent from the human.** The AWS MCP Server adds two condition keys to every request: `aws:ViaAWSMCPService` and `aws:CalledViaAWSMCP`. The policy below denies S3 deletes that come through MCP and leaves your own calls alone:

```json
{
  "Version": "2012-10-17",
  "Statement": [{
    "Sid": "DenyDeleteWhenAccessedViaMCP",
    "Effect": "Deny",
    "Action": ["s3:DeleteObject", "s3:DeleteBucket"],
    "Resource": "*",
    "Condition": { "Bool": { "aws:ViaAWSMCPService": "true" } }
  }]
}
```

:::pitfall[The agent has a second path: Bash]
Claude Code can run shell commands. If it types `aws s3 rm` in Bash, the request goes straight to AWS with the credentials on your machine. That request has no MCP condition keys, so the policy above doesn't block it. Only narrow permissions on the credentials themselves cover both paths.
:::

**Make the agent ask first.** Add this to `.claude/settings.json`, and change `aws-mcp` if your server has another name:

```json
{
  "permissions": {
    "ask": [
      "mcp__aws-mcp__aws___run_script",
      "mcp__aws-mcp__aws___get_presigned_url"
    ],
    "deny": ["Bash(aws *)"]
  }
}
```

Each time it asks, read the script before you agree. The `deny` rule doesn't catch a Python script that calls boto3 from Bash, so treat it as an extra layer. IAM is still the main one.

**When something has to be written**, let the agent produce the command or the Terraform code, read it, then run it yourself with your own profile.

**Review with CloudTrail.** Calls made through MCP carry `aws-mcp.amazonaws.com` in the `invokedBy`, `sourceIPAddress` and `userAgent` fields. AWS classifies them as **data events**, so you must turn on data event logging on your trail. The Event history page shows only management events.

## 6. Common errors

Look up the message or the symptom:

| Sign | Cause | Fix |
|---|---|---|
| `AgentToolkit is only available in us-east-1` | Your profile uses another region | Add `--region us-east-1` to `aws agent-toolkit` commands |
| `No AWS credentials available` | The proxy can't find credentials | `aws login`, or add `--profile` after the URL |
| `ExpiredTokenException` | Your session expired | `aws login` again, then restart Claude Code |
| `InvalidSignatureException` | Often a wrong clock on your machine | Fix the time; it must be within 5 minutes of AWS |
| The agent says there are no resources | It is looking at the wrong region | Set `AWS_REGION`; without it the default is `us-east-1` |
| The agent sees resources you don't recognise | Wrong profile or account | Run `sts get-caller-identity` again |

Two regions are easy to mix up: the `aws agent-toolkit` commands work only in `us-east-1`, while the AWS MCP Server runs in 8 regions, Singapore included. The region in the URL is where the MCP server is. `AWS_REGION` is where the agent looks for resources.

## 7. What to say in an interview

Only describe what you did. A 30-second answer for when you **have done** the steps above in a personal account:

> "I tried connecting Claude Code to AWS with the Agent Toolkit, in my personal account. The agent calls AWS through the AWS MCP Server, and IAM still checks permissions as usual. I gave it its own view-only role, checked it with `sts get-caller-identity`, and made it ask before running a script. For writes, I read the command and run it myself. I haven't used this in production."

If you have **only read about it**, say so:

> "I've read the docs but haven't set it up myself. My takeaway is that permissions have to be enforced in IAM, not by telling the agent to be careful."

**"Why not just use an admin key?"**
The agent can use every permission on that key. One misread sentence can delete the wrong thing, and it happens fast. A read-only role limits the damage from the start.

**"How do you know which actions the agent took?"**
For calls through MCP, CloudTrail records `invokedBy` as `aws-mcp.amazonaws.com`, as long as data events are on. Calls made with `aws` in Bash don't have that mark, so a separate role for the agent makes it clearer.

**"Does the MCP server give the agent more permissions?"**
No. It forwards requests with your credentials, and the target service still checks IAM policies. If a policy denies the call, the request is refused.

Study next:

- [What is IAM, and how do a user, a role and a policy differ](https://steelreed.com/en/interview/devops/aws-iam-user-role-policy/)
- [How STS AssumeRole works](https://steelreed.com/en/interview/devops/aws-sts-assume-role-cross-account-oidc/)
- [AWS CLI: daily commands and signing in safely](https://steelreed.com/en/interview/devops/aws-cli-daily-commands/)

## References

- [Agent Toolkit for AWS: AWS CLI](https://docs.aws.amazon.com/agent-toolkit/latest/userguide/aws-cli.html)
- [Setting up the AWS MCP Server](https://docs.aws.amazon.com/agent-toolkit/latest/userguide/getting-started-aws-mcp-server.html)
- [Understanding IAM for Managed AWS MCP Servers](https://aws.amazon.com/blogs/security/understanding-iam-for-managed-aws-mcp-servers/)
- [Secure AI agent access patterns to AWS resources using MCP](https://aws.amazon.com/blogs/security/secure-ai-agent-access-patterns-to-aws-resources-using-model-context-protocol/)
- [Claude Code: Configure permissions](https://code.claude.com/docs/en/permissions)
