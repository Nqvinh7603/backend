---
title: "Reflection, annotation và annotation processor: framework Java đọc code của bạn thế nào"
description: "Reflection API và cái giá của nó, giới hạn của setAccessible từ JDK 17, dynamic proxy, @Retention và @Inherited, annotation processor sinh code lúc biên dịch, Lombok khác MapStruct ở đâu, chọn runtime hay compile-time."
date: 2026-11-19
area: java-core
level: senior
kind: concept
series: backend-advanced
tags: [reflection, annotation, annotation-processor, dynamic-proxy, lombok]
---

Spring tìm `@Service`, Hibernate đọc `@Entity`, Lombok sinh getter: tất cả dựa trên đọc code lúc chạy (reflection) hoặc lúc biên dịch (annotation processing). Bài này giúp bạn tự viết cả hai và trả lời được "vì sao annotation của tôi không chạy". Nên đọc trước [class được nạp thế nào](/posts/jvm-vung-nho-va-classloader).

:::summary
- Reflection đi từ object `Class`: đọc, ghi, gọi field và method lúc chạy.
- `setAccessible(true)` vượt `private`, nhưng từ JDK 17 không vào được bên trong JDK.
- Reflection chậm ở hot path; framework tra một lần rồi cache.
- Annotation chỉ là dữ liệu; reflection chỉ thấy `@Retention(RUNTIME)`.
- Processor chạy trong `javac`, **sinh file mới**, không sửa class có sẵn (trừ Lombok).
- Bẫy số 1: `@Inherited` chỉ đi theo **class cha**.

**Hình dung:** annotation là giấy note dán lên code: reflection đọc lúc chạy, processor đọc lúc in sách và in thêm phụ lục.
:::

**Sơ đồ tóm tắt:**

```mermaid
flowchart LR
  SRC["Code + @Annotation"] --> JAVAC["javac"]
  JAVAC --> APT["Annotation processor: đọc SOURCE/CLASS, sinh file .java mới"]
  APT --> JAVAC
  JAVAC --> CLS[".class: giữ CLASS, RUNTIME"]
  CLS --> RUN["JVM chạy"]
  RUN --> REFL["Reflection: chỉ thấy RUNTIME"]
  REFL --> FW["Spring, JPA, Jackson, JUnit"]
  REFL --> PROXY["Dynamic proxy / CGLIB: AOP"]
```

::::sheet
### Reflection là gì
Mọi class đã nạp có một object **`Class`**. Từ nó lấy `Field`, `Method`, `Constructor` rồi đọc, ghi, gọi **lúc chạy** mà không cần biết kiểu lúc biên dịch.

```java
Class<?> type = Class.forName("com.acme.Booking");
Object b = type.getDeclaredConstructor(String.class)
               .newInstance("HAN-042");
Method confirm = type.getMethod("confirm", int.class);
confirm.invoke(b, 3);
Field status = type.getDeclaredField("status");
status.setAccessible(true);   // vượt private
```

### Chi phí của reflection
Chậm hơn gọi thẳng vì **JIT khó inline**, có boxing và kiểm tra mỗi lần gọi. Thứ đắt nhất là **tra cứu**, nên framework tra một lần rồi cache.

| Cách gọi | ns/lần |
| --- | --- |
| Gọi thẳng | ~0,02 |
| `Method.invoke` đã cache | ~3,5 |
| `MethodHandle.invokeExact` | ~1,5 |

### Dynamic proxy và AOP
`Proxy` tạo lúc chạy một class implement interface, mọi lời gọi đổ về **`InvocationHandler`**. Đây là nền của transaction, cache, retry quanh method.

- JDK proxy chỉ cho interface; class thì CGLIB sinh lớp con
- Method `final`, `private` không bị bọc
- Gọi `this.other()` nội bộ không đi qua proxy
- Nên `@Transactional` trên method gọi nội bộ vô tác dụng

### Annotation và Retention
Annotation **chỉ là dữ liệu**, tự nó không làm gì. **`@Retention`** quyết định nó sống tới đâu, và ai đọc được.

