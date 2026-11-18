---
title: "Java Collections: List, Set and Map"
description: "The part of the Java Collections Framework you use every day: choosing List, Set, Map or Queue, ArrayList, the Collections utility class, HashSet and how it spots duplicates, and HashMap with modern Map methods like merge and computeIfAbsent."
date: 2026-11-17
area: dsa
level: junior
kind: concept
series: backend-fundamentals
tags: [java-collections, arraylist, hashset, hashmap, equals-hashcode]
---

> **Data structures** series: [1. Arrays, linked lists, stacks, queues](/en/posts/cau-truc-du-lieu) · **2. List, Set, Map** · [3. TreeMap, Comparator, iterators](/en/posts/treemap-comparator-va-iterator) · [4. Inside ArrayList and HashMap](/en/posts/java-collections-ben-trong-jdk)

[Part 1](/en/posts/cau-truc-du-lieu) covered arrays, linked lists, stacks and queues at the concept level. This part is the API every Java codebase uses: the **Java Collections Framework**. It walks through the `Collection`/`Map` interface tree and how to choose an interface, `ArrayList`, the `Collections` utility class, `HashSet` and how it decides whether two elements are duplicates, and `HashMap` with the convenience methods added in Java 8 (`merge`, `computeIfAbsent` and friends). It ends with exercises using `ArrayList`, `HashMap` and `HashSet`.

Read part 1 first. Ordered data (`TreeSet`, `TreeMap`, `Comparator`) and iterators are in [part 3](/en/posts/treemap-comparator-va-iterator); how `ArrayList` grows and how `HashMap` hashes and resizes is in [part 4](/en/posts/java-collections-ben-trong-jdk).

## 1. The Java Collections Framework

Java has two families of containers:

- **Collection**: holds a group of elements (`List`, `Set`, `Queue`/`Deque`).
- **Map**: holds key/value pairs. `Map` does **not** extend `Collection`.

```mermaid
flowchart TB
  Iterable --> Collection
  Collection --> List
  Collection --> Set
  Collection --> Queue
  Queue --> Deque
  List --> ArrayList
  List --> LinkedList
  List --> Vector --> Stack
  Deque --> ArrayDeque
  Deque --> LinkedList
  Queue --> PriorityQueue
  Set --> HashSet --> LinkedHashSet
  Set --> SortedSet --> TreeSet
  Map --> HashMap --> LinkedHashMap
  Map --> SortedMap --> TreeMap
```

Pick the interface by asking what property your data has:

| Interface | What it guarantees | Use it when | Real-world example | Usual class |
| --- | --- | --- | --- | --- |
| `List` | Ordered, indexed, duplicates allowed | You need insertion order or access by position | Students in sign-up order | `ArrayList` |
| `Set` | No duplicates (by `equals` or by `compareTo`) | You need uniqueness or "have I seen this?" | Registered emails, employee IDs | `HashSet`, `LinkedHashSet`, `TreeSet` |
| `Map` | Key/value pairs, unique keys | You look things up by key | Phone book number → name, cart product ID → quantity | `HashMap`, `LinkedHashMap`, `TreeMap` |
| `Queue`/`Deque` | Removal in FIFO, LIFO or priority order | You process items one at a time | Outgoing email queue, "Back" history | `ArrayDeque`, `PriorityQueue` |

A good habit: declare variables with the **interface** (`List<String> names = new ArrayList<>()`), not the concrete class. Everything after that line depends only on the `List` contract, so switching implementations (say, to `CopyOnWriteArrayList`) is a one-line change.

### 1.1. Collection and List

- `Collection` is the root interface: `add`, `remove`, `contains`, `size`, `isEmpty`, `iterator`, `stream`...
- `List` extends `Collection` with elements that are **ordered** and **may repeat**. It adds positional methods: `get(i)`, `set(i, e)`, `add(i, e)`, `remove(i)`, `indexOf`, `lastIndexOf`, `subList`.

Besides single-element methods, `Collection` has a set of **bulk operations** that take a whole other collection. The first four return a `boolean` meaning "did **this collection change**", not "did it succeed":

