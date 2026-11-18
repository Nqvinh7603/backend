---
title: "Java cơ bản: mảng và chuỗi"
description: "Mảng một chiều, hai chiều, răng cưa, các tiện ích của Arrays, các method String hay dùng, so sánh chuỗi và StringBuilder."
date: 2026-11-17
area: java-core
level: junior
kind: concept
series: backend-fundamentals
tags: [arrays, multidimensional-arrays, jagged-arrays, string, stringbuilder]
---

> Cụm bài **Java cơ bản**: [1. JVM và JDK](/posts/java-co-ban) · [2. Hello World và ba loại lỗi](/posts/hello-world-va-ba-loai-loi-java) · [3. Biến và kiểu dữ liệu](/posts/bien-va-kieu-du-lieu-java) · [4. Toán tử và rẽ nhánh](/posts/toan-tu-va-re-nhanh-java) · [5. Vòng lặp và hàm](/posts/java-co-ban-phan-2) · **6. Mảng và chuỗi** · [7. Console và file text](/posts/doc-ghi-file-java) · [8. Byte stream và serialization](/posts/byte-stream-va-serialization)

Bài toán: đọc 100 điểm số rồi tính trung bình. Khai báo 100 biến là không khả thi; cần một cấu trúc chứa được nhiều giá trị cùng kiểu. Đó là **mảng**. Còn dữ liệu được dùng nhiều nhất trong backend là **chuỗi**: tên, email, JSON, câu SQL.

Bài này gồm mảng một chiều, hai chiều, răng cưa, các tiện ích của `Arrays`, các method `String` hay dùng, so sánh chuỗi và `StringBuilder`. Nên đọc trước [vòng lặp và hàm](/posts/java-co-ban-phan-2) (nhất là phần pass-by-value). Bài tiếp theo là [nhập xuất console và đọc ghi file text](/posts/doc-ghi-file-java).

## 1. Mảng

Bài toán: đọc 100 số rồi tính tổng. Khai báo 100 biến `number0 … number99` là không khả thi. **Mảng** là cấu trúc dữ liệu có **kích thước cố định**, chứa các phần tử **cùng kiểu**, nằm **liên tiếp** trong bộ nhớ và được truy cập qua chỉ số bắt đầu từ 0.

### Mảng một chiều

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

- Giá trị mặc định khi cấp phát: `0` cho các kiểu số, `false` cho `boolean`, `'\u0000'` cho `char`, `null` cho kiểu tham chiếu.
- `length` là **field**, không phải method (khác với `String.length()` và `List.size()`).
- Truy cập ngoài khoảng `[0, length)` ném `ArrayIndexOutOfBoundsException`. JVM luôn kiểm tra biên, nên Java không có lỗi tràn bộ đệm kiểu C.
- Kích thước cố định sau khi tạo. Cần mảng co giãn được thì dùng `ArrayList`. Bên trong nó cũng là một mảng; khi đầy thì tạo mảng mới lớn hơn khoảng 1,5 lần rồi copy dữ liệu sang.
- Slide có ví dụ "gán giá trị từ 0 … 5 cho mảng 5 phần tử". Thực ra mảng 5 phần tử chỉ chứa được 0 … 4.

:::til[Truy cập mảng là O(1) và thân thiện với CPU cache]{level=junior}
**Vì sao truy cập mảng là O(1)?** Địa chỉ của phần tử `i` = địa chỉ đầu mảng + `i × kích thước phần tử`. CPU tính ra ngay được. Các phần tử nằm liền nhau còn giúp tận dụng **CPU cache**: duyệt `int[]` nhanh hơn nhiều so với duyệt `LinkedList<Integer>` dù cả hai đều O(n).
:::

### Mảng và hàm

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

Hàm nhận mảng và sửa phần tử thì caller sẽ thấy thay đổi (lý do ở phần [pass-by-value](/posts/java-co-ban-phan-2)). Hai bản slide diễn đạt chỗ này khác nhau ("bị thay đổi" và "được giữ nguyên"), nhưng cùng một ý: thay đổi bên trong hàm **vẫn còn** sau khi hàm kết thúc. Một số công cụ hay dùng:

```java
int[] copy = Arrays.copyOf(src, src.length);   // sao chép nông
Arrays.sort(copy);                             // primitive: dual-pivot quicksort; object: TimSort (ổn định)
int pos = Arrays.binarySearch(copy, 42);       // mảng phải đã sắp xếp
System.out.println(Arrays.toString(copy));     // in mảng; in thẳng sẽ ra dạng "[I@1b6d3586"
Arrays.equals(a, b);                           // so sánh nội dung; a == b chỉ so sánh địa chỉ
```

