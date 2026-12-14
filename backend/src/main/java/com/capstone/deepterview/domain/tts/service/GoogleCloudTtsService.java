package com.capstone.deepterview.domain.tts.service;

import com.capstone.deepterview.domain.interview.domain.AnswerLanguage;
import com.capstone.deepterview.domain.tts.dto.request.TtsRequest;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayDeque;
import java.util.Base64;
import java.util.Collections;
import java.util.Deque;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class GoogleCloudTtsService {
    private static final long RATE_WINDOW_MS = 60_000L;
    private static final int RATE_LIMIT = 40;
    private static final int MAX_CACHE_AUDIO_BYTES = 512 * 1024;

    private final String apiKey;
    private final String endpoint;
    private final int cacheMaxEntries;
    private final ObjectMapper objectMapper;
    private final RestClient restClient;
    private final Map<String, byte[]> cache;
    private final ConcurrentHashMap<Long, Deque<Long>> userRequests = new ConcurrentHashMap<>();

    public GoogleCloudTtsService(
            @Value("${app.tts.google-api-key:}") String apiKey,
            @Value("${app.tts.endpoint:https://texttospeech.googleapis.com/v1/text:synthesize}") String endpoint,
            @Value("${app.tts.cache-max-entries:40}") int cacheMaxEntries,
            ObjectMapper objectMapper
    ) {
        this.apiKey = apiKey;
        this.endpoint = endpoint;
        this.cacheMaxEntries = cacheMaxEntries;
        this.objectMapper = objectMapper;
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(5_000);
        requestFactory.setReadTimeout(15_000);
        this.restClient = RestClient.builder().requestFactory(requestFactory).build();
        this.cache = Collections.synchronizedMap(new LinkedHashMap<>(16, 0.75f, true) {
            @Override
            protected boolean removeEldestEntry(Map.Entry<String, byte[]> eldest) {
                return size() > Math.max(1, GoogleCloudTtsService.this.cacheMaxEntries);
            }
        });
    }

    public boolean isConfigured() {
        return apiKey != null && !apiKey.isBlank();
    }

    public byte[] synthesize(Long userId, TtsRequest request) {
        if (!isConfigured()) throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "TTS is not configured");
        String text = normalize(request.text());
        if (text.isBlank()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Text is empty");
        AnswerLanguage language = request.resolvedLanguage();
        String gender = request.resolvedGender();
        double rate = request.resolvedSpeakingRate();
        String cacheKey = cacheKey(text, language, gender, rate);
        byte[] cached = cache.get(cacheKey);
        if (cached != null) return cached.clone();

        enforceRateLimit(userId);
        Voice voice = voice(language, gender);
        byte[] audio;
        try {
            audio = requestAudio(text, voice.languageCode(), voice.primaryName(), rate);
        } catch (HttpClientErrorException ex) {
            int status = ex.getStatusCode().value();
            if (voice.fallbackName() == null || status < 400 || status >= 500 || status == 401 || status == 403 || status == 429) {
                throw ex;
            }
            audio = requestAudio(text, voice.languageCode(), voice.fallbackName(), rate);
        }
        if (audio.length <= MAX_CACHE_AUDIO_BYTES) cache.put(cacheKey, audio.clone());
        return audio;
    }

    private byte[] requestAudio(String text, String languageCode, String voiceName, double rate) {
        Map<String, Object> payload = Map.of(
                "input", Map.of("text", text),
                "voice", Map.of("languageCode", languageCode, "name", voiceName),
                "audioConfig", Map.of("audioEncoding", "MP3", "speakingRate", rate)
        );
        try {
            String response = restClient.post()
                    .uri(endpoint)
                    .header("x-goog-api-key", apiKey)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(payload)
                    .retrieve()
                    .body(String.class);
            JsonNode root = objectMapper.readTree(response);
            String encoded = root.path("audioContent").asText(null);
            if (encoded == null || encoded.isBlank()) throw new IllegalStateException("Google TTS response omitted audioContent");
            return Base64.getDecoder().decode(encoded);
        } catch (RestClientResponseException ex) {
            // Do not include upstream response details: they can contain sensitive request context.
            throw ex;
        } catch (Exception ex) {
            if (ex instanceof RuntimeException runtimeException) throw runtimeException;
            throw new IllegalStateException("Unable to parse Google TTS response", ex);
        }
    }

    private void enforceRateLimit(Long userId) {
        long now = System.currentTimeMillis();
        Deque<Long> requests = userRequests.computeIfAbsent(userId, ignored -> new ArrayDeque<>());
        synchronized (requests) {
            while (!requests.isEmpty() && now - requests.peekFirst() >= RATE_WINDOW_MS) requests.removeFirst();
            if (requests.size() >= RATE_LIMIT) {
                throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "TTS request limit exceeded");
            }
            requests.addLast(now);
        }
    }

    private String normalize(String input) {
        if (input == null) return "";
        String normalized = input.replaceAll("\\*\\*(.*?)\\*\\*", "$1")
                .replaceAll("__(.*?)__", "$1")
                .replace("`", "")
                .replaceAll("\\s+", " ")
                .trim();
        return normalized.length() > 1_000 ? normalized.substring(0, 1_000) : normalized;
    }

    private String cacheKey(String text, AnswerLanguage language, String gender, double rate) {
        String value = text + "|" + language + "|" + gender + "|" + String.format(Locale.ROOT, "%.2f", rate);
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8));
            return Base64.getUrlEncoder().withoutPadding().encodeToString(digest);
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 is unavailable", ex);
        }
    }

    private Voice voice(AnswerLanguage language, String gender) {
        boolean male = "MALE".equals(gender);
        return switch (language) {
            case VIETNAMESE -> new Voice("vi-VN", male ? "vi-VN-Chirp3-HD-Charon" : "vi-VN-Chirp3-HD-Aoede", male ? "vi-VN-Neural2-D" : "vi-VN-Neural2-A");
            case ENGLISH -> new Voice("en-US", male ? "en-US-Chirp3-HD-Charon" : "en-US-Chirp3-HD-Aoede", male ? "en-US-Neural2-J" : "en-US-Neural2-F");
            case KOREAN -> new Voice("ko-KR", male ? "ko-KR-Chirp3-HD-Charon" : "ko-KR-Chirp3-HD-Aoede", male ? "ko-KR-Neural2-C" : "ko-KR-Neural2-B");
        };
    }

    private record Voice(String languageCode, String primaryName, String fallbackName) {}
}
