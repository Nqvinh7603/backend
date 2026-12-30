---
title: "Java Collections: List, Set and Map"
description: "One removeAll call on two lists of 100,000 elements takes 14 seconds, and 5 milliseconds once you wrap one in a HashSet. How to choose List, Set or Map by what you do most, why a Set keeps two identical elements, and the add and remove calls that catch people out."
date: 2026-11-17
area: dsa
level: junior
access: free
kind: concept
series: backend-fundamentals
tags: [java-collections, arraylist, hashset, hashmap, equals-hashcode]
---

> **Data structures** series: [1. Arrays, linked lists, stacks, queues](/en/posts/cau-truc-du-lieu) · **2. List, Set, Map** · [3. TreeMap, Comparator, iterators](/en/posts/treemap-comparator-va-iterator) · [4. Inside ArrayList and HashMap](/en/posts/java-collections-ben-trong-jdk)

:::summary
An `ArrayList` keeps order but has to look at elements one by one to find something, a `HashSet` answers "is it in there" almost instantly, and a `HashMap` looks up a value by its key. To put your own class in a `HashSet`, or use it as a `HashMap` key, it needs both `equals` and `hashCode`, and a `record` comes with them. Lists made with `List.of` or `toList()` can't be changed.
:::

::::sheet
### Choosing between List, Set, Map and Queue
A `Collection` holds single elements, while a `Map` holds key/value pairs. Choose by whether you need order, no duplicates, or lookup by key.

| Interface | Traits | Common class |
| --- | --- | --- |
| `List` | Ordered, duplicates allowed | `ArrayList` |
| `Set` | No duplicates | `HashSet`, `TreeSet` |
| `Map` | Key/value, unique keys | `HashMap` |
| `Queue`/`Deque` | FIFO, LIFO, priority | `ArrayDeque`, `PriorityQueue` |

### Removing from an ArrayList while iterating
Removing inside a for-each loop often throws `ConcurrentModificationException` (CME). Use **`removeIf`** or `iterator.remove()` instead.

```java
List<Integer> list = new ArrayList<>();
for (Integer x : list) list.remove(x); // CME
list.removeIf(x -> x < 0);             // correct
list.remove(1);                // removes index 1
list.remove(Integer.valueOf(1)); // removes value 1
```

### HashSet finds duplicates with hashCode and equals
`HashSet` uses **`hashCode`** to pick a bucket (a hash-table slot), then **`equals`** to compare inside it. Your class must override both.

```mermaid
flowchart TD
  A["add(e)"] --> B["hashCode picks a bucket"]
  B --> C{"Bucket holds an element equal to e?"}
  C -->|yes| D["Not added, returns false"]
  C -->|no| E["Added to the bucket, returns true"]
```

### Choosing HashSet, LinkedHashSet or TreeSet
`HashSet` is the usual choice. Use `LinkedHashSet` to keep insertion order, and `TreeSet` for sorting or range queries.

| Set | Iteration order | Cost |
| --- | --- | --- |
| `HashSet` | Not guaranteed | O(1) average |
| `LinkedHashSet` | Insertion order | O(1) average |
| `TreeSet` | Ascending | O(log n) |

### Counting and grouping with merge, computeIfAbsent
These methods replace the three steps `get`, check `null`, `put`. If the function given to `merge` or `compute` returns `null`, the entry is removed.

- `getOrDefault(k, 0)` only reads, never writes
- `merge(word, 1, Integer::sum)` counts occurrences
- `computeIfAbsent(k, x -> new ArrayList<>())` creates when missing
- Use `ConcurrentHashMap` when several threads modify it

### Remember
- `Map` doesn't extend `Collection`.
- If you override `equals`, override `hashCode` too.
- To remove while iterating, use `removeIf` or `iterator.remove()`.
- Wrap the `removeAll` argument in a `HashSet` to avoid O(n·m).
### Interview points
- Why override `hashCode` too? → `HashSet` picks the bucket first, so equal objects need equal hashes.
- When is `HashSet` not enough? → Use `LinkedHashSet` for insertion order and `TreeSet` for sorting.
- `ConcurrentHashMap` vs `synchronizedMap`? → Reads take no lock, and writes lock one bucket.
### Common mistakes
- Forgetting `hashCode`, so a `HashSet` holds two equal objects.
- `list.remove(1)` on a `List<Integer>` removes index 1, not the value 1.
- `Collections.copy` into an empty list fails because the target needs enough size.
::::

A sync job has 100,000 customer ids that receive the newsletter and 100,000 that have cancelled, and must take the cancelled ones out of the first list. The two versions below give exactly the same result. They were measured on JDK 25 in the worst case, where the lists have no ids in common:

```java
active.removeAll(cancelled);                  // both are ArrayLists: 14 seconds
active.removeAll(new HashSet<>(cancelled));   // 5 milliseconds
```

## ArrayList checks every element, HashSet uses hashCode

**An `ArrayList` compares from front to back on every search. A `HashSet` works out the bucket and compares only one or two elements.**

For each customer, `removeAll` asks whether that person is in `cancelled`. On an `ArrayList`, 100,000 questions make 10 billion comparisons.

| | `ArrayList` | `HashSet` |
| --- | --- | --- |
| How it searches | Compares the whole line in turn | `hashCode` gives a number, the number picks the bucket, compare inside it |
| Remembers order | Yes | No |
| Access by position | Yes | No |

Declare with the interface, `List<String> names = new ArrayList<>()`, and changing your mind later means editing one place.

