---
title: "Dự án: Sổ chi tiêu"
goal: Tự viết một chương trình ghi khoản chi, báo cáo theo tháng và lưu ra file.
minutes: 90
kind: project
---

Bạn đã có record, enum, list, stream, exception và file, mỗi thứ ở một bài. Dự án này ghép chúng thành một chương trình bạn dùng được thật, mỗi ngày.

## Bạn sẽ làm ra gì

Một chương trình nhận lệnh gõ vào. Dòng có dấu `>` là bạn gõ:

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

## Chia nhỏ việc

Mỗi bước là một chương trình chạy được. Bước sau dùng lại kiểu dữ liệu của bước trước:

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

Đoạn `Expense { … }` là constructor viết gọn bạn gặp ở bài Exception. Đặt phép kiểm tra ở đây thì không ai tạo được một khoản chi 0 đồng, dù gọi từ đâu.

## Bước 2: cuốn sổ

Danh sách nằm sau `private`, bên ngoài chỉ thêm và đọc được qua hai hàm.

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

Danh sách gốc vẫn theo thứ tự nhập. `byDate()` trả về một danh sách mới đã xếp. Hai khoản cùng ngày giữ thứ tự nhập, vì `sorted` không đảo các phần tử bằng nhau.

Để ngắn, bước 2, 3 và 6 bỏ phần kiểm tra số tiền. Chương trình của bạn hãy giữ lại.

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

Khoản ngày 30/11 không bị tính. Duyệt theo `Category.values()` thì báo cáo luôn ra cùng thứ tự. Dùng `HashMap` thì thứ tự không được hứa.

## Bước 4: hiểu câu lệnh

Người dùng gõ gì cũng được, nên đây là nơi dữ liệu sai đi vào.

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

- `line.startsWith("add ")` hỏi dòng có mở đầu bằng `add ` không. `substring(4)` lấy phần từ ký tự thứ năm trở đi.
- `split(" ", 4)` cắt thành **tối đa** 4 phần. Phần cuối giữ nguyên dấu cách, nên ghi chú `Phở bò` không bị cắt đôi. Gõ thiếu thì mảng ngắn hơn 4 ô, nên phải kiểm tra trước khi đọc `parts[3]`.
- `Category.valueOf("FOOD")` đổi chữ thành giá trị enum, không có thì ném `IllegalArgumentException`.
- Dấu `|` trong `catch` nghĩa là bắt một trong hai kiểu. Số tiền không phải số, hoặc không lớn hơn 0, cũng rơi vào đây.
- `IO.readln()` trả về `null` khi hết dữ liệu vào.

Hàm `parse` chỉ ném lỗi. Nơi gọi quyết định báo cho người dùng ra sao, rồi vòng lặp đi tiếp.

## Bước 5: ghép lại

Giờ bạn tự nối các mảnh: `add` thì thêm vào sổ, `list` in theo ngày, `report` in tổng từng nhóm. Bản nộp nhận lệnh và in kết quả, không dùng file. Làm từng lệnh một, chạy lại sau mỗi lệnh.

## Bước 6: lưu ra file

Phần này chạy trên máy của bạn. Mỗi khoản thành một dòng, ghi chú đứng cuối. Nhờ `split(",", 4)`, ghi chú có dấu phẩy vẫn đọc lại đúng.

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
Hai phần thay đổi vì lý do khác nhau. Sau này thay màn hình gõ lệnh bằng web thì phần tính toán giữ nguyên.
::::

::::deep[Hai người cùng mở file này trên hai máy và cùng ghi thì sao?]
Người lưu sau ghi đè lên người lưu trước. File không có cách nào biết điều đó, và đây là lý do chặng sau dùng database.
::::

## Làm thêm

- Lệnh `delete 3` xoá khoản thứ ba trong danh sách.
- Lệnh `top 2026-12` in ba khoản lớn nhất của tháng.
- Đặt hạn mức cho từng nhóm và báo khi vượt.

Đừng bỏ dự án này đi. Ở chặng 3, dữ liệu của nó chuyển vào database (cơ sở dữ liệu). Ở chặng 4, nó thành một API: chương trình nhận yêu cầu của trình duyệt hay điện thoại qua mạng.
