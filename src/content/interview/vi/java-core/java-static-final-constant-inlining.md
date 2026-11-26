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

Vì đó là compile-time constant: field `static final` kiểu primitive hoặc `String`, khởi tạo bằng biểu thức hằng, sẽ được `javac` chép thẳng giá trị vào bytecode của class sử dụng. Service kia không còn tham chiếu tới field trong thư viện, nên thay JAR thư viện mà không biên dịch lại service thì giá trị cũ vẫn nằm trong bytecode của nó. Cách sửa: biên dịch lại mọi nơi dùng, hoặc không công khai giá trị hay đổi dưới dạng compile-time constant.

## Giải thích sâu

```java
// thư viện v1
public class Limits {
    public static final int MAX_RETRY = 3;                       // compile-time constant: bị inline
    public static final Integer MAX_ITEMS = 100;                 // không phải: kiểu wrapper
    public static final int TIMEOUT = Integer.parseInt("30");    // không phải: gọi method
    public static int maxRetry() { return MAX_RETRY; }           // caller gọi method, lấy giá trị lúc chạy
}

// service
if (attempt > Limits.MAX_RETRY) ...   // bytecode: bipush 3, không có getstatic Limits
```

Inline xảy ra vì Java Language Specification coi biểu thức hằng là giá trị biết trước lúc biên dịch, cho phép dùng trong `case` của switch, annotation, và tối ưu. Hệ quả là "binary compatibility" bị phá ngầm: JAR mới tương thích về chữ ký nhưng hành vi không đổi ở client.

Cách phòng:
- Giá trị có thể đổi (giới hạn, timeout, URL) không nên là hằng trong thư viện; đưa vào cấu hình (`application.yml`, config server).
- Nếu phải công khai, cung cấp qua method `static` hoặc khởi tạo không phải biểu thức hằng.
- Chỉ dùng compile-time constant cho thứ thực sự bất biến (`Math.PI`, tên header chuẩn).
- Khi nâng thư viện, build lại toàn bộ service thay vì chỉ thay JAR trong classpath.

## Mẹo trả lời / Câu hỏi nối tiếp

- Kiểm chứng bằng `javap -c ClassName`: thấy `bipush`/`ldc` thay vì `getstatic`.
- Enum constant và `static final` object không bị inline, chúng được đọc lúc chạy.
- Ý Senior: quản lý thư viện nội bộ bằng semantic versioning, đổi giá trị hằng công khai coi như breaking change.
- **Hiểu lầm thường gặp:** "Thay JAR là client nhận giá trị mới". Với compile-time constant, giá trị đã nằm trong bytecode của client.
