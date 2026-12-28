---
title: "Thực hành thuật toán: đệ quy, sắp xếp và cách khử đệ quy"
description: "Một hàm đệ quy một dòng chạy tức thì với n = 20 và đứng hơn 20 giây với n = 50. Từ đó tập đếm số lần gọi, nhớ lại kết quả đã tính, bỏ đệ quy khi dữ liệu quá sâu, và sắp xếp nhiều khoá cho chắc."
date: 2026-11-17
area: dsa
level: junior
access: pro
kind: practice
series: backend-fundamentals
tags: [recursion, sorting, time-complexity, memoization, two-pointers]
---

> Cụm bài **Thực hành backend**: [1. Yêu cầu và thiết kế dữ liệu](/posts/pet-project-thuc-hanh) · [2. API và chống overbooking](/posts/pet-project-api-va-trien-khai) · [3. Ôn tập phỏng vấn](/posts/pet-project-thuc-hanh-phan-2) · **4. Đệ quy và sắp xếp** · [5. Bài tập SQL](/posts/bai-tap-sql-join-group-by) · [6. SQL trên database E-Learning](/posts/bai-tap-sql-e-learning)

:::summary
Trước khi tin một hàm đệ quy, đếm xem nó tự gọi lại mình mấy lần và sâu tới đâu. Cùng một việc bị tính lại nhiều lần thì lưu kết quả vào mảng. Độ sâu do dữ liệu của người dùng quyết định thì viết bằng vòng lặp với `ArrayDeque`, vì stack của Java không lớn và tăng `-Xss` chỉ lùi ngày hỏng.
:::

::::sheet
### Độ phức tạp và tính ổn định của thuật toán sắp xếp
Sắp xếp **ổn định** (stable) giữ thứ tự ban đầu của các phần tử có khoá bằng nhau.

| Thuật toán | Xấu nhất | Ổn định |
| --- | --- | --- |
| Merge sort | O(n log n), thêm O(n) bộ nhớ | Có |
| Quick sort | O(n²) | Không |
| Heap sort | O(n log n), thêm O(1) bộ nhớ | Không |

### Tính độ phức tạp đệ quy bằng hệ thức truy hồi
**Hệ thức truy hồi** T(n) viết thời gian chạy theo chính nó với đầu vào nhỏ hơn. Bộ nhớ phải tính cả stack, nên `sum(n)` đệ quy tốn O(n).

| Hệ thức | Ví dụ | Thời gian |
| --- | --- | --- |
| T(n/2) + O(1) | lũy thừa nhanh | O(log n) |
| 2T(n/2) + O(n) | merge sort | O(n log n) |
| T(n−1) + T(n−2) | Fibonacci đệ quy thuần | O(1,618ⁿ) |

### Memoization lưu kết quả bài toán con
Khi bài toán con lặp lại, **memoization** lưu kết quả để mỗi bài chỉ tính một lần. `fib(30)` đệ quy thuần tốn 2,7 triệu lời gọi.

```java
static long fibIter(int n) {
    long prev = 0, cur = 1;
    for (int i = 0; i < n; i++) {
        long next = prev + cur;
        prev = cur; cur = next;
    }
    return prev; // O(n), O(1) bộ nhớ
}
```

### Khi nào thay đệ quy bằng vòng lặp
Java không tối ưu tail call. Nếu độ sâu do dữ liệu quyết định, hãy dùng vòng lặp với `ArrayDeque`.

```mermaid
flowchart TD
  R["Hàm đệ quy"] --> Q{"Bài toán con lặp?"}
  Q -->|có| M["Memoization"]
  Q -->|không| D{"Độ sâu theo dữ liệu?"}
  D -->|có| L["Vòng lặp + ArrayDeque"]
  D -->|không| K["Giữ đệ quy"]
```

### Arrays.sort dùng Dual-Pivot Quicksort và TimSort
Java dùng hai thuật toán vì hai primitive bằng nhau không phân biệt được, còn hai object thì có.

- `int[]` dùng Dual-Pivot Quicksort, nhanh và sắp tại chỗ.
- `Object[]` và `List.sort` dùng **TimSort**, ổn định, tốn thêm O(n) bộ nhớ.
- TimSort chạy gần O(n) khi dữ liệu gần như đã sắp.
- TimSort có thể ném lỗi khi comparator không bắc cầu.

