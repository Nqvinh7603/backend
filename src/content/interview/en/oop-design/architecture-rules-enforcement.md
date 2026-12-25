---
title: "How do you keep architecture rules intact as the team grows, and how does Conway's law come into play?"
level: senior
access: pro_only
order: 740
subtopic: architecture
tier: extended
tags: [architecture, archunit, conways-law]
posts: [kien-truc-layered-hexagonal-clean, kien-truc-phan-mem-thuc-dung-architectural-driver]
related: [hexagonal-ports-and-adapters, layered-architecture-entity-dto, architecture-tradeoffs-with-business]
quiz:
  question: "A legacy codebase already has 200 violations of the rule that domain must not import JPA. How does the page say to bring the rule into CI?"
  options:
    - "Do not enable the check until all 200 are fixed"
    - "Enable the check but only warn, never fail the build"
    - "Freeze the 200 old violations and fail the build on any new one"
    - "Remind reviewers to look more carefully in every code review"
  answer: 2
  why: "Freezing old violations lets you turn the rule on now while still blocking new ones. Waiting for a full cleanup means the rule never ships, and warnings get ignored."
  wrong:
    - "While you wait, new violations keep landing, and the 200 usually never get fully fixed."
    - "Warnings that never fail the build get ignored fast, so new violations still get in."
    - "Reviewers are human and miss things; the rule needs a machine check in CI."
---

## Short answer

**Turn architecture rules into tests that run in CI** (ArchUnit, Spring Modulith) instead of relying on memory. **Conway's law**: a system mirrors how its teams talk, so **module boundaries should match team boundaries**.

```mermaid
flowchart TD
  R["Architecture rule"] --> T["ArchUnit, Modulith test"]
  T --> C["Runs in CI"]
  C -->|"violation"| X["Red build, merge blocked"]
  C -->|"passes"| M["Merged"]
```

**3 points to say:**

1. Rules must be automated in CI.
2. Legacy code full of violations: freeze old ones, block new ones.
3. Modules match the team that owns them.

## 1. Why automate it?

Like a "no parking" sign: without a camera people still park there. Code review misses things; a CI test does not.

```java
@ArchTest static final ArchRule domainIsPure = noClasses()
    .that().resideInAPackage("..domain..")
    .should().dependOnClassesThat()
    .resideInAnyPackage("org.springframework..", "jakarta.persistence..");
// domain imports JPA → red build
```

## 2. What layers of protection exist, strongest first?

1. **Build**: the `domain` module does not declare JPA, so a wrong import does not compile.
2. **Visibility**: package-private hides the internals.
3. **Architecture tests** in CI.
4. **ADRs** (records of architecture decisions and why) so newcomers understand the reason.

## 3. What if old code already has 200 violations?

- Use **`FreezingArchRule`**: record the 200 existing ones, **block only new violations**, then reduce them.
- Don't wait to fix them all before enabling the rule: it will never get enabled.

## Follow-up questions

- **How does Conway's law apply in practice?** If two teams must meet for every API change, the boundary is wrong; organise teams around the modules you want.
- **What is a fitness function?** An automated test for qualities such as latency or bundle size.
- **Trap:** "Architecture docs are enough." A document never stopped anyone merging a bad import.
