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
  question: "A legacy codebase already has 200 violations of the rule that domain must not import JPA. How should you bring the rule into CI?"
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

Write the rules as ArchUnit tests that run in CI and block the merge. Conway's law says a system tends to mirror how its teams communicate.

```mermaid
flowchart TD
  R["Architecture rule"] --> T["ArchUnit, Modulith test"]
  T --> C["Runs in CI"]
  C -->|"violation"| X["Red build, merge blocked"]
  C -->|"passes"| M["Merged"]
```

**3 points to say:**

1. Rules must be checked automatically in CI.
2. Legacy code full of violations: freeze old ones, block new ones.
3. Modules match the team that owns them.

## 1. ArchUnit blocks JPA imports in the domain package

A PR touches 40 files, and one line, `import jakarta.persistence.Entity`, has slipped into the `domain` package. A reviewer focused on the logic will easily miss it. The test below reads the bytecode, sees that dependency and fails the build:

```java
@ArchTest static final ArchRule domainIsPure = noClasses()
    .that().resideInAPackage("..domain..")
    .should().dependOnClassesThat()
    .resideInAnyPackage("org.springframework..", "jakarta.persistence..");
// domain imports JPA → red build
```

## 2. Separate build modules make a violation fail to compile

If `domain` is its own Maven module and doesn't declare JPA, that import fails on the author's machine. This is the strongest barrier. Within one module, keep internal classes package-private so other packages can't call them.
## 3. `FreezingArchRule` for 200 existing violations

If you wait until all 200 are fixed, new violations keep landing in the meantime. Wrap the rule in `FreezingArchRule.freeze(...)`: the first run records the 200 old ones in a file, and later runs fail only on new ones. Commit that file to git; when you fix a violation, ArchUnit drops it from the list.

## 4. Conway's law and module boundaries

Two teams editing one module wait for each other's reviews, so give each module to one team. If every API change needs a meeting between two teams, look again at the module boundary or at how the teams are split.

## Follow-up questions

- **What is a fitness function?** An automated test for an architectural quality, which can include latency or bundle size.
- **What are ADRs for?** They record an architecture decision and its reason, so newcomers understand why a rule exists.
- **Trap:** If the rules live only in a document, a bad import still gets merged.
