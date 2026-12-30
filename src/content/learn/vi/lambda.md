---
title: Lambda
goal: Truyền một đoạn code vào hàm khác như truyền một giá trị.
minutes: 16
---

Trong code của Sổ chi tiêu có ba hàm giống hệt nhau, chỉ khác điều kiện trong dòng `if`: lọc khoản trên 50.000 đồng, lọc khoản ăn uống, lọc khoản chưa ghi chú. Java cho truyền cả một điều kiện vào hàm qua tham số, nhờ vậy ba hàm gộp được thành một.

## Lambda truyền điều kiện lọc vào hàm qua Predicate

**Hàm `filter` nhận điều kiện qua tham số `rule`, còn điều kiện cụ thể được viết ở nơi gọi bằng một lambda.**

```java run
record Expense(String category, String note, int amount) {}

List<Expense> filter(List<Expense> all, Predicate<Expense> rule) {
    List<Expense> kept = new ArrayList<>();
    for (Expense expense : all) {
        if (rule.test(expense)) {
            kept.add(expense);
        }
    }
    return kept;
}

void main() {
    List<Expense> all = new ArrayList<>();
    all.add(new Expense("ăn uống", "Phở bò", 45000));
    all.add(new Expense("đi lại", "Đổ xăng", 90000));
    all.add(new Expense("ăn uống", "Lẩu", 250000));

    Predicate<Expense> isBig = e -> e.amount() > 50000;
    IO.println(filter(all, isBig).size());
    IO.println(filter(all, e -> e.category().equals("ăn uống")).size());

    all.sort(Comparator.comparing(Expense::amount).reversed());
    IO.println(all.get(0).note());
}
```

```output
2
2
Lẩu
```

`e -> e.amount() > 50000` đọc là: nhận `e`, trả về kết quả của `e.amount() > 50000`. Cách viết gọn một hàm không tên như vậy gọi là lambda. Dòng tạo `isBig` chưa lọc gì, điều kiện chỉ được tính khi `filter` gọi `rule.test(expense)`.

Muốn gán lambda vào biến thì biến phải có kiểu. Java có sẵn vài kiểu:

| Kiểu | Nhận | Trả ra | Gọi bằng |
| --- | --- | --- | --- |
| `Predicate<T>` | Một `T` | Đúng hoặc sai | `test` |
| `Function<T, R>` | Một `T` | Một thứ kiểu `R` | `apply` |

- `Comparator<T>` so hai `T`: ra số âm nếu cái thứ nhất đứng trước, số dương nếu đứng sau, 0 nếu ngang nhau.
- `Expense::amount` là cách viết gọn hơn của `e -> e.amount()`, tên là tham chiếu hàm (method reference).
- `Comparator.comparing(Expense::amount)` so số tiền từ nhỏ tới lớn, `.reversed()` đảo lại.
- `all.sort(…)` xếp lại chính danh sách `all`, không tạo danh sách mới.

Bên phải mũi tên chỉ có một biểu thức thì không cần `return`. Nếu dùng ngoặc nhọn thì bên trong là các câu lệnh, và quên `return` thì code không biên dịch được:

```java fails
void main() {
    Predicate<Integer> isBig = amount -> { amount > 50000; };
}
```

```output
error: not a statement
```

Sửa thành `{ return amount > 50000; }`, hoặc bỏ luôn cặp ngoặc.

## Lambda là object của một functional interface

**Lambda là object thực hiện một interface có đúng một hàm chưa có thân, và lambda chính là thân của hàm đó.**

Bấm từng dòng và để ý dòng tạo `isBig`: thân lambda chưa chạy, nó chỉ chạy khi `rule.test(…)` được gọi.

```java trace
interface Rule {
    boolean test(int amount);
}

int count(int[] amounts, Rule rule) {
    int found = 0;
    for (int amount : amounts) {
        if (rule.test(amount)) {
            found++;
        }
    }
    return found;
}

void main() {
    int limit = 50000;
    Rule isBig = amount -> amount > limit;
    int[] amounts = {45000, 90000};
    IO.println(count(amounts, isBig));
}
```

```output
1
```

Hàm chưa có thân gọi là hàm trừu tượng (abstract method). Interface có đúng một hàm như vậy gọi là functional interface, ví dụ `Predicate` hay `Rule` ở trên. Các hàm có thân sẵn, như `reversed` của `Comparator`, thì không tính.

## Lambda chỉ dùng được biến final hoặc effectively final

**Biến cục bộ mà lambda dùng chỉ được gán đúng một lần, gán lại thì code không biên dịch.**

```java fails
void main() {
    int limit = 50000;
    Predicate<Integer> isBig = amount -> amount > limit;
    limit = 100000;
    IO.println(isBig.test(70000));
}
```

```output
error: local variables referenced from a lambda expression must be final or effectively final
```

Lúc lambda được tạo, Java chép giá trị của `limit` vào object lambda. Nếu cho đổi `limit` thành 100.000 thì bản chép vẫn là 50.000, người đọc code không biết lambda đang so với số nào.

Biến đó phải là `final`, hoặc không ghi `final` nhưng chỉ được gán một lần, tiếng Anh gọi là effectively final. Cần mức khác thì tạo biến khác.

## Tự làm

Có danh sách đơn hàng và sẵn các hàm lọc, sắp xếp. Bạn chỉ viết ba lambda: đơn đã trả tiền, đơn lớn, và cách so hai đơn.

## Tự kiểm tra

::::deep[Tạo một lambda có in chữ ra màn hình, nhưng không ai gọi nó. Màn hình có gì?]
Không có gì. Tạo lambda chỉ là chuẩn bị sẵn hành vi. Thân của nó chạy khi có code gọi hàm của interface.
::::

::::deep[Một interface có hai hàm trừu tượng thì gán lambda cho nó được không?]
Không. Lambda chỉ có một thân, trình biên dịch không biết đó là thân của hàm nào.
::::

::::deep[Muốn xoá các khoản 0 đồng khỏi `ArrayList` thì viết sao cho gọn?]
`all.removeIf(e -> e.amount() == 0)`. Hàm này nhận một `Predicate` và tự lo việc xoá, nên không gặp lỗi xoá trong lúc duyệt ở bài List.
::::

## Khi phỏng vấn hỏi

:::interview[Functional interface là gì, liên quan gì tới lambda?]{level=junior}
**Là interface có đúng một hàm trừu tượng, và lambda là cách viết gọn phần thân của hàm đó.**

`Predicate`, `Function`, `Comparator` đều thuộc loại này. Lambda dùng được biến của hàm bao quanh nó, miễn là biến đó không bị gán lại. Lý do là lambda giữ bản chép giá trị, và nó có thể chạy sau khi hàm tạo ra nó đã kết thúc.
:::
