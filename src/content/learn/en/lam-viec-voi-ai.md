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

It compiles. You try deleting an empty category, and it works. You try one that still has expenses, get a 409, and nothing is lost. The method is short and looks like its neighbours. Ready to merge?

## Minh can delete Lan's category

Look at the first parameter again. The method takes `ownerId` and then forgets it, so anybody who is logged in can delete somebody else's category. Trying it alone, you would never notice. A test with two people notices at once:

```text
CategoryDeleteTest.refusesToDeleteTheCategoryOfSomebodyElse
expected: 404
 but was: 204
```

Changing it to `categories.delete(find(ownerId, id));` repairs it. The more interesting question is why wrong code looked so good. A language model continues a piece of text in the most plausible way, based on the enormous amount of text it was trained on. So even its wrong code is tidy and in the right style. And the rule "only the owner may delete" is something you never told it.

## When it stops

An AI agent is such a model with permission to use tools: read files, change files, run commands. Inside, it is a loop. In this miniature the answers of the model are written in advance:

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

The model knows only what is in `history`. A rule you did not write or a file it did not open does not exist for it. And what pulled it back on course in turn 3 was a red test. Without tests, it stops when the code looks finished.

## Hand it over again, with rules

Give it the same task again, this time as you would to a colleague who types very fast and joined the project this morning:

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

The rules use things you can measure: a status code, data that is kept or gone. "Read first" points to an example to follow. "Do not" keeps the change small enough for you to read all of it. The check lets it notice its own mistakes and repair them before it is your turn.

Rules that every task needs, such as "money is a whole number of đồng", go into a file in the root folder. Many agents read `AGENTS.md` or `CLAUDE.md` by themselves when they start.

Some things you do not hand over. Do not paste `.env`, tokens or user data into a chat, do not let an agent SSH into the live server, and type commands that delete data yourself.

## Read before you merge

Let it work on a branch of its own. When it says it is done:

```bash
git status
git diff main
```

Read the tests first. If a test was deleted, loosened, or only compares with what the mock returned, green means nothing. Then read the code, and look hardest at four things: who may do this, money, migrations, and what happens if it fails halfway.

It learned from a lot of old code, so it often writes `@MockBean` or `spring-boot-starter-web`. Check method names and version numbers in the official documentation.

Reading like this takes time, sometimes longer than the agent took to write. But when the app breaks at midnight, you are the one who gets up to repair it.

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
