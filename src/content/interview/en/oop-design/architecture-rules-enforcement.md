---
title: "How do you keep architecture rules intact as the team grows, and how does Conway's law come into play?"
level: senior
access: pro
order: 640
subtopic: architecture
tags: [architecture, archunit, conways-law]
posts: [kien-truc-layered-hexagonal-clean, kien-truc-phan-mem-thuc-dung-architectural-driver]
related: [hexagonal-ports-and-adapters, layered-architecture-entity-dto, architecture-tradeoffs-with-business]
---

## Short answer

**Turn rules into automated tests that run in CI** instead of relying on memory and code review: **ArchUnit** (or Spring Modulith `verify()`) checks dependency direction, package cycles and naming conventions. Combine this with **build structure** (a domain module with no JPA dependency), **ADRs** recording why decisions were made, and **clear ownership**. **Conway's law**: a system mirrors the communication structure of the organization, so **module boundaries should match team boundaries**.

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

## Summary

- Rules must be automated in CI; what isn't automated drifts.
- Strongest is build/compiler; then visibility, ArchUnit, lint, ADRs.
- Legacy code: freeze old violations, block new ones.
- Module boundaries match team boundaries.

## Follow-up questions

- **What is a fitness function?** An automated check of non-functional properties too, such as latency or bundle size (from Building Evolutionary Architectures).
- **What goes into an ADR?** Context, options, decision, consequences; short, kept in the repo.
- **Trap:** "Architecture documentation is enough." A document can't stop anyone from merging a wrong import.