| Method | What it does | Set-theory equivalent |
| --- | --- | --- |
| `addAll(c)` | Adds every element of `c` | Union (for a `Set`) |
| `containsAll(c)` | Does it contain **every** element of `c` (read-only) | Subset check |
| `removeAll(c)` | Removes every element that is in `c` | Difference `A \ B` |
| `retainAll(c)` | Keeps only the elements that are in `c` | Intersection `A ∩ B` |
| `clear()` | Removes everything | |
| `toArray()` / `toArray(T[])` | Copies into an array | |
| `equals(o)` | Compares content per the sub-interface's contract | |

```java
List<String> backend  = new ArrayList<>(List.of("java", "sql", "git", "docker"));
List<String> frontend = List.of("js", "git", "docker", "css");

List<String> common = new ArrayList<>(backend);
common.retainAll(frontend);                         // true, common = [git, docker]

List<String> onlyBackend = new ArrayList<>(backend);
onlyBackend.removeAll(new HashSet<>(frontend));     // [java, sql]

backend.containsAll(List.of("java", "git"));        // true

Object[] raw     = backend.toArray();                // Object[], can't be cast to String[]
String[] typed   = backend.toArray(new String[0]);   // String[]
String[] typed11 = backend.toArray(String[]::new);   // Java 11+, shorter

new ArrayList<>(List.of(1, 2)).equals(new LinkedList<>(List.of(1, 2))); // true: List compares elements in order
List.of(1, 2).equals(List.of(2, 1));                                     // false
```

Note that bulk operations **modify the collection you call them on**. Copy it first if you need the original, as above; calling `retainAll` on a `List.of(...)` throws `UnsupportedOperationException`.

:::pitfall[`removeAll`/`retainAll` with a large List argument can be O(n·m)]{level=mid}
`a.removeAll(b)` walks every element of `a` and calls `b.contains(x)`. If `b` is an `ArrayList`, each `contains` is O(m), so the whole call is O(n·m): two lists of 100,000 elements means about 10¹⁰ comparisons and a request that hangs for tens of seconds. The fix is to wrap the argument in `new HashSet<>(b)` (O(m) to build, then O(1) per `contains`), giving O(n + m) overall, provided the elements have correct `equals`/`hashCode`. The same applies to `retainAll` and `containsAll`.
:::

### 1.2. ArrayList

`ArrayList` is the dynamic-array implementation of `List`. Three (really four) ways to iterate:

```java
List<String> names = new ArrayList<>(List.of("An", "Binh", "Chi"));

for (int i = 0; i < names.size(); i++) {        // 1. by index
    System.out.println(names.get(i));
}
for (String name : names) {                      // 2. enhanced for
    System.out.println(name);
}
Iterator<String> it = names.iterator();          // 3. Iterator
while (it.hasNext()) {
    String name = it.next();
    if (name.startsWith("B")) it.remove();       // the safe way to remove while iterating
}
names.forEach(System.out::println);              // 4. forEach + lambda (Java 8+)
```

:::pitfall[Removing inside an enhanced for loop throws `ConcurrentModificationException`]{level=junior}
A classic trap: calling `names.remove(...)` (e.g. on an `ArrayList`) **inside** an enhanced for loop throws `ConcurrentModificationException`. Use `iterator.remove()` or `names.removeIf(n -> n.startsWith("B"))`.
:::

:::pitfall[`list.remove(1)` on a `List<Integer>` removes by index, not by value]{level=junior}
On a `List<Integer>`, `list.remove(1)` removes the element at **index 1**; you need `list.remove(Integer.valueOf(1))` to remove the **value 1**.
:::

### 1.3. The Collections utility class

`java.util.Collections` (with an **s**) holds static helpers for collections:

```java
List<Integer> nums = new ArrayList<>(List.of(5, 3, 8, 1, 3));
Collections.sort(nums);                         // [1, 3, 3, 5, 8]
Collections.reverse(nums);                      // [8, 5, 3, 3, 1]
Collections.shuffle(nums);
int max = Collections.max(nums);                // 8
int freq = Collections.frequency(nums, 3);      // 2
Collections.swap(nums, 0, 1);
List<Integer> readOnly = Collections.unmodifiableList(nums);
List<Integer> syncList = Collections.synchronizedList(new ArrayList<>());
List<String> fives = Collections.nCopies(5, "x");
```

