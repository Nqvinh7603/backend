---
title: Stream và Optional
goal: Lọc, sắp xếp, cộng dữ liệu bằng một chuỗi bước đọc được từ trên xuống.
minutes: 18
---

Bạn cần ba khoản ăn uống tốn nhất. Viết bằng vòng lặp thì phải lọc ra một list, sắp xếp nó, cắt lấy ba, rồi lấy từng ghi chú. Mười mấy dòng code, và người đọc phải tự đoán ra câu hỏi ban đầu.

## Nói dễ hiểu

**Stream** (dòng chảy) là một dây chuyền xử lý: các phần tử đi lần lượt qua từng bước bạn khai báo. Giống băng chuyền phân loại trái cây: loại quả hư, dán nhãn, đóng thùng. Stream không chứa dữ liệu và không sửa list gốc.

**Optional** là một chiếc hộp hoặc có đúng một giá trị, hoặc rỗng. Hàm trả về `Optional` nói thẳng với nơi gọi: có thể không có kết quả.

## Viết thử

```java run
record Expense(String category, String note, int amount) {}

void main() {
    List<Expense> all = List.of(
            new Expense("ăn uống", "Phở bò", 45000),
            new Expense("đi lại", "Đổ xăng", 90000),
            new Expense("ăn uống", "Lẩu", 250000),
            new Expense("ăn uống", "Bún chả", 50000));

    List<String> top = all.stream()
            .filter(e -> e.category().equals("ăn uống"))
            .sorted(Comparator.comparing(Expense::amount).reversed())
            .limit(2)
            .map(Expense::note)
            .toList();
    IO.println(top);

    long total = all.stream().mapToLong(Expense::amount).sum();
    IO.println("Tổng: " + total);

    Map<String, Long> byCategory = all.stream()
            .collect(Collectors.groupingBy(Expense::category, Collectors.summingLong(Expense::amount)));
    IO.println("Ăn uống: " + byCategory.get("ăn uống"));

    Optional<Expense> fun = all.stream().filter(e -> e.category().equals("giải trí")).findFirst();
    IO.println(fun.map(Expense::note).orElse("Chưa có khoản giải trí"));
}
```

```output
[Lẩu, Bún chả]
Tổng: 435000
Ăn uống: 345000
Chưa có khoản giải trí
```

| Bước | Việc |
| --- | --- |
| `stream()` | Mở dây chuyền từ một list |
| `filter` | Giữ phần tử thoả điều kiện |
| `sorted` | Sắp xếp theo `Comparator` |
| `limit(2)` | Lấy tối đa 2 phần tử đầu |
| `map` | Đổi mỗi phần tử thành thứ khác, ở đây là khoản chi thành ghi chú |
| `toList` | Gom kết quả vào một list không sửa được |
| `mapToLong(…).sum()` | Đổi thành số `long` rồi cộng. Cộng nhiều số `int` có thể vượt quá sức chứa của `int`. |
| `collect(…)` | Gom kết quả theo cách bạn đưa vào. `groupingBy(khoá, cách gộp)` chia nhóm theo khoá, gộp mỗi nhóm thành một giá trị, ra một `Map`. `summingLong` là gộp bằng cách cộng. |
| `findFirst` | Lấy phần tử đầu tiên, trả về trong một `Optional` |

Với `Optional`: `map` đổi giá trị bên trong nếu có, `orElse` lấy giá trị ra hoặc dùng giá trị thay thế khi hộp rỗng.

## Bên trong máy

Stream không chạy hết `filter` rồi mới tới `map`. Nó **lười** (lazy): các bước giữa chỉ được ghi nhận, chưa làm gì. Tới bước cuối như `toList`, nó mới kéo **từng phần tử** đi qua cả dây chuyền. Bấm từng dòng để thấy máy nhảy qua lại giữa hai bước.

```java trace
void main() {
    List<Integer> amounts = List.of(45000, 12000, 90000, 70000);
    List<String> result = amounts.stream()
            .filter(a -> {
                IO.println("lọc " + a);
                return a > 40000;
            })
            .map(a -> {
                IO.println("  đổi " + a);
                return a / 1000 + "k";
            })
            .limit(2)
            .toList();
    IO.println(result);
}
```

```output
lọc 45000
  đổi 45000
lọc 12000
lọc 90000
  đổi 90000
[45k, 90k]
```

Số 70000 không hề được đụng tới. Đủ 2 kết quả là dây chuyền dừng. Nhờ lười, stream dừng được sớm, và các bước như `filter`, `map` không cần list tạm ở giữa.

`sorted` là ngoại lệ: muốn biết cái nào đứng đầu thì phải xem hết, nên nó gom mọi phần tử tới nó rồi mới cho đi tiếp.

## Chỗ hay sai

**Dùng lại một stream.** Dây chuyền chỉ chạy một lần:

```java fails
void main() {
    Stream<Integer> amounts = List.of(45000, 90000).stream();
    IO.println(amounts.count());
    IO.println(amounts.toList());
}
```

```output
java.lang.IllegalStateException: stream has already been operated upon or closed
```

`count()` đếm số phần tử và cũng là một bước cuối, nên sau đó dây chuyền đã chạy xong. Cần tính hai lần thì gọi `.stream()` từ list gốc hai lần.

**Mở hộp `Optional` mà không hỏi.**

```java fails
void main() {
    List<Integer> amounts = List.of(45000, 90000);
    IO.println(amounts.stream().filter(a -> a > 100000).findFirst().get());
}
```

```output
java.util.NoSuchElementException: No value present
```

`get()` trên hộp rỗng thì ném exception. Dùng `orElse(0)` khi có giá trị thay thế hợp lý, hoặc `ifPresent(a -> …)` để chỉ làm khi có.

## Tự làm

In ra những khoản tốn nhất của một nhóm, rồi tổng tiền của nhóm đó. Mỗi phần là một dây chuyền ngắn.

## Tự kiểm tra

::::deep[Viết `all.stream().filter(e -> { IO.println("x"); return true; });` rồi thôi. Màn hình in gì?]
Không in gì. Không có bước cuối thì dây chuyền không bao giờ chạy.
::::

::::deep[Đổi chỗ thành `.limit(2)` trước, `.filter(…)` sau thì kết quả có khác không?]
Có thể khác. Lúc đó stream lấy 2 phần tử đầu tiên rồi mới lọc trong 2 phần tử đó. Thứ tự các bước là thứ tự xử lý.
::::

::::deep[Hàm tìm kiếm trả về `Optional` hơn trả về `null` ở điểm nào?]
Kiểu trả về nói rõ là có thể không có kết quả, và bạn phải mở hộp mới dùng được. Với `null`, nơi gọi quên kiểm tra thì tới lúc chạy mới gặp `NullPointerException`.
::::

## Khi phỏng vấn hỏi

:::interview[Stream "lười" nghĩa là gì?]{level=junior}
**Các bước giữa như `filter`, `map` chưa chạy gì cho tới khi có bước cuối như `toList` hay `sum`.**

Khi chạy, từng phần tử đi hết dây chuyền rồi mới tới phần tử sau, trừ những bước cần xem hết như `sorted`. Nhờ vậy `limit` hay `findFirst` dừng sớm được. Một stream chỉ chạy một lần.
:::
