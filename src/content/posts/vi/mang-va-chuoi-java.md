---
title: "Java cơ bản: mảng và chuỗi"
description: "Vì sao so sánh hay copy nhầm địa chỉ thay cho nội dung sinh bug chỉ hiện trên production: mảng là khối ô liền nhau, chuỗi immutable, ==/equals, copy nông, StringBuilder, split và locale; cách duyệt code AI viết có mảng và chuỗi."
date: 2026-11-17
area: java-core
level: junior
access: free
kind: concept
series: backend-fundamentals
tags: [arrays, multidimensional-arrays, jagged-arrays, string, stringbuilder]
---

> Cụm bài **Java cơ bản**: [1. JVM và JDK](/posts/java-co-ban) · [2. Hello World và ba loại lỗi](/posts/hello-world-va-ba-loai-loi-java) · [3. Biến và kiểu dữ liệu](/posts/bien-va-kieu-du-lieu-java) · [4. Toán tử và rẽ nhánh](/posts/toan-tu-va-re-nhanh-java) · [5. Vòng lặp và hàm](/posts/java-co-ban-phan-2) · **6. Mảng và chuỗi**

:::summary
```mermaid
flowchart LR
  A["Biến a"] --> O["Object trên heap"]
  B["Biến b = a"] --> O
  C["Biến c = copy"] --> O2["Object khác,<br/>cùng nội dung"]
```

- Biến mảng và biến chuỗi chỉ giữ địa chỉ: `==` so địa chỉ, `equals` (hay `Arrays.equals`) so nội dung.
- Mảng là khối ô liền nhau, cố định kích thước: truy cập theo chỉ số O(1), cần co giãn thì dùng `ArrayList`.
- `clone()`, `Arrays.copyOf` chỉ copy nông: mảng 2D copy xong vẫn dùng chung các hàng.
- `String` immutable: nối trong vòng lặp dùng `StringBuilder`, không dùng `+=`.
- Ba bẫy của `String`: `split` nhận regex và bỏ chuỗi rỗng ở cuối, `toUpperCase()` phụ thuộc locale, `length()` đếm đơn vị UTF-16.

**Đọc tiếp nếu:** bạn duyệt code AI viết có `split`, `==` hay `+=` trong vòng lặp.
:::

::::sheet
### Mảng là gì
**Mảng** là khối ô nhớ **liền nhau**, kích thước cố định, cùng kiểu, chỉ số từ 0 tới `length - 1`. Nhờ liền nhau nên truy cập theo chỉ số là **O(1)**.

```java
int[] ids = new int[3];      // {0, 0, 0}
int[] primes = {2, 3, 5, 7};
primes.length;               // 4: field, không có ()
primes[4];                   // ArrayIndexOutOfBounds
// mặc định: 0, false, '\u0000', null
```

### Mảng hai chiều
Mảng 2D là **mảng của các mảng**: mỗi hàng là một object riêng, nên các hàng có thể dài khác nhau (**răng cưa**). Duyệt theo hàng nhanh hơn vì ô trong hàng nằm liền nhau.

```mermaid
flowchart TD
  T["int[][] triangle"] --> R0["hàng 0: 1 ô"]
  T --> R1["hàng 1: 2 ô"]
  T --> R2["hàng 2: 3 ô"]
  T --> R3["hàng 3: 4 ô"]
```

### Tiện ích của Arrays
Mảng không có `equals`, `toString` theo nội dung; dùng lớp `Arrays`. Mọi kiểu copy đều là **copy nông**.

| Việc | Cách đúng |
| --- | --- |
| So sánh nội dung | `Arrays.equals`, `deepEquals` |
| In ra | `Arrays.toString`, `deepToString` |
| Copy | `copyOf`, `clone()`: nông, 2D copy từng hàng |
| Sắp xếp | Primitive: dual-pivot quicksort; object: TimSort |

