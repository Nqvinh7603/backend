---
title: "Dự án: Sổ chi tiêu"
goal: Tự viết một chương trình ghi khoản chi, báo cáo theo tháng và lưu ra file.
minutes: 90
kind: project
---

Sổ chi tiêu theo bạn từ đầu chặng mà tới giờ vẫn là những mẩu code rời, mỗi bài một mẩu. Giờ ghép lại thành một chương trình tối nay mở lên ghi tiền ăn trưa được.

## Cuốn sổ nhận lệnh gõ

Dòng có dấu `>` là bạn gõ, còn lại là máy trả lời:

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

## Sáu bước, bước nào cũng có thứ để chạy

Làm xong bước nào chạy bước đó, bước sau dùng lại kiểu dữ liệu của bước trước:

1. Mô tả một khoản chi, chặn số tiền sai.
2. Giữ nhiều khoản, xếp theo ngày.
3. Tính tổng theo nhóm trong một tháng.
4. Hiểu câu lệnh người dùng gõ, sai thì báo.
5. Ghép lại và nộp cho máy chấm.
6. Lưu ra file trên máy của bạn.

## Bước 1: một khoản chi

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

Đoạn `Expense { … }` là constructor viết gọn ở bài Exception. Kiểm tra ở đây thì khoản chi 0 đồng không lọt được, dù đến từ bàn phím hay từ file.

## Bước 2: cuốn sổ

Class `Ledger` giữ danh sách sau chữ `private`. Bên ngoài muốn thêm hay xem đều phải qua hai hàm của nó.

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

Tiền xăng nhập trước mà in sau, vì `byDate()` trả về một danh sách mới đã xếp theo ngày. Danh sách gốc vẫn theo thứ tự nhập, và hai khoản cùng ngày cũng giữ thứ tự đó.

Cho ngắn, bước 2, 3 và 6 bỏ phần kiểm tra số tiền. Chương trình của bạn thì giữ lại.

## Bước 3: báo cáo tháng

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

Bún chả ngày 30/11 không lọt vào báo cáo tháng 12. Duyệt theo `Category.values()` thì tháng nào cũng ra cùng một thứ tự nhóm, còn gom bằng `HashMap` thì thứ tự không chắc.

## Bước 4: hiểu câu lệnh

Thử bốn lệnh `add`, ba lệnh sau hỏng theo ba kiểu: ngày không có thật, sai tên nhóm, thiếu phần cuối.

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

`startsWith("add ")` hỏi dòng có mở đầu bằng `add ` không, `substring(4)` lấy phần từ ký tự thứ năm trở đi.

`split(" ", 4)` cắt thành tối đa 4 phần. Phần cuối giữ nguyên dấu cách nên `Phở bò` không bị cắt đôi. Gõ thiếu thì mảng ngắn hơn 4 ô, nên phải kiểm tra trước khi đụng tới `parts[3]`. `Category.valueOf("FOOD")` đổi chữ thành giá trị enum, không có tên đó thì ném `IllegalArgumentException`.

`parse` chỉ ném lỗi, còn `main` báo cho người dùng rồi lặp tiếp. Dấu `|` trong `catch` nghĩa là bắt một trong hai kiểu. Số tiền không phải số, hoặc không lớn hơn 0, cũng rơi vào đây. Khi hết dữ liệu vào, `IO.readln()` trả về `null`, nên `while` phải hỏi trước.

## Bước 5: ghép lại

Tới lượt bạn nối các mảnh: `add` thêm vào sổ, `list` in theo ngày, `report` in tổng từng nhóm. Xong lệnh nào chạy thử lệnh đó. Bản nộp cho máy chấm chưa dùng file.

## Bước 6: lưu ra file

Bước này làm trên máy của bạn. Mỗi khoản thành một dòng, ghi chú đứng cuối để `split(",", 4)` không cắt vào dấu phẩy của nó.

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

`Files.write` ghi một danh sách, mỗi phần tử một dòng. Chép chương trình ở bước 5 về máy, rồi nối vào:

1. Đặt bốn hàm `toLine`, `fromLine`, `save`, `load` cạnh `main`.
2. Trong `Ledger`, thêm trường `private final Path file = Path.of("so-chi-tieu.csv");` và hàm `void open() throws IOException { expenses.addAll(load(file)); }`. `addAll` thêm mọi phần tử của một list.
3. Trong hàm `add` của `Ledger`, ngay sau khi thêm khoản chi, gọi `save(file, expenses);`. Đợi tới lúc thoát mới lưu thì tắt ngang là mất những khoản vừa nhập.
4. Trong `main`, gọi `ledger.open();` ngay sau khi tạo sổ. Đổi điều kiện của `while` như ở bước 4 để gõ `exit` là thoát.
5. Ghi thêm `throws IOException` vào `add` của `Ledger` và vào `main`.

## Tự kiểm tra

Chương trình trên máy bạn đã đúng khi:

- Thêm ba khoản, tắt đi, mở lại, `list` vẫn đủ ba.
- Lệnh `add` có ngày hoặc nhóm sai thì có thông báo, chương trình không dừng.
- Báo cáo của một tháng không có khoản nào in `Tổng: 0`.

::::deep[Vì sao kiểm tra số tiền trong `Expense` mà không để trong `parse`?]
Khoản chi còn được tạo ở chỗ khác, như lúc đọc file. Đặt trong record thì mọi đường đều phải qua phép kiểm tra đó.
::::

::::deep[Vì sao tách `Ledger` ra khỏi phần đọc lệnh và in?]
Để sau này đổi màn hình gõ lệnh thành trang web mà không phải đụng vào phần tính toán.
::::

::::deep[Hai người cùng mở file này trên hai máy và cùng ghi thì sao?]
Người lưu sau ghi đè lên người lưu trước. File không có cách nào biết điều đó, và đây là lý do chặng sau dùng database.
::::

## Làm thêm

- Lệnh `delete 3` xoá khoản thứ ba trong danh sách.
- Lệnh `top 2026-12` in ba khoản lớn nhất của tháng.
- Đặt hạn mức cho từng nhóm và báo khi vượt.

Giữ dự án này lại. Ở chặng 3, dữ liệu của nó chuyển vào database (cơ sở dữ liệu). Ở chặng 4, nó thành một API: chương trình nhận yêu cầu của trình duyệt hay điện thoại qua mạng.
