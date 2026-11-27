---
title: "Java cơ bản: Hello World, biên dịch, ba loại lỗi và bài tập đầu tiên"
description: "Vì sao lỗi càng phát hiện muộn càng đắt: lỗi biên dịch, lỗi runtime và lỗi logic im lặng như chia nguyên, tràn số; javac, java và compact source file của Java 25; cách đọc thông báo lỗi và duyệt code AI viết."
date: 2026-11-17
area: java-core
level: junior
kind: concept
series: backend-fundamentals
tags: [hello-world, javac, integer-division, compile-error, integer-overflow]
---

> Cụm bài **Java cơ bản**: [1. JVM và JDK](/posts/java-co-ban) · **2. Hello World và ba loại lỗi** · [3. Biến và kiểu dữ liệu](/posts/bien-va-kieu-du-lieu-java) · [4. Toán tử và rẽ nhánh](/posts/toan-tu-va-re-nhanh-java) · [5. Vòng lặp và hàm](/posts/java-co-ban-phan-2) · [6. Mảng và chuỗi](/posts/mang-va-chuoi-java)

:::summary
```mermaid
flowchart LR
  SRC["Greeting.java"] -->|javac| BC["Greeting.class"]
  BC -->|"java Greeting"| JVM["JVM chạy main"]
  SRC -.->|"rẻ nhất"| E1["Lỗi biên dịch"]
  JVM -.->|"có stack trace"| E2["Lỗi runtime"]
  JVM -.->|"im lặng, đắt nhất"| E3["Lỗi logic"]
```

- `javac` dịch `.java` thành bytecode `.class`; `java` nhận **tên class** (`java Greeting`), hoặc chạy thẳng file nguồn `java Greeting.java`.
- Ba loại lỗi: biên dịch (`javac` chặn), runtime (exception kèm stack trace), logic (không báo gì, chỉ sai kết quả).
- Lỗi càng phát hiện muộn càng đắt; việc của bạn là đẩy lỗi logic thành lỗi biên dịch hoặc runtime.
- Bẫy logic kinh điển: `7 / 2 == 3`, `1/3 == 0`, `1_000_000 * 1_000_001` ra số âm, `double` so bằng `==`.
- Thông báo lỗi luôn chỉ file, dòng và nguyên nhân; đọc dòng đầu và frame đầu tiên trong code của bạn trước khi hỏi AI.

**Đọc tiếp nếu:** bạn mới viết Java, hoặc bạn hay dán nguyên thông báo lỗi cho AI mà không tự đọc.
:::

::::sheet
### Chương trình Java nhỏ nhất
Một **class** có hàm **`main`**. Một file có tối đa một class `public`, tên file trùng tên class. `main` cổ điển là `static` vì JVM gọi nó khi chưa có object nào; từ Java 25 chương trình nhỏ viết được `void main()`.

```java
public class Greeting { // Greeting.java
  public static void main(String[] args) {
    System.out.print("2 + 3 = "); // không xuống dòng
    System.out.println(2 + 3); // xuống dòng
  }
}
```

### Biên dịch và chạy
**`javac`** dịch `.java` thành **bytecode** `.class` (mã trung gian JVM hiểu). **`java`** khởi động JVM, nhận **tên class** chứ không nhận file `.class`.

- `javac Greeting.java`: sinh `Greeting.class`
- `java Greeting`: chạy theo tên class
- `java Greeting.java`: Java 11+, dịch trong bộ nhớ rồi chạy
- Có package: `java com.vinhnq.demo.Greeting`

### Ba loại lỗi
Lỗi càng phát hiện muộn càng đắt. **Lỗi logic** không bao giờ tự báo, chỉ test mới bắt được.

| Loại | Phát hiện lúc | Ví dụ |
| --- | --- | --- |
| Biên dịch | `javac` chạy | Thiếu `;`, sai tên biến |
| Runtime | Chương trình chạy | `1 / 0`, gọi trên `null` |
| Logic | Không bao giờ | Chia nguyên khi tính trung bình |

### Chia nguyên và tràn int
Hai `int` chia nhau là **chia nguyên**, cắt phần lẻ. `int * int` vượt 32 bit thì **quay vòng âm** mà không báo gì.

