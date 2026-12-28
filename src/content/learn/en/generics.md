---
title: Generics
goal: Write one class or method that works for many types and is still type-checked.
minutes: 13
---

You write a class `Box` to hold a note, so its field is a `String`. The next day you need to hold an amount, and you copy the class and change `String` to `Integer`. The day after, you copy it again to hold a date. The three classes are identical line by line except for the type name, and any bug you find has to be fixed in all three.

## An Object field and the ClassCastException it causes

Every class inherits from `Object`, directly or through a parent class, so a field of type `Object` can hold any object at all. So you could write a single class `Box`:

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

The problem is `(Integer)`. That is a cast: you tell the compiler that `value` is an `Integer`, and it believes you. Only at run time does Java see that the real value is the string `"45000"`, and it throws a `ClassCastException`. If the line that sets the value and the line that reads it are in two different files, this is hard to track down.

## Declare a generic class and method with a type parameter T

Generics let you write a class without choosing a specific type yet. You put a name, here `T`, where the type would go. Whoever uses the class writes the real type later:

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

The `T` in `class Box<T>` is called a type parameter. Inside the class you use it like any other type. Writing `Box<Integer>` chooses `Integer` for `T`, and from then on `get()` returns an `Integer` and you need no cast. The name `T` is only a convention, from the word "type".

A method can have its own type parameter too, like `last`. In `<T> T last(List<T> items)`, the leading `<T>` declares the type parameter of this method, and the `T` after it is the return type.

The `List<Expense>` you have been using is generics too, with `Expense` as the chosen type. Add a value of the wrong type to the list and the compiler reports an error at once:

```java fails
void main() {
    List<Integer> amounts = new ArrayList<>();
    amounts.add("45000");
}
```

```output
error: incompatible types: String cannot be converted to Integer
```

It is the same mix-up of text and number as in the first example, but it shows up at compile time, before the program runs. Convert the data to the right type and the error is gone: `amounts.add(Integer.parseInt("45000"))`.

## Type erasure: type parameters are removed after compiling

Only the compiler uses `<String>` and `<Integer>`, for its checks. When the program runs, the two objects below belong to the same class:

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

`getClass()` tells you which class an object belongs to, and both objects belong to `Box`. After checking every use, the compiler erases `T`, puts `Object` in its place, and inserts a cast where you read the value. This is called type erasure. So at run time, `Box<T>` is like the `Box` with an `Object` field at the start of the lesson. The difference is that the compiler writes the cast, after it has checked every value that goes in.

Java works this way because generics only arrived in Java 5, and code written before that had to keep working next to new code.

Type erasure also leaves a limit that you will run into:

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

Also to keep old code working, Java still compiles `List amounts = new ArrayList();`, with no type in `< >`. This is called a raw type. The compiler then stops checking the type of the elements, and you can get a `ClassCastException` at run time again. If you catch yourself leaving out the `< >`, add it.

## Your turn

You get a class that can only remember notes. Turn it into one that works for both notes and amounts, without copying it into a second class.

## Check yourself

::::deep[Why is an error at compile time better than one at run time?]
You see it while you are still writing the code. A run-time error appears only when the program reaches that piece of code, possibly on a customer's machine, months later.
::::

::::deep[Are `Box<String>` and `Box<Integer>` two different classes?]
No. At run time there is one class, `Box`. Only the compiler tells the two spellings apart.
::::

::::deep[In `<T> T last(List<T> items)`, why is the leading `<T>` needed?]
It declares that `T` is a type parameter of this method. Without it, Java looks for a class called `T` and reports `cannot find symbol`.
::::

## When an interviewer asks

:::interview[What are generics for?]{level=junior}
**They let you write code shared by many types while the compiler still checks those types.**

Without them you use `Object` and cast by hand, and a mistake only shows at run time. After checking, the compiler erases the type parameter, so `List<String>` and `List<Integer>` are the same class at run time. That is also why there is no `List<int>`.
:::
