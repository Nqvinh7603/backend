---
title: "Dự án: Sổ chi tiêu"
goal: Tự viết một chương trình ghi khoản chi, báo cáo theo tháng và lưu ra file.
minutes: 90
kind: project
---

Trong chặng này, mỗi bài bạn viết một đoạn code cho Sổ chi tiêu. Dự án này ghép chúng thành một chương trình dùng được hằng ngày.

## Các lệnh add, list và report của Sổ chi tiêu

**Chương trình có ba lệnh: `add` thêm một khoản chi, `list` in các khoản theo ngày, `report` in tổng từng nhóm trong tháng.**

Dòng có dấu `>` là bạn gõ:

```text
> add 2026-12-03 TRANSPORT 90000 Đổ xăng
Đã ghi: Đổ xăng
> add 2026-12-01 FOOD 45000 Phở bò
Đã ghi: Phở bò
> list
01/12/2026 | FOOD | 45000 | Phở bò
03/12/2026 | TRANSPORT | 90000 | Đổ xăng
> report 2026-12
FOOD: 45000
TRANSPORT: 90000
Tổng: 135000
```

## Chia dự án Sổ chi tiêu thành sáu bước

**Làm xong bước nào thì chạy thử bước đó, vì bước sau dùng lại code của bước trước.**

1. Mô tả một khoản chi, chặn số tiền sai.
2. Giữ nhiều khoản, xếp theo ngày.
3. Tính tổng theo nhóm trong một tháng.
4. Đọc lệnh người dùng gõ, báo lỗi khi sai.
5. Ghép lại và nộp cho máy chấm (hệ thống chấm bài tự động).
6. Lưu ra file trên máy của bạn.

## Bước 1: tạo record Expense và kiểm tra số tiền

**Kiểm tra số tiền ngay trong record thì không thể tạo khoản chi 0 đồng, dù dữ liệu đến từ bàn phím hay file.**

```java run
enum Category {
    FOOD, TRANSPORT, BOOKS, OTHER
}

record Expense(LocalDate date, Category category, long amount, String note) {
    Expense {
        if (amount <= 0) {
            throw new IllegalArgumentException("Số tiền phải lớn hơn 0");
        }
    }
}

void main() {
    IO.println(new Expense(LocalDate.of(2026, 12, 1), Category.FOOD, 45000, "Phở bò"));
    try {
        new Expense(LocalDate.of(2026, 12, 1), Category.FOOD, 0, "Phở bò");
    } catch (IllegalArgumentException e) {
        IO.println("Báo lỗi: " + e.getMessage());
    }
}
```

```output
Expense[date=2026-12-01, category=FOOD, amount=45000, note=Phở bò]
Báo lỗi: Số tiền phải lớn hơn 0
```

`Expense { … }` là constructor viết gọn ở bài Exception, chạy mỗi khi tạo một khoản chi.

## Bước 2: lưu các khoản chi trong class Ledger

**Class `Ledger` (sổ ghi chép) giữ danh sách trong trường `private`. Code bên ngoài phải gọi `add` để thêm và `byDate` để xem.**

```java run
enum Category {
    FOOD, TRANSPORT, BOOKS, OTHER
}

record Expense(LocalDate date, Category category, long amount, String note) {
}

class Ledger {
    private final List<Expense> expenses = new ArrayList<>();

    void add(Expense expense) {
        expenses.add(expense);
    }

    List<Expense> byDate() {
        return expenses.stream()
                .sorted(Comparator.comparing(Expense::date))
                .toList();
    }
}

void main() {
    Ledger ledger = new Ledger();
    ledger.add(new Expense(LocalDate.of(2026, 12, 3), Category.TRANSPORT, 90000, "Đổ xăng"));
    ledger.add(new Expense(LocalDate.of(2026, 12, 1), Category.FOOD, 45000, "Phở bò"));
    for (Expense expense : ledger.byDate()) {
        IO.println(expense.date() + " " + expense.amount() + " " + expense.note());
    }
}
```

```output
2026-12-01 45000 Phở bò
2026-12-03 90000 Đổ xăng
```

`byDate()` trả về một danh sách mới đã xếp theo ngày, hai khoản cùng ngày giữ thứ tự nhập. Danh sách gốc không đổi.

Bước 2, 3 và 6 bỏ phần kiểm tra số tiền cho ngắn, chương trình của bạn vẫn cần phần đó.

## Bước 3: tính tổng theo nhóm trong tháng bằng stream