```java
int a = 7 / 2;        // 3
double b = 7.0 / 2;   // 3.5
double c = 1 / 3;     // 0.0: chia nguyên trước
int n = 1_000_000 * 1_000_001; // số âm
long m = 1_000_000L * 1_000_001; // đúng
Math.multiplyExact(x, y); // tràn thì ném lỗi
```

### Số thực có luật riêng
Số nguyên và số thực xử lý chia cho 0 khác nhau. **`double`** không biểu diễn chính xác phần lớn số thập phân, nên không so bằng `==`.

- `1 / 0` ném `ArithmeticException`
- `1.0 / 0` ra `Infinity`, không ném lỗi
- So bằng ngưỡng: `Math.abs(a - b) < 1e-9`

### Ghi nhớ
- Tên file trùng tên class `public`.
- `java` nhận tên class, không nhận `.class`.
- Lỗi logic nguy hiểm nhất vì im lặng.
- Một vế số thực thì phép chia mới ra số thực.
### Điểm phỏng vấn
- Vì sao `main` là `public static`? → JVM gọi khi chưa có object, từ ngoài class.
- `7 / 2` ra mấy? → 3, chia nguyên; viết `7.0 / 2` ra 3.5.
- Vì sao tích ra số âm? → `int` 32 bit tràn; dùng `long`.
### Lỗi thường gặp
- Gõ `java Greeting.class`, nhận lỗi không tìm thấy class.
- Viết `4 * (1 - 1/3 + 1/5)` và nhận ra 4.
- So hai `double` bằng `==` rồi thắc mắc kết quả sai.
::::

## 1. Vấn đề thật

Trang tiến độ học hiện `0%` cho mọi học viên suốt một tuần, kể cả người đã xong 37/40 bài. Log sạch, test xanh. Thủ phạm là một dòng `done / total * 100` với hai `int`.

## 2. Vì sao lỗi muộn thì đắt

**Ý chính:** mỗi lỗi bị chặn ở một trong ba trạm; trạm càng xa bàn phím, lỗi càng tốn tiền và càng khó tìm.

```mermaid
flowchart LR
  K["Gõ code"] --> C{"Compiler"}
  C -->|"chặn: sửa trong 10 giây"| K
  C --> R{"Lúc chạy"}
  R -->|"exception, stack trace: sửa trong vài phút"| K
  R --> U["Người dùng thấy số sai"]
  U -->|"không ai báo: vài ngày"| K
```

| Loại | Ai phát hiện | Có chỉ chỗ sai | Ở ngôn ngữ khác |
| --- | --- | --- | --- |
| Biên dịch | compiler, IDE | có: file, dòng, cột | Go, Rust, TypeScript cũng chặn trước khi chạy; Python, JavaScript thuần thì không có trạm này |
| Runtime | chương trình đang chạy | có: stack trace | Go `panic`, Python `ZeroDivisionError`, Node `TypeError` |
| Logic | test, hoặc người dùng | không | chia nguyên có ở Go, C#; JavaScript `7 / 2` ra `3.5` nhưng số lớn hơn 2^53 mất chính xác |

Lỗi logic không phải lỗi của Java: đó là lúc code làm **đúng điều bạn viết** nhưng **không đúng điều bạn muốn**.

## 3. Mô hình tư duy

**Ý chính:** đẩy lỗi về bên trái sơ đồ. Thứ có thể sai âm thầm thì biến nó thành lỗi biên dịch hoặc exception.

| Cách | Dùng khi | Không dùng khi |
| --- | --- | --- |
| `long` thay `int` | tổng tiền, số lượng cộng dồn, id | mảng lớn mà bộ nhớ đã đo là chật |
| `Math.multiplyExact`, `addExact` | số có thể tràn và tràn là bug (tiền, kho) | hàm băm cố ý để tràn quay vòng |
| Một vế số thực (`done * 100.0 / total`) | tỉ lệ, trung bình hiển thị | tiền: dùng `long` đơn vị nhỏ nhất hoặc `BigDecimal` |
| So `double` bằng ngưỡng | kết quả đo, toạ độ | tiền, khoá so sánh |
| `java Greeting.java`, compact source file | thử nhanh, script, học | service production: build JAR bằng Maven hoặc Gradle |

