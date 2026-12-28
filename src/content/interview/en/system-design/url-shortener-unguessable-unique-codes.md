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

A sequential counter guarantees each number is issued only once. Before converting it to Base62, pass it through a permutation with a secret key (Feistel): codes stay unique but look random.

```mermaid
flowchart TD
  N["Counter: n"] -->|"unique"| F["Feistel over fixed domain,<br/>secret key"]
  F -->|"bijection, looks random"| B["Base62: 7 characters"]
  U["Normalized URL"] -->|"SHA-256"| H["Conditional insert<br/>url_by_hash"]
  H -->|"loser"| R["Read existing code"]
```

**3 points to say:**

1. The counter gives uniqueness, the permutation makes codes hard to guess.
2. One code per URL through a conditional insert.
3. Each instance holds a range of numbers in advance.

## 1. A Feistel permutation hides the counter's order

100000 in Base62 is `q0U` and 100001 is `q0V`. Anyone who creates two links in a row sees the pattern and can write a script that walks through everyone else's links.

A permutation maps n to another number in the same domain, one to one, so two different numbers always give two different codes and no duplicate check is needed. Without the key, the next code can't be predicted. A 40-bit domain holds 2^40, about 1.1 trillion numbers, which fits inside the 62^7 (about 3.5 trillion) that 7 characters can express.

## 2. A unique constraint for two requests shortening the same URL

```sql
INSERT INTO url_by_hash (url_hash, code) VALUES (?, ?)
ON CONFLICT (url_hash) DO NOTHING;
SELECT code FROM url_by_hash WHERE url_hash = ?;  -- the loser reads the existing code
```

`url_hash` has a unique constraint, so only one `INSERT` succeeds. The other request drops the code it just took and returns the stored one. If the code ran `SELECT` first and `INSERT` after, both could see nothing there. Normalize the URL before hashing: lowercase the host and sort the query parameters.

## 3. Reserve 1 million numbers to survive an allocator outage

Each instance reserves 1 million numbers and hands them out from memory. At 100 new links per second that lasts 10,000 seconds, more than 2 hours. At 20% left, or 200,000 numbers, the instance asks for a new range. What remains covers 2,000 seconds, about 33 minutes. If an instance dies, its unused numbers are simply lost.

## Follow-up questions

- **What if the key leaks?** Whoever has it can turn codes back into counter values. For stronger protection, add a few random characters.
- **How do you limit abuse?** Rate limit creation and scan for malicious links, since short links are popular for phishing.
- **Trap:** If you hash the URL and keep 7 characters, two different URLs can get the same code. Without a duplicate check, users land on the wrong page.
