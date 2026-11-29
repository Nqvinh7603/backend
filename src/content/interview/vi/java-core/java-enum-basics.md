---
title: "Vì sao nên dùng enum thay cho hằng String? Enum có constructor không, parse enum từ input thế nào?"
level: junior
access: free
order: 420
subtopic: classes-enums-records
tags: [enum, types]
posts: [enum-va-nested-class]
related: [sealed-interface-pattern-matching-switch, sealed-interface-vs-enum, java-double-equals-vs-equals]
---

## Trả lời ngắn

Enum cho **tập giá trị cố định được compiler kiểm tra**: không truyền nhầm `"ACTVE"`, IDE gợi ý, `switch` kiểm tra đủ trường hợp. Enum **có constructor nhưng luôn `private`**; mỗi hằng có đúng một instance nên so bằng `==` là đúng. Parse input thì **chuẩn hoá chuỗi** rồi xử lý `IllegalArgumentException`, vì `valueOf` phân biệt hoa thường.

## 1. Enum hơn hằng `String` ở đâu?

- **Kiểm tra kiểu**: method nhận `OrderStatus` thì không truyền nhầm chuỗi được.
- **`switch` đủ trường hợp**: compiler báo khi thiếu hằng (với switch expression).
- **Mang dữ liệu và hành vi**: mỗi hằng có field, method riêng.
- **`EnumMap`/`EnumSet`**: dùng mảng/bitmask bên trong, nhanh và gọn hơn `HashMap`/`HashSet`.

## 2. Enum có constructor không?

Có, nhưng **ngầm `private`**. JVM tạo mỗi hằng đúng một lần khi nạp class.

```java
public enum OrderStatus {
    PENDING("P"), PAID("D"), CANCELLED("C");

    private final String code;
    OrderStatus(String code) { this.code = code; }   // ngầm private
    public String code() { return code; }
}
```

Enum là class `final` kế thừa `java.lang.Enum`; các hằng là field `public static final`. Reflection và deserialization cũng bị chặn tạo thêm instance, nên enum là cách viết **singleton** an toàn nhất.

## 3. Parse enum từ input thế nào?

```java
OrderStatus.valueOf("paid");                                  // IllegalArgumentException
OrderStatus.valueOf(input.trim().toUpperCase(Locale.ROOT));   // chuẩn hoá trước

private static final Map<String, OrderStatus> BY_CODE =
    Arrays.stream(values()).collect(Collectors.toMap(OrderStatus::code, s -> s));
public static Optional<OrderStatus> fromCode(String c) { return Optional.ofNullable(BY_CODE.get(c)); }
```

Input người dùng sai thì trả **400 kèm danh sách giá trị hợp lệ**, đừng để `IllegalArgumentException` thành 500.

## 4. Lưu enum vào DB thế nào?

| Cách | Đổi thứ tự hằng | Đổi tên hằng | Nên dùng? |
|---|---|---|---|
| `ordinal()` / `EnumType.ORDINAL` | Hỏng dữ liệu | Không sao | Không |
| Tên hằng / `EnumType.STRING` | Không sao | Hỏng dữ liệu | Được |
| `code` ổn định + `AttributeConverter` | Không sao | Không sao | Tốt nhất ở biên hệ thống |

## Tóm tắt

- Enum = tập giá trị cố định, kiểm tra lúc biên dịch.
- Constructor luôn private; mỗi hằng một instance, so bằng `==`.
- Parse: chuẩn hoá với `Locale.ROOT`, hoặc map theo `code`.
- Không lưu `ordinal()` vào DB.

## Câu hỏi nối tiếp

- **Enum implement interface được không?** Được; mỗi hằng còn có thể override method abstract riêng (constant-specific body), hợp cho strategy nhỏ.
- **Vì sao `Locale.ROOT` trong `toUpperCase`?** Tránh bẫy locale Thổ Nhĩ Kỳ (`i` → `İ`).
- **Bẫy:** "Lưu `ordinal()` cho gọn." Thêm một hằng vào giữa là dữ liệu cũ sai nghĩa.
