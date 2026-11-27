---
title: "Java cơ bản: mảng và chuỗi"
description: "Vì sao so sánh hay copy nhầm địa chỉ thay cho nội dung sinh bug chỉ hiện trên production: mảng là khối ô liền nhau, chuỗi bất biến, ==/equals, copy nông, StringBuilder, split và locale; cách duyệt code AI viết có mảng và chuỗi."
date: 2026-11-17
area: java-core
level: junior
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
- `String` bất biến: mọi method "sửa" trả chuỗi mới; nối trong vòng lặp dùng `StringBuilder`, không dùng `+=`.
- Ba bẫy của `String`: `split` nhận regex và bỏ chuỗi rỗng ở cuối, `toUpperCase()` phụ thuộc locale, `length()` đếm đơn vị UTF-16.

**Đọc tiếp nếu:** bạn so sánh chuỗi lấy từ request, copy mảng để "undo", hoặc duyệt code AI viết có `split`, `==` hay `+=` trong vòng lặp.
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

### String bất biến
`String` là class **bất biến**: mọi method "sửa" trả chuỗi mới. Suy ra hai quy tắc: so sánh bằng `equals`, nối nhiều lần bằng **`StringBuilder`**.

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

## 1. Vấn đề thật

Test xanh, nhưng trên production 3.200 đơn kẹt ở `PENDING`: code kiểm `status == "ACTIVE"`, và chuỗi đọc từ JSON là object khác với literal trong code. Cùng tháng, file CSV 50.000 dòng nối bằng `+=` mất khoảng 3 giây mỗi lần xuất; `StringBuilder` làm việc đó trong 3 ms.

## 2. Vì sao địa chỉ khác nội dung

**Ý chính:** mảng và chuỗi là object; biến chỉ giữ địa chỉ. So sánh, copy hay "sửa" mà không phân biệt địa chỉ với nội dung là sinh bug chỉ hiện với dữ liệu thật.

```mermaid
flowchart TD
  G["int[][] grid"] --> R0["hàng 0"]
  G --> R1["hàng 1"]
  K["grid.clone()"] --> R0
  K --> R1
  S["s = s + x"] --> N["mỗi lần một chuỗi mới,<br/>chép lại toàn bộ"]
```

| Câu hỏi | Java | Ngôn ngữ khác |
| --- | --- | --- |
| So **địa chỉ** hay **nội dung** | `==` so địa chỉ, `equals` so nội dung | Python `is` / `==`; JavaScript so chuỗi theo nội dung nhưng mảng theo địa chỉ |
| Copy **nông** hay **sâu** | `clone()` chỉ copy lớp ngoài | Go slice dùng chung mảng nền; JavaScript `[...a]`, Python `list(a)` cũng nông |
| Chuỗi **bất biến** | mọi `String` | Python, JavaScript, Go, C# đều vậy: nối lặp là O(n²) |

Mảng nằm liền nhau nên địa chỉ phần tử `i` tính thẳng ra được: O(1), và duyệt tuần tự tận dụng CPU cache. Cái giá: kích thước cố định.

## 3. Mô hình tư duy

**Ý chính:** trước mỗi phép so sánh, copy hay nối, tự hỏi "mình đang thao tác địa chỉ hay nội dung, và bao nhiêu lần".

| Lựa chọn | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Mảng (`int[]`, `double[]`) | kích thước biết trước, dữ liệu số lớn, vòng lặp nóng | số phần tử thay đổi; cần `contains`, `remove` |
| `ArrayList` | danh sách co giãn, API trả về | triệu số nguyên trên đường nóng (boxing) |
| `==` | so với `null`, so enum, so primitive | so nội dung chuỗi, mảng, object |
| `clone()`, `Arrays.copyOf` | mảng một chiều primitive hoặc phần tử bất biến | mảng 2D, mảng object có thể bị sửa |
| `+` | vài chuỗi trên một dòng | nối trong vòng lặp |
| `StringBuilder` | nối trong vòng lặp, build chuỗi dài | vài chuỗi cố định (`+` dễ đọc hơn) |
| `split` tự viết | định dạng đơn giản do bạn kiểm soát | CSV, log có dấu ngoặc kép hay dấu phân cách trong giá trị |

## 4. Trong Java

