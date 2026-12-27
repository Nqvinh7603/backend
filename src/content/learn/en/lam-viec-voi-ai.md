---
title: Working with an AI agent
goal: Hand a task to an AI agent in a way you can check, and know where to look for mistakes in code that seems fine.
minutes: 40
---

You wrote a whole API with your own hands, so by now you can read somebody else's code. An AI agent finishes an endpoint in a few minutes. But you are the one who merges it, and when it breaks at midnight, you are the one who repairs it.

## In plain words

A **language model** is a program that continues a piece of text in the most plausible way, based on the enormous amount of text it was trained on.

An **AI agent** is such a model with permission to use tools: read files, change files, run commands. It acts, looks at the result and acts again until it believes it is done.

Treat it as a colleague who types very fast and joined the project this morning. It does not know the rules you have not told it.

## Try it

The task: let people delete a category. "Please add deleting categories" leaves too much open. Write it again in five parts:

```text
Task: add DELETE /api/categories/{id}.

Rules:
- Deleted: answer 204.
- No such category, or it belongs to somebody else: answer 404.
- The category still has expenses: answer 409 and delete nothing.

Read first: CategoryService, and how ExpenseService deletes an expense. Do it the same way.

Do not: change migrations, add libraries, or change existing tests.

Check: write CategoryDeleteTest for all three rules, modelled on ExpenseFlowTest.
Run ./mvnw verify and show me the result.
```

- **Rules** use things you can measure: a status code, data that is kept or gone.
- **Read first** points to an example, so that new code looks like the old code.
- **Do not** keeps the change small enough for you to read all of it.
- **Check** lets it notice its own mistakes and repair them before it is your turn.

Rules that every task needs, such as "money is a whole number of đồng", go into a file in the root folder. Many agents read `AGENTS.md` or `CLAUDE.md` by themselves when they start.

Work on a branch of its own. When it is done, read before you believe:

```bash
git status
git diff main
```

## Inside the machine

An agent is a loop. Here it is in miniature, with the answers of the model written in advance:

```java run
import java.util.ArrayList;
import java.util.List;

public class Main {
    static String model(List<String> history) {
        String last = history.get(history.size() - 1);
        if (last.startsWith("task")) {
            return "edit the code";
        }
        if (last.contains("red")) {
            return "edit the code again";
        }
        if (last.startsWith("file")) {
            return "run the tests";
        }
        return "done";
    }

    static String runTool(String action, int turn) {
        if (action.startsWith("edit")) {
            return "file changed";
        }
        return turn < 3 ? "tests red: expected 404, got 204" : "tests green";
    }

    public static void main(String[] args) {
        List<String> history = new ArrayList<>(List.of("task: delete a category"));
        for (int turn = 1; turn <= 10; turn++) {
            String action = model(history);
            System.out.println(turn + ". " + action);
            if (action.equals("done")) {
                break;
            }
            String result = runTool(action, turn);
            System.out.println("   " + result);
            history.add(result);
        }
    }
}
```

```output
1. edit the code
   file changed
2. run the tests
   tests red: expected 404, got 204
3. edit the code again
   file changed
4. run the tests
   tests green
5. done
```

Two things follow:

- The model knows only what is in `history`. A rule you did not write or a file it did not open does not exist for it.
- The tests pull it back on course. Without tests, it stops when the code **looks** finished.

"Looks finished" is the dangerous part. The model picks the most plausible text, so even its wrong code is tidy, in the right style and politely commented.

## Common mistakes

**Right for one person, wrong for two.** This method compiles, deletes an empty category, and leads to a 409 when the category still has expenses:

```java
public void delete(Long ownerId, Long id) {
    categories.deleteById(id);
}
```

It takes `ownerId` and then forgets it. Minh can delete Lan's category. Of the three tests, only one notices:

```text
CategoryDeleteTest.refusesToDeleteTheCategoryOfSomebodyElse
expected: 404
 but was: 204
```

Change it to `categories.delete(find(ownerId, id));` and all three are green. That is why the rule about "somebody else" has to be in the request.

**Letting the agent change a test to make it green.** Read the diff of the tests first. If a test was deleted, loosened, or only compares with what the mock returned, green means nothing.

**Trusting the names and versions it writes.** It learned from a lot of old code, so it often writes `@MockBean` or `spring-boot-starter-web`. Compile it, run it, then check the official documentation.

**Handing over the keys.** Do not paste `.env`, tokens or user data into a chat. Do not let an agent SSH into the live server. Commands that delete data are for you to type.

When you read a diff, look hardest at four things: who may do this, money, migrations, and what happens if it fails halfway.

## Your turn

If you have no agent, write the code yourself and keep the other steps.

1. Create a branch `delete-category`. Add `createCategory` to `ApiClient`, modelled on `createExpense`. Write `CategoryDeleteTest` with the three tests **first**, then run it. Two are red. The 404 test is green already, because a path that does not exist answers 404 too.
2. Hand over the task in the five parts.
3. Read `git diff main`. For each line, say what it does. Ask the agent about any line you cannot explain, then check its answer.
4. Break it: replace `find(ownerId, id)` with a lookup that ignores the owner. Exactly one test must go red. Put it back.
5. Open a pull request, wait for a green CI, merge.

You got it right when `./mvnw verify` says `BUILD SUCCESS` and you can explain why a category in use leads to a 409 although there is no `if` anywhere.

## Check yourself

::::deep[The agent says "done, all tests are green". What do you look at first?]
The diff of the tests. Do they ask about the right rules, and was an old test deleted or changed? Only then read the code.
::::

::::deep[Why does a category in use lead to a 409 although the service does not check?]
The foreign key in PostgreSQL refuses the delete. Spring turns that error into a `DataIntegrityViolationException`, and `ApiExceptionHandler` already turns that into a 409.
::::

::::deep[Why split a big task into several small requests?]
You can only check what you have read in full. In a small diff you see the mistakes, and if it goes wrong you drop exactly one commit.
::::

## When an interviewer asks

:::interview[How do you use AI when you write code?]{level=junior}
**I use it to write faster, but I write the rules and the tests first, read the whole diff, and merge only lines I can explain.**

Code written by AI usually looks right, so I look hardest at access rules, money and migrations. I never give it secrets or user data.
:::
