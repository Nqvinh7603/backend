---
title: Ba lớp của một ứng dụng
goal: Biết mỗi dòng code nên nằm ở controller, service hay repository, và vì sao.
minutes: 25
---

Có luật mới: không ghi khoản chi của ngày mai. Câu `if` đó đặt ở đâu?

Đặt trong `ExpenseController` thì chạy được. Tháng sau bạn làm thêm chức năng nhập từ file CSV (mỗi dòng một khoản, các cột cách nhau bằng dấu phẩy). Chức năng này không đi qua controller nên không chạy câu `if` đó, và một khoản chi năm 2099 vẫn được lưu.

## Đặt luật nghiệp vụ trong service

Quy định về ngày chi ở trên là một luật nghiệp vụ (business rule), gọi tắt là luật. Luật cần nằm ở nơi mọi chức năng ghi khoản chi đều gọi tới. Ta thêm một lớp đứng giữa controller và repository, gọi là service. Tạo `ExpenseService` trong package `expense`:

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

Spring xử lý `@Service` giống `@Repository` ở bài trước: lúc khởi động, thấy class có nhãn này thì tạo một object và giữ lại. Tên khác nhau để người đọc code biết class này chứa luật.

`ExpenseController` giờ chỉ còn nhận dữ liệu từ request và gọi service:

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

`Clock` trong constructor của service là class có sẵn của Java. Bạn không sửa được code của Java để thêm nhãn như `@Service`, nên phải tạo bean (object do Spring tạo và giữ) theo cách khác. Thêm `TimeConfig` trong package mới `com.example.expenses.common`:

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

`@Configuration` báo cho Spring là class này có các hàm tạo bean. Lúc khởi động, nó gọi hàm có nhãn `@Bean` một lần, giữ kết quả, và truyền vào constructor của class nào cần `Clock`.

## Chia việc cho controller, service và repository

```mermaid
flowchart LR
    A["Request"] --> B["Controller"]
    B -->|"Expense"| C["Service"]
    C -->|"đúng luật"| D["Repository"]
    C -->|"sai luật"| E["Ném exception"]
```

Lời gọi chỉ đi một chiều: controller gọi service, service gọi repository. Controller lo phần HTTP: đọc request và trả response. Service kiểm tra luật, trong code của nó không có gì về HTTP, JSON hay SQL. Repository chỉ lưu và lấy dữ liệu. Nhờ vậy, đổi đường dẫn của API thì chỉ phải sửa controller.

Java không bắt bạn chia như thế. Với máy, đây chỉ là ba object giữ tham chiếu tới nhau, và một request là một chuỗi lời gọi hàm trên cùng một luồng (thread). Lợi ích thấy rõ khi phải sửa code. Bài sau bạn thay `Map` bằng PostgreSQL, và trong ba lớp chỉ repository phải đổi.

Sẽ có lúc bạn muốn cho controller gọi thẳng repository cho nhanh, nhất là khi service chỉ có một dòng. Làm vậy thì luật thêm vào service sau này sẽ không được kiểm tra.

## Lấy ngày hôm nay theo giờ Việt Nam bằng Clock

Service gọi `LocalDate.now(clock)`, không gọi `LocalDate.now()`. Nếu không truyền `clock`, Java lấy giờ và múi giờ của máy đang chạy, mà server thường đặt giờ UTC (giờ chuẩn quốc tế), chậm hơn Việt Nam 7 tiếng.

Giả sử lúc 1 giờ 30 sáng ngày 21 ở Việt Nam, có người ghi tô phở khuya vừa ăn. Lúc đó theo UTC vẫn là ngày 20. `Clock.fixed` là đồng hồ đứng yên ở một thời điểm:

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

Cùng một thời điểm, cùng một khoản chi, nhưng tính theo UTC thì khoản chi hợp lệ bị từ chối. Bean `Clock` ở trên ghi rõ giờ Việt Nam để tránh lỗi này.

## Đọc lỗi 500 do exception từ service

Gửi một khoản có `spentOn` năm 2099 thì nhận về:

```json
{"timestamp":"2026-12-27T14:13:55.780Z","status":500,"error":"Internal Server Error","path":"/api/expenses"}
```

Khoản chi đã bị chặn, đúng ý ta. Nhưng mã 500 nghĩa là server gặp lỗi, trong khi ở đây người gửi nhập sai ngày. Service ném exception, và ta chưa cấu hình cho Spring biết exception đó ứng với mã HTTP nào.

Đừng sửa bằng cách cho service `return "404"` hay một mã nào khác. Chức năng nhập file cũng gọi service này, và ở đó không có HTTP. Đổi exception thành mã là việc của lớp web, bài Trả lời đúng chuẩn sẽ làm.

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
