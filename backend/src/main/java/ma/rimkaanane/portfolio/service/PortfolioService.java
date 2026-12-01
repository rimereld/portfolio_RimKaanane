package ma.rimkaanane.portfolio.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.Optional;
import ma.rimkaanane.portfolio.model.Portfolio;
import ma.rimkaanane.portfolio.model.Portfolio.Region;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Service;

/**
 * Serves the site content from portfolio.json (or the file set in app.content).
 * The file is re-read whenever it changes on disk, so edits show up on the next page load
 * without restarting the server. Inside a packaged jar it simply loads once.
 */
@Service
public class PortfolioService {

    private static final Logger log = LoggerFactory.getLogger(PortfolioService.class);

    private final ObjectMapper mapper;
    private final Resource content;
    private volatile Portfolio portfolio;
    private volatile long loadedAt = -1;

    public PortfolioService(ObjectMapper mapper, @Value("${app.content}") Resource content) {
        this.mapper = mapper;
        this.content = content;
        this.portfolio = read();
    }

    public Portfolio get() {
        long modified = lastModified();
        if (modified > 0 && modified != loadedAt) {
            synchronized (this) {
                if (modified != loadedAt) {
                    try {
                        portfolio = read();
                        log.info("Reloaded portfolio content from {}", content);
                    } catch (UncheckedIOException e) {
                        // A half-saved or invalid file: keep serving the last good version.
                        log.warn("Could not reload {} (keeping previous content): {}", content, e.getMessage());
                        loadedAt = modified;
                    }
                }
            }
        }
        return portfolio;
    }

    public Optional<Region> region(String key) {
        return get().regions().stream().filter(r -> r.key().equals(key)).findFirst();
    }

    private Portfolio read() {
        long modified = lastModified();
        try (InputStream in = content.getInputStream()) {
            Portfolio p = mapper.readValue(in, Portfolio.class);
            loadedAt = modified;
            return p;
        } catch (IOException e) {
            throw new UncheckedIOException("Could not read portfolio content from " + content, e);
        }
    }

    private long lastModified() {
        try {
            return content.isFile() ? content.lastModified() : 0;
        } catch (IOException e) {
            return 0;
        }
    }
}