### Mảng hai chiều và mảng răng cưa

Mảng 2D dùng cho dữ liệu dạng bảng: ma trận, bàn cờ, bảng khoảng cách giữa các thành phố. Trong Java, mảng 2D thực ra là **mảng của các mảng**: mỗi hàng là một object mảng riêng.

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

Vì mỗi hàng là một mảng riêng nên các hàng có thể dài khác nhau. Đó là **mảng răng cưa** (jagged array):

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

Lưu ý hiệu năng: duyệt theo hàng (`[r][c]` với `c` chạy ở vòng trong) nhanh hơn duyệt theo cột, vì các phần tử trong một hàng nằm liền nhau. In nhanh mảng 2D thì dùng `Arrays.deepToString(grid)`.

### Mảng nhiều chiều

Tổng quát lên: mảng n chiều có n cặp `[]`, ví dụ `int[][][] cube = new int[2][3][4];`. Cú pháp trong slide viết `new [size1]...[sizeN]` là thiếu tên kiểu; đúng ra phải là `new int[size1]...[sizeN]`.

:::pitfall[Điểm 3D cần mảng một chiều dài 3, không phải mảng 3 chiều]{level=junior}
Slide còn lấy ví dụ "lưu toạ độ một điểm trong không gian Oxyz thì dùng mảng 3 chiều". Ví dụ này **chưa đúng**: một điểm có 3 toạ độ chỉ cần mảng **một chiều** dài 3 (`double[] p = {x, y, z}`), hoặc tốt hơn là `record Point(double x, double y, double z)`. Mảng 3 chiều dùng cho dữ liệu dạng khối, ví dụ nhiệt độ tại từng ô `[x][y][z]` của một không gian lưới, hay ảnh RGB `[height][width][3]`.
:::

## 2. Chuỗi (String)

`String` là class, không phải kiểu nguyên thuỷ, và **bất biến**: mọi method "sửa" chuỗi đều trả về một chuỗi mới, chuỗi cũ giữ nguyên. Bên trong, chuỗi là một mảng byte cộng một cờ cho biết bảng mã (Latin-1 hoặc UTF-16, tối ưu "compact strings" từ Java 9), nên nhiều thao tác giống hệt thao tác trên mảng: có độ dài, có chỉ số từ 0, truy cập ngoài khoảng ném `StringIndexOutOfBoundsException`.

### Các method hay dùng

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

`split`, `replaceAll`, `matches` nhận tham số là **regex**, không phải chuỗi thường: `"a.b".split(".")` trả về mảng rỗng vì `.` khớp mọi ký tự (phải viết `split("\\.")`), và `replaceAll`/`matches` biên dịch lại pattern ở mỗi lần gọi (`split` có đường tắt cho separator một ký tự như `","` hay `"\\."`). Chi tiết ở [Regex: cú pháp, Java API và bài tập](/posts/regex-cu-phap-va-bai-tap).

Một số tài liệu ghi `" Java Basic ".length()` là 13. Đếm lại: 1 dấu cách + 4 chữ + 1 dấu cách + 5 chữ + 1 dấu cách = 12.

:::pitfall[`toUpperCase()` không tham số phụ thuộc locale của máy]{level=mid}
`"title".toUpperCase()` dùng locale mặc định của JVM. Trên máy đặt locale tiếng Thổ Nhĩ Kỳ, kết quả là `"TİTLE"` (chữ I có dấu chấm), và `"TITLE".toLowerCase()` ra `"tıtle"`. Code so sánh key, header HTTP, tên enum kiểu `status.toUpperCase().equals("ACTIVE")` sẽ hỏng khi chạy trên server đặt locale khác. Với chuỗi kỹ thuật (không phải chữ hiển thị cho người dùng), luôn viết `toUpperCase(Locale.ROOT)`, hoặc dùng `equalsIgnoreCase`.
:::

### So sánh chuỗi: `==` và `equals`

```java
String a = "hello";
String b = new String("hello");
String c = "hel" + "lo";      // hằng số lúc biên dịch, được gộp thành "hello"
a == b;                       // false: hai object khác nhau
a.equals(b);                  // true: cùng nội dung
a == c;                       // true: cả hai là cùng một literal trong string pool
```

