package com.capstone.deepterview.global.config;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;

import org.springframework.boot.CommandLineRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import com.capstone.deepterview.domain.interview.domain.JobCategory;
import com.capstone.deepterview.domain.interview.domain.JobCategoryTranslation;
import com.capstone.deepterview.domain.interview.domain.SessionType;
import com.capstone.deepterview.domain.interview.repository.JobCategoryRepository;
import com.capstone.deepterview.domain.interview.repository.JobCategoryTranslationRepository;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

@Component
@RequiredArgsConstructor
@Slf4j
public class DatabaseInitializer implements CommandLineRunner {

    private final JdbcTemplate jdbcTemplate;
    private final JobCategoryRepository jobCategoryRepository;
    private final JobCategoryTranslationRepository jobCategoryTranslationRepository;

    @Override
    public void run(String... args) {
        log.info("Starting database schema migration checks...");

        widenLegacyColumn("answer", "submitted_text", "LONGTEXT");
        widenLegacyColumn("answer", "transcript", "LONGTEXT");
        widenLegacyColumn("user_oauth", "access_token", "TEXT");
        widenLegacyColumn("user_oauth", "refresh_token", "VARCHAR(512)");
        for (int i = 1; i <= 3; i++) widenLegacyColumn("llm_feedback", "followup_question_" + i, "TEXT");
        ensureIndex("user_oauth", "idx_user_oauth_refresh_token", "`refresh_token`");
        ensureIndex("reaction", "idx_reaction_target", "`target_type`, `target_id`");
        ensureIndex("interview_session", "idx_session_user_created", "`user_id`, `created_at`");
        ensureIndex("question", "idx_question_session_order", "`session_id`, `order_num`");
        ensureIndex("notification", "idx_notification_recipient_deleted_created", "`recipient_id`, `deleted_at`, `created_at`");
        ensureIndex("notification", "idx_notification_recipient_read_deleted", "`recipient_id`, `is_read`, `deleted_at`");
        ensureIndex("review", "idx_review_deleted_created", "`deleted_at`, `created_at`");
        ensureIndex("review_comment", "idx_comment_review_created", "`review_id`, `created_at`");
        dropLegacyDuplicateIndex("notification", "idx_notification_recipient_list", "idx_notification_recipient_deleted_created");
        dropLegacyDuplicateIndex("notification", "idx_notification_recipient_unread", "idx_notification_recipient_read_deleted");
        seedJobCategories();
    }

    private void widenLegacyColumn(String table, String column, String definition) {
        try {
            String sql = """
                    SELECT COUNT(*) FROM information_schema.columns
                    WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ? AND
                    """ + switch (definition) {
                case "VARCHAR(512)" -> "(data_type = 'tinytext' OR (data_type = 'varchar' AND character_maximum_length < 512))";
                case "LONGTEXT" -> "data_type IN ('tinytext','varchar','text','mediumtext')";
                case "TEXT" -> "data_type IN ('tinytext','varchar')";
                default -> throw new IllegalArgumentException(definition);
            };
            Long count = jdbcTemplate.queryForObject(sql, Long.class, table, column);
            if (count != null && count > 0) {
                jdbcTemplate.execute("ALTER TABLE `" + table + "` MODIFY COLUMN `" + column + "` " + definition);
                log.info("Database schema check: Widened {}.{} to {}", table, column, definition);
            }
        } catch (Exception e) {
            log.warn("Database schema check: Could not widen {}.{} ({})", table, column, e.getMessage());
        }
    }

    private void ensureIndex(String table, String indexName, String columnsSql) {
        try {
            Long tableCount = jdbcTemplate.queryForObject("""
                    SELECT COUNT(*) FROM information_schema.tables
                    WHERE table_schema = DATABASE() AND table_name = ?
                    """, Long.class, table);
            if (tableCount == null || tableCount == 0) {
                return;
            }
            String orderedColumns = columnsSql.replace("`", "").replace(" ", "");
            var matches = jdbcTemplate.queryForList("""
                    SELECT index_name FROM information_schema.statistics
                    WHERE table_schema = DATABASE() AND table_name = ?
                    GROUP BY index_name, non_unique
                    HAVING index_name = ? OR (non_unique = 1 AND COUNT(sub_part) = 0
                        AND GROUP_CONCAT(column_name ORDER BY seq_in_index) = ?)
                    """, String.class, table, indexName, orderedColumns);
            if (matches.isEmpty()) {
                jdbcTemplate.execute("CREATE INDEX `" + indexName + "` ON `" + table + "` (" + columnsSql + ")");
                log.info("Database schema check: Created index {} on {}", indexName, table);
            }
        } catch (Exception e) {
            log.warn("Database schema check: Could not ensure index {} on {} ({})", indexName, table, e.getMessage());
        }
    }

