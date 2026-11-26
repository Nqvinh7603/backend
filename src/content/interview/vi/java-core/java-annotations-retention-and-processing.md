---
title: "@Retention có những giá trị nào? Annotation processor (như Lombok) khác reflection ở đâu?"
level: mid
access: pro
order: 1110
tags: [annotation, annotation-processor, lombok]
posts: [reflection-annotation-va-annotation-processor]
related: [java-reflection-uses-and-costs, spring-jdk-dynamic-proxy-vs-cglib]
---

## Trả lời ngắn

`@Retention` quyết định annotation sống tới đâu: `SOURCE` (chỉ trong source, bị xoá khi biên dịch, như `@Override`), `CLASS` (mặc định, có trong file `.class` nhưng không đọc được qua reflection) và `RUNTIME` (đọc được qua reflection, thứ Spring cần). Annotation processor chạy lúc biên dịch bên trong `javac`, đọc annotation để sinh file mới (MapStruct, Dagger, Hibernate metamodel); reflection chạy lúc runtime. Lombok đặc biệt hơn: nó sửa trực tiếp AST của `javac` qua API nội bộ chứ không chỉ sinh file mới.

## Giải thích sâu

### Annotation tự viết không được Spring nhận: kiểm tra gì
```java
@Target({ElementType.METHOD, ElementType.TYPE})
@Retention(RetentionPolicy.RUNTIME)     // quên dòng này → CLASS → reflection không thấy
@Documented
public @interface Audited { String action() default ""; }
```
1. `@Retention(RUNTIME)` và `@Target` đúng chỗ đặt.
2. Bean có thật sự do Spring quản lý không (gọi `new` thì không có proxy, không có aspect).
3. Đọc trên proxy CGLIB: dùng `AnnotationUtils.findAnnotation`/`AnnotatedElementUtils` thay vì `getAnnotation` trên class proxy.
4. Self-invocation: gọi method trong cùng class bỏ qua proxy.

### @Inherited
Chỉ có tác dụng với annotation đặt trên **class**, và chỉ truyền từ superclass xuống subclass. Annotation trên interface hay trên method không được "kế thừa" qua `getAnnotation`. Spring bù lại bằng `findAnnotation`/`MergedAnnotations`, tìm cả trên interface và method bị override.

### Vì sao nâng JDK hay làm Lombok lỗi
Lombok dựa vào API nội bộ `com.sun.tools.javac.*` để chỉnh AST. Mỗi bản JDK có thể đổi các class này, và từ Java 16 strong encapsulation chặn truy cập, nên bản Lombok cũ báo lỗi kiểu `IllegalAccessError` hoặc không sinh getter. Cách xử lý: nâng Lombok lên bản hỗ trợ JDK đích, khai báo nó trong `annotationProcessorPaths`.

## Mẹo trả lời / Câu hỏi nối tiếp

- Ghi điểm: annotation processor không sửa được class có sẵn theo API chuẩn, chỉ sinh file mới; Lombok là ngoại lệ "hack".
- Nối tiếp: "Ưu điểm của code sinh lúc biên dịch?" → lỗi sớm, không chi phí runtime, thân thiện native image.
- Thay thế Lombok một phần bằng record cho DTO bất biến.
- **Hiểu lầm thường gặp:** annotation tự nó làm được gì đó. Annotation chỉ là metadata; phải có processor, framework hoặc aspect đọc nó.