**Ý chính:** so nội dung bằng `equals` và `Arrays.equals`, copy sâu tự làm từng hàng, nối lặp bằng `StringBuilder`, ghi rõ locale và giới hạn khi xử lý chuỗi kỹ thuật.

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
"a.b".split(".");                              // mảng rỗng: "." là regex
"title".toUpperCase(Locale.ROOT);              // "TITLE" trên mọi máy
```

Ngôn ngữ khác: Go dùng `strings.Builder` và `slices.Clone`; C# có `StringBuilder` và `string.Equals(a, b, StringComparison.Ordinal)`; Node.js nối bằng mảng rồi `join`. Kết quả trong khối trên đã chạy trên JDK 21. Nên đọc trước [vòng lặp và hàm](/posts/java-co-ban-phan-2), nhất là pass-by-value.

::::deep[Mảng một chiều, mảng và hàm, tiện ích của Arrays]
Đọc 100 điểm số thì không khai báo 100 biến được; cần **mảng**. `array.length` là field; `string.length()` và `list.size()` là method. **Hình dung:** mảng như dãy tủ khoá đánh số ở phòng gym: biết số tủ là đi thẳng tới, nhưng không gắn thêm tủ vào dãy được.

Mảng là khối ô nhớ liền nhau, cố định kích thước, cùng kiểu, chỉ số từ 0, nên truy cập theo chỉ số là O(1).

```java
double[] scores;                 // khai báo (cách nên dùng)
double scores2[];                // cũng hợp lệ (kiểu C), nhưng không nên dùng
scores = new double[5];          // cấp phát 5 phần tử, tất cả bằng 0.0

int[] ids = new int[3];          // khai báo + cấp phát
ids[0] = 7;                      // gán theo chỉ số, 0 <= index < length
int[] primes = {2, 3, 5, 7};     // khai báo + gán giá trị luôn

for (int i = 0; i < ids.length; i++) ids[i] = i * 10;   // gán bằng vòng lặp
for (int id : ids) System.out.println(id);              // đọc
```

| Điểm cần nhớ | Chi tiết |
| --- | --- |
| Giá trị mặc định | `0` số, `false` cho `boolean`, `'\u0000'` cho `char`, `null` cho tham chiếu |
| `length` | **Field**, không phải method |
| Ngoài `[0, length)` | Ném `ArrayIndexOutOfBoundsException`; JVM luôn kiểm tra biên, không có tràn bộ đệm kiểu C |
| Kích thước | Cố định; cần co giãn thì `ArrayList` (đầy thì tạo mảng lớn hơn ~1,5 lần rồi copy) |

Mảng 5 phần tử chỉ có chỉ số 0 … 4, không phải 0 … 5.

:::til[Truy cập mảng là O(1) và thân thiện với CPU cache]{level=junior}
Địa chỉ phần tử `i` = địa chỉ đầu mảng + `i × kích thước phần tử`. Phần tử liền nhau tận dụng **CPU cache**, nên duyệt `int[]` nhanh hơn nhiều so với `LinkedList<Integer>` dù cả hai đều O(n).
:::

```java
static int[] range(int n) {            // trả về một mảng
    int[] result = new int[n];
    for (int i = 0; i < n; i++) result[i] = i;
    return result;
}

static void print(int[] array) {       // nhận một mảng
    for (int i = 0; i < array.length; i++) {
        System.out.printf("a[%d] = %d%n", i, array[i]);
    }
}
```

Hàm sửa phần tử của mảng nhận vào thì caller thấy thay đổi (xem [pass-by-value](/posts/java-co-ban-phan-2)). Các tiện ích hay dùng của `Arrays`:

```java
int[] copy = Arrays.copyOf(src, src.length);   // sao chép nông
Arrays.sort(copy);                             // primitive: dual-pivot quicksort; object: TimSort (ổn định)
int pos = Arrays.binarySearch(copy, 42);       // mảng phải đã sắp xếp
System.out.println(Arrays.toString(copy));     // in mảng; in thẳng sẽ ra dạng "[I@1b6d3586"
Arrays.equals(a, b);                           // so sánh nội dung; a == b chỉ so sánh địa chỉ
```

- `double scores2[]` (kiểu C) hợp lệ nhưng không nên dùng. `length` khác `String.length()` và `List.size()`.
- Hiểu lầm thường gặp: "gán giá trị từ 0 … 5 cho mảng 5 phần tử".
- CPU tính địa chỉ phần tử ngay. CPU cache là bộ nhớ nhỏ, rất nhanh trong CPU, nạp sẵn cả khối dữ liệu kề nhau.
- Nói cách khác: thay đổi trong hàm **vẫn còn** sau khi hàm kết thúc.
::::

::::deep[Mảng hai chiều, răng cưa và nhiều chiều]
Mảng 2D cho dữ liệu dạng bảng (ma trận, bàn cờ, bảng khoảng cách). Trong Java nó là **mảng của các mảng**: mỗi hàng là một object riêng.

```java
int[][] matrix = new int[2][3];          // 2 hàng, 3 cột
matrix[1][2] = 9;
int[][] grid = {{1, 2}, {3, 4}, {5, 6}};

