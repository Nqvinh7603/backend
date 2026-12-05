package com.vinhnq.api.mail.domain;

/**
 * The one transactional welcome mail of a new member: three starter links, each an absolute URL already tagged with
 * {@code ?ref=email-welcome}.
 *
 * @param questionUrl the free starter interview question (30-second card)
 * @param simulationUrl the Kafka consumer-group simulation
 * @param sqlUrl the first SQL exercise
 * @param trialUsesPerDay free Pro trial uses a member gets each day
 */
public record WelcomeMail(String questionUrl, String simulationUrl, String sqlUrl, int trialUsesPerDay) {
}
