---
title: "== và equals khác nhau thế nào? So sánh chuỗi, mảng và enum ra sao cho đúng?"
level: junior
access: free
order: 90
tags: [equality, string, arrays]
posts: [bat-bien-equals-hashcode-va-final, mang-va-chuoi-java]
related: [equals-hashcode-contract, java-string-immutability-string-pool, java-wrapper-autoboxing-integer-cache]
---

## Trả lời ngắn

Với primitive, `==` so giá trị; với tham chiếu, `==` so identity, tức hai biến có trỏ cùng một object không. `equals` so nội dung theo cách class định nghĩa; mặc định của `Object.equals` cũng chỉ là `==`. Chuỗi so bằng `equals`, mảng so bằng `Arrays.equals` (hoặc `Arrays.deepEquals` cho mảng lồng), còn enum so bằng `==` là đúng và an toàn null.

## Giải thích sâu

```java
String a = "hi";
String b = new String("hi");
a == b;                 // false: hai object khác nhau
a.equals(b);            // true
"hi".equals(input);     // an toàn khi input null
Objects.equals(x, y);   // an toàn khi cả hai có thể null

int[] p = {1, 2}, q = {1, 2};
p.equals(q);            // false: mảng không override equals
Arrays.equals(p, q);    // true
int[][] m1 = {{1}}, m2 = {{1}};
Arrays.deepEquals(m1, m2); // true

status == Status.ACTIVE // enum: mỗi hằng là singleton
```

Vì sao enum dùng `==`: mỗi hằng enum chỉ có đúng một instance trong JVM, `==` vừa nhanh, vừa không ném NPE khi `status` là `null`, vừa được compiler kiểm tra kiểu (so `Status` với `Color` là lỗi biên dịch, còn `equals` thì vẫn biên dịch và luôn `false`).

Chuỗi literal giống nhau thường trỏ cùng object trong string pool nên `"hi" == "hi"` ra `true`, nhưng chuỗi tạo lúc runtime (đọc từ request, nối chuỗi không hằng) là object mới. Đừng để code phụ thuộc vào điều này.

Với class tự viết, muốn so theo nội dung thì phải override `equals` (và `hashCode`); `record` tự sinh sẵn.

## Mẹo trả lời / Câu hỏi nối tiếp

- So không phân biệt hoa thường: `equalsIgnoreCase`; so theo locale hoặc dấu tiếng Việt: `Collator`.
- Hỏi tiếp: "`BigDecimal` thì sao?" → `equals` so cả scale (`2.0` khác `2.00`), so giá trị dùng `compareTo`.
- Ý Senior: bật cảnh báo static analysis (SpotBugs, Error Prone, Sonar) cho `==` trên `String`/wrapper.
- **Hiểu lầm thường gặp:** "`==` với String đôi khi đúng nên dùng được". Nó đúng nhờ string pool, sẽ sai với dữ liệu runtime.
