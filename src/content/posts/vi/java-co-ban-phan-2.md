---
title: "Java cơ bản: vòng lặp, hàm, call stack và pass-by-value"
description: "while, do-while, for, break/continue và nhãn, method, call stack, phạm vi biến và vì sao Java luôn truyền tham trị."
date: 2026-11-17
area: java-core
level: junior
kind: concept
series: backend-fundamentals
tags: [loops, call-stack, variable-scope, pass-by-value, recursion]
---

> Cụm bài **Java cơ bản**: [1. JVM và JDK](/posts/java-co-ban) · [2. Hello World và ba loại lỗi](/posts/hello-world-va-ba-loai-loi-java) · [3. Biến và kiểu dữ liệu](/posts/bien-va-kieu-du-lieu-java) · [4. Toán tử và rẽ nhánh](/posts/toan-tu-va-re-nhanh-java) · **5. Vòng lặp và hàm** · [6. Mảng và chuỗi](/posts/mang-va-chuoi-java) · [7. Console và file text](/posts/doc-ghi-file-java) · [8. Byte stream và serialization](/posts/byte-stream-va-serialization)

Hai vấn đề tiếp theo mà mọi chương trình gặp phải: **làm một việc nhiều lần** (vòng lặp) và **chia code thành từng việc nhỏ dùng lại được** (hàm). Đi kèm là ba khái niệm hay bị hỏi khi phỏng vấn: call stack, phạm vi biến, và việc Java luôn truyền tham trị.

Nên đọc trước [toán tử và rẽ nhánh](/posts/toan-tu-va-re-nhanh-java). Bài tiếp theo là [mảng và chuỗi](/posts/mang-va-chuoi-java). Đây cũng là nền cho bài [cấu trúc dữ liệu](/posts/cau-truc-du-lieu) và [thuật toán](/posts/thuat-toan-co-ban).

## 1. Vòng lặp

Khi một hoặc vài câu lệnh cần chạy lặp lại, ta không copy-paste mà bọc chúng trong vòng lặp. Cách viết một vòng lặp bất kỳ:

1. Xác định các lệnh cần lặp.
2. Bọc chúng trong một vòng lặp.
3. Viết điều kiện dừng và lệnh cập nhật biến điều khiển, để vòng lặp chắc chắn sẽ kết thúc.

### while và do-while

```java
// while: kiểm tra điều kiện TRƯỚC, có thể không chạy lần nào
int countdown = 3;
while (countdown > 0) {
    System.out.println(countdown);
    countdown--;              // quên dòng này là lặp vô hạn
}

// do-while: chạy TRƯỚC rồi mới kiểm tra, luôn chạy ít nhất một lần
Scanner in = new Scanner(System.in);
int choice;
do {
    System.out.print("Chọn 1-3: ");
    choice = in.nextInt();
} while (choice < 1 || choice > 3);
```

`do-while` hợp với kiểu "hỏi người dùng cho tới khi nhập hợp lệ". Bug vòng lặp thường nằm ở hai chỗ: **điều kiện sai** (dùng `<=` thay vì `<`, gây lỗi lệch một đơn vị) hoặc **thân vòng lặp không làm điều kiện thay đổi** (lặp vô hạn). Thân vòng lặp được phép rỗng, ví dụ `while (!ready()) ;`, nhưng kiểu chờ bận như vậy ngốn CPU.

### for và for-each

```java
for (int i = 0; i < 5; i++) {          // khởi tạo; điều kiện; cập nhật
    System.out.print(i + " ");
}

int[] prices = {120, 80, 45};
for (int price : prices) {             // for-each: không có chỉ số, không gán lại được phần tử
    System.out.print(price + " ");
}
```

:::tradeoff[`for` có chỉ số vs for-each]{level=junior}
Dùng `for` khi biết trước số lần lặp hoặc cần chỉ số. Dùng `for-each` khi chỉ cần đọc lần lượt từng phần tử. Với `List`, for-each chạy bằng `Iterator`, và xoá phần tử ngay trong vòng lặp sẽ ném `ConcurrentModificationException`. Khi đó dùng `list.removeIf(...)`.
:::

### Vòng lặp lồng nhau

```java
for (int i = 1; i <= 9; i++) {
    for (int j = 1; j <= i; j++) {
        System.out.printf("%d×%d=%-3d", j, i, i * j);
    }
    System.out.println();
}
```

