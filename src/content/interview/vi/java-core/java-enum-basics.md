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

Enum là tập giá trị cố định, như trạng thái đơn hàng, được compiler kiểm tra. Mỗi hằng chỉ có một object nên so bằng `==`.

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

## 1. Enum chặn giá trị sai lúc biên dịch

Gõ nhầm `order.setStatus("PIAD")` vẫn biên dịch được nếu tham số là `String`. Đơn đó nằm trong database với trạng thái không ai lọc ra được, tới khi khách hỏi mới biết. Đổi tham số sang `OrderStatus` thì gõ `OrderStatus.PIAD` là đỏ ngay trong IDE.

Thêm trạng thái mới cũng đỡ sót. `switch` dạng biểu thức mà thiếu một hằng, lại không có `default`, thì không biên dịch được.

## 2. Constructor và field của enum

Enum có constructor, và nó luôn `private`. Java tự gọi đúng một lần cho mỗi hằng khi nạp class, bạn không `new` thêm được.

```java
enum OrderStatus {
    PENDING("P"), PAID("D");
    private final String code;
    OrderStatus(String code) { this.code = code; }
}
```

Nhờ vậy `PAID` luôn đi cùng mã `"D"`, khỏi cần một `Map` tra mã để riêng ở chỗ khác.

## 3. Parse enum từ input bằng `valueOf`

```java
OrderStatus.valueOf("paid");   // IllegalArgumentException
OrderStatus.valueOf(input.trim().toUpperCase(Locale.ROOT)); // chuẩn hoá trước
```

`valueOf` so đúng từng ký tự, nên client gửi `paid` viết thường thì không khớp `PAID`. Hãy `trim` và viết hoa trước. Vẫn không khớp thì bắt `IllegalArgumentException`, trả 400 kèm các giá trị hợp lệ; để lọt ra ngoài là thành 500, trông như server hỏng.

Phần lưu xuống database và trả qua API nằm ở câu [Lưu enum xuống DB và trả qua API](https://steelreed.com/interview/jpa-hibernate/enum-persistence-db-api/).

## Câu hỏi nối tiếp

- **Vì sao dùng `Locale.ROOT`?** Máy cài tiếng Thổ Nhĩ Kỳ đổi `paid` thành `PAİD`, chữ İ có chấm, `valueOf` không khớp.
- **Enum có làm singleton được không?** Được, một hằng duy nhất là xong, an toàn cả với nhiều thread, reflection lẫn serialization.
- **Bẫy:** `ordinal()` chỉ là số thứ tự. Lưu nó rồi có người chèn `CANCELLED` lên trước `PAID`, mọi đơn đã trả tiền trong database thành đơn huỷ.