## 4. Trong Java

**Ý chính:** biên dịch rồi chạy, rồi đọc thông báo lỗi theo một thứ tự cố định: dòng đầu, rồi frame đầu tiên trong code của bạn.

```java
// Progress.java: javac Progress.java && java Progress
public class Progress {
    static double percent(int done, int total) {
        return done * 100.0 / total;          // 37, 40 -> 92.5; viết done / total * 100 thì ra 0
    }
    public static void main(String[] args) {
        System.out.println(percent(37, 40));
        System.out.println(1_000_000L * 1_000_001);        // 1000001000000
        System.out.println(Math.multiplyExact(1_000_000, 1_000_001)); // ném lỗi thay vì ra số âm
    }
}
```

```text
92.5
1000001000000
Exception in thread "main" java.lang.ArithmeticException: integer overflow
	at java.base/java.lang.Math.multiplyExact(Math.java:992)
	at Progress.main(Progress.java:9)
```

Đọc stack trace: dòng đầu là **loại lỗi và lý do**; các dòng `at` đi từ chỗ ném lên tới `main`. Bỏ qua frame của JDK (`java.base/...`), dừng ở frame đầu tiên mang tên class của bạn. Ngôn ngữ khác: Go in `panic: runtime error: integer divide by zero` kèm goroutine trace; Node in `TypeError` kèm `at file:line:col`; Python in traceback ngược lại, dòng gây lỗi nằm **cuối**.

::::deep[Hello World, cú pháp tối thiểu và lệnh dòng lệnh]
Chương trình Java nhỏ nhất là một class có hàm `main`. Ta biên dịch nó thành bytecode bằng `javac` rồi chạy bằng `java`.

```java
public class Greeting {
    public static void main(String[] args) {
        // In một dòng rồi xuống dòng
        System.out.println("Xin chào backend!");
        /* print không xuống dòng */
        System.out.print("Hai cộng ba = ");
        System.out.println(2 + 3);
    }
}
```

| Phần | Ý nghĩa |
| --- | --- |
| `public class Greeting` | Một file có tối đa một class `public`, tên file trùng tên class (`Greeting.java`) |
| `public static void main(String[] args)` | Điểm bắt đầu; `static` vì JVM gọi nó khi chưa có object nào |
| `print` / `println` | In liền / in xong xuống dòng; chuỗi trong `"..."`, câu lệnh kết thúc bằng `;` |
| Comment | `//` một dòng, `/* ... */` nhiều dòng, `/** ... */` là Javadoc |
| `+ - * / %` | **Bẫy đầu tiên:** hai số nguyên chia nhau thì cắt phần lẻ, `7 / 2 == 3`; một vế số thực thì `7.0 / 2 == 3.5` |

Tự biên dịch bằng dòng lệnh một lần để thấy việc IDE làm hộ. **Bytecode** là mã trung gian JVM hiểu, không phải mã máy của CPU.

```bash
mkdir -p ~/code/java-core && cd ~/code/java-core   # đường dẫn không dấu, không khoảng trắng cho đỡ rắc rối
javac Greeting.java        # sinh ra Greeting.class (bytecode)
java Greeting              # chạy: truyền TÊN CLASS, không có đuôi .class
java Greeting.java         # Java 11+: biên dịch trong bộ nhớ rồi chạy luôn, không sinh file .class
javap -c Greeting          # xem bytecode mà javac sinh ra
```

Chạy thẳng file nguồn có từ Java 11 (JEP 330); từ Java 22 (JEP 458) chương trình chạy kiểu này dùng được cả các file `.java` khác cùng thư mục.

:::pitfall[`java Greeting.class` báo không tìm thấy class]{level=junior}
`java` nhận **tên class** (hoặc file `.java` từ Java 11), không nhận file `.class`. `java Greeting.class` báo `Could not find or load main class Greeting.class`, vì JVM đi tìm class tên `class` trong package `Greeting`.

Nếu class nằm trong package `com.vinhnq.demo` thì đứng ở thư mục gốc chứa `com/` và chạy `java com.vinhnq.demo.Greeting`, hoặc chỉ classpath bằng `java -cp out com.vinhnq.demo.Greeting`.
:::

