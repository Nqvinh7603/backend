---
title: "== và equals khác nhau thế nào? So sánh chuỗi, mảng và enum ra sao cho đúng?"
level: junior
access: free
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
---

## Trả lời ngắn

`==` hỏi "**cùng một object không**" (với primitive thì so giá trị). `equals` hỏi "**nội dung có bằng nhau không**", theo cách class tự định nghĩa. Chuỗi so bằng `equals`, mảng bằng `Arrays.equals`, enum bằng `==`.

```mermaid
flowchart TD
  A["So hai giá trị"] --> B["Primitive hoặc enum?"]
  B -->|"có"| C["Dùng =="]
  B -->|"không"| D["Là mảng?"]
  D -->|"có"| E["Arrays.equals<br/>hoặc deepEquals"]
  D -->|"không"| F["equals<br/>hoặc Objects.equals"]
```

**3 ý phải nói:**

1. **`==`**: primitive so giá trị, reference so **identity**; **`equals`** so nội dung khi class override, bản mặc định của `Object` vẫn là `==`.
2. String dùng **`equals`** (hoặc `Objects.equals` khi có thể `null`); mảng dùng **`Arrays.equals`/`deepEquals`**.
3. Enum dùng **`==`**: một instance mỗi hằng, an toàn `null`, compiler kiểm kiểu; `"hi" == "hi"` đúng chỉ nhờ **string pool**.

## 1. `==` so cái gì?

Với **primitive** (`int`, `long`, `char`…), `==` so giá trị. Với **tham chiếu** (reference), `==` so **identity** (danh tính): hai biến có trỏ cùng một object trên heap không.

```java
int x = 5, y = 5;
x == y;                          // true (so giá trị)

String a = "hi";
String b = new String("hi");
a == b;                          // false (hai object khác nhau)
a.equals(b);                     // true (cùng nội dung)
```

## 2. `equals` so cái gì?

`equals` so **nội dung**, nhưng chỉ khi class đã override nó. Bản mặc định `Object.equals` chỉ là `==`.

- **String, Integer, LocalDate…**: đã override, so theo giá trị.
- **Class tự viết**: phải tự override `equals` (và `hashCode`). `record` sinh sẵn cả hai.
- **Mảng**: không override, nên `p.equals(q)` vẫn là so identity.

## 3. So chuỗi, mảng, enum thế nào cho đúng?

| Kiểu | Cách so đúng | Ghi chú |
|---|---|---|
| `String` | `a.equals(b)` | `"hi".equals(input)` an toàn khi `input` là `null` |
| Có thể `null` cả hai | `Objects.equals(x, y)` | Không ném NPE |
| Mảng một chiều | `Arrays.equals(p, q)` | `p.equals(q)` luôn so identity |
| Mảng lồng | `Arrays.deepEquals(m1, m2)` | So cả mảng con |
| Enum | `status == Status.ACTIVE` | Mỗi hằng enum là một instance duy nhất |

```java
int[] p = {1, 2}, q = {1, 2};
p.equals(q);                     // false (mảng không override equals)
Arrays.equals(p, q);             // true
Arrays.deepEquals(new int[][]{{1}}, new int[][]{{1}}); // true
```

## 4. Vì sao enum lại nên dùng `==`?

Mỗi hằng enum chỉ có **đúng một instance** trong JVM, nên `==` cho kết quả đúng. Thêm ba lợi ích:

- **Không ném NPE** khi `status` là `null`.
- **Compiler kiểm kiểu**: so `Status` với `Color` bằng `==` là lỗi biên dịch; `equals` vẫn biên dịch và luôn ra `false`.
- **Nhanh**: chỉ so địa chỉ.

## 5. Vì sao `"hi" == "hi"` lại ra `true`?

Các **literal** giống nhau dùng chung một object trong **string pool**, nên `==` tình cờ đúng. Chuỗi tạo lúc chạy (đọc từ request, nối chuỗi không phải hằng) là object mới, `==` sẽ sai. Đừng để code dựa vào điều này.

```java
"hi" == "hi";                    // true (cùng object trong pool)
String s = readFromRequest();    // "hi"
s == "hi";                       // false (object mới lúc runtime)
```

## Câu hỏi nối tiếp

- **`BigDecimal` thì sao?** `equals` so cả scale: `2.0` khác `2.00`. So giá trị thì dùng `compareTo(...) == 0`.
- **So không phân biệt hoa thường?** `equalsIgnoreCase`. So theo locale hoặc theo dấu tiếng Việt: `Collator`.
- **Làm sao chặn lỗi này trong team?** Bật luật static analysis (SpotBugs, Error Prone, Sonar) cảnh báo `==` trên `String` và wrapper.
- **Bẫy:** "`==` với String đôi khi đúng nên dùng được." Nó đúng nhờ string pool và sẽ sai với dữ liệu lúc runtime.
