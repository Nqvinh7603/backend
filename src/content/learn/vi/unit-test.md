---
title: Unit test
goal: Để máy tự kiểm tra lại các luật của app sau mỗi lần bạn sửa code.
minutes: 35
---

`requests.http` của bạn có 22 request. Mỗi lần đổi một dòng trong `ExpenseService`, bạn bấm gửi từng cái rồi đọc từng câu trả lời để chắc là không làm hỏng gì. Lần đầu bạn gửi đủ. Tới lần thứ mười, bạn chỉ còn gửi ba bốn cái, và lỗi nằm ở một cái bị bỏ qua.

Việc so kết quả với điều mong đợi thì máy làm được, và lần nào nó cũng làm đủ.

## Viết hàm tự so kết quả để hiểu unit test

Thử với một luật: ngày của khoản chi không được nằm trong tương lai.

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

Kết quả đúng như mong đợi thì `check` in "Đạt", khác thì nó ném lỗi ghi rõ hai giá trị. Một hàm gọi thử một phần nhỏ của app rồi tự so như vậy gọi là unit test. "Phần nhỏ" thường là một class chạy riêng, không server, không database, nên cả chục test chạy xong trong vài giây.

## Viết unit test cho ExpenseService bằng JUnit và Mockito

Trong dự án, `spring-boot-starter-webmvc-test` ở `pom.xml` đã tải sẵn ba thư viện: JUnit tìm và chạy các test, AssertJ so kết quả bằng `assertThat`, còn Mockito tạo object giả thay cho object thật.

Cần object giả vì `ExpenseService` nhận ba repository, mà repository thật thì phải có database. Mockito tạo ra một object có đủ các hàm của repository nhưng không có code bên trong, gọi là mock.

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

Mấy chỗ mới:

- `import static` cho phép gọi hàm `static` mà không ghi tên class phía trước.
- `@Test` (`org.junit.jupiter.api`) cho JUnit biết hàm nào là test.
- `mock(...)` tạo mock. Khi chưa quy định kết quả, hàm của mock trả `null`, `0` hoặc danh sách rỗng, tuỳ kiểu.
- `when(...).thenAnswer(...)` quy định kết quả cho mock: `save` nhận object nào thì trả lại chính object đó.
- `isThrownBy` kiểm tra đoạn trong lambda có ném đúng loại exception này.
- `verifyNoInteractions(expenses)` kiểm tra repository chưa bị gọi, tức là chưa lưu gì.

Bấm tam giác xanh cạnh tên class để chạy. Cả hai test xanh, nghĩa là đạt. Đỏ là không đạt.

## Làm hỏng code để xem unit test có báo lỗi

Test xanh ngay từ đầu thì chưa chắc nó phát hiện được lỗi. Vào `ExpenseService`, trong hàm `create`, đổi dòng `rejectFutureDate(request.spentOn());` thành chú thích rồi chạy lại. `rejectsAnExpenseOfTomorrow` đỏ:

```text
Expecting actual throwable to be an instance of:
  com.example.expenses.common.InvalidFieldException
but was:
  java.lang.NullPointerException: Cannot invoke "com.example.expenses.expense.Expense.getCategory()" because "expense" is null
```

Luật bị bỏ nên code đi tiếp tới `save`, mock chưa được quy định kết quả nên trả `null`, và code gọi hàm trên `null` đó nên ném lỗi khác. Test đỏ, tức là đã phát hiện thiếu luật. Bỏ dấu chú thích rồi chạy lại, test xanh.

Có test không bao giờ đỏ. `assertThat(created.amount());` thiếu phần so sánh phía sau nên không kiểm tra gì. Khi nhờ AI viết test, bạn cũng nên làm sai một dòng code rồi xem có test nào đỏ không.

## Viết bản thu nhỏ của JUnit để hiểu cách nó chạy test

JUnit cũng chỉ là một chương trình gọi hàm của bạn. Hàm chạy hết mà không ném lỗi là đạt. Bản thu nhỏ của nó như sau (`Runnable` là interface có sẵn, có một hàm `run()`, còn `Throwable` là cha của mọi loại lỗi):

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

Test giữa đỏ mà test sau vẫn chạy. JUnit thật còn tạo một object `ExpenseServiceTest` mới cho mỗi hàm `@Test`, nên kết quả quy định cho mock ở test này không ảnh hưởng tới test kia.

## Dùng Clock.fixed để test luật phụ thuộc ngày hôm nay

Service còn nhận một `Clock`, object cho biết giờ hiện tại. Trong test, `Clock.fixed` luôn trả về 1 giờ 30 sáng ngày 21/12/2026, nên "ngày mai" luôn là 22/12. Nếu service gọi `LocalDate.now()` thay cho `LocalDate.now(clock)` thì từ ngày 22/12/2026 trở đi `rejectsAnExpenseOfTomorrow` sẽ đỏ, dù không ai sửa code.

## Tự làm

Viết test thứ ba, `rejectsACategoryOfAnotherUser`: người số 1 ghi khoản chi vào nhóm số 9, mà nhóm đó không phải của họ.

1. Quy định kết quả cho mock: `when(categories.findByIdAndOwnerId(9L, 1L)).thenReturn(Optional.empty());`
2. Gọi `create` với ngày 21/12 và nhóm `9L`. Mong `InvalidFieldException` có `getField()` là `categoryId`, và repository khoản chi không bị gọi.
3. Trong `rejectFutureDate`, đổi `spentOn.isAfter(...)` thành `!spentOn.isBefore(...)`. Chạy lại: test "hôm nay" phải đỏ với câu `must not be in the future`. Test thứ ba cũng đỏ, vì bị chặn ở ngày trước khi tới nhóm. Sửa code lại như cũ.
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
Bật app phải chờ và cần database. Khi request trả kết quả sai, lỗi có thể ở JSON, đăng nhập, SQL hay luật. Unit test đỏ thì chỉ cần tìm trong class đang test.
::::

::::deep[Bỏ dòng `when(expenses.save(any()))...` trong test đầu thì sao?]
`save` trả `null`, `ExpenseResponse.from` ném `NullPointerException`, và test đỏ. Code không sai. Test chưa quy định mock phải trả về gì.
::::

::::deep[Mọi unit test đều xanh. App có chắc chạy đúng không?]
Không. Mock không biết câu SQL có sai không, JSON có đọc được không, ai được gọi API. Hai bài sau test những phần đó.
::::

## Khi phỏng vấn hỏi

:::interview[Bạn test một luật phụ thuộc vào ngày hôm nay thế nào?]{level=junior}
**Em không gọi `LocalDate.now()` trực tiếp. Service nhận một `Clock` qua constructor, và trong test em đưa vào `Clock.fixed`.**

Nhờ vậy test thử được đúng ranh giới "hôm nay" và "ngày mai", kể cả múi giờ, và chạy ngày nào cũng ra một kết quả. Em cũng cho test đỏ một lần để chắc là nó phát hiện được lỗi.
:::
