---
title: Unit test
goal: Để máy tự kiểm tra lại các luật của app sau mỗi lần bạn sửa code.
minutes: 35
---

Bạn đổi một dòng trong `ExpenseService`. Muốn biết có làm hỏng gì không, bạn gửi lại từng request trong `requests.http` và đọc từng câu trả lời. Làm tới lần thứ mười thì bạn bắt đầu bỏ bớt, và lỗi lọt vào đúng chỗ bị bỏ.

## Nói dễ hiểu

**Unit test** là một hàm Java gọi thử một phần nhỏ của app rồi tự so kết quả với điều bạn mong. Khớp thì máy báo xanh. Lệch thì máy báo đỏ và nói lệch ở đâu.

"Phần nhỏ" ở đây là một class chạy riêng, không server, không database. Nhờ vậy cả chục test chạy xong trong vài giây.

## Viết thử

Một hàm so sánh là đủ để có test đầu tiên:

```java run
import java.time.LocalDate;

public class Main {
    static boolean isFuture(LocalDate day, LocalDate today) {
        return day.isAfter(today);
    }

    static void check(String name, boolean expected, boolean actual) {
        if (expected != actual) {
            throw new AssertionError(name + ": mong " + expected + ", nhận " + actual);
        }
        IO.println("Đạt: " + name);
    }

    public static void main(String[] args) {
        LocalDate today = LocalDate.of(2026, 12, 21);
        check("hôm nay không phải tương lai", false, isFuture(today, today));
        check("ngày mai là tương lai", true, isFuture(today.plusDays(1), today));
    }
}
```

```output
Đạt: hôm nay không phải tương lai
Đạt: ngày mai là tương lai
```

Trong dự án, ba thư viện làm việc này gọn hơn. `spring-boot-starter-webmvc-test` trong `pom.xml` đã kéo chúng về từ ngày đầu:

| Thư viện | Việc |
| --- | --- |
| **JUnit** | Tìm các test, chạy, báo xanh đỏ |
| **AssertJ** | So kết quả bằng `assertThat` |
| **Mockito** | Tạo object đóng thế, gọi là **mock** |

`ExpenseService` cần ba repository, mà repository thật thì cần database. Ta đưa mock vào thay.

Tạo `ExpenseServiceTest.java` trong `src/test/java/com/example/expenses/expense`:

```java
package com.example.expenses.expense;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatExceptionOfType;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

// ...

class ExpenseServiceTest {

    // 18:30 on 20 December in UTC is already 01:30 on 21 December in Vietnam.
    private final Clock clock =
            Clock.fixed(Instant.parse("2026-12-20T18:30:00Z"), ZoneId.of("Asia/Ho_Chi_Minh"));

    private final ExpenseRepository expenses = mock(ExpenseRepository.class);
    private final CategoryRepository categories = mock(CategoryRepository.class);
    private final AppUserRepository users = mock(AppUserRepository.class);
    private final ExpenseService service = new ExpenseService(expenses, categories, users, clock);

    @Test
    void acceptsAnExpenseOfToday() {
        when(expenses.save(any())).thenAnswer(call -> call.getArgument(0));

        ExpenseResponse created = service.create(1L, request(LocalDate.of(2026, 12, 21), null));

        assertThat(created.spentOn()).isEqualTo("2026-12-21");
        assertThat(created.amount()).isEqualTo(45_000);
    }

    @Test
    void rejectsAnExpenseOfTomorrow() {
        assertThatExceptionOfType(InvalidFieldException.class)
                .isThrownBy(() -> service.create(1L, request(LocalDate.of(2026, 12, 22), null)))
                .withMessage("must not be in the future")
                .satisfies(e -> assertThat(e.getField()).isEqualTo("spentOn"));

        verifyNoInteractions(expenses);
    }

    private ExpenseRequest request(LocalDate spentOn, Long categoryId) {
        return new ExpenseRequest(spentOn, "Pho bo", 45_000L, categoryId);
    }
}
```

- `import static`: gọi hàm `static` mà không cần tên class phía trước.
- `@Test` (`org.junit.jupiter.api`): JUnit đọc nhãn này lúc chạy, để biết hàm nào là test.
- `mock(...)`: object có đủ hàm của `ExpenseRepository` nhưng ruột rỗng. Chưa dặn gì thì hàm trả `null`, `0` hoặc danh sách rỗng, tuỳ kiểu.
- `when(...).thenAnswer(...)`: dặn mock rằng ai gọi `save` với bất cứ thứ gì thì trả lại đúng thứ đó.
- `isThrownBy`: đoạn trong lambda phải ném đúng loại exception này.
- `verifyNoInteractions(expenses)`: không ai gọi tới repository, tức là chưa lưu gì.

**Cho test đỏ trước.** Mở `ExpenseService`, trong hàm `create`, đổi dòng `rejectFutureDate(request.spentOn());` thành chú thích. Bấm tam giác xanh cạnh tên class test. `rejectsAnExpenseOfTomorrow` đỏ:

```text
Expecting actual throwable to be an instance of:
  com.example.expenses.common.InvalidFieldException
but was:
  java.lang.NullPointerException: Cannot invoke "com.example.expenses.expense.Expense.getCategory()" because "expense" is null
```

