---
title: "Claude Code on AWS: set up the Agent Toolkit and give it a view-only role"
description: "Install the Agent Toolkit for AWS for Claude Code with the AWS CLI, point it at a view-only role, and close the other path, which is the aws command in Bash. With a table of common setup errors and how to talk about it in an interview."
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
Create a view-only role for the agent before you install the Agent Toolkit, then point the AWS MCP Server at that role. Ask the agent who it is before you give it any work. Claude Code can also run `aws` in Bash with the credentials on your machine, so don't leave admin rights sitting in your default profile.
:::

You ask Claude Code which machines are running in Singapore. A harmless question. But your laptop is signed in to AWS as an administrator, so the agent is an administrator too: it can read the list of machines, and it can delete everything on that list. It only has to misunderstand you once.

Installing the Agent Toolkit for AWS takes a few commands. What deserves more attention is which permissions you hand the agent, and how far they really hold it back.

## Claude Code calls AWS through the AWS MCP Server

The toolkit is made of skills that AWS writes and the agent loads when needed, a few AWS CLI commands to install and manage them, and the AWS MCP Server, which AWS runs and the agent calls. AWS charges nothing extra; you pay for the resources the agent creates or uses.

```mermaid
flowchart LR
  A["Claude Code"] --> P["MCP Proxy: signs with SigV4"]
  P --> M["AWS MCP Server"]
  M --> I{"IAM: does the role allow it?"}
  I -->|"yes"| S["AWS services"]
  I -->|"no"| X["AccessDenied"]
```

As the picture shows, IAM still makes the decision. The MCP Server passes calls on with your credentials and gives the agent no extra permissions. To call an API, the agent uses the `aws___run_script` tool: it writes a piece of Python and runs it in a sandbox with your IAM permissions. That is why the steps below focus on limiting the permissions this tool uses.

## Create a view-only IAM role for the agent

The setup wizard picks up the default credentials on your machine, and those are often the broadest you have. So do the role first. Create one called `AgentReadOnly`, let your user [assume it](https://steelreed.com/en/interview/devops/aws-sts-assume-role-cross-account-oidc/), then attach a managed policy:

```bash
aws iam attach-role-policy \
  --role-name AgentReadOnly \
  --policy-arn arn:aws:iam::aws:policy/job-function/ViewOnlyAccess
```

`ViewOnlyAccess` can list resources and see their configuration, but not read the data inside. `ReadOnlyAccess` sounds just as safe, yet it can read the contents of your files in S3. Use it only when the agent really needs that.

Add the role as a profile in `~/.aws/config`:

```ini
[profile agent-readonly]
role_arn = arn:aws:iam::<ACCOUNT_ID>:role/AgentReadOnly
source_profile = default
region = ap-southeast-1
```

Then ask AWS who you are:

```bash
aws sts get-caller-identity --profile agent-readonly
```

The `Arn` must contain `AgentReadOnly`. If it shows another name, fix the profile before you install anything.

## Install the Agent Toolkit and point it at the view-only role

You need AWS CLI 2.35.0 or later:

```bash
aws --version
```

If the version is fine, run the wizard. It finds the agents on your machine, installs the default skills and configures the MCP server:

```bash
aws configure agent-toolkit
```

Don't add `--yes` the first time, because that flag selects every agent it finds and turns on automatic skill updates. Skills are installed for the whole machine, so every project sees them.

At this point the MCP server still uses your default credentials. See what it is called:

```bash
claude mcp list
```

Open that server's config and add `"--profile", "agent-readonly"` right after the URL. If you would rather write the config yourself, install `uv` and run:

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

The command mentions a region twice. The one in the URL is where the MCP server lives. `AWS_REGION` is where the agent looks for resources; leave it out and it searches `us-east-1`, then tells you that you have no machines.

Restart Claude Code when you are done.

## Check the agent's role with sts get-caller-identity

Type `/mcp`; the AWS server should show as connected. Then ask: "Use the AWS MCP Server to call sts get-caller-identity and show me the Arn." The answer must contain `AgentReadOnly`. If you see your own user name, `--profile` hasn't taken effect, so go back one step.

## Block the agent from running aws in Bash

Claude Code can run shell commands. If it types `aws s3 rm` in Bash, the call goes straight from your machine with your default profile and never touches the MCP Server. The view-only role you just gave to MCP doesn't limit this call.

First, start Claude Code with `AWS_PROFILE=agent-readonly claude`, so that `aws` in Bash uses the view-only role too. Then add this to `.claude/settings.json`, changing `aws-mcp` if your server has another name:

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

`ask` makes the agent stop so that you can read the script before it runs. `deny` blocks the `aws` command in Bash. Both leave a gap: a Python script that calls boto3 matches neither rule, and it can pick another profile by itself. To be sure, admin rights shouldn't be lying around on your machine while the agent works. Give the `default` profile a narrow user that can only assume the role. Keep the broad permissions in a separate profile, sign in when you need them, and sign out afterwards.

## Run write commands yourself and review calls in CloudTrail

If something has to be created or changed, let the agent write the command or the Terraform code, read it, then run it yourself with your own profile.

To see what the agent did, use CloudTrail. Calls through MCP have `aws-mcp.amazonaws.com` in the `invokedBy` field, but AWS classifies them as data events, so you only see them after turning on data event logging for your trail. Commands run in Bash don't carry that mark. There the separate role helps again: if you see `AgentReadOnly`, it was the agent.

## Common Agent Toolkit setup errors

| What you see | Why | Fix |
|---|---|---|
| `AgentToolkit is only available in us-east-1` | Your profile uses another region | Add `--region us-east-1` to the `aws agent-toolkit` command |
| `No AWS credentials available` | The proxy can't find credentials | `aws login`, or add `--profile` after the URL |
| `ExpiredTokenException` | Your session expired | `aws login` again, then restart Claude Code |
| `InvalidSignatureException` | Often a wrong clock on your machine | Fix the time; it must be within 5 minutes of AWS |
| The agent sees resources you don't recognise | Wrong profile or account | Ask for `sts get-caller-identity` again |

## Answering interview questions about AI agent access to AWS

If you did this in a personal account, tell it just like that:

> "I tried connecting Claude Code to AWS with the Agent Toolkit, in my personal account. I gave it its own view-only role, checked it with `sts get-caller-identity`, and made it ask before running a script. For writes, I read the command and run it myself. I haven't used this in production."

If you have only read about it, say so. The follow-up is usually "why not just use an admin key?". The agent can use every permission on that key, and it makes mistakes as fast as it does things right. Telling it to be careful blocks nothing; permissions have to be enforced in IAM. Read up beforehand on [how a user, a role and a policy differ](https://steelreed.com/en/interview/devops/aws-iam-user-role-policy/) and [signing in to the AWS CLI safely](https://steelreed.com/en/interview/devops/aws-cli-daily-commands/).

## References

- [Agent Toolkit for AWS: AWS CLI](https://docs.aws.amazon.com/agent-toolkit/latest/userguide/aws-cli.html)
- [Setting up the AWS MCP Server](https://docs.aws.amazon.com/agent-toolkit/latest/userguide/getting-started-aws-mcp-server.html)
- [Understanding IAM for Managed AWS MCP Servers](https://aws.amazon.com/blogs/security/understanding-iam-for-managed-aws-mcp-servers/)
- [Secure AI agent access patterns to AWS resources using MCP](https://aws.amazon.com/blogs/security/secure-ai-agent-access-patterns-to-aws-resources-using-model-context-protocol/)
- [Claude Code: Configure permissions](https://code.claude.com/docs/en/permissions)
