---
title: "Reflection, annotations and annotation processors: how Java frameworks read your code"
description: "The reflection API (Class, Field, Method, setAccessible), its real cost and the module system's limits, dynamic proxies, annotations with @Retention, @Target, @Inherited, @Repeatable, annotation processors that generate code at compile time, how Lombok differs from MapStruct, and when to choose run time or compile time."
date: 2026-11-19
area: java-core
level: senior
kind: concept
series: backend-advanced
tags: [reflection, annotation, annotation-processor, dynamic-proxy, lombok]
---

Spring finds `@Service`, Hibernate reads `@Entity`, JUnit runs `@Test`, Lombok generates getters: all of it rests on two mechanisms, reading code at run time (reflection) and reading code at compile time (annotation processing). This post has you write both yourself, understand what they cost, and answer "why does my annotation do nothing". It helps to know [how classes are loaded](/en/posts/jvm-vung-nho-va-classloader) first.

:::summary
- Reflection goes through the `Class` object: list fields, methods, constructors, read annotations, call methods and change fields at run time.
- `setAccessible(true)` gets past `private` in your own code, but since JDK 17 it can't reach inside the JDK (`InaccessibleObjectException`) without `--add-opens`.
- Reflection is slower than a direct call because the JIT struggles to inline, arguments are boxed and checks run; frameworks compensate by looking things up once and caching the `Method`, or by generating code.
- Annotations are just data. Reflection only sees `@Retention(RUNTIME)`; `CLASS` (the default) and `SOURCE` are invisible to it.
- An annotation processor runs inside `javac`, reads `SOURCE` annotations and **generates new files**; it can't modify existing classes (Lombok can only because it uses javac's internal APIs).
- Trap #1: `@Inherited` only works for annotations on a **superclass**, not on interfaces, methods or fields.

**Picture it:** an annotation is a sticky note on the code. Reflection is someone reading the notes while the machine runs; an annotation processor reads them while the book is being printed and prints a few extra appendix pages. A note stuck on with "until printing" glue (`SOURCE`) is never seen by the run-time reader.
:::

**At a glance:**

```mermaid
flowchart LR
  SRC["Code + @Annotation"] --> JAVAC["javac"]
  JAVAC --> APT["Annotation processor: reads SOURCE/CLASS, writes new .java files"]
  APT --> JAVAC
  JAVAC --> CLS[".class: keeps CLASS, RUNTIME"]
  CLS --> RUN["JVM runs"]
  RUN --> REFL["Reflection: sees RUNTIME only"]
  REFL --> FW["Spring, JPA, Jackson, JUnit"]
  REFL --> PROXY["Dynamic proxy / CGLIB: AOP"]
```

::::sheet
### What reflection is
Every loaded class has a **`Class`** object. From it you get `Field`, `Method`, `Constructor` and read, write or call them **at run time** without knowing the type at compile time.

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
Slower than a direct call because **the JIT struggles to inline**, plus boxing and checks on every call. The most expensive part is the **lookup**, so frameworks look up once and cache.

| Call style | ns/call |
| --- | --- |
| Direct call | ~0.02 |
| Cached `Method.invoke` | ~3.5 |
| `MethodHandle.invokeExact` | ~1.5 |

### Dynamic proxies and AOP
`Proxy` creates a class at run time that implements interfaces and routes every call to an **`InvocationHandler`**. This underpins transactions, caching and retries around methods.

- JDK proxies are interface-only; for classes CGLIB generates a subclass
- `final` and `private` methods aren't wrapped
- An internal `this.other()` call skips the proxy
- So `@Transactional` on an internally called method does nothing

### Annotations and Retention
An annotation is **just data** and does nothing by itself. **`@Retention`** decides how long it lives, and who can read it.

| Retention | Visible to reflection? | Example |
| --- | --- | --- |
| `SOURCE` | no | `@Override`, Lombok |
| `CLASS` (default) | no | bytecode tools |
| `RUNTIME` | yes | `@Service`, `@Entity`, `@Test` |

### Annotation processors
A **`javac`** plugin: it reads annotations at compile time, validates, and **generates new files**; it can't modify existing classes. Lombok can, by using javac's internal APIs.

