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

`==` hỏi có phải cùng một object không, với kiểu nguyên thuỷ thì so giá trị. `equals` hỏi nội dung có bằng nhau không.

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

## 1. Vì sao so chuỗi bằng `==` bị sai

Code viết `if (role == "ADMIN")`. Trong test, `role` cũng được gán `"ADMIN"` viết thẳng, mà các chuỗi viết thẳng giống nhau thì dùng chung một object trong string pool, nên `==` ra `true`. Trên prod, `role` đọc từ request là một object mới. Chữ vẫn là ADMIN nhưng `==` ra `false`, nên admin không vào được.

Dựng lại bằng `new String` là thấy ngay:

```java
String a = "hi";
String b = new String("hi");
a == b;        // false (hai object khác nhau)
a.equals(b);   // true (cùng nội dung)
```

Sửa thành `"ADMIN".equals(role)`. Đặt hằng đứng trước thì `role` có `null` cũng chỉ ra `false`, không ném lỗi.

## 2. Cách so sánh theo từng kiểu dữ liệu

| Kiểu | Cách so | Ghi chú |
|---|---|---|
| `String` | `a.equals(b)` | không phân biệt hoa thường: `equalsIgnoreCase` |
| Có thể `null` cả hai | `Objects.equals(x, y)` | không ném lỗi vì `null` |
| Mảng | `Arrays.equals(p, q)` | mảng lồng nhau: `Arrays.deepEquals` |
| Enum | `status == Status.ACTIVE` | mỗi hằng chỉ có một object |

Mảng hay bị quên nhất. Nó không override `equals`, nên `p.equals(q)` chạy y như `p == q`: hai mảng cùng chứa 1, 2, 3 vẫn ra `false`.

Với enum thì `==` còn lợi hơn `equals`: `status` là `null` không ném lỗi, và so nhầm hai enum khác loại thì compiler báo.

## Câu hỏi nối tiếp

- **Class tự viết thì `equals` so gì?** Mặc định giống `==`; muốn so nội dung phải override cả `equals` và `hashCode`.
- **`Integer` so bằng `==` được không?** Không. Từ -128 tới 127 dùng object có sẵn nên ra `true`, sang 128 là `false`.
- **Bẫy:** Chạy thử thấy `"hi" == "hi"` ra `true` rồi tin là dùng được. Đó là nhờ string pool, gặp chuỗi tạo lúc chạy là sai.