Literal giống nhau được JVM dùng chung một object (string pool), nên `==` đôi khi "tình cờ" đúng. Đừng dựa vào điều đó: **so sánh nội dung luôn dùng `equals`**, và viết hằng số ở bên trái (`"ACTIVE".equals(status)`) để không bị `NullPointerException` khi `status` là `null`.

### Nối chuỗi trong vòng lặp và `StringBuilder`

Vì `String` bất biến, `result = result + i` trong vòng lặp tạo một chuỗi mới mỗi lượt và copy lại toàn bộ nội dung cũ, tổng chi phí là O(n²). `StringBuilder` giữ một mảng có thể nới rộng, `append` có chi phí O(1) khấu hao:

```java
StringBuilder sb = new StringBuilder();
for (int i = 0; i < 10_000; i++) sb.append(i).append(',');
sb.setLength(sb.length() - 1);   // bỏ dấu phẩy cuối
sb.insert(0, ">> ");             // chèn ở đầu
sb.reverse();                    // đảo ngược; còn có delete(start, end), replace(start, end, str)
String result = sb.toString();
```

Nối vài chuỗi trên một dòng (`"Xin chào " + name + "!"`) thì cứ dùng `+`, compiler tự tối ưu. `StringBuffer` giống `StringBuilder` nhưng mọi method đều `synchronized`; tài liệu cũ khuyên dùng nó khi "lập trình đa luồng", nhưng thực tế hiếm khi đúng: mỗi thread nên tự build chuỗi của mình. Phần string pool, `intern()` và so sánh chi tiết các lựa chọn nằm trong [bài wrapper, BigDecimal và String](/posts/wrapper-bigdecimal-va-string).

## Bài tập

Đề đã được viết lại ngắn gọn theo cách của mình. Code đã chạy thử trên JDK 21.

**1. Tính tổng các phần tử của mảng.** Dùng `long` cho biến tổng để tránh tràn:

```java
static long sum(int[] a) {
    long s = 0;
    for (int x : a) s += x;
    return s;               // hoặc Arrays.stream(a).asLongStream().sum()
}
```

**2. Tìm vị trí của n trong mảng, không có thì trả về -1** (tìm kiếm tuyến tính, O(n)):

```java
static int indexOf(int[] a, int target) {
    for (int i = 0; i < a.length; i++) if (a[i] == target) return i;
    return -1;
}
```

**3. Phần tử lớn nhất của mảng 2D.** Khởi tạo bằng `Integer.MIN_VALUE` chứ không phải 0, vì mảng có thể toàn số âm. Đồng thời phải xử lý trường hợp có hàng rỗng:

```java
static int max2D(int[][] m) {
    int max = Integer.MIN_VALUE;
    boolean any = false;
    for (int[] row : m) for (int x : row) { max = Math.max(max, x); any = true; }
    if (!any) throw new IllegalArgumentException("Ma trận rỗng");
    return max;
}
```

**4. Mảng đối xứng** (đọc xuôi và ngược như nhau, ví dụ `[1, 2, 3, 2, 1]`), in YES/NO. Vẫn là kỹ thuật hai con trỏ như bài palindrome ở [bài vòng lặp và hàm](/posts/java-co-ban-phan-2):

```java
static boolean isSymmetric(int[] a) {
    for (int i = 0, j = a.length - 1; i < j; i++, j--) if (a[i] != a[j]) return false;
    return true;
}
```

**5. Tìm số xuất hiện nhiều hơn một lần và có vị trí (lần xuất hiện đầu tiên) nhỏ nhất**; không có thì in `NO`. N tối đa 100 000 nên không được dùng O(n²). Đếm tần suất bằng `HashMap` rồi duyệt lại mảng từ đầu:

```java
static String firstRepeated(int[] a) {
    Map<Integer, Integer> count = new HashMap<>();
    for (int x : a) count.merge(x, 1, Integer::sum);
    for (int x : a) if (count.get(x) > 1) return String.valueOf(x);
    return "NO";
}
// [1, 5, 3, 4, 5, 3] -> 5 (cả 5 và 3 đều lặp, nhưng 5 xuất hiện trước)
```

O(n) thời gian, O(n) bộ nhớ. Input của đề: dòng đầu là số bộ test T, mỗi bộ gồm một dòng N và một dòng N số. Mẫu của đề: `10 5 3 4 3 5 6` cho `5` (cả 5 và 3 đều lặp, nhưng 5 xuất hiện trước), `1 2 3 4` cho `NO`.

