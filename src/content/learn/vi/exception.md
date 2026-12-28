---
title: Exception
goal: Báo lỗi rõ ràng, và cho chương trình chạy tiếp khi có chuyện bất thường.
minutes: 18
---

Chương trình ghi chi tiêu hỏi "Bao nhiêu tiền?", người dùng gõ `30k`. `Integer.parseInt` không đổi được chữ `k` thành số nên báo lỗi, và cả chương trình dừng theo. Mười hai khoản vừa nhập trước đó mất hết.

Người dùng gõ nhầm là chuyện thường. Chương trình cần báo cho họ biết đã gõ sai, rồi hỏi tiếp.

## Ném exception bằng throw và bắt bằng try catch

Khi gặp dữ liệu sai, hàm không nên trả về một kết quả bịa. Nó cần báo lỗi, và nơi gọi nó quyết định làm gì tiếp. Java làm việc này bằng `throw`, `try` và `catch`:

```java run
int readAmount(String text) {
    int amount = Integer.parseInt(text);
    if (amount <= 0) {
        throw new IllegalArgumentException("Số tiền phải lớn hơn 0, đang là " + amount);
    }
    return amount;
}

void main() {
    String[] inputs = {"45000", "30k", "-5"};
    for (String input : inputs) {
        try {
            IO.println("Đã ghi " + readAmount(input));
        } catch (NumberFormatException e) {
            IO.println("Không phải số: " + input);
        } catch (IllegalArgumentException e) {
            IO.println(e.getMessage());
        }
    }
    IO.println("Vẫn chạy tới cuối");
}
```

```output
Đã ghi 45000
Không phải số: 30k
Số tiền phải lớn hơn 0, đang là -5
Vẫn chạy tới cuối
```

Khi không làm được việc được giao, hàm ném ra (throw) một exception, tiếng Việt là ngoại lệ. Đó là một object mô tả lỗi vừa xảy ra. Hàm dừng ngay tại dòng ném và không trả về gì. `parseInt` tự ném khi gặp `30k`, còn số âm thì `readAmount` tự kiểm tra rồi `throw`. Câu trong ngoặc nên ghi rõ sai gì và giá trị đang là bao nhiêu, vì người đọc nó lúc tìm lỗi thường là chính bạn.

Nơi gọi đặt đoạn code có thể lỗi vào `try { }`. Khi có exception, máy nhảy xuống khối `catch` đầu tiên có kiểu phù hợp, tính từ trên xuống. `e` là object vừa bị ném, `e.getMessage()` lấy ra câu mô tả. `NumberFormatException` là class con của `IllegalArgumentException` nên phải đứng trước. Đặt sau thì trình biên dịch báo lỗi, vì khối trên đã bắt hết.

## Khối catch trống làm mất dấu lỗi

Để `catch` trống thì chương trình không dừng nữa, nhưng lỗi cũng bị giấu đi:

```java run
void main() {
    String[] inputs = {"45000", "30k", "15000"};
    int total = 0;
    for (String input : inputs) {
        try {
            total = total + Integer.parseInt(input);
        } catch (NumberFormatException e) {
        }
    }
    IO.println("Tổng: " + total);
}
```

```output
Tổng: 60000
```

45.000 cộng 30.000 cộng 15.000 phải là 90.000. Khoản `30k` bị bỏ qua mà không ai biết, và một con số sai khó phát hiện hơn nhiều so với một chương trình dừng giữa chừng. Trong `catch`, ít nhất hãy báo cho người dùng. Nếu hàm này chưa biết xử lý lỗi thế nào thì đừng bắt, exception sẽ được chuyển lên hàm đã gọi nó.

## Kiểm tra dữ liệu trong compact constructor của record

Thay vì kiểm tra ở từng nơi nhập, bạn có thể kiểm tra ngay lúc tạo object, để không ai tạo được khoản chi âm:

```java run
record Expense(String note, int amount) {
    Expense {
        if (amount <= 0) {
            throw new IllegalArgumentException("Số tiền phải lớn hơn 0, đang là " + amount);
        }
    }
}

void main() {
    try {
        new Expense("Cà phê", -5);
    } catch (IllegalArgumentException e) {
        IO.println(e.getMessage());
    }
}
```

```output
Số tiền phải lớn hơn 0, đang là -5
```

Đoạn `Expense { … }` không có ngoặc tròn là constructor viết gọn (compact constructor), chỉ record mới có. Nó chạy trước khi các trường được gán. Ném exception ở đây thì nơi gọi không nhận được object nào.

