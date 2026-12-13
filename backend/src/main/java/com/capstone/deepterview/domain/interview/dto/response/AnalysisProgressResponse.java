package com.capstone.deepterview.domain.interview.dto.response;

import com.capstone.deepterview.domain.answer.domain.Answer;
import com.capstone.deepterview.domain.report.domain.FeedbackReport;
import java.util.List;
import com.fasterxml.jackson.annotation.JsonProperty;

public record AnalysisProgressResponse(
		Long sessionId,
		int totalAnswers,
		int speechAnalyzed,
		int nonverbalAnalyzed,
		int starAnalyzed,
		int llmFeedbackDone,
		boolean reportReady,
		int eligibleAnswers
) {
	public static AnalysisProgressResponse from(Long sessionId, List<Answer> answers, FeedbackReport report) {
		List<Answer> eligible = answers.stream().filter(Answer::isAnalysisEligible).toList();
		return new AnalysisProgressResponse(sessionId, answers.size(),
				(int) eligible.stream().filter(a -> a.getSpeechAnalysis() != null).count(),
				(int) eligible.stream().filter(a -> a.getNonverbalAnalysis() != null).count(),
				(int) eligible.stream().filter(Answer::hasValidStar).count(),
				(int) eligible.stream().filter(Answer::hasValidFeedback).count(),
				report != null && !report.needsRegeneration(eligible), eligible.size());
	}

	@JsonProperty("progressPercent")
	public int progressPercent() {
		if (eligibleAnswers == 0) return 0;
		double speech = (double) speechAnalyzed / eligibleAnswers * 20;
		double star = (double) starAnalyzed / eligibleAnswers * 30;
		double llm = (double) llmFeedbackDone / eligibleAnswers * 30;
		double report = reportReady ? 20 : 0;
		return Math.min(100, (int) Math.round(speech + star + llm + report));
	}
}
