---
title: Working with an AI agent
goal: Hand a task to an AI agent in a way you can check, and know where to look for mistakes in code that seems fine.
minutes: 40
---

You type into the chat: "please add deleting categories". A few minutes later there is an endpoint, and the heart of it is this method:

```java
public void delete(Long ownerId, Long id) {
    categories.deleteById(id);
}
```

Deleting an empty category works. Deleting one that still has expenses gives a 409, and nothing is lost. But this code is not ready to merge.

## The missing permission check in AI-written code

**Wrong code from an AI is still tidy and in the right style, so check the rules you never told it.**

The method takes `ownerId` but never uses it, so anybody who is logged in can delete somebody else's category. With a single account you would never notice. A test with two users catches it at once:

```text
CategoryDeleteTest.refusesToDeleteTheCategoryOfSomebodyElse
expected: 404
 but was: 204
```

Change it to `categories.delete(find(ownerId, id));`, because `find` only looks among the categories of `ownerId`.

A language model continues a piece of text in the most plausible way, based on the enormous amount of text it was trained on. You never told it that only the owner may delete.

## How an AI agent works: a loop that calls tools

**An AI agent is a language model that may use tools: read files, change files, run commands.**

It runs in a loop: the model picks an action, a tool carries it out, and the result goes back to the model. This program simulates that loop, with the model's answers written in advance:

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

The model knows only what is in `history`, not a rule you did not write or a file it did not open. In turn 3 it kept fixing because of a red test, meaning a test that failed. Without tests, it stops when the code looks finished.

## How to write a prompt with rules, limits and tests

**A prompt must state the rules, an example, the limits and the check, because the agent knows nothing about your project yet.**

A prompt is the request you send to an AI. Here is the same task again:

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

| Part | What it is for |
| --- | --- |
| Rules | State what you can check |
| Read first | Points to an example to follow |
| Do not | Keeps the change small enough to read in full |
| Check | The agent finds and fixes its own mistakes before you read |

Rules that every task needs go into `AGENTS.md` or `CLAUDE.md` in the root folder. Many agents read that file by themselves when they start.

Do not paste `.env`, tokens or user data into a chat, do not let an agent SSH into the live server, and type commands that delete data yourself.

## How to review AI-written code before merging

**Read the tests first, then the code, and merge only when you have read all of it.**

Let the agent work on a branch of its own, then look at the changes against `main`:

```bash
git status
git diff main
```

1. Read the tests. If a test was deleted, loosened, or only compares with what a mock (a fake object in tests) returned, a green result proves nothing.
2. Read the code, and look hardest at who may do this, money, migrations, and what happens if it fails halfway.
3. Check method names and version numbers in the official documentation. AI often writes old names such as `@MockBean` and `spring-boot-starter-web`. In Spring Boot 4 they are `@MockitoBean` and `spring-boot-starter-webmvc`.

Reading like this sometimes takes longer than the agent took to write. But when the app breaks, you are the one who has to fix it.

## Your turn

If you have no agent, write the code yourself and keep the other steps.

1. Create a branch `delete-category`. Add `createCategory` to `ApiClient`, modelled on `createExpense`. Write `CategoryDeleteTest` with the three tests first, then run it. Two are red. The 404 test is green already, because a path that does not exist answers 404 too.
2. Hand over the task as in the example above.
3. Read `git diff main`. For each line, say what it does. Ask the agent about any line you cannot explain, then check its answer.
4. Break it: replace `find(ownerId, id)` with a lookup that ignores the owner. Exactly one test must go red. Put it back.
5. Open a pull request, wait for a green CI, merge.

You got it right when `./mvnw verify` says `BUILD SUCCESS` and you can explain why a category in use leads to a 409 although there is no `if` anywhere.

## Check yourself

::::deep[The agent says "done, all tests are green". What do you look at first?]
The diff of the tests. Do they check the right rules, and was an old test deleted or changed? Only then read the code.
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
