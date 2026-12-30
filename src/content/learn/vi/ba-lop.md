---
title: Ba lớp của một ứng dụng
goal: Biết mỗi dòng code nên nằm ở controller, service hay repository, và vì sao.
minutes: 25
---

Có luật mới: không ghi khoản chi của ngày mai, và bạn đặt câu `if` trong `ExpenseController`. Tháng sau bạn thêm chức năng nhập từ file CSV (mỗi dòng một khoản, các cột cách nhau bằng dấu phẩy). Chức năng này không đi qua controller, nên một khoản chi năm 2099 vẫn được lưu.

## Đặt luật nghiệp vụ trong service

**Đặt luật trong service, lớp mà mọi chức năng ghi khoản chi đều gọi tới.**

Quy định như trên gọi là luật nghiệp vụ (business rule), gọi tắt là luật. Service đứng giữa controller và repository. Tạo `ExpenseService` trong package `expense`:

```java
package com.example.expenses.expense;

// ...

/** The rules of the app. It knows nothing about HTTP and nothing about how the data is stored. */
@Service
public class ExpenseService {

    private final ExpenseRepository expenses;
    private final Clock clock;

    public ExpenseService(ExpenseRepository expenses, Clock clock) {
        this.expenses = expenses;
        this.clock = clock;
    }

    public List<Expense> list(long minAmount) {
        return expenses.findAll().stream()
                .filter(expense -> expense.amount() >= minAmount)
                .toList();
    }

    public Expense get(Long id) {
        return expenses.findById(id);
    }

    public Expense create(Expense expense) {
        if (expense.spentOn().isAfter(LocalDate.now(clock))) {
            throw new IllegalArgumentException("spentOn must not be in the future");
        }
        return expenses.save(expense);
    }

    public void delete(Long id) {
        expenses.deleteById(id);
    }
}
```

`ExpenseController` chỉ còn nhận dữ liệu từ request và gọi service:

```java
@RestController
@RequestMapping("/api/expenses")
public class ExpenseController {

    private final ExpenseService expenseService;

    public ExpenseController(ExpenseService expenseService) {
        this.expenseService = expenseService;
    }

    @GetMapping
    public List<Expense> list(@RequestParam(defaultValue = "0") long minAmount) {
        return expenseService.list(minAmount);
    }

    @GetMapping("/{id}")
    public Expense get(@PathVariable Long id) {
        return expenseService.get(id);
    }

    @PostMapping
    public Expense create(@RequestBody Expense request) {
        return expenseService.create(request);
    }

    @DeleteMapping("/{id}")
    public void delete(@PathVariable Long id) {
        expenseService.delete(id);
    }
}
```

`Clock` là class có sẵn của Java nên bạn không gắn nhãn `@Service` vào được. Tạo bean (object do Spring tạo và giữ) cho `Clock` trong package mới `com.example.expenses.common`:

```java
package com.example.expenses.common;

// ...

@Configuration
public class TimeConfig {

    // Servers usually run in UTC. "Today" must be the day in Vietnam, not the day in UTC.
    @Bean
    public Clock clock() {
        return Clock.system(ZoneId.of("Asia/Ho_Chi_Minh"));
    }
}
```

| Nhãn | Lúc khởi động, Spring |
| --- | --- |
| `@Service` | Tạo một object và giữ lại, giống `@Repository`. Tên khác để người đọc biết class chứa luật |
| `@Configuration` | Biết class này có các hàm tạo bean |
| `@Bean` | Gọi hàm một lần, giữ kết quả, truyền vào constructor nào cần `Clock` |

## Chia việc cho controller, service và repository

**Controller gọi service, service gọi repository, không gọi theo chiều ngược lại.**

```mermaid
flowchart LR
    A["Request"] --> B["Controller"]
    B -->|"Expense"| C["Service"]
    C -->|"đúng luật"| D["Repository"]
    C -->|"sai luật"| E["Ném exception"]
```

| Lớp | Việc | Phải sửa khi |
| --- | --- | --- |
| Controller | Đọc request, trả response | Đổi đường dẫn của API |
| Service | Kiểm tra luật, không biết gì về HTTP, JSON hay SQL | Đổi luật |
| Repository | Lưu và lấy dữ liệu | Thay `Map` bằng PostgreSQL ở bài sau |

Java không bắt bạn chia như thế. Với máy, đây chỉ là ba object gọi hàm của nhau trên cùng một luồng (thread).

