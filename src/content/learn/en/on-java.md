---
title: Reviewing Java by its main ideas
goal: Answer eight common Java questions from four ideas you have already worked with.
minutes: 30
---

A list of "100 Java questions" looks very long, but many of them ask about the same idea in different ways. You met those ideas in earlier lessons; this one gathers them into eight common questions.

When you meet a question in quotation marks, stop, say your own answer aloud, then read on. If you get stuck, open the lesson linked at the end of the paragraph.

## A review program for ==, equals and HashMap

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

`change` receives a copy of the variable `first` and only reassigns that copy, so the first line is still "food". There are two `new`s, so two objects, and `==` gives `false`. A `record` compares contents, so `equals` gives `true`. Because the two keys are equal, the map finds 45,000 when you look up `second`, even though you put it in with `first`.

The first five questions are all related to this program.

## Questions on pass-by-value, equals, hashCode and String

"Is Java pass-by-value or pass-by-reference?" Always by value: a method gets a copy of the value in the variable. For an object, that value is the object's address. So the method can change what is inside the object, but it cannot make the caller's variable point to another object. ([References and null](https://steelreed.com/en/learn/tham-chieu-va-null/))

"How does `==` differ from `equals`?" For objects, `==` asks whether two variables hold the same address, while `equals` asks whether the contents are equal, in the way the class defines it. ([Strings](https://steelreed.com/en/learn/chuoi/))

"How does a `HashMap` find a key?" It uses `hashCode` to choose a bucket, then `equals` to find the right key inside it. On average this is O(1), meaning it does not slow down as entries are added. But do not say "always O(1)", because many keys landing in one bucket make the lookup slower. ([Maps and sets](https://steelreed.com/en/learn/map-va-set/))

"Why must `hashCode` go with `equals`?" If two equal keys have different hash codes, the map usually looks in the wrong bucket and misses what you just put in. A `record` gives you both. ([Records and enums](https://steelreed.com/en/learn/record-va-enum/))

"Why is it good that a `String` cannot change?" Many variables can point to one string without any risk that a change in one place breaks another. It also makes a good `HashMap` key: its contents never change, so its `hashCode` never changes and the map always looks in the right bucket. ([Strings](https://steelreed.com/en/learn/chuoi/))

## Questions on interfaces, collections and exceptions

The other three questions are about when to use which kind.

"How does an interface differ from an abstract class?" An interface says what an object can do, and one class can implement many. An abstract class lets its subclasses share fields and code, but a class can extend only one parent class. ([Interfaces](https://steelreed.com/en/learn/interface-va-da-hinh/), [Inheritance](https://steelreed.com/en/learn/ke-thua/))

"When do you use a `List`, a `Set` or a `Map`?" Choose by how you use the data. Use a `List` for an order with duplicates allowed, a `Set` when elements must not repeat, and a `Map` to look up values by key. ([Lists](https://steelreed.com/en/learn/list/))

"How do checked and unchecked exceptions differ?" A checked exception is usually for failures from outside the program, such as `IOException` when reading a file, and the compiler makes you handle it or declare `throws`. Unchecked exceptions are `RuntimeException` and its subclasses, and the compiler does not make you handle them. They usually mean the code is wrong, such as a `NullPointerException`, so you fix the code. ([Exceptions](https://steelreed.com/en/learn/exception/))

After giving the definition, add one sentence that starts "in my project…" so the interviewer knows you have really used it.

## Your turn

1. Read only the eight questions in quotation marks and answer them aloud, one minute each at most.
2. If one does not come out smoothly, open its lesson, reread it, and say it again.
3. Add an "in my project" line to each question.
4. Do more in [Java Core](https://steelreed.com/en/interview/java-core/), [Collections](https://steelreed.com/en/interview/collections-dsa/) and [OOP](https://steelreed.com/en/interview/oop-design/). For every new question, try to connect it to one from this lesson.

When you can say all eight again the next day without looking, move on.

## Check yourself

::::deep[Turn `record Category` into an ordinary class with the same field, constructor and `name()` method. Which lines of the output change?]
Line 3 becomes `false` and line 4 becomes `null`. The class has no `equals` and `hashCode` of its own, so Java treats two variables as equal only when they point to the same object.
::::

::::deep[Can the contents of a field `final List<String> tags` be changed?]
Yes. `final` only forbids reassigning the variable. You can still call `add` on the list it points to, unless the list itself is unmodifiable, like one from `List.of(...)`.
::::

::::deep[Why declare `List<Expense> expenses` instead of `ArrayList<Expense> expenses`?]
The code that uses it needs only the methods of the `List` interface. If you change the class later, you edit only the place with `new`.
::::

## When an interviewer asks

:::interview[What do you use as a key in a HashMap, and why?]{level=junior}
**A type that cannot change and compares by contents, such as `String`, an enum, or a `record` made only of such types.**

The map chooses a key's bucket from the `hashCode` it had when it was put in. If the contents change later, the map looks in another bucket and no longer finds it. A `record` is handy because it writes both `equals` and `hashCode` for you.
:::
