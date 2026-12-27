A local library issues cards at the counter. The librarian only asks for a name and an age and notes the year; the card works out the rest.

**Task**

Write the body of the constructor `LibraryCard(String owner, int age, int year)` so that a new card has all three fields set: `owner`, `maxBooks` and `expiryYear`.

**Input / Output**

- Input: the first line is the number of cards. Each card takes three lines: name, age, year of issue.
- Output: one line per card, for example `Lan: 5 cuốn, hết hạn 2028` ("5 books, expires 2028"). The printing is already there.
- `maxBooks`: 3 books for readers under 15, 5 books from age 15 on.
- `expiryYear`: a card lasts 2 years, so it is the year of issue plus 2.

**Constraints**

- 1 to 10 cards; age from 6 to 100; year from 2000 to 2100.
