---
title: "Reflection, annotation và annotation processor: framework Java đọc code của bạn thế nào"
description: "Gắn @Audit lên các hàm nhạy cảm, test xanh, mà production không ghi được dòng log nào. Lý do nằm ở cách Spring và các thư viện đọc annotation. Cũng từ đó mà hiểu vì sao nâng JDK xong thì Lombok với MapStruct ngừng sinh code."
date: 2026-11-19
area: java-core
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [reflection, annotation, annotation-processor, dynamic-proxy, lombok]
---

:::summary
Annotation chỉ là một mẩu ghi chú, phải có ai đó đọc thì mới có chuyện xảy ra. Spring và Jackson đọc lúc chạy bằng reflection, và chỉ thấy những annotation khai `@Retention(RUNTIME)`. MapStruct và Lombok đọc lúc biên dịch, và từ JDK 23 bạn phải khai rõ chúng trong build thì chúng mới chạy.
:::

::::sheet
### Reflection là gì
Mỗi class đã nạp có một object `Class`. Từ đó **reflection** đọc, ghi field và gọi method lúc chạy, dù lúc viết code chưa biết class đó.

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
Reflection chậm hơn gọi thẳng vì JIT khó inline và phải kiểm tra mỗi lần gọi. Phần tốn nhất là tìm method, nên framework tìm một lần rồi cache.

| Cách gọi | ns/lần |
| --- | --- |
| Gọi thẳng | ~0,02 |
| `Method.invoke` đã cache | ~3,5 |
| `MethodHandle.invokeExact` | ~1,5 |

### Dynamic proxy và AOP trong Spring
`Proxy` tạo lúc chạy một class implement interface và đưa mọi lời gọi vào `InvocationHandler`. Spring dùng **proxy** để thêm transaction, cache, retry.

- JDK proxy chỉ dùng cho interface, với class thì CGLIB sinh lớp con
- Proxy không chặn được method `final` và `private`
- Gọi `this.other()` trong cùng class không đi qua proxy
- Nên `@Transactional` trên method gọi nội bộ không có tác dụng

### @Retention quyết định ai đọc được annotation
Annotation chỉ là dữ liệu, tự nó không làm gì. **`@Retention`** quyết định nó được giữ trong source, trong file `.class` hay tới lúc chạy.

| Retention | Reflection thấy? | Ví dụ |
| --- | --- | --- |
| `SOURCE` | không | `@Override`, Lombok |
| `CLASS` (mặc định) | không | công cụ đọc bytecode |
| `RUNTIME` | có | `@Service`, `@Entity`, `@Test` |

### Annotation processor sinh code lúc biên dịch
**Annotation processor** là plugin của `javac`, đọc annotation để kiểm tra và sinh file mới. Nó không sửa được class đang có. Lombok sửa được nhờ API nội bộ của `javac`.

```mermaid
flowchart TD
  S["Code + @Annotation"] --> J["javac"]
  J --> P["Processor: sinh file .java mới"]
  P --> J
  J --> C[".class: giữ CLASS, RUNTIME"]
  C --> R["Reflection lúc chạy: chỉ RUNTIME"]
```

### Ghi nhớ
- `getMethods()` trả method public kể cả kế thừa, `getDeclaredMethods()` trả cả private.
- Lỗi thật nằm trong `InvocationTargetException.getCause()`.
- Từ JDK 17, `setAccessible` không mở được phần bên trong của JDK.
- Từ JDK 23, processor trên classpath không tự chạy nữa.
### Điểm phỏng vấn
- Spring đọc `@Transactional` bằng gì? → Bằng reflection, nên annotation phải có `@Retention(RUNTIME)`.
- Vì sao `@Transactional` gọi nội bộ không chạy? → `this.method()` không đi qua proxy.
- Nên chọn reflection hay sinh code? → Sinh code, vì lỗi hiện lúc build và app khởi động nhanh.
### Lỗi thường gặp
- Quên `@Retention(RUNTIME)` nên reflection trả `null` mà không báo lỗi.
- Tưởng `@Inherited` có tác dụng với method, field hoặc interface.
- Dùng `getDeclaredField` trong code nghiệp vụ thay vì một interface.
::::

