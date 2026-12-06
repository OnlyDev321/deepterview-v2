package com.capstone.deepterview.domain.member.service;

import com.capstone.deepterview.domain.member.domain.OAuthProvider;
import com.capstone.deepterview.domain.member.domain.User;
import com.capstone.deepterview.domain.member.dto.request.UpdateProfileRequest;
import com.capstone.deepterview.domain.member.dto.response.MeResponse;
import com.capstone.deepterview.domain.member.repository.UserRepository;
import com.capstone.deepterview.global.exception.CustomException;
import com.capstone.deepterview.global.exception.ErrorCode;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import org.springframework.web.multipart.MultipartFile;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.Optional;
import java.util.UUID;
import javax.imageio.ImageIO;
import java.awt.Graphics2D;
import java.awt.Color;
import java.awt.image.BufferedImage;

import java.time.LocalDateTime;

@Service
@RequiredArgsConstructor
public class MemberService {

	private final UserRepository userRepository;

	@Transactional
	public String uploadAvatar(Long userId, MultipartFile file) {
		if (file == null || file.isEmpty()) {
			throw new CustomException(ErrorCode.VALIDATION_ERROR, "파일이 비어있습니다.");
		}

		if (file.getSize() > 5L * 1024 * 1024) throw new CustomException(ErrorCode.VALIDATION_ERROR, "이미지는 5MB 이하만 업로드할 수 있습니다.");
		try {
			String original = Optional.ofNullable(file.getOriginalFilename()).orElse("");
			String extension = original.contains(".") ? original.substring(original.lastIndexOf('.') + 1).toLowerCase(java.util.Locale.ROOT) : "";
			if (!java.util.Set.of("png", "jpg", "jpeg").contains(extension)) throw new CustomException(ErrorCode.VALIDATION_ERROR, "PNG 또는 JPG/JPEG 이미지만 업로드할 수 있습니다.");
			BufferedImage image = ImageIO.read(file.getInputStream());
			if (image == null) throw new CustomException(ErrorCode.VALIDATION_ERROR, "유효한 이미지 파일이 아닙니다.");
			Path projectRoot = Paths.get(System.getProperty("user.dir")).normalize();
			Path dir = projectRoot.resolve("storage/uploads").normalize();
			Files.createDirectories(dir);
			String outputFormat = extension.equals("jpg") || extension.equals("jpeg") ? "jpg" : "png";
			BufferedImage imageToWrite = image;
			if ("jpg".equals(outputFormat) && image.getColorModel().hasAlpha()) {
				BufferedImage rgbImage = new BufferedImage(image.getWidth(), image.getHeight(), BufferedImage.TYPE_INT_RGB);
				Graphics2D g = rgbImage.createGraphics();
				try {
					g.setColor(Color.WHITE);
					g.fillRect(0, 0, image.getWidth(), image.getHeight());
					g.drawImage(image, 0, 0, null);
				} finally {
					g.dispose();
				}
				imageToWrite = rgbImage;
			}
			String filename = "avatar_" + UUID.randomUUID() + "." + outputFormat;

			Path target = dir.resolve(filename).normalize();
			if (!target.startsWith(dir)) throw new CustomException(ErrorCode.VALIDATION_ERROR, "잘못된 파일 경로입니다.");
			if (!ImageIO.write(imageToWrite, outputFormat, target.toFile())) throw new IOException("No image writer");
			userRepository.findById(userId)
					.filter(user -> user.getDeletedAt() == null)
					.ifPresent(user -> {
				String old = user.getProfileImageUrl();
				if (old != null && old.startsWith("/api/v1/uploads/")) {
					try {
						Path oldPath = dir.resolve(old.substring("/api/v1/uploads/".length())).normalize();
						if (oldPath.startsWith(dir) && !oldPath.equals(target)) {
							Files.deleteIfExists(oldPath);
						}
					} catch (IOException ignored) { }
				}
				user.updateMyInfo(user.getName(), user.getBio(), "/api/v1/uploads/" + filename);
			});

			return "/api/v1/uploads/" + filename;
		} catch (CustomException e) { throw e;
		} catch (IOException e) {
			throw new CustomException(ErrorCode.INTERNAL_SERVER_ERROR, "프로필 이미지 저장에 실패했습니다.");
		}
	}

	@Transactional(readOnly = true)
	public MeResponse getMe(Long userId) {
		User user = userRepository.findById(userId)
				.filter(u -> u.getDeletedAt() == null)
				.orElseThrow(() -> new CustomException(ErrorCode.NOT_FOUND, "사용자를 찾을 수 없습니다."));
		return MeResponse.from(user);
	}

	@Transactional
	public MeResponse updateProfile(Long userId, UpdateProfileRequest request) {
		User user = userRepository.findById(userId)
				.filter(u -> u.getDeletedAt() == null)
				.orElseThrow(() -> new CustomException(ErrorCode.NOT_FOUND, "사용자를 찾을 수 없습니다."));

		String newName = request.name();
		if (newName == null || newName.trim().isEmpty()) {
			throw new CustomException(ErrorCode.VALIDATION_ERROR, "이름은 필수 입력 항목입니다.");
		}

		String imageUrl = request.profileImageUrl();
		if (imageUrl != null && !(imageUrl.startsWith("https://") || imageUrl.startsWith("http://localhost") || imageUrl.startsWith("/api/v1/uploads/")))
			throw new CustomException(ErrorCode.VALIDATION_ERROR, "프로필 이미지 URL 형식이 올바르지 않습니다.");
		user.updateMyInfo(newName, request.bio() == null ? user.getBio() : request.bio(), imageUrl == null ? user.getProfileImageUrl() : imageUrl);
		return MeResponse.from(user);
	}

	@Transactional
	public void withdraw(Long userId) {
		User user = userRepository.findById(userId)
				.filter(u -> u.getDeletedAt() == null)
				.orElseThrow(() -> new CustomException(ErrorCode.NOT_FOUND, "사용자를 찾을 수 없습니다."));

		LocalDateTime now = LocalDateTime.now();
		user.softDelete(now);
		user.getOauthList().forEach(oauth -> { oauth.clearTokens(); oauth.tombstone(now); });
	}
}

