---
title: "@Retention có những giá trị nào? Annotation processor (như Lombok) khác reflection ở đâu?"
level: mid
access: pro_only
order: 920
subtopic: reflection-annotations
tier: extended
tags: [annotation, annotation-processor, lombok]
posts: [reflection-annotation-va-annotation-processor]
related: [java-reflection-uses-and-costs, spring-jdk-dynamic-proxy-vs-cglib]
quiz:
  question: "Bạn viết `@Audit` không khai báo `@Retention`, gắn lên method, nhưng aspect của Spring không bao giờ thấy nó. Vì sao?"
  options:
    - "Mặc định là `CLASS`: có trong `.class` nhưng reflection không đọc được"
    - "Mặc định là `SOURCE`: annotation mất ngay khi biên dịch"
    - "Spring chỉ đọc annotation có gắn `@Inherited`"
    - "Annotation tự viết phải có annotation processor mới chạy"
  answer: 0
  why: "Retention mặc định là `CLASS`, không phải `SOURCE`; nó nằm trong bytecode nhưng reflection lúc runtime không thấy. Spring cần `@Retention(RUNTIME)`."
  wrong:
    - "`SOURCE` phải khai báo rõ; không ghi gì thì annotation vẫn được ghi vào file `.class`."
    - "`@Inherited` chỉ cho subclass thừa hưởng annotation gắn trên class, không quyết định lúc chạy có đọc được hay không."
    - "Aspect đọc annotation bằng reflection lúc chạy, không cần processor; thứ thiếu là `@Retention(RUNTIME)`."
---

## Trả lời ngắn

`@Retention` quyết định annotation được giữ tới đâu. `SOURCE` mất khi biên dịch, `CLASS` (mặc định) còn trong file class nhưng reflection không đọc được, `RUNTIME` thì đọc được lúc chạy.

```mermaid
flowchart TD
  A["File .java"] -->|"javac chạy processor"| P["Sinh file mới<br/>MapStruct, Dagger"]
  A -->|"SOURCE bị bỏ"| B["File .class"]
  B -->|"CLASS dừng ở đây"| C["JVM nạp class"]
  C -->|"chỉ RUNTIME còn"| R["Reflection: Spring, Jackson"]
```

**3 ý phải nói:**

1. Spring cần `@Retention(RUNTIME)`.
2. Annotation processor sinh code lúc biên dịch.
3. Annotation tự nó không làm gì, phải có thứ đọc nó.

## 1. Ba mức `@Retention`, từ file .java tới lúc chạy

`javac` gặp `@Override` thì kiểm tra method có ghi đè thật không, xong là bỏ, file `.class` không còn dấu vết. `@Transactional` thì phải ở lại tới lúc ứng dụng chạy, vì khi đó Spring mới đọc nó để mở transaction.

| Mức | Lúc chạy đọc được? | Ví dụ |
|---|---|---|
| `SOURCE` | Không | `@Override`, `@Getter` của Lombok |
| `CLASS` (mặc định) | Không | công cụ xử lý bytecode |
| `RUNTIME` | Có | `@Transactional`, `@Entity` |

## 2. Aspect không chạy vì annotation thiếu `RUNTIME`

```java
@Target(ElementType.METHOD)
@Retention(RetentionPolicy.RUNTIME) // quên dòng này là Spring không thấy
public @interface Audited { }
```

Nếu đã có `RUNTIME` mà aspect vẫn im, xem tiếp hai chỗ. Object phải do Spring tạo, tự `new` thì không có proxy. Method gọi nhau trong cùng class cũng không đi qua proxy.

## 3. Annotation processor chạy trong `javac`, reflection chạy trong ứng dụng

MapStruct và Dagger là annotation processor: chúng đọc annotation lúc biên dịch rồi sinh ra file Java mới. Lúc chạy chỉ còn lời gọi method bình thường, và mapping sai thường lộ ra ngay khi build.

Spring và Jackson dùng reflection, đọc annotation khi ứng dụng đã chạy, nên tốn thêm thời gian khởi động.

Lombok cũng được gọi như một processor, nhưng nó sửa thẳng cây cú pháp của `javac` để thêm getter, constructor vào class đang có.

## Câu hỏi nối tiếp

- **Vì sao nâng JDK hay làm Lombok lỗi?** Nó dùng API nội bộ của `javac`, bản JDK mới đổi là hỏng. Nâng Lombok cùng lúc với JDK.
- **Bớt Lombok được không?** DTO không đổi có thể dùng `record`.
- **Bẫy:** Nhiều người nhớ nhầm mặc định là `SOURCE`. Mặc định là `CLASS`, nên mở file class vẫn thấy annotation trong khi reflection trả về `null`.
