---
title: "Is Java pass-by-value or pass-by-reference?"
level: junior
access: free
order: 70
tags: [methods, memory]
posts: [java-co-ban-phan-2, pet-project-thuc-hanh-phan-2]
related: [java-stack-vs-heap-memory, java-immutable-class-design]
---

## Short answer

Java is always pass-by-value. For primitives the copied value is the number; for objects the copied value is the reference (the address). So a method can modify the contents of the object the caller points to, but reassigning the parameter to another object does not change the caller's variable.

## Deep dive

```java
static void mutate(List<String> list) { list.add("x"); }        // caller sees "x"
static void reassign(List<String> list) { list = new ArrayList<>(); list.add("y"); } // caller does not
static void inc(int n) { n++; }                                // caller unchanged

List<String> names = new ArrayList<>();
mutate(names);    // [x]
reassign(names);  // still [x]
int k = 1; inc(k); // k is still 1
```

Mental model: the caller's `names` and the parameter `list` are two separate slots on the stack holding the same address of one `ArrayList` on the heap. `list.add` follows the address and changes the shared object; `list = new ...` only writes a new address into the method's own slot.

Consequence: you cannot write a `swap(a, b)` method that swaps the caller's variables in Java. With C++ pass-by-reference (`int&`), the method receives the caller's variable itself, so reassignment is visible outside; Java has no such mechanism.

Also distinguish the terms: a parameter is the variable declared in the method signature (`int n`), an argument is the actual value passed at the call site (`inc(k)`).

## Tips & follow-ups

- Scoring answer: "pass-by-value, and for objects the value is a reference", plus the parameter-reassignment example.
- Follow-up: "What if you pass a `String` and modify it inside?" → `String` is immutable, every "modification" creates a new object, the caller sees no change.
- Senior angle: methods that silently mutate their arguments (side effects) make bugs hard to trace; prefer returning new values or immutable objects, and defensively copy incoming collections.
- **Common misconception:** "Objects are passed by reference." References are passed by value, which is not the same thing.
