---
title: "Is Java pass-by-value or pass-by-reference?"
level: junior
access: free
order: 250
subtopic: types-operators
tags: [methods, memory]
posts: [java-co-ban-phan-2, pet-project-thuc-hanh-phan-2]
related: [java-stack-vs-heap-memory, java-immutable-class-design]
---

## Short answer

Java **always passes by value**. For primitives the copied value is the number; for objects the copied value is **the reference** (the address). So a method **can change the object's contents**, but **reassigning the parameter to another object doesn't change the caller's variable**.

## 1. Which example proves it?

```java
static void mutate(List<String> list) { list.add("x"); }
static void reassign(List<String> list) { list = new ArrayList<>(); list.add("y"); }
static void inc(int n) { n++; }

List<String> names = new ArrayList<>();
mutate(names);     // [x] (changes the shared object)
reassign(names);   // still [x] (only the method's slot changed)
int k = 1; inc(k); // k is still 1
```

## 2. What happens inside?

- The caller's `names` and the parameter `list` are **two separate slots on the stack**.
- Both hold **the same address** pointing to one `ArrayList` on the heap.
- `list.add(...)` follows the address and changes the shared object.
- `list = new ...` only writes a new address into the method's slot.

## 3. How does it differ from C++ pass-by-reference?

| Criterion | Java | C++ `int&` |
|---|---|---|
| The method receives | a copy of the value/reference | the caller's variable itself |
| Reassigning the parameter | invisible to the caller | visible to the caller |
| Can you write `swap(a, b)`? | No | Yes |

## 4. Parameter vs argument?

- **Parameter**: the variable declared in the method signature, `int n`.
- **Argument**: the actual value passed at the call, `inc(k)`.

## Summary

- Java only has pass-by-value.
- For objects, the copied value is the reference.
- Changing the object's contents: the caller sees it. Reassigning the parameter: it doesn't.
- You can't write a `swap` that swaps the caller's variables.

## Follow-up questions

- **Pass a `String` and "modify" it in the method?** `String` is immutable; every "change" creates a new object and the caller is unaffected.
- **Is silently mutating a parameter object OK?** Side effects make bugs hard to trace; prefer returning a new value, immutable objects, and defensive copies of received collections.
- **What's the crisp answer?** "Pass-by-value, and for objects the value is a reference", plus the reassignment example.
- **Trap:** "Objects are passed by reference." References are passed by value; those are different things.
