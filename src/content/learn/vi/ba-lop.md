---
title: Ba lớp của một ứng dụng
goal: Biết mỗi dòng code nên nằm ở controller, service hay repository, và vì sao.
minutes: 25
---

Có luật mới: không ghi khoản chi của ngày mai. Đặt câu `if` đó ở đâu? Để trong controller thì chạy được. Rồi bạn thêm chức năng nhập từ file CSV, nó không đi qua controller, và khoản chi năm 2099 lọt vào sổ.

## Nói dễ hiểu

Chia ứng dụng thành ba lớp, mỗi lớp trả lời một câu hỏi:

| Lớp | Trả lời câu | Không được biết |
| --- | --- | --- |
| **Controller** | Request muốn gì, trả lời ra sao | Luật của ứng dụng, cách cất dữ liệu |
| **Service** | Theo luật thì có được làm không | HTTP, JSON, SQL |
| **Repository** | Cất và lấy dữ liệu thế nào | Luật, HTTP |

Giống như ở ngân hàng: quầy nhận giấy tờ, bộ phận nghiệp vụ xét có được rút không, thủ kho mở két. Đổi mẫu giấy ở quầy thì thủ kho không phải học lại gì.

Lời gọi chỉ đi một chiều: controller gọi service, service gọi repository.

## Viết thử

**Tạo `ExpenseService`** trong package `expense`:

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

`@Service` làm cùng việc như `@Repository` ở bài trước: Spring thấy nó lúc khởi động thì tạo một object và giữ. Tên khác để người đọc biết lớp này chứa luật.

**Sửa `ExpenseController`**: giờ nó chỉ nhận dữ liệu và chuyển đi.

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

**Tạo `TimeConfig`** trong package mới `com.example.expenses.common`:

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

`Clock` là class có sẵn của Java, nên bạn không dán nhãn lên nó được. `@Configuration` báo cho Spring: class này có các hàm tạo bean. `@Bean`: lúc khởi động hãy gọi hàm này một lần, giữ kết quả, đưa cho ai cần `Clock`.

## Bên trong máy

```mermaid
flowchart LR
    A["Request"] --> B["Controller"]
    B -->|"Expense"| C["Service"]
    C -->|"đúng luật"| D["Repository"]
    C -->|"sai luật"| E["Ném exception"]
```

Với máy, ba lớp chỉ là ba object giữ tham chiếu tới nhau. Một request là một chuỗi lời gọi hàm trên cùng một luồng: vào sâu dần, rồi quay ra. Java không bắt bạn chia như vậy. Ranh giới có ích vì mỗi phần đổi vì một lý do riêng. Bài sau bạn thay `Map` bằng PostgreSQL, và trong ba lớp chỉ repository phải sửa.

Vì sao service nhận `Clock` mà không gọi `LocalDate.now()`? Hàm đó hỏi đồng hồ và múi giờ của máy đang chạy. Server thường đặt giờ UTC, chậm hơn Việt Nam 7 tiếng. `Clock.fixed` là đồng hồ đứng yên ở một thời điểm, nhờ nó ta thử được 1 giờ 30 sáng ngày 21:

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

Cùng một lúc, cùng một khoản chi. Tính theo UTC thì người ăn khuya bị từ chối oan.

## Chỗ hay sai

**Controller gọi thẳng repository "cho nhanh".** Đường đó đi vòng qua luật. Khoản chi năm 2099 lại lọt vào.

**Service trả lời bằng ngôn ngữ HTTP**, như `return "404"`. Chức năng nhập file cũng gọi service này mà không có HTTP nào. Service ném exception, còn đổi thành mã nào là việc của lớp web.

**Tưởng 500 là do Spring hỏng.** Gửi `spentOn` năm 2099 thì nhận về:

```json
{"timestamp":"2026-12-27T14:13:55.780Z","status":500,"error":"Internal Server Error","path":"/api/expenses"}
```

Luật đã chạy đúng, nhưng chưa ai nói cho Spring biết exception này nghĩa là "bên gọi gửi sai". Bài Trả lời đúng chuẩn sẽ sửa.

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
