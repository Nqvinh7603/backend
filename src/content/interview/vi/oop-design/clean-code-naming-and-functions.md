---
title: "Clean code là gì? Đặt tên, viết hàm và comment thế nào cho tốt?"
level: junior
access: free
order: 240
tags: [clean-code, naming, readability]
posts: [clean-code-dat-ten-ham-va-luong-dieu-khien, clean-code-loi-boundary-va-refactor]
related: [code-complexity-and-dry, clean-exception-handling-business-errors, refactoring-legacy-code-safely]
---

## Trả lời ngắn

Clean code là code người khác đọc hiểu và sửa an toàn nhanh — code được đọc nhiều gấp nhiều lần được viết, nên chi phí bảo trì là chi phí chính của doanh nghiệp. Các thói quen cốt lõi: tên nói rõ ý định, hàm ngắn làm một việc ở một mức trừu tượng, guard clause thay vì lồng `if`, tách command khỏi query, và comment giải thích *vì sao* chứ không lặp lại *làm gì*.

## Giải thích sâu

### Đặt tên
- Tên theo nghiệp vụ: `overdueInvoices` thay vì `list2`; đơn vị trong tên: `timeoutMs`, `amountVnd`.
- Boolean đọc như câu hỏi đúng/sai: `isActive`, `hasPermission`, `canRefund`; tránh phủ định (`isNotDisabled`) và tên mơ hồ (`flag`, `status`).
- Method là động từ (`calculateTax`), class là danh từ cụ thể (tránh `Manager`, `Helper`).

### Guard clause
```java
Money refund(Order o) {
    if (o == null) throw new IllegalArgumentException("order is null");
    if (!o.isPaid()) return Money.ZERO;
    if (o.isRefunded()) throw new AlreadyRefundedException(o.id());
    return o.total().minus(o.fee());     // happy path không bị lồng
}
```

### Command Query Separation
Method hoặc *thay đổi state* (command, trả `void`) hoặc *trả lời câu hỏi* (query, không side effect), không làm cả hai. Ngoại lệ chấp nhận được khi tách ra gây race: `Queue.poll()`, `AtomicInteger.incrementAndGet()`, `Map.putIfAbsent`, hoặc `save()` trả entity vừa lưu.

### Khi nào viết comment
Nên: lý do của quyết định không hiển nhiên ("ngân hàng X yêu cầu làm tròn xuống"), cảnh báo hệ quả, link ticket/RFC, Javadoc cho API công khai, `TODO` có ticket. Không nên: diễn lại code, code bị comment-out (git đã lưu), comment lỗi thời — tệ hơn không có. Trước khi comment, thử đổi tên hoặc tách hàm để code tự nói.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nói về giá trị kinh doanh: onboarding nhanh, ít bug khi sửa, ước lượng chính xác hơn.
- Tự động hoá phần cơ học: formatter (Spotless), linter (Checkstyle, SonarQube) để code review tập trung vào thiết kế.
- Senior: clean code là sự đánh đổi với deadline; bạn để lại nợ có chủ đích và ghi rõ.
- **Hiểu lầm thường gặp:** "Hàm càng ngắn càng tốt". Chia quá vụn khiến phải nhảy qua nhiều hàm nông; mục tiêu là hàm *sâu*, interface đơn giản.
