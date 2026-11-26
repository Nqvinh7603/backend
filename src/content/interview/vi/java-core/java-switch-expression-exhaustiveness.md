---
title: "Switch expression (Java 14+) hơn switch cổ điển ở đâu? Thêm hằng mới vào enum thì chuyện gì xảy ra?"
level: mid
access: free
order: 270
tags: [switch, enum, java-21]
posts: [toan-tu-va-re-nhanh-java, enum-va-nested-class]
related: [java-enum-basics, sealed-interface-vs-enum]
---

## Trả lời ngắn

Switch expression dùng `case X ->` nên không lọt case (fall-through), trả về được giá trị, gom nhiều nhãn trong một case, và compiler bắt buộc phủ đủ mọi trường hợp. Với enum hay sealed type, nếu không có `default`, thêm một hằng mới sẽ làm mọi switch chưa xử lý hằng đó báo lỗi biên dịch, tức compiler chỉ cho bạn chính xác chỗ cần sửa. Có `default` thì mất lợi ích đó: hằng mới lặng lẽ rơi vào nhánh mặc định.

## Giải thích sâu

```java
// cổ điển: quên break là lọt sang case sau
int fee;
switch (tier) {
    case GOLD: fee = 0; break;
    case SILVER: fee = 10;          // quên break
    default: fee = 20;              // SILVER cũng thành 20
}

// expression: không lọt case, phải phủ đủ
int fee = switch (tier) {
    case GOLD -> 0;
    case SILVER, BRONZE -> 10;
    case NONE -> {
        log.info("no tier");
        yield 20;                   // khối nhiều dòng trả giá trị bằng yield
    }
};
```

Exhaustiveness hoạt động khi biên dịch. Nếu enum nằm ở thư viện khác được nâng cấp mà code của bạn không biên dịch lại, lúc chạy gặp hằng lạ thì switch expression ném `MatchException` (Java 21; trước đó `IncompatibleClassChangeError`) thay vì im lặng chạy sai.

Java 21 thêm pattern matching cho switch: `case Card c when c.amount() > 1000 ->`, `case null ->`, và kiểm tra đủ với sealed interface. Switch cổ điển trên `null` ném `NullPointerException`.

Khi nào vẫn để `default`: giá trị mở như `String`, `int`, hoặc enum từ hệ thống ngoài mà bạn chủ động muốn có nhánh dự phòng (kèm log/metric để biết khi nó xảy ra).

## Mẹo trả lời / Câu hỏi nối tiếp

- Ý Senior: bỏ `default` có chủ đích để biến "quên xử lý trạng thái mới" thành lỗi biên dịch; đây là cách dùng type system để chặn bug nghiệp vụ.
- Hỏi tiếp: "Switch statement với `->` có bắt buộc đủ case không?" → chỉ khi dùng pattern hoặc `null`; với enum thường thì không.
- `yield` chỉ là từ khoá theo ngữ cảnh, dùng trong khối của switch expression.
- **Hiểu lầm thường gặp:** "Luôn thêm `default` cho chắc". Với enum/sealed, `default` che mất cảnh báo khi thêm trường hợp mới.
