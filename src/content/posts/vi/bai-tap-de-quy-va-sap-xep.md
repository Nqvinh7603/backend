---
title: "Thực hành thuật toán: đệ quy, sắp xếp và cách khử đệ quy"
description: "Ôn độ phức tạp và các thuật toán sắp xếp, tìm kiếm; phân tích độ phức tạp hàm đệ quy, memoization, khử đệ quy bằng stack tường minh, cùng lời giải bài đệ quy và bài sắp xếp xen kẽ."
date: 2026-11-17
area: dsa
level: junior
kind: practice
series: backend-fundamentals
tags: [recursion, sorting, time-complexity, memoization, two-pointers]
---

> Cụm bài **Thực hành backend**: [1. Yêu cầu và thiết kế dữ liệu](/posts/pet-project-thuc-hanh) · [2. API và chống overbooking](/posts/pet-project-api-va-trien-khai) · [3. Ôn tập phỏng vấn](/posts/pet-project-thuc-hanh-phan-2) · **4. Đệ quy và sắp xếp** · [5. Bài tập SQL](/posts/bai-tap-sql-join-group-by) · [6. SQL trên database E-Learning](/posts/bai-tap-sql-e-learning)

Bài này gom phần ôn thuật toán của buổi thực hành và hai bài tập đi kèm: đệ quy (sáu hàm nhỏ) và sắp xếp xen kẽ lớn nhất, nhỏ nhất. Vì đệ quy là chỗ hay bị hỏi vặn ở phỏng vấn (độ phức tạp bao nhiêu, sao lại `StackOverflowError`, tối ưu thế nào), mình thêm một mục về phân tích độ phức tạp hàm đệ quy, memoization và cách khử đệ quy bằng stack tường minh. Nền tảng Big-O ở bài [Thuật toán cơ bản](/posts/thuat-toan-co-ban). Cách đọc gợi ý: tự làm bài tập trước rồi mới xem lời giải.

## 1. Ôn tập thuật toán

Chi tiết ở bài [Thuật toán cơ bản](/posts/thuat-toan-co-ban).

**Các lớp độ phức tạp** (từ tốt đến tệ): O(1) hằng số — O(log n) logarit — O(n) tuyến tính — O(n log n) — O(n²) bình phương — O(2ⁿ) mũ — O(n!) giai thừa. Có độ phức tạp **thời gian** và **không gian**, và các trường hợp tốt nhất / trung bình / xấu nhất (Big-O thường nói về xấu nhất hoặc khấu hao).

| Thuật toán sắp xếp | Tốt nhất | Trung bình | Xấu nhất | Bộ nhớ thêm | Ổn định |
| --- | --- | --- | --- | --- | --- |
| Bubble sort | O(n) | O(n²) | O(n²) | O(1) | Có |
| Selection sort | O(n²) | O(n²) | O(n²) | O(1) | Không |
| Insertion sort | O(n) | O(n²) | O(n²) | O(1) | Có |
| Merge sort | O(n log n) | O(n log n) | O(n log n) | O(n) | Có |
| Quick sort | O(n log n) | O(n log n) | O(n²) | O(log n) | Không |
| Heap sort | O(n log n) | O(n log n) | O(n log n) | O(1) | Không |

:::til[Arrays.sort dùng Dual-Pivot Quicksort cho kiểu nguyên thuỷ và TimSort cho object]{level=mid}
Java thực tế: `Arrays.sort(int[])` dùng **Dual-Pivot Quicksort** (nhanh, không cần ổn định với số nguyên thuỷ); `Arrays.sort(Object[])` và `List.sort` dùng **TimSort** (ổn định, O(n) với dữ liệu gần như đã sắp).
:::

| Tìm kiếm | Độ phức tạp | Điều kiện |
| --- | --- | --- |
| Tuyến tính | O(n) | Không cần gì |
| Nhị phân | O(log n) | Dữ liệu đã sắp xếp, truy cập ngẫu nhiên O(1) |
| Bảng băm (`HashMap`) | O(1) trung bình | Xấu nhất O(log n) từ Java 8 (bucket chuyển thành cây) |
| Cây cân bằng (`TreeMap`) | O(log n) | Cần thứ tự / tìm theo khoảng |
| Duyệt đồ thị BFS/DFS | O(V + E) | |