Lệnh in bên trong chạy `1 + 2 + … + 9 = 45` lần, tức n(n+1)/2. Đây là cách đếm số phép tính để ước lượng độ phức tạp: hai vòng lồng nhau thường là O(n²). Với n = 10⁵, O(n²) là 10¹⁰ phép tính, không chạy kịp. Lời khuyên của khoá là đừng lồng quá 3 tầng; vượt mức đó thì nên tách hàm hoặc đổi thuật toán (dùng `HashMap`, sắp xếp...). Bản tam giác ở trên là một biến thể; bảng cửu chương đầy đủ dạng lưới 9×9 nằm ở bài tập 3.

### break, continue và nhãn

```java
for (int n : numbers) {
    if (n < 0) continue;     // bỏ qua phần còn lại của lượt này
    if (n == 0) break;       // thoát hẳn khỏi vòng lặp
    process(n);
}

outer:
for (int[] row : grid) {
    for (int cell : row) {
        if (cell == target) break outer;   // thoát luôn cả vòng ngoài
    }
}
```

Hai ví dụ kinh điển trong sách giáo trình, nên tự đoán output trước khi chạy:

```java
int sum = 0, number = 0;
while (number < 20) {
    number++;
    sum += number;
    if (sum >= 100) break;     // dừng khi tổng chạm 100
}
// number = 14, sum = 105 (1 + 2 + … + 13 = 91 < 100, cộng thêm 14 thì vượt)

sum = 0; number = 0;
while (number < 20) {
    number++;
    if (number == 10 || number == 11) continue;
    sum += number;
}
// sum = 189: tổng 1..20 là 210, trừ đi 10 và 11
```

Ở ví dụ thứ hai, `number++` nằm **trước** `continue` nên vòng `while` không bị kẹt. Đặt nó ở cuối thân vòng lặp là gặp ngay cái bẫy dưới đây.

:::pitfall[`continue` trong `while` có thể bỏ qua lệnh tăng biến và lặp vô hạn]{level=junior}
Sau `continue`, vòng `while`/`do-while` nhảy thẳng tới chỗ kiểm tra điều kiện, còn vòng `for` chạy lệnh cập nhật (`i++`) trước rồi mới kiểm tra. Vì vậy dùng `continue` trong `while` mà đặt lệnh tăng biến ở cuối thân vòng lặp sẽ bị lặp vô hạn:

```java
int i = 0;
while (i < 10) {
    if (i % 2 == 0) continue;   // BUG: i không bao giờ tăng nữa
    i++;
}
```
:::

## 2. Hàm (method)

Code dài ra thì khó đọc và khó kiểm soát. Ta gom một đoạn code làm **một việc** thành một hàm để dùng lại được, dễ đọc và dễ test.

```java
//  modifier  kiểu trả về  tên        tham số
    static    double       bmi(double weightKg, double heightM) {
        return weightKg / (heightM * heightM);
    }

static void printReceipt(String customer) {   // void: không trả về gì
    if (customer == null) return;             // return; kết thúc hàm void sớm
    System.out.println("Khách: " + customer);
}
```

Trong Java, "function" thực chất luôn là **method** vì nó phải nằm trong class. Method `static` gọi qua tên class; method thường gọi qua một object (xem bài [OOP](/posts/lap-trinh-huong-doi-tuong)). **Signature** của method gồm tên và danh sách kiểu tham số. Kiểu trả về không thuộc signature, nên không thể overload hai hàm chỉ khác nhau ở kiểu trả về.

Các bộ phận của một method, với thuật ngữ tiếng Anh hay gặp trong sách và khi phỏng vấn:

```java
public static int max(int num1, int num2) {   // method header
    int result = num1 > num2 ? num1 : num2;    // method body: phần trong {}
    return result;                             // return value
}

int z = max(x, y);                             // x, y là argument
```

- **Method header** (phần đầu): modifier (`public static`), kiểu trả về (`int`), tên (`max`) và danh sách tham số `(int num1, int num2)`.
- **Method body** (thân hàm): các lệnh trong `{}`.
- **Formal parameter** (tham số hình thức, thường gọi tắt là *parameter*): biến được khai báo trong header, ở đây là `num1`, `num2`.
- **Actual parameter**, hay **argument** (đối số): giá trị truyền vào lúc gọi, ở đây là `x`, `y`. Giá trị của argument được *sao chép* vào parameter, đó là lý do Java truyền tham trị (xem phần dưới).
- **Method signature**: tên cộng danh sách kiểu tham số, `max(int, int)`.
- **Return value**: giá trị mà `return` gửi về chỗ gọi; ở đây nó được gán vào `z`.

