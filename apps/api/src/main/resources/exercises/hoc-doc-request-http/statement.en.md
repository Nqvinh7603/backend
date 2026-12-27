When a server receives a request, it receives a few lines of text. Before anything else, it has to read what the caller wants.

**Task**

Print the method, the path, and the value of one given header.

**Input / Output**

- Input: the first line is the name of the header to find. The request starts on the second line: first a line like `GET /hello HTTP/1.1`, then header lines `Name: value`, then possibly an empty line and a body.
- Output: three lines: the method, the path (keep the part after `?` if there is one), and the header value without spaces at either end.
- Header names ignore upper and lower case.
- If the header is not there, the third line is `-`.

**Constraints**

- At most 30 lines; each header appears only once.
