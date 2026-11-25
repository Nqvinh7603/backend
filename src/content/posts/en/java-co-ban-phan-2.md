---
title: "Java basics: loops, methods, the call stack and pass-by-value"
description: "while, do-while, for, break/continue and labels, methods, the call stack, variable scope and why Java is always pass-by-value."
date: 2026-11-17
area: java-core
level: junior
kind: concept
series: backend-fundamentals
tags: [loops, call-stack, variable-scope, pass-by-value, recursion]
---

> **Java basics** series: [1. JVM and JDK](/en/posts/java-co-ban) · [2. Hello World and the three kinds of errors](/en/posts/hello-world-va-ba-loai-loi-java) · [3. Variables and types](/en/posts/bien-va-kieu-du-lieu-java) · [4. Operators and branching](/en/posts/toan-tu-va-re-nhanh-java) · **5. Loops and methods** · [6. Arrays and strings](/en/posts/mang-va-chuoi-java)

This post covers **doing something many times** (loops) and **splitting code into small reusable pieces** (methods), plus three interview favourites: the call stack, variable scope and why Java is always pass-by-value. Read [operators and branching](/en/posts/toan-tu-va-re-nhanh-java) first; next up is [arrays and strings](/en/posts/mang-va-chuoi-java), and this lays the groundwork for the [data structures](/en/posts/cau-truc-du-lieu) and [algorithms](/en/posts/thuat-toan-co-ban) posts.

:::summary
- `while` checks first (may run 0 times), `do-while` runs at least once.
- The #1 trap: `continue` in `for` still runs `i++`; in `while` it skips the increment: an infinite loop.
- Two nested loops are usually O(n²): n = 10⁵ means 10¹⁰ operations.
- Each method call pushes a stack frame; recursion too deep throws `StackOverflowError`.
- Java is **only pass-by-value**: for objects, the reference is copied. Changing contents is visible to the caller; reassigning is not.

**Picture it:** a photocopy of your home address: if they repaint the house you see it; if they scribble a new address on the slip, the house doesn't move.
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
Each thread has **its own stack** (about 512 KB – 1 MB, set with `-Xss`); recursion that goes too deep throws `StackOverflowError`. Objects live on the shared **heap**.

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


## 1. Loops

**Key idea:** wrap the statements that repeat in a loop instead of copying them; every loop needs a stop condition and a statement that changes it.

### while and do-while

```java
// while: checks the condition FIRST, so the body may never run
int countdown = 3;
while (countdown > 0) {
    System.out.println(countdown);
    countdown--;              // forget this line and the loop never ends
}

// do-while: runs the body FIRST, then checks, so it always runs at least once
Scanner in = new Scanner(System.in);
int choice;
do {
    System.out.print("Pick 1-3: ");
    choice = in.nextInt();
} while (choice < 1 || choice > 3);
```

Common bugs: **a wrong condition** (`<=` instead of `<`, *off-by-one*) or **a body that never changes the condition** (an infinite loop).

::::deep[do-while and busy-waiting]
- `do-while` fits the "keep asking until the input is valid" pattern.
- *Off-by-one*: out by exactly one.
- An empty body like `while (!ready()) ;` is *busy-waiting*: the CPU spins just to ask "done yet?".
::::

### for and for-each

```java
for (int i = 0; i < 5; i++) {          // init; condition; update
    System.out.print(i + " ");
}

int[] prices = {120, 80, 45};
for (int price : prices) {             // for-each: no index, and you can't reassign elements
    System.out.print(price + " ");
}
```

:::tradeoff[Indexed `for` vs for-each]{level=junior}
`for` when you need the index; for-each when you just read each element. With a `List`, for-each runs on an `Iterator`: removing inside the loop throws `ConcurrentModificationException`; use `list.removeIf(...)`.
:::

### Nested loops

```java
for (int i = 1; i <= 9; i++) {
    for (int j = 1; j <= i; j++) {
        System.out.printf("%d×%d=%-3d", j, i, i * j);
    }
    System.out.println();
}
```

