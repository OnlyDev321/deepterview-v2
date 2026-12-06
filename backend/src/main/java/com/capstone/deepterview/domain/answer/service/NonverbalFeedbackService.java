package com.capstone.deepterview.domain.answer.service;

import com.capstone.deepterview.domain.answer.domain.Answer;
import com.capstone.deepterview.domain.answer.domain.Emotion;
import com.capstone.deepterview.domain.answer.domain.NonverbalAnalysis;
import com.capstone.deepterview.domain.answer.dto.request.NonverbalMetricsRequest;
import com.capstone.deepterview.domain.answer.repository.NonverbalAnalysisRepository;
import com.capstone.deepterview.domain.interview.domain.AnswerLanguage;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class NonverbalFeedbackService {
	private static final int MAX_EMOTION_DISTRIBUTION_ENTRIES = 10;
	private static final int MAX_EMOTION_KEY_LENGTH = 32;

	private final NonverbalAnalysisRepository nonverbalAnalysisRepository;
	private final ObjectMapper objectMapper;

	public void save(Answer answer, NonverbalMetricsRequest metrics, AnswerLanguage language) {
		Emotion emotion = normalizeEmotion(metrics.dominantEmotion());
		Float eyeContact = clamp(metrics.eyeContactScore());
		Float confidence = clamp(metrics.confidenceScore());
		Float anxiety = clamp(metrics.anxietyScore());
		Float smile = clamp(metrics.smileRatio());
		Float headStability = clamp(metrics.headStabilityScore());

		String distributionJson = null;
		Map<String, Double> sanitizedDistribution = sanitizeEmotionDistribution(metrics.emotionDistribution());
		if (!sanitizedDistribution.isEmpty()) {
			try {
				distributionJson = objectMapper.writeValueAsString(sanitizedDistribution);
			} catch (Exception ignored) {
				// Omit invalid distribution map while preserving numeric metrics.
			}
		}

		nonverbalAnalysisRepository.save(NonverbalAnalysis.create(
				answer,
				eyeContact,
				confidence,
				anxiety,
				smile,
				headStability,
				emotion,
				distributionJson,
				generateFeedback(eyeContact, anxiety, headStability, language)));
	}

	private Float clamp(Float score) {
		if (score == null || !Float.isFinite(score)) {
			return null;
		}
		return Math.max(0f, Math.min(100f, score));
	}

	private Map<String, Double> sanitizeEmotionDistribution(Map<String, Double> raw) {
		if (raw == null || raw.isEmpty()) {
			return Map.of();
		}
		Map<String, Double> sanitized = new LinkedHashMap<>();
		for (Map.Entry<String, Double> entry : raw.entrySet()) {
			String key = entry.getKey();
			Double value = entry.getValue();
			if (key == null || key.isBlank() || value == null
					|| !Double.isFinite(value) || !Float.isFinite(value.floatValue())) {
				continue;
			}
			String normalizedKey = key.trim().toUpperCase(Locale.ROOT);
			if ("SURPRISED".equals(normalizedKey)) {
				normalizedKey = "SURPRISE";
			}
			if (normalizedKey.length() > MAX_EMOTION_KEY_LENGTH) {
				normalizedKey = normalizedKey.substring(0, MAX_EMOTION_KEY_LENGTH);
			}
			if (!sanitized.containsKey(normalizedKey) && sanitized.size() >= MAX_EMOTION_DISTRIBUTION_ENTRIES) {
				continue;
			}
			sanitized.merge(normalizedKey, value, Double::sum);
		}
		return sanitized;
	}

	private Emotion normalizeEmotion(String value) {
		if (value == null || value.isBlank()) return Emotion.NEUTRAL;
		String normalized = value.trim().toUpperCase(Locale.ROOT);
		if ("SURPRISED".equals(normalized)) normalized = "SURPRISE";
		try {
			return Emotion.valueOf(normalized);
		} catch (IllegalArgumentException ignored) {
			return Emotion.NEUTRAL;
		}
	}

	private String generateFeedback(Float eyeContactScore, Float anxietyScore, Float headStabilityScore, AnswerLanguage lang) {
		AnswerLanguage safeLang = lang != null ? lang : AnswerLanguage.KOREAN;
		StringBuilder sb = new StringBuilder();

		if (eyeContactScore != null) {
			if (eyeContactScore < 50) {
				switch (safeLang) {
					case ENGLISH -> sb.append("Your eye contact ratio is low, which may make you appear less confident. Practice looking directly at the camera when answering. ");
					case VIETNAMESE -> sb.append("Tỷ lệ giao tiếp bằng mắt thấp, có thể khiến bạn trông thiếu tự tin. Hãy tập nhìn thẳng vào camera khi trả lời. ");
					default -> sb.append("카메라(면접관)를 바라보는 비율이 낮아 시선이 다소 불안정해 보일 수 있습니다. 답변 시 정면을 응시하는 연습을 해보세요. ");
				}
			} else if (eyeContactScore < 80) {
				switch (safeLang) {
					case ENGLISH -> sb.append("Your eye contact is generally good, though it occasionally wanders. Keep your focus steady on the camera. ");
					case VIETNAMESE -> sb.append("Giao tiếp bằng mắt nhìn chung tốt, nhưng đôi khi ánh mắt bị phân tán. Hãy tập trung nhìn thẳng vào camera nhiều hơn. ");
					default -> sb.append("시선 처리가 대체로 양호하지만, 가끔 시선이 분산되는 경향이 있습니다. 조금 더 집중력 있게 정면을 응시하는 것이 좋습니다. ");
				}
			} else {
				switch (safeLang) {
					case ENGLISH -> sb.append("Your eye contact is excellent, conveying trust and sincerity to the interviewer. ");
					case VIETNAMESE -> sb.append("Duy trì giao tiếp mắt rất tốt, tạo niềm tin và sự chân thành với người phỏng vấn. ");
					default -> sb.append("아이컨택 유지율이 매우 우수하여 면접관에게 신뢰감과 진정성을 줍니다. ");
				}
			}
		}

		if (anxietyScore != null) {
			if (anxietyScore > 45) {
				switch (safeLang) {
					case ENGLISH -> sb.append("Some signs of nervousness were observed. Take a deep breath before answering and maintain a relaxed expression. ");
					case VIETNAMESE -> sb.append("Có dấu hiệu căng thẳng nhẹ qua biểu cảm và cử chỉ. Hãy hít thở sâu trước khi trả lời và giữ biểu cảm tự nhiên. ");
					default -> sb.append("표정이나 움직임에서 다소 긴장한 모습이 관찰됩니다. 답변 시작 전에 깊게 호흡하고 자연스러운 미소를 지어보세요. ");
				}
			} else {
				switch (safeLang) {
					case ENGLISH -> sb.append("You answered with a calm and composed demeanor. ");
					case VIETNAMESE -> sb.append("Bạn trả lời với thái độ điềm tĩnh và ổn định. ");
					default -> sb.append("차분하고 안정감 있는 태도로 답변하셨습니다. ");
				}
			}
		}

		if (headStabilityScore != null) {
			if (headStabilityScore < 75) {
				switch (safeLang) {
					case ENGLISH -> sb.append("Frequent head movement was detected. Relax your shoulders and keep your posture steady while speaking.");
					case VIETNAMESE -> sb.append("Phát hiện cử động đầu khá thường xuyên. Hãy thả lỏng vai và giữ tư thế ổn định khi nói.");
					default -> sb.append("답변 중 머리 움직임이 다소 잦습니다. 몸의 긴장을 풀고 자세를 안정적으로 유지하며 말해 보세요.");
				}
			} else {
				switch (safeLang) {
					case ENGLISH -> sb.append("Your head posture remained steady, reinforcing credibility.");
					case VIETNAMESE -> sb.append("Tư thế đầu ổn định, giúp tăng độ tin cậy khi trình bày.");
					default -> sb.append("움직임이 흔들림 없이 안정적이어서 신뢰도를 높여줍니다.");
				}
			}
		}

		return sb.toString().trim();
	}
}
