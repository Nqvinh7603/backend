---
title: "Project: the expense tracker API"
goal: Add the monthly report, try the whole API from an empty database, and know for certain that it works.
minutes: 120
kind: project
---

At the end of the month Lan opens the expense tracker to find out one thing: where did the money go? Your API has all the data to answer, and just lacks a path for the question. It is the last piece after eighteen lessons. Once it is in place, you will try the whole API the way a real person would, including getting things wrong on purpose.

## One question, 22 requests

Call `GET /api/reports/monthly?month=2026-12` and the API answers:

```json
{"month":"2026-12","total":94000,"categories":[{"categoryId":1,"name":"Food","total":60000},{"categoryId":2,"name":"Coffee","total":29000},{"categoryId":null,"name":null,"total":5000}]}
```

With it comes a file `requests.http` holding 22 requests. Run it from top to bottom and you know whether the API still works.

Before you write anything, try to tell the story of one request as it passes these stations. If you get stuck at one, open that lesson again:

| Station | Job | Lesson |
| --- | --- | --- |
| Filter | Checks the token | [Logging in with a JWT](https://steelreed.com/en/learn/dang-nhap-bang-jwt/) |
| Controller | Turns JSON into a DTO, validates it | [DTOs and validating input](https://steelreed.com/en/learn/dto-va-validation/) |
| Service | Rules, transactions | [The three layers of an application](https://steelreed.com/en/learn/ba-lop/), [@Transactional](https://steelreed.com/en/learn/transactional/) |
| Repository | Sends SQL, always with the owner | [Everyone sees only their own data](https://steelreed.com/en/learn/du-lieu-cua-ai-nguoi-nay-xem/) |
| Errors | Turns exceptions into 4xx | [Proper responses](https://steelreed.com/en/learn/tra-loi-dung-chuan/) |

The work comes in four parts: write the report, rebuild an empty database, run the request file and compare the answers, put it on GitHub.

## Step 1: the monthly report

Create a package `report`. Two records give the answer its shape:

```java file="src/main/java/com/example/expenses/report/CategoryTotal.java"
package com.example.expenses.report;

// ...

/** categoryId and name are null for the expenses that are not in any category. */
public record CategoryTotal(Long categoryId, String name, long total) {
}
```

```java file="src/main/java/com/example/expenses/report/MonthlyReport.java"
package com.example.expenses.report;

// ...

public record MonthlyReport(YearMonth month, long total, List<CategoryTotal> categories) {
}
```

Leave the adding to the database, so that you do not have to read every expense into Java:

```java file="src/main/java/com/example/expenses/report/ReportRepository.java"
package com.example.expenses.report;

// ...

public interface ReportRepository extends Repository<Expense, Long> {

    @Query("""
            select new com.example.expenses.report.CategoryTotal(c.id, c.name, sum(e.amount))
            from Expense e left join e.category c
            where e.owner.id = :ownerId and e.spentOn >= :from and e.spentOn < :to
            group by c.id, c.name
            order by sum(e.amount) desc
            """)
    List<CategoryTotal> totalPerCategory(Long ownerId, LocalDate from, LocalDate to);
}
```

`new …CategoryTotal(…)` in JPQL turns each row of the result into a record, and you have to write the full package name. The word `left` in front of `join` keeps the expenses without a category. With a plain `join`, the 5,000 đồng for parking would vanish from the report and nothing would tell you.

This interface extends `Repository`, a parent type with no methods at all, because a report only reads and needs no `save` or `delete`. Import `org.springframework.data.repository.Repository`, not the annotation of the same name.

The real SQL that Hibernate sends is close to what you wrote in stage 3:

```text
select c1_0.id,c1_0.name,sum(e1_0.amount) from expense e1_0 left join category c1_0 on c1_0.id=e1_0.category_id where e1_0.owner_id=? and e1_0.spent_on>=? and e1_0.spent_on<? group by c1_0.id,c1_0.name order by sum(e1_0.amount) desc
```

The service turns the month into a range of days and adds up the total. For a month without expenses, `sum()` of a stream gives 0:

```java file="src/main/java/com/example/expenses/report/ReportService.java"
package com.example.expenses.report;

// ...

@Service
public class ReportService {

    private final ReportRepository reports;

    public ReportService(ReportRepository reports) {
        this.reports = reports;
    }

    public MonthlyReport monthly(Long ownerId, YearMonth month) {
        List<CategoryTotal> categories =
                reports.totalPerCategory(ownerId, month.atDay(1), month.plusMonths(1).atDay(1));
        long total = categories.stream().mapToLong(CategoryTotal::total).sum();
        return new MonthlyReport(month, total, categories);
    }
}
```

```java file="src/main/java/com/example/expenses/report/ReportController.java"
package com.example.expenses.report;

// ...

@RestController
@RequestMapping("/api/reports")
public class ReportController {

    private final ReportService reportService;

    public ReportController(ReportService reportService) {
        this.reportService = reportService;
    }

    @GetMapping("/monthly")
    public MonthlyReport monthly(@AuthenticationPrincipal Jwt jwt, @RequestParam YearMonth month) {
        return reportService.monthly(CurrentUser.idOf(jwt), month);
    }
}
```

`month` has no `required = false`, so leaving it out is a 400.

## Step 2: start from nothing

The first command below deletes all the data in the database on your machine. That way ids start from 1 again and match the table in step 3. Without Docker, run `drop table expense, category, app_user, flyway_schema_history;` in `psql`:

```bash
docker compose down -v
docker compose up -d --wait
```

Start the app. In the log, Flyway must run all four files, V1 to V4.

## Step 3: run the whole request file

Replace the contents of `requests.http` with this. After requests 2 and 20, paste the tokens after `@lan` and `@minh`:

```http file="requests.http"
@lan = paste-token
@minh = paste-token

### 1. Lan registers
POST http://localhost:8080/api/auth/register
Content-Type: application/json

{"email": "lan@example.com", "password": "correct horse battery"}

### 2. Lan logs in
POST http://localhost:8080/api/auth/login
Content-Type: application/json

{"email": "lan@example.com", "password": "correct horse battery"}

### 3. No token
GET http://localhost:8080/api/expenses

### 4. Food
POST http://localhost:8080/api/categories
Authorization: Bearer {{lan}}
Content-Type: application/json

{"name": "Food"}

### 5. Coffee
POST http://localhost:8080/api/categories
Authorization: Bearer {{lan}}
Content-Type: application/json

{"name": "Coffee"}

### 6. One in Food
POST http://localhost:8080/api/expenses
Authorization: Bearer {{lan}}
Content-Type: application/json

{"spentOn": "2026-12-20", "note": "Pho bo", "amount": 45000, "categoryId": 1}

### 7. One in Coffee
POST http://localhost:8080/api/expenses
Authorization: Bearer {{lan}}
Content-Type: application/json

{"spentOn": "2026-12-21", "note": "Iced milk coffee", "amount": 29000, "categoryId": 2}

### 8. No category
POST http://localhost:8080/api/expenses
Authorization: Bearer {{lan}}
Content-Type: application/json

{"spentOn": "2026-12-21", "note": "Parking", "amount": 5000}

### 9. Another month
POST http://localhost:8080/api/expenses
Authorization: Bearer {{lan}}
Content-Type: application/json

{"spentOn": "2026-11-30", "note": "Bun cha", "amount": 50000, "categoryId": 1}

### 10. Change one
PUT http://localhost:8080/api/expenses/1
Authorization: Bearer {{lan}}
Content-Type: application/json

{"spentOn": "2026-12-20", "note": "Pho bo, large", "amount": 60000, "categoryId": 1}

### 11. Second page
GET http://localhost:8080/api/expenses?page=1&size=2
Authorization: Bearer {{lan}}

### 12. December, Food only
GET http://localhost:8080/api/expenses?month=2026-12&categoryId=1
Authorization: Bearer {{lan}}

### 13. Report for December
GET http://localhost:8080/api/reports/monthly?month=2026-12
Authorization: Bearer {{lan}}

### 14. A month without expenses
GET http://localhost:8080/api/reports/monthly?month=2026-10
Authorization: Bearer {{lan}}

### 15. Two invalid fields
POST http://localhost:8080/api/expenses
Authorization: Bearer {{lan}}
Content-Type: application/json

{"spentOn": "2026-12-20", "note": " ", "amount": -5}

### 16. Merge Coffee into Food
POST http://localhost:8080/api/categories/2/merge-into/1
Authorization: Bearer {{lan}}

### 17. Delete one
DELETE http://localhost:8080/api/expenses/4
Authorization: Bearer {{lan}}

### 18. It is gone
GET http://localhost:8080/api/expenses/4
Authorization: Bearer {{lan}}

### 19. Minh registers
POST http://localhost:8080/api/auth/register
Content-Type: application/json

{"email": "minh@example.com", "password": "a password for minh"}

### 20. Minh logs in
POST http://localhost:8080/api/auth/login
Content-Type: application/json

{"email": "minh@example.com", "password": "a password for minh"}

### 21. Minh reads an expense of Lan
GET http://localhost:8080/api/expenses/1
Authorization: Bearer {{minh}}

### 22. Minh's report
GET http://localhost:8080/api/reports/monthly?month=2026-12
Authorization: Bearer {{minh}}
```

Compare each answer:

| Request | Status | What you must see |
| --- | --- | --- |
| 1, 19 | 201 | `id` and `email`, no password |
| 2, 20 | 200 | `token` |
| 3 | 401 | No body |
| 4 to 9 | 201 | Number 8 has `"category":null` |
| 10 | 200 | `"amount":60000` |
| 11 | 200 | Two expenses, `"totalItems":4`, `"totalPages":2` |
| 12 | 200 | One expense |
| 13 | 200 | `"total":94000`, three category rows |
| 14 | 200 | `"total":0,"categories":[]` |
| 15 | 400 | Errors for `amount` and `note` |
| 16 | 200 | `"movedExpenses":1` |
| 17 | 204 | No body |
| 18 | 404 | `Expense 4 not found` |
| 21 | 404 | `Expense 1 not found` |
| 22 | 200 | `"total":0`, because Minh has spent nothing |

Stop at the first one that is wrong, because later requests build on earlier ones. For a 500, read the app's log and find the last `Caused by` line. For an unexpected 401, check whether your token is more than an hour old.

## Step 4: put it on GitHub

Remove both tokens from `requests.http`. Search the project for `JWT_SECRET`: you may only find `${JWT_SECRET}`, never the real key. `.idea` must be listed in `.gitignore`, because IntelliJ may keep environment variables there.

This project has no repository on GitHub yet, so create one first, as in [GitHub and pull requests](https://steelreed.com/en/learn/github-va-pull-request/). If you do not want others to see it, replace `--public` with `--private`:

```bash
git status
git add .
git commit -m "Add the monthly report"
gh repo create expense-tracker --public --source=. --remote=origin
git push -u origin main
```

## Check yourself

The project is finished when:

- All 22 requests give the right answer, starting from an empty database.
- You send number 13 again after the merge: Food is 89,000 and the total is still 94,000.
- You stop the app, start it again, and the data is still there.
- You can describe the path of request 6 without looking at the code.

::::deep[Why is the monthly total still 94,000 after the merge?]
A merge only changes the `category_id` column, not the amounts. A different total would mean that the merge had lost or doubled an expense.
::::

::::deep[The report takes no `ownerId` from the path. How does it know whose report to make?]
From `sub` in the token, through `CurrentUser.idOf(jwt)`. If it came from the path, Minh could write a 1 and see Lan's report.
::::

::::deep[Why not read all the expenses and add them with a stream, as in stage 2?]
The result is the same, but every row has to cross the network and sit in the app's memory. The database adds them where they are and sends back a few rows.
::::

## Go further

- `GET /api/reports/yearly?year=2026`: twelve monthly totals.
- `DELETE /api/categories/{id}`: answer 409 if the category still has expenses.
- Search expenses by a word in the note, still with pages.

Sending 22 requests by hand after every change is something you will sooner or later skip. The next stage starts by having the machine send them and compare the answers.