:::til[Compact source file của Java 25]{level=junior}
Từ Java 25 (JEP 512, preview từ Java 21), một chương trình nhỏ có thể viết gọn thành `void main() { IO.println("Hi"); }` (compact source file): không khai báo class, `main` không cần `public`, `static` hay tham số. Launcher ưu tiên `main` có `String[]`; nếu `main` không `static` thì nó tạo object bằng constructor không tham số rồi gọi. `IO` nằm trong `java.lang`, nên không cần import. Trên JDK 21, cùng file đó báo `unnamed classes are a preview feature and are disabled by default`. Code production vẫn viết class đầy đủ với `public static void main(String[] args)`.
:::
::::

::::deep[Ba loại lỗi và chia cho 0]
Lỗi càng phát hiện muộn càng đắt; lỗi logic không bao giờ tự báo nên chỉ test mới bắt được.

| Loại | Khi nào phát hiện | Ví dụ |
| --- | --- | --- |
| Lỗi cú pháp (compile error) | Lúc `javac` biên dịch | Thiếu `;`, gõ sai tên biến |
| Lỗi runtime (exception) | Lúc chạy | `1 / 0` ném `ArithmeticException`, truy cập `null` ném `NullPointerException` |
| Lỗi logic | Không có báo lỗi nào, chỉ ra kết quả sai | Dùng `/` của số nguyên khi tính trung bình |

**Exception** là đối tượng lỗi chương trình "ném" ra lúc chạy. Lỗi logic chỉ phòng được bằng unit test, kể cả trường hợp biên.

:::pitfall[`1 / 0` ném lỗi còn `1.0 / 0` ra `Infinity`]{level=junior}
Chia số nguyên `1 / 0` ném exception, còn `1.0 / 0` cho ra `Infinity` và `0.0 / 0` cho ra `NaN`. Số thực tuân theo chuẩn IEEE 754 (chuẩn chung về số dấu phẩy động) nên không ném lỗi.
:::

:::pitfall[`1/3` trong Java bằng 0, nên `4 * (1 - 1/3 + 1/5 - …)` ra 4]{level=junior}
Gõ chuỗi Leibniz bằng literal số nguyên, `4 * (1 - 1/3 + 1/5 - 1/7 + 1/9 - 1/11 + 1/13)` in ra `4`. Chia hai `int` là chia nguyên, nên `1/3`, `1/5`… đều bằng 0, và compiler không cảnh báo gì. Chỉ cần một vế là số thực (`1.0 / 3` hoặc `1 / 3.0`) thì mới là chia số thực.

Lỗi y hệt hay gặp khi tính phần trăm: `done / total * 100` với hai `int` gần như luôn ra 0; viết `done * 100.0 / total`.
:::
::::

::::deep[Bài luyện cơ bản 1.1–1.3: lệnh in, chữ JAVA cỡ lớn, text block và printf]
Nhóm bài này yêu cầu **không khai báo biến, không dùng vòng lặp**, chỉ in kết quả của biểu thức. Code đã chạy thử trên JDK 21.

**1.1. In ba dòng chào mừng** (về Java, về khoa học máy tính, về lập trình): ba lệnh `System.out.println`.

**1.2. In chữ JAVA cỡ lớn trên 4 dòng**, mỗi chữ cái được vẽ bằng chính ký tự của nó (J, A, V, A đứng cạnh nhau). Chỉ dùng lệnh in.

**1.3. In bảng `a`, `a^2`, `a^3` với a = 1, 2, 3, 4.**

```java
System.out.println("   J    A     V     V    A");
System.out.println("   J   A A     V   V    A A");
System.out.println("J  J  AAAAA     V V    AAAAA");
System.out.println(" J J A     A     V    A     A");
```

Output:

```text
   J    A     V     V    A
   J   A A     V   V    A A
J  J  AAAAA     V V    AAAAA
 J J A     A     V    A     A
```

Bài 1.2 không khó về logic; cái khó là canh cột. Vẽ hình trên giấy kẻ ô (hoặc editor dùng font monospace), đếm số dấu cách trước từng ký tự rồi mới gõ code. Chữ "A" rộng dần 1 ô mỗi dòng, chữ "V" hẹp dần, nên chỉ cần kiểm tra vị trí hai cạnh.