**Lọc theo tháng, lọc theo nhóm, rồi cộng số tiền của những khoản còn lại.**

```java run
enum Category {
    FOOD, TRANSPORT, BOOKS, OTHER
}

record Expense(LocalDate date, Category category, long amount, String note) {
}

long totalOf(List<Expense> expenses, YearMonth month, Category category) {
    return expenses.stream()
            .filter(e -> YearMonth.from(e.date()).equals(month))
            .filter(e -> e.category() == category)
            .mapToLong(Expense::amount)
            .sum();
}

void main() {
    List<Expense> expenses = List.of(
            new Expense(LocalDate.of(2026, 11, 30), Category.FOOD, 70000, "Bún chả"),
            new Expense(LocalDate.of(2026, 12, 1), Category.FOOD, 45000, "Phở bò"),
            new Expense(LocalDate.of(2026, 12, 3), Category.TRANSPORT, 90000, "Đổ xăng"),
            new Expense(LocalDate.of(2026, 12, 5), Category.FOOD, 29000, "Cà phê, bánh mì"));
    YearMonth month = YearMonth.of(2026, 12);
    long total = 0;
    for (Category category : Category.values()) {
        long spent = totalOf(expenses, month, category);
        if (spent > 0) {
            IO.println(category + ": " + spent);
        }
        total = total + spent;
    }
    IO.println("Tổng: " + total);
}
```

```output
FOOD: 74000
TRANSPORT: 90000
Tổng: 164000
```

`Category.values()` trả về các nhóm theo thứ tự khai báo, nên tháng nào cũng in cùng thứ tự. `HashMap` thì không đảm bảo.

## Bước 4: đọc lệnh add và báo lỗi khi gõ sai

**`parse` chỉ ném lỗi, còn `main` bắt lỗi, báo cho người dùng rồi lặp tiếp.**

Ba lệnh `add` sau sai theo ba kiểu: ngày không có thật, sai tên nhóm, thiếu phần cuối.

```java run stdin="add 2026-12-01 FOOD 45000 Phở bò\nadd 2026-02-30 FOOD 50000 Bún chả\nadd 2026-12-03 FOD 50000 Bún chả\nadd 2026-12-04 FOOD 50000\nexit"
enum Category {
    FOOD, TRANSPORT, BOOKS, OTHER
}

record Expense(LocalDate date, Category category, long amount, String note) {
    Expense {
        if (amount <= 0) {
            throw new IllegalArgumentException("Số tiền phải lớn hơn 0");
        }
    }
}

Expense parse(String text) {
    String[] parts = text.split(" ", 4);
    if (parts.length < 4) {
        throw new IllegalArgumentException("Cần đủ ngày, nhóm, số tiền, ghi chú");
    }
    LocalDate date = LocalDate.parse(parts[0]);
    Category category = Category.valueOf(parts[1]);
    return new Expense(date, category, Long.parseLong(parts[2]), parts[3]);
}

void main() {
    String line = IO.readln();
    while (line != null && !line.equals("exit")) {
        if (line.startsWith("add ")) {
            try {
                Expense expense = parse(line.substring(4));
                IO.println("Đã ghi: " + expense.note());
            } catch (DateTimeParseException | IllegalArgumentException e) {
                IO.println("Không ghi được: " + e.getMessage());
            }
        }
        line = IO.readln();
    }
}
```

```output
Đã ghi: Phở bò
Không ghi được: Text '2026-02-30' could not be parsed: Invalid date 'FEBRUARY 30'
Không ghi được: No enum constant Main.Category.FOD
Không ghi được: Cần đủ ngày, nhóm, số tiền, ghi chú
```

- `startsWith("add ")` kiểm tra dòng có bắt đầu bằng `add ` không, `substring(4)` lấy từ ký tự thứ năm trở đi.
- `split(" ", 4)` cắt thành tối đa 4 phần, phần cuối giữ nguyên dấu cách như `Phở bò`. Gõ thiếu thì mảng ngắn hơn 4 ô, nên phải kiểm tra độ dài trước.
- `Category.valueOf("FOOD")` đổi chữ thành giá trị enum, không có tên đó thì ném `IllegalArgumentException`.
- Dấu `|` trong `catch` nghĩa là bắt một trong hai kiểu. Số tiền sai cũng được bắt ở đây.
- `IO.readln()` trả về `null` khi hết dữ liệu vào, nên `while` phải kiểm tra `null` trước.

## Bước 5: ghép các lệnh add, list và report

