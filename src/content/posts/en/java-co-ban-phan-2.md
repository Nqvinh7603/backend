---
title: "Java basics: loops, methods, the call stack and pass-by-value"
description: "Why a method can change the caller's array but reassigning a parameter changes nothing: the call stack, stack frames and pass-by-value in language-neutral terms, then loops, methods and how to review AI-written code for hidden side effects and deep recursion."
date: 2026-11-17
area: java-core
level: junior
kind: concept
series: backend-fundamentals
tags: [loops, call-stack, variable-scope, pass-by-value, recursion]
---

> **Java basics** series: [1. JVM and JDK](/en/posts/java-co-ban) · [2. Hello World and the three kinds of errors](/en/posts/hello-world-va-ba-loai-loi-java) · [3. Variables and types](/en/posts/bien-va-kieu-du-lieu-java) · [4. Operators and branching](/en/posts/toan-tu-va-re-nhanh-java) · **5. Loops and methods** · [6. Arrays and strings](/en/posts/mang-va-chuoi-java)

:::summary
```mermaid
flowchart LR
  C["Caller: data"] -->|"copies the reference"| F["New frame: arr"]
  C --> H[("Object on the heap")]
  F --> H
  F -. "arr = new ..." .-> N[("New object")]
```

- Every method call pushes a stack frame; arguments are **copied** into the parameters in that frame.
- Java is **strictly pass-by-value**: for objects, the reference is copied, so two variables point at one object.
- Changing the object's contents shows up for the caller; reassigning the parameter doesn't.
- Recursion whose depth grows with the input fills the stack (`StackOverflowError`); Java has no tail-call optimization.
- Loops: `continue` in a `while` can skip the increment; two nested loops are usually O(n²).

**Read on if:** you've seen a "read-only" method change the caller's data, or you're about to review AI-written code with recursion, `while` loops or mutated arguments.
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

## 1. The real problem

An invoicing service calls `applyVat(prices)` to print a VAT-inclusive copy, then saves `prices` to the database. The method mutates the input array, so 3,000 invoices store 110,000 instead of 100,000. The same week, `clear(cart)` does `cart = new ArrayList<>()` and the cart still holds 3 items.

## 2. Why it happens

**Key idea:** a call creates a new frame and **copies** each argument's value into it. For an object that value is a reference: caller and callee see one object through two separate variables.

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

| What the method does | Does the caller see it | Example |
| --- | --- | --- |
| Reassigns a primitive parameter | No | `swap(int a, int b)` |
| Changes the object through the reference | **Yes** | `prices[i] = ...`, `list.sort(...)` |
| Points the parameter at another object | No | `cart = new ArrayList<>()` |
| Returns a new value | Only if the caller uses it | `return withVat(prices)` |

Picture it: you hand someone a photocopy of your address. If they repaint the house, you see it; if they edit the address on the paper, your house doesn't move.

This isn't specific to Java: JavaScript and Python ("call by sharing") behave the same; C# and C++ pass a real reference only when you say so with `ref` or `&`.

Each thread's stack has a fixed size (1–2 MB by default), so recursion whose depth grows with the input will overflow it.

## 3. Mental model

**Key idea:** for each parameter, ask "does this method read it, change it in place, or return a new one?" and let the name answer. For each loop or recursion, ask "what guarantees it stops, and after how many steps?".

| Choice | Use when | Don't use when |
| --- | --- | --- |
| Mutate the input in place | large data, the name says so (`sortInPlace`), the caller owns the object | the caller still needs the original, the input may be `List.of(...)` |
| Return a new object | the default for business code | million-element arrays on a measured hot path |
| Recursion | depth is small and bounded (balanced tree, ~log n) | depth grows with the input, the data may contain cycles |
| Loop + explicit stack (`ArrayDeque`) | walking a tree or graph as deep as the data says | the recursion is already short and clear |
| Indexed `for` | you need the position, or walk two arrays together | you just read each element: for-each |
| Two nested loops | n is small (a few thousand) | n = 10⁵: 10¹⁰ operations, switch to a `HashMap` or sorting |

This is the groundwork for the [data structures](/en/posts/cau-truc-du-lieu) and [algorithms](/en/posts/thuat-toan-co-ban) posts.