## 2. Đệ quy dưới góc nhìn senior

### 2.1 Độ phức tạp của hàm đệ quy

Cách nhanh nhất: viết **hệ thức truy hồi** T(n) theo số lời gọi con và lượng việc làm ở mỗi tầng, rồi đối chiếu với vài dạng quen thuộc.

| Hệ thức | Ví dụ | Thời gian | Độ sâu stack |
| --- | --- | --- | --- |
| T(n) = T(n − 1) + O(1) | tổng 1..n, `powLinear`, duyệt mảng bằng đệ quy | O(n) | O(n) |
| T(n) = T(n / 2) + O(1) | lũy thừa nhanh, tìm kiếm nhị phân | O(log n) | O(log n) |
| T(n) = 2T(n / 2) + O(n) | merge sort | O(n log n) | O(log n) |
| T(n) = T(n − 1) + O(n) | `reverseNaive` (tạo chuỗi mới mỗi tầng), selection sort đệ quy | O(n²) | O(n) |
| T(n) = T(n − 1) + T(n − 2) + O(1) | Fibonacci ngây thơ | O(φⁿ) ≈ O(1,618ⁿ) | O(n) |

Hai điều hay bị quên: **bộ nhớ của đệ quy gồm cả stack**, nên `sum(n)` tốn O(n) bộ nhớ dù không cấp phát gì; và với chia để trị, cái quyết định là *số nhánh* × *kích thước mỗi nhánh*, không phải chỉ "có chia đôi".

### 2.2 Memoization: khi các bài toán con lặp lại

Fibonacci ngây thơ tính `fib(28)` hai lần, `fib(27)` ba lần, và cứ thế nhân lên theo hàm mũ. Nếu các bài toán con **lặp lại**, chỉ cần nhớ kết quả là độ phức tạp sụp từ mũ xuống tuyến tính. Đó là ý tưởng gốc của quy hoạch động.

```java
// O(2^n): mỗi lời gọi tách thành hai, các bài toán con bị tính lại rất nhiều lần
static long fibNaive(int n) {
    return n < 2 ? n : fibNaive(n - 1) + fibNaive(n - 2);
}

// Memoization (top-down): mỗi n chỉ tính một lần -> O(n) thời gian, O(n) bộ nhớ + O(n) stack
static long fibMemo(int n, long[] memo) {
    if (n < 2) return n;
    if (memo[n] != 0) return memo[n];
    return memo[n] = fibMemo(n - 1, memo) + fibMemo(n - 2, memo);
}

// Tabulation (bottom-up) rút gọn còn hai biến: O(n) thời gian, O(1) bộ nhớ, không dùng stack
static long fibIter(int n) {
    long prev = 0, cur = 1;
    for (int i = 0; i < n; i++) {
        long next = prev + cur;
        prev = cur;
        cur = next;
    }
    return prev;
}

// fibNaive(30) = 832040 sau 2.692.537 lời gọi; fibMemo(90) = fibIter(90) = 2880067194370816120
```

:::tradeoff[Memoization (top-down) hay tabulation (bottom-up)]{level=mid}
**Memoization** giữ nguyên dạng đệ quy và thêm bộ nhớ đệm: dễ viết từ công thức, chỉ tính những trạng thái thật sự cần, nhưng vẫn tốn stack O(độ sâu) và có thể `StackOverflowError` khi n lớn. **Tabulation** tính từ trường hợp nhỏ lên bằng vòng lặp: không dùng stack, thường rút gọn được bộ nhớ (Fibonacci chỉ cần hai biến), nhưng phải tự xác định thứ tự tính và có thể tính cả trạng thái không cần. Phỏng vấn: viết memoization trước cho đúng, rồi đề xuất chuyển sang tabulation khi n lớn.
:::

