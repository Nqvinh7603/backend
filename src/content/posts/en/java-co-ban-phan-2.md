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
### while, do-while and for loops
A loop needs a stop condition and a statement that changes it. The three kinds differ in when they check the condition.

| Loop | Checks the condition | Minimum runs |
| --- | --- | --- |
| `while` | before each round | 0 |
| `do-while` | after each round | 1 |
| `for` | before each round | 0 |

### break, continue and nested loops
`break` leaves the nearest loop, and `continue` skips the rest of the current round. After `continue`, a `for` still runs `i++`, while a `while` goes straight to the condition.

- `continue` in a `while` can skip `i++` and loop forever
- Two nested loops are usually O(n²)
- With n = 10⁵, O(n²) is 10¹⁰ operations, which is very slow
- Past 3 levels, extract a method or change the algorithm

### Methods and the call stack
Every method call adds a **stack frame** holding its parameters and local variables to the thread's stack. The frame is removed when the method returns (LIFO).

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

### Stack, heap and variable scope
Each thread has its own stack, 1 MB by default on Linux/x64 and 2 MB on AArch64, set with `-Xss`. Objects live on the **heap**, which all threads share.

- A local variable can only be used inside its `{}` block
- Two separate `for` loops can both use `i`
- Lambdas can only use local variables that are never reassigned (effectively final)

### Java is pass-by-value only
Java is always **pass-by-value**, and for an object the value copied is the **reference**. The caller sees changes to the object's contents, but not a reassigned parameter.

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
- Each call takes one frame, so very deep recursion causes `StackOverflowError`.
- Passing an object copies its address.
### Interview points
- Is Java pass-by-value or pass-by-reference? → Always pass-by-value. For objects, the reference is copied.
- How do stack and heap differ? → Each thread's stack holds its frames. The shared heap holds objects and is cleaned by the GC.
- When should recursion become a loop? → When the depth grows with the input, because Java doesn't optimize tail calls.
### Common mistakes
- Removing List items inside for-each throws `ConcurrentModificationException`.
- Writing a method that changes its input without saying so in its name.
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

After printing, the program saves `prices` to the database. The next morning, 3,000 orders have a price of 110,000 instead of 100,000. That same week, the button that empties the cart calls the method below, and all 3 items are still there:

```java
void clear(List<String> cart) {
    cart = new ArrayList<>();      // a new, empty cart
}
```

## Method syntax, for loops and while loops

**Use `for` when you know the number of rounds. Otherwise use `while`, and take care of the counter yourself.**

| Part of `applyVat` | Meaning |
| --- | --- |
| `long[] prices` | The parameter the caller hands over, here an array of whole numbers counted from 0 |
| `void` | The method gives nothing back. If it does, the type goes here and it uses `return` |
| `int i = 0; i < prices.length; i++` | Start at 0, keep going while `i` is less than the number of elements, add 1 each round |

Write `<=` instead of `<` and you get an `ArrayIndexOutOfBoundsException`. If you only read each element, `for (long p : prices)` is shorter.

This `while` is meant to print the odd numbers below 10:

```java
int i = 0;
while (i < 10) {
    if (i % 2 == 0) continue;   // even: skip to the next round
    IO.println(i);
    i++;
}
```

It prints nothing and runs forever. `continue` skips the rest of the round, including `i++`, so `i` stays 0. To leave the loop altogether, use `break`.

## Java passes parameters by value (pass-by-value)

**Java copies the value into the parameter. For arrays and objects that value is an address, so the method can change the data inside.**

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

| What the method does | Does the caller see it? |
| --- | --- |
| Changes a number parameter | No, it is a copy |
| Changes an array element, like `applyVat` | Yes, it follows the address to that very array |
| Assigns a new address to the parameter, like `clear` | No, the caller's variable still holds the old address |

It is like giving a painter a photocopy of your home address. If they go there and paint, your house changes colour; if they write another address on the copy, your original stays the same.

To fix the two bugs:

- `clear` calls `cart.clear()`, which removes the items from that very cart.
- `applyVat` writes the prices with VAT into a new array and returns it. Only when the data is too large to copy, change it in place, with a clear name such as `applyVatInPlace`.

## The call stack, stack frames and the heap

**Every method call takes a stack frame, so a method that calls itself too many times stops the program.**

```mermaid
flowchart LR
  C["Caller: data"] -->|"copies the reference"| F["New frame: arr"]
  C --> H[("Object on the heap")]
  F --> H
  F -. "arr = new ..." .-> N[("New object")]
```

| Memory area | Holds | When the method ends |
| --- | --- | --- |
| Stack frame | Parameters and variables declared in the method | Removed |
| Heap | Arrays and objects | Any method with the address (reference) can still reach them |

The pile of frames is the call stack, usually limited to 1 or 2 MB depending on the machine. A method that only calls itself (recursion), tried on JDK 25 on a Mac, stopped with `StackOverflowError` after about 36,000 calls.

For folders nested a dozen deep, recursion is short and easy to read. When the depth depends on data other people supply, write a loop. [Part 6](https://steelreed.com/en/posts/mang-va-chuoi-java/) covers comparing and copying arrays.

## Exercises

### Exercise 1: Write a test that checks whether withVat changes its input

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

### Exercise 2: StackOverflowError when computing category tree depth

A job that works out the depth of the product category tree ran fine for 6 months. Today it stopped with `java.lang.StackOverflowError`, and the line `CategoryService.depth(CategoryService.java:42)` is repeated thousands of times in the message. Yesterday someone imported 20,000 categories from a partner's file. What happened, what do you do first, and what is the real fix?

::::deep[Solution to Exercise 2]
`depth` is recursive: it goes from a category to its parent, then to the parent's parent. The new file may contain a very long chain of parents. It may also contain a cycle, where A is the parent of B and B is the parent of A, so the method never reaches the top.

First, look for a cycle in SQL (`WITH RECURSIVE` with a limit on the depth), then fix the bad rows or pause the job.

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