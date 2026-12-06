package com.capstone.deepterview.domain.member.domain;

import com.capstone.deepterview.global.common.BaseTimeEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.OneToMany;
import jakarta.persistence.Table;
import lombok.Getter;

import java.util.ArrayList;
import java.util.List;

@Getter
@Entity
@Table(name = "user")
public class User extends BaseTimeEntity {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(unique = true, length = 255)
	private String email;

	@Column(name = "login_id", unique = true, length = 255)
	private String loginId;

	@Column(length = 255)
	private String password;

	@Column(nullable = false, length = 100)
	private String name;

	@Column(name = "profile_image_url", length = 500)
	private String profileImageUrl;

	private String bio;

	@Column(name = "deleted_at")
	private java.time.LocalDateTime deletedAt;

	@OneToMany(mappedBy = "user")
	private List<UserOauth> oauthList = new ArrayList<>();

	protected User() {
	}

	public static User of(String email, String name, String profileImageUrl) {
		User user = new User();
		user.email = email;
		user.name = name;
		user.profileImageUrl = profileImageUrl;
		return user;
	}

	public static User ofLocal(String loginId, String passwordHash, String name) {
		User user = new User();
		user.loginId = loginId;
		user.password = passwordHash;
		user.name = name;
		user.email = loginId.contains("@") ? loginId : loginId + "@local.deepterview.org";
		return user;
	}

	public void softDelete(java.time.LocalDateTime deletedAt) {
		this.deletedAt = deletedAt;
		this.name = "탈퇴한 사용자";
		this.email = "withdrawn-" + id + "@deleted.deepterview.invalid";
		this.loginId = "withdrawn-" + id;
		this.profileImageUrl = null;
		this.bio = null;
		this.password = null;
	}

	public void updateProfile(String name, String profileImageUrl) {
		this.name = name;
		this.profileImageUrl = profileImageUrl;
	}

	public void updateMyInfo(String name, String bio, String profileImageUrl) {
		this.name = name;
		this.bio = bio;
		this.profileImageUrl = profileImageUrl;
	}
}

