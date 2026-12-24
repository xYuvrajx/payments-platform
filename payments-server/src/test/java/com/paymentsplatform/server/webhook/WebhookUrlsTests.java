package com.paymentsplatform.server.webhook;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import java.net.Inet6Address;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;

class WebhookUrlsTests {

    @ParameterizedTest
    @ValueSource(strings = {
            "http://127.0.0.1:2019/stop", "http://localhost:8092/api/me", "http://[::1]/", "http://0.0.0.0/",
            "http://[::ffff:127.0.0.1]/", "http://10.0.0.5/", "http://172.16.0.1/", "http://192.168.1.1/",
            "http://169.254.169.254/latest/meta-data", "http://100.64.0.1/", "http://[fd00::1]/", "http://no-such-host.invalid/",
            "http://[64:ff9b::a9fe:a9fe]/", "http://[2002:7f00:1::]/", "http://[::127.0.0.1]/", "http://[2001:0:102:304::1]/"})
    void privateAddressesRefused(String url) {
        IllegalArgumentException ex = assertThrows(IllegalArgumentException.class, () -> WebhookUrls.requirePublic(url));

        assertThat(ex.getMessage()).isEqualTo("must point at a public address");
    }

    @Test
    void mappedLoopbackRefused() throws Exception {
        byte[] mappedLoopback = {0, 0, 0, 0, 0, 0, 0, 0, 0, 0, (byte) 0xff, (byte) 0xff, 127, 0, 0, 1};

        assertThat(WebhookUrls.isPrivate(Inet6Address.getByAddress(null, mappedLoopback, -1))).isTrue();
    }

    @Test
    void nonAsciiEncoded() {
        assertThat(WebhookUrls.requirePublic("https://1.1.1.1/café").toString()).isEqualTo("https://1.1.1.1/caf%C3%A9");
    }

    @ParameterizedTest
    @ValueSource(strings = {"https://1.1.1.1/webhook", "http://8.8.8.8:8080/hooks/pay?shop=12", "http://32.2.0.1/", "https://[2606:4700:4700::1111]/"})
    void publicAddressesAccepted(String url) {
        assertThat(WebhookUrls.requirePublic(url)).hasToString(url);
    }

    @ParameterizedTest
    @ValueSource(strings = {"http:///no-host", "http://bad host/"})
    void missingHostRefused(String url) {
        IllegalArgumentException ex = assertThrows(IllegalArgumentException.class, () -> WebhookUrls.requirePublic(url));

        assertThat(ex.getMessage()).isEqualTo("must be a full address, like https://shop.example/webhooks");
    }
}
