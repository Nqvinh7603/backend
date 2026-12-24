---
title: "Two beans implement the same interface. How do you inject the one you want?"
level: mid
access: pro
order: 150
subtopic: ioc-beans
tags: [di, qualifier, bean]
posts: [ioc-va-dependency-injection]
related: [spring-component-vs-bean-annotation, spring-constructor-injection-circular-dependency]
quiz:
  question: "`SmsSender` has `@Primary`, and `EmailSender` exists too; both implement `Sender`. A constructor takes a `Sender` with `@Qualifier` pointing to `emailSender`. Which bean is injected?"
  options:
    - "`SmsSender`, because `@Primary` always takes priority"
    - "`NoUniqueBeanDefinitionException`, because the two hints conflict"
    - "`EmailSender`, because `@Qualifier` beats `@Primary`"
    - "Whichever bean was registered first"
  answer: 2
  why: "`@Primary` is only the default when the caller does not say; `@Qualifier` is the caller choosing explicitly, so it wins. There is no conflict, so no error."
  wrong:
    - "`@Primary` is only the default when the injection point says nothing. Here `@Qualifier` names the bean."
    - "That error only occurs when several equal candidates remain. `@Qualifier` narrows it down to one bean."
    - "Spring does not pick by registration order. With several candidates and no hint, it fails instead of guessing."
---

## Short answer

Spring finds beans **by type**; several candidates without a hint fail startup with **`NoUniqueBeanDefinitionException`**. Disambiguate with **`@Primary`**, **`@Qualifier`**, or inject all of them as **`List<T>`**.

```mermaid
flowchart TD
  I["Inject PaymentGateway"] --> Q["Has @Qualifier?"]
  Q -->|"yes"| A["Bean by qualifier"]
  Q -->|"no"| P["Has @Primary?"]
  P -->|"yes"| B["The @Primary bean"]
  P -->|"no"| N["Parameter name = bean name?"]
  N -->|"no"| E["NoUniqueBeanDefinitionException"]
```


**3 points to say:**

1. Several beans of a type need a hint.
2. `@Qualifier` beats `@Primary`.
3. Need all of them: inject a `List` or `Map`.

## 1. When `@Primary`, when `@Qualifier`?

Like a restaurant with a house special: a guest who doesn't choose gets the special (`@Primary`), a guest who orders by name gets exactly that dish (`@Qualifier`).

| Approach | Use when |
|---|---|
| `@Primary` | There's a clear default implementation |
| `@Qualifier` | The caller chooses explicitly |
| `List`/`Map` | Need all, pick at runtime |

## 2. In what order does Spring choose?

1. A matching `@Qualifier`.
2. The `@Primary` bean.
3. A bean name matching the parameter name (last resort).

Still ambiguous means an error.

## 3. Strategy pattern with a List?

```java
@Service class PaymentService {
    private final Map<String, PaymentGateway> byCode;
    PaymentService(List<PaymentGateway> gateways) {
        byCode = gateways.stream().collect(Collectors.toMap(PaymentGateway::code, g -> g));
    }
}
```

A new payment gateway is just one more bean, no `switch` to edit.

## Follow-up questions

- **Optional dependency?** `ObjectProvider<T>`, no error when the bean is missing.
- **Replace a bean in tests?** `@MockitoBean` (replacing `@MockBean`, removed in Boot 4).
- **Trap:** "Renaming the field is enough." That's only the last resort and breaks on rename.