for (int r = 0; r < grid.length; r++) {
    for (int c = 0; c < grid[r].length; c++) {   // dùng grid[r].length, đừng giả định mọi hàng dài bằng nhau
        System.out.print(grid[r][c] + " ");
    }
    System.out.println();
}
```

Vì mỗi hàng là mảng riêng nên các hàng dài khác nhau được: **mảng răng cưa** (jagged array).

```java
int[][] triangle = new int[4][];        // mới có 4 hàng, chưa có cột
for (int r = 0; r < triangle.length; r++) {
    triangle[r] = new int[r + 1];       // hàng r có r+1 phần tử
}
```

```mermaid
flowchart LR
  T[triangle] --> R0[hàng 0: 1 ô]
  T --> R1[hàng 1: 2 ô]
  T --> R2[hàng 2: 3 ô]
  T --> R3[hàng 3: 4 ô]
```

Duyệt theo hàng (`[r][c]`, `c` ở vòng trong) nhanh hơn theo cột vì phần tử một hàng nằm liền nhau. In nhanh: `Arrays.deepToString(grid)`.

Mảng n chiều có n cặp `[]`, ví dụ `int[][][] cube = new int[2][3][4];`. Viết `new [size1]...[sizeN]` là thiếu tên kiểu; đúng là `new int[size1]...[sizeN]`.

:::pitfall[Điểm 3D cần mảng một chiều dài 3, không phải mảng 3 chiều]{level=junior}
Toạ độ Oxyz chỉ cần mảng **một chiều** dài 3 (`double[] p = {x, y, z}`), tốt hơn là `record Point(double x, double y, double z)`. Mảng 3 chiều dành cho dữ liệu dạng khối: nhiệt độ từng ô `[x][y][z]`, ảnh RGB `[height][width][3]`.
:::

Hay gặp câu "lưu toạ độ một điểm trong không gian Oxyz thì dùng mảng 3 chiều". Ví dụ này **chưa đúng**: 3 toạ độ chỉ là ba giá trị. Mảng `[x][y][z]` là nhiệt độ tại từng ô của một lưới.
::::

::::deep[String: bên trong, các method hay dùng, regex và locale]
**Chuỗi** là dữ liệu backend dùng nhiều nhất (tên, email, JSON, SQL). "Compact strings" có từ Java 9 ([JEP 254](https://openjdk.org/jeps/254)).

`String` bất biến: mọi method "sửa" chuỗi đều trả về chuỗi mới; nên so sánh bằng `equals`, nối nhiều lần bằng `StringBuilder`.

Bên trong là mảng byte cộng cờ bảng mã (Latin-1 hoặc UTF-16, "compact strings" từ Java 9), nên giống mảng: có độ dài, chỉ số từ 0, ngoài khoảng ném `StringIndexOutOfBoundsException`.

```java
String s = " Java Basic ";
s.length();                 // 12: tính cả hai dấu cách ở hai đầu
s.trim();                   // "Java Basic": bỏ khoảng trắng đầu và cuối
s.strip();                  // "Java Basic" (Java 11): hiểu cả khoảng trắng Unicode, nên dùng thay trim
s.isBlank();                // false (Java 11): true nếu rỗng hoặc chỉ có khoảng trắng
s.charAt(1);                // 'J'
s.indexOf("a");             // 2; không tìm thấy thì -1
s.lastIndexOf('a');         // 7
s.trim().substring(5);      // "Basic"
s.trim().substring(0, 4);   // "Java": chỉ số cuối không được lấy
s.toUpperCase();            // " JAVA BASIC "
s.contains("Bas");          // true; còn có startsWith, endsWith
s.replace("Basic", "Core"); // " Java Core "
"a,b,,c,,".split(",");      // [a, b, , c]: chuỗi rỗng ở cuối bị bỏ
String.join("-", "a", "b"); // "a-b"
"ab".repeat(3);             // "ababab" (Java 11)
"Java".equalsIgnoreCase("JAVA"); // true
char[] chars = s.toCharArray();  // chuỗi -> mảng char; new String(chars) để đổi ngược lại
```

`split`, `replaceAll`, `matches` nhận **regex**: `"a.b".split(".")` trả về mảng rỗng vì `.` khớp mọi ký tự; phải viết `split("\\.")`.

:::pitfall[`toUpperCase()` không tham số phụ thuộc locale của máy]{level=mid}
Với locale tiếng Thổ Nhĩ Kỳ, `"title".toUpperCase()` ra `"TİTLE"` và `"TITLE".toLowerCase()` ra `"tıtle"`, nên `status.toUpperCase().equals("ACTIVE")` hỏng trên server đặt locale khác. Chuỗi kỹ thuật thì viết `toUpperCase(Locale.ROOT)` hoặc dùng `equalsIgnoreCase`.
:::

- `String` không phải kiểu nguyên thuỷ.
- `replaceAll`/`matches` biên dịch lại pattern ở mỗi lần gọi. `split` có đường tắt cho separator một ký tự như `","` hay `"\\."`.
- Một số tài liệu ghi `" Java Basic ".length()` là 13. Đếm lại: 1 dấu cách + 4 chữ + 1 dấu cách + 5 chữ + 1 dấu cách = 12.
- `toUpperCase()` không tham số dùng locale (thiết lập ngôn ngữ, vùng) mặc định của JVM; `"TİTLE"` là chữ I có chấm. Code so sánh key, header HTTP, tên enum dễ dính. Chuỗi kỹ thuật là chuỗi không hiển thị cho người dùng, và luôn nên ghi rõ locale.
::::

::::deep[So sánh chuỗi: `==`, `equals` và string pool]
```java
String a = "hello";
String b = new String("hello");
String c = "hel" + "lo";      // hằng số lúc biên dịch, được gộp thành "hello"
a == b;                       // false: hai object khác nhau
a.equals(b);                  // true: cùng nội dung
a == c;                       // true: cả hai là cùng một literal trong string pool
```

JVM dùng chung một object cho các literal giống nhau (**string pool**), nên `==` đôi khi "tình cờ" đúng. **So sánh nội dung luôn dùng `equals`**, hằng số bên trái (`"ACTIVE".equals(status)`) để tránh `NullPointerException` khi `status` là `null`.
::::

::::deep[Nối chuỗi trong vòng lặp và `StringBuilder`]
`result = result + i` trong vòng lặp copy lại toàn bộ nội dung cũ mỗi lượt: O(n²). `StringBuilder` giữ mảng nới rộng được, `append` tốn O(1) **khấu hao**.

```java
StringBuilder sb = new StringBuilder();
for (int i = 0; i < 10_000; i++) sb.append(i).append(',');
sb.setLength(sb.length() - 1);   // bỏ dấu phẩy cuối
sb.insert(0, ">> ");             // chèn ở đầu
sb.reverse();                    // đảo ngược; còn có delete(start, end), replace(start, end, str)
String result = sb.toString();
```

| Cách | Khi nào |
| --- | --- |
| `+` | Vài chuỗi trên một dòng (`"Xin chào " + name + "!"`); compiler tự tối ưu |
| `StringBuilder` | Nối trong vòng lặp |
| `StringBuffer` | Hầu như không cần: mọi method `synchronized`, mỗi thread nên tự build chuỗi |

- Mỗi lượt `result + i` tạo chuỗi mới. "Khấu hao" nghĩa là thỉnh thoảng phải nới mảng, nhưng chia đều ra mỗi lần vẫn là hằng số.
- `StringBuffer` giống `StringBuilder`; tài liệu cũ khuyên dùng khi "lập trình đa luồng", nhưng hiếm khi đúng.
- String pool, `intern()` và so sánh chi tiết các lựa chọn nằm trong [bài wrapper, BigDecimal và String](/posts/wrapper-bigdecimal-va-string).

Một biểu thức `+` trên một dòng được compiler tối ưu: từ Java 9 nó dùng `invokedynamic` (`StringConcatFactory`, [JEP 280](https://openjdk.org/jeps/280)). Vấn đề chỉ ở việc nối lặp đi lặp lại vào cùng một biến. Đo trên laptop, JDK 21: nối 50.000 dòng (2,5 MB) bằng `+=` mất khoảng 3 giây, bằng `StringBuilder` khoảng 3 ms.
::::

## 5. Làm việc với AI

**Ý chính:** AI hay sinh code chuỗi chạy đúng với dữ liệu mẫu tiếng Anh, không dấu phẩy trong giá trị, một máy locale `en`; bạn kiểm phần dữ liệu thật sẽ khác.

**Giao cho AI:** sinh input khó cho test (chuỗi rỗng, chỉ có khoảng trắng, emoji, giá trị có dấu phẩy, tiếng Thổ `"title"`), viết hàm copy sâu, chuyển vòng `+=` sang `StringBuilder` hoặc `String.join`.

**Tự kiểm trong code AI viết:**

- [ ] Không có `==` hay `!=` giữa hai `String` hoặc hai mảng; tìm `== "` trên cả repo.
- [ ] Mỗi `clone()`, `Arrays.copyOf` trên mảng 2D hay mảng object có ghi rõ là copy nông và có lý do.
- [ ] Không có `+=` chuỗi trong vòng lặp có thể chạy hàng nghìn lần.
- [ ] Mọi `split` đã xét regex (`.`, `|`, `$`) và chuỗi rỗng ở cuối (`split(sep, -1)` khi cần).
- [ ] `toUpperCase`, `toLowerCase`, `String.format` trên chuỗi kỹ thuật có `Locale.ROOT`.
- [ ] CSV, JSON, URL được đọc bằng thư viện, không bằng `split` tự viết.
- [ ] Vòng lặp chỉ số dùng `< length`, không `<= length`; mảng 2D dùng `grid[r].length`.