Senior sẽ làm gọn hơn bằng **text block** (Java 15+, chuỗi nhiều dòng trong `"""`): hình vẽ trong code trông y như output, không phải escape gì. Java tự bỏ phần thụt lề chung, tính theo dòng thụt ít nhất (kể cả dòng chứa dấu `"""` đóng):

```java
System.out.print("""
       J    A     V     V    A
       J   A A     V   V    A A
    J  J  AAAAA     V V    AAAAA
     J J A     A     V    A     A
    """);
```

Bài 1.3:

```java
System.out.printf("%-6s%-6s%-6s%n", "a", "a^2", "a^3");
System.out.printf("%-6d%-6d%-6d%n", 1, 1 * 1, 1 * 1 * 1);
System.out.printf("%-6d%-6d%-6d%n", 2, 2 * 2, 2 * 2 * 2);
System.out.printf("%-6d%-6d%-6d%n", 3, 3 * 3, 3 * 3 * 3);
System.out.printf("%-6d%-6d%-6d%n", 4, 4 * 4, 4 * 4 * 4);
```

```text
a     a^2   a^3
1     1     1
2     4     8
3     9     27
4     16    64
```

`%-6d` nghĩa là căn trái trong 6 ô; để `printf` canh cột thay vì đếm dấu cách bằng tay. Đề cấm biến và vòng lặp nên phải lặp lại 4 lệnh; ngoài đời sẽ viết `for (int a = 1; a <= 4; a++)` với một lệnh `printf`. Không dùng `Math.pow(a, 2)` cho số nguyên: nó trả về `double` (in ra `4.0`) và chậm hơn phép nhân.
::::

::::deep[Bài luyện cơ bản 1.4–1.6: Math.PI, chuỗi Leibniz và công thức Gauss]
**1.4–1.5. Chu vi và diện tích hình tròn (r = 5,5 cm) và hình chữ nhật (4,5 × 7,9 cm).**

**1.6. In kết quả của bốn biểu thức:** (a) `(9,5 × 4,5 − 2,5 × 3) / (45,5 − 3,5)`, (b) `1 + 2 + … + 9`, (c) `1 + 2 + … + 1 000 000`, (d) `4 × (1 − 1/3 + 1/5 − 1/7 + 1/9 − 1/11 + 1/13)`.

Hai bài này gặp đủ ba bẫy số: `4.5 * 7.9` in ra `35.550000000000004`, (d) gõ bằng số nguyên thì ra `4`, và (c) tính bằng `int` thì ra số âm.

```java
System.out.println("Chu vi tròn: " + 2 * Math.PI * 5.5);        // 34.557...
System.out.println("Diện tích tròn: " + Math.PI * 5.5 * 5.5);   // 95.033...
System.out.println("Chu vi CN: " + 2 * (4.5 + 7.9));            // 24.8
System.out.printf("Diện tích CN: %.2f%n", 4.5 * 7.9);           // 35.55
```

Dùng `Math.PI` thay cho `3.14`. In thẳng `4.5 * 7.9` sẽ ra `35.550000000000004`, vì số thực nhị phân không biểu diễn chính xác được 0,1. Muốn hiển thị đẹp thì dùng `%.2f`.

```java
System.out.println((9.5 * 4.5 - 2.5 * 3) / (45.5 - 3.5));   // (a) 0.8392857142857143
System.out.println(1 + 2 + 3 + 4 + 5 + 6 + 7 + 8 + 9);       // (b) 45
System.out.println(4 * (1.0 - 1.0 / 3 + 1.0 / 5 - 1.0 / 7
        + 1.0 / 9 - 1.0 / 11 + 1.0 / 13));                   // (d) 3.2837384837384844
```

(a) và (b) chỉ là gõ đúng thứ tự ưu tiên: nhân làm trước trừ, mẫu số phải đặt trong ngoặc. Biểu thức (d) là 7 số hạng đầu của **chuỗi Leibniz**: `π/4 = 1 − 1/3 + 1/5 − 1/7 + …`.