**6. Tính tích của ma trận A (cỡ N×M) với ma trận chuyển vị của nó.** Kết quả là ma trận N×N, với `C[i][j] = Σₖ A[i][k] · A[j][k]`. Không cần tạo ma trận chuyển vị, vì `Aᵀ[k][j] = A[j][k]`:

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

Kết quả luôn là ma trận đối xứng (`C[i][j] == C[j][i]`), nên có thể chỉ tính nửa trên rồi chép sang nửa dưới để giảm một nửa số phép tính.

Đề yêu cầu đọc nhiều bộ test (dòng đầu là số bộ test, mỗi bộ gồm `n m` rồi n dòng của ma trận) và in `Test k:` trước mỗi ma trận kết quả, các số cách nhau đúng một dấu cách:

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

**7. Nhập 5 số nguyên vào mảng, in tổng và số lớn nhất.**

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

**8. Tính tổng và điểm trung bình của mảng `{8.5, 7.0, 9.0, 6.5, 8.0}` bằng for-each.**

```java
double[] scores = {8.5, 7.0, 9.0, 6.5, 8.0};
double total = 0;
for (double s : scores) total += s;
System.out.printf("Tổng: %.1f, trung bình: %.2f%n", total, total / scores.length);   // 39.0 và 7.80
```

For-each không cho biết chỉ số. Cần in "môn thứ i" thì quay về `for` có chỉ số.

**9. Kiểm tra người thắng trên bàn cờ caro 3×3** (mảng `char[3][3]`, ô trống là `' '`): thắng khi có 3 ký tự giống nhau trên một hàng, một cột hoặc một đường chéo.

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

Cùng cách nghĩ dùng cho ảnh số: ảnh xám là `int[height][width]`, ảnh màu là `int[height][width][3]` (R, G, B). Tài liệu gốc ghi `Int[][]` (chữ I hoa, không biên dịch được) và nói `arr[0][1]` của một mảng vừa tạo in ra 20; thực ra mảng mới tạo toàn số 0.

### Lab 03: danh sách điểm bằng hai mảng song song

Đề (viết lại): nhập tên và điểm của 3 học sinh, lưu tên vào `String[]` và điểm vào `double[]`; in danh sách, in điểm trung bình của lớp, rồi in những học sinh có điểm từ 8 trở lên.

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

Với input Nam 8.5, An 6, Huy 9: trung bình `7.83`, học sinh từ 8 điểm là `Nam - 8.5` và `Huy - 9.0`. Output mẫu trong tài liệu gốc ghi "Linh - 8.5", nhưng input không có ai tên Linh; đúng ra là Nam.

Hai mảng song song là cách hợp với chương này (chưa học class), nhưng dễ vỡ: sắp xếp một mảng mà quên mảng kia là tên và điểm lệch nhau. Một senior sẽ gom mỗi học sinh thành một object và dùng `List`:

```java
record Student(String name, double score) {}

List<Student> students = List.of(new Student("Nam", 8.5), new Student("An", 6), new Student("Huy", 9));
double average = students.stream().mapToDouble(Student::score).average().orElse(Double.NaN);   // 7.83...
List<String> good = students.stream().filter(s -> s.score() >= 8).map(Student::name).toList(); // [Nam, Huy]
```

`average()` trả về `OptionalDouble`, nên trường hợp danh sách rỗng phải được xử lý rõ ràng thay vì âm thầm chia cho 0.

## Câu hỏi phỏng vấn

### Junior

:::interview[Giá trị mặc định của các phần tử trong `new int[3]`, `new boolean[2]`, `new String[2]` là gì?]{level=junior}
`0`, `false`, `null`. Biến cục bộ thì không có giá trị mặc định: dùng khi chưa gán sẽ bị lỗi biên dịch.
:::

:::interview[`length`, `length()` và `size()` khác nhau thế nào?]{level=junior}
`array.length` là một **field** của mảng (không có ngoặc). `string.length()` là **method** của `String`, trả về số đơn vị UTF-16 (emoji có thể tính là 2). `list.size()` là method của các collection. Ba cách viết khác nhau vì mảng là kiểu đặc biệt của JVM, còn `String` và `List` là class bình thường.
:::

