---
title: "Đổi giá trị một hằng public static final trong thư viện dùng chung, deploy lại, nhưng service khác vẫn dùng giá trị cũ. Vì sao?"
level: senior
access: pro
order: 300
tags: [static, final, compilation]
posts: [bat-bien-equals-hashcode-va-final]
related: [java-final-finally-finalize, jdk-jre-jvm-and-how-java-runs]
---

## Trả lời ngắn

Vì đó là **compile-time constant** (hằng lúc biên dịch): field `static final` kiểu primitive hoặc `String`, khởi tạo bằng biểu thức hằng, được `javac` **chép thẳng giá trị vào bytecode của class dùng nó**. Service kia không còn tham chiếu tới field trong thư viện, nên **thay JAR mà không biên dịch lại thì giá trị cũ vẫn nằm đó**.

## 1. Field nào bị inline, field nào không?

```java
public class Limits {
    public static final int MAX_RETRY = 3;                     // bị inline
    public static final Integer MAX_ITEMS = 100;               // không: kiểu wrapper
    public static final int TIMEOUT = Integer.parseInt("30");  // không: gọi method
    public static int maxRetry() { return MAX_RETRY; }         // caller lấy giá trị lúc chạy
}

if (attempt > Limits.MAX_RETRY) ...   // bytecode: bipush 3, không có getstatic Limits
```

Enum constant và `static final` object **không bị inline**, chúng được đọc lúc chạy.

## 2. Vì sao Java làm vậy?

Java Language Specification coi **biểu thức hằng là giá trị biết trước lúc biên dịch**. Nhờ đó dùng được trong `case` của switch, trong annotation, và compiler tối ưu được.

Hệ quả: **binary compatibility** (tương thích nhị phân) bị phá ngầm. JAR mới khớp chữ ký nhưng hành vi ở client không đổi.

## 3. Kiểm chứng thế nào?

`javap -c ClassName` trên class của service: thấy `bipush`/`ldc` mang sẵn giá trị thay vì `getstatic Limits.MAX_RETRY`.

## 4. Phòng tránh ra sao?

- **Giá trị có thể đổi** (giới hạn, timeout, URL): đưa vào cấu hình (`application.yml`, config server), không làm hằng trong thư viện.
- **Buộc phải công khai**: cung cấp qua method `static`, hoặc khởi tạo không phải biểu thức hằng.
- **Compile-time constant** chỉ cho thứ thật sự bất biến (`Math.PI`, tên header chuẩn).
- **Nâng thư viện**: build lại toàn bộ service, không chỉ thay JAR trong classpath.

## Tóm tắt

- `static final` primitive/`String` + biểu thức hằng = bị inline.
- Giá trị nằm trong bytecode của client, không phải của thư viện.
- Thay JAR không đủ; phải biên dịch lại client.
- Giá trị hay đổi: dùng cấu hình hoặc method.

## Câu hỏi nối tiếp

- **Wrapper `Integer` có bị inline không?** Không, nó không phải biểu thức hằng.
- **Quản lý thư viện nội bộ thế nào?** Semantic versioning; đổi giá trị hằng công khai coi như breaking change.
- **Bẫy:** "Thay JAR là client nhận giá trị mới." Với compile-time constant, giá trị đã nằm trong bytecode của client.
