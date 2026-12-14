package com.capstone.deepterview.domain.tts.controller;

import com.capstone.deepterview.domain.member.dto.response.UserPrincipal;
import com.capstone.deepterview.domain.tts.dto.request.TtsRequest;
import com.capstone.deepterview.domain.tts.service.GoogleCloudTtsService;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.client.HttpStatusCodeException;
import org.springframework.web.server.ResponseStatusException;

import java.time.Duration;

@Slf4j
@Tag(name = "음성 합성 컨트롤러")
@RestController
@RequestMapping("/api/v1/tts")
@RequiredArgsConstructor
public class TtsController {
    private final GoogleCloudTtsService googleCloudTtsService;

    @PostMapping("/speak")
    public ResponseEntity<byte[]> speak(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody TtsRequest request
    ) {
        if (!googleCloudTtsService.isConfigured()) {
            return browserFallback(HttpStatus.SERVICE_UNAVAILABLE);
        }
        try {
            byte[] audio = googleCloudTtsService.synthesize(principal.getId(), request);
            return ResponseEntity.ok()
                    .contentType(MediaType.parseMediaType("audio/mpeg"))
                    .cacheControl(CacheControl.maxAge(Duration.ofHours(1)).cachePrivate())
                    .body(audio);
        } catch (HttpStatusCodeException ex) {
            if (ex.getStatusCode().value() == 429) {
                log.warn("Google TTS request was rate limited");
                return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS).build();
            }
            log.warn("Google TTS upstream request failed; using browser fallback");
            return browserFallback(HttpStatus.SERVICE_UNAVAILABLE);
        } catch (ResponseStatusException ex) {
            if (ex.getStatusCode().value() == 429) {
                return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS).build();
            }
            log.warn("TTS request could not be completed; using browser fallback");
            return browserFallback(HttpStatus.SERVICE_UNAVAILABLE);
        } catch (Exception ex) {
            log.warn("Unexpected TTS failure; using browser fallback");
            return browserFallback(HttpStatus.SERVICE_UNAVAILABLE);
        }
    }

    private ResponseEntity<byte[]> browserFallback(HttpStatus status) {
        return ResponseEntity.status(status).header("X-Tts-Fallback", "browser").build();
    }
}
