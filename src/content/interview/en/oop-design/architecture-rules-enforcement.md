---
title: "How do you keep architecture rules intact as the team grows, and how does Conway's law come into play?"
level: senior
access: pro
order: 340
tags: [architecture, archunit, conways-law]
posts: [kien-truc-layered-hexagonal-clean, kien-truc-phan-mem-thuc-dung-architectural-driver]
related: [hexagonal-ports-and-adapters, layered-architecture-entity-dto, architecture-tradeoffs-with-business]
---

## Short answer

Turn rules into automated tests in CI instead of relying on memory and code review: ArchUnit (or Spring Modulith's `verify()`) checks dependency direction, package cycles and naming conventions. Combine that with build structure (a separate Maven/Gradle `domain` module without JPA dependencies), ADRs recording the reasons behind decisions, and clear ownership. Conway's law: a system mirrors the organization's communication structure, so module boundaries should match team boundaries.

## Deep dive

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

### Layers of protection, strongest first
1. **Compiler/build**: a Gradle `domain` module that doesn't declare Spring/JPA dependencies — violations don't compile.
2. **Visibility**: package-private + Java module `exports` to hide implementations.
3. **Architecture tests** (ArchUnit, Spring Modulith) in CI.
4. **Lint/Sonar**, project templates, review checklists.
5. **Docs**: ADRs (Architecture Decision Records) — context, decision, consequences — so newcomers understand *why*, not just *what*.

For an old codebase with existing violations: use `FreezingArchRule` to freeze current violations, block only new ones, then burn them down.

### Conway's law in practice
- Three teams editing one module → blurry boundaries, merge conflicts, slow coordination. Two teams needing a meeting for every API change → the boundary is in the wrong place.
- The "inverse Conway maneuver": organize teams around the architecture you want (teams per bounded context) so the system grows in that direction.
- Don't split into more microservices than your teams can own.

## Tips & follow-ups

- Rules that aren't automated drift — saying so signals real experience.
- Fitness functions (Building Evolutionary Architectures): automated checks for non-functional properties too, like latency or bundle size.
- Senior angle: explain how to introduce rules without blocking the team (freeze, warn first, block later).
- **Common misconception:** "Architecture docs are enough." Docs never stopped anyone from merging a bad import.
