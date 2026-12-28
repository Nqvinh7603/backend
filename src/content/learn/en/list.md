---
title: List
goal: Keep a sequence that grows by itself, and know what is fast and what is slow.
minutes: 16
---

An array makes you fix the number of slots up front. But at the start of the month you do not know how many expenses you will have. With 100 slots, expense number 101 has nowhere to go. With 10,000 most of them sit empty, and you still have to remember which slot you had got to.

## ArrayList grows as you add elements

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

`expenses` is a `List`. It gets one element longer each time you call `add`. `get(0)` reads the first element, counting from 0 like an array. `remove(1)` takes out the parking fee at position 1, and the coffee behind it moves up to position 1. `size()` says how many elements there are now.

The `Expense` in `List<Expense>` means this list holds only expenses, and putting in anything else does not compile. On the right the `<>` stays empty because Java takes the type from the left side.

`List` is an interface, so it only declares which methods a list has. The class that contains the actual code of those methods is `ArrayList`. A few other classes are `List`s too, but `ArrayList` is the one used most, and a good default until you have a reason to pick another.

A list holds only objects, so a list of numbers is written `List<Integer>`. An `Integer` is an object wrapped around an `int`, and Java converts between the two for you.

Both names live in the package `java.util`. A file that starts straight from `void main()` has it imported automatically, which is why you do not see it here. In a project, with a `public class` around the code, you write this at the top of the file:

```java
import java.util.ArrayList;
import java.util.List;
```

## List.of creates a list you cannot change

When you know all the elements beforehand, `List.of(…)` is much quicker to write. The list it makes cannot be changed, though:

```java fails
void main() {
    List<String> categories = List.of("food", "transport");
    categories.add("fun");
}
```

```output
java.lang.UnsupportedOperationException
```

The code compiles, because the interface `List` does declare an `add` method. Only at run time does the list made by `List.of` throw an exception. If you need to add or remove, copy it into a new list: `new ArrayList<>(List.of("food", "transport"))`.

## Removing elements while looping over a List fails

One expense in the tracker has an empty name. The obvious idea is to loop over the list with `for` and remove that expense when you reach it, but this fails:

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

The `for` loop remembers where it is reading and how many times the list has been added to or removed from. When you remove an element, the ones behind it move up one position, so the reading position is no longer right. When the loop fetches the next element, it sees that the count has changed and throws `ConcurrentModificationException`.

Java does not detect every case, so do not rely on this exception to find the mistake. The safe way is to create a new list and `add` each element you want to keep.

## ArrayList stores its elements in an array

Arrays cannot grow, so when the array inside is full, `ArrayList` creates a bigger one and copies all the elements over. The class `NumberBag` below does the same in a simplified form, starting with 2 slots. Watch the third `add`, where `slots` switches to an array with a different `#`.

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

The `ArrayList` in JDK 25 does the same, except that each time it runs out of room, the new array is about one and a half times the size of the old one instead of twice.

Once you know there is an array inside, you can guess what is fast. `get(i)` always is: the slots sit side by side and have the same width, so multiplying `i` by that width gives the place to read. `add(x)` at the end is usually fast too, and only copies the whole array when it is full. But `add(0, x)`, at the front, has to shift every element one slot to the right. In a list of 100,000 expenses, that is 100,000 moves for one new entry.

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
