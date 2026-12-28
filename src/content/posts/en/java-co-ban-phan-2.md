---
title: "Java basics: loops, methods, the call stack and pass-by-value"
description: "A method that adds VAT for printing makes 3,000 orders save the wrong price, and a method that should empty the cart empties nothing. Two opposite bugs share one explanation, and getting there takes loops, methods and the call stack."
date: 2026-11-17
area: java-core
level: junior
access: free
kind: concept
series: backend-fundamentals
tags: [loops, call-stack, variable-scope, pass-by-value, recursion]
---

> **Java basics** series: [1. JVM and JDK](/en/posts/java-co-ban) · [2. Hello World and the three kinds of errors](/en/posts/hello-world-va-ba-loai-loi-java) · [3. Variables and types](/en/posts/bien-va-kieu-du-lieu-java) · [4. Operators and branching](/en/posts/toan-tu-va-re-nhanh-java) · **5. Loops and methods** · [6. Arrays and strings](/en/posts/mang-va-chuoi-java)

:::summary
When you call a method, Java copies the value you pass into the method's own variable. For an array or an object the thing copied is an address, so the method can change the data inside but can't make your variable point somewhere else. Each call takes up some memory, so a method that calls itself too many times stops the program.
:::

::::sheet
### The three loops
A loop needs a **stop condition** and a statement that changes it. The loops differ in when they check the condition.

| Loop | Checks | Minimum runs |
| --- | --- | --- |
| `while` | before the body | 0 |
| `do-while` | after the body | 1 |
| `for` | init; condition; update | 0 |

### break, continue and nesting
**`break`** leaves the nearest loop, **`continue`** skips the rest of the current pass. After `continue`, `for` runs `i++` then checks; `while` jumps straight to the condition.

- `continue` in a `while` can skip `i++`: infinite loop
- Two nested loops are usually **O(n²)**
- n = 10⁵ means 10¹⁰ operations: too slow
- Don't nest past 3 levels: extract or change the algorithm

### Methods and the call stack
Every method call pushes a **stack frame** (parameters, local variables, return address) onto the thread's stack; it's popped when the call returns (LIFO).

```mermaid
sequenceDiagram
  participant main
  participant total
  participant tax
  main->>total: call, push frame total
  total->>tax: call, push frame tax
  tax-->>total: return, pop frame tax
  total-->>main: return, pop frame total
```

### Stack, heap and scope
Each thread has **its own stack** (1 MB by default on Linux/x64, 2 MB on AArch64, set with `-Xss`); recursion that goes too deep throws `StackOverflowError`. Objects live on the shared **heap**.

- A local variable lives only inside its `{}` block
- Two separate `for` loops can both use `i`
- Lambdas only use effectively final local variables

### Java is pass-by-value only
Java is **strictly pass-by-value**: for objects, what gets copied is the **reference**. Changing the contents shows up for the caller; reassigning the parameter doesn't.

```java
static void swapFirstTwo(int[] a) {
    int t = a[0]; a[0] = a[1]; a[1] = t;
}
static void reassign(int[] a) { a = new int[]{0, 0}; }

int[] data = {10, 20};
swapFirstTwo(data); // [20, 10]: changed
reassign(data);     // still [20, 10]
```

### Remember
- `do-while` always runs at least once.
- `break` leaves a loop, `return` a method, `System.exit` the JVM.
- One frame per call; deep recursion causes `StackOverflowError`.
- Passing an object copies its address.
### Interview points
- Pass-by-value or by-reference? → Always by-value; objects copy the reference.
- Stack vs heap? → Stack per thread holds frames; shared heap, cleaned by GC.
- When to turn recursion into a loop? → When depth grows with input; no tail-call optimization.
### Common mistakes
- Removing List items inside for-each throws `ConcurrentModificationException`.
- A method that silently mutates its input: a side effect that breeds bugs.
- Writing `a * b / gcd(a, b)` can overflow; divide first, then multiply.
::::

A shop needs to print invoices with 10% VAT added, so it has this method:

```java
void applyVat(long[] prices) {
    for (int i = 0; i < prices.length; i++) {
        prices[i] = prices[i] * 110 / 100;
    }
}
```

After printing, the program saves `prices` to the database. The next morning, 3,000 orders have a price of 110,000 instead of 100,000.

That same week, the button that empties the cart calls the method below, and afterwards all 3 items are still there:

```java
void clear(List<String> cart) {
    cart = new ArrayList<>();      // a new, empty cart
}
```

The first method changes something nobody asked it to change. The second can't change the one thing it was supposed to.

## Reading applyVat

A method is a piece of code with a name; use the name and it runs. The parentheses hold its parameters, the things the caller has to hand over. `long[] prices` is an array of whole numbers, a row of numbers counted from 0. The word `void` says the method gives nothing back. A method that does give something back puts the type there, and uses `return` to hand over the result.

Inside is a `for` loop. Its three pieces read: start with `i` at 0, keep going while `i` is less than the number of elements, and add 1 to `i` after each round. Write `<=` where `<` belongs and you step past the last element, and the program stops with `ArrayIndexOutOfBoundsException`. If you only need to read each element, `for (long p : prices)` is shorter.

When you don't know how many rounds you need, use `while`, which keeps going as long as its condition is true. This one is meant to print the odd numbers below 10:

```java
int i = 0;
while (i < 10) {
    if (i % 2 == 0) continue;   // even: skip to the next round
    IO.println(i);
    i++;
}
```

It prints nothing and runs forever. `continue` skips the rest of the round, including `i++`, so on the next round `i` is still 0 and gets skipped again. In a `while`, before every `continue`, check that the counter has moved. To leave the loop altogether, use `break`.

