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

Clean code là code người khác đọc hiểu nhanh và sửa an toàn. Tên nói rõ ý định, hàm làm một việc và thoát sớm, comment giải thích vì sao.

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

## 1. Tên biến theo nghiệp vụ, kèm đơn vị

`if (list2.size() > t)` bắt người sửa bug lần ngược lên tìm xem `list2` chứa gì. Đổi thành `overdueInvoices.size() > maxOverdue` thì đọc tới đâu hiểu tới đó. Con số có đơn vị thì ghi luôn vào tên: `timeoutMs`, `amountVnd`.

Biến boolean nên đọc như câu hỏi, ví dụ `isActive`, `canRefund`; tránh `flag` và dạng phủ định kép `isNotDisabled`. Method dùng động từ (`calculateTax`). Class dùng danh từ cụ thể, tránh `Manager`, `Helper`.

## 2. Guard clause thay cho `if` lồng nhau

Hàm hoàn tiền này loại đơn chưa trả tiền và đơn đã hoàn ngay ở đầu:

```java
Money refund(Order o) {
    if (!o.isPaid()) return Money.ZERO;
    if (o.isRefunded()) throw new AlreadyRefundedException(o.id());
    return o.total().minus(o.fee());   // luồng chính phẳng
}
```

Tới dòng cuối, người đọc chỉ còn phải nghĩ về phép tính. Nếu lồng `if`, họ phải nhớ cả hai điều kiện tới hết hàm.

## 3. Tách command khỏi query

`boolean saveAndCheckValid(u)` vừa ghi DB vừa trả kết quả kiểm tra. Ai gọi nó chỉ để hỏi user có hợp lệ không thì cũng ghi luôn dữ liệu. Tách ra `validate(u)` để hỏi (query) và `save(u)` để ghi (command) là hết nhầm.

Có ngoại lệ hợp lý: `Queue.poll()` hay `incrementAndGet()` vừa đổi vừa trả giá trị, vì tách làm hai lời gọi thì thread khác có thể chen vào giữa.

## Câu hỏi nối tiếp

- **Khi nào viết comment?** Khi lý do không hiển nhiên ("ngân hàng yêu cầu làm tròn xuống"); trước đó thử đổi tên hay tách hàm.
- **Phần cơ học thì sao?** Để formatter và linter (Spotless, Checkstyle) lo, review tập trung vào thiết kế.
- **Bẫy:** Chia hàm càng ngắn càng tốt dễ thành quá tay: người đọc phải nhảy qua cả chục hàm hai dòng mới ghép lại được một luồng.