## Exception truyền ngược lên các hàm gọi trong stack

Khi hàm này gọi hàm kia, Java giữ cho mỗi hàm một ngăn nhớ (stack frame), xếp chồng lên nhau trong stack. Exception không được bắt được chuyển cho hàm đã gọi hàm này, rồi tới hàm gọi tiếp theo, cho đến khi có nơi bắt. Bấm từng dòng và nhìn stack lúc `parseInt` lỗi:

```java trace
int parse(String text) {
    int amount = Integer.parseInt(text);
    return amount;
}

void add(String text) {
    int amount = parse(text);
    IO.println("Đã ghi " + amount);
}

void main() {
    try {
        add("30k");
        IO.println("Xong");
    } catch (NumberFormatException e) {
        IO.println("Bắt được: " + e.getMessage());
    } finally {
        IO.println("Mời nhập khoản khác");
    }
}
```

```output
Bắt được: For input string: "30k"
Mời nhập khoản khác
```

`parseInt` không có `catch` nên nó kết thúc, ngăn của nó bị bỏ. Exception tới `parse`, hàm này cũng không có `catch`, nên dòng `return` ở đó không chạy. `add` cũng vậy. `main` thì có `catch`, nên máy chạy khối đó rồi chạy tiếp từ đấy, dòng `Xong` bị bỏ qua. Khối `finally` luôn chạy dù có lỗi hay không, nên hợp cho việc dọn dẹp như đóng file.

Nếu `main` cũng không bắt, chương trình dừng và in stack trace, tức là danh sách các hàm đang gọi nhau lúc exception được tạo.

## Checked exception và unchecked exception

Bạn tạo kiểu exception riêng bằng kế thừa. Class kế thừa `Exception` là một checked exception, loại mà trình biên dịch bắt bạn phải xử lý. Ai gọi hàm có thể ném nó thì phải `catch`, hoặc ghi `throws` ở đầu hàm của mình để chuyển nó lên hàm gọi tiếp theo:

```java fails
class OverBudgetException extends Exception {
    OverBudgetException(String message) {
        super(message);
    }
}

void check(int total) throws OverBudgetException {
    if (total > 3000000) {
        throw new OverBudgetException("Vượt hạn mức: " + total);
    }
}

void main() {
    check(3500000);
}
```

```output
error: unreported exception Main.OverBudgetException; must be caught or declared to be thrown
```

Đổi sang `extends RuntimeException` thì class đó thành unchecked exception, trình biên dịch không bắt xử lý nữa. `NumberFormatException` và `NullPointerException` thuộc loại này. Cả hai loại đều chỉ bị ném lúc chương trình chạy, khác nhau ở chỗ trình biên dịch có bắt bạn xử lý hay không.

## Tự làm

Đọc một danh sách số tiền, có dòng gõ sai. Bạn ném exception khi số tiền không hợp lệ, bắt nó ở nơi gọi, và vẫn cộng đúng các dòng còn lại.

## Tự kiểm tra

::::deep[Vì sao không cho `readAmount` trả về `-1` khi dữ liệu sai?]
Nơi gọi có thể quên kiểm tra, rồi cộng luôn `-1` vào tổng. Exception thì không bị bỏ qua như vậy: không ai bắt thì chương trình dừng và stack trace chỉ rõ dòng bị lỗi.
::::

::::deep[Trong `try` có 5 dòng, dòng 2 ném exception và được bắt. Dòng 3 tới 5 có chạy không?]
Không. Máy rời khối `try` ngay tại dòng 2, chạy `catch`, rồi đi tiếp phía dưới. Nó không quay lại dòng 3.
::::

::::deep[Đặt `catch (IllegalArgumentException e)` lên trước `catch (NumberFormatException e)` thì sao?]
Trình biên dịch báo lỗi. Khối đầu đã nhận cả `NumberFormatException` vì đó là class con, nên khối thứ hai không bao giờ được chạy.
::::

## Khi phỏng vấn hỏi

:::interview[Checked và unchecked exception khác nhau thế nào?]{level=junior}
**Với checked exception, trình biên dịch buộc bạn bắt hoặc khai báo `throws`. Với unchecked thì không.**

Unchecked gồm `RuntimeException`, `Error` (lỗi nặng như hết bộ nhớ) và các class con của chúng. `RuntimeException` thường do code gọi sai, như dùng biến `null`. Checked thường là chuyện bên ngoài mà code đúng vẫn gặp, như không đọc được file (`IOException`). Cả hai đều được ném lúc chạy.
:::
