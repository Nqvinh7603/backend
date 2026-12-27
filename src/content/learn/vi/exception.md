---
title: Exception
goal: Báo lỗi rõ ràng, và cho chương trình chạy tiếp khi có chuyện bất thường.
minutes: 18
---

Sổ chi tiêu hỏi số tiền, người dùng gõ `30k`. `Integer.parseInt` không đổi được chữ đó thành số. Cả chương trình dừng lại, và những khoản đã nhập trước đó mất theo.

## Nói dễ hiểu

**Exception** (ngoại lệ) là một object mô tả chuyện bất thường vừa xảy ra. Hàm không làm được việc được giao thì **ném** (throw) exception: nó dừng ngay tại đó và không trả về kết quả. Nơi gọi hàm có thể **bắt** (catch) exception để xử lý.

Giống như bạn nhờ em đi mua phở mà quán đóng cửa. Em không bịa ra một tô phở. Em gọi về báo, còn ăn món gì khác là do bạn quyết.

## Viết thử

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

- `throw new …("…")` tạo exception rồi ném nó đi. Câu trong ngoặc nên nói rõ điều gì sai và giá trị đang là bao nhiêu.
- `try { }` bọc đoạn code có thể ném exception.
- `catch (KiểuLỗi e)` chỉ chạy khi exception thuộc kiểu đó. `e` là chính object vừa bị ném, `e.getMessage()` lấy ra câu mô tả.

Java thử các `catch` từ trên xuống và dùng cái đầu tiên hợp. `NumberFormatException` là class con của `IllegalArgumentException`, nên phải đứng trước.

Nơi thích hợp nhất để chặn dữ liệu sai là lúc tạo object. Record có **constructor viết gọn** (compact constructor) cho việc này: tên record rồi `{ }`, không có ngoặc tròn. Nó chạy trước khi các trường được gán, nên ném exception ở đây thì nơi gọi không nhận được object nào.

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

## Bên trong máy

Khi hàm này gọi hàm kia, các ngăn của chúng xếp chồng lên nhau trong stack. Bấm từng dòng và nhìn chồng đó lúc `parseInt` ném exception.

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

Máy tìm chỗ xử lý như sau:

1. Hàm đang chạy có `catch` hợp không? `parseInt` không có, `parse` cũng không, nên ngăn của chúng bị bỏ. Dòng `return` của `parse` không bao giờ chạy.
2. Lùi về hàm đã gọi `parse`. `add` cũng không có, ngăn của nó cũng bị bỏ.
3. `main` có. Máy nhảy vào `catch`, rồi đi tiếp từ đó. Dòng `Xong` bị bỏ qua.

Nếu `main` cũng không bắt, chương trình dừng và in **stack trace**. Đó là danh sách các hàm đang gọi nhau, được ghi lại lúc exception được tạo.

Khối `finally` chạy dù có exception hay không. Nó dành cho việc dọn dẹp luôn phải làm.

### Hai loại exception

Bạn tự tạo kiểu riêng bằng cách kế thừa. `extends Exception` cho một **checked exception**: trình biên dịch buộc nơi gọi phải bắt, hoặc ghi `throws` để báo rằng mình để lọt nó lên trên.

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

Đổi thành `extends RuntimeException` thì nó là **unchecked exception**, trình biên dịch không nhắc nữa. `NumberFormatException` và `NullPointerException` thuộc loại này. Cả hai loại đều chỉ xảy ra lúc chương trình chạy. Khác nhau ở chỗ trình biên dịch có bắt bạn để ý tới chúng hay không.

## Chỗ hay sai

**Để `catch` rỗng.** Lỗi biến mất, con số sai ở lại:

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

Khoản 30 nghìn bị bỏ mà không ai hay. Trong `catch`, ít nhất hãy báo cho người dùng. Chưa biết xử lý ra sao thì đừng bắt, để exception đi lên.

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
