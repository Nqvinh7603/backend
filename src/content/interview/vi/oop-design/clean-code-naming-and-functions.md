---
title: "Clean code là gì? Đặt tên, viết hàm và comment thế nào cho tốt?"
level: junior
access: pro
order: 610
subtopic: clean-code
tags: [clean-code, naming, readability]
posts: [clean-code-dat-ten-ham-va-luong-dieu-khien, clean-code-loi-boundary-va-refactor]
related: [code-complexity-and-dry, clean-exception-handling-business-errors, refactoring-legacy-code-safely]
quiz:
  question: "Hàm `boolean saveAndCheckValid(User u)` vừa ghi DB vừa trả kết quả kiểm tra. Theo clean code, vấn đề chính là gì?"
  options:
    - "Trộn command và query: một hàm nên làm một trong hai"
    - "Tên quá dài, nên rút lại thành `save` cho gọn"
    - "Thiếu comment mô tả từng dòng trong hàm làm gì"
    - "Nên trả `Boolean` thay vì `boolean` cho rõ nghĩa"
  answer: 0
  why: "Một hàm là command (đổi state) hoặc query (trả dữ liệu), không cả hai. Comment lặp lại code làm gì không giúp; comment nên giải thích vì sao."
  wrong:
    - "Rút tên thành `save` chỉ giấu việc hàm còn kiểm tra; vấn đề là hàm làm hai việc, không phải tên dài."
    - "Comment từng dòng chỉ lặp lại code. Comment nên nói vì sao, và nó không sửa được hàm làm hai việc."
    - "`Boolean` chỉ thêm khả năng `null`, không rõ nghĩa hơn, và hàm vẫn vừa ghi vừa kiểm tra."
---

## Trả lời ngắn

**Clean code** là code **người khác đọc hiểu và sửa an toàn, nhanh**. Cốt lõi: **tên rõ ý định**, **hàm làm một việc**, **thoát sớm**, **comment nói vì sao**.

```mermaid
flowchart TD
  N["Tên nói rõ ý định?"] --> F["Hàm làm một việc?"]
  F --> G["Guard clause, không lồng if?"]
  G --> C["Command hoặc query?"]
  C --> W["Comment nói vì sao?"]
```

**3 ý phải nói:**

1. Tên theo nghiệp vụ, có đơn vị.
2. Một hàm là command hoặc query.
3. Comment giải thích vì sao, không lặp code.

## 1. Đặt tên thế nào?

Tên tốt giống nhãn hộp đồ khi chuyển nhà: đọc nhãn là biết bên trong, không cần mở.
- `overdueInvoices` thay vì `list2`; ghi đơn vị: `timeoutMs`, `amountVnd`.
- Boolean đọc như câu hỏi: `isActive`, `canRefund`; tránh `flag`, `isNotDisabled`.
- Method là động từ (`calculateTax`), class là danh từ cụ thể (tránh `Manager`, `Helper`).

## 2. Guard clause là gì?

Kiểm tra trường hợp đặc biệt **ở đầu hàm** rồi thoát sớm, luồng chính không bị lồng.

```java
Money refund(Order o) {
    if (!o.isPaid()) return Money.ZERO;
    if (o.isRefunded()) throw new AlreadyRefundedException(o.id());
    return o.total().minus(o.fee());   // luồng chính phẳng
}
```

## 3. Command và query là gì?

Một hàm **hoặc đổi dữ liệu** (command), **hoặc trả lời câu hỏi** (query), không cả hai.
- `boolean saveAndCheckValid(u)` trộn cả hai: tách thành `validate(u)` và `save(u)`.
- Ngoại lệ hợp lý: `Queue.poll()`, `incrementAndGet()`, vì tách ra sẽ bị race condition giữa các thread.

## Câu hỏi nối tiếp

- **Khi nào viết comment?** Khi lý do không hiển nhiên ("ngân hàng yêu cầu làm tròn xuống"); trước đó thử đổi tên hay tách hàm.
- **Phần cơ học thì sao?** Để formatter và linter (Spotless, Checkstyle) lo, review tập trung vào thiết kế.
- **Bẫy:** "Hàm càng ngắn càng tốt." Chia quá vụn bắt người đọc nhảy qua nhiều hàm nông.