Đọc kỹ: test chờ `InvalidFieldException` mà không thấy. Không còn luật nào chặn, code đi tiếp tới `save`, và mock chưa được dặn nên trả `null`. Test đỏ vì **thiếu luật**, đúng điều nó phải canh. Đỏ vì gõ nhầm ngày thì chưa nói lên điều gì.

Trả dòng đó về, chạy lại, cả hai xanh.

## Bên trong máy

JUnit cũng chỉ là một chương trình gọi hàm của bạn. Test chạy hết mà không ném lỗi là đạt. Bản thu nhỏ:

```java run
import java.util.LinkedHashMap;
import java.util.Map;

public class Main {
    static void check(int expected, int actual) {
        if (expected != actual) {
            throw new AssertionError("mong " + expected + ", nhận " + actual);
        }
    }

    public static void main(String[] args) {
        Map<String, Runnable> tests = new LinkedHashMap<>();
        tests.put("cộng hai khoản", () -> check(65_000, 60_000 + 5_000));
        tests.put("giảm 10 phần trăm", () -> check(90_000, 100_000 - 10));
        tests.put("chia ba", () -> check(20_000, 60_000 / 3));

        for (String name : tests.keySet()) {
            try {
                tests.get(name).run();
                IO.println("XANH " + name);
            } catch (Throwable e) {
                IO.println("ĐỎ   " + name + ": " + e.getMessage());
            }
        }
    }
}
```

```output
XANH cộng hai khoản
ĐỎ   giảm 10 phần trăm: mong 90000, nhận 99990
XANH chia ba
```

`Runnable` là interface có sẵn của Java, với một hàm `run()`. `Throwable` là cha của mọi loại lỗi. Một test đỏ không cản các test sau.

JUnit thật còn tạo **một object `ExpenseServiceTest` mới cho mỗi hàm `@Test`**. Vì vậy test nào cũng có mock mới tinh, không dính lời dặn của test trước.

Ở đây không có Spring. Service nhận mọi thứ qua constructor, nên `new ExpenseService(...)` là xong. Thời gian cũng vào bằng đường đó: trong test, `Clock` đứng yên ở 1 giờ 30 sáng ngày 21/12, nên "ngày mai" luôn là 22/12.

## Chỗ hay sai

**Lấy giờ thật trong code.** Đổi `LocalDate.now(clock)` thành `LocalDate.now()` rồi chạy lại. Từ ngày 22/12/2026 trở đi, `rejectsAnExpenseOfTomorrow` đỏ, vì ngày 22 không còn là tương lai. Test phải ra cùng một kết quả dù chạy hôm nào.

**Test chưa từng đỏ.** `assertThat(created.amount());` thiếu phần so sánh phía sau nên không kiểm tra gì, và lúc nào cũng xanh. Nhờ AI agent viết test thì càng phải thử: phá một dòng code, xem có test nào đỏ không.

## Tự làm

Viết test thứ ba, `rejectsACategoryOfAnotherUser`: người số 1 ghi khoản chi vào nhóm số 9, mà nhóm đó không phải của họ.

1. Dặn mock: `when(categories.findByIdAndOwnerId(9L, 1L)).thenReturn(Optional.empty());`
2. Gọi `create` với ngày 21/12 và nhóm `9L`. Mong `InvalidFieldException` có `getField()` là `categoryId`, và repository khoản chi không bị gọi.
3. Trong `rejectFutureDate`, đổi `spentOn.isAfter(...)` thành `!spentOn.isBefore(...)`. Chạy lại: test "hôm nay" phải đỏ với câu `must not be in the future`. Test thứ ba cũng đỏ, vì bị chặn ở ngày trước khi tới nhóm. Trả code về.
4. Chạy bằng dòng lệnh (Windows: `.\mvnw.cmd`):

```bash
./mvnw test -Dtest=ExpenseServiceTest
```

Bạn đã đúng khi thấy dòng này. Vài dòng `WARNING` nói Mockito nạp "agent" thì bỏ qua được.

```text
Tests run: 3, Failures: 0, Errors: 0, Skipped: 0
```

## Tự kiểm tra

::::deep[Vì sao test luật ngày tháng mà không bật cả app rồi gửi request?]
Bật app phải chờ và cần database. Khi đỏ, lỗi có thể ở JSON, đăng nhập, SQL hay luật. Unit test đỏ thì chỉ có một nơi để tìm.
::::

::::deep[Bỏ dòng `when(expenses.save(any()))...` trong test đầu thì sao?]
`save` trả `null`, `ExpenseResponse.from` ném `NullPointerException`, và test đỏ. Code không sai. Test chưa dặn mock đủ.
::::

::::deep[Mọi unit test đều xanh. App có chắc chạy đúng không?]
Không. Mock không biết câu SQL có sai không, JSON có đọc được không, ai được vào. Hai bài sau lo những phần đó.
::::

## Khi phỏng vấn hỏi

:::interview[Bạn test một luật phụ thuộc vào ngày hôm nay thế nào?]{level=junior}
**Em không gọi `LocalDate.now()` trực tiếp. Service nhận một `Clock` qua constructor, và trong test em đưa vào `Clock.fixed`.**

Nhờ vậy test thử được đúng ranh giới "hôm nay" và "ngày mai", kể cả múi giờ, và chạy ngày nào cũng ra một kết quả. Em cũng cho test đỏ một lần trước khi tin nó.
:::
