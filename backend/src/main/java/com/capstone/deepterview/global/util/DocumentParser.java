package com.capstone.deepterview.global.util;

import org.apache.pdfbox.io.MemoryUsageSetting;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.text.PDFTextStripper;
import org.apache.poi.openxml4j.util.ZipSecureFile;
import org.apache.poi.xwpf.extractor.XWPFWordExtractor;
import org.apache.poi.xwpf.usermodel.XWPFDocument;
import org.springframework.web.multipart.MultipartFile;

import java.io.BufferedInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.Locale;

public class DocumentParser {

    private static final long MAX_FILE_SIZE_BYTES = 5L * 1024 * 1024;
    private static final int MAX_PDF_PAGES = 30;
    private static final int MAX_EXTRACTED_CHARS = 10_000;
    private static final byte[] PDF_MAGIC = "%PDF-".getBytes(StandardCharsets.US_ASCII);
    private static final byte[] DOCX_MAGIC = new byte[]{'P', 'K'};

    static {
        ZipSecureFile.setMinInflateRatio(0.01);
        ZipSecureFile.setMaxEntrySize(10L * 1024 * 1024);
        ZipSecureFile.setMaxFileCount(200);
        ZipSecureFile.setMaxTextSize(1024L * 1024);
    }

    public static String extractText(MultipartFile file) throws IOException {
        if (file == null || file.isEmpty()) {
            throw new IllegalArgumentException("이력서 파일이 비어 있습니다.");
        }
        if (file.getSize() > MAX_FILE_SIZE_BYTES) {
            throw new IllegalArgumentException("이력서 파일은 5MB 이하만 업로드할 수 있습니다.");
        }

        String filename = file.getOriginalFilename();
        if (filename == null || !filename.contains(".")) {
            throw new IllegalArgumentException("파일 이름이 올바르지 않습니다. (.pdf, .docx 형식만 지원합니다)");
        }

        String extension = filename.substring(filename.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT);
        if (!"pdf".equals(extension) && !"docx".equals(extension)) {
            throw new IllegalArgumentException("지원하지 않는 파일 형식입니다: " + extension + " (.pdf, .docx 형식만 지원합니다)");
        }

        try (BufferedInputStream bis = new BufferedInputStream(file.getInputStream())) {
            bis.mark(8);
            byte[] header = bis.readNBytes(5);
            bis.reset();

            String extracted;
            if ("pdf".equals(extension)) {
                if (!startsWith(header, PDF_MAGIC)) {
                    throw new IllegalArgumentException("유효한 PDF 파일이 아닙니다.");
                }
                extracted = extractTextFromPdf(bis);
            } else {
                if (!startsWith(header, DOCX_MAGIC)) {
                    throw new IllegalArgumentException("유효한 DOCX 파일이 아닙니다.");
                }
                extracted = extractTextFromDocx(bis);
            }
            return truncateText(extracted);
        }
    }

    private static boolean startsWith(byte[] data, byte[] prefix) {
        if (data == null || data.length < prefix.length) {
            return false;
        }
        for (int i = 0; i < prefix.length; i++) {
            if (data[i] != prefix[i]) {
                return false;
            }
        }
        return true;
    }

    private static String extractTextFromPdf(InputStream is) throws IOException {
        try (PDDocument document = PDDocument.load(is, MemoryUsageSetting.setupTempFileOnly())) {
            if (document.getNumberOfPages() > MAX_PDF_PAGES) {
                throw new IllegalArgumentException("PDF 이력서는 최대 " + MAX_PDF_PAGES + "페이지까지 지원합니다.");
            }
            PDFTextStripper stripper = new PDFTextStripper();
            return stripper.getText(document);
        } catch (IllegalArgumentException | IOException e) {
            throw e;
        } catch (RuntimeException e) {
            throw new IllegalArgumentException("유효하지 않거나 손상된 PDF 파일입니다.", e);
        }
    }

    private static String extractTextFromDocx(InputStream is) throws IOException {
        try (XWPFDocument document = new XWPFDocument(is);
             XWPFWordExtractor extractor = new XWPFWordExtractor(document)) {
            return extractor.getText();
        } catch (IllegalArgumentException | IOException e) {
            throw e;
        } catch (RuntimeException e) {
            throw new IllegalArgumentException("유효하지 않거나 손상된 DOCX 파일입니다.", e);
        }
    }

    private static String truncateText(String text) {
        if (text == null) {
            return "";
        }
        String trimmed = text.trim();
        if (trimmed.length() <= MAX_EXTRACTED_CHARS) {
            return trimmed;
        }
        int end = MAX_EXTRACTED_CHARS;
        if (Character.isHighSurrogate(trimmed.charAt(end - 1))) {
            end--;
        }
        return trimmed.substring(0, end);
    }
}
