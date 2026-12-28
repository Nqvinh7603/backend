---
title: "Java cơ bản: mảng và chuỗi"
description: "3.200 đơn kẹt lại vì so chuỗi bằng ==, một file CSV xuất chậm vì dấu +=, một bàn cờ không lùi được nước đi vì clone. Cả ba đều từ một chuyện: biến chuỗi và biến mảng chỉ giữ địa chỉ."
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
Biến chuỗi và biến mảng giữ địa chỉ của dữ liệu, nên `==` so địa chỉ, còn muốn so nội dung thì dùng `equals` hoặc `Arrays.equals`. Chuỗi tạo rồi không sửa được, vì vậy nối nhiều lần trong vòng lặp thì dùng `StringBuilder`. `clone()` một mảng hai chiều chỉ chép lớp ngoài, hai bản vẫn dùng chung các hàng.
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

Đơn hàng của khách có trạng thái `ACTIVE` thì được duyệt tự động. Test chạy qua hết. Lên bản thật, 3.200 đơn đứng yên ở `PENDING`, dù in trạng thái khách ra thì ai cũng là `ACTIVE`. Chỗ hỏng thu lại còn ba dòng:

```java
String status = new String("ACTIVE");   // giống chuỗi đọc từ request
status == "ACTIVE";                     // false
"ACTIVE".equals(status);                // true
```

## Giống từng chữ nhưng nằm hai nơi

`String` là kiểu dành cho chuỗi ký tự. Biến `status` không chứa sáu chữ cái, nó chứa địa chỉ nơi sáu chữ cái đó nằm trong bộ nhớ. `==` so hai địa chỉ. Chuỗi đọc từ request hay database được dựng mới ở một chỗ riêng, nên `==` trả lời là khác. `equals` thì tới cả hai nơi rồi so từng chữ.

Test không thấy lỗi vì trong test cả hai chuỗi đều gõ thẳng trong code. Java cất những chuỗi như vậy vào một kho chung (string pool), hai chỗ cùng gõ `"ACTIVE"` nhận cùng một địa chỉ, và `==` tình cờ đúng.

So chuỗi thì luôn dùng `equals`. Đặt chuỗi cố định bên trái như dòng cuối ở trên còn được thêm một việc: lỡ `status` là `null`, tức chưa trỏ tới đâu, thì kết quả chỉ là `false`. Viết ngược lại thì chương trình dừng với `NullPointerException`.

## Nối 50.000 dòng CSV

Chuỗi đã tạo thì không sửa được, tiếng Anh gọi là immutable. `name.toUpperCase()` trả về một chuỗi mới viết hoa, còn `name` vẫn như cũ, nên phải gán lại nếu muốn dùng.

Vì không sửa được nên nối chuỗi khá tốn. Với `csv += line`, Java dựng một chuỗi mới, chép toàn bộ phần đã có sang rồi mới thêm dòng mới. Tới dòng 50.000 thì phải chép lại 49.999 dòng trước đó. `StringBuilder` thì giữ một vùng nhớ sửa được và cứ thế ghi tiếp vào cuối:

```java
StringBuilder sb = new StringBuilder();
for (String line : lines) sb.append(line).append('\n');
String csv = sb.toString();
```

Mình chạy thử 50.000 dòng, mỗi dòng hơn 30 ký tự, trên JDK 25: `+=` mất khoảng 2 giây, `StringBuilder` khoảng 4 mili giây. Còn nối ba bốn mẩu trên cùng một dòng thì cứ dùng `+` cho dễ đọc.

## Mảng là một dãy ô đánh số từ 0

Cần giữ nhiều giá trị cùng kiểu thì dùng mảng (array):

```java
int[] scores = {7, 9, 5};
scores[0];                    // 7
scores.length;                // 3
scores[3];                    // ArrayIndexOutOfBoundsException: Index 3 out of bounds for length 3
IO.println(scores);           // [I@4470f8a6
Arrays.toString(scores);      // [7, 9, 5]
```

Các ô nằm sát nhau trong bộ nhớ, nên Java chỉ cần lấy địa chỉ ô đầu cộng thêm là tới ngay ô bất kỳ, mảng dài bao nhiêu cũng vậy. Đổi lại, số ô chốt từ lúc tạo. Giỏ hàng hay danh sách kết quả lúc dài lúc ngắn thì dùng `ArrayList`, nó tự chuyển sang mảng lớn hơn khi đầy. Trong code hằng ngày mình gần như luôn dùng `ArrayList`, mảng để dành cho dãy số lớn hoặc thứ có cỡ biết trước như bàn cờ.

Biến mảng cũng chỉ giữ địa chỉ. In thẳng ra thì thấy thứ như `[I@4470f8a6`, và so nội dung hai mảng phải dùng `Arrays.equals`.

## Hai bàn cờ dính vào nhau

