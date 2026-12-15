---
title: "Java cơ bản: Hello World, biên dịch, ba loại lỗi và bài tập đầu tiên"
description: "Vì sao lỗi càng phát hiện muộn càng đắt: lỗi biên dịch, lỗi runtime và lỗi logic im lặng như chia nguyên, tràn số; javac, java và compact source file của Java 25; cách đọc thông báo lỗi và duyệt code AI viết."
date: 2026-11-17
area: java-core
level: junior
access: free
kind: concept
series: backend-fundamentals
tags: [hello-world, javac, integer-division, compile-error, integer-overflow]
---

> Cụm bài **Java cơ bản**: [1. JVM và JDK](/posts/java-co-ban) · **2. Hello World và ba loại lỗi** · [3. Biến và kiểu dữ liệu](/posts/bien-va-kieu-du-lieu-java) · [4. Toán tử và rẽ nhánh](/posts/toan-tu-va-re-nhanh-java) · [5. Vòng lặp và hàm](/posts/java-co-ban-phan-2) · [6. Mảng và chuỗi](/posts/mang-va-chuoi-java)

:::summary
```mermaid
flowchart LR
  SRC["Greeting.java"] -->|"javac"| BC["Greeting.class"]
  BC -->|"java Greeting"| JVM["JVM chạy main"]
  SRC -.->|"rẻ nhất"| E1["Lỗi biên dịch"]
  JVM -.->|"có stack trace"| E2["Lỗi runtime"]
  JVM -.->|"im lặng, đắt nhất"| E3["Lỗi logic"]
```

- `javac` dịch `.java` thành bytecode `.class`; `java` nhận **tên class** (`java Greeting`), hoặc chạy thẳng file nguồn `java Greeting.java`.
- Ba loại lỗi: **biên dịch** (`javac` chặn), **runtime** (exception kèm stack trace), **logic** (không báo gì, chỉ sai kết quả).
- Lỗi càng phát hiện muộn càng đắt; việc của bạn là đẩy lỗi logic thành lỗi biên dịch hoặc runtime.
- Bẫy kinh điển: `7 / 2 == 3`, `1_000_000 * 1_000_001` ra số âm, `double` so bằng `==`.
- Đọc dòng đầu và frame đầu tiên trong code của bạn trước khi hỏi AI.

**Đọc tiếp nếu:** bạn mới viết Java, hoặc hay dán nguyên thông báo lỗi cho AI mà không tự đọc.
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
Hai `int` chia nhau là **chia nguyên**, cắt phần lẻ. `int * int` vượt 32 bit thì **quay vòng** (thường ra số âm) mà không báo gì.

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
- Viết `4 * (1 - 1/3 + 1/5)` và nhận kết quả 4.
- So hai `double` bằng `==` rồi thắc mắc kết quả sai.
::::

## 1. Vấn đề

Trang tiến độ học hiện **0%** cho mọi học viên suốt một tuần, kể cả người đã xong 37/40 bài. Log sạch, test xanh. Thủ phạm là một dòng `done / total * 100` với hai `int`.

## 2. Ý chính

Mỗi lỗi bị chặn ở một trong ba trạm; trạm càng xa bàn phím, lỗi càng tốn tiền và càng khó tìm.

| Loại | Ai phát hiện | Có chỉ chỗ sai | Sửa mất |
| --- | --- | --- | --- |
| Biên dịch | compiler, IDE | có: file, dòng, cột | vài giây |
| Runtime | chương trình đang chạy | có: stack trace | vài phút |
| Logic | test, hoặc người dùng | không | có khi vài ngày |

Lỗi logic không phải lỗi của Java: code làm **đúng điều bạn viết** nhưng **không đúng điều bạn muốn**. Python và JavaScript thuần không có trạm biên dịch.

### 2.1 Đẩy lỗi về bên trái bằng cách nào?

| Cách | Dùng khi | Không dùng khi |
| --- | --- | --- |
| `long` thay `int` | tổng tiền, số lượng cộng dồn, id | mảng lớn mà bộ nhớ đã đo là chật |
| `Math.multiplyExact`, `addExact` | tràn số là bug (tiền, kho) | hàm băm cố ý tràn quay vòng |
| Một vế số thực (`done * 100.0 / total`) | tỉ lệ, trung bình hiển thị | tiền: dùng `long` hoặc `BigDecimal` |
| So `double` bằng ngưỡng | kết quả đo, toạ độ | tiền, khoá so sánh |
| `java Greeting.java` | thử nhanh, script, học | service production: build JAR bằng Maven, Gradle |

## 3. Trong Java

Biên dịch, chạy, rồi đọc lỗi theo thứ tự cố định.

```java
// Progress.java: javac Progress.java && java Progress
public class Progress {
    static double percent(int done, int total) {
        return done * 100.0 / total;         // 37, 40 -> 92.5; viết done / total * 100 thì ra 0
    }
    public static void main(String[] args) {
        System.out.println(percent(37, 40));                       // 92.5
        System.out.println(1_000_000L * 1_000_001);                // 1000001000000
        System.out.println(Math.multiplyExact(1_000_000, 1_000_001));
        // Exception in thread "main" java.lang.ArithmeticException: integer overflow
        //     at java.base/java.lang.Math.multiplyExact(Math.java:...)
        //     at Progress.main(Progress.java:9)
    }
}
```

