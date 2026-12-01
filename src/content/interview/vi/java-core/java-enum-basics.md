---
title: "Vì sao nên dùng enum thay cho hằng String? Enum có constructor không, parse enum từ input thế nào?"
level: junior
access: free
order: 420
subtopic: classes-enums-records
tags: [enum, types]
posts: [enum-va-nested-class]
related: [sealed-interface-pattern-matching-switch, sealed-interface-vs-enum, java-double-equals-vs-equals, enum-persistence-db-api]
quiz:
  question: "Enum có hằng `ACTIVE`. Request gửi `active`, code gọi `Status.valueOf(\"active\")`. Chuyện gì xảy ra?"
  options:
    - "Trả `Status.ACTIVE` vì `valueOf` không phân biệt hoa thường"
    - "Trả `null` vì không tìm thấy hằng"
    - "Ném `IllegalArgumentException`: phải chuẩn hoá chuỗi trước"
    - "Trả hằng đầu tiên của enum làm mặc định"
  answer: 2
  why: "`valueOf` khớp chính xác tên, phân biệt hoa thường, sai thì ném. Chuẩn hoá bằng `toUpperCase(Locale.ROOT)` hoặc map theo `code`, input sai trả 400."
---

## Trả lời ngắn

Enum cho **tập giá trị cố định được compiler kiểm tra**. Enum **có constructor nhưng luôn `private`**, mỗi hằng có đúng một instance nên so bằng `==`. Parse input thì **chuẩn hoá chuỗi** trước, vì `valueOf` phân biệt hoa thường.

```mermaid
flowchart TD
  A["Input: ' paid '"] -->|"trim, toUpperCase Locale.ROOT"| B["OrderStatus.valueOf"]
  B -->|"hợp lệ"| C["OrderStatus.PAID"]
  B -->|"IllegalArgumentException"| D["Trả 400<br/>kèm giá trị hợp lệ"]
```

**3 ý phải nói:**

1. Enum là **tập giá trị cố định được compiler kiểm tra**: không truyền nhầm chuỗi, `switch` báo thiếu hằng, có `EnumMap`/`EnumSet`.
2. Constructor **luôn `private`**, mỗi hằng **đúng một instance** nên so bằng `==`; enum cũng là cách viết singleton an toàn nhất.
3. Parse: **chuẩn hoá với `Locale.ROOT`** hoặc map theo `code`, input sai trả **400**; lưu DB bằng tên hoặc code, **không lưu `ordinal()`**.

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

Đừng lưu `ordinal()`; lưu tên hằng (`EnumType.STRING`) hoặc một `code` ổn định qua `AttributeConverter`. So sánh các cách và cách trả enum qua API ở câu [Lưu enum xuống DB và trả qua API](/interview/jpa-hibernate/enum-persistence-db-api/).

## Câu hỏi nối tiếp

- **Enum implement interface được không?** Được; mỗi hằng còn có thể override method abstract riêng (constant-specific body), hợp cho strategy nhỏ.
- **Vì sao `Locale.ROOT` trong `toUpperCase`?** Tránh bẫy locale Thổ Nhĩ Kỳ (`i` → `İ`).
- **Bẫy:** "Lưu `ordinal()` cho gọn." Thêm một hằng vào giữa là dữ liệu cũ sai nghĩa.