### String immutable
`String` là class **immutable**: mọi method "sửa" trả chuỗi mới. Suy ra hai quy tắc: so sánh bằng `equals`, nối nhiều lần bằng **`StringBuilder`**.

- `==` đôi khi đúng nhờ string pool; đừng dựa vào.
- Viết `"ACTIVE".equals(status)` để tránh `NullPointerException`.
- `s = s + i` trong vòng lặp: O(n²); `append`: O(1) khấu hao.
- `StringBuffer` có `synchronized`, hầu như không cần.

### Bẫy của String
Vài method trông đơn giản nhưng hành xử khác mong đợi.

| Code | Kết quả |
| --- | --- |
| `"a.b".split(".")` | Mảng rỗng: `split` nhận regex |
| `"title".toUpperCase()` locale Thổ | `"TİTLE"`: dùng `Locale.ROOT` |
| `" Java Basic ".length()` | 12, đếm đơn vị UTF-16 |

### Ghi nhớ
- `length` của mảng, `length()` của String, `size()` của List.
- Cần co giãn thì dùng `ArrayList`, đầy thì nới ~1,5 lần.
- Copy sâu mảng 2D: `clone()` từng hàng.
- Nối vài chuỗi trên một dòng thì cứ dùng `+`.
### Điểm phỏng vấn
- Vì sao duyệt theo hàng nhanh hơn? → Ô trong hàng liền nhau, tận dụng CPU cache.
- `ArrayList.add` O(1) khấu hao vì sao? → Đầy thì nhân dung lượng ~1,5, tổng copy O(n).
- `volatile int[]` có an toàn từng phần tử? → Không, dùng `AtomicIntegerArray`.
### Lỗi thường gặp
- So sánh chuỗi bằng `==`, chạy đúng lúc test, sai trên production.
- In mảng thẳng ra `[I@1b6d3586` thay vì `Arrays.toString`.
- Dùng mảng 3 chiều cho toạ độ điểm: chỉ cần `double[3]` hoặc `record`.
::::

## 1. Vấn đề

Test xanh, nhưng trên production 3.200 đơn kẹt ở `PENDING`: code kiểm `status == "ACTIVE"`, mà chuỗi đọc từ JSON là object khác với literal trong code. Cùng tháng, file CSV 50.000 dòng nối bằng `+=` mất 3 giây mỗi lần xuất.

## 2. Ý chính

Mảng và chuỗi là **object**; biến chỉ giữ **địa chỉ**. So sánh, copy hay "sửa" mà không phân biệt địa chỉ với nội dung là sinh bug chỉ hiện với dữ liệu thật.

| Câu hỏi | Java | Ngôn ngữ khác |
| --- | --- | --- |
| So **địa chỉ** hay **nội dung** | `==` so địa chỉ, `equals` so nội dung | Python `is` / `==`; JavaScript so mảng theo địa chỉ |
| Copy **nông** hay **sâu** | `clone()` chỉ copy lớp ngoài | JavaScript `[...a]`, Python `list(a)` cũng nông |
| Chuỗi **immutable** | mọi `String` | Python, JavaScript, Go, C#: nối lặp là O(n²) |

**Mảng** nằm liền nhau nên địa chỉ phần tử `i` tính thẳng ra: O(1), duyệt tuần tự tận dụng CPU cache. Cái giá là kích thước cố định. Mảng 2D trong Java là **mảng của các mảng**: mỗi hàng là object riêng, nên `clone()` chỉ copy lớp ngoài.

`==` giữa hai chuỗi đôi khi "tình cờ" đúng vì JVM dùng chung object cho các literal giống nhau (**string pool**). Chuỗi đọc từ request, JSON, DB thì không.

### 2.1 Dùng gì khi nào?