## 4. In Java

**Key idea:** three tiny methods prove pass-by-value; the rest is loop, method and scope syntax to look up when you need it.

```java
static void swap(int a, int b) { int t = a; a = b; b = t; }                       // swaps only the copies
static void swapFirstTwo(int[] arr) { int t = arr[0]; arr[0] = arr[1]; arr[1] = t; } // changes the shared object
static void reassign(int[] arr) { arr = new int[]{0, 0}; }                          // changes only the copied reference

int x = 1, y = 2;
swap(x, y);              // x = 1, y = 2: unchanged

int[] data = {10, 20};
swapFirstTwo(data);      // data = [20, 10]: changed, both variables point to the same array
reassign(data);          // data is still [20, 10]

int i = 0;
while (i < 10) {
    if (i % 2 == 0) continue;   // BUG: i never increases again, infinite loop
    i++;
}
```

Other languages: Go copies structs, while slices share their backing array; Node.js and Python behave like Java; C# needs `ref`. I ran the code in sections 4 and 6 on JDK 21.

::::deep[Loops: while, do-while, for, for-each and nesting]
Wrap the statements that repeat in a loop instead of copying them; every loop needs a stop condition and a statement that changes it.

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

- `do-while` fits the "keep asking until the input is valid" pattern.
- *Off-by-one*: out by exactly one.
- An empty body like `while (!ready()) ;` is *busy-waiting*: the CPU spins just to ask "done yet?".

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

```java
for (int i = 1; i <= 9; i++) {
    for (int j = 1; j <= i; j++) {
        System.out.printf("%d×%d=%-3d", j, i, i * j);
    }
    System.out.println();
}
```

The inner print runs `1 + 2 + … + 9 = 45` times, which is n(n+1)/2: O(n²). Don't nest more than three levels; extract a method or change the algorithm (a `HashMap`, sorting...). With n = 10⁵, two nested loops mean 10¹⁰ operations, which won't finish in time. The full 9×9 multiplication grid is practice exercise 3 below.
::::

::::deep[break, continue, labels and two predict-the-output examples]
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

:::pitfall[`continue` in a `while` loop can skip the increment and loop forever]{level=junior}
After `continue`, `while`/`do-while` jumps straight to the condition, whereas `for` runs `i++` first and then checks. An increment at the end of a `while` body means an infinite loop (see the code at the top of section 4).
:::
::::

::::deep[Methods: the parts, signatures, static]
Group code that does **one thing** into a method so it's reusable, readable and testable; in Java every "function" is a **method** because it lives inside a class.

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

::::deep[The call stack, stack frames and variable scope]
Each call pushes a **stack frame** (parameters, local variables, return address) onto the thread's stack and pops it when done: LIFO (last in first out).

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

The stack size per thread is set with `-Xss`; the default depends on the platform. The JDK 25 `java` command reference lists 1024 KB for Linux/x64 and macOS/x64, 2048 KB for Linux/AArch64 and macOS/AArch64, and says Windows depends on virtual memory. The old version of this post said "roughly 512 KB – 1 MB", which no longer holds on AArch64 machines. Recursion that goes too deep throws `StackOverflowError`.

| Consequence | Details |
| --- | --- |
| Locals are per thread | They live on the stack, no synchronization needed; objects live on the heap and can be shared |
| Stack traces | The top line is the most recently pushed frame |
| Virtual threads (Java 21) | The JVM keeps their stacks on the heap, so you can have millions; the frame model is unchanged |
| A stack of plates | The last one put on is the first one taken off |

A local variable (parameters included) lives only inside the method or `{}` block that declares it. A variable declared in `for (int i...)` exists only in that loop; Java **forbids shadowing** a local still in scope. Locals captured by a lambda or an anonymous class must be *effectively final* (assigned exactly once).

```java
static void demo() {
    for (int i = 0; i < 3; i++) { }
    for (int i = 0; i < 3; i++) { }   // OK: separate scopes
    int i = 10;                       // OK: the loop variables are out of scope
    // for (int i = 0; ...) { }       // ERROR: i already exists in this scope
}
```
::::