### Call stack và stack frame

Mỗi lần gọi hàm, JVM đẩy một **stack frame** lên stack của thread hiện tại. Frame chứa tham số, biến cục bộ và địa chỉ để quay về. Hàm chạy xong thì frame bị lấy ra. Giống chồng đĩa: đĩa đặt vào sau cùng được lấy ra trước tiên (LIFO).

```mermaid
sequenceDiagram
  participant main
  participant total
  participant tax
  main->>total: total(items)  [push frame total]
  total->>tax: tax(subtotal)  [push frame tax]
  tax-->>total: return 8.0    [pop frame tax]
  total-->>main: return 108.0 [pop frame total]
```

Hệ quả thực tế:

- Mỗi thread có stack riêng (mặc định khoảng 512 KB – 1 MB, chỉnh bằng `-Xss`). Đệ quy quá sâu sẽ ném `StackOverflowError`.
- Biến cục bộ nằm trên stack nên mỗi thread có bản riêng, không cần đồng bộ. Object thì nằm trên heap và có thể bị nhiều thread dùng chung.
- Khi đọc stack trace của một exception, dòng trên cùng là frame được đẩy vào sau cùng.
- Từ Java 21, virtual thread lưu stack của nó trên heap, nhờ vậy tạo được hàng triệu thread. Mô hình frame thì vẫn như trên.

### Phạm vi của biến (scope)

- **Biến cục bộ** chỉ sống trong hàm (hoặc khối `{}`) khai báo ra nó. Hàm khác không nhìn thấy được.
- **Tham số** thực chất cũng là biến cục bộ, được gán giá trị lúc gọi hàm.
- Biến khai báo trong `for (int i...)` hoặc trong thân vòng lặp chỉ sống trong vòng lặp đó. Hai vòng lặp tách rời nhau đều có thể dùng tên `i`.
- Java **không cho đặt trùng tên** biến cục bộ đang còn trong phạm vi: không thể khai báo `i` trong vòng lặp nếu bên ngoài, *ở phía trên*, đã có biến cục bộ `i`. Nhưng một biến tên `i` khai báo *sau* vòng lặp thì hợp lệ, vì lúc đó biến `i` của vòng lặp đã hết phạm vi.

```java
static void demo() {
    for (int i = 0; i < 3; i++) { }
    for (int i = 0; i < 3; i++) { }   // OK: phạm vi tách rời
    int i = 10;                       // OK: biến i của hai vòng lặp đã hết phạm vi
    // for (int i = 0; ...) { }       // LỖI: i đã tồn tại trong phạm vi này
}
```

Biến cục bộ được lambda hoặc anonymous class dùng phải là *effectively final*, tức là gán đúng một lần.

### Java luôn truyền tham trị (pass-by-value)

:::pitfall[Java luôn truyền tham trị, kể cả với object]{level=junior}
Đây là chỗ slide trình bày dễ gây hiểu nhầm, nên mình nói lại cho chính xác. Java **chỉ có pass-by-value**. Với kiểu nguyên thuỷ, giá trị được sao chép là con số. Với kiểu tham chiếu (mảng, object), giá trị được sao chép là **địa chỉ**. Vì vậy:

```java
static void swap(int a, int b) { int t = a; a = b; b = t; }       // chỉ đổi bản sao
static void swapFirstTwo(int[] arr) { int t = arr[0]; arr[0] = arr[1]; arr[1] = t; } // sửa object chung
static void reassign(int[] arr) { arr = new int[]{0, 0}; }         // chỉ đổi bản sao của địa chỉ

int x = 1, y = 2;
swap(x, y);              // x = 1, y = 2: không đổi

int[] data = {10, 20};
swapFirstTwo(data);      // data = [20, 10]: đổi được, vì hai biến cùng trỏ vào một mảng
reassign(data);          // data vẫn là [20, 10]
```
:::

```mermaid
flowchart LR
  subgraph main
    d[data: ref]
  end
  subgraph reassign
    p[arr: bản sao của ref]
  end
  H1[(mảng 20, 10)]
  H2[(mảng mới 0, 0)]
  d --> H1
  p -. trước khi gán .-> H1
  p --> H2
```