Kết quả 3,28 còn xa 3,14159 vì chuỗi này hội tụ rất chậm: thêm số hạng `−1/15` thì ra 3,017, và cần hàng triệu số hạng mới đúng được 6 chữ số. Bài cho thấy máy tính tính xấp xỉ π bằng cách cộng dồn; code thật thì cứ dùng `Math.PI`.

Với (c), không được dùng vòng lặp thì dùng công thức Gauss `n(n+1)/2`:

```java
System.out.println(1_000_000L * (1_000_000L + 1) / 2); // 500000500000
System.out.println(1_000_000 * (1_000_000 + 1) / 2);   // -363189984 do tràn int!
```

Đây là bài học về **tràn số** (overflow: kết quả vượt giới hạn của kiểu): nhân hai `int` cho ra `int`, và kết quả bị quay vòng mà không báo lỗi gì. Chỉ cần một toán hạng là `long` thì cả phép tính được làm bằng `long`.
::::

::::deep[Bài luyện cơ bản 1.7–1.10: đổi đơn vị, dự báo dân số, quy tắc Cramer]
**1.7. Vận động viên chạy 14 km trong 45 phút 30 giây, tính tốc độ theo dặm/giờ (1 dặm = 1,6 km).**

**1.8. Chạy 24 dặm trong 1 giờ 40 phút 35 giây, tính km/giờ.**

**1.9. Dự báo dân số 5 năm tới.** Giả định cứ 7 giây có một ca sinh, 13 giây có một người mất, 45 giây có một người nhập cư; dân số hiện tại 312 032 486; một năm 365 ngày.

```java
System.out.println((14 / 1.6) / ((45 * 60 + 30) / 3600.0)); // 1.7: ≈ 11.54 mph
System.out.println((24 * 1.6) / ((1 * 3600 + 40 * 60 + 35) / 3600.0)); // 1.8: ≈ 22.91 km/h
```

Chú ý `3600.0`: nếu viết `3600`, phép chia giây cho 3600 sẽ là chia nguyên và ra 0 hoặc 1.

```java
// số giây một năm = 365 * 24 * 60 * 60 = 31_536_000
System.out.println(312_032_486L + 31_536_000L * 1 / 7 - 31_536_000L * 1 / 13 + 31_536_000L * 1 / 45);
System.out.println(312_032_486L + 31_536_000L * 2 / 7 - 31_536_000L * 2 / 13 + 31_536_000L * 2 / 45);
// ... lặp lại với 3, 4, 5 năm. Kết quả năm 1 là 314812582, năm 5 là 325932970
```

Mỗi năm tính từ *tổng số giây*. Nếu lấy kết quả một năm rồi nhân 5 thì sai số do chia nguyên sẽ cộng dồn.

**1.10. Giải hệ 2×2 bằng quy tắc Cramer.** Với hệ `ax + by = e`, `cx + dy = f`, khi `ad − bc ≠ 0` thì `x = (ed − bf)/(ad − bc)` và `y = (af − ec)/(ad − bc)`. Đề cho hệ:

```text
3.4x + 50.2y = 44.5
2.1x + 0.55y = 5.9
```

Tức là a = 3,4, b = 50,2, c = 2,1, d = 0,55, e = 44,5, f = 5,9. Định thức `ad − bc = 1,87 − 105,42 = −103,55` khác 0 nên hệ có đúng một nghiệm. Thay số vào công thức:

```java
System.out.println("x = " + (44.5 * 0.55 - 50.2 * 5.9) / (3.4 * 0.55 - 50.2 * 2.1)); // 2.623901496861419
System.out.println("y = " + (3.4 * 5.9 - 44.5 * 2.1) / (3.4 * 0.55 - 50.2 * 2.1));   // 0.7087397392563978
```

Kiểm tra bằng cách thay ngược lại: `3,4 · 2,6239 + 50,2 · 0,7087 ≈ 44,5` và `2,1 · 2,6239 + 0,55 · 0,7087 ≈ 5,9`. Đề in hệ số là `.55`; Java cũng chấp nhận literal `.55`, nhưng `0.55` dễ đọc hơn.

Để chắc công thức đã gõ đúng, thử trước với một hệ có nghiệm nguyên, ví dụ `2x + 3y = 8`, `5x − y = 3` (nghiệm x = 1, y = 2):

