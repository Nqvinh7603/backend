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

`@Retention` quyết định annotation **sống tới đâu**: `SOURCE` mất khi biên dịch, `CLASS` (mặc định) có trong file class nhưng **lúc chạy không đọc được**, `RUNTIME` đọc được.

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

## 1. Ba mức `@Retention` khác nhau thế nào?

Giống ghi chú dán lên tài liệu: có loại bóc đi trước khi in, có loại in kèm nhưng không ai đọc, có loại người nhận đọc được.

| Mức | Lúc chạy đọc được? | Ví dụ |
|---|---|---|
| `SOURCE` | Không | `@Override`, Lombok |
| `CLASS` (mặc định) | Không | công cụ xử lý bytecode |
| `RUNTIME` | Có | `@Transactional`, `@Entity` |

## 2. Annotation tự viết mà Spring không nhận: kiểm tra gì?

```java
@Target(ElementType.METHOD)
@Retention(RetentionPolicy.RUNTIME) // quên dòng này là Spring không thấy
public @interface Audited { }
```

- Object phải do Spring tạo; tự `new` thì không có aspect.
- Gọi method trong cùng class sẽ bỏ qua proxy của Spring.

## 3. Annotation processor khác reflection ở đâu?

- **Processor** (MapStruct, Dagger): chạy lúc biên dịch, sinh file mới, không tốn lúc chạy.
- **Reflection** (Spring, Jackson): đọc lúc chạy, có chi phí.
- **Lombok**: sửa thẳng cây cú pháp của `javac`, nên hay lỗi khi nâng JDK.

## Câu hỏi nối tiếp

- **Vì sao nâng JDK hay làm Lombok lỗi?** Nó dùng API nội bộ của `javac`; hãy nâng Lombok cùng lúc.
- **Bớt Lombok được không?** DTO không đổi có thể dùng `record`.
- **Bẫy:** "Retention mặc định là `SOURCE`." Mặc định là `CLASS`: có trong file class nhưng lúc chạy không đọc được.
