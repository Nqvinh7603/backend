---
title: "Tràn số nguyên trong Java xảy ra thế nào, có ném exception không? Phòng tránh ra sao?"
level: mid
access: pro
order: 200
tags: [overflow, numbers]
posts: [hello-world-va-ba-loai-loi-java, bien-va-kieu-du-lieu-java]
related: [java-type-casting-widening-narrowing, java-arithmetic-operators-pitfalls, bigdecimal-money-floating-point]
---

## Trả lời ngắn

Không: phép toán `int`/`long` tràn thì âm thầm quay vòng theo bù hai (`Integer.MAX_VALUE + 1 == Integer.MIN_VALUE`), không có exception. Bẫy kinh điển là `1_000_000 * (1_000_000 + 1) / 2` ra số âm vì phép nhân thực hiện trên `int` trước khi kết quả được dùng. Phòng tránh bằng cách chọn `long` từ đầu, ép một toán hạng sang `long` trước khi nhân, hoặc dùng `Math.addExact`/`multiplyExact` để ném `ArithmeticException` khi tràn.

## Giải thích sâu

```java
int n = 1_000_000;
long wrong = n * (n + 1) / 2;          // -363189984: nhân int tràn rồi mới gán vào long
long right = (long) n * (n + 1) / 2;   // 500000500000
long safe = Math.multiplyExact((long) n, n + 1L) / 2; // ném nếu vượt long

Math.abs(Integer.MIN_VALUE);           // vẫn là -2147483648!
Math.toIntExact(3_000_000_000L);       // ArithmeticException
```

Vì sao quay vòng: CPU cộng nhị phân 32 bit và bỏ bit nhớ ra ngoài; Java chọn ngữ nghĩa này để nhanh và nhất quán trên mọi nền tảng (khác C, nơi tràn số có dấu là undefined behavior).

Các chỗ tràn hay gặp trong production:
- Tính thời gian: `days * 24 * 60 * 60 * 1000` với `int` tràn khi `days` khoảng 25.
- Tiền tính bằng đơn vị nhỏ nhất (VND, cent) nhân số lượng lớn.
- Tính chỉ số giữa trong binary search `(low + high) / 2`.
- `hashCode()` âm khiến `Math.abs(hash) % n` vẫn âm với `MIN_VALUE`; dùng `Math.floorMod`.
- ID `int` tự tăng hết 2,1 tỉ: bảng log, event lâu năm nên dùng `BIGINT`/`long` từ đầu.

## Mẹo trả lời / Câu hỏi nối tiếp

- `float`/`double` không quay vòng mà thành `Infinity`; số quá lớn cần chính xác thì dùng `BigInteger`/`BigDecimal`.
- Ý Senior: nêu sự cố thật kiểu ID hết dải `int` hoặc bộ đếm âm, và cách giám sát (alert khi sequence vượt 70% dải).
- Hằng số thời gian nên dùng `Duration`/`TimeUnit` thay vì tự nhân.
- **Hiểu lầm thường gặp:** "Gán kết quả vào `long` là đủ". Phép tính vẫn chạy trên `int` nếu cả hai toán hạng đều là `int`.
