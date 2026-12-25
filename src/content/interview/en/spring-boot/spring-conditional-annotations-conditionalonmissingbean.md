---
title: "What do the @Conditional annotations do? How does @ConditionalOnMissingBean work?"
level: mid
access: pro_only
order: 270
subtopic: boot-config
tags: [conditional, auto-configuration, conditionalonmissingbean]
posts: [spring-boot-auto-configuration-va-vong-doi]
related: [spring-boot-auto-configuration-how-it-works, custom-spring-boot-starter-auto-configuration]
quiz:
  question: "A bean has `@ConditionalOnProperty(name = \"app.sms.enabled\", havingValue = \"true\")`. The configuration has no `app.sms.enabled` key. What happens?"
  options:
    - "The bean is created, because a missing property counts as `true`"
    - "Startup fails because a required property is missing"
    - "The bean is created but in a disabled state"
    - "The bean is not created"
  answer: 3
  why: "With the property missing, the condition does not match and the bean is not registered. To create the bean when the property is absent, add `matchIfMissing = true`."
  wrong:
    - "`matchIfMissing` defaults to `false`: a missing property means the condition does not match."
    - "A condition that does not match only makes Spring skip the bean. The app still starts."
    - "There is no disabled state: a bean is either registered or absent from the container."
---

## Short answer

`@Conditional...` annotations decide **whether a bean is created**, based on the classpath, existing beans or properties. Auto-configuration relies on them: declare your own bean and the default one **backs off** thanks to `@ConditionalOnMissingBean`.

| Annotation | Bean is created when |
|---|---|
| `@ConditionalOnClass` | The class is on the classpath |
| `@ConditionalOnMissingBean` | Nobody declared a bean of that type |
| `@ConditionalOnProperty` | The property has the expected value |

**3 points to say:**

1. Conditions decide whether a bean is created.
2. `OnMissingBean`: your bean beats the default.
3. Run with `--debug` to see which conditions matched.

## 1. How does auto-configuration use them?

```java
@AutoConfiguration
@ConditionalOnClass(ObjectMapper.class)
class JsonAutoConfiguration {
    @Bean @ConditionalOnMissingBean
    ObjectMapper objectMapper() { return new ObjectMapper(); }
}
```

With Jackson on the classpath and no `ObjectMapper` of yours, Boot creates one. Declare your own and Boot skips it.

## 2. How do you switch a feature with a property?

```java
@Bean
@ConditionalOnProperty(name = "app.sms.enabled", havingValue = "true")
SmsSender smsSender() { return new SmsSender(); }
```

Without the property the bean is not created, unless you add `matchIfMissing = true`.

## 3. How do you see which conditions matched?

Start the app with `--debug` to print the conditions evaluation report, or open the `/actuator/conditions` endpoint.

## Follow-up questions

- **Can you use `@ConditionalOnMissingBean` in ordinary config?** Better not: the result depends on bean loading order. Auto-configuration runs after your beans, which is why it is reliable there.
- **How does it differ from `@Profile`?** `@Profile` only looks at active profiles; it is itself a `@Conditional`.
- **Trap:** "Adding the starter guarantees the bean." If a condition does not match, the bean is not created.
