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

**Shared**: the **heap** (objects) and **metaspace** (class information). **Per thread**: the **stack** (local variables). **Statics live on the heap** since Java 7.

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

## 1. What does each area hold?

Like an office: the shared warehouse (heap) holds goods, the filing cabinet (metaspace) holds their descriptions, and each employee has a desk (stack) for scratch paper.

| Area | Scope | Holds | When full |
|---|---|---|---|
| Heap | shared | objects, arrays, static fields | `OutOfMemoryError: Java heap space` |
| Metaspace | shared | class metadata | `OutOfMemoryError: Metaspace` |
| Stack | per thread | local variables, references | `StackOverflowError` |

## 2. Where does each piece of code live?

```java
static int total;          // value on the heap (with the Class object)
void inc() {
  int step = 1;            // local variable: on the stack
  Order o = new Order();   // reference o on the stack, the Order object on the heap
}
```

## 3. Where did PermGen go?

- Up to Java 6: class metadata and statics lived in **PermGen**, fixed in size, often failing with `PermGen space`.
- Java 7: statics and the string pool moved to the heap.
- Java 8: PermGen was replaced by **metaspace**, outside the heap (native memory).

## Follow-up questions

- **How big is each thread's stack?** `-Xss`, usually 1 MB; many threads also use memory outside the heap.
- **Should you cap metaspace?** Yes, set `-XX:MaxMetaspaceSize` so class leaks show up early.
- **Trap:** "Primitives always live on the stack." A primitive field of an object lives on the heap with the object; only local variables are on the stack.
