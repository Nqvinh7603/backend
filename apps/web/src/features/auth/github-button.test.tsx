import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import { authStrings } from "./strings";
import { githubLoginHref, GithubLink } from "./github-button";
import { authProviders, forgetAuthProviders, parseProviders } from "./providers";

describe("GitHub sign-in button", () => {
  it("Given GitHub sign-in is on, When rendered, Then a monochrome GitHub link to the login route with the label", () => {
    const html = renderToStaticMarkup(<GithubLink enabled label={authStrings("vi").github} href={githubLoginHref()} />);
    expect(html).toContain('href="/api/auth/login?provider=github"');
    expect(html).toContain("Tiếp tục với GitHub");
    expect(html).toContain('fill="currentColor"');
    expect(html).not.toMatch(/gradient/i);
  });

  it("Given GitHub sign-in is off (no OAuth app yet), When rendered, Then nothing at all", () => {
    expect(renderToStaticMarkup(<GithubLink enabled={false} label="x" href={githubLoginHref()} />)).toBe("");
  });

  it("Given the sign-up options, Then they travel with the provider (newsletter, locale)", () => {
    expect(githubLoginHref("notify=1&locale=en")).toBe("/api/auth/login?provider=github&notify=1&locale=en");
  });

  it("Given English, Then the label is English", () => {
    expect(authStrings("en").github).toBe("Continue with GitHub");
  });
});

describe("authProviders", () => {
  afterEach(() => forgetAuthProviders());

  it("Given the API says github true, Then on; anything else, Then off", () => {
    expect(parseProviders({ google: true, github: true }).github).toBe(true);
    expect(parseProviders({ github: "yes" }).github).toBe(false);
    expect(parseProviders(null).github).toBe(false);
  });

  it("Given the API cannot be reached, Then GitHub stays hidden and the next page asks again", async () => {
    let calls = 0;
    const failing = (() => {
      calls++;
      return Promise.reject(new Error("offline"));
    }) as unknown as typeof fetch;
    expect((await authProviders(failing)).github).toBe(false);
    expect((await authProviders(failing)).github).toBe(false);
    expect(calls).toBe(2);
  });
});