| Lựa chọn | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Mảng (`int[]`) | kích thước biết trước, dữ liệu số lớn, vòng lặp nóng | số phần tử thay đổi |
| `ArrayList` | danh sách co giãn, API trả về | triệu số nguyên trên đường nóng (boxing) |
| `==` | so `null`, enum, primitive | so nội dung chuỗi, mảng |
| `clone()`, `Arrays.copyOf` | mảng một chiều primitive | mảng 2D, mảng object có thể bị sửa |
| `StringBuilder` | nối trong vòng lặp | vài chuỗi trên một dòng (`+` dễ đọc hơn) |
| `split` tự viết | định dạng đơn giản bạn kiểm soát | CSV, log có dấu phân cách trong giá trị |

## 3. Trong Java

```java
String status = new String("ACTIVE");          // như chuỗi đọc từ JSON
status == "ACTIVE";                            // false: hai object
"ACTIVE".equals(status);                       // true; hằng số bên trái tránh NPE

int[][] grid = {{1, 2}, {3, 4}};
int[][] shallow = grid.clone();                // dùng chung hàng: sửa shallow[0][0] là sửa grid
int[][] deep = Arrays.stream(grid).map(int[]::clone).toArray(int[][]::new);
Arrays.deepToString(grid);                     // "[[1, 2], [3, 4]]"; in thẳng ra "[[I@..."

StringBuilder sb = new StringBuilder();
for (String line : lines) sb.append(line).append('\n');

"a,b,,c,,".split(",");                         // [a, b, , c]: bỏ chuỗi rỗng ở cuối
"a,b,,c,,".split(",", -1);                     // [a, b, , c, , ]
"a.b".split(".");                              // mảng rỗng: "." là regex, phải "\\."
"title".toUpperCase(Locale.ROOT);              // "TITLE" trên mọi máy
```

Ngôn ngữ khác: Go dùng `strings.Builder` và `slices.Clone`; C# có `StringBuilder` và `StringComparison.Ordinal`.

::::deep[Vài chi tiết về mảng và String]
- **Mặc định**: phần tử mảng là `0`, `false`, `'\u0000'` hoặc `null`. `array.length` là field; `string.length()` là method. Ngoài `[0, length)` ném `ArrayIndexOutOfBoundsException`.
- **Mảng răng cưa**: các hàng dài khác nhau được (`new int[4][]`), nên vòng lặp dùng `grid[r].length`. Duyệt theo hàng nhanh hơn theo cột.
- **Hàm nhận mảng** và sửa phần tử thì caller thấy thay đổi: biến được truyền theo giá trị, nhưng giá trị đó là địa chỉ.
- **`strip()`** (Java 11) hiểu khoảng trắng Unicode, nên dùng thay `trim()`; `isBlank()`, `repeat()` cũng từ Java 11.
- **`toUpperCase()` không tham số** dùng locale của JVM: locale tiếng Thổ cho `"title".toUpperCase()` ra `"TİTLE"`. So key, header HTTP, tên enum thì luôn `Locale.ROOT`.
- **`length()`** đếm đơn vị UTF-16: một emoji là 2.
- **`StringBuffer`** giống `StringBuilder` nhưng mọi method `synchronized`; hầu như không cần.
::::

## 4. Làm việc với AI

**Giao cho AI:** sinh input khó cho test (chuỗi rỗng, chỉ khoảng trắng, emoji, giá trị có dấu phẩy, locale `tr-TR`), viết hàm copy sâu.

**Tự kiểm:**

- [ ] Không có `==` hay `!=` giữa hai `String` hoặc hai mảng; tìm `== "` trên cả repo.
- [ ] `clone()`, `Arrays.copyOf` trên mảng 2D hay mảng object có lý do rõ.
- [ ] Không `+=` chuỗi trong vòng lặp có thể chạy hàng nghìn lần.
- [ ] Mỗi `split` đã xét regex (`.`, `|`) và chuỗi rỗng ở cuối.
- [ ] CSV, JSON, URL đọc bằng thư viện, không `split` tự viết.

## 5. Bài tập

### Bài 1: Duyệt "undo" cho game caro

