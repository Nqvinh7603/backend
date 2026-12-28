---
title: Exception
goal: Báo lỗi rõ ràng, và cho chương trình chạy tiếp khi có chuyện bất thường.
minutes: 18
---

Sổ chi tiêu hỏi "Bao nhiêu tiền?", người dùng gõ `30k`. `Integer.parseInt` không biết đổi chữ `k` thành gì nên bỏ cuộc, và cả chương trình tắt theo. Mười hai khoản vừa nhập trước đó mất sạch.

Gõ nhầm là chuyện ngày nào cũng có. Chương trình cần nói cho người dùng biết họ gõ sai, rồi hỏi tiếp.

## Quán đóng cửa thì gọi về báo

Bạn nhờ em đi mua phở, tới nơi quán đóng cửa. Em không mang về một tô phở giả. Em gọi điện báo, còn ăn gì khác là bạn quyết. Hàm trong Java cũng làm được như vậy:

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

Khi không làm nổi việc được giao, hàm ném ra (throw) một exception, tiếng Việt là ngoại lệ. Đó là một object mô tả chuyện vừa hỏng. Hàm dừng ngay tại dòng ném và không trả về gì. `parseInt` tự ném khi gặp `30k`, còn số âm thì `readAmount` tự kiểm tra rồi `throw`. Câu trong ngoặc nên ghi rõ sai gì và giá trị đang là bao nhiêu, vì người đọc nó lúc tìm lỗi thường là chính bạn.

Bên gọi đặt đoạn code có thể hỏng vào `try { }`. Có exception thì máy nhảy xuống `catch` đầu tiên hợp kiểu, tính từ trên xuống. `e` là object vừa bị ném, `e.getMessage()` lấy ra câu mô tả. `NumberFormatException` là class con của `IllegalArgumentException` nên phải đứng trước, nếu không thì chẳng bao giờ tới lượt nó.

## Đừng nuốt lỗi

Có một cách làm chương trình hết tắt rất nhanh, là để `catch` trống:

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

45.000 cộng 30.000 cộng 15.000 phải là 90.000. Khoản `30k` bị bỏ qua mà không ai hay, và một con số sai thì khó phát hiện hơn nhiều so với một chương trình tắt ngang. Ít nhất hãy báo cho người dùng trong `catch`. Chưa biết xử lý thế nào thì đừng bắt, cứ để nó đi lên.

## Chặn từ lúc tạo khoản chi

Thay vì kiểm tra ở từng nơi nhập, bạn có thể làm cho khoản chi âm không thể tồn tại:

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

## Exception đi lên tới đâu

"Đi lên" là đi đâu? Khi hàm này gọi hàm kia, các ngăn của chúng xếp chồng trong stack. Bấm từng dòng và nhìn chồng đó lúc `parseInt` hỏng:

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

`parseInt` không có `catch`, ngăn của nó bị bỏ. Lùi về `parse`, cũng không có, bỏ tiếp, nên dòng `return` ở đó không bao giờ chạy. `add` cũng vậy. Tới `main` thì có, máy vào `catch` rồi chạy tiếp từ đó, dòng `Xong` bị bỏ qua. Khối `finally` thì có lỗi hay không cũng chạy, hợp cho việc dọn dẹp.

Nếu `main` cũng không bắt, chương trình dừng và in stack trace, chính là danh sách các hàm đang gọi nhau lúc exception được tạo.

## Lỗi mà máy bắt bạn để ý

Bạn tạo kiểu lỗi riêng bằng kế thừa. Kế thừa `Exception` thì được một checked exception. Ai gọi hàm có thể ném nó thì phải `catch`, hoặc ghi `throws` ở đầu hàm để báo mình cho nó đi tiếp lên trên:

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

Đổi sang `extends RuntimeException` thì thành unchecked exception, trình biên dịch không nhắc nữa. `NumberFormatException` và `NullPointerException` thuộc loại này. Cả hai loại đều chỉ bị ném lúc chương trình chạy, khác nhau ở chỗ lúc biên dịch bạn có bị nhắc hay không.

## Tự làm

Đọc một danh sách số tiền, có dòng gõ sai. Bạn ném exception khi số tiền không hợp lệ, bắt nó ở nơi gọi, và vẫn cộng đúng các dòng còn lại.

## Tự kiểm tra

::::deep[Vì sao không cho `readAmount` trả về `-1` khi dữ liệu sai?]
Nơi gọi có thể quên kiểm tra, rồi cộng luôn `-1` vào tổng. Exception thì không lặng lẽ trôi qua được: không ai bắt thì chương trình dừng và chỉ rõ dòng.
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
