---
title: "Vì sao nên dùng enum thay cho hằng String? Enum có constructor không, parse enum từ input thế nào?"
level: junior
access: free
order: 140
tags: [enum, types]
posts: [enum-va-nested-class]
related: [java-switch-expression-exhaustiveness, sealed-interface-vs-enum, java-double-equals-vs-equals]
---

## Trả lời ngắn

Enum cho tập giá trị cố định được compiler kiểm tra kiểu: không truyền nhầm `"ACTVE"`, IDE gợi ý, `switch` kiểm tra đủ trường hợp, và mỗi hằng có thể mang field, method riêng. Enum có constructor nhưng luôn ngầm `private`; JVM tạo đúng một instance cho mỗi hằng khi nạp class, nên không gọi `new` được và so bằng `==` là đúng. Parse từ input thì chuẩn hoá chuỗi rồi bắt `IllegalArgumentException`, vì `valueOf` phân biệt hoa thường.

## Giải thích sâu

```java
public enum OrderStatus {
    PENDING("P"), PAID("D"), CANCELLED("C");

    private final String code;
    OrderStatus(String code) { this.code = code; }   // ngầm private
    public String code() { return code; }

    private static final Map<String, OrderStatus> BY_CODE =
        Arrays.stream(values()).collect(Collectors.toMap(OrderStatus::code, s -> s));

    public static Optional<OrderStatus> fromCode(String code) {
        return Optional.ofNullable(BY_CODE.get(code));
    }
}

OrderStatus.valueOf("paid");   // IllegalArgumentException: tên phải khớp chính xác "PAID"
OrderStatus.valueOf(input.trim().toUpperCase(Locale.ROOT)); // chuẩn hoá trước
```

Vì sao không `new` được: enum là class `final` kế thừa `java.lang.Enum`, các hằng là field `public static final` khởi tạo một lần. Reflection và deserialization cũng được JVM chặn tạo thêm instance, nên enum là cách viết singleton an toàn nhất.

Ở biên hệ thống (API, DB), nên map qua `code` ổn định thay vì `ordinal()` hay tên hằng: đổi thứ tự hoặc đổi tên hằng sẽ làm hỏng dữ liệu đã lưu. Với JPA, dùng `@Enumerated(EnumType.STRING)` hoặc `AttributeConverter`, không dùng `ORDINAL`.

`EnumMap` và `EnumSet` dùng mảng/bitmask bên trong, nhanh và gọn hơn `HashMap`/`HashSet` khi key là enum.

## Mẹo trả lời / Câu hỏi nối tiếp

- Với input người dùng, trả lỗi 400 rõ ràng kèm danh sách giá trị hợp lệ thay vì để `IllegalArgumentException` thành 500.
- Enum có thể implement interface và có method abstract mỗi hằng override (constant-specific body), hợp cho strategy nhỏ.
- `Locale.ROOT` trong `toUpperCase` tránh bẫy locale Thổ Nhĩ Kỳ (`i` → `İ`).
- **Hiểu lầm thường gặp:** "Lưu `ordinal()` vào DB cho gọn". Chỉ cần thêm hằng vào giữa là dữ liệu cũ sai nghĩa.
