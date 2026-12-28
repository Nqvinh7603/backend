---
title: Stream và Optional
goal: Lọc, sắp xếp, cộng dữ liệu bằng một chuỗi bước đọc được từ trên xuống.
minutes: 18
---

"Hai món ăn uống tốn nhất tháng này là gì?" Câu hỏi chỉ có một dòng. Viết bằng vòng lặp thì phải lọc ra một danh sách, sắp xếp nó, cắt lấy hai phần tử, rồi lấy từng ghi chú. Hơn chục dòng code, và người đọc phải tự đoán ngược ra câu hỏi.

## Câu trả lời đọc từ trên xuống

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

Đọc đoạn tạo `top` theo từng dòng: từ mọi khoản chi, giữ lại khoản ăn uống, xếp từ đắt tới rẻ, lấy 2 khoản đầu, đổi mỗi khoản thành ghi chú của nó, gom thành danh sách. Nó gần như chép lại câu hỏi.

Mỗi `.stream()` mở ra một dây chuyền, như băng chuyền phân loại trái cây: quả hư bị loại, quả tốt được dán nhãn rồi đóng thùng. Dây chuyền không chứa dữ liệu, và danh sách `all` vẫn y nguyên sau khi chạy. Danh sách mà `toList` trả về thì không sửa được.

Để tính tổng, `mapToLong` đổi mỗi khoản thành một số `long` rồi `sum` cộng lại. Dùng `long` vì cộng nhiều số `int` có thể vượt quá sức chứa của `int`.

Đoạn dài nhất là `collect(Collectors.groupingBy(…))`. Nó làm đúng việc bạn đã làm bằng tay ở bài Map: chia các khoản theo nhóm, cộng tiền trong mỗi nhóm, trả ra một `Map`. Tham số đầu là lấy khoá ở đâu, tham số sau là gộp mỗi nhóm thế nào.

## Khi không có khoản nào

Dòng cuối hỏi khoản giải trí đầu tiên, mà tháng này chưa có khoản nào. `findFirst` không trả về `null`, nó trả về một `Optional`: một chiếc hộp, hoặc có đúng một giá trị, hoặc rỗng. Nhìn kiểu trả về là biết có thể không có gì.

`map` đổi thứ trong hộp nếu có. `orElse` lấy nó ra, hộp rỗng thì dùng giá trị bạn đưa. Còn mở thẳng bằng `get()` thì có ngày gặp:

```java fails
void main() {
    List<Integer> amounts = List.of(45000, 90000);
    IO.println(amounts.stream().filter(a -> a > 100000).findFirst().get());
}
```

```output
java.util.NoSuchElementException: No value present
```

Không có khoản nào trên 100.000 nên hộp rỗng. Có giá trị thay thế hợp lý thì dùng `orElse(0)`. Chỉ muốn làm gì đó khi có thì dùng `ifPresent(a -> …)`.

## Từng khoản đi hết dây chuyền

Nhìn code dễ tưởng máy lọc xong cả danh sách rồi mới sang bước đổi. Cho mỗi bước in ra một dòng để xem:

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

45000 đi qua cả hai bước rồi 12000 mới được lấy ra. Số 70000 thì không ai đụng tới, vì đã đủ 2 kết quả. Các bước giữa như `filter`, `map`, `limit` lúc viết ra chỉ được ghi nhận. Tới bước cuối là `toList`, dây chuyền mới chạy và kéo từng phần tử đi qua. Người ta gọi như vậy là lười (lazy). Nhờ thế nó dừng sớm được, và không phải tạo danh sách tạm ở giữa.

`sorted` thì không làm thế được. Muốn biết khoản nào đắt nhất phải xem hết, nên nó gom mọi phần tử tới chỗ nó rồi mới cho đi tiếp.

## Mỗi dây chuyền chạy một lần

Cất stream vào biến để dùng hai lần thì lần thứ hai hỏng:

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

`count()` đếm phần tử, và nó cũng là một bước cuối. Đếm xong là dây chuyền đã chạy hết. Cần hai kết quả thì gọi `.stream()` từ danh sách gốc hai lần, vì danh sách mới là chỗ giữ dữ liệu.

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