Đừng cho controller gọi thẳng repository, kể cả khi service chỉ có một dòng. Luật thêm vào service sau này sẽ không được kiểm tra.

## Lấy ngày hôm nay theo giờ Việt Nam bằng Clock

**Truyền `clock` vào `LocalDate.now` để "hôm nay" là ngày ở Việt Nam, dù server đặt múi giờ nào.**

Không truyền `clock` thì Java lấy múi giờ của máy đang chạy. Server thường đặt giờ UTC (giờ chuẩn quốc tế), chậm hơn Việt Nam 7 tiếng.

Lúc 1 giờ 30 sáng ngày 21 ở Việt Nam, theo UTC vẫn là ngày 20. `Clock.fixed` là đồng hồ đứng yên ở một thời điểm:

```java run
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;

public class Main {
    static void check(LocalDate spentOn, Clock clock) {
        LocalDate today = LocalDate.now(clock);
        IO.println("Hôm nay " + today + ", bị từ chối: " + spentOn.isAfter(today));
    }

    public static void main(String[] args) {
        Instant now = Instant.parse("2026-12-20T18:30:00Z");
        LocalDate spentOn = LocalDate.of(2026, 12, 21);
        check(spentOn, Clock.fixed(now, ZoneId.of("UTC")));
        check(spentOn, Clock.fixed(now, ZoneId.of("Asia/Ho_Chi_Minh")));
    }
}
```

```output
Hôm nay 2026-12-20, bị từ chối: true
Hôm nay 2026-12-21, bị từ chối: false
```

Cùng một khoản chi hợp lệ, tính theo UTC thì bị từ chối.

## Đọc lỗi 500 do exception từ service

**Mã 500 xuất hiện vì Spring chưa biết exception của service ứng với mã HTTP nào.**

Gửi một khoản có `spentOn` năm 2099 thì nhận về:

```json
{"timestamp":"2026-12-27T14:13:55.780Z","status":500,"error":"Internal Server Error","path":"/api/expenses"}
```

Khoản chi đã bị chặn, đúng ý ta. Nhưng 500 nghĩa là server gặp lỗi, trong khi ở đây người gửi nhập sai ngày.

Đừng cho service `return "404"` hay mã nào khác, vì chức năng nhập file cũng gọi service và ở đó không có HTTP. Đổi exception thành mã là việc của lớp web, ở bài Trả lời đúng chuẩn.

## Tự làm

1. Thêm ba phần trên rồi chạy lại. `POST` phở bò ngày 20/12/2026: vẫn 200.
2. Thêm vào `requests.http` một `POST` có `"spentOn": "2099-01-01"`. Đúng khi nhận 500, và `GET` không thấy khoản đó.
3. Tìm `spentOn must not be in the future` trong log. Ngay dưới đó, dòng `ExpenseService.create` đứng trên dòng `ExpenseController.create`: lời gọi mới nhất nằm trên cùng.
4. Đọc lại `ExpenseController`: không còn câu `if` hay `Map` nào. Commit.

## Tự kiểm tra

::::deep[Luật mới: mỗi khoản tối đa 100 triệu. Bạn sửa lớp nào?]
Service. Đó là luật của ứng dụng, và nó phải đúng dù khoản chi tới từ API hay từ file.
::::

::::deep[Service của bạn hiện chỉ có một câu `if`. Có thừa không?]
Lúc này service có rất ít code. Đổi lại, khi có luật tiếp theo bạn biết ngay phải viết vào đâu, và chức năng nào gọi service cũng được kiểm tra.
::::

::::deep[Vì sao không gọi `LocalDate.now()` ngay trong service?]
Kết quả sẽ tuỳ múi giờ của máy chạy. Khi viết test, bạn cũng không chọn được "hôm nay" là ngày nào.
::::

## Khi phỏng vấn hỏi

:::interview[Vì sao chia controller, service, repository?]{level=junior}
**Để mỗi lớp chỉ đổi vì một lý do: controller theo API, service theo luật, repository theo cách lưu.**

Luật nằm ở service nên API hay chức năng nhập file đều phải qua nó, và test được mà không cần server hay database. Đổi lại là có thêm class, và ở chức năng rất nhỏ thì service chỉ chuyển lời gọi đi. Người ta vẫn giữ để cả nhóm biết tìm gì ở đâu.
:::
