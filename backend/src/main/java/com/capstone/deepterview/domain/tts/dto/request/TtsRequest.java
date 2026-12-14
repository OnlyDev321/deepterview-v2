package com.capstone.deepterview.domain.tts.dto.request;

import com.capstone.deepterview.domain.interview.domain.AnswerLanguage;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record TtsRequest(
        @NotBlank @Size(max = 1000) String text,
        AnswerLanguage language,
        String gender,
        Double speakingRate
) {
    public AnswerLanguage resolvedLanguage() {
        return language != null ? language : AnswerLanguage.KOREAN;
    }

    public String resolvedGender() {
        return "MALE".equalsIgnoreCase(gender) ? "MALE" : "FEMALE";
    }

    public double resolvedSpeakingRate() {
        if (speakingRate == null || !Double.isFinite(speakingRate)) return 1.0;
        return Math.max(0.75, Math.min(1.35, speakingRate));
    }
}