| Retention | Reflection thấy? | Ví dụ |
| --- | --- | --- |
| `SOURCE` | không | `@Override`, Lombok |
| `CLASS` (mặc định) | không | công cụ đọc bytecode |
| `RUNTIME` | có | `@Service`, `@Entity`, `@Test` |

### Annotation processor
Plugin của **`javac`**: đọc annotation lúc biên dịch, kiểm tra và **sinh file mới**; không sửa được class đang có. Lombok sửa được nhờ API nội bộ của javac.

```mermaid
flowchart TD
  S["Code + @Annotation"] --> J["javac"]
  J --> P["Processor: sinh file .java mới"]
  P --> J
  J --> C[".class: giữ CLASS, RUNTIME"]
  C --> R["Reflection lúc chạy: chỉ RUNTIME"]
```

### Ghi nhớ
- `getMethods()`: public kể cả kế thừa; `getDeclared...`: cả private.
- Lỗi thật nằm trong `InvocationTargetException.getCause()`.
- Từ JDK 17, `setAccessible` không mở được bên trong JDK.
- Từ JDK 23, processor trên classpath không tự chạy.
### Điểm phỏng vấn
- Spring đọc `@Service` thế nào? → Reflection trên annotation có `@Retention(RUNTIME)`.
- Vì sao `@Transactional` gọi nội bộ không chạy? → `this.method()` không đi qua proxy.
- Reflection hay sinh code? → Sinh code: lỗi lúc build, khởi động nhanh.
### Lỗi thường gặp
- Quên `@Retention(RUNTIME)`: reflection trả `null`, không lỗi nào báo.
- Tin `@Inherited` cho method, field hoặc interface.
- Dùng `getDeclaredField` trong business code thay vì cách tĩnh.
::::

## 1. Reflection: đọc và gọi code lúc chạy

**Ý chính:** từ `Class` lấy `Field`, `Method`, `Constructor` rồi dùng mà không cần biết kiểu lúc biên dịch.

```java
Class<?> type = Class.forName("com.acme.booking.Booking");    // hoặc Booking.class, obj.getClass()
Object booking = type.getDeclaredConstructor(String.class).newInstance("HAN-042");

Method confirm = type.getMethod("confirm", int.class);       // chỉ method public, kể cả kế thừa
Object result = confirm.invoke(booking, 3);

Field status = type.getDeclaredField("status");              // mọi field khai báo trong class này
status.setAccessible(true);                                  // vượt private
status.set(booking, "CANCELLED");
```

| API | Lấy gì |
| --- | --- |
| `getMethods()` / `getFields()` | **public**, kể cả kế thừa |
| `getDeclaredMethods()` / `getDeclaredFields()` | Cả `private`, chỉ của **chính class** |

- Exception của method được gọi bị bọc trong `InvocationTargetException`; lỗi thật ở `getCause()`.
- `getDeclaredMethods()` không đảm bảo thứ tự.

:::pitfall[`setAccessible(true)` không còn mở được mọi thứ]{level=senior}
Từ JDK 17, `String.class.getDeclaredField("value").setAccessible(true)` ném `InaccessibleObjectException`. Thư viện cũ dùng mẹo này hỏng khi nâng JDK.

Chữa: nâng thư viện; tạm thời `--add-opens java.base/java.lang=ALL-UNNAMED`.
:::

::::deep[Đọc thêm: chi tiết API reflection]
- Một class chỉ có field `private` cho ra 9 method public (của `Object`) và 0 declared method.
- `Class.newInstance()` deprecated từ JDK 9 vì nó ném lén checked exception của constructor; dùng `getDeclaredConstructor().newInstance()`.
- Không có `setAccessible`, đọc field `private` của class khác ném `IllegalAccessException: class A cannot access a member of class Account with modifiers "private"`.
- JDK 16 bật strong encapsulation; JDK 17 bỏ hẳn cờ `--illegal-access`. Một số bản Lombok, Mockito, serializer cũ hỏng vì vậy.
- Trong module của bạn, package phải được `opens` thì framework mới reflect vào được.
::::

