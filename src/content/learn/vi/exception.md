---
title: Exception
goal: Báo lỗi rõ ràng, và cho chương trình chạy tiếp khi có chuyện bất thường.
minutes: 18
---

Chương trình ghi chi tiêu hỏi "Bao nhiêu tiền?", người dùng gõ `30k`. `Integer.parseInt` không đổi được chữ `k` thành số nên cả chương trình dừng, mười hai khoản vừa nhập mất hết. Chương trình cần báo cho họ biết đã gõ sai, rồi hỏi tiếp.

## Ném exception bằng throw và bắt bằng try catch

**Hàm gặp dữ liệu sai thì `throw` một exception, và nơi gọi dùng `catch` để quyết định làm gì tiếp.**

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

1. Hàm không làm được việc thì ném ra (throw) một exception (ngoại lệ), tức là một object mô tả lỗi. Hàm dừng ngay tại dòng đó, không trả về gì. `parseInt` tự ném khi gặp `30k`, số âm thì `readAmount` ném.
2. Máy rời khối `try`, nhảy xuống `catch` đầu tiên có kiểu phù hợp, tính từ trên xuống.
3. `e` là object vừa bị ném, `e.getMessage()` lấy ra câu mô tả. Câu đó nên ghi rõ sai gì và giá trị đang là bao nhiêu.

`NumberFormatException` là class con của `IllegalArgumentException` nên phải đứng trước. Đặt sau thì trình biên dịch báo lỗi, vì khối trên đã bắt hết.

## Khối catch trống làm mất dấu lỗi

**Để `catch` trống thì chương trình không dừng, nhưng kết quả sai mà không ai biết.**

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

Tổng đúng là 90.000, khoản `30k` đã bị bỏ qua. Trong `catch`, ít nhất hãy báo cho người dùng. Nếu hàm này chưa biết xử lý lỗi thế nào thì đừng bắt, exception sẽ được chuyển lên hàm đã gọi nó.

## Kiểm tra dữ liệu trong compact constructor của record

**Kiểm tra ngay lúc tạo object thì không ai tạo được khoản chi âm.**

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

**Exception không được bắt thì chuyển ngược lên từng hàm đã gọi, cho đến khi có nơi bắt.**

Mỗi hàm đang chạy có một ngăn nhớ (stack frame), xếp chồng lên nhau trong stack. Bấm từng dòng và nhìn stack lúc `parseInt` lỗi:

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

| Hàm | Có `catch` | Chuyện xảy ra |
| --- | --- | --- |
| `parseInt` | Không | Kết thúc, ngăn nhớ bị bỏ |
| `parse`, `add` | Không | Kết thúc, các dòng còn lại không chạy |
| `main` | Có | Chạy khối `catch` rồi đi tiếp từ đó, dòng `Xong` bị bỏ qua |

Khối `finally` luôn chạy dù có lỗi hay không, nên hợp cho việc dọn dẹp như đóng file.

Nếu `main` cũng không bắt, chương trình dừng và in stack trace, tức là danh sách các hàm đang gọi nhau lúc exception được tạo.

## Checked exception và unchecked exception

**Với checked exception, trình biên dịch bắt nơi gọi phải `catch` hoặc ghi `throws`. Với unchecked thì không.**

Bạn tạo kiểu exception riêng bằng kế thừa:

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

| Loại | Kế thừa | Nơi gọi |
| --- | --- | --- |
| Checked | `Exception` | Phải `catch`, hoặc ghi `throws` ở đầu hàm của mình để chuyển lên hàm gọi tiếp theo |
| Unchecked | `RuntimeException`, như `NumberFormatException`, `NullPointerException` | Không bắt buộc xử lý |

Cả hai loại đều chỉ bị ném lúc chương trình chạy.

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
