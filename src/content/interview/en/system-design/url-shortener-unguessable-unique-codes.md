---
title: "URL shortener: how do you make codes unguessable, keep one code per long URL, and survive the ID allocator dying?"
level: senior
access: max
order: 540
subtopic: classic-designs
tier: extended
tags: [url-shortener, id-generation, concurrency]
posts: [thiet-ke-url-shortener]
related: [design-url-shortener]
quiz:
  question: "Short codes come from a sequential counter, so they are guessable. How do you keep them unique yet hard to guess?"
  options:
    - "Run the counter through a keyed permutation (Feistel), then Base62"
    - "Generate random codes, no collision check since collisions are impossible"
    - "MD5 the counter and keep the first 7 characters"
    - "Base62 the counter and reverse the string"
  answer: 0
  why: "A permutation is a bijection on a fixed domain, so different numbers always give different codes, and without the key they cannot be predicted. A truncated hash can collide, and a reversed string is still guessable."
  wrong:
    - "The collision chance is small but not zero, and it grows fast with codes issued (birthday paradox). You still must check."
    - "Truncating a hash to 7 characters lets two different counters give the same code, so uniqueness is lost."
    - "Reversing keeps codes unique, but anyone seeing a few consecutive codes spots the pattern and guesses the next."
---

## Short answer

Keep a **sequential counter** for uniqueness, then pass the number through a **keyed secret permutation** (**Feistel**) before Base62: distinct codes that look random.

```mermaid
flowchart TD
  N["Counter: n"] -->|"unique"| F["Feistel over fixed domain,<br/>secret key"]
  F -->|"bijection, looks random"| B["Base62: 7 characters"]
  U["Normalized URL"] -->|"SHA-256"| H["Conditional insert<br/>url_by_hash"]
  H -->|"loser"| R["Read existing code"]
```


**3 points to say:**

1. Counter for uniqueness, permutation for unguessability.
2. One URL, one code: conditional insert.
3. Instances hold a number range.

## 1. Why are sequential codes dangerous?

Like hotel room numbers: know room 101 and you can guess 102. Adjacent codes let attackers **scan every link**.

A **permutation** maps n to f(n) in the same domain, one to one: different numbers **always give different codes**, no duplicate check needed; without the key it can't be guessed. Hashing and truncating to 7 chars **can collide**.

## 2. One code per URL under concurrent requests?

```sql
INSERT INTO url_by_hash (url_hash, code) VALUES (?, ?)
ON CONFLICT (url_hash) DO NOTHING;
SELECT code FROM url_by_hash WHERE url_hash = ?;  -- the loser reads the existing code
```

Normalize the URL before hashing (lowercase host, sort query). No "read then write": two requests both see "not there".

## 3. The number allocator is down for 30 minutes?

Each instance holds **~1 million numbers**, enough for over 2 hours; it requests a new range at 20% left.

## Follow-up questions

- **The key leaks?** Codes become reversible; for stronger secrecy add a few random characters.
- **Abuse risk?** Rate limit and scan new links, since shorteners are popular for phishing.
- **Trap:** "Hash the URL and take 7 characters." Truncation causes collisions.