**Prompt mẫu:**

```text
Hàm dưới đây đọc file CSV khách hàng (có cột địa chỉ chứa dấu phẩy, tên có dấu tiếng Việt).
1. Liệt kê mọi chỗ so sánh, copy, tách hay nối chuỗi và mảng; nói rõ là theo địa chỉ hay nội dung.
2. Chỉ ra input làm hàm sai: dấu phẩy trong ngoặc kép, cột rỗng ở cuối, locale tr-TR, emoji.
3. Viết test JUnit cho từng input đó; test phải đỏ với code hiện tại nếu có lỗi.
Chưa sửa code cho tới khi tôi đồng ý với danh sách trên.
```

## 6. Bài tập thời AI

**Ý chính:** luyện phán đoán với mảng và chuỗi: duyệt code AI viết, chọn cách tách chuỗi, đọc một sự cố locale.

### Bài 1: Duyệt tính năng "undo" AI viết

Game caro lưu lịch sử để undo. AI viết hàm dưới, mô tả "lưu bản sao độc lập của bàn cờ mỗi nước đi". Undo xong, bàn cờ vẫn còn quân vừa đánh. Tìm lỗi, nêu test chứng minh, sửa.

```java
void play(int r, int c, char who) {
    history.push(board.clone());   // char[3][3] board
    board[r][c] = who;
}
void undo() { board = history.pop(); }
```

