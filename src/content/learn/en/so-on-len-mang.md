---
title: "Review sheet: tests, Docker and going live"
goal: Retell the journey of one line of code from your machine to the server, and find what is still missing.
minutes: 15
kind: sheet
---

You change one error message on your laptop. A few minutes later Lan opens a phone and sees the new one. Most of the lessons in this stage lie on that road. If you can say where the change passes, and what kind of mistake each stop catches, you have this stage.

## One sentence each

Cover the right-hand column, say it in your own words, then compare. If you get stuck, the name links to its lesson.

| Thing | One sentence |
| --- | --- |
| [Unit test](https://steelreed.com/en/learn/unit-test/) | Calls one class directly, with stand-ins around it, to check a rule. |
| [Web slice test](https://steelreed.com/en/learn/test-api/) | Sends fake requests to the real controller, to check status codes, JSON and access. |
| [Test with a real database](https://steelreed.com/en/learn/test-voi-database-that/) | Starts PostgreSQL in Docker, runs the whole app, then throws it away. |
| [Log](https://steelreed.com/en/learn/log-va-tim-loi/) | The diary the app keeps. Read the last `Caused by` first. |
| [Environment variable](https://steelreed.com/en/learn/cau-hinh-va-bi-mat/) | A value that belongs to one place, passed in when the app starts, never in Git. |
| [Image](https://steelreed.com/en/learn/docker-la-gi/) | A read-only package with the app and everything it needs. |
| [Container](https://steelreed.com/en/learn/docker-la-gi/) | A process started from an image, walled off from the rest of the machine. |
| [Dockerfile](https://steelreed.com/en/learn/dockerfile-cho-spring-boot/) | The steps that make an image. What rarely changes goes first. |
| [Docker Compose](https://steelreed.com/en/learn/docker-compose/) | One file with every container and how they connect. |
| [CI](https://steelreed.com/en/learn/github-actions/) | Another machine runs all the tests whenever the code changes. |
| [SSH](https://steelreed.com/en/learn/thue-server-va-ssh/) | A command line from a distance, opened with a key pair. |
| [HTTPS](https://steelreed.com/en/learn/len-server-voi-https/) | HTTP inside encryption, with a certificate that proves the domain. |
| [Backup](https://steelreed.com/en/learn/sao-luu-va-khoi-phuc/) | A copy somewhere else that you have restored from at least once. |
| [AI agent](https://steelreed.com/en/learn/lam-viec-voi-ai/) | A language model that may use tools. It writes; you set the rules, keep the tests and read the diff. |

## Retell it from ci.yml

Go from top to bottom. For each job, say on which machine it runs and what stops if it fails. The notes below the file are for comparing.

```yaml file=".github/workflows/ci.yml"
jobs:
  test:
    steps:
      - uses: actions/checkout@v7
      # ...
      - run: ./mvnw -B verify

  image:
    needs: test
    if: github.event_name == 'push'
    # ...

  deploy:
    needs: image
    # ...
    steps:
      # ...
      - name: Start the new version
        run: |
          ssh "$SSH_TARGET" 'cd expenses \
            && docker compose -f compose.prod.yaml pull app \
            && docker compose -f compose.prod.yaml up -d --wait --wait-timeout 180'
```

- `test` and `image` run on two different runners. `deploy` has a runner too, and it only gives orders to the server.
- `needs`: if the part before is red, the next one does not run.
- `if`: a pull request runs the tests and sends nothing to the server.
- `pull` fetches the new image. `up` replaces the container. `--wait` waits until the app reports healthy, and the job is red if it does not.
- `.env` does not appear here, because it exists only on the server.

## Easy to mix up

| You may think | In fact |
| --- | --- |
| Green tests mean a correct app | A test knows only what it asks. Break a line and see whether one turns red |
| `localhost` in a container is your machine | It is that container. Call the database by its service name, `db` |
| `docker compose down` deletes the data | It does not. Adding `-v` does |
| A volume is a backup | Delete a row by mistake and the volume loses it too |
| `ufw` blocks ports opened by Docker | It does not. Give the database no `ports` |
| Deleting a secret in a later commit is enough | Git history still has it. Change the secret |
| Starting an old image undoes everything | Migrations that have run stay as they are |

## Ask yourself

::::deep[A rule about money, an SQL query, a rule that "only the owner may see it". How do you test each one?]
The money rule: a unit test. The query: a test with a real PostgreSQL. The owner rule: the whole app with two accounts, because it passes through the token, the service and the query.
::::

::::deep[The app on the server answers 502 or cannot be reached. What do you look at, and in which order?]
`docker compose -f compose.prod.yaml ps` shows which container is not healthy. Then read its `logs`, the last `Caused by` first. If the app is healthy and still out of reach, look at `caddy`, then at DNS and the firewall.
::::

::::deep[Why build the image once and carry it around, instead of building it again on the server?]
What runs on the server should be packed from exactly the code that passed the tests. And the server needs no JDK, no Maven and no source code.
::::

::::deep[Where do the secrets of the project live, and where must they never be?]
The database password and the JWT key are in `.env` on the server. The SSH key for deploying is in GitHub's Secrets. They must never be in Git, in the image or in a log.
::::

::::deep[Why must DNS point to the server before you start Caddy?]
Let's Encrypt calls the domain to check that you control it. If the name does not lead to your server, nobody answers and there is no certificate.
::::

::::deep[The server is gone for good. What do you rebuild it from?]
The code and the image on GitHub, the `.env` you keep separately in a safe place, and a backup that is not on the server. If one of the three is missing, you cannot rebuild everything.
::::

## When to move on

Turn off Wi-Fi on your phone and open your API over `https://` with mobile data. Change one sentence, merge, and see it change without touching the server. Restore a backup and find that the row counts match. If you can do all three, move on. The next stage is about explaining this product to people who have never seen it.
