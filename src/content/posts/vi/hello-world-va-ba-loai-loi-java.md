---
title: "Java cơ bản: Hello World, biên dịch, ba loại lỗi và bài tập đầu tiên"
description: "Viết chương trình Java đầu tiên rồi làm hỏng nó theo ba cách: quên dấu chấm phẩy, chia cho số 0, và một phép chia ra 0% mà không báo gì. Kèm cách đọc từng loại thông báo lỗi."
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
Java báo lỗi ở hai thời điểm: lúc dịch code và lúc code đang chạy. Cả hai đều chỉ rõ file và dòng, nên đọc kỹ thông báo là gần tìm ra rồi. Có một loại thứ ba không báo gì, chương trình chạy êm và cho kết quả sai, như 37 chia 40 ra 0. Muốn thấy loại này thì tự tính trước đáp số rồi đem so.
:::

::::sheet
### Cấu trúc chương trình Java với class và main
Chương trình Java bắt đầu chạy từ hàm **`main`**. Trước Java 25, `main` nằm trong class và là `static`, vì JVM gọi nó khi chưa có object. Từ Java 25, chương trình nhỏ chỉ cần `void main()`.

```java
public class Greeting { // Greeting.java
  public static void main(String[] args) {
    System.out.print("2 + 3 = "); // không xuống dòng
    System.out.println(2 + 3); // xuống dòng
  }
}
```

### Biên dịch với javac và chạy với java
Lệnh `javac` dịch `.java` thành **bytecode** `.class` cho JVM đọc. Lệnh `java` khởi động JVM và chạy class theo tên.

- `javac Greeting.java` tạo ra file `Greeting.class`
- `java Greeting` chạy class đó
- `java Greeting.java` dịch trong bộ nhớ rồi chạy (Java 11+)
- Class có package thì gõ `java com.vinhnq.demo.Greeting`

### Lỗi biên dịch, lỗi runtime và lỗi logic
Lỗi phát hiện càng muộn thì sửa càng tốn công. Java không báo **lỗi logic**, nên bạn phải tính trước đáp số rồi so.

| Loại | Phát hiện lúc | Ví dụ |
| --- | --- | --- |
| Biên dịch | Đang dịch code | Thiếu `;`, sai tên biến |
| Runtime | Chương trình đang chạy | `1 / 0`, gọi hàm trên `null` |
| Logic | Java không phát hiện | Chia nguyên khi tính trung bình |

### Chia số nguyên và tràn int
Chia hai số `int` thì Java bỏ phần lẻ. Tích hai số `int` vượt 32 bit thì bị **tràn số** và ra kết quả sai mà Java không báo.

```java
int a = 7 / 2;        // 3
double b = 7.0 / 2;   // 3.5
double c = 1 / 3;     // 0.0: chia nguyên trước
int n = 1_000_000 * 1_000_001; // số âm
long m = 1_000_000L * 1_000_001; // đúng
Math.multiplyExact(x, y); // tràn thì ném lỗi
```

### Chia cho 0 và so sánh số double
Số nguyên chia cho 0 thì báo lỗi, còn số `double` thì không. `double` không lưu chính xác phần lớn số thập phân, nên đừng so sánh bằng `==`.

- `1 / 0` ném `ArithmeticException`
- `1.0 / 0` ra `Infinity`, `0.0 / 0` ra `NaN`
- So sánh bằng `Math.abs(a - b) < 1e-9`

### Ghi nhớ
- Tên file phải trùng tên class `public`.
- Lệnh `java` nhận tên class, không nhận file `.class`.
- Lỗi logic khó thấy nhất vì Java không báo.
- Phép chia giữ phần lẻ khi có một số `double`.
### Điểm phỏng vấn
- Vì sao `main` là `public static`? → JVM gọi nó từ ngoài class, khi chưa có object.
- `7 / 2` ra mấy? → Ra 3 vì chia hai số nguyên, còn `7.0 / 2` ra 3.5.
- Vì sao tích hai số dương ra số âm? → `int` bị tràn, cần dùng `long`.
### Lỗi thường gặp
- Gõ `java Greeting.class`, nhận lỗi không tìm thấy class.
- Viết `4 * (1 - 1/3 + 1/5)` và nhận kết quả 4.
- So sánh hai số `double` bằng `==` nên nhận kết quả sai.
::::

Trang tiến độ của một khoá học hiện 0% cho mọi học viên suốt một tuần, kể cả người đã xong 37 trên 40 bài. Không có thông báo lỗi nào. Nguyên nhân là một phép chia, và lát nữa bạn sẽ gõ lại đúng phép chia đó. Trước hết cần một chương trình chạy được đã.