```mermaid
flowchart TD
  S["Code + @Annotation"] --> J["javac"]
  J --> P["Processor: generates new .java files"]
  P --> J
  J --> C[".class: keeps CLASS, RUNTIME"]
  C --> R["Reflection at run time: RUNTIME only"]
```

### Remember
- `getMethods()`: public incl. inherited; `getDeclared...`: includes private.
- The real error is in `InvocationTargetException.getCause()`.
- Since JDK 17, `setAccessible` can't open JDK internals.
- Since JDK 23, processors on the classpath don't run automatically.
### Interview points
- How does Spring find `@Service`? → Reflection on `@Retention(RUNTIME)` annotations.
- Why doesn't an internal `@Transactional` call work? → `this.method()` bypasses the proxy.
- Reflection or code generation? → Generation: build-time errors, faster startup.
### Common mistakes
- Forgetting `@Retention(RUNTIME)`: reflection returns `null`, silently.
- Relying on `@Inherited` for methods, fields or interfaces.
- `getDeclaredField` in business code instead of a static approach.
::::

## 1. Reflection: reading and calling code at run time

**Key idea:** every loaded class has a `Class` object; from it you get `Field`, `Method`, `Constructor`, `Annotation` and read, write or invoke them without knowing the type at compile time. That's how a framework works with classes you wrote long after the framework was compiled.

```java
Class<?> type = Class.forName("com.acme.booking.Booking");    // or Booking.class, obj.getClass()
Object booking = type.getDeclaredConstructor(String.class).newInstance("HAN-042");

Method confirm = type.getMethod("confirm", int.class);       // public methods only, inherited included
Object result = confirm.invoke(booking, 3);

Field status = type.getDeclaredField("status");              // any field declared in this class
status.setAccessible(true);                                  // get past private
status.set(booking, "CANCELLED");
```

