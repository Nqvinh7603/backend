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

Switch expression dùng `case X ->`: **không lọt case** (fall-through), **trả về giá trị**, gom nhiều nhãn một case, và **compiler bắt phủ đủ mọi trường hợp**. Với enum hay sealed type **không có `default`**, thêm hằng mới thì **mọi switch chưa xử lý hằng đó báo lỗi biên dịch**. Có `default` thì hằng mới lặng lẽ rơi vào nhánh mặc định.

## 1. Switch cổ điển bẫy ở đâu?

```java
int fee;
switch (tier) {
    case GOLD: fee = 0; break;
    case SILVER: fee = 10;      // quên break
    default: fee = 20;          // SILVER cũng thành 20
}
```

Quên `break` là chạy lọt sang case sau.

## 2. Switch expression sửa thế nào?

```java
int fee = switch (tier) {
    case GOLD -> 0;
    case SILVER, BRONZE -> 10;
    case NONE -> {
        log.info("no tier");
        yield 20;               // khối nhiều dòng trả giá trị bằng yield
    }
};
```

| Tiêu chí | Cổ điển | Expression |
|---|---|---|
| Lọt case | Có (quên `break`) | Không |
| Trả giá trị | Không | Có |
| Nhiều nhãn một case | Xếp chồng case | `case A, B ->` |
| Bắt phủ đủ | Không | Có |
| Gặp `null` | `NullPointerException` | NPE, trừ khi có `case null` (Java 21) |

## 3. Thêm hằng mới vào enum thì sao?

- **Không có `default`**: mọi switch expression chưa xử lý hằng mới **lỗi biên dịch**, compiler chỉ đúng chỗ cần sửa.
- **Có `default`**: hằng mới rơi vào nhánh mặc định, không ai biết.
- **Enum từ thư viện khác** được nâng cấp mà code bạn không biên dịch lại: gặp hằng lạ lúc chạy thì ném **`MatchException`** (Java 21; trước đó `IncompatibleClassChangeError`), không chạy sai trong im lặng.

## 4. Java 21 thêm gì?

Pattern matching cho switch:
- `case Card c when c.amount() > 1000 ->` (pattern kèm điều kiện);
- `case null ->`;
- kiểm tra đủ với sealed interface.

## Tóm tắt

- `->` không lọt case, trả giá trị, gom nhãn.
- Compiler bắt phủ đủ trường hợp.
- Enum/sealed không có `default`: thêm hằng mới thì lỗi biên dịch ở đúng chỗ.
- Khối nhiều dòng trả giá trị bằng `yield`.

## Câu hỏi nối tiếp

- **Khi nào vẫn để `default`?** Giá trị mở như `String`, `int`, hoặc enum từ hệ thống ngoài mà bạn chủ động muốn nhánh dự phòng (kèm log/metric).
- **Switch statement với `->` có bắt đủ case không?** Chỉ khi dùng pattern hoặc `case null`; với enum thường thì không.
- **`yield` là từ khoá?** Từ khoá theo ngữ cảnh, chỉ có nghĩa trong khối của switch expression.
- **Bẫy:** "Luôn thêm `default` cho chắc." Với enum/sealed, `default` che mất lỗi khi thêm trường hợp mới.
