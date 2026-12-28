---
title: "How do you put security into the CI pipeline: SAST, dependency scanning, Trivy image scans and SBOMs?"
level: mid
access: pro
order: 980
subtopic: delivery
tier: extended
tags: [devsecops, ci-cd, trivy, sbom, supply-chain, security]
posts: [ci-cd-pipeline-cho-backend]
related: [github-actions-pin-commit-sha, secret-committed-to-repo, dockerfile-spring-boot-best-practices]
quiz:
  question: "Trivy reports a CRITICAL vulnerability in the base image's OpenSSL, and a fix exists. What should the pipeline do?"
  options:
    - "Ignore it, the base image isn't your code"
    - "Turn Trivy off so the pipeline goes green"
    - "Fail the build, update the base image and rebuild"
    - "Just log it and handle it at year end"
  answer: 2
  why: "A vulnerability in the base image still runs in your production. Block on CRITICAL and HIGH with a fix available (`--ignore-unfixed`); record unfixed ones with a review date."
  wrong:
    - "The base image is part of the image you ship, so its vulnerabilities run in your production."
    - "The pipeline turns green but the vulnerability is still in the image. It just stops being visible."
    - "With a fix available, the work is just bumping the base image. Waiting until year end leaves a CRITICAL hole open for months."
---

## Short answer

SAST reads source for code flaws, SCA finds libraries with CVEs, and Trivy scans the image. An SBOM lists every component in the image.

| Step | Example tools | Runs |
|---|---|---|
| Secret scan | gitleaks, push protection | every commit |
| SAST | Semgrep, CodeQL, SonarQube | every PR |
| SCA | Dependabot, Trivy fs | every PR, daily |
| Image scan | Trivy, Grype | after the image build |
| DAST | OWASP ZAP | against staging |
| SBOM, signing | Syft, Trivy, Cosign | at release |

**3 points to say:**

1. Scan early, inside the PR.
2. Block by severity, not on everything.
3. An SBOM tells you at once whether a new CVE hits you.

## 1. Trivy returns exit code 1 to stop the pipeline

The `shop-api` image has just been built, and OpenSSL in its base image has a CRITICAL vulnerability with a fix available. The scan command below returns exit code 1, the job stops and the image is not deployed.

```yaml
- name: Scan image
  run: |
    trivy image --severity CRITICAL,HIGH --ignore-unfixed \
      --exit-code 1 registry.example.com/shop-api:${GITHUB_SHA}
- name: SBOM
  run: trivy image --format cyclonedx -o sbom.json registry.example.com/shop-api:${GITHUB_SHA}
```

The fix is to bump the base image and rebuild. The second command writes an SBOM; keep it with the release.

## 2. Block only CRITICAL and HIGH with a fix available

`--ignore-unfixed` skips vulnerabilities that have no patch yet, because failing the build gives developers nothing they can fix. Those still need a separate report and a review date.

If a vulnerability sits in something the app never uses, add it to `.trivyignore` with the reason. A small base image such as distroless has fewer packages, so fewer alerts too.

## 3. New CVEs appear after the deploy

An image that was clean at build time can be hit by a CVE published next week, with no line changed. Rescan the SBOMs of running releases every day. When a new CVE comes out, searching the SBOMs shows which services contain that library.

## Follow-up questions

- **How does SAST differ from DAST?** SAST reads source and can run in a PR. DAST sends requests to a running app, so it needs staging.
- **CI needs cloud access?** Use OIDC instead of long-lived keys; see [Terraform in CI with OIDC](https://steelreed.com/en/interview/devops/terraform-ci-plan-apply-oidc/).
- **Trap:** Setting every tool to block on day one. Old findings keep the pipeline red, and the team ends up turning all scanning off.
