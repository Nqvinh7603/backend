---
title: "Reflection, annotations and annotation processors: how Java frameworks read your code"
description: "@Audit goes on the sensitive methods, the tests pass, and production never writes a single audit line. The reason is in how Spring and other libraries read annotations, which also explains why Lombok and MapStruct stop generating code after a JDK upgrade."
date: 2026-11-19
area: java-core
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [reflection, annotation, annotation-processor, dynamic-proxy, lombok]
---

:::summary
An annotation is only a note; nothing happens until something reads it. Spring and Jackson read them at runtime through reflection, and only see annotations declared with `@Retention(RUNTIME)`. MapStruct and Lombok read them at compile time, and since JDK 23 they only run if you declare them in the build.
:::

::::sheet
### What reflection is
Every loaded class has a `Class` object. From it, **reflection** reads and writes fields and calls methods at run time without knowing the class in advance.

```java
Class<?> type = Class.forName("com.acme.Booking");
Object b = type.getDeclaredConstructor(String.class)
               .newInstance("HAN-042");
Method confirm = type.getMethod("confirm", int.class);
confirm.invoke(b, 3);
Field status = type.getDeclaredField("status");
status.setAccessible(true);   // bypass private
```

### The cost of reflection
Reflection is slower than a direct call because the JIT struggles to inline it and every call is checked. Lookup costs the most, so frameworks look up once and cache.

| Call style | ns/call |
| --- | --- |
| Direct call | ~0.02 |
| Cached `Method.invoke` | ~3.5 |
| `MethodHandle.invokeExact` | ~1.5 |

### Dynamic proxies and AOP in Spring
`Proxy` creates a class at run time that implements interfaces and sends every call to an `InvocationHandler`. Spring uses **proxies** for transactions, caching and retries.

- JDK proxies only work for interfaces; for classes CGLIB generates a subclass
- A proxy can't intercept `final` and `private` methods
- Calling `this.other()` in the same class doesn't go through the proxy
- So `@Transactional` on an internally called method does nothing

### @Retention decides who can read an annotation
An annotation is just data and does nothing by itself. **`@Retention`** decides whether it is kept in the source, in the `.class` file or until run time.

| Retention | Visible to reflection? | Example |
| --- | --- | --- |
| `SOURCE` | no | `@Override`, Lombok |
| `CLASS` (default) | no | bytecode tools |
| `RUNTIME` | yes | `@Service`, `@Entity`, `@Test` |

### Annotation processors generate code at compile time
An **annotation processor** is a `javac` plugin that validates code and generates new files. It can't modify existing classes; Lombok can, through javac's internal APIs.

```mermaid
flowchart TD
  S["Code + @Annotation"] --> J["javac"]
  J --> P["Processor: generates new .java files"]
  P --> J
  J --> C[".class: keeps CLASS, RUNTIME"]
  C --> R["Reflection at run time: RUNTIME only"]
```

### Remember
- `getMethods()` returns public methods, inherited included; `getDeclaredMethods()` includes private ones.
- The real error is in `InvocationTargetException.getCause()`.
- Since JDK 17, `setAccessible` can't open JDK internals.
- Since JDK 23, processors on the classpath no longer run automatically.
### Interview points
- How does Spring read `@Transactional`? → By reflection, so the annotation needs `@Retention(RUNTIME)`.
- Why doesn't an internal `@Transactional` call work? → `this.method()` doesn't go through the proxy.
- Reflection or code generation? → Code generation, for build-time errors and faster startup.
### Common mistakes
- Forgetting `@Retention(RUNTIME)`, so reflection returns `null` without an error.
- Expecting `@Inherited` to work for methods, fields or interfaces.
- Using `getDeclaredField` in business code instead of an interface.
::::

The team has to record who cancelled an order and who issued a refund, so someone writes an `@Audit` annotation and an aspect that reads it, and puts it on a few dozen methods. At the end of the quarter the auditors ask for the log, and there isn't a single line. The app reported no error and the build gave no warning. What was missing is one line in the declaration:

```java
@Retention(RetentionPolicy.RUNTIME)       // without this line reflection returns null, no error
@Target(ElementType.METHOD)               // anywhere else is a compile error
public @interface Audit { String level() default "INFO"; }

Method m = BookingService.class.getMethod("cancel", String.class);
Audit a = m.getAnnotation(Audit.class);   // @Audit(level="WARN") or null
```

Without `@Retention`, Java defaults to `CLASS`: the annotation is in the `.class` file, but ask for it at runtime and you get `null`.

## Annotations are read at compile time or at runtime

**An annotation is only information attached to code. Decide who will read it first, then choose `SOURCE` or `RUNTIME`.**

```mermaid
flowchart LR
  SRC["Code + @Annotation"] --> JAVAC["javac"]
  JAVAC --> APT["Processor: generates new .java files"]
  APT --> JAVAC
  JAVAC --> CLS[".class: keeps CLASS, RUNTIME"]
  CLS --> REFL["Runtime reflection: sees only RUNTIME"]
  REFL --> FW["Spring, JPA, Jackson, JUnit"]
```

| When | Who reads it | What happens |
| --- | --- | --- |
| Compile time | `javac` plugins | They generate more files |
| Runtime | Spring, Jackson, JUnit | They read it from classes already in memory |

