---
title: "Java có những primitive type nào? Giá trị mặc định của biến và phần tử mảng là gì?"
level: junior
access: pro
order: 210
subtopic: types-operators
tags: [primitives, types]
posts: [bien-va-kieu-du-lieu-java, mang-va-chuoi-java]
related: [java-wrapper-autoboxing-integer-cache, java-type-casting-widening-narrowing, java-stack-vs-heap-memory]
quiz:
  question: "Trong một method: `int count; System.out.println(count);`. Kết quả?"
  options:
    - "In `0`, vì mọi biến `int` mặc định là `0`"
    - "In `null`, vì biến chưa được gán giá trị"
    - "Lỗi biên dịch: biến cục bộ chưa được gán"
    - "Ném `NullPointerException` lúc chạy"
  answer: 2
  why: "Chỉ field và phần tử mảng mới có giá trị mặc định (`0`, `false`, `null`). Biến cục bộ phải được gán chắc chắn trước khi đọc, nếu không compiler báo lỗi."
  wrong:
    - "Giá trị mặc định `0` chỉ có ở field và phần tử mảng; biến cục bộ thì không có."
    - "`int` là primitive nên không bao giờ là `null`, và code này còn chưa biên dịch được để chạy."
    - "Primitive không thể gây `NullPointerException`; lỗi bị chặn từ lúc biên dịch, chưa tới lúc chạy."
---

## Trả lời ngắn

Java có tám primitive type, lưu thẳng giá trị. Field và phần tử mảng chưa gán thì có giá trị mặc định, biến cục bộ thì không.

```mermaid
flowchart TD
  A["Biến chưa gán"] --> B["Field hoặc phần tử mảng"]
  A --> C["Biến cục bộ"]
  B -->|"JVM xoá về 0"| D["0, false, null"]
  C -->|"definite assignment"| E["Lỗi biên dịch<br/>nếu đọc trước khi gán"]
```

**3 ý phải nói:**

1. `String` là class, không nằm trong tám kiểu này.
2. Field mặc định `0`, `false`, `null`.
3. ID dùng `long`: `int` tràn ở khoảng 2,1 tỉ.

## 1. Biến cục bộ phải gán trước khi đọc

`javac` báo `variable x might not have been initialized` ở dòng cuối của đoạn dưới, trong khi hai mảng phía trên chưa ai gán gì mà vẫn có giá trị.

```java
int[] a = new int[3];      // [0, 0, 0]
String[] s = new String[2]; // [null, null]
int x;
System.out.println(x);      // lỗi biên dịch: chưa gán
```

Khi cấp phát object hay mảng, JVM xoá vùng nhớ đó về 0. Số đọc ra `0`, `boolean` ra `false`, tham chiếu ra `null`. Biến cục bộ không được dọn sẵn như vậy, nên compiler bắt bạn gán trước khi đọc.

## 2. Tám primitive type và kích thước

| Kiểu | Kích thước | Ghi chú |
|---|---|---|
| `byte`, `short` | 8, 16 bit | số nhỏ |
| `int` | 32 bit | khoảng ±2,1 tỉ |
| `long` | 64 bit | số rất lớn, hậu tố `L` |
| `float`, `double` | 32, 64 bit | số thực, có sai số |
| `char` | 16 bit | một đơn vị UTF-16; emoji cần hai |
| `boolean` | tuỳ JVM | `true`/`false` |

Số nguyên bình thường thì `int`, còn ID và thời gian tính bằng ms thì `long`. Tiền đừng để `double` vì có sai số.

## 3. Cột DB cho phép NULL thì map vào `Integer`

Biến `int` giữ chính con số, lúc nào cũng phải là một số nào đó, nên không ghi được "chưa nhập". Biến `Integer` giữ địa chỉ tới object trên heap, và địa chỉ thì có thể là `null`. Mọi kiểu tham chiếu khác, như `String` hay mảng, cũng vậy.

## Câu hỏi nối tiếp

- **Field `Integer count` mặc định là gì?** `null`; đem ra cộng trừ sẽ ném `NullPointerException`.
- **`char` có phải số không?** Có, `'a' + 1` ra `98`.
- **Bẫy:** Đừng đoán `boolean` chiếm 1 bit. Kích thước tuỳ JVM, và trong mảng nó thường tốn 1 byte, nên mảng một triệu phần tử mất khoảng 1 MB.
