---
title: "Two beans implement the same interface. How do you inject the one you want?"
level: mid
access: free
order: 40
tags: [di, qualifier, bean]
posts: [ioc-va-dependency-injection]
related: [spring-component-vs-bean-annotation, spring-constructor-injection-circular-dependency]
---

## Short answer

Spring resolves by type first; with several candidates and no hint, startup fails with `NoUniqueBeanDefinitionException`. You have four options: mark the default bean `@Primary`, use `@Qualifier("name")` at the injection point, name the parameter after the bean (fallback), or inject a `List<T>`/`Map<String, T>` when you genuinely need all implementations, as in the Strategy pattern.

## Deep dive

The order Spring uses to pick among same-type beans: matching `@Qualifier` → the `@Primary` bean → the highest `@Priority` → bean name equal to the parameter/field name. If none of these decides, it throws.

```java
interface PaymentGateway { String code(); Result pay(Order o); }

@Service class VnpayGateway implements PaymentGateway { public String code() { return "VNPAY"; } /*...*/ }
@Service class MomoGateway implements PaymentGateway { public String code() { return "MOMO"; } /*...*/ }

@Service
class PaymentService {
    private final Map<String, PaymentGateway> byCode;
    PaymentService(List<PaymentGateway> gateways) {
        this.byCode = gateways.stream()
            .collect(Collectors.toMap(PaymentGateway::code, g -> g));
    }
    Result pay(Order o) { return byCode.get(o.method()).pay(o); }
}
```

This replaces a long `switch`: adding a new gateway means adding one bean, which follows Open/Closed. If order matters (chain of responsibility), put `@Order` on the beans and the `List` is sorted accordingly.

Use `@Primary` when there is a clear default (e.g. the main `DataSource`), and `@Qualifier` when the caller chooses explicitly. You can define your own annotation meta-annotated with `@Qualifier` to avoid scattering string names.

## Tips & follow-ups

- Follow-up: when both `@Primary` and `@Qualifier` apply, `@Qualifier` wins at that injection point.
- Scoring point: `ObjectProvider<T>` for optional or lazy dependencies, avoiding failures when the bean is absent.
- In tests, `@MockitoBean` (Spring Boot 3.4+) replaces a bean by type; with multiple candidates you need a qualifier too.
- **Common misconception:** "just name the field differently". Name matching is the last fallback and breaks when someone renames; prefer an explicit qualifier.
