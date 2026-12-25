---
status: hidden
title: "Compact object headers ở Java 25 là gì, tiết kiệm được bao nhiêu và có nên bật không?"
level: senior
access: pro
order: 180
subtopic: jvm-internals
tier: extended
tags: [jvm, object-header, memory, java-25, jep-519]
posts: [nang-java-21-len-25, jvm-vung-nho-va-classloader]
related: [jvm-runtime-memory-areas, g1-vs-zgc-gc-tuning, aot-cache-jvm-startup]
quiz:
  question: "JDK 25, 64-bit, compressed class pointer bật. Một `record Point(int x, int y)` chiếm bao nhiêu byte khi bật `-XX:+UseCompactObjectHeaders`?"
  options:
    - "24 byte, vì cờ chỉ đổi cách GC quét object"
    - "16 byte: header 8 + hai int 8"
    - "12 byte: header 4 + hai int 8"
    - "32 byte vì phải căn lề 16 byte"
  answer: 1
  why: "Mặc định header là 12 byte (mark word 8 + class pointer nén 4), cộng 8 byte dữ liệu là 20, căn lề lên 24. Compact headers gộp class pointer vào mark word còn 8 byte, nên 8 + 8 = 16."
  wrong:
    - "24 byte là kích thước khi tắt cờ (header 12 byte). Cờ này thu header còn 8 byte nên object nhỏ lại thật."
    - "Header compact là 8 byte chứ không phải 4, và kích thước object được căn theo bội của 8 nên không thể là 12."
    - "Object căn lề 8 byte theo mặc định, mà 8 + 8 = 16 đã tròn nên không cần đệm thêm."
---

## Trả lời ngắn

Mỗi object có **header** (mark word và con trỏ class). **Compact object headers** (JEP 519, Java 25) gộp lại còn **8 byte thay vì 12**. JDK 25 mặc định **tắt**, từ JDK 27 mặc định **bật**.

| | Mặc định JDK 25 | Compact |
| --- | --- | --- |
| Header | 12 byte | 8 byte |
| `record Point(int x, int y)` | 24 byte | 16 byte |
| Cách bật | | `-XX:+UseCompactObjectHeaders` |

**3 ý phải nói:**

1. Lợi nhất với object nhỏ.
2. JDK 25: hết experimental.
3. Bật trên canary, đo heap và p99.

## 1. Tiết kiệm bao nhiêu?

Giống hộp đựng: đổi vỏ hộp mỏng hơn, món nhỏ được lợi nhiều nhất.

- Đo trên JDK 25: 5 triệu `Point` từ khoảng 24 xuống 16 byte mỗi object (giảm 1/3).
- Object lớn (mảng byte vài KB) gần như không đổi.
- Heap ít đầy hơn thì GC chạy thưa hơn, CPU cho GC giảm theo.

## 2. Khi nào chưa bật?

- Chưa có số đo trước: không biết cờ giúp hay không.
- Đang chạy JDK 21–23: chưa có cờ này; JDK 24 còn experimental.
- Thư viện tự tính offset field bằng `Unsafe` với giả định header 12 byte: phải test kỹ.

## Câu hỏi nối tiếp

- **Có bật mặc định không?** JDK 25 thì không; từ JDK 27 (JEP 534) thì có, muốn tắt dùng `-XX:-UseCompactObjectHeaders`.
- **Có ảnh hưởng `hashCode` hay `synchronized` không?** Hành vi không đổi; JVM chỉ đổi cách xếp bit trong header.
- **Bẫy:** "Header nhỏ hơn thì heap giảm 1/3." Chỉ object nhỏ mới được lợi nhiều; app nhiều mảng lớn giảm ít.