```java
System.out.println("x = " + (8.0 * -1 - 3 * 3) / (2 * -1 - 3 * 5));  // 1.0
System.out.println("y = " + (2.0 * 3 - 5 * 8) / (2 * -1 - 3 * 5));   // 2.0
```

Senior sẽ làm thêm:

- In bằng `printf("%.4f")` thay vì 16 chữ số thập phân.
- Kiểm tra định thức bằng ngưỡng (`Math.abs(det) < 1e-9`) chứ không so `== 0`, vì với `double` một định thức "bằng 0" về toán học thường ra số rất nhỏ như `1e-17`.
- Với hệ lớn hơn thì dùng khử Gauss hoặc thư viện (Apache Commons Math), vì quy tắc Cramer phải tính n + 1 định thức, quá tốn khi n lớn.
::::

## 5. Làm việc với AI

**Ý chính:** AI sửa lỗi biên dịch rất giỏi, nhưng hay "sửa" lỗi runtime bằng cách giấu nó và không tự thấy lỗi logic; phần đó là việc của bạn.

**Giao cho AI:** giải thích một thông báo lỗi lạ, sinh các trường hợp biên cho test (0, âm, `Integer.MAX_VALUE`, danh sách rỗng), viết lại dãy `println` thành `printf` hoặc text block.

**Tự kiểm trong code AI viết:**

- [ ] Mọi phép `/` giữa hai số nguyên là cố ý; tỉ lệ, trung bình có một vế số thực.
- [ ] Phép nhân, cộng dồn tiền hoặc số lượng dùng `long` hoặc `Math.*Exact`.
- [ ] Không so hai `double` bằng `==`; tiền không nằm trong `double`.
- [ ] Không có `try/catch` mới chỉ để chặn exception mà không xử lý gì (`return 0`, `return null`).
- [ ] Có test cho trường hợp biên: mẫu số 0, danh sách rỗng, số rất lớn.
- [ ] Code chạy được bằng `javac` + `java` (hoặc `mvn test`), không chỉ "trông đúng".

**Prompt mẫu:**

```text
Đây là thông báo lỗi và file Java liên quan.
1. Giải thích dòng đầu của lỗi bằng một câu, và chỉ ra dòng code gây lỗi.
2. Đây là lỗi biên dịch, runtime hay logic? Vì sao.
3. Đề xuất cách sửa gốc, không bọc try/catch để giấu lỗi.
4. Viết một test JUnit thất bại với code hiện tại và qua với bản sửa.
```

## 6. Bài tập thời AI

**Ý chính:** luyện đọc lỗi và duyệt bản sửa của AI, không luyện gõ lệnh in.

### Bài 1: Đọc lỗi biên dịch

Bạn đổi tên file cho "đúng chuẩn chữ thường" và AI đồng ý. `javac greeting.java` báo:

```text
greeting.java:1: error: class Greeting is public, should be declared in a file named Greeting.java
public class Greeting {
       ^
1 error
```

Nêu nguyên nhân, hai cách sửa, và vì sao AI có thể đã bỏ sót quy tắc này.

::::deep[Lời giải Bài 1]
Quy tắc: class `public` phải nằm trong file trùng tên, kể cả hoa thường. Sửa: đổi tên file về `Greeting.java` (đúng chuẩn Java), hoặc bỏ `public` khỏi class nếu đây chỉ là file thử. Trên macOS và Windows hệ thống file thường không phân biệt hoa thường nên đổi tên có thể "trông như chạy được" ở máy này rồi hỏng trên Linux CI. AI chỉ thấy nội dung file, không thấy tên file, nên dễ bỏ sót. Đọc dòng `error:` trước, phần còn lại chỉ là vị trí.
::::

### Bài 2: Duyệt bản sửa lỗi runtime của AI

Báo cáo đêm qua dừng với:

```text
Exception in thread "main" java.lang.ArithmeticException: / by zero
	at Progress.average(Progress.java:11)
	at Progress.main(Progress.java:18)
```

AI đề xuất bọc `average` trong `try { ... } catch (ArithmeticException e) { return 0; }` và mô tả "đã xử lý triệt để". Bạn có duyệt không?