::::deep[Lời giải Bài 1]
`board.clone()` trên `char[][]` chỉ copy mảng ngoài: bản sao và `board` dùng chung ba mảng hàng. `board[r][c] = who` sửa luôn bản trong lịch sử, nên undo trả về bàn cờ đã có quân.

Test: bàn trống, `play(0, 0, 'X')`, `undo()`, kiểm `board[0][0] == ' '`. Với code hiện tại test đỏ.

```java
void play(int r, int c, char who) {
    history.push(Arrays.stream(board).map(char[]::clone).toArray(char[][]::new));
    board[r][c] = who;
}
```

Cách khác: chỉ lưu nước đi (`record Move(int r, int c)`) rồi undo bằng cách xoá ô đó; tốn ít bộ nhớ hơn, và không còn câu hỏi copy nông hay sâu.
::::

### Bài 2: Chọn trong ba đề xuất tách dòng CSV

Dòng mẫu: `10023,"Hà Nội, VN",,ACTIVE,`. Cần đúng 5 cột. AI đề xuất: (A) `line.split(",")`; (B) `line.split(",", -1)`; (C) một thư viện CSV (Apache Commons CSV, Jackson CSV). Chọn và loại có lý do.

::::deep[Lời giải Bài 2]
- (A) ra đúng 5 phần tử nhưng sai nội dung: tách đôi `"Hà Nội` và ` VN"`, rồi bỏ cột rỗng ở cuối. Hai lỗi bù nhau, nên kiểm "đủ 5 cột" không phát hiện được.
- (B) giữ cột rỗng ở cuối nhưng vẫn tách đôi giá trị trong ngoặc kép: 6 phần tử.
- (C) hiểu ngoặc kép, ký tự escape, xuống dòng trong giá trị: đúng 5 cột.

Chọn (C) cho mọi file nhận từ bên ngoài. (B) chấp nhận được khi bạn kiểm soát định dạng và chắc chắn giá trị không chứa dấu phân cách, ví dụ key nội bộ `tenant:user:42` tách bằng `split(":", -1)`.
::::

### Bài 3: Đọc sự cố

Sau khi chuyển service sang cụm máy chủ mới, 100% request `PATCH /orders/{id}/status` trả 500. Log:

```text
java.lang.IllegalArgumentException: No enum constant com.shop.OrderStatus.ACTİVE
    at java.base/java.lang.Enum.valueOf(Enum.java:293)
    at com.shop.OrderStatus.valueOf(OrderStatus.java:3)
    at com.shop.OrderController.updateStatus(OrderController.java:41)
```

Máy cũ chạy được. Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 3]
**Chẩn đoán:** chữ `İ` (I có chấm) trong `ACTİVE`. Code gọi `OrderStatus.valueOf(input.toUpperCase())`; cụm máy mới đặt locale mặc định `tr-TR`, nên `"active".toUpperCase()` ra `"ACTİVE"`, không khớp hằng enum nào.

**15 phút:** đặt lại locale cho JVM (`-Duser.language=en -Duser.country=US`, hoặc biến môi trường `LANG`) rồi khởi động lại; xác nhận lỗi hết.

**Sửa gốc:** `input.toUpperCase(Locale.ROOT)` ở mọi chỗ xử lý chuỗi kỹ thuật; thêm test chạy với `Locale.setDefault(Locale.forLanguageTag("tr-TR"))`; bật rule tĩnh bắt `toUpperCase()` không tham số (ví dụ Error Prone, Sonar). Kiểm cả `String.format` và `toLowerCase`.
::::

::::deep[Bài luyện cú pháp 1–9: đề bài]
Code đã chạy thử trên JDK 21.

1. **Tính tổng các phần tử của mảng.**
2. **Tìm vị trí của n trong mảng, không có thì trả về -1.**
3. **Phần tử lớn nhất của mảng 2D.**
4. **Mảng đối xứng** (đọc xuôi và ngược như nhau, ví dụ `[1, 2, 3, 2, 1]`), in YES/NO.
5. **Tìm số xuất hiện nhiều hơn một lần và có vị trí (lần xuất hiện đầu tiên) nhỏ nhất**; không có thì in `NO`. N tối đa 100 000. Input: dòng đầu là số bộ test T, mỗi bộ gồm một dòng N và một dòng N số. Mẫu: `10 5 3 4 3 5 6` cho `5`, `1 2 3 4` cho `NO`.
6. **Tính tích của ma trận A (cỡ N×M) với ma trận chuyển vị của nó.** Đọc nhiều bộ test (dòng đầu là số bộ test, mỗi bộ gồm `n m` rồi n dòng của ma trận), in `Test k:` trước mỗi ma trận kết quả, các số cách nhau đúng một dấu cách.
7. **Nhập 5 số nguyên vào mảng, in tổng và số lớn nhất.**
8. **Tính tổng và điểm trung bình của mảng `{8.5, 7.0, 9.0, 6.5, 8.0}` bằng for-each.**
9. **Kiểm tra người thắng trên bàn cờ caro 3×3** (mảng `char[3][3]`, ô trống là `' '`): thắng khi có 3 ký tự giống nhau trên một hàng, một cột hoặc một đường chéo.
::::

::::deep[Lời giải bài 1–5: tổng, tìm kiếm, max 2D, đối xứng, số lặp đầu tiên]
**1.** Dùng `long` cho biến tổng để tránh tràn:

```java
static long sum(int[] a) {
    long s = 0;
    for (int x : a) s += x;
    return s;               // hoặc Arrays.stream(a).asLongStream().sum()
}
```

**2.** Tìm kiếm tuyến tính, O(n):

```java
static int indexOf(int[] a, int target) {
    for (int i = 0; i < a.length; i++) if (a[i] == target) return i;
    return -1;
}
```

**3.** Khởi tạo bằng `Integer.MIN_VALUE` chứ không phải 0, vì mảng có thể toàn số âm. Đồng thời xử lý trường hợp có hàng rỗng:

```java
static int max2D(int[][] m) {
    int max = Integer.MIN_VALUE;
    boolean any = false;
    for (int[] row : m) for (int x : row) { max = Math.max(max, x); any = true; }
    if (!any) throw new IllegalArgumentException("Ma trận rỗng");
    return max;
}
```

**4.** Kỹ thuật hai con trỏ như bài palindrome ở [bài vòng lặp và hàm](/posts/java-co-ban-phan-2):

```java
static boolean isSymmetric(int[] a) {
    for (int i = 0, j = a.length - 1; i < j; i++, j--) if (a[i] != a[j]) return false;
    return true;
}
```

**5.** N tới 100 000 nên không dùng O(n²). Đếm tần suất bằng `HashMap` rồi duyệt lại mảng từ đầu; O(n) thời gian, O(n) bộ nhớ:

