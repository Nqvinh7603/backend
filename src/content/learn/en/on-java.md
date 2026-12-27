---
title: Reviewing Java by its main ideas
goal: Answer eight common Java questions from four ideas you have already worked with.
minutes: 30
---

A list of "100 Java questions" looks like 100 things to memorise. In fact, many of them are one idea asked in different ways. Hold on to the idea and you can work out an answer you have never seen.

## In plain words

Reviewing here means **connecting** what you already know, not learning more.

For each question below: read it, cover the answer, say yours aloud, then compare. If you get stuck, open the lesson linked at the end.

## Try it

This program asks four interview questions at once. Write down the four lines you expect before you look at the output.

```java run
import java.util.HashMap;
import java.util.Map;

public class Main {
    record Category(String name) {}

    static void change(Category category) {
        category = new Category("transport");
    }

    public static void main(String[] args) {
        Category first = new Category("food");
        Category second = new Category("food");
        change(first);
        System.out.println(first.name());
        System.out.println(first == second);
        System.out.println(first.equals(second));

        Map<Category, Integer> totals = new HashMap<>();
        totals.put(first, 45000);
        System.out.println(totals.get(second));
    }
}
```

```output
food
false
true
45000
```

Line 1: the method only reassigned its own copy. Line 2: two `new`s, so two objects. Line 3: a `record` compares contents. Line 4: the two keys are equal, so the map finds the value.

## Inside the machine

### Idea 1: a variable holds a value or an address

**Is Java pass-by-value or pass-by-reference?** Always by value: a method gets a copy of what is in the variable. For an object that is its address, so the method can change the object but not the caller's variable. ([References and null](https://steelreed.com/en/learn/tham-chieu-va-null/))

**How does `==` differ from `equals`?** For objects, `==` asks whether two variables hold the same address. `equals` asks whether the contents are equal, in the way the class defines it. ([Strings](https://steelreed.com/en/learn/chuoi/))

**Why is it good that a `String` cannot change?** Many variables can hold the address of one string and nobody can spoil it for the others. It also works well as a map key: its contents stay the same, so the key never gets lost. ([Strings](https://steelreed.com/en/learn/chuoi/))

### Idea 2: to search by contents, define "equal"

**How does a `HashMap` find a key?** It uses `hashCode` to choose a bucket, then `equals` to recognise the right key inside it. ([Maps and sets](https://steelreed.com/en/learn/map-va-set/))

**Why must `hashCode` go with `equals`?** If two equal keys have different hash codes, the map usually looks in the wrong bucket and misses what you just put in. A `record` gives you both, which makes it a good key. ([Records and enums](https://steelreed.com/en/learn/record-va-enum/))

### Idea 3: the caller only needs the promise

**How does an interface differ from an abstract class?** An interface says what an object can do, and one class can implement many. An abstract class lets its subclasses share fields and code, but a class has only one parent. ([Interfaces](https://steelreed.com/en/learn/interface-va-da-hinh/), [Inheritance](https://steelreed.com/en/learn/ke-thua/))

**When do you use a `List`, a `Set` or a `Map`?** A `List` when order matters and duplicates are fine. A `Set` when duplicates are not. A `Map` when you look things up by a key. ([Lists](https://steelreed.com/en/learn/list/))

### Idea 4: outside trouble is not the same as a wrong call

**How do checked and unchecked exceptions differ?** With a checked exception, such as `IOException` when reading a file, the compiler makes you handle it or declare `throws`. An unchecked one usually means the code called something wrongly, like using a `null` variable, so the cure is to fix the code. ([Exceptions](https://steelreed.com/en/learn/exception/))

## Common mistakes

**Giving a definition and going silent.** Add one sentence that starts "in my project…" and people know you have met it for real.

**Claiming too much.** "`HashMap` is always O(1)" is wrong. "On average" is right: when many keys land in one bucket, it slows down.

## Your turn

1. Cover the answers and say all eight, one minute each at most.
2. Mark the ones that did not come out smoothly. Open the lesson and reread "Inside the machine".
3. Add an "in my project" line to each question.
4. Do more in [Java Core](https://steelreed.com/en/interview/java-core/), [Collections](https://steelreed.com/en/interview/collections-dsa/) and [OOP](https://steelreed.com/en/interview/oop-design/). For every new question, write down which idea it belongs to.

You are done when you can say all eight again the next day without looking.

## Check yourself

::::deep[Turn `record Category` into an ordinary class with the same field, constructor and `name()` method. Which lines of the output change?]
Line 3 becomes `false` and line 4 becomes `null`. The class has no `equals` and `hashCode` of its own, so Java compares the objects themselves.
::::

::::deep[Can the contents of a field `final List<String> tags` be changed?]
Yes. `final` only forbids reassigning the variable, so the address stays the same. You can still call `add` on the object at that address.
::::

::::deep[Why declare `List<Expense> expenses` instead of `ArrayList<Expense> expenses`?]
The code that uses it needs only what `List` promises. If you change the class later, you edit only the place with `new`.
::::

## When an interviewer asks

:::interview[What do you use as a key in a HashMap, and why?]{level=junior}
**A type that cannot change and compares by contents, such as `String`, an enum, or a `record` made only of such types.**

The map files a key under the `hashCode` it had when it was put in. If the contents change later, the map looks in another bucket and no longer finds it. This is ideas 1 and 2 joined together.
:::