::::deep[Lời giải Bài 2]
Không. Frame đầu tiên trong code của bạn là `Progress.average` dòng 11: `sum / scores.length` với mảng rỗng. Bản sửa của AI biến lỗi runtime (có stack trace) thành lỗi logic (im lặng): học viên chưa có điểm hiện trung bình 0, trông như bị điểm kém. Sửa gốc: quyết định nghiệp vụ cho trường hợp rỗng (trả `OptionalDouble`, hoặc hiện "chưa có điểm"), viết test với mảng rỗng, và nếu cần số thực thì `(double) sum / scores.length`. Chạy thử trên JDK 21 cho đúng thông báo trên.
::::

### Bài 3: Chọn trong ba bản sửa của AI

Hàm `percent(int done, int total)` trả `0.0` với `37, 40`. AI đưa ba bản; chọn và loại có lý do:

```java
return (double) (done / total) * 100;   // A
return done * 100.0 / total;            // B
return done / total * 100.0;            // C
```

::::deep[Lời giải Bài 3]
Chọn **B**: `done * 100.0` là số thực ngay từ đầu, `37, 40` ra `92.5` (đã chạy trên JDK 21). **A** ép kiểu *sau* khi chia nguyên xong: `(double) 0 * 100` vẫn là `0.0`, đây là lỗi tinh vi vì có chữ `double` trông như đã sửa. **C** cũng chia nguyên trước (`37 / 40 == 0`). Test chứng minh: `assertEquals(92.5, percent(37, 40), 1e-9)` đỏ với A và C. Với `total == 0`, B trả `NaN` hoặc `Infinity` thay vì ném lỗi; nên chặn bằng guard clause trước.
::::

## Ghi nhớ

- [ ] Biên dịch bằng `javac`, chạy bằng `java <tên class>` hoặc `java File.java`; biết `void main()` chỉ là cách viết gọn cho chương trình nhỏ từ Java 25.
- [ ] Phân biệt ba loại lỗi; lỗi logic nguy hiểm nhất vì không báo gì.
- [ ] Đọc stack trace: dòng đầu, rồi frame đầu tiên trong code của mình.
- [ ] `7 / 2 == 3`; `1_000_000 * 1_000_001` tràn số: dùng `long` hoặc `Math.multiplyExact`; `1.0 / 0` ra `Infinity`.
- [ ] Không so hai `double` bằng `==`, so bằng ngưỡng.
- [ ] Từ chối bản sửa của AI giấu exception bằng `catch` trả giá trị mặc định.

## Tham khảo

- [JEP 330: Launch Single-File Source-Code Programs](https://openjdk.org/jeps/330) (Java 11)
- [JEP 458: Launch Multi-File Source-Code Programs](https://openjdk.org/jeps/458) (Java 22)
- [JEP 512: Compact Source Files and Instance Main Methods](https://openjdk.org/jeps/512) (Java 25)

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu dùng khi phỏng vấn |
| --- | --- | --- | --- |
| runtime exception | /ˈrʌntaɪm/ | lỗi xảy ra lúc chạy | "Dividing an int by zero throws a runtime exception." |
| compiler | /kəmˈpaɪlər/ | trình biên dịch | "javac is the compiler; the JVM never sees the .java file." |
| text block | | chuỗi nhiều dòng `"""` (Java 15+) | "I keep the SQL in a text block so it reads the same as in the database console." |
| syntax error | /ˈsɪntæks/ | lỗi cú pháp | "A syntax error stops javac, so the program never runs." |
| integer division | /ˈɪntɪdʒər dɪˈvɪʒn/ | phép chia nguyên | "Integer division truncates, so I cast one operand to double first." |
| integer overflow | /ˈoʊvərfloʊ/ | tràn số nguyên | "The sum overflowed int, so I switched the accumulator to long." |
| entry point | /ˈentri pɔɪnt/ | điểm bắt đầu chương trình | "main is the entry point the JVM calls first." |
| format specifier | /ˈfɔːrmæt ˈspesɪfaɪər/ | ký hiệu định dạng trong printf | "%-6d is a format specifier for a left-aligned integer six characters wide." |
| stack trace | /stæk treɪs/ | vết ngăn xếp lời gọi | "I read the first frame of the stack trace that belongs to our code." |
