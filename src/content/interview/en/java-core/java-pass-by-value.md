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

Java always passes by value: the method receives a copy of the value. For an object, the value being copied is its address.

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

## 1. Changing an object versus reassigning the parameter

`mutate` manages to add `"x"` to `names`. `reassign` receives the same list and assigns a brand new one, yet `names` stays as it was.

```java
static void mutate(List<String> l) { l.add("x"); }
static void reassign(List<String> l) { l = new ArrayList<>(); }
List<String> names = new ArrayList<>();
mutate(names);    // [x]
reassign(names);  // still [x]
```

In an interview, writing this down is proof enough. If Java passed by reference, the last line would leave an empty list.

## 2. Java copies the object's address into the parameter

When the method is called, Java copies the address stored in `names` into the parameter `l`. There are now two separate slots pointing at one `ArrayList` on the heap.

`l.add("x")` follows the address and changes the very list `names` points to. `l = new ArrayList<>()` only writes a new address into the slot of `l`. When the method ends that slot is gone, and `names` was never touched.

## 3. Why you can't write `swap` in Java

In C++ a parameter declared `int&` is the caller's own variable, so assigning to it changes the value outside. Java has no such parameter, so `swap(a, b)` would swap two copies and throw them away. To get a new value out, `return` it and let the caller do the assignment.

## Follow-up questions

- **What if you pass a `String` and "change" it in the method?** A `String` can't change; every edit makes a new string, so the caller's variable stays the same.
- **How do you say it in one sentence?** "Java passes by value; for objects, that value is an address."
- **Trap:** People see `l.add` take effect and conclude that objects are passed by reference. One follow-up about `reassign` is enough to show that answer is wrong.
