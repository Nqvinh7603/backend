---
title: Stream và Optional
goal: Lọc, sắp xếp, cộng dữ liệu bằng một chuỗi bước đọc được từ trên xuống.
minutes: 18
---

"Hai món ăn uống tốn nhất tháng này là gì?" Viết bằng vòng lặp thì phải lọc ra một danh sách, sắp xếp nó, cắt lấy hai phần tử, rồi lấy từng ghi chú. Code dài hơn chục dòng, và người đọc phải đọc hết mới hiểu nó trả lời câu hỏi nào.

## Lọc, sắp xếp, gom nhóm và cộng dữ liệu bằng Stream

**Stream là một chuỗi bước xử lý lần lượt từng phần tử, đọc từ trên xuống gần như đọc chính câu hỏi.**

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

| Bước | Làm gì |
| --- | --- |
| `.filter(…)` | Giữ lại khoản ăn uống |
| `.sorted(…)` | Xếp từ đắt tới rẻ |
| `.limit(2)` | Lấy 2 khoản đầu |
| `.map(…)` | Đổi mỗi khoản thành ghi chú của nó |
| `.toList()` | Gom thành danh sách, danh sách này không sửa được |
| `mapToLong(…).sum()` | Đổi mỗi khoản thành số `long` rồi cộng, vì tổng nhiều số `int` có thể vượt quá khoảng 2,1 tỷ |
| `collect(Collectors.groupingBy(…))` | Trả về một `Map`: tham số đầu cho biết lấy khoá từ đâu, tham số sau cho biết tính gì trên mỗi nhóm |

Mỗi lần gọi `.stream()` là tạo một stream mới. Stream không chứa dữ liệu, danh sách `all` vẫn y nguyên sau khi chạy.

## Optional và lỗi NoSuchElementException khi gọi get()

**`Optional` chứa đúng một giá trị hoặc rỗng, và gọi `get()` lúc nó rỗng thì chương trình báo lỗi.**

Dòng cuối của ví dụ trên tìm khoản giải trí, mà tháng này chưa có. Khi đó `findFirst` trả về một `Optional` rỗng, không trả về `null`, nên nhìn kiểu trả về là biết có thể không có kết quả.

```java fails
void main() {
    List<Integer> amounts = List.of(45000, 90000);
    IO.println(amounts.stream().filter(a -> a > 100000).findFirst().get());
}
```

```output
java.util.NoSuchElementException: No value present
```

| Muốn | Dùng |
| --- | --- |
| Đổi giá trị bên trong, nếu có | `map` |
| Lấy giá trị ra, rỗng thì dùng giá trị thay thế | `orElse(0)` |
| Chỉ làm gì đó khi có giá trị | `ifPresent(a -> …)` |

## Stream lười (lazy): có bước cuối thì các bước giữa mới chạy

**Các bước giữa chưa chạy gì cho tới khi có bước cuối, rồi từng phần tử đi qua hết các bước.**

Cho mỗi bước in ra một dòng để xem:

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

45000 đi qua cả hai bước rồi 12000 mới được lấy ra. Số 70000 không được xử lý, vì đã đủ 2 kết quả.

Bước giữa (intermediate operation) như `filter`, `map`, `limit` khi được gọi chỉ được ghi nhận. Tới bước cuối (terminal operation) như `toList`, stream mới chạy. Cách này gọi là lười (lazy), nhờ thế stream dừng sớm được và không phải tạo danh sách tạm.

`sorted` là ngoại lệ: nó phải gom mọi phần tử nhận được, sắp xếp, rồi mới chuyển sang bước sau.

## Mỗi stream chỉ dùng được một lần

**Stream đã chạy bước cuối thì không dùng lại được. Cần hai kết quả thì gọi `.stream()` hai lần.**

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

`count()` đếm phần tử và cũng là một bước cuối, nên `toList()` ngay sau báo lỗi. Dữ liệu vẫn nằm trong danh sách gốc.

## Tự làm

In ra những khoản tốn nhất của một nhóm, rồi tổng tiền của nhóm đó. Mỗi phần viết bằng một stream ngắn.

## Tự kiểm tra

::::deep[Viết `all.stream().filter(e -> { IO.println("x"); return true; });` rồi thôi. Màn hình in gì?]
Không in gì. Không có bước cuối thì các bước giữa không bao giờ chạy.
::::

::::deep[Đổi chỗ thành `.limit(2)` trước, `.filter(…)` sau thì kết quả có khác không?]
Có thể khác. Lúc đó stream lấy 2 phần tử đầu tiên rồi mới lọc trong 2 phần tử đó. Thứ tự các bước là thứ tự xử lý.
::::

::::deep[Hàm tìm kiếm trả về `Optional` hơn trả về `null` ở điểm nào?]
Kiểu trả về nói rõ là có thể không có kết quả, và nơi gọi phải lấy giá trị ra khỏi `Optional` mới dùng được. Với `null`, nơi gọi quên kiểm tra thì tới lúc chạy mới gặp `NullPointerException`.
::::

## Khi phỏng vấn hỏi

:::interview[Stream "lười" nghĩa là gì?]{level=junior}
**Các bước giữa như `filter`, `map` chưa chạy gì cho tới khi có bước cuối như `toList` hay `sum`.**

Khi chạy, từng phần tử đi qua hết các bước rồi mới tới phần tử sau, trừ những bước cần xem hết như `sorted`. Nhờ vậy `limit` hay `findFirst` dừng sớm được. Một stream chỉ chạy một lần.
:::
