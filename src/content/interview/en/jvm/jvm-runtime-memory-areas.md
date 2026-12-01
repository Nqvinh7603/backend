---
title: "What memory areas does the JVM have? Where do static variables live?"
level: mid
access: free
order: 110
subtopic: jvm-internals
tags: [jvm-memory, heap, metaspace]
posts: [jvm-vung-nho-va-classloader]
related: [jvm-class-loading-parent-delegation, java-gc-reachability-generations-references, jvm-rss-vs-xmx-kubernetes-memory]
quiz:
  question: "On Java 17, `static List<User> cache = new ArrayList<>();`: where do the static variable and the list live?"
  options:
    - "In PermGen, the area reserved for statics"
    - "In metaspace, next to the class metadata"
    - "Both on the heap; the static field sits with the `Class` object"
    - "On the stack of the thread that loaded the class, like locals"
  answer: 2
  why: "Since Java 7 static fields live on the heap (with the `Class` object); metaspace only holds class metadata. PermGen has been gone since Java 8."
---

## Short answer

**Shared areas**: the **heap** (objects, arrays, managed by GC, capped by `-Xmx`) and **metaspace** (class metadata, in native memory since Java 8). **Per-thread areas**: the **JVM stack**, the **PC register**, the **native method stack**. **Static variables live in the heap** since Java 7.

```mermaid
flowchart TD
  J["JVM process"] --> S["Shared"]
  J --> T["Per thread"]
  S --> H["Heap: objects, arrays,<br/>static fields"]
  S --> M["Metaspace: class metadata<br/>native memory"]
  T --> K["JVM stack, PC register,<br/>native method stack"]
```

**3 points to say:**

1. **Shared**: heap, metaspace, code cache; **per thread**: stack, PC register, native method stack.
2. **Static fields live in the heap** (attached to the `Class` object); **class metadata lives in metaspace**.
3. **PermGen** was replaced by **metaspace** in Java 8.

## 1. What does each area hold?

| Area | Scope | Holds | Error when full |
|---|---|---|---|
| Heap | shared | objects, arrays, static fields, string pool | `OutOfMemoryError: Java heap space` |
| Metaspace | shared | class metadata: structure, method bytecode, constant pool | `OutOfMemoryError: Metaspace` |
| Code cache | shared | machine code compiled by the JIT | the JIT stops compiling, things slow down |
| JVM stack | per thread | frames: locals, references, operand stack | `StackOverflowError` |
| PC register | per thread | address of the current instruction | none |
| Native method stack | per thread | frames of native methods | `StackOverflowError` |

## 2. Where does each piece of code live?

```java
class Counter {
    static int total;            // value in the heap (with the Class object)
    void inc() {
        int step = 1;            // local variable: in the frame on the stack
        Order o = new Order();   // reference o on the stack, the Order object on the heap
    }
}
```

## 3. Why does each thread need its own PC register?

- Threads **take turns** on the CPU.
- When switched out, a thread must **remember which instruction it was on** to resume.
- The PC takes the next instruction's address from the method's bytecode in metaspace (or points into machine code once JIT-compiled; it is undefined while running a native method).

## 4. Where did PermGen go?

- **Up to Java 6**: class metadata, statics and the string pool lived in **PermGen**, a fixed-size part of the heap, a common source of `OutOfMemoryError: PermGen space`.
- **Java 7**: the string pool and statics moved to the heap.
- **Java 8**: PermGen was replaced by **metaspace** in native memory.

## Follow-up questions

- **What is the default stack size?** `-Xss` is usually 1 MB per platform thread on Linux x64; many threads also cost memory outside the heap.
- **Should you bound metaspace?** Yes, set `-XX:MaxMetaspaceSize` so classloader leaks show up early instead of slowly eating native memory.
- **Is every object allocated on the heap?** Escape analysis can remove the allocation (scalar replacement) for objects that don't escape the method.
- **Trap:** "Primitives always live on the stack." An object's primitive fields live in the heap with the object; only locals are on the stack.