- `getMethods()`/`getFields()`: **public** members, including those inherited from superclasses and `Object`. `getDeclaredMethods()`/`getDeclaredFields()`: every member declared **in that class itself**, `private` included, nothing from superclasses. A class with only a `private` field reports 9 public methods (from `Object`) and 0 declared methods.
- `getDeclaredMethods()` has no guaranteed order; don't rely on declaration order.
- Exceptions thrown by the invoked method are wrapped in `InvocationTargetException`; the real cause is in `getCause()`.
- `Class.newInstance()` is deprecated since JDK 9 (it sneakily rethrows the constructor's checked exceptions); use `getDeclaredConstructor().newInstance()`.

:::pitfall[`setAccessible(true)` no longer opens everything]{level=senior}
Reading another class's `private` field without `setAccessible` throws `IllegalAccessException: class A cannot access a member of class Account with modifiers "private"`. With `setAccessible(true)` it works, **for code in the unnamed module** (the ordinary classpath).

Since JDK 16 the JDK is strongly encapsulated, and JDK 17 removed the `--illegal-access` flag: `String.class.getDeclaredField("value").setAccessible(true)` throws `InaccessibleObjectException`. Old libraries that relied on this trick (some Lombok, Mockito and serializer versions) break on JDK upgrades; the right fix is upgrading the library, with `--add-opens java.base/java.lang=ALL-UNNAMED` only as a stopgap. In your own modules, a package must be `opens` for frameworks to reflect into it.
:::

### The cost of reflection

**Key idea:** slower than a direct call on a hot path, but fast enough for what frameworks do: look metadata up once at startup, cache it, then call many times.

Rough measurement on JDK 21 (50 million calls, third round, only to show orders of magnitude; serious numbers need JMH):

| Call style | ns/call |
| --- | --- |
| Direct `acc.withdraw(1)` | ~0.02 (the JIT nearly removes it) |
| `Method.invoke` (cached `Method`) | ~3.5 |
| `MethodHandle.invokeExact` | ~1.5 |

Why it's slower: the JIT struggles to inline through `invoke`, arguments go through an `Object[]` and get boxed, and access and type checks run on each call. The expensive part is usually not `invoke` but the **lookup** (`getMethod`, scanning annotations on thousands of classes), which is why Spring scans at startup and caches. Since JDK 18 (JEP 416), core reflection is reimplemented on top of method handles.

:::tradeoff[Reflection at run time or code generation at compile time]{level=senior}
- **Run-time reflection** (Spring, Hibernate, Jackson): flexible, no extra build step, works with dynamically loaded classes. Cost: slower startup (scanning, creating proxies), configuration errors only appear at run time, extra configuration for GraalVM native image.
- **Compile-time generation** (MapStruct, Dagger, Micronaut, Immutables): errors appear at build time, generated code reads and debugs like hand-written code, fast startup, native-image friendly. Cost: an annotation processor in the build, the IDE must be set up correctly, less flexible for things only known at run time.
- In business code there's almost never a reason to use reflection directly; if you see `getDeclaredField` in a service, ask whether a static alternative exists (an interface, a `switch` over a sealed type, a map from key to lambda).
:::

## 2. Dynamic proxies: a stand-in in front of the real object

**Key idea:** `java.lang.reflect.Proxy` creates at run time a class implementing the interfaces you pass, and every call lands in one `InvocationHandler`. This is the foundation of AOP: transactions, caching, retries and logging wrapped around a method without changing it.

```java
interface Payment { String pay(int amount); }

Payment real = amount -> "paid " + amount;
Payment logged = (Payment) Proxy.newProxyInstance(
        Payment.class.getClassLoader(),
        new Class<?>[]{Payment.class},
        (proxy, method, args) -> {
            System.out.println("  before " + method.getName() + Arrays.toString(args));
            return method.invoke(real, args);                 // call the real object
        });

System.out.println(logged.pay(50) + " / class " + logged.getClass().getName());
```

```text
  before pay[50]
paid 50 / class $Proxy7
```

- A JDK proxy only works with **interfaces**. To proxy a class, Spring uses CGLIB (a subclass generated at run time); Spring Boot proxies by class by default. Consequence: `final` or `private` methods aren't wrapped.
- Calls from inside the object (`this.other()`) don't go through the proxy, so `@Transactional` on an internally called method has no effect. Proxies in Spring are covered in [IoC and DI](/en/posts/ioc-va-dependency-injection).

## 3. Annotations: data attached to code

**Key idea:** an annotation does nothing by itself; it's data that a compiler, tool or framework reads and then decides what to do. The two most important meta-annotations: `@Target` (where it may go) and `@Retention` (how long it survives).

```java
@Retention(RetentionPolicy.RUNTIME)       // readable by reflection at run time
@Target(ElementType.METHOD)               // methods only; anywhere else is a compile error
public @interface Audit {
    String value() default "INFO";        // elements: primitives, String, Class, enums, annotations, or arrays of them
    String[] tags() default {};
}
```

| `@Retention` | In the `.class`? | Visible to reflection? | Used for |
| --- | --- | --- | --- |
| `SOURCE` | no | no | compiler and annotation processors only: `@Override`, `@SuppressWarnings`, Lombok |
| `CLASS` (default when omitted) | yes | **no** | bytecode tools (some null-check annotations, instrumentation tools) |
| `RUNTIME` | yes | yes | frameworks: `@Service`, `@Entity`, `@Test`, `@Transactional` |

Other meta-annotations:

- `@Inherited`: a subclass "sees" an annotation placed on its superclass when queried with `isAnnotationPresent`.
- `@Repeatable(Container.class)`: allows the same annotation several times; read with `getAnnotationsByType`. Real Spring examples: `@PropertySource`, `@ComponentScan`, `@Sql`.
- `@Documented`: the annotation shows up in the Javadoc of the annotated element.

A run on JDK 21:

```text
@Audit       -> @Refl.Audit("WARN")
@ClassOnly   -> null                     // CLASS retention: invisible to reflection
Child@Tagged -> true                     // @Inherited through the superclass
Impl@Tagged  -> false                    // @Inherited does NOT go through interfaces
roles        -> [@Refl.Role("ADMIN"), @Refl.Role("OPS")]
```

:::pitfall[A custom annotation "does nothing": three usual causes]{level=mid}
- **Missing `@Retention(RUNTIME)`**: the default is `CLASS`, reflection returns `null`, the framework acts as if it weren't there. No error is reported.
- **Trusting `@Inherited`** for methods, fields or interfaces: it only applies to annotations on classes, following the superclass chain. An annotation on an interface method doesn't automatically appear on the implementing method under plain reflection.
- **Nobody reads it**: annotations don't run. Something has to process them: an aspect, a `BeanPostProcessor`, a filter, or a compile-time processor.

Spring helps with the second point: `AnnotatedElementUtils`/`MergedAnnotations` also find annotations on interfaces, superclasses and meta-annotations (annotations placed on other annotations). That's how `@RestController` (annotated with `@Controller` and `@ResponseBody`) behaves as both. Your own code using plain reflection won't see these.
:::

## 4. Annotation processors: generating code at compile time

**Key idea:** an annotation processor is a `javac` plugin. It receives the elements (classes, methods, fields) carrying the annotations it registered for, checks them, and writes new files (`.java` or resources) through the `Filer`; `javac` compiles the generated files in the next round. It cannot modify existing classes.

```java
@SupportedAnnotationTypes("demo.apt.GenerateToString")
public class ToStringProcessor extends AbstractProcessor {
    @Override public SourceVersion getSupportedSourceVersion() { return SourceVersion.latestSupported(); }

    @Override
    public boolean process(Set<? extends TypeElement> annotations, RoundEnvironment env) {
        for (Element e : env.getElementsAnnotatedWith(GenerateToString.class)) {
            if (e.getKind() != ElementKind.CLASS) {
                processingEnv.getMessager().printMessage(Diagnostic.Kind.ERROR,
                        "@GenerateToString is only for classes", e);  // compile error on the exact line
                continue;
            }
            writeHelper((TypeElement) e);                              // creates a new file via processingEnv.getFiler()
        }
        return true;
    }
}
```

- **Registration**: a `META-INF/services/javax.annotation.processing.Processor` file containing the processor's class name (the `ServiceLoader` mechanism), or name it explicitly with `-processor`.
- **Output**: Maven writes generated files to `target/generated-sources/annotations` and adds that directory to the source path; IDEs mark it as generated sources. Don't commit generated code.
- **Report errors** with the `Messager`, attached to the right element, not by throwing (an exception makes `javac` print an unreadable stack trace).
- **Rounds**: a processor may be called several times; code generated in one round can carry annotations to process in the next. Don't assume other classes exist in the first round.

:::pitfall[Since JDK 23, processors on the classpath no longer run by themselves]{level=senior}
`javac` used to find and run every processor on the classpath (JDK 21 only prints the warning "A future release of javac may disable annotation processing..."). Since JDK 23, by default it **doesn't run** them unless processors are declared explicitly. Running the same command on JDK 25: the generated class is missing and the build fails with `cannot find symbol`.

The right setup for every version: declare processors in `annotationProcessorPaths` of `maven-compiler-plugin` (or `--processor-path`, or `-proc:full` to keep the old behaviour). Lombok, MapStruct, the Hibernate metamodel generator and the Spring Boot configuration processor all need this when you upgrade the JDK. The Maven configuration is in [Maven and project structure](/en/posts/maven-va-cau-truc-du-an-spring-boot).
:::

::::deep[How Lombok differs from an ordinary annotation processor]
- Standard processors (MapStruct, AutoValue, Immutables) only **add new files**: `BookingMapperImpl.java` sits in `generated-sources`, you can open it and set breakpoints in it.
- Lombok **modifies the syntax tree (AST)** of the very class being compiled to insert getters, builders and constructors. The annotation processing spec doesn't allow that; Lombok manages it by using internal APIs of `javac` (and of the Eclipse compiler). Consequence: whenever the JDK's internals change, Lombok needs a new release; IDEs need a plugin to "simulate" methods that aren't in the source (IntelliJ bundles the Lombok plugin since 2020.3).
- `delombok` turns Lombok code into plain Java when you want to drop Lombok or need to read exactly what is generated.
- With records (Java 16+), the need for Lombok on immutable DTOs is much smaller; Lombok is still handy for JPA entities (which need a mutable class with a no-arg constructor) and builders.
::::

## Exercises

### Exercise 1: a tiny test runner

**Task:** write `MiniRunner.run(Class<?>)` that finds methods annotated with your own `@Test` and `@BeforeEach`, creates **a new instance per test**, runs `@BeforeEach` and then the test, supports `@Test(expected = X.class)`, prints PASS/FAIL and a summary. Try it on a test class with one passing test, one expecting an exception and one failing test.

::::deep[Solution to Exercise 1]
```java
import java.lang.annotation.*;
import java.lang.reflect.*;
import java.util.*;

public class MiniRunner {
    @Retention(RetentionPolicy.RUNTIME) @Target(ElementType.METHOD)
    @interface Test { Class<? extends Throwable> expected() default None.class; }
    @Retention(RetentionPolicy.RUNTIME) @Target(ElementType.METHOD)
    @interface BeforeEach {}
    static final class None extends Throwable {}        // annotation defaults can't be null

    public static void run(Class<?> testClass) throws Exception {
        List<Method> befores = new ArrayList<>(), tests = new ArrayList<>();
        for (Method m : testClass.getDeclaredMethods()) {
            if (m.isAnnotationPresent(BeforeEach.class)) befores.add(m);
            if (m.isAnnotationPresent(Test.class)) tests.add(m);
        }
        tests.sort(Comparator.comparing(Method::getName));     // getDeclaredMethods order isn't fixed
        int passed = 0;
        for (Method t : tests) {
            Object instance = testClass.getDeclaredConstructor().newInstance();   // isolate state between tests
            Class<? extends Throwable> expected = t.getAnnotation(Test.class).expected();
            try {
                for (Method b : befores) { b.setAccessible(true); b.invoke(instance); }
                t.setAccessible(true);
                t.invoke(instance);
                if (expected != None.class) throw new AssertionError("expected " + expected.getSimpleName());
                System.out.println("PASS " + t.getName()); passed++;
            } catch (InvocationTargetException e) {             // the real exception is getCause()
                Throwable cause = e.getCause();
                if (expected.isInstance(cause)) { System.out.println("PASS " + t.getName()); passed++; }
                else System.out.println("FAIL " + t.getName() + ": " + cause);
            } catch (AssertionError e) {
                System.out.println("FAIL " + t.getName() + ": " + e.getMessage());
            }
        }
        System.out.printf("%d/%d passed%n", passed, tests.size());
    }

    static class WalletTest {
        private long balance;
        @BeforeEach void setUp() { balance = 100; }
        @Test void withdrawReducesBalance() {
            balance -= 30;
            if (balance != 70) throw new AssertionError("balance=" + balance);
        }
        @Test(expected = IllegalStateException.class) void overdraftIsRejected() {
            if (balance - 200 < 0) throw new IllegalStateException("overdraft");
        }
        @Test void brokenTest() { if (balance != 0) throw new AssertionError("balance=" + balance); }
        void helper() {}                                     // no @Test: ignored
    }

    public static void main(String[] args) throws Exception { run(WalletTest.class); }
}
```

```text
FAIL brokenTest: java.lang.AssertionError: balance=100
PASS overdraftIsRejected
PASS withdrawReducesBalance
2/3 passed
```

Three things real JUnit also does: a new instance per test (so one test can't dirty another), unwrapping `InvocationTargetException` to get the cause, and not relying on method order. The `expected` element uses a `None` class as its default because annotation elements can't be `null`.
::::

### Exercise 2: a processor that generates `toString`

**Task:** write an annotation `@GenerateToString` (`SOURCE`, classes only) and a processor that generates a class `XxxStrings` with `static String of(Xxx o)` printing the class name and its non-`static` fields. Putting the annotation on an interface must give a compile error on the exact line. Check that the annotation is gone from the `.class`.

::::deep[Solution to Exercise 2]
```java
// proc/src/demo/apt/GenerateToString.java
package demo.apt;
import java.lang.annotation.*;

@Retention(RetentionPolicy.SOURCE)
@Target(ElementType.TYPE)
public @interface GenerateToString {}
```

```java
// proc/src/demo/apt/ToStringProcessor.java
package demo.apt;

import javax.annotation.processing.*;
import javax.lang.model.SourceVersion;
import javax.lang.model.element.*;
import javax.lang.model.util.ElementFilter;
import javax.tools.Diagnostic;
import java.io.*;
import java.util.*;

@SupportedAnnotationTypes("demo.apt.GenerateToString")
public class ToStringProcessor extends AbstractProcessor {
    @Override public SourceVersion getSupportedSourceVersion() { return SourceVersion.latestSupported(); }

    @Override
    public boolean process(Set<? extends TypeElement> annotations, RoundEnvironment env) {
        for (Element e : env.getElementsAnnotatedWith(GenerateToString.class)) {
            if (e.getKind() != ElementKind.CLASS) {
                processingEnv.getMessager().printMessage(Diagnostic.Kind.ERROR,
                        "@GenerateToString is only for classes", e);
                continue;
            }
            TypeElement type = (TypeElement) e;
            String pkg = processingEnv.getElementUtils().getPackageOf(type).getQualifiedName().toString();
            String name = type.getSimpleName() + "Strings";
            List<VariableElement> fields = ElementFilter.fieldsIn(type.getEnclosedElements()).stream()
                    .filter(f -> !f.getModifiers().contains(Modifier.STATIC)).toList();
            StringBuilder body = new StringBuilder("\"" + type.getSimpleName() + "[\"");
            for (int i = 0; i < fields.size(); i++) {
                String f = fields.get(i).getSimpleName().toString();
                body.append(" + \"").append(i == 0 ? "" : ", ").append(f).append("=\" + o.").append(f);
            }
            body.append(" + \"]\"");
            try (Writer w = processingEnv.getFiler().createSourceFile(pkg + "." + name, type).openWriter()) {
                w.write("package " + pkg + ";\n\n");
                w.write("public final class " + name + " {\n");
                w.write("    private " + name + "() {}\n");
                w.write("    public static String of(" + type.getSimpleName() + " o) {\n");
                w.write("        return " + body + ";\n    }\n}\n");
            } catch (IOException ex) {
                processingEnv.getMessager().printMessage(Diagnostic.Kind.ERROR, ex.getMessage(), e);
            }
        }
        return true;
    }
}
```

```java
// app/src/demo/Booking.java
package demo;
import demo.apt.GenerateToString;

@GenerateToString
public class Booking {
    final String code; final int nights;            // package-private so the generated class can read them
    public Booking(String code, int nights) { this.code = code; this.nights = nights; }
    @Override public String toString() { return BookingStrings.of(this); }
    public static void main(String[] args) { System.out.println(new Booking("HAN-042", 3)); }
}
```

```bash
echo "demo.apt.ToStringProcessor" > proc/out/META-INF/services/javax.annotation.processing.Processor
javac -d proc/out proc/src/demo/apt/*.java
javac --processor-path proc/out -cp proc/out -s app/gen -d app/out app/src/demo/Booking.java
java -cp app/out demo.Booking
```

```text
Booking[code=HAN-042, nights=3]
```

The generated file in `app/gen/demo/BookingStrings.java`:

```java
public final class BookingStrings {
    private BookingStrings() {}
    public static String of(Booking o) {
        return "Booking[" + "code=" + o.code + ", nights=" + o.nights + "]";
    }
}
```

Putting `@GenerateToString` on an interface gives `error: @GenerateToString is only for classes` pointing at the declaration line. `javap -v` on `Booking.class` contains no `GenerateToString` at all because the retention is `SOURCE`. Use `--processor-path` (not just `-cp`) so it also runs on JDK 23+.
::::

## Remember

- Tell `getMethods` from `getDeclaredMethods`, and know why `setAccessible` fails on JDK classes.
- Explain where reflection is slow and how frameworks reduce that cost.
- Know that JDK proxies need interfaces, CGLIB works with classes, and why internal calls skip the proxy.
- Pick the right `@Retention`, and know the limits of `@Inherited`.
- Write a minimal annotation processor and configure it to run on JDK 23+.

## Interview questions

:::interview[What is reflection? Which frameworks use it, and for what?]{level=mid}
**Reflection is the API that lets a program inspect and manipulate its own structure at run time: list fields, methods and constructors, read annotations, create objects and call methods known only by name.**

Spring uses it to scan `@Component`, create beans through constructors, inject fields/setters and build AOP proxies. Hibernate reads `@Entity` and sets fields when loading rows. Jackson reads getters/fields to map JSON. JUnit finds `@Test`. All of them need to work with classes written after the framework was compiled.
:::

:::interview[What are the downsides of reflection? When shouldn't you use it?]{level=mid}
**Slower than direct calls on hot paths, no compile-time type checking, broken encapsulation with `setAccessible`, errors only at run time, and friction with the module system and native image.**

Don't use it in business logic or hot loops; use interfaces, sealed types + `switch`, or a map from key to lambda. If you must, look things up once and cache the `Method`/`MethodHandle`, and keep it in one place at the edge of the system.
:::

:::interview[Why does `setAccessible(true)` on a `String` field throw `InaccessibleObjectException`?]{level=senior}
**Because since JDK 16–17 the JDK's internal packages are strongly encapsulated: the `java.base` module doesn't `open` `java.lang` to your code.**

`setAccessible` only gets past `private` when the class's module opens the package to the caller; classpath code (the unnamed module) can still reflect into itself freely. Old libraries that reflect into the JDK break on upgrades; the right fix is upgrading them, with `--add-opens` only as a stopgap.
:::

:::interview[What values does `@Retention` have? A custom annotation isn't picked up by Spring: what do you check?]{level=mid}
**`SOURCE` (compiler only), `CLASS` (in the `.class` but invisible to reflection, the default), `RUNTIME` (visible to reflection).**

If it has no effect: is there `@Retention(RUNTIME)`; is `@Target` right for where you put it; does anything read it (an aspect, a `BeanPostProcessor`, an interceptor); does the call go through the proxy (internal calls skip aspects); if it's on an interface and the reading code uses plain reflection, it won't see it and should use `AnnotatedElementUtils`.
:::

:::interview[How does `@Inherited` work? Does a class "inherit" an annotation from an interface it implements?]{level=senior}
**`@Inherited` only makes an annotation on a class visible on its subclasses through `getAnnotation`/`isAnnotationPresent`; it doesn't apply to interfaces, methods or fields.**

Experiment: `@Tagged` (with `@Inherited`) on a superclass → subclass `true`; on an interface → implementing class `false`. Spring compensates with `MergedAnnotations` using a search strategy over the whole type hierarchy, so `@Transactional` on an interface is often still found, but the Spring docs recommend annotating the concrete class.
:::

:::interview[How do JDK dynamic proxies differ from CGLIB proxies? How does it affect `@Transactional`?]{level=senior}
**A JDK proxy is a generated class implementing interfaces and can only wrap interface methods; CGLIB generates a subclass of the real class, so it wraps non-`final` public methods. Spring Boot proxies by class by default.**

Consequences for `@Transactional`, `@Cacheable`, `@Async`: `final`, `private` and `static` methods aren't wrapped; `this.method()` inside the same bean skips the proxy so the annotation is ignored; injecting by concrete class fails when the proxy is a JDK proxy. Fix: move the method to another bean, or inject the bean through its proxy.
:::

:::interview[What is an annotation processor? How does it differ from reflection?]{level=mid}
**A `javac` plugin that runs at compile time, reads annotations (usually `SOURCE`) and generates new files that `javac` compiles next; reflection reads `RUNTIME` annotations while the program runs.**

Processors catch errors early (compile errors on the exact line), generate readable code and cost nothing at startup: MapStruct, Dagger, the Hibernate metamodel, Spring Boot configuration metadata. Limits: they can't modify existing classes, only add files; on JDK 23+ they must be declared explicitly (`annotationProcessorPaths`).
:::

:::interview[How does Lombok work? Why do JDK upgrades so often break it?]{level=senior}
**Lombok is an annotation processor that doesn't just add files: it modifies the syntax tree of the class being compiled through javac's internal APIs, which the processor spec doesn't allow.**

Because it depends on compiler internals, each new JDK can break older Lombok versions (errors like `NoSuchFieldError` in `com.sun.tools.javac`), so Lombok must be upgraded with the JDK and declared in `annotationProcessorPaths`. IDEs need a plugin to understand methods that aren't in the source. To move away from Lombok: `delombok`, or replace DTOs with records.
:::

## Useful phrases for interviews

- "Frameworks **look up metadata once at startup and cache it**; the lookup is more expensive than the invoke."
- "Without **RUNTIME retention**, reflection simply returns null, and nothing warns you."
- "**@Inherited only follows the superclass chain**; it doesn't work through interfaces."
- "A JDK proxy needs an **interface**; Spring uses **CGLIB subclasses** for classes, so final methods aren't advised."
- "**Self-invocation bypasses the proxy**, which is why the transactional annotation was ignored."
- "I prefer **compile-time code generation** like MapStruct: errors at build time and code I can debug."
- "Since JDK 23, annotation processors must be **declared explicitly** in the compiler configuration."
- "Lombok **rewrites the AST** through javac internals, so I upgrade it together with the JDK."

---

Self-compiled notes from official documentation and hands-on practice.
