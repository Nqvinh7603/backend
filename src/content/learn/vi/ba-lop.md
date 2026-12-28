---
title: Ba lớp của một ứng dụng
goal: Biết mỗi dòng code nên nằm ở controller, service hay repository, và vì sao.
minutes: 25
---

Có luật mới: không ghi khoản chi của ngày mai. Câu `if` đó đặt ở đâu?

Đặt trong `ExpenseController` thì chạy được. Tháng sau bạn làm thêm chức năng nhập từ file CSV. Nó không đi qua controller, không gặp câu `if` nào, và một khoản chi năm 2099 lọt vào sổ.

## Một chỗ cho luật

Luật cần nằm ở nơi mà đường nào vào cũng phải đi qua. Ta thêm một lớp đứng giữa controller và repository, gọi là service. Tạo `ExpenseService` trong package `expense`:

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

Spring đối xử với `@Service` như với `@Repository` ở bài trước, thấy nó lúc khởi động thì tạo một object và giữ. Tên khác là để người đọc biết class này chứa luật.

`ExpenseController` giờ chỉ còn nhận dữ liệu và chuyển đi:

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

`Clock` trong constructor của service là class có sẵn của Java. Bạn không dán nhãn lên code của Java được, nên phải tạo bean theo cách khác. Thêm `TimeConfig` trong package mới `com.example.expenses.common`:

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

`@Configuration` báo cho Spring là class này có các hàm tạo bean. Lúc khởi động, nó gọi hàm có nhãn `@Bean` một lần, giữ kết quả, và đưa cho ai cần `Clock`.

## Ai được biết gì

```mermaid
flowchart LR
    A["Request"] --> B["Controller"]
    B -->|"Expense"| C["Service"]
    C -->|"đúng luật"| D["Repository"]
    C -->|"sai luật"| E["Ném exception"]
```

Lời gọi chỉ đi một chiều. Controller biết HTTP: request muốn gì, trả lời ra sao. Service biết luật, và không biết gì về HTTP, JSON hay SQL. Repository chỉ biết cất và lấy. Ngân hàng cũng làm vậy: quầy nhận giấy tờ, bộ phận nghiệp vụ xét có được rút không, thủ kho mở két. Đổi mẫu giấy ở quầy thì thủ kho không phải học lại gì.

Java không bắt bạn chia như thế. Với máy, đây chỉ là ba object giữ tham chiếu tới nhau, và một request là một chuỗi lời gọi hàm trên cùng một luồng. Cái lợi nằm ở lúc sửa. Bài sau bạn thay `Map` bằng PostgreSQL, và trong ba lớp chỉ repository phải đổi.

Sẽ có lúc bạn muốn cho controller gọi thẳng repository cho nhanh, nhất là khi service chỉ có một dòng. Làm vậy là mở lại con đường đi vòng qua luật.

## Hôm nay là ngày nào

Service hỏi `LocalDate.now(clock)`, không gọi `LocalDate.now()` trống. Hàm trống đó xem đồng hồ và múi giờ của máy đang chạy, mà server thường đặt giờ UTC, chậm hơn Việt Nam 7 tiếng.

Thử lúc 1 giờ 30 sáng ngày 21 ở Việt Nam, có người ghi tô phở khuya vừa ăn. `Clock.fixed` là đồng hồ đứng yên ở một thời điểm:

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

Cùng một lúc, cùng một khoản chi, tính theo UTC thì người ta bị từ chối oan. Bean `Clock` ở trên ghi rõ giờ Việt Nam để tránh chuyện này.

## Luật chạy đúng mà vẫn ra 500

Gửi một khoản có `spentOn` năm 2099 thì nhận về:

```json
{"timestamp":"2026-12-27T14:13:55.780Z","status":500,"error":"Internal Server Error","path":"/api/expenses"}
```

Khoản chi đã bị chặn, đúng ý ta. Có điều 500 nghĩa là server hỏng, trong khi lỗi là của người gửi. Service ném exception, còn chưa ai nói cho Spring biết exception đó nên thành mã nào.

Đừng vá bằng cách cho service `return "404"` hay một mã nào khác. Chức năng nhập file cũng gọi service này, và ở đó không có HTTP. Đổi exception thành mã là việc của lớp web, bài Trả lời đúng chuẩn sẽ làm.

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
Lúc này nó mỏng thật. Đổi lại, luật tiếp theo có chỗ để đặt, và không phải tìm xem đường nào đang bỏ qua luật.
::::

::::deep[Vì sao không gọi `LocalDate.now()` ngay trong service?]
Kết quả sẽ tuỳ múi giờ của máy chạy. Khi viết test, bạn cũng không chọn được "hôm nay" là ngày nào.
::::

## Khi phỏng vấn hỏi

:::interview[Vì sao chia controller, service, repository?]{level=junior}
**Để mỗi lớp chỉ đổi vì một lý do: controller theo API, service theo luật, repository theo cách lưu.**

Luật nằm ở service nên mọi đường vào đều phải qua nó, và thử được mà không cần server hay database. Đổi lại là có thêm class, và ở chức năng rất nhỏ thì service chỉ chuyển lời gọi đi. Người ta vẫn giữ để cả nhóm biết tìm gì ở đâu.
:::
