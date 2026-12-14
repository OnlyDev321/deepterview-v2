package com.capstone.deepterview.domain.answer.dto.response;

import com.capstone.deepterview.domain.answer.domain.Answer;
import com.capstone.deepterview.domain.answer.domain.CompletionStatus;
import com.capstone.deepterview.domain.interview.dto.response.QuestionResponse;

import java.time.LocalDateTime;

public record SubmitAnswerResponse(
		Long answerId,
		Long questionId,
		CompletionStatus completionStatus,
		String analysisStatus,
		LocalDateTime createdAt,
		String polishedTranscript,
		QuestionResponse nextQuestion
) {
	public static SubmitAnswerResponse of(Answer answer) {
		return of(answer, answer.analysisText(), null);
	}

	public static SubmitAnswerResponse of(Answer answer, String polishedTranscript, QuestionResponse nextQuestion) {
		return new SubmitAnswerResponse(
				answer.getId(),
				answer.getQuestion().getId(),
				answer.getCompletionStatus(),
				"PROCESSING",
				answer.getCreatedAt(),
				polishedTranscript,
				nextQuestion
		);
	}
}