AI mô tả "lưu bản sao độc lập của bàn cờ mỗi nước đi". Undo xong, bàn cờ vẫn còn quân vừa đánh. Tìm lỗi, nêu test, sửa.

```java
void play(int r, int c, char who) {
    history.push(board.clone());   // char[3][3] board
    board[r][c] = who;
}
void undo() { board = history.pop(); }
```

::::deep[Lời giải Bài 1]
`board.clone()` trên `char[][]` chỉ copy mảng ngoài: bản sao và `board` dùng chung ba hàng. `board[r][c] = who` sửa luôn bản trong lịch sử.

Test: bàn trống, `play(0, 0, 'X')`, `undo()`, kiểm `board[0][0] == ' '`: đỏ với code hiện tại.

Sửa: `history.push(Arrays.stream(board).map(char[]::clone).toArray(char[][]::new))`. Hoặc chỉ lưu nước đi (`record Move(int r, int c)`), undo bằng cách xoá ô đó: ít bộ nhớ hơn, hết câu hỏi nông hay sâu.
::::

### Bài 2: Đọc sự cố locale

Service chạy đúng ở staging, lên server mới thì mọi request có header `X-Title-Mode: title` bị từ chối. Code: `if (mode.toUpperCase().equals("TITLE"))`. Server mới cài locale `tr_TR`. Chẩn đoán và sửa.

::::deep[Lời giải Bài 2]
- Với locale tiếng Thổ, `"title".toUpperCase()` ra `"TİTLE"` (chữ I có chấm), không bằng `"TITLE"`.
- **15 phút:** đặt `-Duser.language=en` hoặc `LANG` của container về `C.UTF-8`, restart.
- **Sửa gốc:** `mode.equalsIgnoreCase("title")` hoặc `toUpperCase(Locale.ROOT)`; thêm test chạy với `Locale.setDefault(Locale.forLanguageTag("tr-TR"))`.
::::

## Tóm tắt

- `==` so địa chỉ, `equals` so nội dung; hằng số bên trái.
- Mảng O(1) theo chỉ số, cố định kích thước; co giãn thì `ArrayList`.
- `clone()` chỉ copy nông; mảng 2D phải copy từng hàng.
- Nối trong vòng lặp dùng `StringBuilder`.
- `split` nhận regex; chuỗi kỹ thuật dùng `Locale.ROOT`.

Đọc tiếp: [Wrapper, BigDecimal và String](/posts/wrapper-bigdecimal-va-string).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu dùng khi phỏng vấn |
| --- | --- | --- | --- |
| contiguous memory | /kənˈtɪɡjuəs/ | bộ nhớ liền kề | "Arrays use contiguous memory, which makes them cache-friendly." |
| jagged array | /ˈdʒæɡɪd/ | mảng răng cưa | "A 2D array in Java can be jagged because each row is a separate array." |
| amortized | /ˈæmərtaɪzd/ | khấu hao (chi phí trung bình) | "ArrayList add is amortized O(1)." |
| index | /ˈɪndeks/ | chỉ số | "Array indexes start at zero and go up to length minus one." |
| out of bounds | /aʊt əv baʊndz/ | vượt ngoài phạm vi | "Reading index 5 of a five-element array throws an out-of-bounds exception." |
| shallow copy | /ˈʃæloʊ ˈkɑːpi/ | bản sao nông | "Arrays.copyOf makes a shallow copy, so nested arrays are still shared." |
| immutable | /ɪˈmjuːtəbl/ | bất biến | "Strings are immutable, so every concatenation creates a new object." |
| row-major order | /roʊ ˈmeɪdʒər/ | duyệt theo hàng trước | "Iterating in row-major order is faster because each row is contiguous." |
| two-pointer technique | | kỹ thuật hai con trỏ | "I check symmetry with the two-pointer technique in O(1) extra space." |

Muốn đọc thêm: sách *Introduction to Java Programming and Data Structures* (Y. Daniel Liang, bản 11) là một tài liệu tốt.