## 2. Chi phí của reflection

**Ý chính:** chậm ở hot path, nhưng đủ nhanh nếu tra một lần lúc khởi động rồi cache.

| Cách gọi (JDK 21, đo thô) | ns/lần |
| --- | --- |
| Gọi thẳng `acc.withdraw(1)` | ~0,02 (JIT gần như xoá hẳn) |
| `Method.invoke` (đã cache `Method`) | ~3,5 |
| `MethodHandle.invokeExact` | ~1,5 |

Chậm vì JIT khó inline, tham số bị boxing, mỗi lần gọi đều kiểm tra quyền. Đắt nhất là **tra cứu** (`getMethod`, quét annotation), nên Spring quét một lần lúc khởi động.

:::tradeoff[Reflection lúc chạy hay sinh code lúc biên dịch]{level=senior}
| | Reflection lúc chạy | Sinh code lúc biên dịch |
| --- | --- | --- |
| Ví dụ | Spring, Hibernate, Jackson | MapStruct, Dagger, Micronaut |
| Được | Linh hoạt, đọc được class nạp động | Lỗi lộ lúc build, debug được, khởi động nhanh, native image |
| Mất | Khởi động chậm, lỗi lộ lúc chạy | Thêm bước build, kém linh hoạt |

Thấy `getDeclaredField` trong service thì tìm cách tĩnh: interface, `switch` trên sealed type, map key → lambda.
:::

::::deep[Đọc thêm: cách đo, JEP 416, chi phí ẩn]
- Reflection lúc chạy còn cần khai báo thêm cho GraalVM native image; sinh code thì IDE phải cấu hình đúng processor. Immutables cũng thuộc nhóm sinh code.
- Tham số đi qua mảng `Object[]`, kiểm tra cả quyền lẫn kiểu ở mỗi lần gọi.
- Số trên đo 50 triệu lần gọi, lấy vòng thứ ba, chỉ để thấy bậc độ lớn; số liệu nghiêm túc phải dùng JMH.
- Từ JDK 18 (JEP 416), reflection lõi được viết lại trên method handle.
::::

## 3. Dynamic proxy: object giả đứng trước object thật

**Ý chính:** `Proxy` sinh lúc chạy một class implement interface, mọi lời gọi đổ về `InvocationHandler`: nền của transaction, cache, retry.

```java
interface Payment { String pay(int amount); }

Payment real = amount -> "paid " + amount;
Payment logged = (Payment) Proxy.newProxyInstance(
        Payment.class.getClassLoader(),
        new Class<?>[]{Payment.class},
        (proxy, method, args) -> {
            System.out.println("  before " + method.getName() + Arrays.toString(args));
            return method.invoke(real, args);                 // gọi object thật
        });

System.out.println(logged.pay(50) + " / class " + logged.getClass().getName());
```

```text
  before pay[50]
paid 50 / class $Proxy7
```

| | JDK proxy | CGLIB |
| --- | --- | --- |
| Proxy được | Chỉ interface | Class (sinh lớp con lúc chạy); Spring Boot dùng mặc định |
| Không bọc được | Method ngoài interface | Method `final`, `private` |

`this.other()` không đi qua proxy, nên `@Transactional` trên method gọi nội bộ vô tác dụng ([IoC và DI](/posts/ioc-va-dependency-injection)).

## 4. Annotation: dữ liệu gắn vào code

**Ý chính:** annotation tự nó không làm gì; `@Target` là đặt ở đâu, `@Retention` là sống tới đâu.

```java
@Retention(RetentionPolicy.RUNTIME)       // reflection đọc được lúc chạy
@Target(ElementType.METHOD)               // chỉ đặt trên method; đặt chỗ khác là lỗi biên dịch
public @interface Audit {
    String value() default "INFO";        // phần tử: primitive, String, Class, enum, annotation, hoặc mảng của chúng
    String[] tags() default {};
}
```