::::deep[Pass-by-value: the pitfall and mutating arguments]
:::pitfall[Java is always pass-by-value, even for objects]{level=junior}
Primitives: the number is copied; arrays and objects: the **reference** is copied. `swap(x, y)` changes nothing, `swapFirstTwo(data)` changes the array, `reassign(data)` doesn't (code at the top of section 4).
:::

:::tradeoff[Mutating an argument vs returning a new value]{level=mid}
A method that quietly mutates an array or list the caller passed in has a *side effect* that breeds bugs: return a new object, or say so in the name (`sortInPlace`).
:::

With real pass-by-reference, `arr = new int[]{0, 0}` would make the caller's `data` point to the new array; it doesn't, so Java passes by value. *Side effect*: changing state outside the method. The Java spec (JLS §15.12.4.5) describes a method call as creating a new frame and assigning the argument values to newly created parameter variables; no step binds a parameter to the caller's own variable.
::::

::::deep[Syntax practice, exercises 1–3: read until 0, addition quiz, multiplication grid]
All solutions were run on JDK 21.

**1. Read numbers until 0, then print the sum.**

**2. Addition quiz:** generate two random numbers, ask for the sum until it's right.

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

**3. Print the 9×9 multiplication grid**: a title line, a header row 1 … 9, a horizontal rule, then nine rows `i |` followed by `i×1 … i×9`. The innermost print runs 9 × 9 = 81 times: O(n²).

A follow-up question: with `for (int i = 0; i < 10; i++)` around `for (int j = 0; j < i; j++)`, how many times does the inner print run? The inner loop runs 0, 1, …, 9 times, so `0 + 1 + … + 9 = 45`, exactly the number of cells in the triangular table above.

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

::::deep[Algorithm practice, exercises 4–9: gcd, palindrome, primes, hex, LCM, even divisors]
**4. GCD of two numbers** (16 and 24 give 8). Euclid: `gcd(a, b) = gcd(b, a mod b)`, stopping when `b = 0`. O(log min(a, b)); trying every candidate from min(a, b) downwards is O(n), far slower for 9-digit numbers.

**5. Palindromes** (same both ways): `noon` and `et4554te` are true, `radix` is false. Use *two pointers* (one from the start, one from the end, moving inwards): O(n) time, O(1) extra memory.

**6. Print the first 50 primes.** **A common example starts "1, 2, 3, 5…", but 1 is not prime**: a prime is greater than 1 and has exactly two divisors, 1 and itself. If you need every prime below a large N, use the **sieve of Eratosthenes**, O(N log log N).

