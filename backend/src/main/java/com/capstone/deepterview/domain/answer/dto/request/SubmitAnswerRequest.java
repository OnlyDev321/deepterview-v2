package com.capstone.deepterview.domain.answer.dto.request;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record SubmitAnswerRequest(
        @NotNull Long questionId,
        @NotNull @Size(max = 20000) String transcript,
        @Min(1) int durationSec,
        @NotBlank String completionStatus,
        NonverbalMetricsRequest nonverbalMetrics,
        Boolean polishTranscript
) {
    public SubmitAnswerRequest(Long questionId, String transcript, int durationSec, String completionStatus) {
        this(questionId, transcript, durationSec, completionStatus, null, null);
    }

    public SubmitAnswerRequest(Long questionId, String transcript, int durationSec, String completionStatus,
                               NonverbalMetricsRequest nonverbalMetrics) {
        this(questionId, transcript, durationSec, completionStatus, nonverbalMetrics, null);
    }

    public boolean shouldPolish() {
        return Boolean.TRUE.equals(polishTranscript);
    }
}
