---
title: List
goal: Keep a sequence that grows by itself, and know what is fast and what is slow.
minutes: 16
---

An array makes you fix the number of slots when you create it. Nobody knows how many expenses this month will bring. Create 100 slots and expense number 101 has nowhere to go.

## In plain words

A **list** keeps elements in order and gets longer as you add to it. `List` is an interface: it says what a list can do. **`ArrayList`** is a class that does the work, and it is the one used most.

Picture a bookshelf. While there is an empty slot, you put the next book there. When it is full, you buy a bigger shelf and move every book over. `ArrayList` does exactly that with the array inside it.

## Try it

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

| Code | Meaning |
| --- | --- |
| `List<Expense>` | A list that holds only `Expense`. Anything else does not compile. |
| `new ArrayList<>()` | Creates an empty list. The `<>` stays empty because Java takes the type from the left side. |
| `add(x)` | Add at the end |
| `get(i)` | Read the element at position `i`, counting from 0 like an array |
| `remove(i)` | Take out the element at position `i`; the ones after it move up |
| `size()` | How many elements there are now |

A list holds only objects, so a list of numbers is written `List<Integer>`. An `Integer` is an object wrapped around an `int`. Java wraps and unwraps it for you.

`List` and `ArrayList` live in the package `java.util`. A file that starts straight from `void main()` gets the basic packages imported automatically, so the lessons leave this out. In a file with a `public class` around the code, you write these at the top yourself:

```java
import java.util.ArrayList;
import java.util.List;
```

## Inside the machine

An array cannot grow. So how does `ArrayList` do it? Here is a miniature version that starts with 2 slots. Watch the third `add`: `slots` switches to an array with a different `#`.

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

The `ArrayList` in JDK 25 also copies into a bigger array when it runs out of room, about half as big again each time. From that you can work out what is fast and what is slow:

- **`get(i)` is fast, however long the list is.** The slots sit side by side and have the same width. Start address plus `i` times the width gives the place to read.
- **`add(x)` at the end is usually fast.** It writes into the next empty slot. Only now and then is the whole array copied.
- **`add(0, x)` at the front is slow.** Every element has to shift one slot to the right to make room. With 100,000 elements, that is 100,000 shifts.

## Common mistakes

**Removing elements while looping over the list.**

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

`remove(note)` takes out the element equal to `note`. The `for`, meanwhile, keeps its reading position and remembers how many times the list has been added to or removed from. You remove one, the rest move up, and the position is no longer right. When it fetches the next element, it sees a different count and throws. Do not rely on this to find the mistake, because in some cases it goes unnoticed. The fix: create a new list and `add` the elements you want to keep.

**Adding to a list that cannot change.** `List.of(…)` is a quick way to make a fixed list:

```java fails
void main() {
    List<String> categories = List.of("food", "transport");
    categories.add("fun");
}
```

```output
java.lang.UnsupportedOperationException
```

If you need to change it, copy it into a new list: `new ArrayList<>(List.of("food", "transport"))`.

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