:::pitfall[Gọi đệ quy bên trong HashMap.computeIfAbsent ném ConcurrentModificationException]{level=senior}
Cách memoize "gọn" `cache.computeIfAbsent(n, k -> fib(k - 1) + fib(k - 2))` là sai: hàm truyền vào lại sửa chính map đó. Từ Java 9, `HashMap.computeIfAbsent` phát hiện điều này và ném `ConcurrentModificationException` (mình chạy thử với `fib(30)` trên JDK 21 là ném ngay); với `ConcurrentHashMap` còn tệ hơn, có thể treo vĩnh viễn hoặc ném `IllegalStateException`. Javadoc ghi rõ hàm mapping không được sửa map. Dùng `get` rồi `put` tách rời, hoặc dùng mảng như `fibMemo` ở trên.
:::

### 2.3 Khử đệ quy bằng stack tường minh

Khi độ sâu đệ quy phụ thuộc vào dữ liệu (cây danh mục, comment lồng nhau, đồ thị phụ thuộc), dữ liệu xấu có thể làm sập service bằng `StackOverflowError`. Java không tối ưu tail call, nên cách chắc chắn là tự quản lý stack: đẩy "việc còn phải làm" vào một `ArrayDeque` trên heap và lặp đến khi rỗng.

```java
record Category(String name, List<Category> children) {
    Category(String name) { this(name, new ArrayList<>()); }
}

// Đệ quy: gọn, nhưng độ sâu stack = độ sâu của cây
static int countRecursive(Category c) {
    int total = 1;
    for (Category child : c.children()) total += countRecursive(child);
    return total;
}

// Vòng lặp + stack tường minh: stack nằm trên heap, không bị giới hạn bởi -Xss
static int countIterative(Category root) {
    Deque<Category> stack = new ArrayDeque<>();
    stack.push(root);
    int total = 0;
    while (!stack.isEmpty()) {
        Category c = stack.pop();
        total++;
        for (Category child : c.children()) stack.push(child);
    }
    return total;
}

// Cây suy biến thành một đường thẳng sâu 100.000 tầng:
// countIterative(root) -> 100001; countRecursive(root) -> StackOverflowError
```

Quy tắc chuyển đổi: mỗi lời gọi đệ quy thành một lần `push`, thân hàm thành phần xử lý sau `pop`. Nếu cần kết quả theo thứ tự hậu tố (tính con xong mới tính cha), đẩy thêm một đánh dấu "đã thăm con" hoặc dùng hai stack. Với đồ thị, nhớ thêm tập `visited`, nếu không dữ liệu có chu trình sẽ lặp vô tận dù đã khử đệ quy.

## Bài tập

### Bài 1 — Đệ quy

**Đề (diễn đạt lại):** Dùng đệ quy để: (a) tính 2ⁿ, (b) tính xⁿ, (c) tính tổng 1 + 2 + ... + n, (d) tính tổng các số chẵn trong một mảng số nguyên, (e) kiểm tra mảng có đối xứng không, (f) đảo ngược một chuỗi.

Công thức chung của đệ quy: **điều kiện dừng** + **bước thu nhỏ bài toán** về chính nó với đầu vào nhỏ hơn.

