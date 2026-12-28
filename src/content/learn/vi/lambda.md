---
title: Lambda
goal: Đưa một đoạn hành vi cho hàm khác dùng, như đưa một con số.
minutes: 16
---

Bạn có hàm lọc các khoản trên 50.000 đồng. Rồi cần lọc khoản ăn uống, rồi khoản có ghi chú rỗng. Ba hàm giống nhau từng dòng, chỉ khác điều kiện trong `if`.

## Nói dễ hiểu

**Lambda** là một đoạn hành vi viết gọn, cất được vào biến và đưa được cho hàm khác, như một giá trị. Bạn đưa cho hàm lọc một "cách chọn", hàm lọc tự áp dụng cách đó cho từng phần tử.

Giống như bạn đưa người đi chợ tờ giấy ghi "chọn quả nào cuống còn xanh". Lúc viết tờ giấy, chưa có quả nào được chọn. Người đi chợ cầm từng quả lên và làm theo tờ giấy.

## Viết thử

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

Đọc `e -> e.amount() > 50000` là "nhận `e`, trả về kết quả của `e.amount() > 50000`". Bên trái mũi tên là tham số, bên phải là việc cần làm. Chỉ có một biểu thức thì không cần `return`. Nhiều tham số thì đặt trong ngoặc: `(a, b) -> …`.

Java có sẵn các kiểu để chứa lambda:

| Kiểu | Nhận gì, trả gì | Hàm để gọi |
| --- | --- | --- |
| `Predicate<T>` | Nhận `T`, trả `boolean` | `test` |
| `Function<T, R>` | Nhận `T`, trả `R` | `apply` |
| `Comparator<T>` | Nhận hai `T`, trả số âm nếu cái thứ nhất đứng trước, số dương nếu nó đứng sau, 0 nếu ngang nhau | `compare` |

`Expense::amount` gọi là **tham chiếu hàm** (method reference), viết gọn của `e -> e.amount()`. `Comparator.comparing(Expense::amount)` tạo ra cách so theo số tiền, từ nhỏ tới lớn. `.reversed()` đảo lại. `all.sort(…)` xếp lại chính list `all` theo cách so đó.

## Bên trong máy

Lambda không phải một thứ hoàn toàn mới. `Predicate` là một interface có đúng một hàm trừu tượng (hàm chưa có thân), gọi là **functional interface**. Hàm đã có sẵn thân trong interface, như `reversed` của `Comparator`, không tính. Bạn viết lambda thì Java đưa cho bạn một object thực hiện interface đó, và phần bên phải mũi tên là thân hàm.

Vì chỉ có một hàm cần viết, trình biên dịch biết lambda của bạn là thân của hàm nào, và biết luôn kiểu của `e`.

Dưới đây là một interface tự viết. Bấm từng dòng và để ý dòng tạo `isBig`: thân lambda chưa chạy. Nó chỉ chạy khi có ai gọi `rule.test(…)`.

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

Lambda dùng được cả `limit`, một biến nằm ngoài nó. Lúc tạo lambda, Java **chép giá trị** của `limit` vào object lambda.

## Chỗ hay sai

**Sửa biến mà lambda đang dùng.**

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

Lambda giữ một bản chép. Nếu `limit` đổi, bản chép và biến gốc sẽ lệch nhau, đọc code không biết số nào đúng. Java cấm luôn. Biến phải là `final`, hoặc **effectively final**: không ghi `final` nhưng chỉ được gán một lần. Cần giá trị khác thì tạo biến mới.

**Có ngoặc nhọn mà quên `return`.**

```java fails
void main() {
    Predicate<Integer> isBig = amount -> { amount > 50000; };
}
```

```output
error: not a statement
```

Có `{ }` thì bên trong là các câu lệnh như thân hàm bình thường. Viết `{ return amount > 50000; }`, hoặc bỏ cặp ngoặc nhọn.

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
