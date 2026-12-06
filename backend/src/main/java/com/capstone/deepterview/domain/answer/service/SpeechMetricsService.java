package com.capstone.deepterview.domain.answer.service;

import com.capstone.deepterview.domain.answer.domain.Answer;
import com.capstone.deepterview.domain.answer.domain.SpeechAnalysis;
import com.capstone.deepterview.domain.answer.repository.SpeechAnalysisRepository;
import com.capstone.deepterview.domain.interview.domain.AnswerLanguage;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.Collections;
import java.util.EnumMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Service
@RequiredArgsConstructor
public class SpeechMetricsService {
	private static final Map<AnswerLanguage, String[]> FILLER_WORDS = Map.of(
			AnswerLanguage.KOREAN, new String[]{"음", "어", "그", "저", "그러니까", "약간"},
			AnswerLanguage.ENGLISH, new String[]{"um", "uh", "like", "you know", "actually", "basically"},
			AnswerLanguage.VIETNAMESE, new String[]{"ừ", "ờ", "à", "thì", "kiểu như", "nói chung"}
	);

	private record FillerPattern(String word, Pattern pattern) {}

	private static final Map<AnswerLanguage, List<FillerPattern>> FILLER_PATTERNS;

	static {
		Map<AnswerLanguage, List<FillerPattern>> compiled = new EnumMap<>(AnswerLanguage.class);
		FILLER_WORDS.forEach((lang, words) -> {
			List<FillerPattern> patterns = new ArrayList<>(words.length);
			for (String filler : words) {
				String expression = "(?<![\\p{L}\\p{N}])"
						+ Pattern.quote(filler.toLowerCase(Locale.ROOT))
						+ "(?![\\p{L}\\p{N}])";
				patterns.add(new FillerPattern(filler, Pattern.compile(expression)));
			}
			compiled.put(lang, List.copyOf(patterns));
		});
		FILLER_PATTERNS = Collections.unmodifiableMap(compiled);
	}

	private final SpeechAnalysisRepository speechAnalysisRepository;
	private final ObjectMapper objectMapper;

	public void analyzeAndSave(Answer answer, String transcript, int durationSec, AnswerLanguage language) {
		if (isTimeoutOrBlank(transcript)) {
			return;
		}

		AnswerLanguage safeLang = language != null ? language : AnswerLanguage.KOREAN;
		String[] words = transcript.trim().split("\\s+");
		float wpm = words.length * 60f / Math.max(durationSec, 1);
		Map<String, Integer> fillers = countFillers(transcript, safeLang);
		int fillerCount = fillers.values().stream().mapToInt(Integer::intValue).sum();
		float paceScore = paceScore(wpm);
		String feedback = feedback(safeLang, paceScore, fillerCount);
		String fillerJson;
		try {
			fillerJson = objectMapper.writeValueAsString(fillers);
		} catch (Exception ignored) {
			fillerJson = "{}";
		}

		speechAnalysisRepository.save(SpeechAnalysis.create(
				answer, wpm, fillerCount, fillerJson, null, paceScore, null, feedback));
	}

	private boolean isTimeoutOrBlank(String transcript) {
		if (transcript == null || transcript.isBlank()) {
			return true;
		}
		String lower = transcript.toLowerCase(Locale.ROOT);
		return transcript.contains("(시간 초과")
				|| lower.contains("time expired")
				|| lower.contains("timed out")
				|| lower.contains("hết thời gian");
	}

	private Map<String, Integer> countFillers(String transcript, AnswerLanguage language) {
		AnswerLanguage safeLang = language != null ? language : AnswerLanguage.KOREAN;
		Map<String, Integer> counts = new LinkedHashMap<>();
		String normalized = transcript.toLowerCase(Locale.ROOT);
		List<FillerPattern> patterns = FILLER_PATTERNS.getOrDefault(safeLang, FILLER_PATTERNS.get(AnswerLanguage.KOREAN));
		for (FillerPattern fp : patterns) {
			Matcher matcher = fp.pattern().matcher(normalized);
			int count = 0;
			while (matcher.find()) {
				count++;
			}
			if (count > 0) {
				counts.put(fp.word(), count);
			}
		}
		return counts;
	}

	private float paceScore(float wpm) {
		if (wpm >= 110 && wpm <= 150) return 100;
		float distance = wpm < 110 ? 110 - wpm : wpm - 150;
		return Math.max(0, 100 - distance * 2);
	}

	private String feedback(AnswerLanguage language, float paceScore, int fillerCount) {
		AnswerLanguage safeLang = language != null ? language : AnswerLanguage.KOREAN;
		return switch (safeLang) {
			case ENGLISH -> paceScore >= 80
					? "Your speaking pace is clear. Keep filler words in check (" + fillerCount + " detected)."
					: "Try to speak closer to 110–150 words per minute and reduce filler words (" + fillerCount + " detected).";
			case VIETNAMESE -> paceScore >= 80
					? "Tốc độ nói của bạn khá rõ ràng. Hãy chú ý hạn chế từ đệm (phát hiện " + fillerCount + " lần)."
					: "Hãy thử nói gần mức 110–150 từ mỗi phút và giảm từ đệm (phát hiện " + fillerCount + " lần).";
			default -> paceScore >= 80
					? "말하기 속도가 안정적입니다. 간투사 사용(" + fillerCount + "회)을 조금 더 줄여 보세요."
					: "분당 110~150단어에 가깝게 말하고 간투사 사용(" + fillerCount + "회)을 줄여 보세요.";
		};
	}
}