```java
public final class RecursionDrills {

    // (a) 2^n = 2 * 2^(n-1); dừng khi n = 0. Dùng phép dịch bit cũng được: 1L << n (n < 63)
    static long powerOfTwo(int n) {
        if (n < 0) throw new IllegalArgumentException("n must be >= 0");
        return n == 0 ? 1 : 2 * powerOfTwo(n - 1);
    }

    // (b) Cách thẳng: x^n = x * x^(n-1) -> O(n) lời gọi, sâu n tầng
    static long powLinear(long x, int n) {
        return n == 0 ? 1 : x * powLinear(x, n - 1);
    }

    // (b) Cách tốt hơn: lũy thừa nhanh, x^n = (x^(n/2))^2 [* x nếu n lẻ] -> O(log n)
    static long pow(long x, int n) {
        if (n < 0) throw new IllegalArgumentException("n must be >= 0");
        if (n == 0) return 1;
        long half = pow(x, n / 2);
        long sq = Math.multiplyExact(half, half);              // ném ArithmeticException nếu tràn
        return (n % 2 == 0) ? sq : Math.multiplyExact(sq, x);
    }

    // (c) S(n) = n + S(n-1); dừng khi n = 0. (Thực tế dùng công thức n(n+1)/2 — O(1))
    static long sum(int n) {
        return n <= 0 ? 0 : n + sum(n - 1);
    }

    // (d) Tổng số chẵn từ vị trí i đến cuối mảng
    static long sumEven(int[] a, int i) {
        if (i == a.length) return 0;
        int self = (a[i] % 2 == 0) ? a[i] : 0;                // a[i] % 2 == 0 đúng cả với số âm
        return self + sumEven(a, i + 1);
    }

    // (e) Đối xứng nếu hai đầu bằng nhau và phần giữa cũng đối xứng
    static boolean isSymmetric(int[] a, int left, int right) {
        if (left >= right) return true;
        return a[left] == a[right] && isSymmetric(a, left + 1, right - 1);
    }

    // (f) reverse(s) = reverse(s[1..]) + s[0] — dễ đọc nhưng O(n^2) vì tạo chuỗi mới mỗi tầng
    static String reverseNaive(String s) {
        return s.length() <= 1 ? s : reverseNaive(s.substring(1)) + s.charAt(0);
    }

    // (f) Phiên bản O(n): đảo trên mảng char bằng hai con trỏ
    static String reverse(String s) {
        char[] c = s.toCharArray();
        swap(c, 0, c.length - 1);
        return new String(c);
    }
    private static void swap(char[] c, int l, int r) {
        if (l >= r) return;
        char t = c[l]; c[l] = c[r]; c[r] = t;
        swap(c, l + 1, r - 1);
    }

    public static void main(String[] args) {
        System.out.println(powerOfTwo(10));                                 // 1024
        System.out.println(pow(3, 13));                                     // 1594323
        System.out.println(sum(100));                                       // 5050
        System.out.println(sumEven(new int[]{1, 2, 3, 4, -6}, 0));          // 0
        System.out.println(isSymmetric(new int[]{1, 2, 3, 2, 1}, 0, 4));    // true
        System.out.println(reverse("backend"));                             // dnekcab
    }
}
```

Những điều cần biết khi dùng đệ quy trong Java:

:::pitfall[Đệ quy sâu ném StackOverflowError và Java không tối ưu tail call]{level=mid}
Mỗi lời gọi chiếm một **stack frame**. Stack mặc định cỡ 512 KB–1 MB mỗi thread, nên đệ quy sâu vài chục nghìn tầng (`sum(100_000)`) sẽ ném `StackOverflowError`. Java **không** tối ưu đệ quy đuôi (tail-call) — viết dạng đệ quy đuôi cũng không cứu được.
:::

:::pitfall[long tràn số một cách im lặng]{level=junior}
`long` tràn số một cách im lặng: `powerOfTwo(64)` cho ra 0. Dùng `Math.multiplyExact` để phát hiện, hoặc `BigInteger` khi cần số lớn.
:::

:::tradeoff[Đệ quy hay vòng lặp]{level=mid}
Với dữ liệu thật, các bài toán tuyến tính đơn giản (tính tổng 1..n, tổng số chẵn trong mảng, kiểm tra mảng đối xứng) nên viết bằng vòng lặp; đệ quy đáng dùng khi cấu trúc dữ liệu vốn đệ quy (cây, đồ thị) hoặc chia để trị (merge sort, lũy thừa nhanh).
:::

- Đáp án mẫu trong slide gọi một hàm `pow2` chưa được định nghĩa — mình viết đủ ở trên.

### Bài 2 — Sắp xếp xen kẽ lớn nhất, nhỏ nhất

