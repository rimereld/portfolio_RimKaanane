package ma.rimkaanane.portfolio.web;

import java.util.List;
import ma.rimkaanane.portfolio.model.Portfolio;
import ma.rimkaanane.portfolio.model.Portfolio.Region;
import ma.rimkaanane.portfolio.service.PortfolioService;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.concurrent.TimeUnit;

@RestController
@RequestMapping("/api")
public class PortfolioController {

    private final PortfolioService service;

    public PortfolioController(PortfolioService service) {
        this.service = service;
    }

    @GetMapping("/portfolio")
    public ResponseEntity<Portfolio> portfolio() {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noCache()) // always revalidate, so edits to portfolio.json show up after a restart
                .body(service.get());
    }

    @GetMapping("/regions")
    public List<Region> regions() {
        return service.get().regions();
    }

    @GetMapping("/regions/{key}")
    public ResponseEntity<Region> region(@PathVariable String key) {
        return service.region(key).map(ResponseEntity::ok).orElse(ResponseEntity.notFound().build());
    }
}