When you write your own annotation, add a test that calls the real bean and checks for the log line, because no mistake here reports an error.

## Reflection reads and calls classes at runtime

**Reflection gets fields, methods and constructors from a `Class` object and can call them, even if you didn't know the class when writing the code.**

That is how Jackson fills in your DTOs. It can reach `private` members too:

```java
Field status = Booking.class.getDeclaredField("status");
status.setAccessible(true);               // your own class: fine
status.set(booking, "CANCELLED");
// String.class.getDeclaredField("value").setAccessible(true)
//   -> InaccessibleObjectException since JDK 17
```

- Since JDK 17 the inside of the JDK is closed. An `InaccessibleObjectException` after a Java upgrade usually comes from an old library, so upgrade it. Use `--add-opens` only in the meantime.
- In a rough measurement on JDK 21, `Method.invoke` took about 3.5 ns and a direct call about 0.02 ns. The expensive part is searching with `getMethod` and annotation scans, so frameworks search once at startup and remember.

In business code, an interface or a map from names to lambdas is easier to read than reflection, and the compiler can still check it.

## Aspects that don't run: self-invocation and @Inherited

**Even with `RUNTIME`, the `@Audit` aspect doesn't run if the call skips the proxy or the annotation sits only on an interface.**

| Reason | Why |
| --- | --- |
| Calling `this.cancel()` inside the same class | An aspect works through a proxy, an object in front of the real bean. Internal calls don't pass through it, the same problem as [@Transactional not running](https://steelreed.com/en/posts/phong-van-bi-hoi-transactional-khong-chay/) |
| Trusting `@Inherited` | It only follows the superclass, not interfaces |

Spring has its own search, which also finds annotations on interfaces and on other annotations, and that is why `@RestController` acts as `@Controller` plus `@ResponseBody`. Plain Java reflection doesn't look that far.

## MapStruct and Lombok don't run automatically since JDK 23

**Since JDK 23, an annotation processor on the classpath no longer runs by itself. List it in the `annotationProcessorPaths` of `maven-compiler-plugin`.**

An annotation processor is a `javac` plugin. Older projects usually lack that section, so the build breaks right after the upgrade.

| Library | What it does at compile time |
| --- | --- |
| MapStruct | Reads the `OrderMapper` interface and writes `OrderMapperImpl.java`. A wrong field name turns the build red at once |
| Lombok | Edits the class through `javac` internals, so a new JDK often means waiting for a new Lombok |

For a team tool, prefer generating code at compile time: errors show up early, the app starts fast, and you can read what was generated. Keep reflection for when you can't know in advance which classes you will meet.

## Exercises

### Exercise 1: @Audit on an interface with @Inherited

An AI puts `@Audit` on the `PaymentService` interface, adds `@Inherited`, and writes "every implementation is audited automatically". This version of the annotation is allowed on types and has `@Retention(RUNTIME)`. The aspect uses `@Around("@within(com.acme.Audit)")`. No implementation gets audited. Why, and how do you fix it and check the fix?

::::deep[Solution to Exercise 1]
`@Inherited` doesn't work through interfaces. `PaymentServiceImpl.class.isAnnotationPresent(Audit.class)` returns `false`, and `@within` looks at the class in the same way.

The simplest fix is to put `@Audit` on the implementation class. If you want to keep it on the interface, the aspect has to look for it with Spring's `AnnotatedElementUtils.findMergedAnnotation`.

Test: take the real bean from the context, call a method and check for the audit line. The same test also catches a missing `RUNTIME`.
::::

### Exercise 2: The build fails after upgrading to JDK 25

After switching from JDK 21 to JDK 25, the build prints a long list of `cannot find symbol: class OrderMapperImpl` and `cannot find symbol: method getName()`. Nobody changed the code. What happened, what do you do in the first 15 minutes, and what is the real fix?

::::deep[Solution to Exercise 2]
Both errors have one cause: `javac` no longer runs processors just because they are on the classpath. MapStruct doesn't write `OrderMapperImpl`, and Lombok doesn't add the getters.

In the first 15 minutes, add `-proc:full` to the compiler arguments to get the old behaviour back, or put CI back on JDK 21.

The real fix is to list Lombok and MapStruct in `annotationProcessorPaths` with fixed versions, plus `lombok-mapstruct-binding` if you use both. Check that your Lombok version supports JDK 25 as well. Next time, have CI build on the new JDK before you change production.
::::

## Useful phrases for interviews

- "Frameworks **look up metadata once at startup and cache it**; the lookup is more expensive than the invoke."
- "Without **RUNTIME retention**, reflection simply returns null, and nothing warns you."
- "**@Inherited only follows the superclass chain**; it doesn't work through interfaces."
- "A JDK proxy needs an **interface**; Spring uses **CGLIB subclasses** for classes, so final methods aren't advised."
- "**Self-invocation bypasses the proxy**, which is why the transactional annotation was ignored."
- "I prefer **compile-time code generation** like MapStruct: errors at build time and code I can debug."
- "Since JDK 23, annotation processors must be **declared explicitly** in the compiler configuration."
- "Lombok **rewrites the AST** through javac internals, so I upgrade it together with the JDK."