The inner print runs `1 + 2 + … + 9 = 45` times, which is n(n+1)/2: O(n²). Don't nest more than three levels; extract a method or change the algorithm (a `HashMap`, sorting...).

::::deep[Why O(n²) won't finish in time]
With n = 10⁵, two nested loops mean 10¹⁰ operations, which won't finish in time. The full 9×9 multiplication grid is exercise 3.
::::

### break, continue and labels

```java
for (int n : numbers) {
    if (n < 0) continue;     // skip the rest of this iteration
    if (n == 0) break;       // leave the loop entirely
    process(n);
}

outer:
for (int[] row : grid) {
    for (int cell : row) {
        if (cell == target) break outer;   // leave the outer loop too
    }
}
```

| Statement | Effect |
| --- | --- |
| `break` | Leaves the nearest loop |
| `break outer` | Leaves the loop carrying the *label* (a name written before the loop) `outer` |
| `continue` | Skips the rest of the current iteration |

::::deep[Two classic examples: predict the output before you run them]
```java
int sum = 0, number = 0;
while (number < 20) {
    number++;
    sum += number;
    if (sum >= 100) break;     // stop once the total reaches 100
}
// number = 14, sum = 105 (1 + 2 + … + 13 = 91 < 100; adding 14 crosses it)

sum = 0; number = 0;
while (number < 20) {
    number++;
    if (number == 10 || number == 11) continue;
    sum += number;
}
// sum = 189: 1..20 adds up to 210, minus 10 and 11
```

In the second example, `number++` comes **before** `continue`, so the `while` loop can't get stuck. Move it to the end of the body and you walk straight into the trap below.
::::

:::pitfall[`continue` in a `while` loop can skip the increment and loop forever]{level=junior}
After `continue`, `while`/`do-while` jumps straight to the condition, whereas `for` runs `i++` first and then checks. An increment at the end of a `while` body means an infinite loop:

```java
int i = 0;
while (i < 10) {
    if (i % 2 == 0) continue;   // BUG: i never increments again
    i++;
}
```
:::

## 2. Methods

**Key idea:** group code that does **one thing** into a method so it's reusable, readable and testable; in Java every "function" is a **method** because it lives inside a class.

```java
//  modifier  return type  name       parameters
    static    double       bmi(double weightKg, double heightM) {
        return weightKg / (heightM * heightM);
    }

static void printReceipt(String customer) {   // void: returns nothing
    if (customer == null) return;             // return; ends a void method early
    System.out.println("Customer: " + customer);
}
```

A **signature** is the name plus the parameter types, not the return type: you can't overload two methods that differ only in return type. `static` methods are called through the class name, instance methods on an object ([OOP post](/en/posts/lap-trinh-huong-doi-tuong)).

::::deep[The parts of a method]
```java
public static int max(int num1, int num2) {   // method header
    int result = num1 > num2 ? num1 : num2;    // method body: everything inside {}
    return result;                             // return value
}

int z = max(x, y);                             // x and y are arguments
```

| Term | Meaning | In the example |
| --- | --- | --- |
| **Method header** | modifiers, return type, name, parameter list | `public static int max(int num1, int num2)` |
| **Method body** | the statements inside `{}` | the two lines inside |
| **Formal parameter** (usually just *parameter*) | a variable declared in the header | `num1`, `num2` |
| **Actual parameter / argument** | the value passed at the call site | `x`, `y` |
| **Method signature** | name + parameter types | `max(int, int)` |
| **Return value** | what `return` hands back to the caller | assigned to `z` |

The argument is *copied* into the parameter, which is why Java is pass-by-value.
::::

### The call stack and stack frames

**Key idea:** each call pushes a **stack frame** (parameters, local variables, return address) onto the thread's stack and pops it when done: LIFO (last in first out).

```mermaid
sequenceDiagram
  participant main
  participant total
  participant tax
  main->>total: total(items)  [push frame total]
  total->>tax: tax(subtotal)  [push frame tax]
  tax-->>total: return 8.0    [pop frame tax]
  total-->>main: return 108.0 [pop frame total]
```

Each thread's stack is roughly 512 KB–1 MB (tuned with `-Xss`); recursion that goes too deep throws `StackOverflowError`.

::::deep[Other consequences of the call stack]
| Consequence | Details |
| --- | --- |
| Locals are per thread | They live on the stack, no synchronization needed; objects live on the heap and can be shared |
| Stack traces | The top line is the most recently pushed frame |
| Virtual threads (Java 21) | The JVM keeps their stacks on the heap, so you can have millions; the frame model is unchanged |
| A stack of plates | The last one put on is the first one taken off |
::::

### Variable scope

**Key idea:** a local variable (parameters included) lives only inside the method or `{}` block that declares it.

A variable declared in `for (int i...)` exists only in that loop; Java **forbids shadowing** a local still in scope. Locals captured by a lambda or an anonymous class must be *effectively final* (assigned exactly once).

```java
static void demo() {
    for (int i = 0; i < 3; i++) { }
    for (int i = 0; i < 3; i++) { }   // OK: separate scopes
    int i = 10;                       // OK: the loop variables are out of scope
    // for (int i = 0; ...) { }       // ERROR: i already exists in this scope
}
```

### Java is always pass-by-value

**Key idea:** Java **only passes by value**; for reference types, the copied value is the reference.

:::pitfall[Java is always pass-by-value, even for objects]{level=junior}
Primitives: the number is copied; arrays and objects: the **reference** is copied.

```java
static void swap(int a, int b) { int t = a; a = b; b = t; }       // swaps only the copies
static void swapFirstTwo(int[] arr) { int t = arr[0]; arr[0] = arr[1]; arr[1] = t; } // mutates the shared object
static void reassign(int[] arr) { arr = new int[]{0, 0}; }         // changes only the copied reference

int x = 1, y = 2;
swap(x, y);              // x = 1, y = 2: unchanged

int[] data = {10, 20};
swapFirstTwo(data);      // data = [20, 10]: changed, both variables point to the same array
reassign(data);          // data is still [20, 10]
```
:::

```mermaid
flowchart LR
  subgraph main
    d[data: ref]
  end
  subgraph reassign
    p[arr: copy of ref]
  end
  H1[(array 20, 10)]
  H2[(new array 0, 0)]
  d --> H1
  p -. before assignment .-> H1
  p --> H2
```

:::tradeoff[Mutating an argument vs returning a new value]{level=mid}
A method that quietly mutates an array or list the caller passed in has a *side effect* that breeds bugs: return a new object, or say so in the name (`sortInPlace`).
:::

::::deep[Proof of pass-by-value]
With real pass-by-reference, `arr = new int[]{0, 0}` would make the caller's `data` point to the new array; it doesn't, so Java passes by value. *Side effect*: changing state outside the method.
::::

## Exercises

All solutions were run on JDK 21.

### Loops and methods

**1. Read numbers until 0, then print the sum.**

**2. Addition quiz:** generate two random numbers, ask for the sum until it's right.

::::deep[Solutions to exercises 1–2]
```java
Scanner in = new Scanner(System.in);
long sum = 0;
int n;
do {
    n = Integer.parseInt(in.nextLine().trim());
    sum += n;
} while (n != 0);
System.out.println("Sum = " + sum);
```

`do-while` fits exercise 1 because you always read at least one number, and adding the final 0 doesn't change the sum.

```java
var random = java.util.concurrent.ThreadLocalRandom.current();
int a = random.nextInt(1, 100), b = random.nextInt(1, 100);
Scanner in = new Scanner(System.in);
int attempts = 0;
while (true) {
    System.out.printf("%d + %d = ? ", a, b);
    attempts++;
    if (Integer.parseInt(in.nextLine().trim()) == a + b) break;
    System.out.println("Wrong, try again.");
}
System.out.println("Correct after " + attempts + " attempt(s).");
```
::::

**3. Print the 9×9 multiplication grid**: a title line, a header row 1 … 9, a horizontal rule, then nine rows `i |` followed by `i×1 … i×9`. The innermost print runs 9 × 9 = 81 times: O(n²).

A follow-up question: with `for (int i = 0; i < 10; i++)` around `for (int j = 0; j < i; j++)`, how many times does the inner print run? The inner loop runs 0, 1, …, 9 times, so `0 + 1 + … + 9 = 45`, exactly the number of cells in the triangular table from the nested-loops section.

::::deep[Solution to exercise 3: the 9×9 grid and what a senior would improve]
```java
static void printTable(int n) {
    System.out.println("Multiplication Table");
    System.out.print("    ");                       // leave room for the "i | " label column
    for (int j = 1; j <= n; j++) System.out.printf("%4d", j);
    System.out.println();
    System.out.println("-".repeat(4 + 4 * n));
    for (int i = 1; i <= n; i++) {
        System.out.printf("%d | ", i);
        for (int j = 1; j <= n; j++) System.out.printf("%4d", i * j);
        System.out.println();
    }
}
// printTable(9);
```

```text
Multiplication Table
       1   2   3   4   5   6   7   8   9
----------------------------------------
1 |    1   2   3   4   5   6   7   8   9
2 |    2   4   6   8  10  12  14  16  18
3 |    3   6   9  12  15  18  21  24  27
4 |    4   8  12  16  20  24  28  32  36
5 |    5  10  15  20  25  30  35  40  45
6 |    6  12  18  24  30  36  42  48  54
7 |    7  14  21  28  35  42  49  56  63
8 |    8  16  24  32  40  48  56  64  72
9 |    9  18  27  36  45  54  63  72  81
```

`%4d` right-aligns each number in four characters, so the columns line up whether a number has one digit or two. The header row starts with four spaces, exactly the width of the `"i | "` label, so 1 … 9 sit right above their columns.

What a senior would improve:

- Derive the column width from the largest value (`String.valueOf(n * n).length() + 1`) and the label width too, because for n ≥ 10 the label `"10 | "` is longer and the columns drift.
- Move the table building into a method that returns a `String` (via `StringBuilder`) so it can be unit-tested, keeping the console printing outside.
::::

**4. GCD of two numbers** (16 and 24 give 8). Euclid: `gcd(a, b) = gcd(b, a mod b)`, stopping when `b = 0`. O(log min(a, b)); trying every candidate from min(a, b) downwards is O(n), far slower for 9-digit numbers.

**5. Palindromes** (same both ways): `noon` and `et4554te` are true, `radix` is false. Use *two pointers* (one from the start, one from the end, moving inwards): O(n) time, O(1) extra memory.

**6. Print the first 50 primes.** **A common example starts "1, 2, 3, 5…", but 1 is not prime**: a prime is greater than 1 and has exactly two divisors, 1 and itself. If you need every prime below a large N, use the **sieve of Eratosthenes**, O(N log log N).

**7. Hex to decimal.** Left to right, compute `result = result * 16 + digit` at each step (Horner's method). At work, use `Integer.parseInt("1A", 16)`; write it yourself to understand the algorithm.

::::deep[Solutions to exercises 4–7: gcd, palindrome, primes, hex]
```java
static long gcd(long a, long b) {
    a = Math.abs(a); b = Math.abs(b);
    while (b != 0) {
        long t = a % b;
        a = b;
        b = t;
    }
    return a;
}
```

```java
static boolean isPalindrome(String s) {
    for (int i = 0, j = s.length() - 1; i < j; i++, j--) {
        if (s.charAt(i) != s.charAt(j)) return false;
    }
    return true;
}
```

`new StringBuilder(s).reverse().toString().equals(s)` is shorter but uses O(n) extra memory.

```java
static boolean isPrime(int n) {
    if (n < 2) return false;
    if (n % 2 == 0) return n == 2;
    for (int d = 3; (long) d * d <= n; d += 2) {   // widen to long so d*d can't overflow
        if (n % d == 0) return false;
    }
    return true;
}

static int[] firstPrimes(int count) {
    int[] primes = new int[count];
    int found = 0;
    for (int n = 2; found < count; n++) {
        if (isPrime(n)) primes[found++] = n;
    }
    return primes;   // 2, 3, 5, 7, 11, ..., 229
}
```

```java
static int hexToDecimal(String hex) {
    int result = 0;
    for (char c : hex.toUpperCase().toCharArray()) {
        int digit;
        if (c >= '0' && c <= '9') digit = c - '0';
        else if (c >= 'A' && c <= 'F') digit = c - 'A' + 10;
        else throw new IllegalArgumentException("Invalid hex digit: " + c);
        result = result * 16 + digit;
    }
    return result;   // "1A" -> 26, "FF" -> 255
}
```
::::

**8. GCD and LCM for several pairs** (at most 9 digits; the first line is the test count). Sample: input `2` / `12 34` / `1234 5678` gives output `2 204` / `2 3503326`.

:::pitfall[`a * b / gcd(a, b)` can overflow: divide before multiplying]{level=mid}
The LCM of two 9-digit numbers can reach about 10¹⁸: it fits in a `long`, but the intermediate product `a * b` can overflow. **Divide before multiplying**:

```java
static long lcm(long a, long b) { return a / gcd(a, b) * b; }   // not a * b / gcd
```
:::

**9. Count the even divisors of N (N ≤ 10⁹, up to 100 test cases).** Checking 1 to N is 10⁹ × 100 operations, far too slow.

The insight: an odd N has no even divisors. For an even N, every even divisor has the form `2k` where `k` divides `N/2`, so you only count the divisors of `N/2`, in O(√N). Sample: N = 9 gives 0 (9 is odd) and N = 8 gives 3 (the even divisors 2, 4 and 8).

::::deep[Solutions to exercises 8–9: fast multi-test input and counting even divisors]
```java
public static void main(String[] args) throws IOException {
    BufferedReader br = new BufferedReader(new InputStreamReader(System.in));
    int t = Integer.parseInt(br.readLine().trim());
    StringBuilder out = new StringBuilder();
    while (t-- > 0) {
        StringTokenizer st = new StringTokenizer(br.readLine());
        long a = Long.parseLong(st.nextToken()), b = Long.parseLong(st.nextToken());
        out.append(gcd(a, b)).append(' ').append(lcm(a, b)).append('\n');
    }
    System.out.print(out);   // buffer the output and print once; much faster than println per line
}
```

```java
static int countEvenDivisors(int n) {
    if (n % 2 != 0) return 0;
    int m = n / 2, count = 0;
    for (int d = 1; (long) d * d <= m; d++) {
        if (m % d == 0) count += (d == m / d) ? 1 : 2;
    }
    return count;
}
```

I cross-checked `countEvenDivisors` against brute force for every n < 500.
::::

### Loop exercises

Five short ones: sum 1 to 100 with `for`; even numbers from 2 to 20 with `while`; ask for a password with `do-while` until it's right; the first multiple of 7 in 1..100 with `break`; even numbers from 1 to 10 with `continue`.

- **Easy to get wrong:** `if (i == 5) break;` prints `1 2 3 4`, not `1 2 4 5` (that's the `continue` example that skips 3).
- A real system never compares plaintext passwords: store a hash (bcrypt, Argon2) and let the library verify it.

::::deep[Solutions to the five short loop exercises]
```java
int sum = 0;
for (int i = 1; i <= 100; i++) sum += i;              // 5050, which is also 100 * 101 / 2

int even = 2;
while (even <= 20) { System.out.print(even + " "); even += 2; }

Scanner in = new Scanner(System.in);
String input;
do {
    System.out.print("Password: ");
    input = in.nextLine();
} while (!"secret".equals(input));                     // compare content with equals, not ==
System.out.println("Logged in!");

for (int i = 1; i <= 100; i++) {
    if (i % 7 == 0) { System.out.println(i); break; }  // 7
}

for (int i = 1; i <= 10; i++) {
    if (i % 2 != 0) continue;                          // skip odd numbers
    System.out.print(i + " ");                         // 2 4 6 8 10
}
```
::::

### Lab 02: a score manager

1. Keep reading scores from 0 to 10 in a `do-while` loop; reject out-of-range values with `continue`; stop on `-1`. Keep a running total and count.
2. A menu driven by `switch`. Option 1: the average rounded to 2 decimals. Option 2: the grade (from 9: Excellent, from 8: Very good, from 6.5: Good, from 5: Average, below 5: Weak). Option 3: exit with `return`.

::::deep[What to notice in Lab 02]
- `continue` inside `do-while` jumps to the **condition** `while (score != STOP)`, not back to the top of the body. When the user types `-1`, the condition is false, so the loop ends without adding `-1` to the total.
- Edge case: if the user types `-1` straight away, `count == 0`; dividing a `double` by zero gives `NaN`, so check first. The menu sits in a loop so you can pick several options.
- What a senior would improve: pull `classify` and the average calculation out so they can be unit-tested (including the boundaries 5, 6.5, 8 and 9). Use an `enum` for grades instead of strings. As the program grows, avoid `return` deep inside `main`: keep `main` as a coordinator and put the logic in methods that return values.
::::

::::deep[Solution to Lab 02 and a sample run]
```java
import java.util.Scanner;

public class Lab02 {
    static final double STOP = -1;

    static String classify(double average) {
        if (average >= 9) return "Excellent";
        else if (average >= 8) return "Very good";
        else if (average >= 6.5) return "Good";
        else if (average >= 5) return "Average";
        else return "Weak";
    }

    public static void main(String[] args) {
        Scanner in = new Scanner(System.in);
        double sum = 0;
        int count = 0;
        double score;

        // Feature 1: read scores until -1
        do {
            System.out.print("Enter a score (0-10, -1 to stop): ");
            String raw = in.nextLine().trim();
            try {
                score = Double.parseDouble(raw);
            } catch (NumberFormatException e) {
                score = Double.NaN;                 // letters, empty input... treated as invalid
            }
            if (score == STOP) continue;            // continue jumps to the while condition, which is false, so we stop
            if (!(score >= 0 && score <= 10)) {     // written this way so NaN also lands here
                System.out.println("Invalid score. Try again.");
                continue;
            }
            sum += score;
            count++;
        } while (score != STOP);

        // Feature 2: the menu
        while (true) {
            System.out.println("===== MENU =====");
            System.out.println("1. Average score");
            System.out.println("2. Grade");
            System.out.println("3. Exit");
            System.out.print("Choice: ");
            switch (in.nextLine().trim()) {
                case "1" -> {
                    if (count == 0) System.out.println("No scores yet.");
                    else System.out.printf("Average: %.2f%n", sum / count);
                }
                case "2" -> {
                    if (count == 0) System.out.println("No scores yet.");
                    else System.out.println("Grade: " + classify(sum / count));
                }
                case "3" -> {
                    System.out.println("Bye!");
                    return;                         // leaves main, which ends the program
                }
                default -> System.out.println("Unknown option.");
            }
        }
    }
}
```

Running it with `9, 5, -3, 11, abc, 8.5, -1` and then choosing `1`, `2`, `7`, `3`. Result: the values `-3`, `11` and `abc` are rejected; the average is `7.50` and the grade is `Good`; option `7` is reported as unknown, and `3` exits.
::::

## Remember

- [ ] `while` checks first, `do-while` runs at least once, `for` packs init; condition; update.
- [ ] After `continue`, `for` runs `i++` but `while` jumps straight to the condition: easy infinite loop.
- [ ] Two nested loops are usually O(n²); don't nest more than three levels.
- [ ] Draw the call stack when `main` calls `total` calls `tax`; recursion too deep throws `StackOverflowError`.
- [ ] Java is only pass-by-value: `swapFirstTwo` changes the array, `reassign` doesn't.
- [ ] Write the LCM as `a / gcd * b`, not `a * b / gcd`.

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

*Introduction to Java Programming and Data Structures* by Y. Daniel Liang (11th edition) is a good book if you want to read further.