Đọc stack trace: dòng đầu là **loại lỗi và lý do**; các dòng `at` đi từ chỗ ném lên tới `main`. Bỏ qua frame của JDK (`java.base/...`), dừng ở frame đầu tiên mang tên class của bạn. Python thì ngược lại: dòng gây lỗi nằm **cuối** traceback.

::::deep[Hello World, chia cho 0 và lỗi biên dịch hay gặp]
- Class `public` phải nằm trong file trùng tên, kể cả hoa thường: `public class Greeting` trong `greeting.java` báo `class Greeting is public, should be declared in a file named Greeting.java`. macOS và Windows thường không phân biệt hoa thường, nên lỗi có khi chỉ lộ trên Linux CI.
- `1 / 0` ném `ArithmeticException: / by zero`; `1.0 / 0` ra `Infinity`, `0.0 / 0` ra `NaN`, không ném gì.
- `4.5 * 7.9` in `35.550000000000004`: số thực nhị phân không biểu diễn đúng mọi số thập phân.
- `1 + 2 + ... + 1_000_000` tính bằng `int` in ra `1784293664` thay vì `500000500000`: tổng vượt `Integer.MAX_VALUE` (2.147.483.647) nên bị quay vòng. Kết quả tràn không phải lúc nào cũng âm.
- `java Greeting.java` biên dịch trong bộ nhớ rồi chạy luôn, không sinh file `.class`.
::::

## 4. Làm việc với AI

AI sửa lỗi biên dịch rất giỏi, nhưng hay "sửa" lỗi runtime bằng cách giấu nó, và không tự thấy lỗi logic.

**Giao cho AI:** giải thích thông báo lỗi lạ, sinh trường hợp biên cho test (0, âm, `Integer.MAX_VALUE`, danh sách rỗng).

**Tự kiểm trong code AI viết:**

- [ ] Mọi phép `/` giữa hai số nguyên là cố ý; tỉ lệ, trung bình có một vế số thực.
- [ ] Phép nhân, cộng dồn tiền hoặc số lượng dùng `long` hoặc `Math.*Exact`.
- [ ] Không so hai `double` bằng `==`; tiền không nằm trong `double`.
- [ ] Không có `try/catch` mới chỉ để chặn exception (`return 0`, `return null`).
- [ ] Có test cho mẫu số 0, danh sách rỗng, số rất lớn.

## 5. Bài tập

### Bài 1: Duyệt bản sửa lỗi runtime

Báo cáo đêm qua dừng với `ArithmeticException: / by zero at Progress.average(Progress.java:11)`. AI đề xuất bọc `average` trong `try { ... } catch (ArithmeticException e) { return 0; }` và mô tả "đã xử lý triệt để". Bạn có duyệt không?

::::deep[Lời giải Bài 1]
Không. Frame đầu tiên trong code của bạn là dòng 11: `sum / scores.length` với mảng rỗng. Bản sửa biến lỗi runtime (có stack trace) thành lỗi logic (im lặng): học viên chưa có điểm hiện trung bình 0, trông như bị điểm kém.

Sửa gốc: quyết định nghiệp vụ cho trường hợp rỗng (trả `OptionalDouble`, hoặc hiện "chưa có điểm"), viết test với mảng rỗng, và nếu cần số thực thì `(double) sum / scores.length`.
::::

### Bài 2: Chọn trong ba bản sửa

`percent(int done, int total)` trả `0.0` với `37, 40`. AI đưa ba bản; chọn và loại có lý do.

```java
return (double) (done / total) * 100;   // A
return done * 100.0 / total;            // B
return done / total * 100.0;            // C
```

::::deep[Lời giải Bài 2]
Chọn **B**: `done * 100.0` là số thực ngay từ đầu, ra `92.5`. **A** ép kiểu *sau* khi chia nguyên: `(double) 0 * 100` vẫn là `0.0`; lỗi tinh vi vì có chữ `double` trông như đã sửa. **C** cũng chia nguyên trước (`37 / 40 == 0`).

Test: `assertEquals(92.5, percent(37, 40), 1e-9)` đỏ với A và C. Với `total == 0`, B trả `NaN` hoặc `Infinity` thay vì ném lỗi; chặn bằng guard clause trước.
::::

## Tóm tắt

- `javac` ra bytecode, `java` chạy theo tên class.
- Ba loại lỗi; lỗi logic nguy hiểm nhất vì không báo gì.
- Đọc stack trace: dòng đầu, rồi frame đầu tiên trong code của mình.
- `7 / 2 == 3`; số có thể tràn dùng `long` hoặc `Math.multiplyExact`.
- Từ chối bản sửa giấu exception bằng `catch` trả giá trị mặc định.

Đọc thêm: [Phần 3: Biến và kiểu dữ liệu](/posts/bien-va-kieu-du-lieu-java).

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