**Đề (diễn đạt lại):** Cho n số nguyên đôi một khác nhau (n ≤ 1000). In ra theo thứ tự: lớn nhất, nhỏ nhất, lớn nhì, nhỏ nhì, ... Ví dụ `[9, 7, 12, 8, 6, 5]` → `12 5 9 6 8 7`.

**Lời giải:** sắp xếp tăng dần, rồi dùng hai con trỏ ở hai đầu, lần lượt lấy phải rồi trái cho đến khi gặp nhau.

```java
import java.io.*;
import java.util.*;

public class MaxMinOrder {

    static int[] arrange(int[] input) {
        int[] a = input.clone();          // không sửa mảng của người gọi
        Arrays.sort(a);
        int[] out = new int[a.length];
        int lo = 0, hi = a.length - 1, k = 0;
        while (lo <= hi) {
            out[k++] = a[hi--];
            if (lo <= hi) out[k++] = a[lo++];
        }
        return out;
    }

    public static void main(String[] args) throws IOException {
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
        StreamTokenizer st = new StreamTokenizer(in);   // nhanh hơn Scanner khi input lớn
        st.nextToken();
        int n = (int) st.nval;
        int[] a = new int[n];
        for (int i = 0; i < n; i++) { st.nextToken(); a[i] = (int) st.nval; }

        StringJoiner sj = new StringJoiner(" ");
        for (int v : arrange(a)) sj.add(String.valueOf(v));
        System.out.println(sj);
    }
}
```

Độ phức tạp O(n log n) do sắp xếp, bộ nhớ O(n). Hai lỗi nhỏ trong đáp án gốc: gọi `sort(a)` mà không định nghĩa (phải là `Arrays.sort(a)`), và khi n chẵn thì không in xuống dòng ở cuối — với các hệ thống chấm bài nhiều bộ test, điều đó làm dính kết quả của các test liền nhau.

## Câu hỏi phỏng vấn

### Junior

:::interview[Điều kiện dừng (base case) của đệ quy là gì? Thiếu hoặc sai thì chuyện gì xảy ra?]{level=junior}
Là trường hợp nhỏ nhất mà hàm trả kết quả ngay, không gọi lại chính nó (ví dụ `n == 0`). Mỗi bước đệ quy phải tiến gần hơn tới điều kiện dừng. Thiếu điều kiện dừng, hoặc bước đệ quy không làm bài toán nhỏ đi (ví dụ n âm với điều kiện `n == 0`), hàm gọi mãi cho tới khi hết stack và ném `StackOverflowError`. Vì vậy nên kiểm tra đầu vào không hợp lệ ngay đầu hàm.
:::

:::interview[Thuật toán sắp xếp ổn định (stable) là gì, khi nào điều đó quan trọng?]{level=junior}
Ổn định nghĩa là các phần tử có khoá bằng nhau giữ nguyên thứ tự tương đối như ban đầu. Quan trọng khi sắp xếp nhiều lượt theo nhiều tiêu chí: sắp đơn hàng theo thời gian, rồi sắp ổn định theo trạng thái, thì trong cùng trạng thái vẫn giữ thứ tự thời gian. Trong Java, `List.sort` và `Arrays.sort(Object[])` dùng TimSort nên ổn định; `Arrays.sort(int[])` dùng Dual-Pivot Quicksort không ổn định, nhưng với số nguyên thuỷ thì không phân biệt được hai giá trị bằng nhau nên không sao.
:::

### Mid

:::interview[Lũy thừa nhanh và Fibonacci ngây thơ có độ phức tạp bao nhiêu? Giải thích bằng hệ thức truy hồi.]{level=mid}
Lũy thừa nhanh: `pow(x, n)` gọi đúng một lần `pow(x, n/2)` rồi làm O(1) việc, T(n) = T(n/2) + O(1), nên O(log n) thời gian và O(log n) stack. Lưu ý nếu viết `pow(x, n/2) * pow(x, n/2)` (gọi hai lần) thì T(n) = 2T(n/2) + O(1) = O(n), mất hết lợi thế. Fibonacci ngây thơ: T(n) = T(n−1) + T(n−2) + O(1), số lời gọi tăng theo hàm mũ cỡ 1,618ⁿ (`fib(30)` cần khoảng 2,7 triệu lời gọi), còn độ sâu stack chỉ O(n).
:::

