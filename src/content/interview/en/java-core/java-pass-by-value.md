---
title: "Is Java pass-by-value or pass-by-reference?"
level: junior
access: free
order: 250
subtopic: types-operators
tags: [methods, memory]
posts: [java-co-ban-phan-2, pet-project-thuc-hanh-phan-2]
related: [java-stack-vs-heap-memory, java-immutable-class-design]
quiz:
  question: "`void reset(List<String> l) { l = new ArrayList<>(); }`. `names` is `[x]`; after `reset(names)`, what is `names`?"
  options:
    - "Still `[x]`: the method only reassigns its copy of the reference"
    - "Empty, because objects are passed by reference"
    - "`null`, because the method replaced the old reference"
    - "Compile error: parameters cannot be reassigned"
  answer: 0
  why: "Java is always pass-by-value; for objects the copied value is the reference. Reassigning the parameter changes only the method's slot; mutating the content (`l.add`) is what the caller sees."
---

## Short answer

Java **always passes by value**. For objects, what gets copied is **the reference**, so a method **can change the object's contents**, but **pointing the parameter at another object does not change the caller's variable**.

```mermaid
flowchart TD
  N["names: caller's slot"] -->|"same address"| H["ArrayList on heap"]
  P["list: method's slot"] -->|"same address"| H
  P -->|"list = new ArrayList"| X["New ArrayList<br/>caller never sees"]
```

**3 points to say:**

1. Java has **only pass-by-value**; for objects, the copied value is **the reference** (the address).
2. **Changing the object's contents** through the parameter is visible to the caller; **reassigning the parameter** is not.
3. So you **cannot write `swap(a, b)`** like C++'s `int&`; the short answer: "pass-by-value, and for objects the value is a reference".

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

## Follow-up questions

- **Pass a `String` and "modify" it in the method?** `String` is immutable; every "change" creates a new object and the caller is unaffected.
- **Is silently mutating a parameter object OK?** Side effects make bugs hard to trace; prefer returning a new value, immutable objects, and defensive copies of received collections.
- **What's the crisp answer?** "Pass-by-value, and for objects the value is a reference", plus the reassignment example.
- **Trap:** "Objects are passed by reference." References are passed by value; those are different things.