**Bạn tự ghép các phần đã viết thành ba lệnh `add`, `list`, `report`. Xong lệnh nào chạy thử lệnh đó.**

Bản nộp cho máy chấm chưa cần lưu ra file.

## Bước 6: lưu khoản chi ra file CSV

**File CSV ghi mỗi khoản chi thành một dòng, các phần cách nhau bằng dấu phẩy.**

Bước này làm trên máy của bạn. Ghi chú đứng cuối để `split(",", 4)` không cắt ở dấu phẩy trong ghi chú.

```java run
enum Category {
    FOOD, TRANSPORT, BOOKS, OTHER
}

record Expense(LocalDate date, Category category, long amount, String note) {
}

String toLine(Expense e) {
    return e.date() + "," + e.category() + "," + e.amount() + "," + e.note();
}

Expense fromLine(String line) {
    String[] parts = line.split(",", 4);
    return new Expense(LocalDate.parse(parts[0]), Category.valueOf(parts[1]), Long.parseLong(parts[2]), parts[3]);
}

void save(Path file, List<Expense> expenses) throws IOException {
    Files.write(file, expenses.stream().map(e -> toLine(e)).toList());
}

List<Expense> load(Path file) throws IOException {
    List<Expense> expenses = new ArrayList<>();
    if (Files.exists(file)) {
        for (String line : Files.readAllLines(file)) {
            expenses.add(fromLine(line));
        }
    }
    return expenses;
}

void main() throws IOException {
    Path file = Files.createTempFile("so-chi-tieu", ".csv");
    save(file, List.of(new Expense(LocalDate.of(2026, 12, 5), Category.FOOD, 29000, "Cà phê, bánh mì")));
    List<Expense> loaded = load(file);
    IO.println("Đọc lại được " + loaded.size() + " khoản");
    IO.println(loaded.get(0).note());
    Files.delete(file);
}
```

```output
Đọc lại được 1 khoản
Cà phê, bánh mì
```

Chép chương trình ở bước 5 về máy, rồi:

1. Đặt bốn hàm `toLine`, `fromLine`, `save`, `load` cạnh `main`.
2. Trong `Ledger`, thêm trường `private final Path file = Path.of("so-chi-tieu.csv");` và hàm `void open() throws IOException { expenses.addAll(load(file)); }`. `addAll` thêm mọi phần tử của một list.
3. Trong hàm `add` của `Ledger`, ngay sau khi thêm khoản chi, gọi `save(file, expenses);`. Đợi lúc thoát mới lưu thì đóng cửa sổ giữa chừng là mất dữ liệu.
4. Trong `main`, gọi `ledger.open();` ngay sau khi tạo sổ. Đổi điều kiện của `while` như ở bước 4 để gõ `exit` là thoát.
5. Ghi thêm `throws IOException` vào `add` của `Ledger` và vào `main`.

## Tự kiểm tra

Chương trình trên máy bạn đã đúng khi:

- Thêm ba khoản, tắt đi, mở lại, `list` vẫn đủ ba.
- Lệnh `add` có ngày hoặc nhóm sai thì có thông báo, chương trình không dừng.
- Báo cáo của một tháng không có khoản nào in `Tổng: 0`.

::::deep[Vì sao kiểm tra số tiền trong `Expense` mà không để trong `parse`?]
Khoản chi còn được tạo ở chỗ khác, như lúc đọc file. Đặt trong record thì khoản chi được tạo ở đâu cũng được kiểm tra.
::::

::::deep[Vì sao tách `Ledger` ra khỏi phần đọc lệnh và in?]
Để sau này đổi màn hình gõ lệnh thành trang web mà không phải sửa phần tính toán.
::::

::::deep[Hai người cùng mở file này trên hai máy và cùng ghi thì sao?]
Người lưu sau ghi đè lên người lưu trước. File không có cách nào biết điều đó, và đây là lý do chặng sau dùng database.
::::

## Tính năng làm thêm cho Sổ chi tiêu

**Giữ dự án này lại, vì chặng 3 và chặng 5 dùng tiếp nó.**

- Lệnh `delete 3` xoá khoản thứ ba trong danh sách.
- Lệnh `top 2026-12` in ba khoản lớn nhất của tháng.
- Đặt hạn mức cho từng nhóm và báo khi vượt.

Ở chặng 3, dữ liệu chuyển vào database (cơ sở dữ liệu). Ở chặng 5, dự án thành một API: chương trình nhận yêu cầu của trình duyệt hay điện thoại qua mạng.
