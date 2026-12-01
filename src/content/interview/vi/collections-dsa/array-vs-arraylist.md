---
title: "Array và ArrayList khác nhau thế nào? Khi nào dùng mảng thường?"
level: junior
access: free
order: 120
subtopic: choose-collection
tags: [collections, arrays, list]
posts: [mang-va-chuoi-java, java-collections-list-set-map]
related: [arraylist-vs-linkedlist, java-collections-framework-overview, java-arrays-length-compare-copy, java-wrapper-autoboxing-integer-cache]
quiz:
  question: "Cần giữ 10 triệu số `int` đo được trong bộ nhớ. So `int[]` với `ArrayList<Integer>`, điều gì đúng?"
  options:
    - "Như nhau: JVM tự lưu `ArrayList<Integer>` thành mảng `int`"
    - "`ArrayList<Integer>` tốn bộ nhớ hơn nhiều vì mỗi số bị boxing"
    - "`int[]` chậm hơn vì mảng không truy cập ngẫu nhiên O(1) được"
    - "Nên dùng `ArrayList<int>`, vừa tự giãn vừa gọn như mảng"
  answer: 1
  why: "`ArrayList` chỉ chứa object nên mỗi `int` thành một `Integer` riêng trên heap, cộng thêm một tham chiếu. Generic Java không nhận kiểu nguyên thuỷ, nên `ArrayList<int>` không biên dịch."
---

## Trả lời ngắn

**Mảng** có **kích thước cố định** và chứa được **kiểu nguyên thuỷ**; **`ArrayList`** là **mảng tự giãn** bọc trong class, nhiều method tiện nhưng **chỉ chứa object** nên số bị **boxing**.

```mermaid
flowchart TD
  Q["Cần lưu một dãy"] --> P{"Nhiều số<br/>nguyên thuỷ?"}
  P -->|"Có"| A["int[] / long[]"]
  P -->|"Không"| F{"Size cố định<br/>hoặc API đòi mảng?"}
  F -->|"Có"| B["Mảng thường"]
  F -->|"Không"| L["ArrayList"]
```

**3 ý phải nói:**

1. **Mảng**: kích thước **cố định**, giữ được **kiểu nguyên thuỷ**, nhanh và gọn bộ nhớ.
2. **`ArrayList`**: tự giãn **~1,5 lần**, nhiều method, chỉ chứa object nên số bị **boxing** (`int` → `Integer`).
3. Mặc định **`ArrayList`**; **mảng** khi dữ liệu số lớn, kích thước biết trước hoặc API bắt buộc.

## 1. Khác nhau ở những điểm nào?

| Tiêu chí | Mảng | `ArrayList` |
|---|---|---|
| Kích thước | cố định khi tạo | tự giãn ~1,5 lần |
| Kiểu nguyên thuỷ | có (`int[]`) | không, phải dùng `Integer` |
| Lấy độ dài | `arr.length` | `list.size()` |
| Method tiện ích | không, dùng class `Arrays` | `add`, `remove`, `contains`… |
| Kiểm tra kiểu | lúc chạy (`ArrayStoreException`) | lúc biên dịch (generics) |

## 2. Kích thước cố định nghĩa là sao?

```java
int[] arr = new int[3];
arr[3] = 1;               // ArrayIndexOutOfBoundsException
arr = Arrays.copyOf(arr, 6);   // muốn lớn hơn: tạo mảng mới rồi copy

List<Integer> list = new ArrayList<>();
list.add(1); list.add(2); // tự giãn, không cần biết trước
```

## 3. Boxing tốn kém thế nào?

- `int[]` 1 triệu phần tử: **~4 MB**, các số nằm liền nhau.
- `ArrayList<Integer>` 1 triệu phần tử: mảng tham chiếu **cộng** 1 triệu object `Integer` (~16 byte mỗi cái), thường **gấp 4–5 lần** bộ nhớ và nhiều cache miss.
- Mỗi lần `add`/`get` có boxing/unboxing; `null` trong list gây `NullPointerException` khi unbox.

## 4. Kiểm tra kiểu khác nhau ra sao?

Mảng **hiệp biến** (covariant): `String[]` gán được cho `Object[]`, lỗi chỉ lộ ra lúc chạy. Generics **bất biến**, compiler chặn từ đầu.

```java
Object[] objs = new String[1];
objs[0] = 42;                       // ArrayStoreException lúc chạy
List<Object> list = new ArrayList<String>();   // lỗi biên dịch
```

## Câu hỏi nối tiếp

- **Đổi qua lại thế nào?** `List.of(arr)` / `Arrays.asList(arr)` cho mảng object, `list.toArray(new User[0])` chiều ngược lại. Mảng `int[]` thì `Arrays.stream(arr).boxed().toList()`.
- **`Arrays.asList(intArray)` trả gì?** `List<int[]>` một phần tử, không phải list các số: bẫy kinh điển.
- **Muốn list số không boxing?** Thư viện như Eclipse Collections hoặc fastutil có `IntArrayList`; JDK chưa có.
- **Bẫy:** "Mảng không có kiểm tra kiểu." Có, nhưng lúc chạy; generics bắt lỗi sớm hơn.

::::deep[Bên trong ArrayList và mảng đa chiều]
- `ArrayList` giữ `Object[] elementData` và `size`; `new ArrayList<>()` dùng chung một mảng rỗng, lần `add` đầu mới cấp 10 ô, sau đó tăng `old + (old >> 1)`.
- `trimToSize()` cắt phần dư sau khi nạp xong; `ensureCapacity(n)` cấp trước để tránh nhiều lần copy.
- Mảng 2D là **mảng của mảng**: mỗi hàng là một object riêng, có thể dài khác nhau (jagged); duyệt theo hàng nhanh hơn theo cột vì dữ liệu mỗi hàng liền nhau.
::::