## HashSet keeps duplicates without equals and hashCode

**A class stored in a `HashSet` needs both `equals` and `hashCode`, based on the same fields.**

```java
class Email {
    final String value;
    Email(String value) { this.value = value; }
}

Set<Email> emails = new HashSet<>();
emails.add(new Email("a@x.com"));
emails.add(new Email("a@x.com"));
emails.size();   // 2
```

| How the class is written | `size()` | Why |
| --- | --- | --- |
| Neither method | 2 | Each `new` is a different object |
| Only `equals` | 2 | Equal, but in different buckets |
| `record Email(String value) {}` | 1 | Java generates both methods |

Elements of a `HashSet` should be unchangeable, like records. If you modify an object inside one, it stays in its old bucket while the next search opens a new one.

## Counting and grouping by key with HashMap

**Use `merge` to count and `computeIfAbsent` to group. Each takes a single line.**

```java
Map<String, Integer> counts = new HashMap<>();
counts.merge("java", 1, Integer::sum);        // not there: store 1; already there: add 1

Map<String, List<Order>> byCustomer = new HashMap<>();
byCustomer.computeIfAbsent(order.customerId(), k -> new ArrayList<>()).add(order);
```

The last line gets the customer's list of orders, creates an empty one if there is none, then adds the order.

A `HashMap` finds keys the way a `HashSet` finds elements, so keys need `equals` and `hashCode` too.

## Common mistakes with add and remove on a List

**To remove by condition, use `removeIf`. Don't call `remove` inside a for-each loop.**

```java
List<String> names = new ArrayList<>(List.of("An", "Binh", "Chi"));
names.removeIf(n -> n.startsWith("B"));       // [An, Chi]

List<Integer> ids = new ArrayList<>(List.of(5, 1, 7));
ids.remove(1);                                // removes at POSITION 1 -> [5, 7]
ids.remove(Integer.valueOf(7));               // removes the value 7 -> [5]

List<String> fixed = List.of("a", "b");
fixed.add("c");                               // UnsupportedOperationException
```

| Code | What happens |
| --- | --- |
| `remove` in a for-each | Usually a `ConcurrentModificationException`. Remove the second to last element and there is no error, but the loop skips the last one |
| `remove(1)` on a list of integers | 1 is a position, not a value |
| `add` on `List.of` or `stream().toList()` | An error, because the list can't be changed |

If another method hands you a list and you need to change it, copy it first: `new ArrayList<>(list)`.

## When to use LinkedHashSet, TreeMap, ConcurrentHashMap

**Choose by the operation you call most, then check whether you need order or have several threads changing it.**

```mermaid
flowchart LR
  Q{"Most frequent operation"} -->|"by position, duplicates ok"| L["ArrayList"]
  Q -->|"seen it already?"| S["HashSet"]
  Q -->|"look up by key"| M["HashMap"]
  Q -->|"take out in order"| D["ArrayDeque, PriorityQueue"]
  Q -->|"nearest, by range"| T["TreeMap, TreeSet"]
```

| Need | Use |
| --- | --- |
| No duplicates, insertion order kept | `LinkedHashSet` |
| Always ascending, find the nearest value | `TreeSet`, `TreeMap`, see [part 3](https://steelreed.com/en/posts/treemap-comparator-va-iterator/) |
| Sort only once, when printing | `sort` on an `ArrayList` |
| Several threads modify one map | `ConcurrentHashMap` |

## Exercises

### Exercise 1: Find the bugs in an email dedup method

An AI writes this method and describes it as "removes duplicate emails, keeps order". The real list has 50,000 emails. There are two bugs, one about speed and one about the result. Find both, say how you would prove them, then fix it.

```java
List<String> dedupe(List<String> emails) {
    List<String> out = new ArrayList<>();
    for (String e : emails) if (!out.contains(e.toLowerCase())) out.add(e);
    return out;
}
```

::::deep[Solution to Exercise 1]
On speed, `out.contains` searches the whole list, and it is inside a loop. For 50,000 emails that is about 1.25 billion comparisons.

On the result, it searches for the lower-case version but stores the original. `"A@x.com"` goes in as it is, and when `"a@x.com"` comes along nothing matches. Test: `dedupe(List.of("A@x.com", "a@x.com"))` should return 1 element and returns 2. Swap the two emails and it happens to work, so a poorly chosen test would miss it.

The fix: add `Set<String> seen = new HashSet<>();` and write `if (seen.add(e.toLowerCase(Locale.ROOT))) out.add(e);` in the loop. A Set's `add` returns `false` when the element is already there, so one line both checks and stores.
::::

### Exercise 2: Find the cause of an `UnsupportedOperationException`

An AI rewrites `findActiveUsers()` from a `for` loop to `users.stream().filter(...).toList()` and notes "no behaviour change". After that, `POST /users/import` returns 500, and the log shows an `UnsupportedOperationException` at `ImportService.java:58`, on the line `active.add(newUser)`. Why, and where do you fix it?

::::deep[Solution to Exercise 2]
The old code returned an `ArrayList`, so adding to it worked. `toList()` returns a list that can't be changed. The contents are the same, but what the caller is allowed to do with them is not.

Fix it in `ImportService`: `var active = new ArrayList<>(findActiveUsers());`. Code that needs to change the list makes its own copy, so nobody adds to or removes from the original. Write a test that goes through that `add` line too, since the existing ones clearly never reached it.
::::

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
