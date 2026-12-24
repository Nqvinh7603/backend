---
title: "== và equals khác nhau thế nào? So sánh chuỗi, mảng và enum ra sao cho đúng?"
level: junior
access: pro
order: 310
subtopic: strings-equality
tags: [equality, string, arrays]
posts: [bat-bien-equals-hashcode-va-final, mang-va-chuoi-java]
related: [equals-hashcode-contract, java-string-immutability-string-pool, java-wrapper-autoboxing-integer-cache]
quiz:
  question: "`String a = \"hi\"; String b = new String(\"hi\");` Hai biểu thức `a == b` và `a.equals(b)` ra gì?"
  options:
    - "`true` và `true`"
    - "`false` và `true`"
    - "`false` và `false`"
    - "`true` và `false`"
  answer: 1
  why: "`==` so identity: `a` là literal trong pool, `b` là object mới trên heap. `equals` của `String` so nội dung nên ra `true`."
  wrong:
    - "`new String(\"hi\")` luôn tạo object mới trên heap, khác object literal trong pool, nên `a == b` là `false`."
    - "`String` đã override `equals` để so nội dung, mà cả hai đều là `hi`, nên `equals` ra `true`."
    - "Ngược lại: hai object khác nhau nên `==` là `false`, còn nội dung giống nhau nên `equals` là `true`."
---

## Trả lời ngắn

`==` hỏi "**có phải cùng một object không**" (số nguyên thuỷ thì so giá trị). `equals` hỏi "**nội dung có bằng nhau không**".

```mermaid
flowchart TD
  A["So hai giá trị"] --> B["Primitive hoặc enum?"]
  B -->|"có"| C["Dùng =="]
  B -->|"không"| D["Là mảng?"]
  D -->|"có"| E["Arrays.equals<br/>hoặc deepEquals"]
  D -->|"không"| F["equals<br/>hoặc Objects.equals"]
```

**3 ý phải nói:**

1. Chuỗi so bằng `equals`, không bằng `==`.
2. Mảng so bằng `Arrays.equals`.
3. Enum so bằng `==` là đúng và an toàn.

## 1. `==` so cái gì?

Giống hai người cầm hai tờ giấy ghi cùng chữ: `==` hỏi "có phải **cùng một tờ** không", `equals` hỏi "chữ có giống nhau không".

```java
String a = "hi";
String b = new String("hi");
a == b;        // false (hai object khác nhau)
a.equals(b);   // true (cùng nội dung)
```

## 2. So từng kiểu thế nào cho đúng?

| Kiểu | Cách so | Ghi chú |
|---|---|---|
| `String` | `a.equals(b)` | `"hi".equals(input)` không lỗi khi `input` là `null` |
| Có thể `null` cả hai | `Objects.equals(x, y)` | không ném lỗi |
| Mảng | `Arrays.equals(p, q)` | `p.equals(q)` chỉ so địa chỉ |
| Enum | `status == Status.ACTIVE` | mỗi hằng chỉ có một object |

## 3. Vì sao `"hi" == "hi"` lại ra `true`?

Chuỗi viết thẳng trong code dùng chung một object (string pool), nên `==` tình cờ đúng. Chuỗi đọc từ request là object mới, `==` sẽ sai.

## Câu hỏi nối tiếp

- **Class tự viết thì `equals` so gì?** Mặc định giống `==`; muốn so nội dung phải override `equals` và `hashCode`.
- **So không phân biệt hoa thường?** Dùng `equalsIgnoreCase`.
- **Bẫy:** "`==` với String đôi khi đúng nên dùng được." Nó chỉ đúng nhờ string pool, sai với dữ liệu lúc chạy.
