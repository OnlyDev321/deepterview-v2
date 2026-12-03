package com.capstone.deepterview.domain.interview.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;

public record AnalysisProgressResponse(
		Long sessionId,
		int totalAnswers,
		int speechAnalyzed,
		int nonverbalAnalyzed,
		int starAnalyzed,
		int llmFeedbackDone,
		boolean reportReady
) {
	@JsonProperty("progressPercent")
	public int progressPercent() {
		if (totalAnswers == 0) return 0;
		double speech = (double) speechAnalyzed / totalAnswers * 20;
		double star = (double) starAnalyzed / totalAnswers * 30;
		double llm = (double) llmFeedbackDone / totalAnswers * 30;
		double report = reportReady ? 20 : 0;
		return Math.min(100, (int) Math.round(speech + star + llm + report));
	}
}