:::tradeoff[Sửa tham số đầu vào vs trả về giá trị mới]{level=mid}
Nếu là pass-by-reference thật thì một hàm gán lại tham số (`arr = new int[]{0, 0}`) phải làm biến `data` của caller trỏ sang mảng mới. Thực tế không phải vậy, và đó là bằng chứng Java chỉ truyền tham trị. Trong thiết kế API, hàm âm thầm sửa mảng hoặc list mà caller truyền vào là một *side effect* rất dễ gây bug. Nên trả về object mới, hoặc ghi rõ trong tên hàm (`sortInPlace`).
:::

## Bài tập

Đề đã được viết lại ngắn gọn theo cách của mình. Code đã chạy thử trên JDK 21.

### Vòng lặp và hàm

**1. Nhập số cho tới khi gặp 0 thì dừng, rồi in tổng.**

```java
Scanner in = new Scanner(System.in);
long sum = 0;
int n;
do {
    n = Integer.parseInt(in.nextLine().trim());
    sum += n;
} while (n != 0);
System.out.println("Tổng = " + sum);
```

`do-while` hợp ở đây vì luôn phải đọc ít nhất một số. Cộng thêm số 0 cuối cùng không làm thay đổi tổng.

**2. Đố cộng: chương trình sinh ngẫu nhiên hai số, hỏi tổng cho tới khi người dùng trả lời đúng.**

```java
var random = java.util.concurrent.ThreadLocalRandom.current();
int a = random.nextInt(1, 100), b = random.nextInt(1, 100);
Scanner in = new Scanner(System.in);
int attempts = 0;
while (true) {
    System.out.printf("%d + %d = ? ", a, b);
    attempts++;
    if (Integer.parseInt(in.nextLine().trim()) == a + b) break;
    System.out.println("Sai rồi, thử lại.");
}
System.out.println("Đúng sau " + attempts + " lần.");
```

**3. In bảng cửu chương đầy đủ dạng lưới 9×9**: một dòng tiêu đề, hàng số 1 … 9 ở trên cùng, một đường kẻ ngang, rồi 9 hàng dạng `i |` theo sau là `i×1 … i×9`.

```java
static void printTable(int n) {
    System.out.println("Multiplication Table");
    System.out.print("    ");                       // chừa chỗ cho cột nhãn "i | "
    for (int j = 1; j <= n; j++) System.out.printf("%4d", j);
    System.out.println();
    System.out.println("-".repeat(4 + 4 * n));
    for (int i = 1; i <= n; i++) {
        System.out.printf("%d | ", i);
        for (int j = 1; j <= n; j++) System.out.printf("%4d", i * j);
        System.out.println();
    }
}
// printTable(9);
```

```text
Multiplication Table
       1   2   3   4   5   6   7   8   9
----------------------------------------
1 |    1   2   3   4   5   6   7   8   9
2 |    2   4   6   8  10  12  14  16  18
3 |    3   6   9  12  15  18  21  24  27
4 |    4   8  12  16  20  24  28  32  36
5 |    5  10  15  20  25  30  35  40  45
6 |    6  12  18  24  30  36  42  48  54
7 |    7  14  21  28  35  42  49  56  63
8 |    8  16  24  32  40  48  56  64  72
9 |    9  18  27  36  45  54  63  72  81
```

`%4d` căn phải mỗi số trong 4 ô, nên các cột thẳng hàng dù số có một hay hai chữ số. Hàng tiêu đề bắt đầu bằng 4 dấu cách, đúng bằng độ rộng của nhãn `"i | "`, để số 1 … 9 nằm ngay trên cột của chúng. Lệnh in trong cùng chạy 9 × 9 = 81 lần, O(n²).

Senior sẽ cải thiện: tính độ rộng cột từ giá trị lớn nhất (`String.valueOf(n * n).length() + 1`) và cả độ rộng nhãn, vì với n ≥ 10 nhãn `"10 | "` dài hơn và các cột sẽ lệch; tách phần dựng bảng thành hàm trả về `String` (dùng `StringBuilder`) để viết unit test được, còn phần in ra console để ở ngoài.

Câu hỏi kèm theo trên slide: với `for (int i = 0; i < 10; i++)` lồng `for (int j = 0; j < i; j++)`, lệnh in trong cùng chạy bao nhiêu lần? Vòng trong chạy 0, 1, …, 9 lần, nên tổng là `0 + 1 + … + 9 = 45`. Bản bảng tam giác ở phần vòng lặp lồng nhau cũng in đúng 45 ô.

**4. Ước chung lớn nhất của hai số** (ví dụ 16 và 24 thì ra 8). Thuật toán Euclid: `gcd(a, b) = gcd(b, a mod b)`, dừng khi `b = 0`.