| `@Retention` | Có trong `.class`? | Reflection thấy? | Dùng cho |
| --- | --- | --- | --- |
| `SOURCE` | không | không | `@Override`, Lombok |
| `CLASS` (mặc định) | có | **không** | công cụ đọc bytecode |
| `RUNTIME` | có | có | `@Service`, `@Entity`, `@Test` |

| Meta-annotation | Tác dụng |
| --- | --- |
| `@Inherited` | Lớp con thấy annotation của lớp cha |
| `@Repeatable(Container.class)` | Đặt nhiều lần, đọc bằng `getAnnotationsByType` |
| `@Documented` | Hiện trong Javadoc |

```text
@Audit       -> @Refl.Audit("WARN")
@ClassOnly   -> null                     // retention CLASS: reflection không thấy
Child@Tagged -> true                     // @Inherited qua lớp cha
Impl@Tagged  -> false                    // @Inherited KHÔNG đi qua interface
roles        -> [@Refl.Role("ADMIN"), @Refl.Role("OPS")]
```

:::pitfall[Annotation tự viết "không có tác dụng": ba nguyên nhân hay gặp]{level=mid}
- **Quên `@Retention(RUNTIME)`**: mặc định `CLASS`, reflection trả `null`, không lỗi nào báo.
- **Tin `@Inherited`** cho method, field, interface.
- **Không ai đọc nó**: cần aspect, `BeanPostProcessor`, filter hoặc processor.
:::

::::deep[Đọc thêm: Spring tìm annotation sâu hơn reflection thuần]
`AnnotatedElementUtils` / `MergedAnnotations` tìm cả annotation trên interface, lớp cha và meta-annotation (annotation đặt trên annotation khác). Nhờ đó `@RestController` (mang `@Controller` và `@ResponseBody`) hoạt động như cả hai. Code tự viết bằng reflection thuần không thấy những thứ này: annotation trên method của interface không tự hiện ở method implement.

- Retention `CLASS` dùng cho một số annotation null-check, công cụ instrument bytecode; `SOURCE` còn có `@SuppressWarnings`; `RUNTIME` còn có `@Transactional`.
- Ví dụ `@Repeatable` trong Spring: `@PropertySource`, `@ComponentScan`, `@Sql`. `@Inherited` hoạt động khi tra bằng `isAnnotationPresent`.
- Kết quả trong khung trên chạy trên JDK 21.
::::

## 5. Annotation processor: sinh code lúc biên dịch

**Ý chính:** processor là plugin của `javac`: đọc annotation, kiểm tra, sinh file mới qua `Filer`, không sửa class đã có.

```java
@SupportedAnnotationTypes("demo.apt.GenerateToString")
public class ToStringProcessor extends AbstractProcessor {
    @Override public SourceVersion getSupportedSourceVersion() { return SourceVersion.latestSupported(); }

    @Override
    public boolean process(Set<? extends TypeElement> annotations, RoundEnvironment env) {
        for (Element e : env.getElementsAnnotatedWith(GenerateToString.class)) {
            if (e.getKind() != ElementKind.CLASS) {
                processingEnv.getMessager().printMessage(Diagnostic.Kind.ERROR,
                        "@GenerateToString chỉ dùng cho class", e);    // lỗi biên dịch chỉ đúng dòng
                continue;
            }
            writeHelper((TypeElement) e);                              // tạo file mới bằng processingEnv.getFiler()
        }
        return true;
    }
}
```

| Việc | Cách làm |
| --- | --- |
| Đăng ký | `META-INF/services/javax.annotation.processing.Processor`, hoặc `-processor` |
| Đầu ra | `target/generated-sources/annotations`; đừng commit |
| Báo lỗi | `Messager` gắn vào phần tử, không ném exception |
| Rounds | File sinh ra được biên dịch ở vòng sau; đừng giả định class khác đã có ở vòng đầu |

:::pitfall[Từ JDK 23, processor nằm trên classpath không còn tự chạy]{level=senior}
Không khai báo rõ thì class sinh ra không có, build lỗi `cannot find symbol`.

