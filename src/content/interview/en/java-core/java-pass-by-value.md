---
title: "Is Java pass-by-value or pass-by-reference?"
level: junior
access: pro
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
  wrong:
    - "Java copies the reference into the method; reassigning that copy does not touch the caller's `names`."
    - "The method cannot reach the caller's variable, so `names` still points to the old list; and nothing assigns `null` anyway."
    - "A parameter can be reassigned like any local variable, unless it is declared `final`."
---

## Short answer

Java **always passes by value** (it copies the value into the method). For objects, the copied value is the object's **address**.

```mermaid
flowchart TD
  N["names: caller's slot"] -->|"same address"| H["ArrayList on heap"]
  P["list: method's slot"] -->|"same address"| H
  P -->|"list = new ArrayList"| X["New ArrayList<br/>caller never sees"]
```

**3 points to say:**

1. Changing the object's content: the caller sees it.
2. Pointing the parameter at another object: the caller doesn't.
3. That is why you can't write a `swap(a, b)` method.

## 1. What example proves it?

Like handing someone a photocopy of your home address: if they go and repaint the house you see it, but crossing out the address on their copy doesn't move your house.

```java
static void mutate(List<String> l) { l.add("x"); }
static void reassign(List<String> l) { l = new ArrayList<>(); }
List<String> names = new ArrayList<>();
mutate(names);    // [x]
reassign(names);  // still [x]
```

## 2. What happens inside?

- The caller's `names` and the parameter `l` are **two separate slots**.
- Both hold **the same address** of one list on the heap.
- `l.add` follows the address and changes the shared list; `l = ...` only changes the method's slot.

## 3. How is it different from C++ pass-by-reference?

| | Java | C++ `int&` |
|---|---|---|
| Method receives | a copy | the caller's variable itself |
| Reassigning the parameter | caller doesn't see it | caller sees it |

## Follow-up questions

- **Pass a `String` and "change" it in the method?** A `String` can't change; every change makes a new string, the caller's is unchanged.
- **How do you say it briefly?** "Java passes by value; for objects, that value is an address."
- **Trap:** "Objects are passed by reference." The address is passed by value, which is not the same thing.
