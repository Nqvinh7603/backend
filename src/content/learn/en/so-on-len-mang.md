---
title: "Review sheet: tests, Docker and going live"
goal: Retell the journey of one line of code from your machine to the server, and find what is still missing.
minutes: 15
kind: sheet
---

You change one error message on your laptop. A few minutes later Lan opens a phone and sees the new one. In those minutes your code passed the tests, was packed into an image and was deployed, which means put on the server and started. If you can retell those steps, and say what kind of mistake each one catches, you have this stage.

## Tests, Docker, CI and deployment, one sentence each

Cover the right-hand column, say it in your own words, then compare. If you do not remember a term, its name links to the lesson.

| Term | Summary |
| --- | --- |
| [Unit test](https://steelreed.com/en/learn/unit-test/) | Calls one class directly, with fake objects (mocks) in place of the classes it needs. |
| [Web slice test](https://steelreed.com/en/learn/test-api/) | Sends fake requests to the real controller, to check status codes, JSON and access. |
| [Test with a real database](https://steelreed.com/en/learn/test-voi-database-that/) | Starts PostgreSQL in Docker, runs the whole app for the test, then removes that database. |
| [Log](https://steelreed.com/en/learn/log-va-tim-loi/) | The lines the app writes while it runs. After an error, read the last `Caused by` first. |
| [Environment variable](https://steelreed.com/en/learn/cau-hinh-va-bi-mat/) | A setting that belongs to one machine, passed in when the app starts, never in Git. |
| [Image](https://steelreed.com/en/learn/docker-la-gi/) | A read-only package with the app and everything it needs. |
| [Container](https://steelreed.com/en/learn/docker-la-gi/) | A process started from an image, isolated from the rest of the machine. |
| [Dockerfile](https://steelreed.com/en/learn/dockerfile-cho-spring-boot/) | The file with the steps that make an image. Steps that rarely change go first. |
| [Docker Compose](https://steelreed.com/en/learn/docker-compose/) | One file with every container and how they connect. |
| [CI](https://steelreed.com/en/learn/github-actions/) | Runs all the tests automatically on another machine whenever you push code. |
| [SSH](https://steelreed.com/en/learn/thue-server-va-ssh/) | A way to open the server's command line remotely, logging in with a key pair. |
| [HTTPS](https://steelreed.com/en/learn/len-server-voi-https/) | Encrypted HTTP, with a certificate that confirms the domain. |
| [Backup](https://steelreed.com/en/learn/sao-luu-va-khoi-phuc/) | A copy of the data kept somewhere else, which you have restored from at least once. |
| [AI agent](https://steelreed.com/en/learn/lam-viec-voi-ai/) | A language model that may use tools. It writes code; you set the rules, keep the tests and read the diff. |

## Read the CI/CD pipeline in ci.yml again

Go from top to bottom. For each job (a group of steps that run on the same machine), say where it runs and which jobs will not run if it fails. The answers are below the file.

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

- `test` and `image` run on two different runners (machines that run GitHub Actions jobs). `deploy` has one too, and sends commands to the server over SSH.
- `needs`: if the job before fails, the next one does not run.
- `if`: a pull request runs the tests and sends nothing to the server.
- `pull` downloads the new image. `up` replaces the container. `--wait` waits until the app passes its healthcheck (a command that checks it is working); otherwise the job fails.
- `.env` does not appear here, because it exists only on the server.

## Common misunderstandings about tests, Docker, Git and migrations

| Misunderstanding | In fact |
| --- | --- |
| Green tests mean a correct app | A test checks only the cases you wrote. Break a line of code and see whether any test fails |
| `localhost` in a container is your machine | It is that container. Call the database by its service name, `db` |
| `docker compose down` deletes the data | It does not. Adding `-v` does |
| A volume is a backup | Delete a row by mistake and the volume loses it too |
| `ufw` blocks ports opened by Docker | It does not. Docker opens them itself, so give the database no `ports` |
| Deleting a secret in a later commit is enough | Git history still has it. Switch to a new password or key |
| Starting an old image undoes everything | The database keeps the changes of migrations that have run |

## Review questions on tests, Docker and deployment

::::deep[A rule about money, an SQL query, a rule that "only the owner may see it". How do you test each one?]
The money rule: a unit test. The query: a test with a real PostgreSQL. The owner rule: the whole app with two accounts, because it depends on the token, the service and the query.
::::

::::deep[The app on the server answers 502 or cannot be reached. What do you look at, and in which order?]
`docker compose -f compose.prod.yaml ps` shows which container is unhealthy. Then read its `logs`, the last `Caused by` first. If the app is fine but you cannot reach it, look at `caddy`, then DNS and the firewall.
::::

::::deep[Why build the image once and carry it around, instead of building it again on the server?]
That way the image on the server is made from exactly the code that passed the tests. The server also needs no JDK, no Maven and no source code.
::::

::::deep[Where do the secrets of the project live, and where must they never be?]
The database password and the JWT key are in `.env` on the server. The SSH key for deploying is in GitHub's Secrets. They must never be in Git, in the image or in a log.
::::

::::deep[Why must DNS point to the server before you start Caddy?]
Let's Encrypt calls the domain to check that you control it. If the domain does not point to your server, that check fails and there is no certificate.
::::

::::deep[The server is gone for good. What do you rebuild it from?]
The code and the image on GitHub, the `.env` you keep separately in a safe place, and a backup that is not on the server. If one of the three is missing, you cannot rebuild everything.
::::

## Check HTTPS, deployment and backups before the next stage

Turn off Wi-Fi on your phone and open your API over `https://` with mobile data. Change one sentence, merge, and see it change without touching the server. Restore a backup and find that the row counts match. If you can do all three, move on. The next stage is about explaining this product to people who have never seen it.