    private void dropLegacyDuplicateIndex(String table, String legacyIndexName, String canonicalIndexName) {
        if (legacyIndexName == null || canonicalIndexName == null || legacyIndexName.equalsIgnoreCase(canonicalIndexName)) {
            return;
        }
        try {
            Long distinctCount = jdbcTemplate.queryForObject("""
                    SELECT COUNT(DISTINCT index_name) FROM information_schema.statistics
                    WHERE table_schema = DATABASE() AND table_name = ? AND index_name IN (?, ?)
                    """, Long.class, table, legacyIndexName, canonicalIndexName);
            if (distinctCount != null && distinctCount == 2) {
                jdbcTemplate.execute("ALTER TABLE `" + table + "` DROP INDEX `" + legacyIndexName + "`");
                log.info("Database schema check: Dropped legacy duplicate index {} on {} (superseded by {})",
                        legacyIndexName, table, canonicalIndexName);
            }
        } catch (Exception e) {
            log.warn("Database schema check: Could not drop legacy index {} on {} ({})",
                    legacyIndexName, table, e.getMessage());
        }
    }

    private void seedJobCategories() {
        log.info("Seeding job categories...");

        Map<CategoryKey, JobCategory> existing = new HashMap<>();
        for (JobCategory category : jobCategoryRepository.findAll()) {
            existing.putIfAbsent(CategoryKey.of(category), category);
        }

        // IT/CS department
        JobCategory it = saveCategory(existing,
                JobCategory.department("IT학과", SessionType.TECHNICAL, "IT 개발 및 기술 학과"));
        JobCategory frontend = saveCategory(existing, JobCategory.subField("프론트", it, "Frontend Development"));
        JobCategory backend = saveCategory(existing, JobCategory.subField("백엔드", it, "Backend Development"));
        JobCategory fullstack = saveCategory(existing, JobCategory.subField("풀스택", it, "Full Stack Development"));
        JobCategory aiMl = saveCategory(existing, JobCategory.subField("인공지능·머신러닝", it, "AI/ML Engineering"));
        JobCategory cloudDevops = saveCategory(existing, JobCategory.subField("클라우드·DevOps", it, "Cloud & DevOps"));
        JobCategory bridgeEng = saveCategory(existing, JobCategory.subField("브릿지 엔지니어", it, "Bridge Engineering"));
        JobCategory pm = saveCategory(existing, JobCategory.subField("프로젝트 매니저", it, "Project Management"));
        JobCategory qa = saveCategory(existing, JobCategory.subField("QA 및 테스트 자동화", it, "QA & Test Automation"));

        // Global Trade department
        JobCategory globalTrade = saveCategory(existing,
                JobCategory.department("글로벌통상학과", SessionType.GLOBAL_TRADE, "국제 무역 및 통상 학과"));
        JobCategory intTrade = saveCategory(existing, JobCategory.subField("국제무역", globalTrade, "International Trade"));
        JobCategory intLogistics = saveCategory(existing, JobCategory.subField("국제물류", globalTrade, "International Logistics"));
        JobCategory tradePractice = saveCategory(existing, JobCategory.subField("무역실무", globalTrade, "Trade Practice"));
        JobCategory globalBiz = saveCategory(existing, JobCategory.subField("글로벌비즈니스", globalTrade, "Global Business"));

        // Korean Studies department
        JobCategory koreanStudies = saveCategory(existing,
                JobCategory.department("한국학과", SessionType.KOREAN_STUDIES, "한국어, 문화, 역사, 문학 학과"));
        JobCategory korLang = saveCategory(existing, JobCategory.subField("한국어학", koreanStudies, "Korean Language"));
        JobCategory korCulture = saveCategory(existing, JobCategory.subField("한국문화", koreanStudies, "Korean Culture"));
        JobCategory korHistory = saveCategory(existing, JobCategory.subField("한국사", koreanStudies, "Korean History"));
        JobCategory korLit = saveCategory(existing, JobCategory.subField("한국문학", koreanStudies, "Korean Literature"));

        // Business department
        JobCategory business = saveCategory(existing,
                JobCategory.department("경영학과", SessionType.BUSINESS, "경영 및 마케팅 학과"));
        JobCategory marketing = saveCategory(existing, JobCategory.subField("마케팅", business, "Marketing"));
        JobCategory hr = saveCategory(existing, JobCategory.subField("인사관리", business, "Human Resources Management"));
        JobCategory finance = saveCategory(existing, JobCategory.subField("재무관리", business, "Financial Management"));
        JobCategory accounting = saveCategory(existing, JobCategory.subField("회계", business, "Accounting"));

        // Marketing department
        JobCategory marketingDept = saveCategory(existing,
                JobCategory.department("마케팅학과", SessionType.MARKETING, "마케팅 전문 학과"));
        JobCategory digitalMkt = saveCategory(existing, JobCategory.subField("디지털마케팅", marketingDept, "Digital Marketing"));
        JobCategory brandMgt = saveCategory(existing, JobCategory.subField("브랜드관리", marketingDept, "Brand Management"));
        JobCategory consumerBeh = saveCategory(existing, JobCategory.subField("소비자행동", marketingDept, "Consumer Behavior"));
        JobCategory marketRes = saveCategory(existing, JobCategory.subField("시장조사", marketingDept, "Market Research"));

        // Economics department
        JobCategory economics = saveCategory(existing,
                JobCategory.department("경제학과", SessionType.ECONOMICS, "경제 학과"));
        JobCategory microEcon = saveCategory(existing, JobCategory.subField("미시경제학", economics, "Microeconomics"));
        JobCategory macroEcon = saveCategory(existing, JobCategory.subField("거시경제학", economics, "Macroeconomics"));
        JobCategory finEcon = saveCategory(existing, JobCategory.subField("금융경제학", economics, "Financial Economics"));
        JobCategory intEcon = saveCategory(existing, JobCategory.subField("국제경제학", economics, "International Economics"));

        // Accounting & Tax department
        JobCategory accountingTax = saveCategory(existing,
                JobCategory.department("회계·세무학과", SessionType.ACCOUNTING_TAX, "회계 및 세무 학과"));
        JobCategory finAcct = saveCategory(existing, JobCategory.subField("재무회계", accountingTax, "Financial Accounting"));
        JobCategory mgmtAcct = saveCategory(existing, JobCategory.subField("관리회계", accountingTax, "Management Accounting"));
        JobCategory taxation = saveCategory(existing, JobCategory.subField("세무", accountingTax, "Taxation"));
        JobCategory auditing = saveCategory(existing, JobCategory.subField("회계감사", accountingTax, "Auditing"));

        // Media & Communication department
        JobCategory mediaComm = saveCategory(existing,
                JobCategory.department("미디어·커뮤니케이션학과", SessionType.MEDIA_COMM, "미디어 및 커뮤니케이션 학과"));
        JobCategory adPr = saveCategory(existing, JobCategory.subField("광고홍보", mediaComm, "Advertising & PR"));
        JobCategory digitalMedia = saveCategory(existing, JobCategory.subField("디지털미디어", mediaComm, "Digital Media"));
        JobCategory broadcast = saveCategory(existing, JobCategory.subField("방송·영상", mediaComm, "Broadcasting & Video"));
        JobCategory contentPlan = saveCategory(existing, JobCategory.subField("콘텐츠기획", mediaComm, "Content Planning"));

        // Design department
        JobCategory design = saveCategory(existing,
                JobCategory.department("디자인학과", SessionType.DESIGN, "디자인 학과"));
        JobCategory uiUx = saveCategory(existing, JobCategory.subField("UI/UX 디자인", design, "UI/UX Design"));
        JobCategory visualDesign = saveCategory(existing, JobCategory.subField("시각디자인", design, "Visual Design"));
        JobCategory webDesign = saveCategory(existing, JobCategory.subField("웹디자인", design, "Web Design"));
        JobCategory industrialDesign = saveCategory(existing, JobCategory.subField("산업디자인", design, "Industrial Design"));

        seedTranslations(new JobCategory[]{ it, frontend, backend, fullstack, aiMl, cloudDevops, bridgeEng, pm, qa,
                globalTrade, intTrade, intLogistics, tradePractice, globalBiz,
                koreanStudies, korLang, korCulture, korHistory, korLit,
                business, marketing, hr, finance, accounting,
                marketingDept, digitalMkt, brandMgt, consumerBeh, marketRes,
                economics, microEcon, macroEcon, finEcon, intEcon,
                accountingTax, finAcct, mgmtAcct, taxation, auditing,
                mediaComm, adPr, digitalMedia, broadcast, contentPlan,
                design, uiUx, visualDesign, webDesign, industrialDesign
        });
    }

