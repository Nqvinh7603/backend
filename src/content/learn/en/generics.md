---
title: Generics
goal: Write one class or method that works for many types and is still type-checked.
minutes: 13
---

You write a `Box` class that holds a note, a `String`. The next day you need a box for an amount, then one for a date. Three identical classes, apart from the one word that names the type.

## In plain words

**Generics** let you leave a type blank when you write a class or a method, and fill it in when you use it.

Think of a crate with an empty label. The factory makes one model. The buyer writes "books" or "bowls" on the label, and from then on anything that does not match is refused. `List<String>` is exactly that: a crate with its label filled in.

## Try it

First, try it without generics. Every class extends `Object`, so a variable of type `Object` can hold any object:

```java fails
class Box {
    Object value;
}

void main() {
    Box amount = new Box();
    amount.value = "45000";
    Integer number = (Integer) amount.value;
    IO.println(number + 5000);
}
```

```output
java.lang.ClassCastException: class java.lang.String cannot be cast to class java.lang.Integer
```

`(Integer)` is a **cast**: you promise the compiler that there is an `Integer` inside. The promise was wrong, and it only shows when the program runs. Now the same thing with generics:

```java run
class Box<T> {
    private T value;

    void put(T newValue) {
        value = newValue;
    }

    T get() {
        return value;
    }
}

<T> T last(List<T> items) {
    return items.get(items.size() - 1);
}

void main() {
    Box<String> note = new Box<>();
    note.put("Pho");
    Box<Integer> amount = new Box<>();
    amount.put(45000);

    int total = amount.get() + 5000;
    IO.println(note.get() + ": " + total);
    IO.println(last(List.of("Pho", "Petrol", "Books")));
}
```

```output
Pho: 50000
Books
```

- `class Box<T>`: `T` is a blank for a type. Inside the class you use `T` like any other type.
- `Box<Integer>`: the blank is filled with `Integer`. `get()` now returns an `Integer`, no cast needed.
- `new Box<>()`: the `<>` stays empty because Java works it out from the left side.
- `<T> T last(…)`: a method can have a blank of its own. The first `<T>` declares the blank, the `T` after it is the return type.

`T` is only a customary name, short for "type".

## Inside the machine

Generics are the **compiler's** business. It does three things:

1. It checks that every use of `Box<Integer>` has the right type.
2. It erases `T` in the class and puts `Object` in its place.
3. It inserts the cast for you where you call `get()`.

This is called **type erasure**. At run time there is one `Box` class, and a box does not know what its label said:

```java trace
class Box<T> {
    T value;
}

void main() {
    Box<String> note = new Box<>();
    note.value = "Pho";
    Box<Integer> amount = new Box<>();
    amount.value = 45000;
    IO.println(note.getClass() == amount.getClass());
}
```

```output
true
```

`getClass()` asks an object which class it belongs to. Both boxes answer `Box`.

So the cast from the first example is still there. The difference is that the compiler writes it, after checking everything you put in. Generics arrived in Java 5. Doing it this way let code written before then keep working alongside new code.

## Common mistakes

**Putting the wrong type in the box.** You want this error, because it appears before the program runs:

```java fails
void main() {
    List<Integer> amounts = new ArrayList<>();
    amounts.add("45000");
}
```

```output
error: incompatible types: String cannot be converted to Integer
```

Fix it by converting the data to the right type: `amounts.add(Integer.parseInt("45000"))`.

**Filling the blank with a primitive type.** A primitive type is one whose variable holds the value itself, such as `int`, `long`, `double` or `boolean`.

```java fails
void main() {
    List<int> amounts = new ArrayList<>();
}
```

```output
error: unexpected type
required: reference
found:    int
```

`T` is replaced by `Object`, and an `int` is not an object. Use `Integer` for `int` and `Long` for `long`.

**Leaving the type out.** `List amounts = new ArrayList();` still compiles, but Java no longer checks what you put in. You are back at the first example. Always write the type inside `< >`.

## Your turn

You get a class that can only remember notes. Turn it into one that works for both notes and amounts, without copying it into a second class.

## Check yourself

::::deep[Why is an error at compile time better than one at run time?]
You see it while you are still writing. A run-time error appears only when somebody reaches that branch, possibly a customer, months later.
::::

::::deep[Are `Box<String>` and `Box<Integer>` two different classes?]
No. At run time there is one class, `Box`. The two spellings differ only in the eyes of the compiler.
::::

::::deep[In `<T> T last(List<T> items)`, why is the leading `<T>` needed?]
It says that `T` is a blank belonging to this method. Without it, Java looks for a class called `T` and reports `cannot find symbol`.
::::

## When an interviewer asks

:::interview[What are generics for?]{level=junior}
**They let you write code shared by many types while the compiler still checks those types.**

Without them you use `Object` and cast by hand, and a mistake only shows at run time. After checking, the compiler erases the type parameter, so `List<String>` and `List<Integer>` are the same class at run time. That is also why there is no `List<int>`.
:::