```java
static long gcd(long a, long b) {
    a = Math.abs(a); b = Math.abs(b);
    while (b != 0) {
        long t = a % b;
        a = b;
        b = t;
    }
    return a;
}
```

Độ phức tạp O(log min(a, b)). Cách "thử từng số từ min(a, b) giảm dần" là O(n), chậm hơn hẳn khi số có 9 chữ số.

**5. Chuỗi palindrome** (đọc xuôi và đọc ngược như nhau): `noon` và `et4554te` là true, `ronin` là false.

```java
static boolean isPalindrome(String s) {
    for (int i = 0, j = s.length() - 1; i < j; i++, j--) {
        if (s.charAt(i) != s.charAt(j)) return false;
    }
    return true;
}
```

Kỹ thuật hai con trỏ: O(n) thời gian, O(1) bộ nhớ. Cách `new StringBuilder(s).reverse().toString().equals(s)` ngắn hơn nhưng tốn thêm O(n) bộ nhớ.

**6. In 50 số nguyên tố đầu tiên.** **Slide ghi ví dụ "1, 2, 3, 5…", nhưng 1 không phải số nguyên tố.** Số nguyên tố phải lớn hơn 1 và chỉ có hai ước là 1 và chính nó.

```java
static boolean isPrime(int n) {
    if (n < 2) return false;
    if (n % 2 == 0) return n == 2;
    for (int d = 3; (long) d * d <= n; d += 2) {   // ép long để d*d không tràn
        if (n % d == 0) return false;
    }
    return true;
}

static int[] firstPrimes(int count) {
    int[] primes = new int[count];
    int found = 0;
    for (int n = 2; found < count; n++) {
        if (isPrime(n)) primes[found++] = n;
    }
    return primes;   // 2, 3, 5, 7, 11, ..., 229
}
```

Cần mọi số nguyên tố nhỏ hơn N (N lớn) thì dùng **sàng Eratosthenes**, độ phức tạp O(N log log N).

**7. Đổi hệ 16 sang hệ 10.** Duyệt từ trái sang phải, mỗi bước `result = result * 16 + digit` (thuật toán Horner).

```java
static int hexToDecimal(String hex) {
    int result = 0;
    for (char c : hex.toUpperCase().toCharArray()) {
        int digit;
        if (c >= '0' && c <= '9') digit = c - '0';
        else if (c >= 'A' && c <= 'F') digit = c - 'A' + 10;
        else throw new IllegalArgumentException("Ký tự hex không hợp lệ: " + c);
        result = result * 16 + digit;
    }
    return result;   // "1A" -> 26, "FF" -> 255
}
```

Thư viện chuẩn có sẵn `Integer.parseInt("1A", 16)`. Tự viết để hiểu thuật toán, còn đi làm thì dùng hàm có sẵn.

:::pitfall[`a * b / gcd(a, b)` có thể tràn số: chia trước rồi mới nhân]{level=mid}
**8. ƯCLN và BCNN của nhiều cặp số** (mỗi số tối đa 9 chữ số; dòng đầu là số bộ test). Cần chú ý BCNN của hai số 9 chữ số có thể tới khoảng 10¹⁸. Kết quả vẫn vừa `long`, nhưng phải **chia trước rồi mới nhân** để giá trị trung gian không bị tràn:

```java
static long lcm(long a, long b) { return a / gcd(a, b) * b; }   // không viết a * b / gcd

public static void main(String[] args) throws IOException {
    BufferedReader br = new BufferedReader(new InputStreamReader(System.in));
    int t = Integer.parseInt(br.readLine().trim());
    StringBuilder out = new StringBuilder();
    while (t-- > 0) {
        StringTokenizer st = new StringTokenizer(br.readLine());
        long a = Long.parseLong(st.nextToken()), b = Long.parseLong(st.nextToken());
        out.append(gcd(a, b)).append(' ').append(lcm(a, b)).append('\n');
    }
    System.out.print(out);   // gom output rồi in một lần, nhanh hơn nhiều so với println từng dòng
}
```

Mẫu của đề: input `2` / `12 34` / `1234 5678` cho output `2 204` / `2 3503326`.
:::

**9. Đếm số ước chẵn của N (N ≤ 10⁹, tối đa 100 test).** Duyệt từ 1 tới N là 10⁹ × 100 phép tính, quá chậm. Nhận xét: N lẻ thì không có ước chẵn nào. N chẵn thì mỗi ước chẵn có dạng `2k`, với `k` là một ước của `N/2`. Vậy chỉ cần đếm số ước của `N/2`, mất O(√N):