```java
static String firstRepeated(int[] a) {
    Map<Integer, Integer> count = new HashMap<>();
    for (int x : a) count.merge(x, 1, Integer::sum);
    for (int x : a) if (count.get(x) > 1) return String.valueOf(x);
    return "NO";
}
// [1, 5, 3, 4, 5, 3] -> 5 (cả 5 và 3 đều lặp, nhưng 5 xuất hiện trước)
```

Với mẫu `10 5 3 4 3 5 6` cũng vậy: cả 5 và 3 đều lặp, nhưng 5 xuất hiện trước.
::::

::::deep[Lời giải bài 6: nhân ma trận với chuyển vị và đọc nhiều bộ test]
Kết quả là ma trận N×N, với `C[i][j] = Σₖ A[i][k] · A[j][k]`. Không cần tạo ma trận chuyển vị, vì `Aᵀ[k][j] = A[j][k]`:

```java
static long[][] timesTranspose(int[][] a) {
    int n = a.length, m = a[0].length;
    long[][] c = new long[n][n];
    for (int i = 0; i < n; i++)
        for (int j = 0; j < n; j++) {
            long s = 0;
            for (int k = 0; k < m; k++) s += (long) a[i][k] * a[j][k];
            c[i][j] = s;
        }
    return c;   // [[1,2],[3,4]] -> [[5,11],[11,25]]
}
```

Kết quả luôn đối xứng (`C[i][j] == C[j][i]`), nên có thể chỉ tính nửa trên rồi chép sang nửa dưới, giảm một nửa số phép tính.

Phần đọc nhiều bộ test và in kết quả:

```java
// import java.io.*; import java.util.StringJoiner;
public static void main(String[] args) throws IOException {
    StreamTokenizer in = new StreamTokenizer(new BufferedReader(new InputStreamReader(System.in)));
    in.nextToken(); int t = (int) in.nval;
    StringBuilder out = new StringBuilder();
    for (int test = 1; test <= t; test++) {
        in.nextToken(); int n = (int) in.nval;
        in.nextToken(); int m = (int) in.nval;
        int[][] a = new int[n][m];
        for (int i = 0; i < n; i++)
            for (int j = 0; j < m; j++) { in.nextToken(); a[i][j] = (int) in.nval; }
        out.append("Test ").append(test).append(":\n");
        for (long[] row : timesTranspose(a)) {
            StringJoiner line = new StringJoiner(" ");
            for (long v : row) line.add(Long.toString(v));
            out.append(line).append('\n');
        }
    }
    System.out.print(out);
}
```

Mẫu `1` / `2 2` / `1 2` / `3 4` cho ra `Test 1:` / `5 11` / `11 25`. `StringJoiner` lo phần "đúng một dấu cách, không thừa ở cuối dòng", lỗi hay khiến bài bị chấm sai trên các trang luyện thuật toán.
::::

::::deep[Lời giải bài 7–9: nhập mảng, for-each, bàn cờ caro]
**7.** Lấy phần tử đầu làm mốc cho max, không dùng 0:

```java
Scanner in = new Scanner(System.in);
int[] a = new int[5];
for (int i = 0; i < a.length; i++) {
    System.out.print("Số thứ " + (i + 1) + ": ");
    a[i] = Integer.parseInt(in.nextLine().trim());
}
long sum = 0;
int max = a[0];                       // lấy phần tử đầu làm mốc, không dùng 0 (mảng có thể toàn số âm)
for (int x : a) {
    sum += x;
    if (x > max) max = x;
}
System.out.println("Tổng các số là: " + sum + ", số lớn nhất là: " + max);   // {3, 15, 7, 12, 15} -> 52 và 15
```

**8.**

```java
double[] scores = {8.5, 7.0, 9.0, 6.5, 8.0};
double total = 0;
for (double s : scores) total += s;
System.out.printf("Tổng: %.1f, trung bình: %.2f%n", total, total / scores.length);   // 39.0 và 7.80
```

For-each không cho biết chỉ số. Cần in "môn thứ i" thì quay về `for` có chỉ số.

**9.**

```java
static char winner(char[][] b) {
    for (int i = 0; i < 3; i++) {
        if (b[i][0] != ' ' && b[i][0] == b[i][1] && b[i][1] == b[i][2]) return b[i][0];   // hàng i
        if (b[0][i] != ' ' && b[0][i] == b[1][i] && b[1][i] == b[2][i]) return b[0][i];   // cột i
    }
    char c = b[1][1];                                                                    // hai đường chéo đều đi qua tâm
    if (c != ' ' && ((b[0][0] == c && b[2][2] == c) || (b[0][2] == c && b[2][0] == c))) return c;
    return ' ';                                                                          // chưa ai thắng
}
// {{'X','O','X'}, {' ','X','O'}, {'O',' ','X'}} -> 'X' (đường chéo chính)
```

