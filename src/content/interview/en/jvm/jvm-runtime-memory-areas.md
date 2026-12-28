---
title: "What memory areas does the JVM have? Where do static variables live?"
level: mid
access: free
order: 130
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
  wrong:
    - "PermGen was removed in Java 8, so Java 17 does not have it."
    - "Metaspace holds class metadata only, not the values of static fields."
    - "A stack holds the local variables of each method call. A static variable lives as long as its class, not a thread."
---

## Short answer

All threads share the heap (objects, arrays) and metaspace (class information). Each thread has its own stack for local variables, plus a PC register. Static variables have lived on the heap since Java 7.

```mermaid
flowchart TD
  J["JVM process"] --> S["Shared"]
  J --> T["Per thread"]
  S --> H["Heap: objects, arrays,<br/>static fields"]
  S --> M["Metaspace: class metadata<br/>native memory"]
  T --> K["JVM stack, PC register,<br/>native method stack"]
```

**3 points to say:**

1. Heap and metaspace shared, stacks per thread.
2. Statics on the heap, class metadata in metaspace.
3. Metaspace replaced PermGen in Java 8.

## 1. Where locals, objects and static variables live

```java
static int total;          // value on the heap (with the Class object)
void inc() {
  int step = 1;            // local variable: on the stack
  Order o = new Order();   // reference o on the stack, the Order object on the heap
}
```

The calling thread gets a new frame on its stack, holding `step` and `o`. When the method returns the frame is gone, while the `Order` object stays on the heap until the GC comes. Ten threads calling it have ten separate `step` variables but share one `total`, so changing `total` needs synchronization.

The description of the class, such as its field names and method bytecode, sits in metaspace.

## 2. Which error points to which memory area

| Error in the log | Area | Common cause |
|---|---|---|
| `OutOfMemoryError: Java heap space` | heap | holding too many objects |
| `OutOfMemoryError: Metaspace` | metaspace | classes loaded and never unloaded |
| `StackOverflowError` | one thread's stack | recursion that never ends |

## 3. Metaspace replaced PermGen in Java 8

Up to Java 6, class metadata and static fields shared PermGen, an area with a fixed ceiling that often failed with `PermGen space`. Java 7 moved statics and the string pool to the heap. Java 8 dropped PermGen and put the metadata in metaspace, which is native memory outside the heap. If an old script still sets `-XX:MaxPermSize`, you can delete it.

## Follow-up questions

- **How big is each thread's stack?** Usually 1 MB, set with `-Xss`. It sits outside the heap, so many threads make the process bigger.
- **Should you cap metaspace?** Yes, set `-XX:MaxMetaspaceSize` so class leaks show up early. By default it has no ceiling.
- **Trap:** Many people answer that primitives always live on the stack. An object's `int` field is on the heap with the object; only local variables are on the stack.
