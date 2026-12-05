---
title: "Reflection, annotation và annotation processor: framework Java đọc code của bạn thế nào"
description: "Reflection API và cái giá của nó, giới hạn của setAccessible từ JDK 17, dynamic proxy, @Retention và @Inherited, annotation processor sinh code lúc biên dịch, Lombok khác MapStruct ở đâu, chọn runtime hay compile-time."
date: 2026-11-19
area: java-core
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [reflection, annotation, annotation-processor, dynamic-proxy, lombok]
---

:::summary
```mermaid
flowchart LR
  SRC["Code + @Annotation"] --> JAVAC["javac"]
  JAVAC --> APT["Processor: sinh file .java mới"]
  APT --> JAVAC
  JAVAC --> CLS[".class: giữ CLASS, RUNTIME"]
  CLS --> REFL["Reflection lúc chạy: chỉ thấy RUNTIME"]
  REFL --> FW["Spring, JPA, Jackson, JUnit"]
```

- Reflection đi từ object `Class`: đọc, ghi, gọi field và method lúc chạy.
- `setAccessible(true)` vượt `private`, nhưng từ JDK 17 không vào được bên trong JDK.
- Reflection chậm ở hot path; framework tra một lần rồi cache.
- Annotation chỉ là dữ liệu; reflection chỉ thấy `@Retention(RUNTIME)`.
- Processor chạy trong `javac`, **sinh file mới**, không sửa class có sẵn (trừ Lombok); từ JDK 23 phải khai báo rõ.

**Đọc tiếp nếu:** bạn sắp viết annotation tự định nghĩa, hoặc nâng JDK mà build báo `cannot find symbol`.
:::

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

## 1. Vấn đề

Team viết `@Audit` để ghi log mọi method nhạy cảm. Aspect đọc nó bằng reflection, test xanh trên class mẫu. Trên production không dòng audit nào được ghi: `@Audit` thiếu `@Retention(RUNTIME)` nên reflection trả `null`, không lỗi nào báo.

## 2. Ý chính

**Annotation** là giấy note dán lên code: tự nó không làm gì. **Reflection** đọc note lúc chạy; **annotation processor** đọc lúc biên dịch và in thêm phụ lục (file mới). `@Target` nói note dán ở đâu, `@Retention` nói note sống tới đâu.

| `@Retention` | Có trong `.class`? | Reflection thấy? | Dùng cho |
| --- | --- | --- | --- |
| `SOURCE` | không | không | `@Override`, Lombok, processor |
| `CLASS` (**mặc định**) | có | **không** | công cụ đọc bytecode |
| `RUNTIME` | có | có | `@Service`, `@Entity`, `@Transactional` |

**Reflection** đi từ `Class` lấy `Field`, `Method`, `Constructor` rồi gọi mà không cần biết kiểu lúc biên dịch. `getMethods()` lấy public kể cả kế thừa; `getDeclaredMethods()` lấy cả `private` nhưng chỉ của chính class. Exception của method được gọi bị bọc trong `InvocationTargetException`.

**Dynamic proxy** (`Proxy`, hoặc CGLIB mà Spring Boot dùng mặc định) sinh lúc chạy một object đứng trước object thật: nền của `@Transactional`, cache, retry. `this.other()` không đi qua proxy nên annotation trên method gọi nội bộ vô tác dụng.

### 2.1 Reflection hay sinh code?

Gọi thẳng ~0,02 ns, `Method.invoke` đã cache ~3,5 ns, `MethodHandle.invokeExact` ~1,5 ns (JDK 21, đo thô). Đắt nhất là **tra cứu** (`getMethod`, quét annotation), nên framework làm một lần lúc khởi động.

| Cách | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Reflection lúc chạy (Spring, Jackson) | linh hoạt, class nạp động | hot path trong service: dùng interface, `switch`, map key → lambda |
| Sinh code lúc biên dịch (MapStruct, Micronaut) | lỗi lộ lúc build, khởi động nhanh, native image | cần đọc class không biết trước |

## 3. Trong Java

```java
@Retention(RetentionPolicy.RUNTIME)       // thiếu dòng này: reflection trả null, không lỗi
@Target(ElementType.METHOD)               // đặt chỗ khác là lỗi biên dịch
public @interface Audit { String level() default "INFO"; }

Method m = BookingService.class.getMethod("cancel", String.class);
Audit a = m.getAnnotation(Audit.class);   // @Audit(level="WARN") hoặc null

Field status = Booking.class.getDeclaredField("status");
status.setAccessible(true);               // vượt private của class bạn: được
status.set(booking, "CANCELLED");
// String.class.getDeclaredField("value").setAccessible(true)
//   -> InaccessibleObjectException từ JDK 17 (strong encapsulation)
```

