---
title: "@Retention có những giá trị nào? Annotation processor (như Lombok) khác reflection ở đâu?"
level: mid
access: pro
order: 920
subtopic: reflection-annotations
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
---

## Trả lời ngắn

`@Retention` quyết định annotation **sống tới đâu**: `SOURCE`, `CLASS` (mặc định) hay `RUNTIME`. **Annotation processor chạy lúc biên dịch** để sinh file mới; **reflection chạy lúc runtime**; Lombok là ngoại lệ, sửa thẳng AST của `javac`.

```mermaid
flowchart TD
  A["File .java"] -->|"javac chạy processor"| P["Sinh file mới<br/>MapStruct, Dagger"]
  A -->|"SOURCE bị bỏ"| B["File .class"]
  B -->|"CLASS dừng ở đây"| C["JVM nạp class"]
  C -->|"chỉ RUNTIME còn"| R["Reflection: Spring, Jackson"]
```

**3 ý phải nói:**

1. **`SOURCE`** mất khi biên dịch, **`CLASS`** (mặc định) có trong `.class` nhưng reflection không thấy, **`RUNTIME`** đọc được; Spring cần `RUNTIME`.
2. **Annotation processor** chạy trong `javac`, sinh file mới, không tốn runtime; **reflection** đọc lúc chạy và có chi phí.
3. **Lombok** sửa AST qua API nội bộ `javac` nên hay vỡ khi nâng JDK; annotation chỉ là metadata, phải có thứ đọc nó.

## 1. Ba giá trị `@Retention` khác nhau thế nào?

| Giá trị | Có trong `.class`? | Reflection thấy? | Ví dụ |
|---|---|---|---|
| `SOURCE` | Không | Không | `@Override`, Lombok |
| `CLASS` (mặc định) | Có | Không | công cụ xử lý bytecode |
| `RUNTIME` | Có | Có | `@Transactional`, `@Entity` |

## 2. Annotation processor khác reflection ở đâu?

- **Annotation processor**: chạy trong `javac`, đọc annotation và **sinh file mới** (MapStruct, Dagger, Hibernate metamodel). Không sửa được class có sẵn theo API chuẩn.
- **Reflection**: đọc annotation lúc chạy (Spring, Jackson). Có chi phí runtime.
- **Lombok**: dùng API nội bộ `com.sun.tools.javac.*` để **chỉnh AST** (cây cú pháp), một kiểu "hack".

## 3. Annotation tự viết mà Spring không nhận: kiểm tra gì?

```java
@Target({ElementType.METHOD, ElementType.TYPE})
@Retention(RetentionPolicy.RUNTIME)   // quên dòng này → CLASS → reflection không thấy
public @interface Audited { String action() default ""; }
```

1. Có `@Retention(RUNTIME)` và `@Target` đúng chỗ đặt.
2. Bean do Spring quản lý (tự `new` thì không có proxy, không có aspect).
3. Đọc trên proxy CGLIB: dùng `AnnotationUtils.findAnnotation`/`AnnotatedElementUtils`, không `getAnnotation` trên class proxy.
4. Không self-invocation (gọi trong cùng class bỏ qua proxy).

## 4. `@Inherited` có tác dụng tới đâu?

Chỉ với annotation **đặt trên class**, và chỉ truyền từ superclass xuống subclass. Annotation trên interface hay method không được "kế thừa" qua `getAnnotation`. Spring bù bằng `findAnnotation`/`MergedAnnotations`, tìm cả trên interface và method bị override.

## Câu hỏi nối tiếp

- **Vì sao nâng JDK hay làm Lombok lỗi?** Class nội bộ `javac` đổi theo bản, từ Java 16 strong encapsulation chặn truy cập; bản cũ báo `IllegalAccessError` hoặc không sinh getter. Nâng Lombok, khai báo trong `annotationProcessorPaths`.
- **Code sinh lúc biên dịch có lợi gì?** Lỗi lộ sớm, không chi phí runtime, thân thiện native image.
- **Bớt Lombok được không?** Dùng record cho DTO bất biến.
- **Bẫy:** "Annotation tự nó làm được gì đó." Phải có processor, framework hoặc aspect đọc nó.