Team cần ghi lại ai đã huỷ đơn, ai đã hoàn tiền. Một người viết annotation `@Audit`, một aspect đọc nó, rồi gắn lên mấy chục hàm. Cuối quý bên kiểm toán xin log. Không có dòng nào.

App không báo lỗi, build không cảnh báo. Thứ thiếu là một dòng ở chỗ khai báo:

```java
@Retention(RetentionPolicy.RUNTIME)       // thiếu dòng này: reflection trả null, không lỗi
@Target(ElementType.METHOD)               // đặt chỗ khác là lỗi biên dịch
public @interface Audit { String level() default "INFO"; }

Method m = BookingService.class.getMethod("cancel", String.class);
Audit a = m.getAnnotation(Audit.class);   // @Audit(level="WARN") hoặc null
```

Không ghi `@Retention` thì Java mặc định là `CLASS`: annotation có nằm trong file `.class`, nhưng lúc chạy hỏi tới thì nhận `null`. Aspect không thấy gì nên không làm gì.

## Annotation được đọc lúc biên dịch hoặc lúc chạy

Annotation chỉ là thông tin gắn vào code, gắn xong thì code vẫn chạy như cũ. Muốn nó có tác dụng phải có một chương trình đọc nó, và có hai thời điểm để đọc.

```mermaid
flowchart LR
  SRC["Code + @Annotation"] --> JAVAC["javac"]
  JAVAC --> APT["Processor: sinh file .java mới"]
  APT --> JAVAC
  JAVAC --> CLS[".class: giữ CLASS, RUNTIME"]
  CLS --> REFL["Reflection lúc chạy: chỉ thấy RUNTIME"]
  REFL --> FW["Spring, JPA, Jackson, JUnit"]
```

Vòng từ `javac` sang processor rồi quay lại là lúc biên dịch: các plugin đọc annotation và sinh thêm file. Đoạn sau file `.class` là lúc chạy: Spring, Jackson, JUnit đọc annotation từ các class đang có trong bộ nhớ. Tự viết annotation thì quyết trước ai sẽ đọc nó, rồi chọn `SOURCE` hay `RUNTIME` theo đó. Sau đó viết một test gọi qua bean thật và kiểm có dòng log, vì quên bước nào ở đây cũng không có lỗi báo ra.

## Reflection đọc và gọi class lúc chạy

Cách đọc lúc chạy gọi là reflection. Mỗi class đã nạp có một object `Class`, từ đó bạn lấy ra được field, method, constructor và gọi chúng dù lúc viết code chưa biết đó là class gì. Jackson điền được vào DTO của bạn là nhờ vậy.

Nó vào được cả chỗ `private`:

```java
Field status = Booking.class.getDeclaredField("status");
status.setAccessible(true);               // class của bạn: được
status.set(booking, "CANCELLED");
// String.class.getDeclaredField("value").setAccessible(true)
//   -> InaccessibleObjectException từ JDK 17
```

Từ JDK 17, phần bên trong của JDK đã đóng lại. Thấy `InaccessibleObjectException` sau khi nâng Java thì thường là một thư viện cũ đang truy cập vào đó. Nâng thư viện lên. Cờ `--add-opens` cho bạn chạy tạm trong lúc chờ, đừng để nó thành cấu hình vĩnh viễn.

Reflection chậm hơn gọi thẳng. Đo thô trên JDK 21, một lần `Method.invoke` khoảng 3,5 ns, gọi thẳng khoảng 0,02 ns. Vài nano giây thì chẳng ai thấy, phần đắt là đi tìm: `getMethod`, quét annotation. Framework tìm một lần lúc khởi động rồi nhớ lại. Trong code nghiệp vụ mình hầu như không dùng reflection, một interface hay một map từ tên sang lambda dễ đọc hơn và compiler còn kiểm được.

## Aspect không chạy vì gọi nội bộ hoặc vì @Inherited

Giả sử `@Audit` đã có `RUNTIME`. Vẫn còn hai lý do khiến aspect không chạy.