```java
static int countEvenDivisors(int n) {
    if (n % 2 != 0) return 0;
    int m = n / 2, count = 0;
    for (int d = 1; (long) d * d <= m; d++) {
        if (m % d == 0) count += (d == m / d) ? 1 : 2;
    }
    return count;
}
```

Mình đã đối chiếu kết quả với cách vét cạn cho mọi n < 500. Mẫu của đề: N = 9 cho 0 (9 lẻ), N = 8 cho 3 (các ước chẵn 2, 4, 8).

### Bài tập vòng lặp từ tài liệu Hỏi Dân IT

Năm bài ngắn: tổng 1 tới 100 bằng `for`, in số chẵn từ 2 tới 20 bằng `while`, hỏi mật khẩu bằng `do-while` cho tới khi đúng, tìm số đầu tiên chia hết cho 7 trong 1..100 bằng `break`, in các số chẵn từ 1 tới 10 bằng `continue`.

```java
int sum = 0;
for (int i = 1; i <= 100; i++) sum += i;              // 5050, cũng bằng 100 * 101 / 2

int even = 2;
while (even <= 20) { System.out.print(even + " "); even += 2; }

Scanner in = new Scanner(System.in);
String input;
do {
    System.out.print("Mật khẩu: ");
    input = in.nextLine();
} while (!"secret".equals(input));                     // so sánh nội dung bằng equals, không dùng ==
System.out.println("Đăng nhập thành công!");

for (int i = 1; i <= 100; i++) {
    if (i % 7 == 0) { System.out.println(i); break; }  // 7
}

for (int i = 1; i <= 10; i++) {
    if (i % 2 != 0) continue;                          // bỏ số lẻ
    System.out.print(i + " ");                         // 2 4 6 8 10
}
```

Tài liệu gốc chú thích vòng lặp `if (i == 5) break;` in ra `1 2 4 5`. Đúng ra là `1 2 3 4`: `break` dừng trước khi in 5. Kết quả `1 2 4 5` là của ví dụ `continue` bỏ qua 3. Còn hỏi mật khẩu trong hệ thống thật thì không bao giờ so sánh mật khẩu dạng chữ: lưu hash (bcrypt, Argon2) rồi để thư viện kiểm tra.

### Lab 02: quản lý điểm số

Đề (viết lại): (1) cho người dùng nhập liên tục các điểm từ 0 tới 10 bằng `do-while`, điểm ngoài khoảng thì báo lỗi và bỏ qua bằng `continue`, nhập `-1` thì dừng; cộng dồn tổng và đếm số điểm. (2) Sau đó hiện menu bằng `switch`: 1 là in điểm trung bình làm tròn 2 chữ số, 2 là xếp loại học lực (từ 9: Xuất sắc, từ 8: Giỏi, từ 6,5: Khá, từ 5: Trung bình, dưới 5: Yếu), 3 là thoát bằng `return`.

```java
import java.util.Scanner;

public class Lab02 {
    static final double STOP = -1;

    static String classify(double average) {
        if (average >= 9) return "Xuất sắc";
        else if (average >= 8) return "Giỏi";
        else if (average >= 6.5) return "Khá";
        else if (average >= 5) return "Trung bình";
        else return "Yếu";
    }

    public static void main(String[] args) {
        Scanner in = new Scanner(System.in);
        double sum = 0;
        int count = 0;
        double score;

        // Tính năng 1: nhập điểm cho tới khi gặp -1
        do {
            System.out.print("Nhập điểm (0-10, -1 để dừng): ");
            String raw = in.nextLine().trim();
            try {
                score = Double.parseDouble(raw);
            } catch (NumberFormatException e) {
                score = Double.NaN;                 // chữ cái, chuỗi rỗng... coi như không hợp lệ
            }
            if (score == STOP) continue;            // continue nhảy tới điều kiện while, điều kiện sai nên dừng
            if (!(score >= 0 && score <= 10)) {     // viết như vậy để NaN cũng rơi vào nhánh này
                System.out.println("Điểm không hợp lệ. Nhập lại.");
                continue;
            }
            sum += score;
            count++;
        } while (score != STOP);

        // Tính năng 2: menu
        while (true) {
            System.out.println("===== MENU =====");
            System.out.println("1. Tính điểm trung bình");
            System.out.println("2. Phân loại học lực");
            System.out.println("3. Thoát");
            System.out.print("Lựa chọn: ");
            switch (in.nextLine().trim()) {
                case "1" -> {
                    if (count == 0) System.out.println("Chưa có điểm nào.");
                    else System.out.printf("Điểm trung bình: %.2f%n", sum / count);
                }
                case "2" -> {
                    if (count == 0) System.out.println("Chưa có điểm nào.");
                    else System.out.println("Học lực: " + classify(sum / count));
                }
                case "3" -> {
                    System.out.println("Tạm biệt!");
                    return;                         // kết thúc main, cũng là kết thúc chương trình
                }
                default -> System.out.println("Lựa chọn không hợp lệ.");
            }
        }
    }
}
```

