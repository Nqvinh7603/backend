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

The default `@Cacheable` key is built only from parameters. If a no-arg method reads the user from `SecurityContext`, everyone shares one key.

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

## 1. `myProfile()` has no parameters, so the key is `SimpleKey.EMPTY`

`myProfile()` looks up the logged-in user from `SecurityContext` inside its body. Spring builds the key before the method runs and looks only at the parameters, and there are none. User A calls first, and A's profile is stored under `SimpleKey.EMPTY`. User B calls next, hits that same key and gets A's profile until the entry expires.

A header or a ThreadLocal tenant read inside the body is missed the same way.

## 2. Making the user id a parameter

```java
@Cacheable(cacheNames = "profile", key = "#userId")
public Profile profileOf(long userId) { ... }

// controller
profileService.profileOf(currentUser.id());
```

The controller takes the id from the login session, never from what the client sends. In a multi-tenant system add the tenant: `key = "#tenantId + ':' + #userId"`.

When you deploy the fix, clear the `profile` cache as well, because the wrong entries are still in it.

## 3. Reviewing AI-written code that uses `@Cacheable`

Read the method body and check whether the result depends on the caller. If it does and the key leaves the caller out, block the PR. Then ask for one more test: A calls first, B calls second, and B must get B's data. That test has to run with caching really switched on; on an object you create with `new`, `@Cacheable` does nothing.

## Follow-up questions

- **Should you cache per-user data at all?** Rarely worth it: low hit rate, high leak risk; cache shared data first.
- **Basic `@Cacheable` setup?** See [Spring Cache with Redis](https://steelreed.com/en/interview/caching-redis/spring-cache-cacheable-redis/).
- **Trap:** A test suite that only ever logs in as one user stays green, and this bug goes straight to production.