Cùng cách nghĩ dùng cho ảnh số: ảnh xám là `int[height][width]`, ảnh màu là `int[height][width][3]` (R, G, B). Hai lỗi hay gặp: viết `Int[][]` (chữ I hoa, không biên dịch được), và nghĩ `arr[0][1]` của một mảng vừa tạo in ra giá trị khác 0; thực ra mảng mới tạo toàn số 0.
::::

::::deep[Lab 03: danh sách điểm bằng hai mảng song song]
Đề: nhập tên và điểm của 3 học sinh, lưu tên vào `String[]` và điểm vào `double[]`; in danh sách, in điểm trung bình của lớp, rồi in những học sinh có điểm từ 8 trở lên.

Hai mảng song song hợp với chương này (chưa học class), nhưng dễ vỡ: sắp xếp một mảng mà quên mảng kia là tên và điểm lệch nhau. Một senior sẽ gom mỗi học sinh thành một `record` và dùng `List`.
::::

::::deep[Lời giải Lab 03 và cách viết lại bằng record]
```java
import java.util.Scanner;

public class Lab03 {
    public static void main(String[] args) {
        final int n = 3;
        String[] names = new String[n];
        double[] scores = new double[n];          // names[i] và scores[i] là của cùng một học sinh
        Scanner in = new Scanner(System.in);

        for (int i = 0; i < n; i++) {
            System.out.printf("Nhập tên học sinh %d: ", i + 1);
            names[i] = in.nextLine().strip();
            System.out.print("Nhập điểm: ");
            scores[i] = Double.parseDouble(in.nextLine().trim());
        }

        System.out.println("Danh sách học sinh:");
        double sum = 0;
        for (int i = 0; i < n; i++) {
            System.out.printf("%s - %.1f%n", names[i], scores[i]);
            sum += scores[i];
        }
        System.out.printf("Điểm trung bình: %.2f%n", sum / n);

        System.out.println("Học sinh có điểm >= 8:");
        boolean found = false;
        for (int i = 0; i < n; i++) {
            if (scores[i] >= 8) {
                System.out.printf("%s - %.1f%n", names[i], scores[i]);
                found = true;
            }
        }
        if (!found) System.out.println("(không có)");
    }
}
```

Với input Nam 8.5, An 6, Huy 9: trung bình `7.83`, học sinh từ 8 điểm là `Nam - 8.5` và `Huy - 9.0`.

Viết lại bằng `record` và `List`:

```java
record Student(String name, double score) {}

List<Student> students = List.of(new Student("Nam", 8.5), new Student("An", 6), new Student("Huy", 9));
double average = students.stream().mapToDouble(Student::score).average().orElse(Double.NaN);   // 7.83...
List<String> good = students.stream().filter(s -> s.score() >= 8).map(Student::name).toList(); // [Nam, Huy]
```

`average()` trả về `OptionalDouble`, nên danh sách rỗng phải được xử lý rõ ràng thay vì âm thầm chia cho 0.
::::

## Ghi nhớ

- [ ] Giải thích được vì sao truy cập mảng là O(1) và vì sao duyệt theo hàng nhanh hơn theo cột.
- [ ] Phân biệt `length`, `length()`, `size()`.
- [ ] So sánh, in, copy sâu được một mảng 2D.
- [ ] Giải thích vì sao `==` với chuỗi đôi khi đúng, và vì sao vẫn phải dùng `equals`.
- [ ] Biết khi nào dùng `+`, khi nào `StringBuilder`, vì sao `StringBuffer` hầu như không cần.
- [ ] Nhớ ba bẫy của `String`: `split` nhận regex, `toUpperCase()` phụ thuộc locale, `length()` đếm đơn vị UTF-16.
- [ ] Duyệt code AI viết theo checklist ở mục 5: địa chỉ hay nội dung, nông hay sâu, locale và dữ liệu thật.

Tham khảo (kiểm tháng 11/2026): [JEP 254 Compact Strings](https://openjdk.org/jeps/254), [JEP 280 Indify String Concatenation](https://openjdk.org/jeps/280), [`java.util.Arrays` (JDK 25)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Arrays.html), [`java.lang.String` (JDK 25)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/String.html).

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
