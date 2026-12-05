package com.vinhnq.api.coderun.domain;

/**
 * A run of a member was graded for the first time (published once per run, after the grade is stored). {@code accepted}:
 * every test of the run passed (the examples for {@link RunMode#RUN}, all tests for {@link RunMode#SUBMIT}).
 */
public record ExerciseRunGraded(long userId, String exercise, RunMode mode, boolean compiled, boolean accepted) {
}
