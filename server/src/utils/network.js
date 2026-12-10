import os from 'os';

const VIRTUAL_IFACE_PATTERN = /vethernet|vmware|virtualbox|vbox|docker|wsl|hyper-v|loopback|tailscale|zerotier/i;

/**
 * Picks the primary LAN IPv4 address for local Wi-Fi QR pairing,
 * deprioritizing virtual adapters (WSL, Hyper-V, VMware, Docker).
 */
export function getLanAddresses() {
  const interfaces = os.networkInterfaces();
  const candidates = [];

  for (const [name, addrs] of Object.entries(interfaces)) {
    if (!addrs) continue;
    for (const addr of addrs) {
      if (addr.family !== 'IPv4' || addr.internal) continue;
      const isVirtual = VIRTUAL_IFACE_PATTERN.test(name);
      const isWifi = /wi-?fi|wlan|wireless/i.test(name);
      const isEthernet = /ethernet|eth\d/i.test(name);
      let score = 10;
      if (isWifi) score += 50;
      else if (isEthernet) score += 30;
      if (isVirtual) score -= 100;
      if (addr.address.startsWith('192.168.')) score += 20;
      else if (addr.address.startsWith('10.')) score += 10;

      candidates.push({ name, address: addr.address, score, isVirtual });
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  return {
    primary: candidates[0]?.address || '127.0.0.1',
    all: candidates
  };
}
