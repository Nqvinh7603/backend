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

The `@Conditional...` annotations decide whether a bean is created, based on the classpath, existing beans or properties. With `@ConditionalOnMissingBean`, declaring your own bean means the default one is not created.

| Annotation | Bean is created when |
|---|---|
| `@ConditionalOnClass` | The class is on the classpath |
| `@ConditionalOnMissingBean` | Nobody declared a bean of that type |
| `@ConditionalOnProperty` | The property has the expected value |

**3 points to say:**

1. Conditions decide whether a bean is created.
2. `OnMissingBean`: your bean beats the default.
3. Run with `--debug` to see which conditions matched.

## 1. `@ConditionalOnMissingBean` gives way to your bean

The class below is a cut-down auto-configuration of the kind a starter ships:

```java
@AutoConfiguration
@ConditionalOnClass(ObjectMapper.class)
class JsonAutoConfiguration {
    @Bean @ConditionalOnMissingBean
    ObjectMapper objectMapper() { return new ObjectMapper(); }
}
```

Spring checks in order. With no Jackson on the classpath, it skips the whole class. With Jackson there, it looks for an existing `ObjectMapper` bean in the context and calls the method only if there is none. So declaring one `ObjectMapper` in your app is enough to replace the default. Boot 4 does the same for Jackson 3's `JsonMapper`.

## 2. `@ConditionalOnProperty` switches a bean by configuration

```java
@Bean
@ConditionalOnProperty(name = "app.sms.enabled", havingValue = "true")
SmsSender smsSender() { return new SmsSender(); }
```

The test environment doesn't set `app.sms.enabled`, so no `SmsSender` is created and no message goes out. To create the bean even when the key is missing, add `matchIfMissing = true`.

Code that uses `SmsSender` has to handle its absence, for example by taking an `ObjectProvider<SmsSender>`. Inject it directly and startup fails.

## 3. See which conditions matched with `--debug`

Start the app with `--debug` and Boot prints the conditions evaluation report: each auto-configuration, whether it matched, and why. On a running app, look at `/actuator/conditions` if it is exposed.

## Follow-up questions

- **Can you use `@ConditionalOnMissingBean` in ordinary config?** Better not, because the result depends on bean registration order. Auto-configuration is processed after your config, which makes it reliable there.
- **How does it differ from `@Profile`?** `@Profile` only looks at active profiles. It is itself a `@Conditional`.
- **Trap:** If the starter is there but the bean isn't, don't rush to declare it yourself. Open the report and find the condition that failed, often a missing class or property.
