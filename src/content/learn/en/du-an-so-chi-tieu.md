---
title: "Project: expense tracker"
goal: Write a program that records expenses, reports by month and saves to a file.
minutes: 90
kind: project
---

You have met records, enums, lists, streams, exceptions and files, each in its own lesson. This project puts them together into a program you can really use every day.

## What you will build

A program that takes typed commands. Lines with `>` are what you type:

```text
> add 2026-12-03 TRANSPORT 90000 Petrol
Đã ghi: Petrol
> add 2026-12-01 FOOD 45000 Pho
Đã ghi: Pho
> list
01/12/2026 | FOOD | 45000 | Pho
03/12/2026 | TRANSPORT | 90000 | Petrol
> report 2026-12
FOOD: 45000
TRANSPORT: 90000
Tổng: 135000
```

The judged version prints its messages in Vietnamese: `Đã ghi` means "saved" and `Tổng` means "total". The exercise gives you the exact text to copy.

## Break it down

Each step is a program that runs. Later steps reuse the types from earlier ones:

1. Describe one expense and refuse a wrong amount.
2. Keep many expenses, sorted by date.
3. Add up each category for one month.
4. Understand a typed command, and say so when it is wrong.
5. Put it together and submit it to the judge.
6. Save to a file on your computer.

## Step 1: one expense

```java run
enum Category {
    FOOD, TRANSPORT, BOOKS, OTHER
}

record Expense(LocalDate date, Category category, long amount, String note) {
    Expense {
        if (amount <= 0) {
            throw new IllegalArgumentException("The amount must be above 0");
        }
    }
}

void main() {
    IO.println(new Expense(LocalDate.of(2026, 12, 1), Category.FOOD, 45000, "Pho"));
    try {
        new Expense(LocalDate.of(2026, 12, 1), Category.FOOD, 0, "Pho");
    } catch (IllegalArgumentException e) {
        IO.println("Error: " + e.getMessage());
    }
}
```

```output
Expense[date=2026-12-01, category=FOOD, amount=45000, note=Pho]
Error: The amount must be above 0
```

`Expense { … }` is the compact constructor you met in the Exceptions lesson. With the check here, nobody can create a 0 đồng expense, wherever they call it from.

## Step 2: the ledger

The list sits behind `private`; code outside can only add and read through two methods.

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
    ledger.add(new Expense(LocalDate.of(2026, 12, 3), Category.TRANSPORT, 90000, "Petrol"));
    ledger.add(new Expense(LocalDate.of(2026, 12, 1), Category.FOOD, 45000, "Pho"));
    for (Expense expense : ledger.byDate()) {
        IO.println(expense.date() + " " + expense.amount() + " " + expense.note());
    }
}
```

```output
2026-12-01 45000 Pho
2026-12-03 90000 Petrol
```

The original list keeps the order of entry. `byDate()` returns a new, sorted list. Two expenses on the same day keep their order of entry, because `sorted` does not swap equal elements.

To stay short, steps 2, 3 and 6 leave out the check on the amount. Keep it in your own program.

## Step 3: the monthly report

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
            new Expense(LocalDate.of(2026, 11, 30), Category.FOOD, 70000, "Bun cha"),
            new Expense(LocalDate.of(2026, 12, 1), Category.FOOD, 45000, "Pho"),
            new Expense(LocalDate.of(2026, 12, 3), Category.TRANSPORT, 90000, "Petrol"),
            new Expense(LocalDate.of(2026, 12, 5), Category.FOOD, 29000, "Coffee, sandwich"));
    YearMonth month = YearMonth.of(2026, 12);
    long total = 0;
    for (Category category : Category.values()) {
        long spent = totalOf(expenses, month, category);
        if (spent > 0) {
            IO.println(category + ": " + spent);
        }
        total = total + spent;
    }
    IO.println("Total: " + total);
}
```

```output
FOOD: 74000
TRANSPORT: 90000
Total: 164000
```

The expense from 30 November is not counted. Looping over `Category.values()` gives the report the same order every time. A `HashMap` promises no order.

## Step 4: understand a command

Users can type anything, so this is where bad data gets in.