    private void seedTranslations(JobCategory[] categories) {
        log.info("Seeding English and Vietnamese translations...");

        String[][] enData = {
            {"IT Department", "IT Development & Technology Department"},
            {"Frontend", "Frontend Development"},
            {"Backend", "Backend Development"},
            {"Full Stack", "Full Stack Development"},
            {"AI/Machine Learning", "AI/ML Engineering"},
            {"Cloud & DevOps", "Cloud & DevOps"},
            {"Bridge Engineer", "Bridge Engineering"},
            {"Project Manager", "Project Management"},
            {"QA & Test Automation", "QA & Test Automation"},
            {"Global Trade Department", "International Trade & Commerce Department"},
            {"International Trade", "International Trade"},
            {"International Logistics", "International Logistics"},
            {"Trade Practice", "Trade Practice"},
            {"Global Business", "Global Business"},
            {"Korean Studies Department", "Korean Language, Culture, History & Literature Department"},
            {"Korean Language", "Korean Language"},
            {"Korean Culture", "Korean Culture"},
            {"Korean History", "Korean History"},
            {"Korean Literature", "Korean Literature"},
            {"Business Administration Department", "Business & Marketing Department"},
            {"Marketing", "Marketing"},
            {"Human Resources", "Human Resources Management"},
            {"Financial Management", "Financial Management"},
            {"Accounting", "Accounting"},
            {"Marketing Department", "Marketing Department"},
            {"Digital Marketing", "Digital Marketing"},
            {"Brand Management", "Brand Management"},
            {"Consumer Behavior", "Consumer Behavior"},
            {"Market Research", "Market Research"},
            {"Economics Department", "Economics Department"},
            {"Microeconomics", "Microeconomics"},
            {"Macroeconomics", "Macroeconomics"},
            {"Financial Economics", "Financial Economics"},
            {"International Economics", "International Economics"},
            {"Accounting & Tax Department", "Accounting & Tax Department"},
            {"Financial Accounting", "Financial Accounting"},
            {"Management Accounting", "Management Accounting"},
            {"Taxation", "Taxation"},
            {"Auditing", "Auditing"},
            {"Media & Communication Department", "Media & Communication Department"},
            {"Advertising & PR", "Advertising & PR"},
            {"Digital Media", "Digital Media"},
            {"Broadcasting & Video", "Broadcasting & Video"},
            {"Content Planning", "Content Planning"},
            {"Design Department", "Design Department"},
            {"UI/UX Design", "UI/UX Design"},
            {"Visual Design", "Visual Design"},
            {"Web Design", "Web Design"},
            {"Industrial Design", "Industrial Design"}
        };

        String[][] viData = {
            {"Khoa IT", "Khoa Phát triển & Công nghệ IT"},
            {"Frontend", "Phát triển Frontend"},
            {"Backend", "Phát triển Backend"},
            {"Full Stack", "Phát triển Full Stack"},
            {"AI/Machine Learning", "Kỹ thuật AI/ML"},
            {"Cloud & DevOps", "Cloud & DevOps"},
            {"Kỹ sư cầu nối", "Kỹ thuật cầu nối"},
            {"Quản lý dự án", "Quản lý dự án"},
            {"QA & Tự động hóa kiểm thử", "QA & Tự động hóa kiểm thử"},
            {"Khoa Thương mại Toàn cầu", "Khoa Thương mại & Giao dịch Quốc tế"},
            {"Thương mại quốc tế", "Thương mại quốc tế"},
            {"Logistics quốc tế", "Logistics quốc tế"},
            {"Thực hành thương mại", "Thực hành thương mại"},
            {"Kinh doanh toàn cầu", "Kinh doanh toàn cầu"},
            {"Khoa Hàn Quốc học", "Khoa Ngôn ngữ, Văn hóa, Lịch sử & Văn học Hàn Quốc"},
            {"Ngôn ngữ Hàn", "Ngôn ngữ Hàn Quốc"},
            {"Văn hóa Hàn", "Văn hóa Hàn Quốc"},
            {"Lịch sử Hàn", "Lịch sử Hàn Quốc"},
            {"Văn học Hàn", "Văn học Hàn Quốc"},
            {"Khoa Quản trị Kinh doanh", "Khoa Quản trị & Tiếp thị"},
            {"Tiếp thị", "Tiếp thị"},
            {"Quản trị nhân sự", "Quản trị nhân sự"},
            {"Quản trị tài chính", "Quản trị tài chính"},
            {"Kế toán", "Kế toán"},
            {"Khoa Tiếp thị", "Khoa Tiếp thị"},
            {"Tiếp thị số", "Tiếp thị số"},
            {"Quản lý thương hiệu", "Quản lý thương hiệu"},
            {"Hành vi người tiêu dùng", "Hành vi người tiêu dùng"},
            {"Nghiên cứu thị trường", "Nghiên cứu thị trường"},
            {"Khoa Kinh tế", "Khoa Kinh tế"},
            {"Kinh tế vi mô", "Kinh tế vi mô"},
            {"Kinh tế vĩ mô", "Kinh tế vĩ mô"},
            {"Kinh tế tài chính", "Kinh tế tài chính"},
            {"Kinh tế quốc tế", "Kinh tế quốc tế"},
            {"Khoa Kế toán & Thuế", "Khoa Kế toán & Thuế"},
            {"Kế toán tài chính", "Kế toán tài chính"},
            {"Kế toán quản trị", "Kế toán quản trị"},
            {"Thuế", "Thuế"},
            {"Kiểm toán", "Kiểm toán"},
            {"Khoa Truyền thông", "Khoa Truyền thông & Báo chí"},
            {"Quảng cáo & PR", "Quảng cáo & Quan hệ công chúng"},
            {"Truyền thông số", "Truyền thông số"},
            {"Phát thanh & Video", "Phát thanh & Video"},
            {"Lập kế hoạch nội dung", "Lập kế hoạch nội dung"},
            {"Khoa Thiết kế", "Khoa Thiết kế"},
            {"Thiết kế UI/UX", "Thiết kế UI/UX"},
            {"Thiết kế đồ họa", "Thiết kế đồ họa"},
            {"Thiết kế web", "Thiết kế web"},
            {"Thiết kế công nghiệp", "Thiết kế công nghiệp"}
        };

        record TranslationKey(Long categoryId, String language) {}
        var existing = new HashSet<TranslationKey>();
        for (var translation : jobCategoryTranslationRepository.findSeedTranslations()) {
            existing.add(new TranslationKey(translation.getJobCategory().getId(), translation.getLanguage()));
        }
        var missing = new ArrayList<JobCategoryTranslation>();
        for (int i = 0; i < categories.length; i++) {
            JobCategory cat = categories[i];
            if (!existing.contains(new TranslationKey(cat.getId(), "en"))) {
                missing.add(JobCategoryTranslation.create(cat, "en", enData[i][0], enData[i][1]));
            }
            if (!existing.contains(new TranslationKey(cat.getId(), "vi"))) {
                missing.add(JobCategoryTranslation.create(cat, "vi", viData[i][0], viData[i][1]));
            }
        }
        if (!missing.isEmpty()) jobCategoryTranslationRepository.saveAll(missing);
        log.info("Added {} job category translations.", missing.size());
    }

    private record CategoryKey(String name, Long parentId) {
        static CategoryKey of(JobCategory category) {
            return new CategoryKey(category.getName(), category.getParent() == null ? null : category.getParent().getId());
        }
    }

    private JobCategory saveCategory(Map<CategoryKey, JobCategory> existing, JobCategory candidate) {
        CategoryKey key = CategoryKey.of(candidate);
        return existing.computeIfAbsent(key, k -> {
            if (k.parentId() != null && "백엔드".equals(k.name())) {
                JobCategory legacy = existing.get(new CategoryKey("백앤드", k.parentId()));
                if (legacy != null) {
                    legacy.rename(k.name());
                    return jobCategoryRepository.save(legacy);
                }
            }
            return jobCategoryRepository.save(candidate);
        });
    }
}
