---
title: List
goal: Keep a sequence that grows by itself, and know what is fast and what is slow.
minutes: 16
---

An array makes you fix the number of slots up front, but at the start of the month you do not know how many expenses you will have. With 100 slots, expense number 101 has nowhere to go. With 10,000 most sit empty.

## ArrayList grows as you add elements

**A `List` gets longer each time you call `add`. Until you have a reason to pick another class, use `ArrayList`.**

```java run
record Expense(String note, int amount) {}

void main() {
    List<Expense> expenses = new ArrayList<>();
    expenses.add(new Expense("Pho", 45000));
    expenses.add(new Expense("Parking", 5000));
    expenses.add(new Expense("Coffee", 29000));
    expenses.remove(1);

    IO.println("Expenses: " + expenses.size());
    IO.println("First: " + expenses.get(0).note());
    for (Expense expense : expenses) {
        IO.println(expense.note() + ": " + expense.amount());
    }
}
```

```output
Expenses: 2
First: Pho
Pho: 45000
Coffee: 29000
```

| Call | What it does |
| --- | --- |
| `get(0)` | Reads the first element, counting from 0 like an array |
| `remove(1)` | Takes out the expense at position 1, and the one behind it moves up |
| `size()` | Says how many elements there are now |

- A `List<Expense>` holds only expenses; putting in anything else does not compile.
- `List` is an interface, so it only declares which methods exist. `ArrayList` is the class with the actual code.
- A list holds only objects, so a list of numbers is a `List<Integer>`. An `Integer` is an object wrapped around an `int`, and Java converts between the two for you.

A file that starts straight from `void main()` has these imported automatically. In a project, with a `public class` around the code, write this at the top of the file:

```java
import java.util.ArrayList;
import java.util.List;
```

## List.of creates a list you cannot change

**`List.of(…)` is a quick way to make a list when you know all its elements, but you cannot add to it or remove from it.**

```java fails
void main() {
    List<String> categories = List.of("food", "transport");
    categories.add("fun");
}
```

```output
java.lang.UnsupportedOperationException
```

The code compiles, because the interface `List` does declare an `add` method. The exception comes only at run time. If you need to add or remove, copy it into a new list: `new ArrayList<>(List.of("food", "transport"))`.

## Removing elements while looping over a List fails

**Do not remove elements from a list while `for` is looping over it. Build a new list of the ones you want to keep.**

This code removes the expense with an empty name when it gets there:

```java fails
void main() {
    List<String> notes = new ArrayList<>();
    notes.add("Pho");
    notes.add("");
    notes.add("Petrol");
    notes.add("Books");
    for (String note : notes) {
        if (note.equals("")) {
            notes.remove(note);
        }
    }
}
```

```output
java.util.ConcurrentModificationException
```

1. When you remove an element, the ones behind it move up one position, so the reading position is no longer right.
2. When the loop fetches the next element, it sees that the count of additions and removals has changed and throws the exception.

Java does not detect every case, so do not rely on this exception to find the mistake.

## ArrayList stores its elements in an array

**When the array inside is full, `ArrayList` creates a bigger one and copies all the elements over.**

`NumberBag` does the same in a simplified form. Watch the third `add`, where `slots` switches to an array with a different `#`:

```java trace
class NumberBag {
    int[] slots = new int[2];
    int size = 0;

    void add(int value) {
        if (size == slots.length) {
            int[] bigger = new int[slots.length * 2];
            for (int i = 0; i < size; i++) {
                bigger[i] = slots[i];
            }
            slots = bigger;
        }
        slots[size] = value;
        size++;
    }
}

void main() {
    NumberBag bag = new NumberBag();
    bag.add(45000);
    bag.add(15000);
    bag.add(30000);
    IO.println(bag.size + " expenses, " + bag.slots.length + " slots");
}
```

```output
3 expenses, 4 slots
```

The `ArrayList` in JDK 25 does the same, except that the new array is about one and a half times the size of the old one instead of twice.

| Call | Speed | Why |
| --- | --- | --- |
| `get(i)` | Always fast | The slots are side by side and equally wide, so the place to read is calculated at once |
| `add(x)` at the end | Usually fast | The whole array is copied only when it is full |
| `add(0, x)` at the front | Slow | Every element shifts one slot to the right: 100,000 expenses, 100,000 moves |

## Your turn

Pick out the expenses at or above a given amount. Create a new list and leave the original alone.

## Check yourself

::::deep[Why do people declare `List<Expense> x = new ArrayList<>()` rather than `ArrayList<Expense> x`?]
The code that follows only needs what a `List` can do. If you switch to another kind of list later, only the line with `new` changes.
::::

::::deep[A list has 3 elements. What does `get(3)` do?]
Java throws `IndexOutOfBoundsException`. Positions count from 0, so the last element is at `size() - 1`, which is 2.
::::

::::deep[Why does `ArrayList` not add just one slot each time it is full?]
Then every single `add` would copy the whole array again. Growing in proportion means most adds only write into an empty slot.
::::

## When an interviewer asks

:::interview[Why is ArrayList fast at reading by position but slow at inserting at the front?]{level=junior}
**Because it is an array inside: any position can be computed directly, but inserting at the front shifts every element after it.**

`get(i)` takes the same time for 10 elements or a million, written O(1). Inserting at the front takes time that grows with the number of elements, written O(n). Adding at the end is usually O(1), with an occasional copy into a bigger array.
:::