## The slip of paper with your address

Back to the two bugs. When you call a method, Java copies the value you pass into the parameter. Pass a number and the method has its own copy of the number; whatever it does, yours stays the same. For arrays, lists and other objects, the variable only holds the address of the data in memory, so what gets copied is the address.

Picture photocopying the slip of paper with your home address and giving the copy to a painter. If the painter repaints the walls, you come home to a different colour. If the painter crosses out the address on the copy and writes another one, the slip in your pocket doesn't change and your house doesn't move.

`applyVat` painted the caller's house. `clear` only rewrote the photocopy. A short program shows both:

```java
void swap(int a, int b)   { int t = a; a = b; b = t; }                      // swaps two copies
void swapFirst(int[] arr) { int t = arr[0]; arr[0] = arr[1]; arr[1] = t; }  // paints the house
void reassign(int[] arr)  { arr = new int[]{0, 0}; }                        // rewrites the photocopy

void main() {
    int x = 1, y = 2;
    swap(x, y);            // x is still 1, y is still 2
    int[] data = {10, 20};
    swapFirst(data);       // data is [20, 10]
    reassign(data);        // data is still [20, 10]
}
```

This is called pass-by-value. If an interviewer asks, the answer is that Java always passes by value, and for an object that value is an address.

Now both can be fixed. `clear` only needs to call `cart.clear()`, which removes the items from that very cart. For `applyVat`, I would create a new array, write the prices with VAT into it and return it, leaving the original prices alone. Only when the data is too large to copy would I change it in place, with a name that gives it away, such as `applyVatInPlace`.

## Where the copies are kept

Each time a method is called, Java sets aside a space in memory for that one call, to hold the parameters and the variables declared inside. This space is called a stack frame. When one method calls another, the new frame goes on top of the old one and is removed when the call ends. The whole pile is the call stack. That is why a variable declared in a method is gone when the method ends. Arrays and objects live in another area, the heap, where any method that has the address can reach them.

```mermaid
flowchart LR
  C["Caller: data"] -->|"copies the reference"| F["New frame: arr"]
  C --> H[("Object on the heap")]
  F --> H
  F -. "arr = new ..." .-> N[("New object")]
```

In the diagram, the "caller" is the method doing the calling, and "reference" is the proper name for the address we have been talking about.

The pile has a limit, usually 1 or 2 MB depending on the machine. A method can call itself, which is called recursion, and each call adds another frame. I tried a method that does nothing except call itself on JDK 25 on a Mac: after about 36,000 calls the program stopped with `StackOverflowError`. For folders nested a dozen deep, recursion is short and easy to read. When the depth depends on data that other people supply, write a loop.

Arrays and lists have a few traps of their own when you compare and copy them, which is [part 6](https://steelreed.com/en/posts/mang-va-chuoi-java/).

## Exercises

### Exercise 1: "Only calculates, changes nothing"

You ask an AI to rewrite the VAT method. It gives you this and says "the input is not modified". Is that true? Think of a test that settles it, then fix the method.

```java
static long[] withVat(long[] prices) {
    for (int i = 0; i < prices.length; i++) prices[i] = prices[i] * 110 / 100;
    return prices;
}
```

::::deep[Solution to Exercise 1]
It isn't. The `return` makes it look as if a new array comes back, but the method changes the array it received and returns that same one. It is the `applyVat` bug again.

Test: `long[] p = {100_000}; withVat(p); assertEquals(100_000, p[0]);`. The last line says the original price must still be 100,000, and it fails because `p[0]` is now 110,000.

Fix: create `long[] out = new long[prices.length];`, write to `out[i]` inside the loop, and end with `return out`.
::::

### Exercise 2: A category tree stops the job

A job that works out the depth of the product category tree ran fine for 6 months. Today it stopped with `java.lang.StackOverflowError`, and the line `CategoryService.depth(CategoryService.java:42)` is repeated thousands of times in the message. Yesterday someone imported 20,000 categories from a partner's file. What happened, what do you do first, and what is the real fix?

::::deep[Solution to Exercise 2]
`depth` is recursive: it goes from a category to its parent, then to the parent's parent. The new file may contain a very long chain of parents. It may also contain a cycle, where A is the parent of B and B is the parent of A, so the method never reaches the top.

First, look for a cycle in SQL (`WITH RECURSIVE` with a limit on the depth), then remove the bad rows or pause the job.

For the real fix, rewrite it as a loop that remembers the categories it has visited; meeting one of them again means there is a cycle. Check during import as well: accept no cycles and no trees deeper than makes sense, say 10 levels.
::::

## Useful phrases for interviews

- "The loop is **bounded by** the input size, so this runs in **linear time**."
- "Two nested loops over the same input give me **quadratic complexity**, so I'd swap the inner loop for a hash lookup."
- "Java is **strictly pass-by-value**; for objects, it's the **reference** that gets copied."
- "That method **mutates its argument**, which is a hidden side effect; I'd rather return a new list."
- "This recursion depth is **proportional to the input**, so I'd convert it to an **iterative version** with an explicit stack."
- "The loop stops on a **sentinel value**, `-1`, which is never added to the total."
- "`continue` in a `do-while` **jumps straight to the condition**, not back to the top of the body."
- "I validate input with an **early return** so the happy path stays flat."
- "The method declares two **parameters**, and the caller passes two **arguments**; their values are copied in."
- "The **method header** gives the modifiers, return type, name and parameter list; the **body** holds the logic."
- "Three thread dumps showed the same `RUNNABLE` line, so it was a **busy loop**, not slow I/O."

*Introduction to Java Programming and Data Structures* by Y. Daniel Liang (11th edition) is a good book if you want to read further.
