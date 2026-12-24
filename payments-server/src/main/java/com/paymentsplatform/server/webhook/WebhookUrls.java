package com.paymentsplatform.server.webhook;

import java.net.InetAddress;
import java.net.URI;
import java.net.UnknownHostException;
import java.util.HexFormat;
import java.util.List;

// a URL back to the server or its network could reach Caddy's admin API or the cloud metadata service
final class WebhookUrls {

    private static final String NOT_A_URL = "must be a full address, like https://shop.example/webhooks";
    private static final String NOT_PUBLIC = "must point at a public address";

    // IPv4-compatible, NAT64, 6to4 and Teredo: IPv6 addresses with an IPv4 one inside
    private static final List<String> IPV4_INSIDE = List.of("000000000000000000000000", "0064ff9b", "2002", "20010000");

    private WebhookUrls() {}

    static URI requirePublic(String url) {
        URI uri;
        try {
            uri = URI.create(url);
        } catch (IllegalArgumentException ex) {
            throw new IllegalArgumentException(NOT_A_URL);
        }
        if (uri.getHost() == null) throw new IllegalArgumentException(NOT_A_URL);

        try {
            for (InetAddress address : InetAddress.getAllByName(uri.getHost())) {
                if (isPrivate(address)) throw new IllegalArgumentException(NOT_PUBLIC);
            }
        } catch (UnknownHostException ex) {
            throw new IllegalArgumentException(NOT_PUBLIC);
        }
        return URI.create(uri.toASCIIString());
    }

    static boolean isPrivate(InetAddress address) throws UnknownHostException {
        // DNS can answer ::ffff:127.0.0.1, which Java keeps as IPv6 but connects to 127.0.0.1
        InetAddress ip = InetAddress.getByAddress(address.getAddress());
        byte[] bytes = ip.getAddress();
        boolean sharedIpv4 = bytes.length == 4 && (bytes[0] & 0xff) == 100 && (bytes[1] & 0xc0) == 64;
        boolean uniqueLocalIpv6 = bytes.length == 16 && (bytes[0] & 0xfe) == 0xfc;
        boolean ipv4Inside = bytes.length == 16 && IPV4_INSIDE.stream().anyMatch(HexFormat.of().formatHex(bytes)::startsWith);
        return ip.isLoopbackAddress() || ip.isAnyLocalAddress() || ip.isLinkLocalAddress()
                || ip.isSiteLocalAddress() || ip.isMulticastAddress() || sharedIpv4 || uniqueLocalIpv6 || ipv4Inside;
    }
}
