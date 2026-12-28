---
title: "Project: expense tracker"
goal: Write a program that records expenses, reports by month and saves to a file.
minutes: 90
kind: project
---

In this stage you have written many pieces of the expense tracker, each in its own lesson: records in one, streams in another, files in a third. This project joins them into a complete program that you can open tonight to write down what lunch cost.

## The add, list and report commands of the expense tracker

`add` records an expense, `list` prints the expenses by date, and `report` prints the total of each category in one month. Lines with `>` are what you type, the rest is the program answering:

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

## Split the expense tracker into six steps

Run each step when you finish it. Later steps reuse the types from earlier ones:

1. Describe one expense and refuse a wrong amount.
2. Keep many expenses, sorted by date.
3. Add up each category for one month.
4. Read a typed command, and report an error when it is wrong.
5. Put it together and submit it to the judge (the system that grades submissions automatically).
6. Save to a file on your computer.

## Step 1: create the Expense record and check the amount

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

`Expense { … }` is the compact constructor from the lesson on exceptions, and it runs every time an expense is created. With the check here, a 0 đồng expense cannot be created, whether the data comes from the keyboard or from a file.

## Step 2: keep the expenses in a Ledger class

The class `Ledger` (a book of accounts) keeps the list of expenses in a `private` field. Outside code that wants to add or view expenses has to call its two methods, `add` and `byDate`.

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

The petrol was entered first and printed second, because `byDate()` returns a new list sorted by date. The original list keeps the order of entry. Two expenses on the same day keep that order too.

To keep the code here short, steps 2, 3 and 6 leave out the check on the amount. Keep it in your own program.

## Step 3: total each category for a month with streams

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

The expense from 30 November is not counted in the December report. `Category.values()` returns the categories in the order they are declared, so every report uses the same order. With a `HashMap`, the order would not be guaranteed.

## Step 4: read the add command and report typing errors

The program below tries four `add` commands. The last three are wrong in three ways: a date that does not exist, a misspelled category, a missing last part.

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

In `main`, `startsWith("add ")` checks whether the line begins with `add `, and `substring(4)` takes everything from the fifth character on and passes it to `parse`.

`split(" ", 4)` cuts into at most 4 parts. Because of that 4, the last part keeps its spaces and a note like `Iced coffee` stays whole. If something is missing, the array has fewer than 4 elements, so check its length before you read `parts[3]`. `Category.valueOf("FOOD")` turns text into the enum value, and throws `IllegalArgumentException` when there is no such name.

`parse` only throws and prints nothing. `main` is the one that tells the user, and then lets the loop go on. The `|` in `catch` means either of the two types, and an amount that is not a number, or not above 0, is caught here too.

The check `line != null` is there because `IO.readln()` returns `null` when the input has ended.

## Step 5: combine the add, list and report commands

In this step you combine the parts yourself into the commands `add`, `list` and `report`. Finish one command and run it before you start the next. The version you submit to the judge only reads commands and prints results, with no files yet.

## Step 6: save the expenses to a CSV file

Do this step on your own computer. Each expense becomes one line, with its parts separated by commas. A file like this is called CSV. The note comes last, so `split(",", 4)` does not cut a note that contains a comma into several parts.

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

`Files.write` writes a list, one element per line. Copy your program from step 5 to your computer, then add the saving part as follows:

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
Expenses are created elsewhere too, such as when the file is read. With the check inside the record, an expense has to pass it wherever it is created.
::::

::::deep[Why keep `Ledger` apart from reading commands and printing?]
So that you can later replace the typed commands with a web page without changing the calculations.
::::

::::deep[What if two people open this file on two computers and both save?]
Whoever saves last overwrites the other. A file has no way of knowing, and that is why the next stage uses a database.
::::

## Extra features for the expense tracker

- A command `delete 3` that removes the third expense in the list.
- A command `top 2026-12` that prints the three largest expenses of the month.
- A limit per category, with a warning when you go over it.

Keep this project. In stage 3 its data moves into a database. In stage 5 it becomes an API: a program that answers requests from a browser or a phone over the network.