Lý do thứ nhất là gọi nội bộ. Aspect của Spring làm việc nhờ proxy, một object đứng trước bean thật và chặn các lời gọi đi vào. Gọi `this.cancel()` từ trong cùng class thì không đi qua proxy, nên không có audit. Lỗi này giống hệt chuyện [@Transactional không chạy](https://steelreed.com/posts/phong-van-bi-hoi-transactional-khong-chay/).

Lý do thứ hai là `@Inherited`. Nghe tên thì dễ tưởng gắn annotation lên interface là mọi class implement đều có, nhưng nó chỉ đi theo class cha. Spring có cách tìm riêng, tìm được cả trên interface và cả annotation lồng nhau, nhờ thế `@RestController` mới có tác dụng như `@Controller` cộng `@ResponseBody`. Reflection thường của Java không tìm sâu như vậy.

## MapStruct và Lombok không tự sinh code từ JDK 23

Phía biên dịch, plugin của `javac` có tên là annotation processor. MapStruct đọc interface `OrderMapper` và viết ra file `OrderMapperImpl.java`. Sai tên field là build đỏ ngay, không phải đợi tới lúc chạy. Lombok thì khác, nó sửa thẳng class đang biên dịch bằng phần nội bộ của `javac`, vì vậy cứ lên JDK mới là hay phải chờ bản Lombok mới.

Trước JDK 23, thư viện có processor nằm trên classpath là tự chạy. Từ JDK 23 thì không, phải khai trong `annotationProcessorPaths` của `maven-compiler-plugin`. Dự án cũ thường chưa có đoạn này nên nâng Java xong là vỡ build.

Nếu tự làm công cụ cho team, mình nghiêng về sinh code lúc biên dịch: lỗi lộ sớm, app khởi động nhanh, và đọc được code sinh ra. Reflection để dành cho lúc không biết trước mình sẽ gặp class nào.

## Bài tập

### Bài 1: Đặt @Audit trên interface cùng @Inherited

AI đặt `@Audit` lên interface `PaymentService`, khai thêm `@Inherited`, và ghi "mọi implementation tự được audit". Annotation này đã cho đặt trên class và có `@Retention(RUNTIME)`. Aspect dùng `@Around("@within(com.acme.Audit)")`. Không implementation nào được audit. Vì sao, và bạn sửa rồi kiểm bằng cách nào?

::::deep[Lời giải Bài 1]
`@Inherited` không đi qua interface. Gọi `PaymentServiceImpl.class.isAnnotationPresent(Audit.class)` sẽ ra `false`, và `@within` cũng nhìn vào class như vậy.

Cách sửa đơn giản nhất là đặt `@Audit` lên class implementation. Muốn giữ trên interface thì aspect phải tự tìm bằng `AnnotatedElementUtils.findMergedAnnotation` của Spring.

Test: lấy bean thật từ context, gọi một method rồi kiểm có dòng audit. Test này bắt được cả trường hợp thiếu `RUNTIME`.
::::

### Bài 2: Build lỗi sau khi nâng lên JDK 25

Đổi từ JDK 21 sang JDK 25, build báo hàng loạt `cannot find symbol: class OrderMapperImpl` và `cannot find symbol: method getName()`. Không ai sửa code. Chuyện gì xảy ra, 15 phút đầu làm gì, và sửa gốc thế nào?

::::deep[Lời giải Bài 2]
Hai lỗi cùng một nguyên nhân: `javac` không còn tự chạy processor trên classpath. MapStruct không viết ra `OrderMapperImpl`, Lombok không thêm getter.

Trong 15 phút đầu, thêm `-proc:full` vào tham số của compiler để quay lại cách cũ, hoặc cho CI về JDK 21.

Sửa gốc: khai Lombok và MapStruct trong `annotationProcessorPaths` với version cố định, dùng cả hai thì thêm `lombok-mapstruct-binding`. Kiểm luôn bản Lombok đang dùng có hỗ trợ JDK 25 chưa. Lần sau cho CI build thử trên JDK mới trước khi đổi production.
::::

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
