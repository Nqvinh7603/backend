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
### Collection and Map
Java has two container families: **`Collection`** holds elements, **`Map`** holds key/value pairs (it doesn't extend `Collection`). Pick by the data: need order, need uniqueness, or need lookup by key.

| Interface | Traits | Common class |
| --- | --- | --- |
| `List` | Ordered, duplicates allowed | `ArrayList` |
| `Set` | No duplicates | `HashSet`, `TreeSet` |
| `Map` | Key/value, unique keys | `HashMap` |
| `Queue`/`Deque` | FIFO, LIFO, priority | `ArrayDeque`, `PriorityQueue` |

### ArrayList and safe removal
**`ArrayList`** is a dynamic array. Declare it by interface so swapping the implementation is a one-line change. To remove while iterating, use **`removeIf`** or `iterator.remove()`.

```java
List<Integer> list = new ArrayList<>();
for (Integer x : list) list.remove(x); // CME
list.removeIf(x -> x < 0);             // correct
list.remove(1);                // removes index 1
list.remove(Integer.valueOf(1)); // removes value 1
```

### How HashSet finds duplicates
`HashSet` is a `HashMap` using only keys: **`hashCode`** picks the bucket (a hash-table slot), **`equals`** decides duplicates. Your class must override both.

```mermaid
flowchart TD
  A["add(e)"] --> B["hashCode picks a bucket"]
  B --> C{"Bucket holds an element equal to e?"}
  C -->|yes| D["Not added, returns false"]
  C -->|no| E["Added to the bucket, returns true"]
```

### Choosing a Set
Default to **`HashSet`**; need insertion order, use **`LinkedHashSet`**; need sorting or range queries, use **`TreeSet`** (a red-black tree).

| Set | Iteration order | Cost |
| --- | --- | --- |
| `HashSet` | Not guaranteed | O(1) average |
| `LinkedHashSet` | Insertion order | O(1) average |
| `TreeSet` | Ascending | O(log n) |

### Compact Maps since Java 8
Replace "`get`, check `null`, `put`" with the newer methods. A function in `merge`/`compute` that returns `null` means **remove the entry**.

- `getOrDefault(k, 0)`: read only
- `merge(word, 1, Integer::sum)`: count occurrences
- `computeIfAbsent(k, x -> new ArrayList<>())`: create when missing
- Shared across threads: `ConcurrentHashMap`

### Remember
- `Map` doesn't extend `Collection`.
- Override `equals`, and you must override `hashCode`.
- Removing while iterating: `removeIf` or `iterator.remove()`.
- Wrap the `removeAll` argument in a `HashSet` to avoid O(n·m).
### Interview points
- Why override hashCode too? → Equal objects need equal hashes; bucket comes first.
- HashSet vs LinkedHashSet vs TreeSet? → Default Hash; insertion order Linked; sorted Tree.
- ConcurrentHashMap vs synchronizedMap? → Lock-free reads, writes lock one bucket.
### Common mistakes
- Forgetting `hashCode`, so a `HashSet` holds two "equal" objects.
- `list.remove(1)` on a `List<Integer>` removes an index, not the value.
- `Collections.copy` into an empty list: it needs size, capacity doesn't count.
::::

A sync job has two lists of customer ids: 100,000 who receive the newsletter and 100,000 who have cancelled. It needs to take the cancelled ids out of the first list. Java has a method for that, and there are two ways to call it:

```java
active.removeAll(cancelled);                  // both are ArrayLists: 14 seconds
active.removeAll(new HashSet<>(cancelled));   // 5 milliseconds
```

This was measured on JDK 25 in the worst case, where the two lists have no ids in common. Both lines give exactly the same result.

## Looking one by one, or going straight to the drawer

For each customer in `active`, `removeAll` asks whether that person is in `cancelled`. An `ArrayList` keeps its elements in one long line, so to answer it compares from the front to the back. 100,000 questions with 100,000 comparisons each make 10 billion comparisons.

A `HashSet` spreads its elements over many drawers, called buckets. Every object in Java has a `hashCode` method that returns a number, and that number decides the bucket. To find something, it works out the number, opens the right bucket, and compares one or two elements. In exchange, it doesn't remember the order and has no such thing as element number 5.

`List` and `Set` are the general names (interfaces): a list with an order, and a collection without duplicates. `ArrayList` and `HashSet` are particular ways to build them. Declare variables with the general name, `List<String> names = new ArrayList<>()`, and changing your mind later means editing one place.

## Two identical emails, and the Set keeps both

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

Nobody has told Java when two `Email`s are equal, so each `new` counts as something different. A `HashSet` uses `hashCode` to choose the bucket, then `equals` to compare with what is already in it. You have to write both, based on the same fields. With only `equals`, the two emails are equal but land in different buckets, and `size()` is still 2.

Turn the class into `record Email(String value) {}` and Java generates both methods, so `size()` gives 1. A record also can't be changed after it is created. That is good to have here, because if you modify an object that is sitting in a `HashSet`, it stays in its old bucket while the next search opens a new one.

## Looking things up by key

A `Map` stores pairs of a key and a value, like a phone book: you give a name and get a number. A `HashMap` finds keys the same way a `HashSet` finds elements, so keys need `equals` and `hashCode` too. The two things you will do with it most are counting and grouping:

```java
Map<String, Integer> counts = new HashMap<>();
counts.merge("java", 1, Integer::sum);        // not there: store 1; already there: add 1

Map<String, List<Order>> byCustomer = new HashMap<>();
byCustomer.computeIfAbsent(order.customerId(), k -> new ArrayList<>()).add(order);
```

Read the last line as: get this customer's list of orders, create an empty one if there is none, then add the order to it.

## Calls to add and remove that catch people out

```java
List<String> names = new ArrayList<>(List.of("An", "Binh", "Chi"));
names.removeIf(n -> n.startsWith("B"));       // [An, Chi]

List<Integer> ids = new ArrayList<>(List.of(5, 1, 7));
ids.remove(1);                                // removes at POSITION 1 -> [5, 7]
ids.remove(Integer.valueOf(7));               // removes the value 7 -> [5]

List<String> fixed = List.of("a", "b");
fixed.add("c");                               // UnsupportedOperationException
```

`removeIf` replaces a for-each loop with a `remove` inside. Removing in a for-each usually ends in a `ConcurrentModificationException`, because the loop notices the list changing under its feet. It is worse when the removed element is the second to last: there is no error at all, the loop just stops early and never looks at the last one.

On a list of integers, `remove(1)` takes the 1 as a position. And `List.of` and `stream().toList()` return lists that can't be changed. If another method hands you a list and you need to add to it, copy it first with `new ArrayList<>(list)`.

## When those three aren't enough

```mermaid
flowchart LR
  Q{"Most frequent operation"} -->|"by position, duplicates ok"| L["ArrayList"]
  Q -->|"seen it already?"| S["HashSet"]
  Q -->|"look up by key"| M["HashMap"]
  Q -->|"take out in order"| D["ArrayDeque, PriorityQueue"]
  Q -->|"nearest, by range"| T["TreeMap, TreeSet"]
```

To remove duplicates and still keep the order in which things were added, use a `LinkedHashSet`. `TreeSet` and `TreeMap` always keep their elements in ascending order, which suits a leaderboard or a question like "what is the nearest value", and they are the subject of [part 3](https://steelreed.com/en/posts/treemap-comparator-va-iterator/). If you only need to sort once, when printing, calling `sort` on an `ArrayList` is enough. When several threads (lines of execution) modify the same map, use a `ConcurrentHashMap`.

## Exercises

### Exercise 1: Review a dedup method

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

### Exercise 2: Read an `UnsupportedOperationException` incident

An AI rewrites `findActiveUsers()` from a `for` loop to `users.stream().filter(...).toList()` and notes "no behaviour change". After that, `POST /users/import` returns 500, and the log shows an `UnsupportedOperationException` at `ImportService.java:58`, on the line `active.add(newUser)`. Why, and where do you fix it?

::::deep[Solution to Exercise 2]
The old code returned an `ArrayList`, so adding to it worked. `toList()` returns a list that can't be changed. The contents are the same, but what the caller is allowed to do with them is not.

Fix it in `ImportService`: `var active = new ArrayList<>(findActiveUsers());`. Whoever needs to change the list makes a copy, and everyone else can rely on nobody adding to theirs. Write a test that goes through that `add` line too, since the existing ones clearly never reached it.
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
