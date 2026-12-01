---
title: "Clean code là gì? Đặt tên, viết hàm và comment thế nào cho tốt?"
level: junior
access: free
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
---

## Trả lời ngắn

**Clean code** là code **người khác đọc hiểu và sửa an toàn, nhanh**. Code được đọc nhiều hơn viết, nên thói quen cốt lõi là **tên rõ ý định**, **hàm làm một việc**, **guard clause** và **comment nói vì sao**.

```mermaid
flowchart TD
  N["Tên nói rõ ý định?"] --> F["Hàm làm một việc?"]
  F --> G["Guard clause, không lồng if?"]
  G --> C["Command hoặc query?"]
  C --> W["Comment nói vì sao?"]
```

**3 ý phải nói:**

1. Clean code = **đọc hiểu và sửa an toàn, nhanh**; chi phí bảo trì là chi phí chính.
2. **Tên theo nghiệp vụ**, có đơn vị (`timeoutMs`), boolean như câu hỏi; **guard clause** giữ happy path phẳng.
3. Một hàm là **command hoặc query**, không cả hai; **comment giải thích vì sao**, không lặp lại code làm gì.

## 1. Đặt tên thế nào?

- **Theo nghiệp vụ**: `overdueInvoices` thay vì `list2`; đơn vị trong tên: `timeoutMs`, `amountVnd`.
- **Boolean đọc như câu hỏi**: `isActive`, `hasPermission`, `canRefund`; tránh phủ định (`isNotDisabled`) và tên mơ hồ (`flag`, `status`).
- **Method là động từ** (`calculateTax`), **class là danh từ cụ thể** (tránh `Manager`, `Helper`).

## 2. Guard clause là gì?

Kiểm tra trường hợp đặc biệt **ở đầu hàm** rồi thoát sớm, để luồng chính không bị lồng.

```java
Money refund(Order o) {
    if (o == null) throw new IllegalArgumentException("order is null");
    if (!o.isPaid()) return Money.ZERO;
    if (o.isRefunded()) throw new AlreadyRefundedException(o.id());
    return o.total().minus(o.fee());     // happy path không bị lồng
}
```

## 3. Command Query Separation là gì?

Method **hoặc thay đổi state** (command, trả `void`), **hoặc trả lời câu hỏi** (query, không side effect), **không làm cả hai**.

Ngoại lệ chấp nhận được khi tách ra gây race: `Queue.poll()`, `AtomicInteger.incrementAndGet()`, `Map.putIfAbsent`, hoặc `save()` trả entity vừa lưu.

## 4. Khi nào viết comment?

| Nên | Không nên |
|---|---|
| Lý do không hiển nhiên ("ngân hàng X yêu cầu làm tròn xuống") | Diễn lại code |
| Cảnh báo hệ quả, link ticket/RFC | Code bị comment-out (git đã lưu) |
| Javadoc cho API công khai, `TODO` có ticket | Comment lỗi thời (tệ hơn không có) |

Trước khi comment, thử **đổi tên hoặc tách hàm** để code tự nói.

## Câu hỏi nối tiếp

- **Giá trị kinh doanh là gì?** Onboarding nhanh, ít bug khi sửa, ước lượng chính xác hơn.
- **Phần cơ học thì sao?** Tự động hoá: formatter (Spotless), linter (Checkstyle, SonarQube), để review tập trung vào thiết kế.
- **Có đánh đổi với deadline không?** Có; để lại nợ có chủ đích và ghi rõ.
- **Bẫy:** "Hàm càng ngắn càng tốt." Chia quá vụn khiến phải nhảy qua nhiều hàm nông; mục tiêu là hàm **sâu** với interface đơn giản.