:::interview[Memoization và tabulation khác nhau thế nào?]{level=mid}
Cả hai đều lưu kết quả bài toán con để không tính lại. Memoization là top-down: giữ hàm đệ quy, trước khi tính thì tra bộ nhớ đệm; dễ viết từ công thức và chỉ tính trạng thái cần thiết, nhưng tốn stack và có thể tràn stack. Tabulation là bottom-up: điền bảng từ trường hợp nhỏ lên bằng vòng lặp; không dùng stack, thường rút gọn được bộ nhớ, nhưng phải tự xác định thứ tự tính. Với Fibonacci, tabulation rút gọn còn hai biến, O(1) bộ nhớ.
:::

:::interview[Vì sao Arrays.sort dùng thuật toán khác nhau cho int[] và Object[]?]{level=mid}
Với kiểu nguyên thuỷ, hai giá trị bằng nhau không phân biệt được nên không cần ổn định; Dual-Pivot Quicksort nhanh trên thực tế, sắp tại chỗ và thân thiện cache. Với object, tính ổn định quan trọng (các phần tử "bằng nhau" theo comparator vẫn khác nhau), nên dùng TimSort: ổn định, O(n log n) xấu nhất, và gần O(n) với dữ liệu đã gần như có thứ tự, đổi lại cần thêm bộ nhớ O(n). Comparator vi phạm hợp đồng (không bắc cầu) có thể làm TimSort ném `IllegalArgumentException: Comparison method violates its general contract`.
:::

### Senior

:::interview[Một hàm đệ quy chạy đúng với test nhưng sập trên production với StackOverflowError. Bạn xử lý thế nào?]{level=senior}

Nguyên nhân thường là độ sâu đệ quy tỉ lệ với kích thước dữ liệu thật (danh sách dài, cây suy biến thành đường thẳng, dữ liệu vòng lặp không có điều kiện dừng). Java không tối ưu tail call, nên giải pháp đúng là chuyển sang vòng lặp với stack/queue tường minh (`ArrayDeque`), hoặc đổi thuật toán để độ sâu là O(log n). Tăng `-Xss` chỉ là chữa cháy. Kèm theo: test với dữ liệu kích thước production và phát hiện chu trình bằng tập visited.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| base case | /beɪs keɪs/ | điều kiện dừng của đệ quy | "Every recursive function needs a base case, or it never stops." |
| stack overflow | /stæk ˈoʊvərfloʊ/ | tràn stack | "Deep recursion on a long list caused a stack overflow in production." |
| tail call | /teɪl kɔːl/ | lời gọi đuôi | "The JVM doesn't optimise tail calls, so I convert deep recursion into a loop." |
| two pointers | /tuː ˈpɔɪntərz/ | kỹ thuật hai con trỏ | "After sorting, I walk two pointers inward from both ends." |
| recurrence relation | /rɪˈkɜːr.əns rɪˈleɪ.ʃən/ | hệ thức truy hồi | "The recurrence T(n) = T(n/2) + O(1) gives logarithmic time." |
| memoization | /ˌmem.ə.waɪˈzeɪ.ʃən/ | ghi nhớ kết quả bài toán con | "Memoization turns the exponential Fibonacci into a linear one." |
| stable sort | /ˈsteɪ.bəl sɔːrt/ | sắp xếp ổn định | "TimSort is a stable sort, so equal elements keep their original order." |
| divide and conquer | /dɪˈvaɪd ənd ˈkɑːŋ.kər/ | chia để trị | "Merge sort is a classic divide-and-conquer algorithm." |
| call stack | /kɔːl stæk/ | ngăn xếp lời gọi | "Each recursive call adds a frame to the call stack." |

---

*Ghi chép dựa trên khoá Fundamentals of Backend (Ronin Engineer), viết lại theo cách hiểu của mình.*
