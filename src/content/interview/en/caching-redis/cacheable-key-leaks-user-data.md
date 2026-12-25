---
title: "AI added `@Cacheable` to the “my profile” API, and after deploy someone saw another user's profile. Where is the bug?"
level: mid
access: pro
order: 160
subtopic: cache-basics
tier: extended
tags: [spring-cache, cacheable, cache-key, data-leak, ai-generated-code]
posts: [ba-cau-tu-hoi-khi-review-code-ai, cache-aside-va-invalidation]
related: [spring-cache-cacheable-redis, idor-object-level-authorization, cache-invalidation-delete-vs-update]
quiz:
  question: "`@Cacheable(\"profile\") public Profile myProfile()` reads the user from `SecurityContext` and has no parameters. What is the cache key?"
  options:
    - "Spring adds the logged-in user's id to the key"
    - "Each login session gets its own cache"
    - "One shared key `SimpleKey.EMPTY`: whoever calls first, everyone gets that person's profile"
    - "Nothing is cached, because the method has no parameters"
  answer: 2
  why: "The default key is built only from method parameters. With no parameters every call shares one key, so the first caller's profile is served to everyone until it expires."
  wrong:
    - "The default key is built from method parameters only. To include the user id you must set it yourself in `key`."
    - "The `profile` cache is one cache shared by the whole app; it knows nothing about login sessions."
    - "A method with no parameters is still cached, under the key `SimpleKey.EMPTY`."
---

## Short answer

The default `@Cacheable` key is **built only from parameters**. A no-arg method that reads the user from `SecurityContext` makes **everyone share one key**.

```mermaid
flowchart TD
  A["User A calls myProfile()"] --> K["key = SimpleKey.EMPTY"]
  K --> W["Cache stores A's profile"]
  B["User B calls myProfile()"] --> K2["key = SimpleKey.EMPTY"]
  K2 --> H["Cache hit: returns A's profile"]
```

**3 points to say:**

1. The key does not contain the user.
2. Per-user data needs the user id (and tenant) in the key.
3. Test two users calling in turn.

## 1. How do you fix it?

Like a locker room with a single locker: whoever comes next opens it and finds the previous person's things.

Pass the user id as a parameter so the key is right by default:

```java
@Cacheable(cacheNames = "profile", key = "#userId")
public Profile profileOf(long userId) { ... }

// controller
profileService.profileOf(currentUser.id());
```

In a multi-tenant system, include the tenant: `key = "#tenantId + ':' + #userId"`.

## 2. Catching it when reviewing AI-written code

- When you see `@Cacheable`, ask: **does the result differ per caller?** If yes and the key does not contain the caller, it is a bug.
- The method reads `SecurityContext`, a header or a ThreadLocal tenant inside: the default key cannot see them.
- Test: user A calls, then user B calls; B must get B's data.

## Follow-up questions

- **Should you cache per-user data at all?** Rarely worth it: low hit rate, high leak risk; cache shared data first.
- **Basic `@Cacheable` setup?** See [Spring Cache with Redis](https://steelreed.com/en/interview/caching-redis/spring-cache-cacheable-redis/).
- **Trap:** "Tests are green, so it is safe." Tests usually log in as one user, so they never see this bug.
