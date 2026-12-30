---
title: Generics
goal: Write one class or method that works for many types and is still type-checked.
minutes: 13
---

You write a class `Box` to hold a note, a `String`. To hold an amount, you copy the class and change it to `Integer`. To hold a date, you copy it again. The three classes differ only in the type name, and any bug you find has to be fixed in all three.

## An Object field and the ClassCastException it causes

**A field of type `Object` can hold any object, but reading it as the wrong type only fails at run time.**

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

Every class inherits from `Object`, so `value` accepts the string `"45000"`. `(Integer)` is a cast: you say that `value` is an `Integer`, and the compiler believes you. Only at run time does Java see that it is a string.

If the line that sets the value and the line that reads it are in two different files, this is hard to track down.

## Declare a generic class and method with a type parameter T

**Generics let you write a class once with a type name `T`, and whoever uses the class writes the real type later.**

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

| Code | Meaning |
| --- | --- |
| `class Box<T>` | `T` is a type parameter, used like any other type |
| `Box<Integer>` | Chooses `Integer` for `T`, so `get()` returns an `Integer` and needs no cast |
| `<T> T last(...)` | `<T>` declares a type parameter for this method alone, the next `T` is the return type |

The `List<Expense>` you have been using is generics too. Add a value of the wrong type and the compiler tells you at once, before the program runs:

```java fails
void main() {
    List<Integer> amounts = new ArrayList<>();
    amounts.add("45000");
}
```

```output
error: incompatible types: String cannot be converted to Integer
```

Convert the data to the right type and the error is gone: `amounts.add(Integer.parseInt("45000"))`.

## Type erasure: type parameters are removed after compiling

**Type parameters are only for checks at compile time. At run time, `Box<String>` and `Box<Integer>` are the same class.**

`getClass()` tells you which class an object belongs to:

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

The compiler does three things, together called type erasure:

1. It checks every use.
2. It erases `T` and puts `Object` in its place.
3. It inserts a cast where you read the value.

Java does this so that code from before Java 5, when there were no generics, keeps working next to new code. It leaves one limit:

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

Java still lets you leave out the `< >`, as in `List amounts = new ArrayList();`, which is called a raw type. The type of the elements is then not checked, and a `ClassCastException` can happen again. Add the `< >`.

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
