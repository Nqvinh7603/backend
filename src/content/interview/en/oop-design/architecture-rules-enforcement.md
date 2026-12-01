---
title: "How do you keep architecture rules intact as the team grows, and how does Conway's law come into play?"
level: senior
access: pro
order: 640
subtopic: architecture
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
---

## Short answer

**Turn architecture rules into tests that run in CI** (ArchUnit, Spring Modulith `verify()`) instead of relying on memory and code review. **Conway's law**: a system mirrors how the organization communicates, so **module boundaries should match team boundaries**.

```mermaid
flowchart TD
  R["Architecture rule"] --> T["ArchUnit, Modulith test"]
  T --> C["Runs in CI"]
  C -->|"violation"| X["Red build, merge blocked"]
  C -->|"passes"| M["Merged"]
```

**3 points to say:**

1. Rules must be **automated in CI**; strongest is the **build/compiler** (domain module has no JPA), then visibility, ArchUnit, lint, **ADRs**.
2. A legacy codebase full of violations: **freeze the existing ones**, block new ones.
3. **Conway's law**: module boundaries **match team boundaries**, with clear ownership.

## 1. What does an architecture test look like?

```java
@AnalyzeClasses(packages = "com.shop")
class ArchitectureTest {
    @ArchTest static final ArchRule domainIsPure = noClasses()
        .that().resideInAPackage("..domain..")
        .should().dependOnClassesThat().resideInAnyPackage("org.springframework..", "jakarta.persistence..");

    @ArchTest static final ArchRule noCycles =
        slices().matching("com.shop.(*)..").should().beFreeOfCycles();
}
```

## 2. What layers of protection exist, strongest first?

1. **Compiler/build**: a Gradle `domain` module that declares no Spring/JPA; a violation doesn't compile.
2. **Visibility**: package-private + Java module `exports` hide implementations.
3. **Architecture tests** (ArchUnit, Spring Modulith) in CI.
4. **Lint/Sonar**, project templates, code review checklists.
5. **Documentation**: ADRs (Architecture Decision Records: context, decision, consequences) so newcomers understand **why**, not just **what**.

## 3. What if an old codebase already violates everything?

- **`FreezingArchRule`**: freeze existing violations, **block only new ones**, then reduce them over time.
- Introduce rules without blocking the team: **warn first, block later**.

## 4. How does Conway's law play out?

- **Three teams editing one module**: blurry boundaries, merge conflicts, slow coordination.
- **Two teams meeting for every API change**: the boundary is in the wrong place.
- **Inverse Conway maneuver**: organize teams around the desired architecture (teams per bounded context) so the system grows in that direction.
- **Don't split into more microservices than your teams can own**.

## Follow-up questions

- **What is a fitness function?** An automated check of non-functional properties too, such as latency or bundle size (from Building Evolutionary Architectures).
- **What goes into an ADR?** Context, options, decision, consequences; short, kept in the repo.
- **Trap:** "Architecture documentation is enough." A document can't stop anyone from merging a wrong import.