### Ghi nhớ
- Mỗi bước đệ quy phải tiến gần điều kiện dừng.
- Gọi `pow(x, n/2)` hai lần ở mỗi tầng làm O(log n) thành O(n).
- Memoize bằng mảng hoặc `get` rồi `put`, tránh `computeIfAbsent`.
- Duyệt đồ thị bằng stack vẫn cần tập `visited`.
### Điểm phỏng vấn
- Memoization khác tabulation thế nào? → Memoization đệ quy từ trên xuống, tabulation lặp từ dưới lên.
- Vì sao `int[]` và `Object[]` sắp khác nhau? → Object cần sắp ổn định nên Java dùng TimSort.
- Sửa StackOverflowError do đệ quy thế nào? → Chuyển sang vòng lặp với `ArrayDeque`.
### Lỗi thường gặp
- Tăng `-Xss` để chữa `StackOverflowError` thì dữ liệu sâu hơn vẫn lỗi.
- Gọi đệ quy trong `HashMap.computeIfAbsent` ném `ConcurrentModificationException`.
- `long` tràn số mà không báo lỗi, ví dụ `pow(2, 64)` trả về 0.
::::

Cầu thang có n bậc, mỗi lần bước một hoặc hai bậc, hỏi có bao nhiêu cách leo. Lời giải gọn trong một dòng:

```java
static long ways(int n) { return n < 2 ? 1 : ways(n - 1) + ways(n - 2); }
```

Test với `n = 20` xanh, chạy chưa tới một phần nghìn giây. Lên production có người gửi `n = 50`. Mình thử trên một máy Mac đời mới với JDK 25, câu trả lời ra sau 21 giây. Đáp số vẫn đúng, chỉ là hàm này đã tự gọi mình hơn 40 tỉ lần.

## Tính độ phức tạp của hàm đệ quy bằng hệ thức truy hồi

Vẽ các lời gọi ra giấy thì được một cái cây: `ways(50)` ở gốc, dưới nó là `ways(49)` và `ways(48)`, mỗi cái lại rẽ đôi tiếp. Thời gian chạy tỉ lệ với số nút trên cây đó. `n = 20` có 21.891 nút, cứ thêm một bậc thì cây to ra khoảng 1,6 lần, nên tới 50 thì phải chờ hàng chục giây.

Người ta viết gọn việc đếm này thành một hệ thức, gọi là hệ thức truy hồi. `T(n) = T(n − 1) + T(n − 2)` nghĩa là việc cỡ n tốn bằng việc cỡ n − 1 cộng việc cỡ n − 2. Hai dạng khác hay gặp chạy nhanh hơn nhiều. Mỗi bước bỏ đi một nửa và chỉ đi tiếp một nhánh, như tìm kiếm nhị phân, thì `T(n) = T(n/2) + O(1)`, ra O(log n). Chia đôi rồi làm cả hai nửa, xong gộp lại như merge sort, thì ra O(n log n).

Khi đọc code của người khác, mình nhìn số lần hàm tự gọi lại trước nhất. Chỉ cần thêm một lần gọi trong biểu thức, độ phức tạp có thể tăng từ O(log n) lên O(n). Bài 1 ở dưới có đúng lỗi đó.

## Dùng memoization để không tính lại bài toán con

Trong cây lời gọi ở trên, `ways(48)` được tính hai lần, `ways(47)` ba lần, càng xuống dưới càng lặp nhiều. Vì vậy tính xong thì lưu kết quả vào mảng, lần sau lấy ra dùng. Cách này tên là memoization. Ví dụ với Fibonacci, bài có cùng hình dạng:

```java
static long fibMemo(int n, long[] memo) {     // O(n), mỗi n tính một lần
    if (n < 2) return n;
    if (memo[n] != 0) return memo[n];
    return memo[n] = fibMemo(n - 1, memo) + fibMemo(n - 2, memo);
}
```

Hơn 40 tỉ lần gọi còn lại khoảng một trăm. Nhiều người thích thay mảng bằng `HashMap` và gọi `computeIfAbsent(n, k -> …)` cho gọn. Đừng làm vậy khi hàm bên trong lại gọi đệ quy: map đang được sửa dở thì bị sửa tiếp, và bạn nhận `ConcurrentModificationException`. Dùng `get` rồi `put`.

Với riêng bài này, một vòng lặp giữ hai số gần nhất còn đơn giản hơn nữa và không tốn mảng. Memoization đáng dùng khi thứ tự tính khó xếp thành vòng lặp.

## Thay đệ quy bằng ArrayDeque để tránh StackOverflowError

Mỗi lời gọi chưa trả về giữ một khoảng trên stack của thread. Java không tự biến lời gọi cuối hàm thành vòng lặp như vài ngôn ngữ khác, nên gọi sâu bao nhiêu thì tốn stack bấy nhiêu. Mình thử đếm nút trên một cây chỉ có một nhánh: sâu 12.000 tầng còn chạy, 100.000 tầng thì `StackOverflowError`.

Merge sort hay cây cân bằng chỉ sâu vài chục tầng, cứ để đệ quy cho dễ đọc. Đáng lo là những cây do người dùng tạo ra, như danh mục lồng nhau hay comment trả lời comment. Chỗ đó mình tự giữ danh sách việc cần làm, để nó nằm trên heap:

```java
static int count(Category root) {             // không giới hạn bởi -Xss
    Deque<Category> stack = new ArrayDeque<>(List.of(root));
    int total = 0;
    while (!stack.isEmpty()) {
        Category c = stack.pop();
        total++;
        c.children().forEach(stack::push);
    }
    return total;                             // cây sâu 100.000 tầng vẫn chạy
}
```

Nếu dữ liệu có thể nối vòng, A là con của B rồi B lại là con của A, thì vòng lặp này chạy mãi. Lúc đó cần thêm một `Set` ghi những nút đã đi qua.

## Bài tập

### Bài 1: Duyệt hàm luỹ thừa nhanh

AI ghi "luỹ thừa nhanh O(log n), đã test `pow(2, 10) == 1024`". Test xanh. Tìm hai lỗi, nghĩ ra test làm lộ từng lỗi, rồi sửa.

```java
static long pow(long x, int n) {
    if (n == 0) return 1;
    if (n % 2 == 0) return pow(x, n / 2) * pow(x, n / 2);
    return x * pow(x, n / 2) * pow(x, n / 2);
}
```

::::deep[Lời giải Bài 1]
Mỗi tầng gọi `pow(x, n / 2)` hai lần, nên hệ thức là T(n) = 2T(n/2) + O(1), tức O(n). Đếm số lần gọi với `n = 1024` thì ra 4.095, bản viết đúng chỉ 12. Muốn có test thì cho hàm tăng một biến đếm rồi so.

Lỗi thứ hai là tràn số mà Java không báo lỗi. `pow(10, 19)` vượt `Long.MAX_VALUE`, hàm trả về `-8446744073709551616`. Test: `assertThrows(ArithmeticException.class, () -> pow(10, 19))`.

Tiện tay chặn luôn `n` âm, vì bản cũ trả một số sai cho trường hợp đó.

```java
static long pow(long x, int n) {
    if (n < 0) throw new IllegalArgumentException("n < 0");
    if (n == 0) return 1;
    long half = pow(x, n / 2);
    long sq = Math.multiplyExact(half, half);
    return n % 2 == 0 ? sq : Math.multiplyExact(sq, x);
}
```
::::

### Bài 2: Sắp xếp đơn hàng theo trạng thái rồi theo ngày

Cần đơn xếp theo trạng thái, cùng trạng thái thì đơn mới nhất lên trước. AI đưa hai cách, hôm nay cả hai đều ra kết quả đúng. Bạn chọn cách nào, và điều gì xảy ra thì bạn đổi ý?

```java
// (A) hai lượt
orders.sort(comparing(Order::createdAt).reversed());
orders.sort(comparing(Order::status));
// (B) một comparator
orders.sort(comparing(Order::status).thenComparing(Order::createdAt, reverseOrder()));
```

::::deep[Lời giải Bài 2]
Chọn (B). Ý định nằm trọn ở một chỗ và đúng với mọi thuật toán sắp xếp.

(A) đúng nhờ `List.sort` giữ nguyên thứ tự cũ của những phần tử có khoá bằng nhau, tính chất này gọi là [ổn định (stable)](https://steelreed.com/posts/thuat-toan-co-ban-phan-2/). Lượt sau xếp theo trạng thái mà không xáo thứ tự ngày của lượt trước. Đọc hai dòng đó thì không ai thấy điều này. Tới khi có người bỏ bớt một dòng, hoặc chuyển sang `sort.Slice` của Go, hay sang SQL `ORDER BY status` mà quên `created_at`, thứ tự ngày sẽ lộn xộn.

(A) có lý khi người dùng bấm lần lượt vào từng cột trên màn hình, vì lúc đó mỗi lần bấm đúng là một lượt sắp.
::::

### Bài 3: StackOverflowError khi hiển thị comment lồng nhau

Trang bài viết lỗi 500 với đúng một bài. Log có `StackOverflowError` cùng 1.024 dòng `at CommentRenderer.render(CommentRenderer.java:42)`. Bài đó có chuỗi trả lời sâu 12.000 tầng, do một con bot tự trả lời chính nó. Có người đề nghị đặt `-Xss16m`. Bạn làm gì trong 15 phút đầu, và sửa gốc ra sao?

::::deep[Lời giải Bài 3]
`render` gọi đệ quy theo độ sâu của comment, mà độ sâu này người dùng muốn bao nhiêu cũng được. `-Xss16m` áp cho mọi thread có kích thước stack mặc định, và khi con bot viết tới tầng 200.000 thì trang lại hỏng.

Trong 15 phút đầu, chỉ vẽ tới tầng 50, sâu hơn thì hiện nút "xem tiếp", rồi khoá tài khoản bot.

Sửa gốc: vẽ bằng vòng lặp với `ArrayDeque`, giới hạn độ sâu ngay lúc ghi comment, và thêm test với một cây một nhánh sâu 100.000 tầng.
::::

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