Chữa: khai báo trong `annotationProcessorPaths` của `maven-compiler-plugin` (hoặc `--processor-path`, `-proc:full`). Lombok, MapStruct, Hibernate metamodel đều cần.
:::

::::deep[Đọc thêm: chi tiết processor và JDK 21]
- Đăng ký qua `META-INF/services` là cơ chế `ServiceLoader`. Maven tự thêm thư mục generated sources vào source path.
- Spring Boot configuration processor cũng cần khai báo khi nâng JDK.
- Ném exception trong processor làm `javac` in stack trace khó đọc; `Messager` cho lỗi chỉ đúng dòng.
- JDK 21 vẫn tự chạy processor trên classpath, chỉ in cảnh báo "A future release of javac may disable annotation processing...". Cùng lệnh trên JDK 25 thì không sinh class.
- IDE đánh dấu thư mục generated sources riêng.
::::

::::deep[Lombok khác annotation processor thông thường ở đâu]
- Processor chuẩn (MapStruct, AutoValue, Immutables) chỉ **thêm file mới**: `BookingMapperImpl.java` nằm trong `generated-sources`, mở ra đọc được, đặt breakpoint được.
- Lombok **sửa cây cú pháp (AST)** của chính class bạn đang biên dịch để chèn getter, builder, constructor. Đặc tả annotation processing không cho làm vậy; Lombok làm được bằng cách dùng API nội bộ của `javac` (và của trình biên dịch Eclipse). Hệ quả: mỗi lần JDK đổi nội bộ, Lombok phải ra bản mới; IDE cần plugin để "giả lập" những method không có trong source (IntelliJ đóng gói sẵn plugin Lombok từ 2020.3).
- `delombok` chuyển code Lombok thành code Java thường khi muốn bỏ Lombok hoặc cần đọc chính xác code được sinh.
- Với record (Java 16+), nhu cầu dùng Lombok cho DTO bất biến giảm nhiều; Lombok vẫn tiện cho entity JPA (cần class mutable có constructor rỗng) và builder.
::::

## Bài tập

### Bài 1: test runner tí hon

**Đề:** viết `MiniRunner.run(Class<?>)`: tìm method có `@Test`, `@BeforeEach` (tự định nghĩa), **instance mới cho mỗi test**, hỗ trợ `@Test(expected = X.class)`, in PASS/FAIL. Thử với một test đúng, một test kỳ vọng exception, một test sai.

