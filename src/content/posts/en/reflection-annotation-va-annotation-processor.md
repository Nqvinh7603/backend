---
title: "Reflection, annotations and annotation processors: how Java frameworks read your code"
description: "The reflection API and its cost, setAccessible's limits since JDK 17, dynamic proxies, @Retention and @Inherited, annotation processors that generate code at compile time, how Lombok differs from MapStruct, and choosing run time or compile time."
date: 2026-11-19
area: java-core
level: senior
kind: concept
series: backend-advanced
tags: [reflection, annotation, annotation-processor, dynamic-proxy, lombok]
---

Spring finds `@Service`, Hibernate reads `@Entity`, Lombok generates getters: all of it rests on reading code at run time (reflection) or at compile time (annotation processing). This post has you write both and answer "why does my annotation do nothing". It helps to know [how classes are loaded](/en/posts/jvm-vung-nho-va-classloader) first.

:::summary
- Reflection starts from the `Class` object: read, write and call fields and methods at run time.
- `setAccessible(true)` gets past `private`, but since JDK 17 it can't reach inside the JDK.
- Reflection is slow on hot paths; frameworks look things up once and cache.
- Annotations are just data; reflection only sees `@Retention(RUNTIME)`.
- A processor runs inside `javac` and **generates new files**; it can't modify existing classes (except Lombok).
- Trap #1: `@Inherited` only follows the **superclass**.

**Picture it:** an annotation is a sticky note on the code: reflection reads it at run time, a processor reads it while the book is printed and adds appendix pages.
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

**Key idea:** from `Class` you get `Field`, `Method`, `Constructor` and use them without knowing the type at compile time.

```java
Class<?> type = Class.forName("com.acme.booking.Booking");    // or Booking.class, obj.getClass()
Object booking = type.getDeclaredConstructor(String.class).newInstance("HAN-042");

Method confirm = type.getMethod("confirm", int.class);       // public methods only, inherited included
Object result = confirm.invoke(booking, 3);

Field status = type.getDeclaredField("status");              // any field declared in this class
status.setAccessible(true);                                  // get past private
status.set(booking, "CANCELLED");
```

| API | Returns |
| --- | --- |
| `getMethods()` / `getFields()` | **public**, inherited included |
| `getDeclaredMethods()` / `getDeclaredFields()` | `private` too, but only from **the class itself** |

- Exceptions from the invoked method are wrapped in `InvocationTargetException`; the real one is `getCause()`.
- `getDeclaredMethods()` has no guaranteed order.

:::pitfall[`setAccessible(true)` no longer opens everything]{level=senior}
Since JDK 17, `String.class.getDeclaredField("value").setAccessible(true)` throws `InaccessibleObjectException`. Old libraries relying on this trick break on JDK upgrades.

Fix: upgrade the library; `--add-opens java.base/java.lang=ALL-UNNAMED` only as a stopgap.
:::

::::deep[Read more: reflection API details]
- A class with only a `private` field reports 9 public methods (from `Object`) and 0 declared methods.
- `Class.newInstance()` is deprecated since JDK 9 because it sneakily rethrows the constructor's checked exceptions; use `getDeclaredConstructor().newInstance()`.
- Without `setAccessible`, reading another class's `private` field throws `IllegalAccessException: class A cannot access a member of class Account with modifiers "private"`.
- JDK 16 turned on strong encapsulation; JDK 17 removed the `--illegal-access` flag. Some old Lombok, Mockito and serializer versions broke because of it.
- In your own modules, a package must be `opens` for frameworks to reflect into it.
::::

## 2. The cost of reflection

**Key idea:** slow on a hot path, but fast enough if you look things up once at startup and cache.

| Call style (JDK 21, rough) | ns/call |
| --- | --- |
| Direct `acc.withdraw(1)` | ~0.02 (the JIT nearly removes it) |
| `Method.invoke` (cached `Method`) | ~3.5 |
| `MethodHandle.invokeExact` | ~1.5 |

It's slower because the JIT struggles to inline, arguments get boxed, and every call runs access checks. The expensive part is the **lookup** (`getMethod`, scanning annotations), so Spring scans once at startup.

:::tradeoff[Reflection at run time or code generation at compile time]{level=senior}
| | Run-time reflection | Compile-time generation |
| --- | --- | --- |
| Examples | Spring, Hibernate, Jackson | MapStruct, Dagger, Micronaut |
| Gain | Flexible, works with dynamically loaded classes | Errors at build time, debuggable, fast startup, native image |
| Cost | Slower startup, errors only at run time | Extra build step, less flexible |

If you see `getDeclaredField` in a service, look for a static alternative: an interface, a `switch` over a sealed type, a key → lambda map.
:::

::::deep[Read more: measurement, JEP 416, hidden costs]
- Run-time reflection also needs extra configuration for GraalVM native image; code generation needs the IDE set up for the processor. Immutables is in the code-generation camp too.
- Arguments go through an `Object[]`; both access and type checks run on each call.
- The numbers above come from 50 million calls, third round, only to show orders of magnitude; serious numbers need JMH.
- Since JDK 18 (JEP 416), core reflection is reimplemented on top of method handles.
::::

## 3. Dynamic proxies: a stand-in in front of the real object

**Key idea:** `Proxy` creates at run time a class implementing an interface, and every call lands in an `InvocationHandler`: the base of transactions, caching, retries.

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

| | JDK proxy | CGLIB |
| --- | --- | --- |
| Can proxy | Interfaces only | Classes (subclass generated at run time); Spring Boot's default |
| Can't wrap | Methods outside the interface | `final`, `private` methods |

`this.other()` skips the proxy, so `@Transactional` on an internally called method has no effect ([IoC and DI](/en/posts/ioc-va-dependency-injection)).

