---
title: List
goal: Keep a sequence that grows by itself, and know what is fast and what is slow.
minutes: 16
---

An array makes you fix the number of slots up front. But who knows on the first of the month how many times they will spend money? With 100 slots, expense number 101 has nowhere to go. With 10,000 most of them sit empty, and you still have to remember which slot you had got to.

## A list that grows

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

`expenses` is a `List`. It gets longer every time you `add` something. `get(0)` reads the first element, counting from 0 like an array. `remove(1)` takes out the parking fee at position 1, and the coffee behind it moves up into its place. `size()` says how many elements there are now.

The `Expense` in `List<Expense>` means this list holds only expenses, and putting in anything else does not compile. On the right the `<>` stays empty because Java takes the type from the left side.

`List` is an interface, so it only names what a list can do. The class that does the work is `ArrayList`. A few other classes are `List`s too, but `ArrayList` is the one used most, and a good default until you have a reason to pick another.

A list holds only objects, so a list of numbers is written `List<Integer>`. An `Integer` is an object wrapped around an `int`, and Java wraps and unwraps it for you.

Both names live in the package `java.util`. A file that starts straight from `void main()` has it imported automatically, which is why you do not see it here. In a project, with a `public class` around the code, you write this at the top of the file:

```java
import java.util.ArrayList;
import java.util.List;
```

## A list set in stone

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

The code compiles, because `List` does promise an `add` method. The refusal comes at run time. If you need to add or remove, copy it into a new list: `new ArrayList<>(List.of("food", "transport"))`.

## Removing while reading

One expense in the tracker has an empty name. You loop over the list and remove it when you see it, which sounds reasonable:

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

The `for` loop remembers where it is reading and how many times the list has been added to or removed from. You take one element out, the ones behind it move up, and the reading position is no longer right. When it fetches the next element, it sees a different count and throws.

It does not notice every time, so do not count on this message to find the mistake. The safe way is to create a new list and `add` each element you want to keep.

## Still an array inside

Arrays cannot grow, so how does `ArrayList` manage? The way you would with a full bookshelf: buy a bigger one and move all the books over. Here is a miniature version that starts with 2 slots. Watch the third `add`, where `slots` switches to an array with a different `#`.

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

The `ArrayList` in JDK 25 does the same, except that it grows by about half each time it runs out of room.

Once you know there is an array inside, you can guess what is fast. `get(i)` always is: the slots sit side by side and have the same width, so multiplying `i` by that width gives the place to read. `add(x)` at the end is usually fast too, with an occasional copy of the whole array. But `add(0, x)`, at the front, has to shift every element one slot to the right. In a list of 100,000 expenses, that is 100,000 moves for one new entry.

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
