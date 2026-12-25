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

Each layer scans one thing: **SAST** reads source for code flaws, **SCA** finds libraries with CVEs, **image scanning** (Trivy) finds vulnerabilities in the image's OS and libraries, **secret scanning** catches committed keys. An **SBOM** lists every component in the image.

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

## 1. Trivy in the pipeline

Like airport security: scan the luggage before boarding, not after take-off.

```yaml
- name: Scan image
  run: |
    trivy image --severity CRITICAL,HIGH --ignore-unfixed \
      --exit-code 1 registry.example.com/shop-api:${GITHUB_SHA}
- name: SBOM
  run: trivy image --format cyclonedx -o sbom.json registry.example.com/shop-api:${GITHUB_SHA}
```

## 2. Keeping the pipeline usable

- Block CRITICAL and HIGH with a fix available; just report the rest.
- A finding that doesn't apply: add it to `.trivyignore` with a reason and a review date.
- Small base images (distroless, chiseled) carry fewer packages and fewer CVEs.

## Follow-up questions

- **A new CVE after the image is already running?** Rescan SBOMs daily, not just at build time.
- **CI needs cloud access?** Use OIDC instead of long-lived keys; see [Terraform in CI with OIDC](https://steelreed.com/en/interview/devops/terraform-ci-plan-apply-oidc/).
- **Trap:** every tool set to block everything: the pipeline is always red and the team switches all scanning off.