Chạy với input `9, 5, -3, 11, abc, 8.5, -1` rồi chọn `1`, `2`, `7`, `3`: ba giá trị `-3`, `11`, `abc` bị từ chối, trung bình là `7.50`, xếp loại `Khá`, lựa chọn `7` bị báo không hợp lệ, `3` thoát.

- Chỗ đáng chú ý là `continue` trong `do-while`: nó nhảy tới **điều kiện** `while (score != STOP)` chứ không quay lại đầu thân vòng lặp. Khi người dùng nhập `-1`, điều kiện sai nên vòng lặp kết thúc mà không cộng `-1` vào tổng.
- Trường hợp biên: người dùng nhập `-1` ngay từ đầu thì `count == 0`, chia cho 0 với `double` sẽ ra `NaN`, nên phải kiểm tra trước. Menu cũng nằm trong vòng lặp để chọn được nhiều lần.
- Một senior sẽ cải tiến: tách `classify` và phép tính trung bình ra để viết unit test (cả các giá trị biên 5; 6,5; 8; 9), dùng `enum` cho học lực thay vì chuỗi, và không gọi `return` sâu trong `main` khi chương trình lớn dần: để `main` chỉ điều phối, logic nằm ở các hàm trả về giá trị.

## Câu hỏi phỏng vấn

### Junior

:::interview[while, do-while và for khác nhau thế nào?]{level=junior}
`while` kiểm tra điều kiện trước, có thể không chạy lần nào. `do-while` chạy trước rồi mới kiểm tra, luôn chạy ít nhất một lần. `for` gom khởi tạo, điều kiện và cập nhật vào một dòng, hợp khi biết trước số lần lặp. `for-each` dùng để duyệt mảng hoặc `Iterable` khi không cần chỉ số.
:::

:::interview[break và continue khác nhau thế nào? Sau continue trong vòng for thì chuyện gì xảy ra?]{level=junior}
`break` thoát hẳn khỏi vòng lặp gần nhất (hoặc vòng có nhãn). `continue` bỏ phần còn lại của lượt hiện tại. Trong `for`, sau `continue` thì lệnh cập nhật (`i++`) chạy trước rồi mới kiểm tra điều kiện. Trong `while`/`do-while` thì nhảy thẳng tới chỗ kiểm tra điều kiện.
:::

:::interview[`return`, `break` và `System.exit` khác nhau thế nào?]{level=junior}
`break` chỉ thoát khỏi vòng lặp (hoặc `switch`) gần nhất, code sau vòng lặp vẫn chạy. `return` kết thúc cả method hiện tại và trả quyền điều khiển cho nơi gọi; `return` trong `main` kết thúc thread chính, chương trình dừng nếu không còn thread non-daemon nào. `System.exit(code)` dừng ngay cả JVM với mã thoát cho hệ điều hành, bỏ qua các khối `finally` đang dở. Trong ứng dụng server hay thư viện thì gần như không bao giờ gọi `System.exit`.
:::

:::interview[Parameter và argument khác nhau thế nào?]{level=junior}
**Parameter** (formal parameter) là biến khai báo trong header của method, ví dụ `num1`, `num2` trong `int max(int num1, int num2)`. **Argument** (actual parameter) là giá trị cụ thể truyền vào lúc gọi, ví dụ `x`, `y` trong `max(x, y)`. Khi gọi, giá trị của argument được sao chép vào parameter, và parameter sống như một biến cục bộ trong stack frame của method.
:::

### Mid

:::interview[Java là pass-by-value hay pass-by-reference?]{level=mid}
Luôn là pass-by-value. Với object, giá trị được sao chép là tham chiếu (địa chỉ). Vì vậy hàm sửa được *nội dung* object mà caller đang trỏ tới, nhưng gán lại tham số sang object khác thì không ảnh hưởng gì tới biến của caller.
:::