:::interview[So sánh hai chuỗi và hai mảng thế nào cho đúng?]{level=junior}
Chuỗi: `a.equals(b)` so sánh nội dung, `a == b` chỉ so sánh địa chỉ (đôi khi đúng do string pool, đừng dựa vào). Viết `"CONST".equals(x)` hoặc `Objects.equals(a, b)` để an toàn với `null`. Mảng: `a.equals(b)` của mảng cũng chỉ so sánh địa chỉ, phải dùng `Arrays.equals(a, b)`, và `Arrays.deepEquals` cho mảng nhiều chiều.
:::

### Mid

:::interview[Mảng 2D trong Java được lưu thế nào? Vì sao duyệt theo hàng nhanh hơn duyệt theo cột?]{level=mid}
Mảng 2D là mảng của các tham chiếu, mỗi hàng là một mảng 1D riêng và có thể dài khác nhau. Các phần tử trong cùng một hàng nằm liền nhau, nên duyệt theo hàng tận dụng được cache line của CPU. Duyệt theo cột thì nhảy qua lại giữa các object khác nhau, dễ bị cache miss.
:::

:::interview[Vì sao nối chuỗi bằng `+` trong vòng lặp chậm? `StringBuilder` và `StringBuffer` khác nhau thế nào?]{level=mid}
`String` bất biến, nên mỗi lần `s = s + x` tạo một chuỗi mới và copy toàn bộ nội dung cũ sang: n lần nối tốn O(n²). `StringBuilder` giữ một mảng nới rộng được, `append` có chi phí O(1) khấu hao. `StringBuffer` có cùng API nhưng mọi method đều `synchronized`, chậm hơn một chút và hầu như không cần, vì chuỗi đang build thường chỉ thuộc về một thread. Nối vài giá trị trên một dòng thì cứ dùng `+`; từ Java 9 compiler sinh lời gọi `invokedynamic` tối ưu cho việc đó.
:::

:::interview[`Arrays.copyOf` là copy nông nghĩa là sao? Copy mảng 2D thế nào?]{level=mid}
`Arrays.copyOf`, `clone()` và `System.arraycopy` chỉ copy **giá trị của từng ô**. Với mảng primitive thì đó là bản sao thật. Với mảng object hay mảng 2D, mỗi ô là một tham chiếu, nên mảng mới vẫn trỏ tới đúng các object (hoặc các hàng) cũ: sửa `copy[0][0]` thì `original[0][0]` cũng đổi. Muốn copy sâu mảng 2D thì copy từng hàng: `int[][] copy = new int[m.length][]; for (int i = 0; i < m.length; i++) copy[i] = m[i].clone();`.
:::

### Senior

:::interview[Vì sao `ArrayList` thêm phần tử với chi phí O(1) khấu hao, trong khi bên dưới là mảng cố định?]{level=senior}
Khi mảng đầy, `ArrayList` tạo mảng mới lớn hơn khoảng 1,5 lần rồi copy sang, tốn O(n). Vì mỗi lần nới đều nhân dung lượng lên theo một hệ số, tổng chi phí copy qua n lần thêm là O(n), chia đều ra mỗi lần thêm là O(1). Nếu biết trước kích thước thì khởi tạo sẵn `new ArrayList<>(expectedSize)` để tránh phải copy nhiều lần và đỡ tạo rác cho GC.
:::

:::interview[`Arrays.sort` dùng thuật toán gì cho mảng primitive và mảng object? Vì sao khác nhau?]{level=senior}
Mảng primitive dùng dual-pivot quicksort: rất nhanh và tốn ít bộ nhớ, nhưng không ổn định (stable). Điều đó không sao, vì hai số `5` giống hệt nhau thì không phân biệt được thứ tự. Mảng object dùng TimSort: **ổn định** (hai phần tử bằng nhau giữ nguyên thứ tự ban đầu, quan trọng khi sắp xếp nhiều lần theo các tiêu chí khác nhau), chạy rất nhanh với dữ liệu đã gần có thứ tự, đổi lại tốn thêm tối đa n/2 bộ nhớ. Mảng rất lớn thì có `Arrays.parallelSort`, chạy song song trên ForkJoinPool.
:::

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

Phần lớn hình minh hoạ trong slide lấy từ sách *Introduction to Java Programming and Data Structures* (Y. Daniel Liang, bản 11), một tài liệu tốt nếu muốn đọc thêm.

---

Ghi chép dựa trên khoá Fundamentals of Backend (Ronin Engineer) và tài liệu Java Core của Hỏi Dân IT, cộng thêm kiến thức tự tìm hiểu, viết lại theo cách hiểu của mình.
