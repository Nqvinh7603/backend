---
title: "Two beans implement the same interface. How do you inject the one you want?"
level: mid
access: free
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
---

## Short answer

Spring resolves beans **by type**; with several candidates and nothing to pick one, startup fails with **`NoUniqueBeanDefinitionException`**. Pick with **`@Primary`**, **`@Qualifier`**, the parameter name, or inject them all as **`List<T>`/`Map<String, T>`**.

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

1. Several beans of one type and nothing to choose: **`NoUniqueBeanDefinitionException`** at startup.
2. **`@Primary`** for the default bean, **`@Qualifier`** when the caller chooses; **`@Qualifier` beats `@Primary`**; the parameter name is the last fallback.
3. Need every implementation: inject a **`List`/`Map`** (Strategy pattern), ordered with `@Order`.

## 1. In what order does Spring pick a bean?

1. A matching `@Qualifier`.
2. The `@Primary` bean.
3. The bean with the highest `@Priority`.
4. A bean name equal to the parameter/field name.

If it still can't choose, it throws.

## 2. When `@Primary`, when `@Qualifier`?

| Approach | Use when |
|---|---|
| `@Primary` | There is a clear default implementation (e.g. the main `DataSource`) |
| `@Qualifier` | The caller actively chooses what it needs |
| `List`/`Map` | You need all of them, chosen at runtime (Strategy) |

When both are present, **`@Qualifier` wins** at the injection point. You can define your own annotation meta-annotated with `@Qualifier` to avoid scattered strings.

## 3. What does the Strategy pattern with a List look like?

```java
@Service
class PaymentService {
    private final Map<String, PaymentGateway> byCode;
    PaymentService(List<PaymentGateway> gateways) {             // VnpayGateway, MomoGateway...
        this.byCode = gateways.stream().collect(Collectors.toMap(PaymentGateway::code, g -> g));
    }
    Result pay(Order o) { return byCode.get(o.method()).pay(o); }  // no switch needed
}
```

A new gateway is just a new bean, following the **Open/Closed** principle. If you need ordering (chain of responsibility), put `@Order` on the beans; the `List` is sorted by it.

## Follow-up questions

- **Optional or lazy dependencies?** `ObjectProvider<T>`: no failure when the bean is missing.
- **Replacing a bean in tests?** `@MockitoBean` (which replaced `@MockBean`, removed in Boot 4) replaces by type; with several candidates you need a qualifier too.
- **Where do `Map<String, T>` keys come from?** The bean names.
- **Trap:** "A different field name is enough." That's only the last fallback and breaks when someone renames it; use an explicit qualifier.
