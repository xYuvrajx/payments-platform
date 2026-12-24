package com.paymentsplatform.server.webhook;

import com.paymentsplatform.server.webhook.DeliveryRepository.DueDelivery;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.mockito.MockedStatic;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.mockStatic;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class WebhookSenderTests {

    private static final String URL = "https://shop.example/webhooks";

    private final DeliveryRepository deliveries = mock(DeliveryRepository.class);
    private final WebhookSender sender = new WebhookSender(deliveries, JsonMapper.builder().build());

    @Test
    void okReplyDelivered() throws Exception {
        sendTo(out -> write(out, "HTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\nok"));

        verify(deliveries).markDelivered(1L, 1);
    }

    @Test
    void nulLeftOutOfError() throws Exception {
        sendTo(out -> write(out, "HTTP/1.1 500 Not\0Found\r\nContent-Length: 9\r\n\r\nshop\0down"));

        assertThat(savedError()).startsWith("500 ").endsWith("shopdown");
    }

    @Test
    void longErrorCut() throws Exception {
        sendTo(out -> write(out, "HTTP/1.1 500 Error\r\nContent-Length: 9000\r\n\r\n" + "x".repeat(9000)));

        assertThat(savedError()).startsWith("500 ").hasSize(500);
    }

    // a byte a second never trips a timeout that restarts on each read
    @Test
    void slowReplyCutOff() throws Exception {
        Instant start = Instant.now();
        sendTo(out -> {
            write(out, "HTTP/1.1 500 Error\r\nContent-Length: 20\r\n\r\n");
            for (int i = 0; i < 20; i++) {
                write(out, "x");
                Thread.sleep(1_000);
            }
        });

        assertThat(Duration.between(start, Instant.now())).isLessThan(Duration.ofSeconds(14));
        verify(deliveries).scheduleRetry(eq(1L), eq(1), any(), any());
    }

    @Test
    void closedPortNamed() throws Exception {
        ServerSocket closed = new ServerSocket(0, 1, InetAddress.getLoopbackAddress());
        closed.close();
        sendTo(closed, out -> { });

        assertThat(savedError()).isEqualTo("Connection refused");
    }

    private String savedError() {
        ArgumentCaptor<String> error = ArgumentCaptor.captor();
        verify(deliveries).scheduleRetry(eq(1L), eq(1), error.capture(), any());
        return error.getValue();
    }

    private void sendTo(Endpoint endpoint) throws Exception {
        sendTo(new ServerSocket(0, 1, InetAddress.getLoopbackAddress()), endpoint);
    }

    private void sendTo(ServerSocket server, Endpoint endpoint) throws Exception {
        when(deliveries.findDue(20)).thenReturn(List.of(new DueDelivery(1L, 0, 7L, "payment.paid", "{}", Instant.now(), URL, "whsec_test")));

        try (server; MockedStatic<WebhookUrls> urls = mockStatic(WebhookUrls.class)) {
            urls.when(() -> WebhookUrls.requirePublic(URL)).thenReturn(URI.create("http://127.0.0.1:" + server.getLocalPort()));
            Thread.startVirtualThread(() -> {
                try (Socket socket = server.accept()) {
                    socket.getInputStream().read(new byte[8192]);
                    endpoint.reply(socket.getOutputStream());
                } catch (IOException | InterruptedException ignored) {
                    // the sender hung up
                }
            });
            sender.sendDue();
        }
    }

    private static void write(OutputStream out, String text) throws IOException {
        out.write(text.getBytes(StandardCharsets.UTF_8));
        out.flush();
    }

    private interface Endpoint {
        void reply(OutputStream out) throws IOException, InterruptedException;
    }
}
