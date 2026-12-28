---
title: Generics
goal: Write one class or method that works for many types and is still type-checked.
minutes: 13
---

You write a class `Box` to hold a note, so its field is a `String`. The next day you need a box for an amount, and you copy the class and change `String` to `Integer`. The day after, a box for a date. Three classes, identical line by line except for one word, and any bug you find has to be fixed in all three.

## A box that takes anything

Every class has `Object` as its ancestor, so a field of type `Object` can hold any object at all. Then a single `Box` is enough:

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

The weak spot is `(Integer)`. That is a cast: you promise the compiler that there is an `Integer` in the box, and it believes you. Only at run time does it turn out to be the string `"45000"`. If the line that puts it in and the line that takes it out are in two different files, this is tiresome to track down.

## Leave the type blank

A factory that makes crates does not have one model for books and another for bowls. It makes one, with an empty label, and the buyer fills it in. Java has exactly that, called generics:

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

The `T` in `class Box<T>` is the empty label. Inside the class you use it like any other type. Writing `Box<Integer>` fills in the label, and from then on `get()` returns an `Integer` without a cast. `T` is just the customary name, from the word "type".

A single method can have its own label, like `last`. In `<T> T last(List<T> items)`, the leading `<T>` announces that this method has a blank, and the `T` after it is the return type.

The `List<Expense>` you have been using is a crate with its label filled in. Put the wrong thing in and you hear about it at compile time:

```java fails
void main() {
    List<Integer> amounts = new ArrayList<>();
    amounts.add("45000");
}
```

```output
error: incompatible types: String cannot be converted to Integer
```

It is the same mistake as in the first example, except that it shows up before anyone has run the program. Convert the data to the right type and it is gone: `amounts.add(Integer.parseInt("45000"))`.

## The label comes off before the program runs

The compiler is the one who reads the label. By the time the program runs, it is gone:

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

`getClass()` asks an object which class it belongs to, and both boxes answer `Box`. After checking every use, the compiler erases `T`, puts `Object` in its place, and inserts the cast where you call `get()`. This is called type erasure. Underneath, it is still the `Object` box from the beginning. The promise is now written by the compiler, after it has checked everything that goes in.

That seems roundabout, and there is a reason. Generics only arrived in Java 5, and code written before that had to keep working next to new code.

It also leaves a limit that you will run into:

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

`T` is replaced by `Object`, and an `int` is a primitive type, not an object. Use `Integer` for `int` and `Long` for `long`.

The same regard for old code is why `List amounts = new ArrayList();`, with no label, still compiles. Java then stops checking, and you are back with the box that takes anything. If you catch yourself leaving out the `< >`, fill it in.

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