Tạo file `Hello.java` với ba dòng:

```java
void main() {
    IO.println("Xin chào");
}
```

`main` là nơi chương trình bắt đầu, máy làm lần lượt từng dòng nằm giữa hai dấu ngoặc nhọn. `IO.println` in một dòng chữ ra màn hình. Mở terminal ở thư mục chứa file, gõ `java Hello.java`, bạn sẽ thấy `Xin chào`. Cách viết ngắn này cần Java 25, chưa cài thì xem [phần 1](https://steelreed.com/posts/java-co-ban/).

## Lỗi biên dịch khi thiếu dấu chấm phẩy

Xoá dấu `;` ở dòng 2 rồi chạy lại:

```text
Hello.java:2: error: ';' expected
    IO.println("Xin chào")
                          ^
1 error
error: compilation failed
```

Đọc từ trái sang: file `Hello.java`, dòng 2, đang thiếu dấu `;`. Dấu `^` chỉ đúng chỗ thiếu. Chương trình chưa chạy dòng nào cả. Java phải dịch file của bạn sang dạng máy hiểu được trước, bước này gọi là biên dịch (compile), và nó dừng luôn ở đó.

Lỗi biên dịch dễ sửa nhất, vì Java chỉ ra chỗ sai và bạn thường sửa xong trong vài giây. Có lúc hiện ra cả chục lỗi, bạn cứ sửa lỗi trên cùng rồi dịch lại, vì những lỗi sau thường do nó kéo theo.

## Lỗi runtime khi chia cho 0 và cách đọc stack trace

Chương trình tiếp theo tính điểm trung bình, lưu thành `Diem.java`:

```java
void main() {
    int[] scores = {};              // chưa có điểm nào
    IO.println(average(scores));
}

int average(int[] scores) {
    int sum = 0;
    for (int s : scores) sum += s;  // cộng dồn từng điểm
    return sum / scores.length;     // chia cho số lượng điểm
}
```

`int` là số nguyên, `int[]` là một dãy số nguyên. `average` là một hàm: đưa cho nó dãy điểm, nó trả lại điểm trung bình. Đoạn này biên dịch được, nhưng chạy thì gặp lỗi:

```text
Exception in thread "main" java.lang.ArithmeticException: / by zero
	at Diem.average(Diem.java:9)
	at Diem.main(Diem.java:3)
```

Dãy điểm đang rỗng nên `scores.length` là 0, mà số nguyên thì không chia cho 0 được. Java dừng chương trình và đưa ra một exception, tức là một bản báo cáo sự cố. Lỗi xảy ra trong lúc chạy như thế này gọi là lỗi runtime. Nó chỉ xảy ra khi gặp đúng dữ liệu gây lỗi, nên có thể nhiều tháng sau mới có người thấy.

Bản báo cáo đọc từ trên xuống. Dòng đầu cho biết chuyện gì xảy ra. Dòng `at` đầu tiên là nơi xảy ra, dòng 9 trong `average`. Dòng `at` kế tiếp là nơi đã gọi `average`. Cả khối này gọi là stack trace. Ở chương trình lớn hơn, mấy dòng `at` trên cùng có thể mở đầu bằng `java.base/`, đó là code có sẵn của Java, bạn bỏ qua và đi xuống tới dòng đầu tiên mang tên file của mình. Mở dòng đó ra xem trước khi dán cả khối cho AI.

## Lỗi logic khi chia hai số nguyên

Giờ tới phép chia ở đầu bài, trong `Progress.java`:

```java
double percent(int done, int total) {
    return done / total * 100;
}

void main() {
    IO.println(percent(37, 40));   // 0.0
}
```

`double` là kiểu số có phần lẻ, nên nhìn qua tưởng đã ổn. Nhưng Java tính `done / total` trước, và cả hai đều là số nguyên. Số nguyên chia số nguyên ra số nguyên, phần lẻ bị bỏ đi, nên 0,925 chỉ còn 0. Nhân tiếp với 100 vẫn là 0.

Sửa bằng cách đưa một số có phần lẻ vào ngay từ đầu: `done * 100.0 / total` ra `92.5`.

Loại này gọi là lỗi logic. Java đã làm đúng những gì bạn viết, nó không có cách nào biết bạn muốn khác. Chỉ có bạn bắt được, bằng cách tính sẵn đáp số cho một ví dụ rồi so với kết quả. Nhớ chọn ví dụ của người mới học xong một phần, vì với người xong 40 trên 40 thì đoạn code sai này vẫn ra 100.

Một lỗi logic nữa bạn sẽ sớm gặp: `int` chỉ chứa được tới 2.147.483.647, nên `1_000_000 * 1_000_001` in ra `-726379968`. Viết `Math.multiplyExact(1_000_000, 1_000_001)` thì chương trình dừng với `ArithmeticException: integer overflow`. Chương trình dừng thì bạn biết có lỗi để sửa, còn chạy tiếp với số sai thì rất khó phát hiện. [Phần 3](https://steelreed.com/posts/bien-va-kieu-du-lieu-java/) giải thích kỹ về giới hạn của `int`.

## public static void main trong code trước Java 25

Code trước Java 25, và phần lớn code ở công ty, mở đầu dài hơn nhiều:

```java
public class Greeting {
    public static void main(String[] args) {
        System.out.println("Xin chào");
    }
}
```

Nó làm đúng việc của `Hello.java`. `class` là cái khung chứa code, ở bản ngắn thì Java tự dựng khung giúp bạn. Class có chữ `public` phải nằm trong file trùng tên, đúng cả chữ hoa chữ thường. Đặt sai thì `javac` báo `class Greeting is public, should be declared in a file named Greeting.java`.

Dự án thật cũng tách bước dịch khỏi bước chạy: `javac Greeting.java` sinh ra `Greeting.class`, rồi `java Greeting` chạy nó. Lệnh sau nhận tên class, nên gõ `java Greeting.class` sẽ gặp `Could not find or load main class Greeting.class`.

```mermaid
flowchart LR
  SRC["Greeting.java"] -->|"javac"| BC["Greeting.class"]
  BC -->|"java Greeting"| JVM["JVM chạy main"]
  SRC -.->|"rẻ nhất"| E1["Lỗi biên dịch"]
  JVM -.->|"có stack trace"| E2["Lỗi runtime"]
  JVM -.->|"im lặng, đắt nhất"| E3["Lỗi logic"]
```

JVM trong hình là chương trình đọc file `.class` và chạy nó.

## Bài tập

### Bài 1: Bản sửa dùng try-catch cho lỗi chia cho 0

Bạn đưa lỗi `/ by zero` ở `Diem.java` cho AI. Nó bọc phần thân hàm `average` trong `try { ... } catch (ArithmeticException e) { return 0; }`, nghĩa là gặp lỗi chia cho 0 thì trả về 0, và ghi "đã xử lý triệt để". Chạy lại thì đúng là hết lỗi. Bạn có nhận bản sửa này không?

::::deep[Lời giải Bài 1]
Không. Lỗi runtime có dòng, có lý do, giờ thành lỗi logic không ai thấy. Học viên chưa thi bài nào sẽ hiện điểm trung bình 0, trông như bị điểm kém.

Phải trả lời câu hỏi thật trước: người chưa có điểm thì màn hình nên hiện gì? Nếu là "chưa có điểm" thì kiểm `scores.length == 0` ngay đầu hàm và xử lý riêng trường hợp đó. Tiện thể, trung bình thường có phần lẻ, nên dòng cuối đổi thành `(double) sum / scores.length`, và hàm trả về `double`.
::::

### Bài 2: Chọn cách sửa phép chia số nguyên ra 0.0

`percent(37, 40)` đang ra `0.0`. AI đưa ba cách sửa. Đoán kết quả từng cách trước, rồi chạy thử.

```java
return (double) (done / total) * 100;   // A
return done * 100.0 / total;            // B
return done / total * 100.0;            // C
```

::::deep[Lời giải Bài 2]
Chọn B. `done * 100.0` đã là số có phần lẻ, chia tiếp vẫn giữ phần lẻ, ra `92.5`.

A dễ gây nhầm nhất vì có chữ `double`. Nhưng ngoặc bắt Java chia số nguyên xong mới đổi sang `double`, mà lúc đó đã còn 0. C cũng chia số nguyên trước.

B còn thiếu một trường hợp: khoá học chưa có bài nào thì `total` là 0. Chia cho 0 với số có phần lẻ không gây lỗi, nó cho ra `NaN` (không phải một con số) và màn hình hiện chữ `NaN`. Kiểm `total == 0` trước khi chia.
::::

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
| stack trace | /stæk treɪs/ | danh sách các lời gọi hàm dẫn tới lỗi | "I read the first frame of the stack trace that belongs to our code." |