Gán `b = a` là chép địa chỉ, cả hai tên cùng chỉ vào một mảng. Muốn có bản riêng thì phải chép dữ liệu, ví dụ bằng `a.clone()`:

```mermaid
flowchart LR
  A["Biến a"] --> O["Object trên heap"]
  B["Biến b = a"] --> O
  C["Biến c = copy"] --> O2["Object khác,<br/>cùng nội dung"]
```

"Heap" là vùng bộ nhớ chứa mảng và object. Với một dãy số thì `clone()` là đủ. Bàn cờ thì khác, vì nó là mảng hai chiều. Trong Java, mảng hai chiều là một mảng mà mỗi ô giữ địa chỉ của một hàng:

```java
int[][] grid = {{1, 2}, {3, 4}};
int[][] copy = grid.clone();
copy[0][0] = 99;
grid[0][0];                   // 99, bản gốc cũng đổi

int[][] deep = new int[grid.length][];
for (int r = 0; r < grid.length; r++) deep[r] = grid[r].clone();
```

`clone()` chỉ chép mảng ngoài, tức là chép địa chỉ của các hàng. Hai bàn cờ vì vậy dùng chung mọi hàng. Kiểu chép này gọi là chép nông (shallow copy). Hai dòng cuối chép từng hàng một, khi đó hai bản mới tách hẳn nhau.

## split và toUpperCase không như tên gọi

Hai hàm này của `String` ai cũng dùng, và đều có chỗ bất ngờ:

```java
"a.b".split(".");                   // mảng rỗng
"a.b".split("\\.");                 // [a, b]
"a,b,,c,,".split(",");              // [a, b, , c]
"a,b,,c,,".split(",", -1);          // [a, b, , c, , ]
"title".toUpperCase(Locale.ROOT);   // TITLE
```

`split` cắt chuỗi theo một mẫu (regex), và trong mẫu thì dấu chấm nghĩa là ký tự nào cũng được, nên phải viết `\\.`. Nó cũng bỏ các ô rỗng ở cuối, một dòng CSV để trống hai cột cuối sẽ ngắn đi hai ô nếu bạn quên `-1`. File CSV thật còn có dấu phẩy nằm trong giá trị, gặp loại đó thì dùng thư viện.

`toUpperCase()` để trống ngoặc thì viết hoa theo ngôn ngữ cài trên máy, và có ngôn ngữ viết hoa chữ i khác tiếng Anh. Với mã, tên cột, header, thêm `Locale.ROOT` để máy nào cũng ra như nhau.

## Bài tập

### Bài 1: Lùi một nước cờ caro

AI viết chức năng lùi nước đi và ghi "mỗi nước lưu một bản sao độc lập của bàn cờ". Bấm lùi, quân vừa đánh vẫn nằm đó. Lỗi ở đâu, test nào bắt được nó, sửa thế nào?

```java
void play(int r, int c, char who) {
    history.push(board.clone());   // board là char[3][3]
    board[r][c] = who;
}
void undo() { board = history.pop(); }
```

::::deep[Lời giải Bài 1]
`board` là mảng hai chiều nên `clone()` chỉ chép địa chỉ ba hàng. Dòng `board[r][c] = who` ghi vào hàng dùng chung, bản trong lịch sử cũng có quân cờ đó.

Test: bàn trống, gọi `play(0, 0, 'X')` rồi `undo()`, ô `board[0][0]` phải là dấu cách. Code hiện tại vẫn cho ra `X`.

Sửa bằng cách chép từng hàng như đoạn `deep` ở trên. Cách gọn hơn là chỉ lưu toạ độ nước đi, `record Move(int r, int c)`, lùi thì xoá đúng ô đó. Cách này tốn ít bộ nhớ và không còn gì để chép nhầm.
::::

### Bài 2: Lên server mới là hỏng

Chương trình chạy đúng trên máy thử. Chuyển sang server mới, mọi request có header `X-Title-Mode: title` đều bị từ chối. Code là `if (mode.toUpperCase().equals("TITLE"))`, và server mới được cài tiếng Thổ Nhĩ Kỳ (`tr_TR`). Vì sao, và sửa thế nào?

::::deep[Lời giải Bài 2]
Tiếng Thổ có hai chữ i, và chữ `i` có chấm viết hoa vẫn giữ dấu chấm. `"title".toUpperCase()` trên máy đó ra `"TİTLE"`, khác `"TITLE"` một ký tự.

Cần chạy lại ngay thì khởi động chương trình với `-Duser.language=en`.

Sửa trong code: `mode.equalsIgnoreCase("title")`, hoặc `toUpperCase(Locale.ROOT)`. Thêm một test gọi `Locale.setDefault(Locale.forLanguageTag("tr-TR"))` trước khi kiểm, để lỗi này hiện ra ngay trên máy bạn.
::::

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
