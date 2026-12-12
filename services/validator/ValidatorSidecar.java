import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.concurrent.Executors;
import java.util.concurrent.Semaphore;
import org.mustangproject.validator.ZUGFeRDValidator;

/**
 * Rechly e-invoice validation sidecar.
 *
 *   POST /mustang  body = XML or PDF bytes  -> Mustang validation report (XML)
 *   POST /kosit    body = XML               -> KoSIT validator report (XML),
 *                                              proxied to the local KoSIT daemon
 *   GET  /health                            -> "ok"
 *
 * Files are validated from memory and never written by this program. The
 * name passed to Mustang is fixed, so no client file name reaches a log.
 * Run with the Mustang CLI jar on the class path (single-file source mode):
 *
 *   java -cp Mustang-CLI-2.26.0.jar ValidatorSidecar.java
 *
 * Environment: PORT (8080), BIND (0.0.0.0), KOSIT_URL (http://127.0.0.1:8081/),
 * MAX_BYTES (10485760), WORKERS (2).
 */
public class ValidatorSidecar {
    static final int MAX_BYTES = Integer.parseInt(env("MAX_BYTES", "10485760"));
    static final String KOSIT_URL = env("KOSIT_URL", "http://127.0.0.1:8081/");
    static final int WORKERS = Integer.parseInt(env("WORKERS", "2"));
    static final Semaphore SLOTS = new Semaphore(WORKERS);
    static final HttpClient HTTP = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();

    static String env(String key, String fallback) {
        String value = System.getenv(key);
        return value == null || value.isBlank() ? fallback : value.trim();
    }

    public static void main(String[] args) throws IOException {
        int port = Integer.parseInt(env("PORT", "8080"));
        HttpServer server = HttpServer.create(new InetSocketAddress(env("BIND", "0.0.0.0"), port), 16);
        server.createContext("/health", exchange -> respond(exchange, 200, "text/plain", "ok"));
        server.createContext("/mustang", exchange -> handle(exchange, true));
        server.createContext("/kosit", exchange -> handle(exchange, false));
        server.setExecutor(Executors.newFixedThreadPool(WORKERS + 2));
        server.start();
        System.err.println("validator sidecar listening on " + port);
    }

    static void handle(HttpExchange exchange, boolean mustang) throws IOException {
        try {
            if (!"POST".equals(exchange.getRequestMethod())) {
                respond(exchange, 405, "text/plain", "POST only");
                return;
            }
            byte[] body = readLimited(exchange.getRequestBody());
            if (body == null) {
                respond(exchange, 413, "text/plain", "file too large");
                return;
            }
            if (body.length == 0) {
                respond(exchange, 400, "text/plain", "empty body");
                return;
            }
            // Bounded concurrency: validation is CPU and memory heavy.
            if (!SLOTS.tryAcquire(20, java.util.concurrent.TimeUnit.SECONDS)) {
                respond(exchange, 503, "text/plain", "busy");
                return;
            }
            try {
                if (mustang) {
                    boolean pdf = body.length > 4 && body[0] == '%' && body[1] == 'P' && body[2] == 'D' && body[3] == 'F';
                    String report = new ZUGFeRDValidator().validate(body, pdf ? "upload.pdf" : "upload.xml");
                    respond(exchange, 200, "application/xml", report);
                } else {
                    HttpRequest request = HttpRequest.newBuilder(URI.create(KOSIT_URL))
                        .timeout(Duration.ofSeconds(60))
                        .header("Content-Type", "application/xml")
                        .POST(HttpRequest.BodyPublishers.ofByteArray(body))
                        .build();
                    HttpResponse<byte[]> response = HTTP.send(request, HttpResponse.BodyHandlers.ofByteArray());
                    // KoSIT answers 200 (acceptable), 406 (rejected) or 422 (not processable), each with a report.
                    exchange.getResponseHeaders().set("X-Kosit-Status", String.valueOf(response.statusCode()));
                    respondBytes(exchange, 200, "application/xml", response.body());
                }
            } finally {
                SLOTS.release();
            }
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            respond(exchange, 503, "text/plain", "interrupted");
        } catch (Throwable error) {
            // Never echo file content; the class name is enough to diagnose.
            System.err.println("validation failed: " + error.getClass().getName());
            respond(exchange, 500, "text/plain", "validation failed");
        } finally {
            exchange.close();
        }
    }

    /** Reads at most MAX_BYTES; returns null when the body is larger. */
    static byte[] readLimited(InputStream input) throws IOException {
        ByteArrayOutputStream buffer = new ByteArrayOutputStream();
        byte[] chunk = new byte[16384];
        int read;
        while ((read = input.read(chunk)) != -1) {
            if (buffer.size() + read > MAX_BYTES) return null;
            buffer.write(chunk, 0, read);
        }
        return buffer.toByteArray();
    }

    static void respond(HttpExchange exchange, int status, String type, String text) throws IOException {
        respondBytes(exchange, status, type + "; charset=utf-8", text.getBytes(StandardCharsets.UTF_8));
    }

    static void respondBytes(HttpExchange exchange, int status, String type, byte[] bytes) throws IOException {
        exchange.getResponseHeaders().set("Content-Type", type);
        exchange.getResponseHeaders().set("Cache-Control", "no-store");
        exchange.sendResponseHeaders(status, bytes.length);
        try (OutputStream out = exchange.getResponseBody()) {
            out.write(bytes);
        }
    }
}