## 4. Annotations: data attached to code

**Key idea:** an annotation does nothing by itself; `@Target` says where it goes, `@Retention` how long it lives.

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
| `SOURCE` | no | no | `@Override`, Lombok |
| `CLASS` (default) | yes | **no** | bytecode tools |
| `RUNTIME` | yes | yes | `@Service`, `@Entity`, `@Test` |

| Meta-annotation | Effect |
| --- | --- |
| `@Inherited` | A subclass sees its superclass's annotation |
| `@Repeatable(Container.class)` | Use it several times, read with `getAnnotationsByType` |
| `@Documented` | Shows up in Javadoc |

```text
@Audit       -> @Refl.Audit("WARN")
@ClassOnly   -> null                     // CLASS retention: invisible to reflection
Child@Tagged -> true                     // @Inherited through the superclass
Impl@Tagged  -> false                    // @Inherited does NOT go through interfaces
roles        -> [@Refl.Role("ADMIN"), @Refl.Role("OPS")]
```

:::pitfall[A custom annotation "does nothing": three usual causes]{level=mid}
- **Missing `@Retention(RUNTIME)`**: the default is `CLASS`, reflection returns `null`, no error.
- **Trusting `@Inherited`** for methods, fields or interfaces.
- **Nobody reads it**: you need an aspect, a `BeanPostProcessor`, a filter or a processor.
:::

::::deep[Read more: Spring finds annotations that plain reflection misses]
`AnnotatedElementUtils` / `MergedAnnotations` also find annotations on interfaces, superclasses and meta-annotations (annotations on other annotations). That's how `@RestController` (carrying `@Controller` and `@ResponseBody`) behaves as both. Plain reflection in your own code won't see these: an annotation on an interface method doesn't appear on the implementing method.

- `CLASS` retention is used by some null-check annotations and instrumentation tools; `SOURCE` also covers `@SuppressWarnings`; `RUNTIME` also covers `@Transactional`.
- `@Repeatable` in Spring: `@PropertySource`, `@ComponentScan`, `@Sql`. `@Inherited` works when queried with `isAnnotationPresent`.
- The output above is from a run on JDK 21.
::::

## 5. Annotation processors: generating code at compile time

**Key idea:** a processor is a `javac` plugin: it reads annotations, checks them, writes new files through the `Filer`, and can't modify existing classes.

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

| Task | How |
| --- | --- |
| Register | `META-INF/services/javax.annotation.processing.Processor`, or `-processor` |
| Output | `target/generated-sources/annotations`; don't commit it |
| Report errors | `Messager` attached to the element, not exceptions |
| Rounds | Generated files compile in the next round; don't assume other classes exist in round one |

:::pitfall[Since JDK 23, processors on the classpath no longer run by themselves]{level=senior}
Without an explicit declaration, the generated class is missing and the build fails with `cannot find symbol`.

Fix: declare processors in `annotationProcessorPaths` of `maven-compiler-plugin` (or `--processor-path`, `-proc:full`). Lombok, MapStruct and the Hibernate metamodel generator all need it.
:::

::::deep[Read more: processor details and JDK 21]
- Registration via `META-INF/services` is the `ServiceLoader` mechanism. Maven adds the generated-sources directory to the source path itself.
- The Spring Boot configuration processor also needs declaring when you upgrade the JDK.
- Throwing from a processor makes `javac` print an unreadable stack trace; the `Messager` points at the exact line.
- JDK 21 still runs classpath processors, only printing "A future release of javac may disable annotation processing...". The same command on JDK 25 generates nothing.
- IDEs mark the generated-sources directory separately.
::::
::::deep[How Lombok differs from an ordinary annotation processor]
- Standard processors (MapStruct, AutoValue, Immutables) only **add new files**: `BookingMapperImpl.java` sits in `generated-sources`, you can open it and set breakpoints in it.
- Lombok **modifies the syntax tree (AST)** of the very class being compiled to insert getters, builders and constructors. The annotation processing spec doesn't allow that; Lombok manages it by using internal APIs of `javac` (and of the Eclipse compiler). Consequence: whenever the JDK's internals change, Lombok needs a new release; IDEs need a plugin to "simulate" methods that aren't in the source (IntelliJ bundles the Lombok plugin since 2020.3).
- `delombok` turns Lombok code into plain Java when you want to drop Lombok or need to read exactly what is generated.
- With records (Java 16+), the need for Lombok on immutable DTOs is much smaller; Lombok is still handy for JPA entities (which need a mutable class with a no-arg constructor) and builders.
::::

## Exercises

### Exercise 1: a tiny test runner

**Task:** write `MiniRunner.run(Class<?>)`: find methods with your own `@Test`, `@BeforeEach`, **a new instance per test**, support `@Test(expected = X.class)`, print PASS/FAIL. Try one passing test, one expecting an exception, one failing.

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

**Task:** write `@GenerateToString` (`SOURCE`, classes only) and a processor generating `XxxStrings.of(Xxx o)` that prints the class name and non-`static` fields. On an interface it must give a compile error on the exact line; the annotation must be gone from the `.class`.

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

- [ ] `getMethods`: public + inherited; `getDeclaredMethods`: private too, this class only.
- [ ] JDK 17+: `setAccessible` can't reach into the JDK; `--add-opens` as a stopgap.
- [ ] Reflection's cost is in the lookup: look up once, cache.
- [ ] JDK proxy for interfaces, CGLIB for classes; `this.method()` skips the proxy.
- [ ] Annotations read by frameworks need `RUNTIME`; `@Inherited` only follows the superclass.
- [ ] JDK 23+: declare processors in `annotationProcessorPaths`.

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
