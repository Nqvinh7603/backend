---
title: "Two beans implement the same interface. How do you inject the one you want?"
level: mid
access: pro
order: 170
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

Spring finds beans by type. With several candidates and no hint, the app fails at startup with `NoUniqueBeanDefinitionException`. Give the hint with `@Primary` or `@Qualifier`, or inject all of them as a `List<T>`.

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

## 1. The error "required a single bean, but 2 were found"

The app runs fine with `CardGateway`. You add `WalletGateway`, which also implements `PaymentGateway`, restart, and Boot stops with that message. Every constructor taking a `PaymentGateway` now has two candidates, and Spring fails instead of guessing.

If most of the code still pays by card, put `@Primary` on `CardGateway`. Where you need the e-wallet, write `@Qualifier("walletGateway")` on the parameter.

## 2. `@Qualifier` is checked before `@Primary`

`@Primary` is the default for injection points that say nothing. `@Qualifier` is the request of one particular place, so when both are present `@Qualifier` wins and there is no error.

With neither, Spring compares the parameter name with the bean names: a parameter called `walletGateway` receives the bean `walletGateway`. If no name matches, you get the error.

## 3. Injecting a `List` to pick a gateway at runtime

When the customer chooses the gateway, `PaymentService` needs both beans:

```java
@Service class PaymentService {
    private final Map<String, PaymentGateway> byCode;
    PaymentService(List<PaymentGateway> gateways) {
        byCode = gateways.stream().collect(Collectors.toMap(PaymentGateway::code, g -> g));
    }
}
```

Spring collects every `PaymentGateway` into the list and the constructor indexes them by `code()`. A new gateway is one more bean, with no `switch` to edit.

## Follow-up questions

- **What if the dependency may not exist?** Inject `ObjectProvider<T>` and call `getIfAvailable()`; a missing bean causes no error.
- **How do you replace a bean in tests?** `@MockitoBean`; `@MockBean` was removed in Boot 4.
- **Trap:** Relying on the parameter name works until someone renames the parameter and the app no longer starts. Write the `@Qualifier` out.
