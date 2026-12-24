---
title: "Vì sao nên dùng enum thay cho hằng String? Enum có constructor không, parse enum từ input thế nào?"
level: junior
access: pro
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
    - "Ném `IllegalArgumentException`: phải normalize chuỗi trước"
    - "Trả hằng đầu tiên của enum làm mặc định"
  answer: 2
  why: "`valueOf` khớp chính xác tên, phân biệt hoa thường, sai thì ném. Normalize bằng `toUpperCase(Locale.ROOT)` hoặc map theo `code`, input sai trả 400."
  wrong:
    - "`valueOf` khớp đúng từng ký tự của tên hằng, có phân biệt hoa thường."
    - "`valueOf` không bao giờ trả `null`; không khớp tên nào thì nó ném exception."
    - "Enum không có khái niệm hằng mặc định; muốn có fallback thì phải tự viết."
---

## Trả lời ngắn

Enum là **tập giá trị cố định** (như trạng thái đơn hàng) được compiler kiểm tra. Mỗi hằng chỉ có **một object duy nhất**, nên so bằng `==`.

```mermaid
flowchart TD
  A["Input: ' paid '"] -->|"trim, toUpperCase Locale.ROOT"| B["OrderStatus.valueOf"]
  B -->|"hợp lệ"| C["OrderStatus.PAID"]
  B -->|"IllegalArgumentException"| D["Trả 400<br/>kèm giá trị hợp lệ"]
```

**3 ý phải nói:**

1. `valueOf` phân biệt hoa thường, sai thì ném lỗi.
2. Input sai trả 400, không để thành 500.
3. Lưu database bằng tên hoặc mã, không lưu `ordinal()`.

## 1. Enum hơn hằng `String` ở đâu?

Giống chọn trong danh sách thả xuống thay vì gõ tay: không thể gõ sai.

- Method nhận `OrderStatus` thì không truyền nhầm chuỗi được.
- `switch` dạng biểu thức thiếu một hằng là lỗi biên dịch.
- Mỗi hằng mang được dữ liệu và method riêng.

## 2. Enum có constructor không?

Có, nhưng luôn `private`: Java tự tạo mỗi hằng đúng một lần.

```java
enum OrderStatus {
    PENDING("P"), PAID("D");
    private final String code;
    OrderStatus(String code) { this.code = code; }
}
```

## 3. Đọc enum từ input thế nào?

```java
OrderStatus.valueOf("paid");   // IllegalArgumentException
OrderStatus.valueOf(input.trim().toUpperCase(Locale.ROOT)); // chuẩn hoá trước
```

Lưu enum xuống database và trả qua API: xem câu [Lưu enum xuống DB và trả qua API](https://steelreed.com/interview/jpa-hibernate/enum-persistence-db-api/).

## Câu hỏi nối tiếp

- **Vì sao dùng `Locale.ROOT`?** Máy cài tiếng Thổ Nhĩ Kỳ đổi `i` thành `İ`, làm `valueOf` sai.
- **Enum có làm singleton được không?** Được, đó là cách viết singleton an toàn nhất.
- **Bẫy:** "Lưu `ordinal()` cho gọn." Thêm một hằng vào giữa là dữ liệu cũ đổi nghĩa.