```java run stdin="add 2026-12-01 FOOD 45000 Pho\nadd 2026-02-30 FOOD 50000 Bun cha\nadd 2026-12-03 FOD 50000 Bun cha\nadd 2026-12-04 FOOD 50000\nexit"
enum Category {
    FOOD, TRANSPORT, BOOKS, OTHER
}

record Expense(LocalDate date, Category category, long amount, String note) {
    Expense {
        if (amount <= 0) {
            throw new IllegalArgumentException("The amount must be above 0");
        }
    }
}

Expense parse(String text) {
    String[] parts = text.split(" ", 4);
    if (parts.length < 4) {
        throw new IllegalArgumentException("Need a date, category, amount and note");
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
                IO.println("Saved: " + expense.note());
            } catch (DateTimeParseException | IllegalArgumentException e) {
                IO.println("Could not save: " + e.getMessage());
            }
        }
        line = IO.readln();
    }
}
```

```output
Saved: Pho
Could not save: Text '2026-02-30' could not be parsed: Invalid date 'FEBRUARY 30'
Could not save: No enum constant Main.Category.FOD
Could not save: Need a date, category, amount and note
```

- `line.startsWith("add ")` asks whether the line begins with `add `. `substring(4)` takes everything from the fifth character on.
- `split(" ", 4)` cuts into **at most** 4 parts. The last part keeps its spaces, so a note like `Iced coffee` stays whole. If something is missing, the array has fewer than 4 slots, so check before you read `parts[3]`.
- `Category.valueOf("FOOD")` turns text into the enum value, and throws `IllegalArgumentException` if there is none.
- The `|` in `catch` means either of the two types. An amount that is not a number, or not above 0, ends up here too.
- `IO.readln()` returns `null` when the input has ended.

`parse` only throws. The caller decides what to tell the user, and the loop goes on.

## Step 5: put it together

Now you connect the pieces: `add` puts an expense in the ledger, `list` prints by date, `report` prints the total of each category. The version you submit reads commands and prints results, without files. Do one command at a time and run again after each.

## Step 6: save to a file

This part runs on your computer. Each expense becomes one line, with the note last. Thanks to `split(",", 4)`, a note with a comma in it still reads back correctly.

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
    Path file = Files.createTempFile("expenses", ".csv");
    save(file, List.of(new Expense(LocalDate.of(2026, 12, 5), Category.FOOD, 29000, "Coffee, sandwich")));
    List<Expense> loaded = load(file);
    IO.println("Expenses read back: " + loaded.size());
    IO.println(loaded.get(0).note());
    Files.delete(file);
}
```

```output
Expenses read back: 1
Coffee, sandwich
```

`Files.write` writes a list, one element per line. Copy your program from step 5 to your computer, then connect the two:

1. Put the four methods `toLine`, `fromLine`, `save` and `load` next to `main`.
2. In `Ledger`, add the field `private final Path file = Path.of("expenses.csv");` and the method `void open() throws IOException { expenses.addAll(load(file)); }`. `addAll` adds every element of a list.
3. In the `add` method of `Ledger`, right after adding the expense, call `save(file, expenses);`. If you wait until exit, closing the window loses what you just entered.
4. In `main`, call `ledger.open();` right after creating the ledger. Change the `while` condition as in step 4, so that typing `exit` ends the program.
5. Add `throws IOException` to `add` in `Ledger` and to `main`.

## Check yourself

The program on your computer is right when:

- You add three expenses, close it, open it again, and `list` still shows all three.
- An `add` with a wrong date or category gives a message and the program does not stop.
- The report for a month with no expenses prints `Tổng: 0`.

::::deep[Why check the amount in `Expense` and not in `parse`?]
Expenses are created elsewhere too, such as when the file is read. Inside the record, every path has to pass the same check.
::::

::::deep[Why keep `Ledger` apart from reading commands and printing?]
The two parts change for different reasons. If you later replace the typed commands with a web page, the calculations stay as they are.
::::

::::deep[What if two people open this file on two computers and both save?]
Whoever saves last overwrites the other. A file has no way of knowing, and that is why the next stage uses a database.
::::

## Go further

- A command `delete 3` that removes the third expense in the list.
- A command `top 2026-12` that prints the three largest expenses of the month.
- A limit per category, with a warning when you go over it.

Do not throw this project away. In stage 3 its data moves into a database. In stage 4 it becomes an API: a program that answers requests from a browser or a phone over the network.
