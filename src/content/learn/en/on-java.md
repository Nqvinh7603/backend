---
title: Reviewing Java by its main ideas
goal: Answer eight common Java questions from four ideas you have already worked with.
minutes: 30
---

Open a list of "100 Java questions" and your heart sinks. Read it closely, though, and many of them are one idea asked in different ways. You have already worked with those ideas; this lesson only connects them.

When you meet a question in quotation marks, stop, say your own answer aloud, then read on. If you get stuck, open the lesson linked at the end of the paragraph.

## Guess four lines

Write down the four lines you think this program prints:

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

`change` only reassigned its own copy, so the first line is still "ăn uống" (food and drink). There are two `new`s, so two objects, and `==` gives `false`. A `record` compares contents, so `equals` gives `true`. And because the two keys are equal, the map finds 45,000 with a key you never put in.

The first five questions all come back to these lines.

## Addresses and contents

"Is Java pass-by-value or pass-by-reference?" Always by value. A method gets a copy of what is in the variable, and for an object that is its address. So the method can change the object but not the caller's variable. ([References and null](https://steelreed.com/en/learn/tham-chieu-va-null/))

"How does `==` differ from `equals`?" For objects, `==` asks whether two variables hold the same address, while `equals` asks whether the contents are equal, in the way the class defines it. ([Strings](https://steelreed.com/en/learn/chuoi/))

"How does a `HashMap` find a key?" It uses `hashCode` to choose a bucket, then `equals` to recognise the right key inside it. On average that is very fast, but do not say "always O(1)": when many keys land in one bucket, it slows down. ([Maps and sets](https://steelreed.com/en/learn/map-va-set/))

"Why must `hashCode` go with `equals`?" If two equal keys have different hash codes, the map usually looks in the wrong bucket and misses what you just put in. A `record` gives you both. ([Records and enums](https://steelreed.com/en/learn/record-va-enum/))

"Why is it good that a `String` cannot change?" Many variables can hold the address of one string and nobody can spoil it for the others. It also makes a good key: the contents stay the same, so the key never ends up in the wrong bucket. ([Strings](https://steelreed.com/en/learn/chuoi/))

## Promises

The other three questions are about what the caller has been promised.

"How does an interface differ from an abstract class?" An interface says what an object can do, and one class can implement many. An abstract class lets its subclasses share fields and code, but a class has only one parent. ([Interfaces](https://steelreed.com/en/learn/interface-va-da-hinh/), [Inheritance](https://steelreed.com/en/learn/ke-thua/))

"When do you use a `List`, a `Set` or a `Map`?" Look at which promise the calling code needs. Order, with duplicates allowed, is a `List`. No duplicates is a `Set`. Looking things up by a key is a `Map`. ([Lists](https://steelreed.com/en/learn/list/))

"How do checked and unchecked exceptions differ?" A checked exception is about something outside that may fail, such as `IOException` when reading a file, and the compiler makes you handle it or declare `throws`. An unchecked one usually means the code called something wrongly, like using a `null` variable, so the cure is to fix the code. ([Exceptions](https://steelreed.com/en/learn/exception/))

Giving the definition and then going silent wastes a chance. Add one sentence that starts "in my project…" and people know you have met it for real.

## Your turn

1. Read only the eight questions in quotation marks and answer them aloud, one minute each at most.
2. If one does not come out smoothly, open its lesson, reread it, and say it again.
3. Add an "in my project" line to each question.
4. Do more in [Java Core](https://steelreed.com/en/interview/java-core/), [Collections](https://steelreed.com/en/interview/collections-dsa/) and [OOP](https://steelreed.com/en/interview/oop-design/). For every new question, try to connect it to one from this lesson.

When you can say all eight again the next day without looking, move on.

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

The map files a key under the `hashCode` it had when it was put in. If the contents change later, the map looks in another bucket and no longer finds it. A `record` is handy because it writes both `equals` and `hashCode` for you.
:::