:::interview[Stack và heap khác nhau thế nào? StackOverflowError và OutOfMemoryError xảy ra khi nào?]{level=mid}
Mỗi thread có stack riêng, chứa các frame với biến cục bộ và tham số; frame được giải phóng ngay khi hàm trả về. Heap dùng chung cho mọi thread, chứa object, và do GC dọn dẹp. `StackOverflowError` xảy ra khi đệ quy quá sâu hoặc không có điểm dừng. `OutOfMemoryError: Java heap space` xảy ra khi object còn được tham chiếu vượt quá `-Xmx`, thường do rò rỉ bộ nhớ (cache không giới hạn, listener không gỡ ra).
:::

:::interview[Effectively final là gì? Vì sao lambda chỉ dùng được biến cục bộ effectively final?]{level=mid}
Một biến cục bộ là effectively final nếu nó không khai báo `final` nhưng chỉ được gán đúng một lần. Lambda và anonymous class chỉ **sao chép giá trị** của biến cục bộ vào trong, vì biến đó nằm trên stack frame và có thể biến mất trước khi lambda chạy (ví dụ lambda chạy trên thread khác). Nếu cho phép gán lại thì bản sao và biến gốc sẽ lệch nhau, gây bug khó hiểu, nên compiler cấm luôn. Field thì không bị giới hạn này vì lambda giữ `this` chứ không sao chép field.
:::

### Senior

:::interview[Đệ quy so với vòng lặp: khi nào nên chuyển đệ quy sang vòng lặp trong Java?]{level=senior}
Java không tối ưu đệ quy đuôi (tail-call), nên mỗi lần gọi tốn thêm một frame. Đệ quy sâu theo kích thước dữ liệu đầu vào, ví dụ duyệt danh sách liên kết dài hay cây lệch về một phía, có thể làm tràn stack. Khi đó nên chuyển sang vòng lặp với một stack hoặc queue tự quản lý (`ArrayDeque`). Đệ quy vẫn ổn khi độ sâu là O(log n), như duyệt cây cân bằng hay chia để trị.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu dùng khi phỏng vấn |
| --- | --- | --- | --- |
| iteration | /ˌɪtəˈreɪʃn/ | một lượt lặp; việc lặp | "Each iteration reads one line from the file." |
| infinite loop | /ˈɪnfɪnət luːp/ | vòng lặp vô hạn | "The bug was an infinite loop because the counter was never incremented." |
| off-by-one error | | lỗi lệch một đơn vị | "Using <= instead of < caused an off-by-one error." |
| nested loop | /ˈnestɪd/ | vòng lặp lồng nhau | "Two nested loops give quadratic time complexity." |
| call stack | /kɔːl stæk/ | ngăn xếp lời gọi hàm | "Each method call pushes a new frame onto the call stack." |
| stack frame | | khung chứa biến cục bộ của một lời gọi | "Local variables live in the stack frame of the current method." |
| scope | /skoʊp/ | phạm vi của biến | "A loop variable goes out of scope when the loop ends." |
| pass-by-value | | truyền tham trị | "Java is strictly pass-by-value; for objects, the reference itself is copied." |
| side effect | /saɪd ɪˈfekt/ | tác dụng phụ (sửa trạng thái bên ngoài) | "A method that mutates its input array has a hidden side effect." |
| time complexity | /kəmˈpleksəti/ | độ phức tạp thời gian | "The sieve reduces the time complexity to O(n log log n)." |
| sentinel value | /ˈsentɪnl/ | giá trị đánh dấu kết thúc input | "The loop stops when the user enters the sentinel value -1." |
| early return | /ˈɜːrli rɪˈtɜːrn/ | thoát hàm sớm | "An early return for invalid input keeps the main logic unindented." |
| parameter / argument | /pəˈræmɪtər/ /ˈɑːrɡjumənt/ | tham số (khai báo) / đối số (lúc gọi) | "The method declares two parameters, and the caller passes two arguments." |
| method header / body | | phần đầu / thân của method | "The method header lists the modifiers, return type, name and parameters." |

Phần lớn hình minh hoạ trong slide lấy từ sách *Introduction to Java Programming and Data Structures* (Y. Daniel Liang, bản 11), một tài liệu tốt nếu muốn đọc thêm.

---

Ghi chép dựa trên khoá Fundamentals of Backend (Ronin Engineer) và tài liệu Java Core của Hỏi Dân IT, cộng thêm kiến thức tự tìm hiểu, viết lại theo cách hiểu của mình.