**7. Hex to decimal.** Left to right, compute `result = result * 16 + digit` at each step (Horner's method). At work, use `Integer.parseInt("1A", 16)`; write it yourself to understand the algorithm.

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

**8. GCD and LCM for several pairs** (at most 9 digits; the first line is the test count). Sample: input `2` / `12 34` / `1234 5678` gives output `2 204` / `2 3503326`.

:::pitfall[`a * b / gcd(a, b)` can overflow: divide before multiplying]{level=mid}
The LCM of two 9-digit numbers can reach about 10¹⁸: it fits in a `long`, but the intermediate product `a * b` can overflow. **Divide before multiplying**: `static long lcm(long a, long b) { return a / gcd(a, b) * b; }`, not `a * b / gcd`.
:::

**9. Count the even divisors of N (N ≤ 10⁹, up to 100 test cases).** Checking 1 to N is 10⁹ × 100 operations, far too slow.

An odd N has no even divisors. For an even N, every even divisor has the form `2k` where `k` divides `N/2`, so you only count the divisors of `N/2`, in O(√N). Sample: N = 9 gives 0 (9 is odd) and N = 8 gives 3 (the even divisors 2, 4 and 8).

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

::::deep[Five short loop exercises]
Five short ones: sum 1 to 100 with `for`; even numbers from 2 to 20 with `while`; ask for a password with `do-while` until it's right; the first multiple of 7 in 1..100 with `break`; even numbers from 1 to 10 with `continue`.

- **Easy to get wrong:** `if (i == 5) break;` prints `1 2 3 4`, not `1 2 4 5` (that's the `continue` example that skips 3).
- A real system never compares plaintext passwords: store a hash (bcrypt, Argon2) and let the library verify it.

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

::::deep[Lab 02: a score manager, what to notice, and the solution]
1. Keep reading scores from 0 to 10 in a `do-while` loop; reject out-of-range values with `continue`; stop on `-1`. Keep a running total and count.
2. A menu driven by `switch`. Option 1: the average rounded to 2 decimals. Option 2: the grade (from 9: Excellent, from 8: Very good, from 6.5: Good, from 5: Average, below 5: Weak). Option 3: exit with `return`.

- `continue` inside `do-while` jumps to the **condition** `while (score != STOP)`, not back to the top of the body. When the user types `-1`, the condition is false, so the loop ends without adding `-1` to the total.
- Edge case: if the user types `-1` straight away, `count == 0`; dividing a `double` by zero gives `NaN`, so check first. The menu sits in a loop so you can pick several options.
- What a senior would improve: pull `classify` and the average calculation out so they can be unit-tested (including the boundaries 5, 6.5, 8 and 9). Use an `enum` for grades instead of strings. As the program grows, avoid `return` deep inside `main`: keep `main` as a coordinator and put the logic in methods that return values.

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

::::deep[References]
- The `java` command, the `-Xss` option and per-platform default stack sizes (JDK 25): [docs.oracle.com/en/java/javase/25/docs/specs/man/java.html](https://docs.oracle.com/en/java/javase/25/docs/specs/man/java.html)
- JLS §15.12.4.5, creating the frame and passing arguments: [docs.oracle.com/javase/specs/jls/se25/html/jls-15.html](https://docs.oracle.com/javase/specs/jls/se25/html/jls-15.html#jls-15.12.4.5)
- Virtual threads, JEP 444 (JDK 21): [openjdk.org/jeps/444](https://openjdk.org/jeps/444)
::::

## 5. Working with AI

**Key idea:** AI writes loops and small methods fast, but often mutates an argument while claiming "the input is unchanged", and often picks recursion for data of arbitrary depth.

**Hand to the AI:** generating edge-case tests for loops (0, 1, n elements), converting recursion to a loop with an `ArrayDeque`, spotting the repeating frame in a long stack trace.

**Check yourself in AI-written code:**

- [ ] If the method calls `sort`, `add`, `remove`, `set` or assigns `arr[i]` on a parameter, its name says "in place".
- [ ] A test calls the method and asserts the caller's input is unchanged.
- [ ] Passing `List.of(...)` doesn't make the method throw `UnsupportedOperationException`.
- [ ] Reassigning a parameter (`list = new ...`) isn't used as a way to "return" something to the caller.
- [ ] Every `while` loop changes its condition on **every** path, including the `continue` path.
- [ ] Recursion has a depth bound based on real data, and cycle protection (a `visited` set) if the data is a graph.
- [ ] No nested loops over data that can reach 10⁵ elements.

**Sample prompt:**

```text
The method below receives a List<Order> from a controller and returns a report.
1. List every place it changes an object the caller passed in (sort, add, remove, set, field writes).
2. For each one, say whether the caller sees the change and why (Java is pass-by-value).
3. Is there a loop that might not stop, or recursion whose depth grows with the input?
4. Write JUnit tests: call it with List.of(...) and with an ArrayList, and assert the input is unchanged.
Don't change the code until I agree with the list above.
```

## 6. Exercises for the AI era

**Key idea:** train judgment: find the side effect an AI hid, choose between recursion and a loop, read a stuck job.

### Exercise 1: Review the `topThree` an AI wrote

An AI produced this method with the note "pure function, doesn't modify the input list". Find the bug, name a test that proves it, and fix it.

```java
static List<Integer> topThree(List<Integer> scores) {
    Collections.sort(scores, Collections.reverseOrder());
    return scores.subList(0, Math.min(3, scores.size()));
}
```

::::deep[Solution to Exercise 1: an in-place sort, and subList is a view]
Three bugs, one root cause: the method works on the very object the caller passed in.

- `Collections.sort` sorts **the caller's list**: `[5, 9, 1, 7]` becomes `[9, 7, 5, 1]` after the call.
- `subList` isn't a copy but a view on the original list: if the caller `add`s an element and then reads the result, it throws `ConcurrentModificationException`.
- If the caller passes `List.of(5, 9, 1)`, `sort` throws `UnsupportedOperationException`.

The proving test: build `new ArrayList<>(List.of(5, 9, 1, 7))`, call the method, `assertEquals(List.of(5, 9, 1, 7), scores)`; add a second test with `List.of(...)`.

```java
static List<Integer> topThree(List<Integer> scores) {
    return scores.stream().sorted(Comparator.reverseOrder()).limit(3).toList();
}
// [5, 9, 1, 7] -> [9, 7, 5], the input is still [5, 9, 1, 7]
```

I ran both the buggy and the fixed version on JDK 21: the buggy one printed `[9, 7, 5, 1] [9, 7, 5]`, then threw `ConcurrentModificationException` and `UnsupportedOperationException` as described.
::::

### Exercise 2: Choose between recursion and a loop

A `category(id, parent_id)` table imported from a partner's file has parent chains up to 40,000 levels deep, and sometimes a row points at itself. You need `depth(id)`. The AI offers two designs: **recursion** `1 + depth(parent)` and a **loop** that walks `parent_id` upwards with a `visited` set. Choose, explain, and say when the choice flips.

::::deep[Solution to Exercise 2]
Choose the **loop with `visited`**. The depth grows with the data (40,000 levels), each thread's stack has a fixed size (1–2 MB by default) and Java has no tail-call optimization, so recursion is likely to overflow. On JDK 21 with 40,000 levels, the recursive version threw `StackOverflowError` and the loop returned 39999. A row pointing at itself makes the recursion run until the stack overflows; the loop with `visited` detects the cycle and throws a clear error.

```java
static int depth(Map<Integer, Integer> parentOf, int id) {
    Set<Integer> visited = new HashSet<>();
    int d = 0;
    for (Integer cur = parentOf.get(id); cur != null; cur = parentOf.get(cur)) {
        if (!visited.add(cur)) throw new IllegalStateException("Parent cycle at " + cur);
        d++;
    }
    return d;
}
```

The choice flips when you control the tree and its depth is small and bounded (a 3-level menu, a balanced tree at ~log n): recursion is shorter and clearer there. If the data lives in the database, consider `WITH RECURSIVE` with a depth limit, or store `depth` on write. Raising `-Xss` only pushes the problem further out.
::::

### Exercise 3: Read an incident: the import job that never finishes

A CSV import has run for 40 minutes (normally 2), one CPU core at 100%, and the log stopped at "processed 1200 rows". Three thread dumps 10 seconds apart all show `import-1` `RUNNABLE` at `ImportJob.java:58`:

```java
int i = 0;
while (i < rows.size()) {
    String row = rows.get(i);
    if (row.isBlank()) continue;   // line 58
    save(parse(row));
    i++;
}
```

Diagnose it, say what you do in the first 15 minutes, and give the root fix.

::::deep[Solution to Exercise 3]
**Diagnosis:** row 1201 of the file is blank. `continue` in a `while` jumps straight to the condition and skips `i++`, so the loop spins on the same row forever: one core at 100%, no more log lines, and every dump shows `RUNNABLE` on the same line. That's the signature of a busy loop, not of waiting on I/O (then the thread would be `WAITING` or sitting in socket code).

**First 15 minutes:** stop the job, strip blank lines from the input file and rerun, since the current code only breaks on blank lines.

**Root fix:** use a loop whose increment always runs, or filter first:

```java
for (String row : rows) {
    if (row.isBlank()) continue;   // for-each always moves to the next element
    save(parse(row));
}
```

Add tests with blank lines in the middle and at the end, and give the job a timeout so it alerts earlier next time.
::::

## Remember

- [ ] Explain why `swapFirstTwo` changes the caller's array but `reassign` doesn't.
- [ ] Draw the call stack when `main` calls `total` calls `tax`; know that recursion too deep throws `StackOverflowError`.
- [ ] Choose between recursion and a loop based on the data's maximum depth.
- [ ] Spot an infinite loop caused by `continue` in a `while` from a thread dump.
- [ ] Two nested loops are usually O(n²); don't nest more than three levels. Write the LCM as `a / gcd * b`, not `a * b / gcd`.
- [ ] When reviewing AI-written code, find every place it mutates an argument and ask for a test proving the input is unchanged.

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