A few more you'll reach for:

```java
List<Integer> nums = new ArrayList<>(List.of(5, 1, 4, 2, 3));
Collections.sort(nums, Collections.reverseOrder());   // [5, 4, 3, 2, 1], sort with a Comparator
int min = Collections.min(nums);                      // 1 (min/max also take a Comparator)
String shortest = Collections.min(List.of("pear", "fig", "banana"),
                                  Comparator.comparing(String::length)); // "fig"

Collections.sort(nums);                               // [1, 2, 3, 4, 5]
int idx = Collections.binarySearch(nums, 4);          // 3; the list must already be sorted
int miss = Collections.binarySearch(nums, 9);         // -6 = -(insertion point) - 1

List<Integer> dest = new ArrayList<>(Collections.nCopies(nums.size(), 0));
Collections.copy(dest, nums);                         // dest = [1, 2, 3, 4, 5]
Collections.fill(dest, -1);                           // [-1, -1, -1, -1, -1]
boolean noCommon = Collections.disjoint(List.of(1, 2), Set.of(3, 4)); // true: no element in common
```

- `Collections.sort(list, comparator)` is the same as `list.sort(comparator)`; since Java 8 prefer the latter. Under the hood it's TimSort, which is stable; see [merge sort and quick sort](/en/posts/thuat-toan-co-ban-phan-2).
- `Collections.reverseOrder()` returns a **Comparator** that reverses natural ordering; `reverseOrder(cmp)` reverses an existing comparator. Don't confuse it with `Collections.reverse(list)`, which flips element positions.
- `Collections.binarySearch` is only correct on a list sorted in the same order; the algorithm itself is covered in [binary search](/en/posts/de-quy-va-tim-kiem-nhi-phan).

