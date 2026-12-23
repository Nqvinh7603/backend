import { describe, expect, it } from "vitest";
import { STEPS_MAX } from "@/features/companion/feedback";
import { HANDLE_MAX, LINK_MAX, mentorPayload, mentorProblems, type MentorRequest } from "./request";

const FULL: MentorRequest = { goal: "  Đang làm Java một năm, cần ôn Spring và luyện nói  ", when: "quarter", email: " minhanh@example.com ", handle: " Discord: minhanh ", link: "github.com/minhanh" };
const EMPTY: MentorRequest = { goal: "", when: null, email: "", handle: "", link: "" };
const CONTEXT = { url: "/mentor/", locale: "vi" };

describe("mentorProblems", () => {
  it("Given a full request, Then nothing is wrong", () => {
    expect(mentorProblems(FULL)).toEqual([]);
  });

  it("Given only the three required answers, Then nothing is wrong", () => {
    expect(mentorProblems({ ...FULL, handle: "", link: "" })).toEqual([]);
  });

  it("Given an empty form, Then the required fields are listed in the order of the form", () => {
    expect(mentorProblems(EMPTY)).toEqual(["goal", "when", "email"]);
  });

  it("Given spaces only or a few letters, Then the goal is too short", () => {
    for (const goal of ["          ", "học Java"]) expect(mentorProblems({ ...FULL, goal })).toEqual(["goal"]);
  });

  it.each(["minhanh", "minhanh@", "minh anh@example.com", "minhanh@example"])("Given the address %s, Then the email is wrong", (email) => {
    expect(mentorProblems({ ...FULL, email })).toEqual(["email"]);
  });

  it.each(["github", "http://localhost", "linkedin.com/in/minh anh", "javascript:alert(1)", `https://example.com/${"a".repeat(LINK_MAX)}`])("Given the link %s, Then it is wrong", (link) => {
    expect(mentorProblems({ ...FULL, link })).toEqual(["link"]);
  });

  it.each(["github.com/minhanh", "https://www.linkedin.com/in/minhanh/", "http://minhanh.example.com/cv.pdf"])("Given the link %s, Then it is fine", (link) => {
    expect(mentorProblems({ ...FULL, link })).toEqual([]);
  });
});

describe("mentorPayload", () => {
  it("Given a full request, Then it is sent as MENTOR with trimmed text, a full link and one answer per line", () => {
    expect(mentorPayload(FULL, CONTEXT)).toEqual({
      kind: "MENTOR",
      message: "Đang làm Java một năm, cần ôn Spring và luyện nói",
      steps: "Cần khi nào: 1–3 tháng tới\nNhắn tin: Discord: minhanh\nCV hoặc hồ sơ: https://github.com/minhanh",
      email: "minhanh@example.com",
      context: CONTEXT,
    });
  });

  it("Given no messaging account and no link, Then their lines are left out", () => {
    expect(mentorPayload({ ...FULL, handle: " ", link: " " }, CONTEXT).steps).toBe("Cần khi nào: 1–3 tháng tới");
  });

  it("Given the longest answers, Then they still fit the field on the API", () => {
    const longest = { ...FULL, handle: "a".repeat(HANDLE_MAX), link: `https://example.com/${"a".repeat(LINK_MAX - 20)}` };
    expect(mentorProblems(longest)).toEqual([]);
    expect(mentorPayload(longest, CONTEXT).steps.length).toBeLessThanOrEqual(STEPS_MAX);
  });
});