::::deep[Lời giải Bài 1]
```java
import java.lang.annotation.*;
import java.lang.reflect.*;
import java.util.*;

public class MiniRunner {
    @Retention(RetentionPolicy.RUNTIME) @Target(ElementType.METHOD)
    @interface Test { Class<? extends Throwable> expected() default None.class; }
    @Retention(RetentionPolicy.RUNTIME) @Target(ElementType.METHOD)
    @interface BeforeEach {}
    static final class None extends Throwable {}        // giá trị mặc định không được là null

    public static void run(Class<?> testClass) throws Exception {
        List<Method> befores = new ArrayList<>(), tests = new ArrayList<>();
        for (Method m : testClass.getDeclaredMethods()) {
            if (m.isAnnotationPresent(BeforeEach.class)) befores.add(m);
            if (m.isAnnotationPresent(Test.class)) tests.add(m);
        }
        tests.sort(Comparator.comparing(Method::getName));     // thứ tự của getDeclaredMethods không cố định
        int passed = 0;
        for (Method t : tests) {
            Object instance = testClass.getDeclaredConstructor().newInstance();   // cô lập trạng thái giữa các test
            Class<? extends Throwable> expected = t.getAnnotation(Test.class).expected();
            try {
                for (Method b : befores) { b.setAccessible(true); b.invoke(instance); }
                t.setAccessible(true);
                t.invoke(instance);
                if (expected != None.class) throw new AssertionError("expected " + expected.getSimpleName());
                System.out.println("PASS " + t.getName()); passed++;
            } catch (InvocationTargetException e) {             // exception thật nằm trong getCause()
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
        void helper() {}                                     // không có @Test: bị bỏ qua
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

Ba điểm JUnit thật cũng làm: instance mới cho mỗi test (không để test này làm bẩn test kia), mở `InvocationTargetException` lấy nguyên nhân, và không dựa vào thứ tự method. Annotation `expected` dùng lớp `None` làm giá trị mặc định vì phần tử annotation không nhận `null`.
::::

### Bài 2: processor sinh `toString`

**Đề:** viết `@GenerateToString` (`SOURCE`, chỉ trên class) và processor sinh `XxxStrings.of(Xxx o)` in tên class và field không `static`. Đặt lên interface phải ra lỗi biên dịch đúng dòng; annotation không còn trong `.class`.

::::deep[Lời giải Bài 2]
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
                        "@GenerateToString chỉ dùng cho class", e);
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
    final String code; final int nights;            // package-private để class sinh ra đọc được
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

File sinh ra trong `app/gen/demo/BookingStrings.java`:

```java
public final class BookingStrings {
    private BookingStrings() {}
    public static String of(Booking o) {
        return "Booking[" + "code=" + o.code + ", nights=" + o.nights + "]";
    }
}
```

Đặt `@GenerateToString` lên một interface: `error: @GenerateToString chỉ dùng cho class` chỉ đúng dòng khai báo. `javap -v` trên `Booking.class` không còn chữ `GenerateToString` nào vì retention là `SOURCE`. Dùng `--processor-path` (không chỉ `-cp`) để chạy được cả trên JDK 23+.
::::

## Ghi nhớ

- [ ] `getMethods`: public + kế thừa; `getDeclaredMethods`: cả private, chỉ class này.
- [ ] JDK 17+: `setAccessible` không vào được JDK; tạm thời `--add-opens`.
- [ ] Reflection đắt nhất ở tra cứu: tra một lần, cache.
- [ ] JDK proxy cho interface, CGLIB cho class; `this.method()` bỏ qua proxy.
- [ ] Framework đọc annotation thì cần `RUNTIME`; `@Inherited` chỉ theo lớp cha.
- [ ] JDK 23+: khai báo processor trong `annotationProcessorPaths`.

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| reflection | /rɪˈflek.ʃən/ | xem và gọi code lúc chạy | "Frameworks use reflection once at startup and cache the results." |
| strong encapsulation | /strɑːŋ ɪnˌkæp.sjəˈleɪ.ʃən/ | JDK đóng package nội bộ | "Since JDK 17, strong encapsulation blocks deep reflection into java.base." |
| dynamic proxy | /daɪˈnæm.ɪk ˈprɑːk.si/ | object sinh lúc chạy, chặn mọi lời gọi | "A JDK dynamic proxy only works through interfaces." |
| invocation handler | /ˌɪn.vəˈkeɪ.ʃən ˈhænd.lɚ/ | nơi xử lý lời gọi tới proxy | "The invocation handler wraps every call with logging." |
| retention policy | /rɪˈten.ʃən ˈpɑː.lə.si/ | annotation sống tới đâu | "Without RUNTIME retention, reflection returns null." |
| meta-annotation | /ˌmet.ə æn.əˈteɪ.ʃən/ | annotation đặt trên annotation | "@RestController is composed from meta-annotations." |
| annotation processor | /ˌæn.əˈteɪ.ʃən ˈprɑː.ses.ɚ/ | plugin của javac sinh code | "MapStruct is an annotation processor that generates mapper classes." |
| processing round | /ˈprɑː.ses.ɪŋ raʊnd/ | một vòng xử lý của processor | "Generated sources are compiled in the next processing round." |
| generated sources | /ˈdʒen.ə.reɪ.t̬ɪd ˈsɔːr.sɪz/ | code do máy sinh | "We never commit generated sources; the build recreates them." |
| self-invocation | /self ˌɪn.vəˈkeɪ.ʃən/ | gọi method khác trong cùng object | "Self-invocation bypasses the proxy, so the advice doesn't run." |

---

Ghi chép tự tổng hợp từ tài liệu chính thức và kinh nghiệm thực tế.