:::pitfall[`Collections.copy` needs a destination with enough **size**; capacity doesn't count]{level=junior}
`Collections.copy(dest, src)` overwrites positions with `dest.set(i, ...)`, so `dest.size()` must be ≥ `src.size()`. `new ArrayList<>(10)` has a **capacity** of 10 but a size of 0, so `Collections.copy(new ArrayList<>(10), src)` throws `IndexOutOfBoundsException: Source does not fit in dest`. For a fresh copy write `new ArrayList<>(src)` or `List.copyOf(src)` (immutable); use `copy` only when you really mean to overwrite a list that already has elements.
:::

### 1.4. The Stack class and Queue

- `java.util.Stack`: `push`, `pop`, `peek`, `empty`, `search`.

```java
Stack<Integer> st = new Stack<>();
st.push(1); st.push(2); st.push(3);   // 3 is on top
st.search(3);   // 1  (the top is distance 1, counting from 1)
st.search(1);   // 3  (the bottom)
st.search(9);   // -1 (absent)
st.empty();     // false, the legacy name from Java 1.0
st.isEmpty();   // false, inherited from Vector, same meaning
```

:::til[`Stack.search` returns a 1-based distance from the top, not an index]{level=junior}
`search(o)` returns where `o` sits counting from the **top** of the stack, starting at **1** (the top is 1), or `-1` if it's absent; it compares with `equals`. After `push(1)`, `push(2)`, `push(3)`, `search(3) == 1` and `search(1) == 3`. That's very different from `indexOf` (inherited from `Vector`, counting from the bottom, starting at 0): `indexOf(3) == 2`. `empty()` is `Stack`'s legacy name; `isEmpty()` comes from `Vector`/`Collection`, and both give the same answer. `ArrayDeque` has no `search`; use `contains` or walk it yourself.
:::
- `Queue` is an interface; common implementations are `ArrayDeque`, `LinkedList`, `PriorityQueue` (removes by priority, not FIFO), and the `BlockingQueue` family for concurrency.

### 1.5. Set and HashSet

`Set` extends `Collection` but **forbids duplicates**: there are never two elements `e1`, `e2` with `e1.equals(e2)`.

:::pitfall[Overriding `equals` without `hashCode` lets a HashSet hold duplicates]{level=junior}
`HashSet` is the most common implementation. For it to treat two objects as "the same" the way you intend, the class must override **both** `equals()` **and** `hashCode()`. Override only `equals` and two equal objects can land in different buckets and both stay in the set.
:::

```java
// a record generates equals/hashCode from all its components
record Email(String value) {}

Set<Email> emails = new HashSet<>();
emails.add(new Email("a@x.com"));
emails.add(new Email("a@x.com"));
System.out.println(emails.size()); // 1
```

Alternatives: `LinkedHashSet` keeps insertion order, `TreeSet` keeps sorted order (O(log n)).

**What happens when you add to a `HashSet`.** A `HashSet` is really a `HashMap` that only uses the keys, so `set.add(x)` goes through the same four steps as `HashMap.put`:

1. Call `x.hashCode()` to get an integer.
2. Turn that integer into a **bucket** in the hash table. If the bucket is empty, put `x` there and you're done.
3. If the bucket already holds elements (a collision), walk through them.
4. Call `equals` against each one. If any is `equals` to `x`, it's a duplicate and **nothing is added** (`add` returns `false`); otherwise `x` joins the bucket.

`hashCode` decides where to look; `equals` decides whether it's a duplicate. Some beginner material claims that without `hashCode` "every element ends up in one bucket". That's wrong: `Object`'s default `hashCode` is based on identity and spreads objects out nicely. The real bug is that two objects that are **equal** by `equals` get different hashes, land in different buckets, and the set keeps **both**. The hash table details (bit mixing, treeification, resizing) are in [part 4](/en/posts/java-collections-ben-trong-jdk).

The three `Set` implementations side by side:

| | `HashSet` | `LinkedHashSet` | `TreeSet` |
| --- | --- | --- | --- |
| Inside | Hash table | Hash table + doubly linked list | Red-black tree |
| Iteration order | Not guaranteed | Insertion order | Ascending by `compareTo`/comparator |
| Duplicates decided by | `hashCode` + `equals` | `hashCode` + `equals` | `compareTo`/`compare` |
| `null` element | One | One | No (natural ordering throws `NullPointerException`) |
| `add`/`contains`/`remove` | O(1) average | O(1) average | O(log n) |

Default to `HashSet`; use `LinkedHashSet` when output must follow insertion order; use `TreeSet` when you need sorting or questions like "smallest element above x" (see [part 3](/en/posts/treemap-comparator-va-iterator)).

### 1.6. Map and HashMap

A `Map` stores key/value pairs with unique keys and lets you fetch a value by key very quickly. Key methods: `put`, `get`, `getOrDefault`, `containsKey`, `remove`, `keySet`, `values`, `entrySet`, `putIfAbsent`, `merge`, `computeIfAbsent`.

`HashMap` is by far the most used implementation. [Part 4](/en/posts/java-collections-ben-trong-jdk) explains how it works inside (buckets, hashing, treeification, resizing).

Since Java 8, `Map` has a group of methods that replace the "`get`, check for `null`, then `put`" dance:

```java
Map<String, Integer> stock = new HashMap<>();

stock.getOrDefault("apple", 0);              // 0; does NOT write anything into the map
stock.putIfAbsent("apple", 10);              // puts only if the key is absent (or mapped to null)
stock.merge("apple", 5, Integer::sum);       // present, so add: apple=15
stock.merge("pear", 3, Integer::sum);        // absent, so put 3
stock.compute("apple", (k, v) -> v == null ? 1 : v * 2);   // recompute from the old value

// Group by key (a multimap) without any if
Map<String, List<String>> byDept = new HashMap<>();
byDept.computeIfAbsent("dev", k -> new ArrayList<>()).add("An");
byDept.computeIfAbsent("dev", k -> new ArrayList<>()).add("Binh");   // {dev=[An, Binh]}

// Iterate: entrySet gives key and value together, with no extra get per element
for (Map.Entry<String, Integer> e : stock.entrySet()) {
    System.out.println(e.getKey() + " = " + e.getValue());
}
stock.entrySet().removeIf(e -> e.getValue() == 0);   // safe removal while iterating
```

A few details people miss:

- A `merge`/`compute`/`computeIfPresent` function that returns `null` **removes** the entry. `merge("pear", -3, (a, b) -> a + b == 0 ? null : a + b)` removes `pear` once it reaches 0.
- Iterating `keySet()` and calling `get(key)` inside the loop hashes every key twice; on a `TreeMap` it adds another O(log n) lookup. Use `entrySet()` or `forEach((k, v) -> ...)`.
- The mapping function passed to `computeIfAbsent` must not modify the same map. Memoizing a recursive Fibonacci with `memo.computeIfAbsent(n, k -> fib(k - 1) + fib(k - 2))` throws `ConcurrentModificationException` on a `HashMap` since Java 9 (on a `ConcurrentHashMap` it may hang or throw `IllegalStateException`). Compute the value first, then `put` it.

## Exercises

### Exercise 1: Manage a list of numbers with ArrayList

Task: a program that lets the user add, update, delete and view a collection of numbers.

```java
import java.util.ArrayList;
import java.util.List;
import java.util.Scanner;

public class NumberManager {
    public static void main(String[] args) {
        List<Integer> numbers = new ArrayList<>();
        Scanner in = new Scanner(System.in);
        while (true) {
            System.out.print("1-Add 2-Update 3-Delete 4-Show 0-Exit: ");
            int choice = in.nextInt();
            switch (choice) {
                case 1 -> {
                    System.out.print("Value: ");
                    numbers.add(in.nextInt());
                }
                case 2 -> {
                    System.out.print("Index and new value: ");
                    int idx = in.nextInt(), val = in.nextInt();
                    if (idx >= 0 && idx < numbers.size()) numbers.set(idx, val);
                    else System.out.println("Invalid index");
                }
                case 3 -> {
                    System.out.print("Value to delete: ");
                    // box it so we call remove(Object), not remove(int index)
                    boolean removed = numbers.remove(Integer.valueOf(in.nextInt()));
                    System.out.println(removed ? "Deleted" : "Not found");
                }
                case 4 -> System.out.println(numbers);
                case 0 -> { return; }
                default -> System.out.println("Unknown option");
            }
        }
    }
}
```

### Exercise 2: Count word frequency with HashMap

Task: read a paragraph, count how many times each word appears and print the result.

```java
static Map<String, Integer> countWords(String text) {
    Map<String, Integer> counts = new TreeMap<>();      // TreeMap so the output is alphabetical
    for (String word : text.toLowerCase().split("[^\\p{L}\\p{N}]+")) {
        if (word.isEmpty()) continue;
        counts.merge(word, 1, Integer::sum);           // absent -> 1, present -> +1
    }
    return counts;
}
// "Java is fun. Java, is it? fun fun" -> {fun=3, is=2, it=1, java=2}
```

Things to watch: normalize case, split on anything that **isn't** a letter or digit (`\p{L}` also matches accented letters), and use `merge` instead of a `containsKey` + `put` pair. If you only need counts and not ordering, `HashMap` is faster. With streams: `Collectors.groupingBy(w -> w, Collectors.counting())`.

### Exercise 3: Count distinct values with HashSet

Task: count how many different values a sequence contains, e.g. `1, 2, 2, 3, 4, 5, 4` has 5 distinct numbers.

```java
static int countDistinct(int[] nums) {
    Set<Integer> seen = new HashSet<>();
    for (int n : nums) seen.add(n);   // duplicate adds are ignored
    return seen.size();
}
// or: Arrays.stream(nums).distinct().count()
```

O(n) time, O(n) extra memory. If extra memory isn't allowed, sort and count how often the value changes: O(n log n).

### Exercise 4: `ArrayList<Student>` by index and `HashSet<Product>` by ID

Task (paraphrased), two small exercises from the Hỏi Dân IT material:

- (a) A `Student(name, age)` record printed as `Name: <name>, Age: <age>`. Add three students to an `ArrayList` and print; insert one at **index 1** and print; remove the student at **index 0** and print.
- (b) A `Product(id, name, price)` class with getters/setters and overridden `toString`, `equals` and `hashCode`. Add five products to a `HashSet`, one of them with a **duplicate ID** but a different name/price and one a full duplicate; print the set; then remove the product with ID 3.

```java
import java.util.*;

public class StudentProduct {

    record Student(String name, int age) {
        @Override
        public String toString() { return "Name: " + name + ", Age: " + age; }
    }

    // The business identity is the ID: two Products with the same ID are "the same product"
    static final class Product {
        private final int id;
        private String name;
        private double price;

        Product(int id, String name, double price) {
            this.id = id;
            this.name = name;
            this.price = price;
        }

        int getId() { return id; }
        String getName() { return name; }
        double getPrice() { return price; }
        void setName(String name) { this.name = name; }       // not part of equals/hashCode
        void setPrice(double price) { this.price = price; }   // so changing it can't break the HashSet

        @Override
        public boolean equals(Object o) {
            return this == o || (o instanceof Product p && p.id == id);
        }

        @Override
        public int hashCode() { return Integer.hashCode(id); }

        @Override
        public String toString() { return "Product{id=" + id + ", name=" + name + ", price=" + price + "}"; }
    }

    static void print(String title, List<Student> students) {
        System.out.println(title);
        students.forEach(s -> System.out.println("  " + s));
    }

    public static void main(String[] args) {
        List<Student> students = new ArrayList<>();
        students.add(new Student("Alice", 20));
        students.add(new Student("Bob", 22));
        students.add(new Student("Charlie", 21));
        print("Initial:", students);

        students.add(1, new Student("David", 23));   // insert: shifts Bob and Charlie right
        print("After add at index 1:", students);    // Alice, David, Bob, Charlie

        students.remove(0);                          // remove(int): by position
        print("After remove index 0:", students);    // David, Bob, Charlie

        Set<Product> products = new HashSet<>();
        products.add(new Product(1, "Laptop", 1500.0));       // true
        products.add(new Product(2, "Mouse", 20.0));          // true
        products.add(new Product(3, "Keyboard", 45.0));       // true
        products.add(new Product(1, "Laptop Pro", 2000.0));   // false: same ID
        products.add(new Product(1, "Laptop", 1500.0));       // false: full duplicate
        products.forEach(System.out::println);                // 3 products, the first "Laptop" is kept

        products.removeIf(p -> p.getId() == 3);      // or products.remove(new Product(3, "", 0))
        System.out.println("After removing id 3: " + products.size() + " products");   // 2
    }
}
```

Notes:

- `add(1, x)` and `remove(0)` on an `ArrayList` both shift everything after them, O(n). With three elements you'll never notice, but removing from the front of a big list inside a loop is O(n²); use an `ArrayDeque` or iterate backwards instead.
- "Duplicate" is a **business** decision: here two products with the same ID are one product, so `equals`/`hashCode` use only `id`. If `Product` were a record `Product(id, name, price)`, the record would compare **every field** and `"Laptop Pro"` with ID 1 would be added as a separate product. Neither is right in general; choose on purpose.
- A duplicate `add` **doesn't overwrite**: the set keeps the old object (`"Laptop"`, 1500.0). If you want "update if present", use a `Map<Integer, Product>` and `put`.
- The field used by `hashCode` (`id`) is `final`; `name` and `price` can change because they don't affect the bucket. Letting `id` change after the object is in a set is a reliable way to "lose" elements.

I ran the program on JDK 21 and the output matches the comments above.

## Interview questions

### Junior

:::interview[Why must you override hashCode when you override equals?]{level=junior}
The contract says equal objects must have equal hash codes. HashMap/HashSet use `hashCode` to pick a bucket first and only then compare with `equals`. Override only `equals` and two "equal" objects can sit in different buckets, so a set holds duplicates and a map can't find your key.
:::

:::interview[How do `HashSet`, `LinkedHashSet` and `TreeSet` differ, and which do you pick?]{level=junior}
`HashSet` is a hash table: O(1) average add/contains/remove, no ordering guarantee, duplicates decided by `hashCode` + `equals`, one `null` allowed. `LinkedHashSet` is the same plus a linked list, so it iterates in insertion order. `TreeSet` is a red-black tree: O(log n), always iterates in ascending order, decides duplicates with `compareTo`/the comparator, rejects `null` under natural ordering, and offers `floor`/`ceiling`/`headSet`. Default to `HashSet`; use `LinkedHashSet` for insertion order; use `TreeSet` for sorting or range queries.
:::

:::interview[Given `List<Integer> list`, what does `list.remove(1)` remove?]{level=junior}
The element at **index 1**: the `remove(int index)` overload matches an `int` argument exactly, so it wins over `remove(Object)`, which would need boxing. To remove the **value** 1, write `list.remove(Integer.valueOf(1))`. It's a classic trap in code that reads numbers from input and then deletes by value.
:::

### Mid

:::interview[When does ConcurrentModificationException happen, and how do you avoid it?]{level=mid}
When a collection is structurally modified (add/remove) while you're iterating over it, even on a single thread, e.g. `list.remove(x)` inside an enhanced for loop. The iterator compares `modCount` against what it expects and throws (fail-fast). Fix it with `iterator.remove()`, `removeIf`, iterating over a copy, or a concurrent collection.
:::

:::interview[How do `getOrDefault`, `putIfAbsent`, `computeIfAbsent` and `merge` differ?]{level=mid}
`getOrDefault(k, d)` only reads: it returns `d` for a missing key and **writes nothing**. `putIfAbsent(k, v)` writes `v` when the key is absent (or mapped to `null`); `v` is built up front even if it isn't used. `computeIfAbsent(k, fn)` only calls `fn` when the key is missing, which suits expensive values and multimaps (`computeIfAbsent(k, x -> new ArrayList<>()).add(v)`). `merge(k, v, fn)` puts `v` if absent and otherwise combines with `fn`, which suits counting and summing. A function returning `null` in `compute`/`merge` removes the entry.
:::

:::interview[You put `Product` in a `HashSet`: which fields go into `equals`/`hashCode`? Does adding a duplicate replace the old one?]{level=mid}
Exactly the fields that make up the **business identity** (usually `id`), and those fields should be `final`; mutable fields such as price or name shouldn't take part, or changing a price after `add` makes the element "disappear" from the set. A record compares every field, so as records two products with the same ID and different prices are different elements. Adding a duplicate does **not** replace anything: the set keeps the old object and `add` returns `false`. If you want update-by-ID, use a `Map<Id, Product>` and `put`.
:::

:::interview[How do you get the intersection and the difference of two lists? Any performance trap?]{level=mid}
Copy the original list, then call `copy.retainAll(other)` for the intersection or `copy.removeAll(other)` for the difference; both modify the collection they're called on and return `true` if it changed. The trap: internally they call `other.contains(x)` for every element, so if `other` is an `ArrayList` the cost is O(n·m). Wrap the argument in `new HashSet<>(other)` to get O(n + m). Also, calling them on an immutable list (`List.of`) throws `UnsupportedOperationException`.
:::

## Useful phrases for interviews

- "The **contract between** equals and hashCode is what makes hash-based collections work."
- "I **declare the variable as the interface**, `List` or `Map`, so swapping the implementation is a one-line change."
- "`hashCode` **decides which bucket to look in**; `equals` decides whether it's actually a duplicate."
- "Whether two products count as duplicates is **a business decision**, so I choose the fields in equals on purpose."
- "`getOrDefault` **never writes to the map**; if I want the default stored, I use `computeIfAbsent`."
- "For counting, `merge` with `Integer::sum` **replaces the get-check-put dance** with a single call."
- "Removing inside a for-each **trips the fail-fast check**, so I use `removeIf` or the iterator's own `remove`."
- "`retainAll` **keeps only what's in both**, but I wrap the argument in a HashSet so it isn't O(n times m)."
- "If insertion order matters for the output, I **switch to the Linked variant**, LinkedHashMap or LinkedHashSet."

Notes based on the Fundamentals of Backend course (Ronin Engineer) and the Hỏi Dân IT Java Core material, plus my own research, rewritten in my own words.
