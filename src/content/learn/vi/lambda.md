---
title: Lambda
goal: Đưa một đoạn hành vi cho hàm khác dùng, như đưa một con số.
minutes: 16
---

Trong code của Sổ chi tiêu có ba hàm nằm cạnh nhau: một hàm lọc khoản trên 50.000 đồng, một hàm lọc khoản ăn uống, một hàm lọc khoản chưa ghi chú. Ba hàm giống hệt nhau, chỉ khác điều kiện trong dòng `if`.

Số tiền hay tên nhóm thì đưa vào qua tham số được. Phần khác nhau ở đây là cả một điều kiện, và Java cũng cho truyền điều kiện vào hàm qua tham số. Nhờ vậy ba hàm gộp được thành một.

## Lambda truyền điều kiện lọc vào hàm qua Predicate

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

Hàm `filter` không chứa điều kiện lọc cụ thể. Nó nhận điều kiện qua tham số `rule`, rồi gọi `rule.test(expense)` với từng khoản để biết có giữ khoản đó không. Điều kiện được viết ở nơi gọi `filter`, ví dụ `e -> e.amount() > 50000`. Đọc thành lời: nhận `e`, trả về kết quả của `e.amount() > 50000`. Cách viết gọn một hàm không tên như vậy gọi là lambda.

Dòng tạo `isBig` chưa lọc khoản nào. Điều kiện trong lambda chỉ được tính khi `filter` gọi `rule.test(expense)`, mỗi khoản một lần.

Bên phải mũi tên chỉ có một biểu thức thì không cần `return`. Nếu dùng ngoặc nhọn, bên trong là các câu lệnh như thân hàm bình thường, và quên `return` thì code không biên dịch được:

```java fails
void main() {
    Predicate<Integer> isBig = amount -> { amount > 50000; };
}
```

```output
error: not a statement
```

Sửa thành `{ return amount > 50000; }`, hoặc bỏ luôn cặp ngoặc cho gọn.

Muốn gán lambda vào biến thì biến phải có kiểu, và Java có sẵn vài kiểu cho việc này. `Predicate<T>` nhận một `T`, trả ra đúng hoặc sai, gọi bằng `test`. `Function<T, R>` nhận `T`, trả ra một thứ kiểu `R`, gọi bằng `apply`. `Comparator<T>` thì so hai `T`: ra số âm nếu cái thứ nhất đứng trước, số dương nếu đứng sau, 0 nếu ngang nhau.

Hai dòng cuối của ví dụ dùng `Comparator`. `Expense::amount` là cách viết còn gọn hơn của `e -> e.amount()`, tên là tham chiếu hàm (method reference). `Comparator.comparing(Expense::amount)` so theo số tiền từ nhỏ tới lớn, `.reversed()` đảo lại. Để ý `all.sort(…)` xếp lại chính danh sách `all`, không tạo ra danh sách mới.

## Lambda là object của một functional interface

Java không thêm một loại giá trị mới cho lambda. `Predicate` là interface, giống `Discount` bạn từng viết, và chỉ có đúng một hàm chưa có thân, gọi là hàm trừu tượng (abstract method). Khi bạn viết lambda, Java đưa cho bạn một object thực hiện interface đó, thân hàm chính là phần bên phải mũi tên. Interface có đúng một hàm trừu tượng như vậy gọi là functional interface. Các hàm có thân sẵn, như `reversed` của `Comparator`, thì không tính.

Ví dụ dưới đây tự viết một functional interface tên `Rule`. Bấm từng dòng và để ý dòng tạo `isBig`: lúc đó thân lambda chưa chạy, nó chỉ chạy khi `rule.test(…)` được gọi.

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

## Lambda chỉ dùng được biến final hoặc effectively final

Trong ví dụ trên, lambda dùng cả `limit`, một biến cục bộ khai báo bên ngoài lambda. Lúc lambda được tạo, Java chép giá trị của `limit` vào object lambda. Giờ thử đổi `limit` sau đó:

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

Nếu Java cho phép thì `limit` là 100.000 mà bản chép vẫn là 50.000, người đọc code không biết lambda đang so với số nào. Vì vậy Java không cho biên dịch. Biến cục bộ mà lambda dùng phải là `final`, hoặc không ghi `final` nhưng chỉ được gán đúng một lần, tiếng Anh gọi là effectively final. Cần mức khác thì tạo biến khác.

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
