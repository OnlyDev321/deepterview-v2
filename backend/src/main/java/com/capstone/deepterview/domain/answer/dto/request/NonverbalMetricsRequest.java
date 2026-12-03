package com.capstone.deepterview.domain.answer.dto.request;

import java.util.Map;

public record NonverbalMetricsRequest(
        Float eyeContactScore,
        Float confidenceScore,
        Float anxietyScore,
        Float smileRatio,
        Float headStabilityScore,
        String dominantEmotion,
        Map<String, Double> emotionDistribution
) {}