`@Inherited` chỉ đi theo **class cha**, không qua interface, không cho method. Spring tìm sâu hơn reflection thuần (`MergedAnnotations` đọc cả interface và meta-annotation), nên `@RestController` chạy như `@Controller` + `@ResponseBody`.

::::deep[Annotation processor và Lombok]
- **Processor** là plugin của `javac`: đọc annotation, kiểm tra, sinh file mới qua `Filer`, báo lỗi đúng dòng qua `Messager` (đừng ném exception). File sinh ra được biên dịch ở vòng (round) sau; đầu ra ở `target/generated-sources/annotations`, không commit.
- **Từ JDK 23**, processor nằm trên classpath không còn tự chạy (JDK 21 chỉ cảnh báo). Khai báo trong `annotationProcessorPaths` của `maven-compiler-plugin`, hoặc `--processor-path`, `-proc:full`. Lombok, MapStruct, Hibernate metamodel, Spring Boot configuration processor đều cần.
- **Lombok** khác processor thường: nó sửa cây cú pháp của chính class (thêm getter vào class đang biên dịch) bằng API nội bộ của `javac`, nên hay hỏng khi nâng JDK và cần bản Lombok mới.
- **`--add-opens java.base/java.lang=ALL-UNNAMED`** chỉ là đường lui tạm cho thư viện cũ dùng reflection vào JDK; sửa thật là nâng thư viện.
::::

## 4. Làm việc với AI

**Giao cho AI:** annotation và aspect đọc nó, processor sinh code lặp, cấu hình `annotationProcessorPaths`.

**Tự kiểm:**

- [ ] Annotation đọc bằng reflection có `@Retention(RUNTIME)` và `@Target` đúng.
- [ ] Có thứ thật sự đọc annotation (aspect, `BeanPostProcessor`, filter, processor).
- [ ] Không reflection trên hot path; `Method`, `Field` được tra một lần và cache.
- [ ] Không `setAccessible` vào class của JDK; không dựa vào `--add-opens` lâu dài.
- [ ] Processor khai báo rõ trong build, không để trên classpath.

## 5. Bài tập

### Bài 1: Duyệt `@Audit` "đã áp cho mọi service"

AI đặt `@Audit` lên interface `PaymentService` và khai báo `@Inherited`, mô tả "mọi implementation tự được audit". Annotation có `@Retention(RUNTIME)`. Aspect dùng `@Around("@within(com.acme.Audit)")`. Không implementation nào được audit. Vì sao? Sửa và nêu test.

::::deep[Lời giải Bài 1]
- `@Inherited` chỉ có tác dụng với **class cha**, không qua interface: `PaymentServiceImpl.class.isAnnotationPresent(Audit.class)` trả `false`.
- Sửa: đặt `@Audit` lên class implementation (hoặc lên method), hoặc trong aspect tìm bằng `AnnotatedElementUtils.findMergedAnnotation` (Spring đọc cả interface).
- Test: gọi một method của bean thật qua context, kiểm có dòng audit; thêm test reflection `isAnnotationPresent` trên class impl để bắt lỗi sớm.
- Nhớ thêm: gọi nội bộ `this.pay()` không đi qua proxy, nên cũng không được audit.
::::

### Bài 2: Đọc sự cố nâng JDK

Nâng từ JDK 21 lên JDK 25, build lỗi hàng loạt `cannot find symbol: class OrderMapperImpl` và `cannot find symbol: method getName()`. Code không đổi. Chẩn đoán, việc trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 2]
- **Chẩn đoán:** từ JDK 23, `javac` không còn tự chạy processor tìm thấy trên classpath. MapStruct không sinh `OrderMapperImpl`, Lombok không sinh getter.
- **15 phút:** thêm `-proc:full` vào compiler args để build chạy lại, hoặc tạm về JDK 21 trên CI.
- **Sửa gốc:** khai báo Lombok, MapStruct (và `lombok-mapstruct-binding` nếu dùng cả hai) trong `annotationProcessorPaths` với version cố định; nâng Lombok lên bản hỗ trợ JDK 25; CI build trên JDK mới trước khi đổi production.
::::

## Tóm tắt

- Reflection đọc và gọi code lúc chạy; tra một lần rồi cache.
- `setAccessible` không vào được bên trong JDK từ JDK 17.
- Annotation chỉ là dữ liệu; reflection chỉ thấy `RUNTIME`, mặc định là `CLASS`.
- `@Inherited` chỉ qua class cha; proxy không bọc lời gọi `this`.
- Processor sinh file mới lúc biên dịch; từ JDK 23 phải khai báo rõ.

Đọc thêm: [IoC và Dependency Injection](/posts/ioc-va-dependency-injection).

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
